// Bank page and bets in both coins on testnet, with an existing wallet key.
// KEY=<suiprivkey...> node e2e/bank.mjs <url> <out-prefix>     (without KEY only the pages are checked)
import { chromium, devices } from 'playwright';
const [url = 'http://localhost:4173/', out = '/tmp/bank'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
let bad = 0;
const check = (ok, name, info = '') => { if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', name, info); };

async function open(options, hash) {
  const ctx = await b.newContext(options);
  if (process.env.KEY) await ctx.addInitScript((k) => localStorage.setItem('suicasino:browser-wallet-key', k), process.env.KEY);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => check(false, 'page error', e.message));
  await p.goto(url + hash, { waitUntil: 'load' });
  await p.waitForFunction(() => !document.querySelector('.main').textContent.includes('…'), null, { timeout: 30000 }).catch(() => {});
  return p;
}
const connect = async (p) => {
  await p.getByText('Connect Wallet', { exact: true }).first().click();
  await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
  await p.waitForFunction(() => /\d/.test(document.querySelector('.bal')?.textContent ?? ''), null, { timeout: 30000 });
};
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function pages(kind, options) {
  const p = await open(options, '#bank');
  for (const sym of ['tUSDC', 'SUI']) {
    await p.locator('.b-head .seg button', { hasText: new RegExp(`^${sym}$`) }).click();
    await p.waitForFunction(() => /\d/.test(document.querySelector('.bank .p-stat b').textContent), null, { timeout: 30000 });
    await p.screenshot({ path: `${out}-${kind}-${sym}.png`, fullPage: true });
    check(await overflow(p) <= 0, `${kind} ${sym}: no horizontal scroll`);
  }
  await p.context().close();
}

async function bets() {
  const p = await open({ viewport: { width: 1280, height: 900 } }, '#coin');
  await connect(p);
  for (const sym of ['SUI', 'tUSDC']) {
    if ((await p.locator('.wallet-pill .cur').innerText()).trim() !== sym) await p.locator('.wallet-pill .cur').click();
    if (sym === 'tUSDC') { await p.locator('button.get').click(); await p.getByText('+1000 tUSDC').waitFor({ timeout: 30000 }); }
    await p.waitForTimeout(3000);
    for (const [game, amount] of [['coin', sym === 'SUI' ? '0.005' : '1'], ['dice', sym === 'SUI' ? '0.005' : '1'], ['atlas'], ['prism'], ['oracle']]) {
      await p.evaluate((h) => { location.hash = h; }, game);
      await p.waitForTimeout(800);
      if (amount) {
        await p.locator('#amt').fill(amount);
        await p.locator('button.play').click();
        await p.waitForSelector('a.verify, .err-text', { timeout: 40000 });
      } else {
        await p.locator('.sb-spin').click();
        await p.waitForSelector('.sb-spin.busy', { timeout: 5000 });
        await p.waitForSelector('.sb-spin:not(.busy)', { timeout: 240000 });
      }
      const err = await p.locator('.err-text').allInnerTexts();
      const res = await p.locator('a.verify, a.slot-verify').first().innerText().catch(() => '');
      check(!err.length && res.includes(sym), `${game} in ${sym}`, err.join(' ') || res);
    }
  }
  await p.screenshot({ path: `${out}-game.png` });
  await p.evaluate(() => { location.hash = 'bank'; });
  await p.waitForSelector('.b-list');
  await p.waitForTimeout(4000);
  await p.screenshot({ path: `${out}-connected.png`, fullPage: true });
  await p.evaluate(() => { location.hash = 'partners'; });
  await p.waitForTimeout(4000);
  await p.screenshot({ path: `${out}-partners.png`, fullPage: true });
}

await Promise.all([pages('desktop', { viewport: { width: 1280, height: 900 } }), pages('mobile', devices['iPhone 13']), process.env.KEY ? bets() : null]);
await b.close();
process.exit(bad ? 1 : 0);
