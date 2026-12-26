// Checks on testnet that the balance changes only after a round has been shown:
// node e2e/balance-hold.mjs <url> <desktop|mobile> <out-prefix>
import { chromium, devices } from 'playwright';
const [url = 'http://localhost:4173/', kind = 'desktop', out = '/tmp/hold'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
const desktop = { viewport: { width: 1280, height: 900 } };
async function connect(options, key) {
  const ctx = await b.newContext(options);
  if (key) await ctx.addInitScript((k) => localStorage.setItem('suicasino:browser-wallet-key', k), key);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto(url + '#atlas', { waitUntil: 'load' });
  await p.getByText('Connect Wallet', { exact: true }).first().click();
  await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
  return p;
}
const funded = (p) => p.waitForFunction(() => parseFloat(document.querySelector('.bal')?.textContent.replace(',', '.')) > 0.7, null, { timeout: 120000 });
// The faucet's proof of work can run out of Wasm memory under phone emulation, so the wallet is always funded on a desktop page.
let p = await connect(desktop);
await p.locator('button.get').click();
await funded(p);
if (kind === 'mobile') {
  const key = await p.evaluate(() => localStorage.getItem('suicasino:browser-wallet-key'));
  await p.context().close();
  p = await connect(devices['iPhone 13'], key);
  await funded(p);
}
await p.waitForTimeout(5000);
console.log(kind, 'funded:', await p.locator('.bal').innerText());

let bad = 0;
/** Plays one round; `busy` tells whether it is still being shown. Any balance change while busy is a failure. */
async function round(name, start, busySel, shot) {
  await p.evaluate((sel) => {
    const t0 = performance.now();
    const w = (window.__log = { t0, bal: document.querySelector('.bal').textContent, early: [], end: 0, after: null, sel });
    let was = false;
    w.timer = setInterval(() => {
      const busy = !!document.querySelector(sel), bal = document.querySelector('.bal').textContent, t = Math.round(performance.now() - t0);
      if (busy) was = true;
      if (was && !busy && !w.end) w.end = t;
      if (bal !== w.bal) { if (!w.end) w.early.push([t, bal]); else if (!w.after) w.after = [t, bal]; }
    }, 20);
  }, busySel);
  await start();
  if (shot) { await p.waitForSelector('.slot-fs', { timeout: 90000 }); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}-${kind}-bonus.png` }); }
  await p.waitForFunction(() => window.__log.end, null, { timeout: 300000 });
  await p.waitForFunction(() => window.__log.after, null, { timeout: 20000 }).catch(() => {});
  const r = await p.evaluate(() => { clearInterval(window.__log.timer); const { bal, early, end, after } = window.__log; return { bal, early, end, after }; });
  const err = await p.locator('.err-text').allInnerTexts();
  const ok = !r.early.length && r.after && !err.length;
  if (!ok) bad++;
  console.log(ok ? 'OK  ' : 'FAIL', kind, name, `before ${r.bal}, shown for ${r.end} ms, balance after ${JSON.stringify(r.after)}, early ${JSON.stringify(r.early)}`, err.join(' '));
  if (shot) await p.screenshot({ path: `${out}-${kind}-after.png` });
}
const spin = () => p.locator('.sb-spin').click();
const open = async (g) => { await p.evaluate((h) => { location.hash = h; }, g); await p.waitForTimeout(1500); };

await round('atlas bonus', async () => { await p.locator('.sb-buy').click(); await p.locator('.slot-stage').getByRole('button', { name: /^Купить/ }).click(); }, '.sb-spin.busy', true);
await round('atlas spin', spin, '.sb-spin.busy');
await open('prism'); await round('prism spin', spin, '.sb-spin.busy');
await open('oracle'); await round('oracle spin', spin, '.sb-spin.busy');
await open('coin'); await p.locator('#amt').fill('0.01');
await round('coin', () => p.locator('button.play').click(), '#amt:disabled');
await b.close();
process.exit(bad ? 1 : 0);
