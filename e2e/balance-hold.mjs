// Checks on testnet that a round takes only its cost off the balance, and the payout is added after it has been shown:
// node e2e/balance-hold.mjs <url> <desktop|mobile> <out-prefix>
import { chromium, devices } from 'playwright';
const [url = 'http://localhost:4173/', kind = 'desktop', out = '/tmp/hold'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
const desktop = { viewport: { width: 1280, height: 900 } };
async function connect(options, key) {
  const ctx = await b.newContext(options);
  // fewer faucet workers: more of them run out of Wasm memory in a small container
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 }));
  if (key) await ctx.addInitScript((k) => localStorage.setItem('suicasino:browser-wallet-key', k), key);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto(url + '#atlas', { waitUntil: 'load' });
  await p.getByText('Connect Wallet', { exact: true }).first().click();
  await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
  return p;
}
const funded = (p, min) => p.waitForFunction((m) => parseFloat(document.querySelector('.bal')?.textContent.replace(',', '.')) >= m, min, { timeout: 120000 });
// The faucet's proof of work can run out of Wasm memory under phone emulation, so the wallet is always funded on a desktop page.
let p = await connect(desktop);
for (const sum of [1, 2]) { // a bonus costs 1 SUI plus gas
  await p.locator('button.get').click();
  await funded(p, sum);
  await p.waitForTimeout(4500); // the button shows its result for 4 s
}
if (kind === 'mobile') {
  const key = await p.evaluate(() => localStorage.getItem('suicasino:browser-wallet-key'));
  await p.context().close();
  p = await connect(devices['iPhone 13'], key);
  await funded(p, 2);
}
console.log(kind, 'funded:', await p.locator('.bal').innerText());

let bad = 0;
/** Plays one round; `busy` tells whether it is still being shown. While busy the balance may only drop once, by `cost`. */
async function round(name, cost, start, busySel, shot) {
  await p.evaluate((sel) => {
    const t0 = performance.now();
    const w = (window.__log = { t0, bal: document.querySelector('.bal').textContent, before: document.querySelector('.bal').textContent, early: [], end: 0, after: [], sel });
    let was = false;
    w.timer = setInterval(() => {
      const busy = !!document.querySelector(sel), bal = document.querySelector('.bal').textContent, t = Math.round(performance.now() - t0);
      if (busy) was = true;
      if (was && !busy && !w.end) w.end = t;
      if (bal !== w.bal) { if (!w.end) w.early.push([t, bal]); else w.after.push([t, bal]); w.bal = bal; }
    }, 20);
  }, busySel);
  await start();
  if (shot) { await p.waitForSelector('.slot-fs', { timeout: 90000 }); await p.waitForTimeout(6000); await p.screenshot({ path: `${out}-${kind}-bonus.png` }); }
  await p.waitForFunction(() => window.__log.end, null, { timeout: 300000 });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => { clearInterval(window.__log.timer); const { before, early, end, after } = window.__log; return { before, early, end, after }; });
  const err = await p.locator('.err-text').allInnerTexts();
  const num = (v) => parseFloat(v.replace(',', '.'));
  const ok = r.early.length === 1 && Math.abs(num(r.before) - cost - num(r.early[0][1])) < 0.0021 && r.after.length <= 1 && !err.length;
  if (!ok) bad++;
  console.log(ok ? 'OK  ' : 'FAIL', kind, name, `before ${r.before}, while shown ${JSON.stringify(r.early)}, ended at ${r.end} ms, then ${JSON.stringify(r.after)}`, err.join(' '));
  if (shot) await p.screenshot({ path: `${out}-${kind}-after.png` });
}
const spin = () => p.locator('.sb-spin').click();
const open = async (g) => { await p.evaluate((h) => { location.hash = h; }, g); await p.waitForTimeout(1500); };

await p.locator('.slot-bar .sb-small').nth(1).click(); // fast play
const price = parseFloat((await p.locator('.sb-buy b').innerText()).replace(',', '.')), bet = price / 100; // the bet follows the bank
await round('atlas bonus', price, async () => { await p.locator('.sb-buy').click(); await p.locator('.slot-stage').getByRole('button', { name: /^Купить/ }).click(); }, '.sb-spin.busy', true);
await round('atlas spin', bet, spin, '.sb-spin.busy');
await open('prism'); await round('prism spin', bet, spin, '.sb-spin.busy');
await open('oracle'); await round('oracle spin', bet, spin, '.sb-spin.busy');
await open('coin'); await p.locator('#amt').fill(String(bet));
await round('coin', bet, () => p.locator('button.play').click(), '#amt:disabled');
await b.close();
process.exit(bad ? 1 : 0);
