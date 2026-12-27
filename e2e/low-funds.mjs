// Checks that bets the wallet cannot cover are disabled, with a hint: node e2e/low-funds.mjs <url> <out-prefix>
// An empty wallet in both coins, then the same wallet with 1 test SUI (a bonus for 1 SUI is not allowed: gas comes on top), then with 2.
// The price of a bonus follows the bank, so what is expected of it is worked out from the price on the button.
import { chromium, devices } from 'playwright';
const [url = 'http://localhost:4173/', out = '/tmp/low'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
let bad = 0;
const check = (name, got, want) => { const ok = got === want; if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', name); };
async function connect(options, key) {
  const ctx = await b.newContext(options);
  if (key) await ctx.addInitScript((k) => localStorage.setItem('suicasino:browser-wallet-key', k), key);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto(url + '#atlas', { waitUntil: 'load' });
  await p.getByText('Connect Wallet', { exact: true }).first().click();
  await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
  await p.waitForFunction(() => /\d/.test(document.querySelector('.bal')?.textContent), null, { timeout: 20000 });
  await p.waitForTimeout(1500);
  return p;
}
const open = async (p, g) => { await p.evaluate((h) => { location.hash = h; }, g); await p.waitForTimeout(800); };
const hint = (p, sym = 'SUI') => p.locator('.hint', { hasText: `Не хватает ${sym}` }).count();
const buyPrice = async (p) => parseFloat((await p.locator('.sb-buy b').innerText()).replace(',', '.'));

const p = await connect({ viewport: { width: 1280, height: 1000 } });
for (const g of ['atlas', 'prism', 'oracle']) {
  await open(p, g);
  check(`empty ${g}: spin disabled`, await p.locator('.sb-spin').isDisabled(), true);
  check(`empty ${g}: autoplay disabled`, await p.locator('.sb-auto').isDisabled(), true);
  check(`empty ${g}: one hint`, await hint(p), 1);
}
await open(p, 'coin');
check('empty coin: bet disabled', await p.locator('button.play').isDisabled(), true);
check('empty coin: one hint', await hint(p), 1);

await p.locator('button.cur').click(); // to tUSDC
await p.waitForTimeout(1500);
check('empty coin, tUSDC: bet disabled', await p.locator('button.play').isDisabled(), true);
check('empty coin, tUSDC: one hint', await hint(p, 'tUSDC'), 1);
await open(p, 'atlas');
check('empty atlas, tUSDC: spin disabled', await p.locator('.sb-spin').isDisabled(), true);
check('empty atlas, tUSDC: one hint', await hint(p, 'tUSDC'), 1);
await p.locator('button.cur').click(); // back to SUI
await p.waitForTimeout(1500);

const getSui = async (min) => {
  await p.locator('button.get').click();
  await p.waitForFunction((m) => parseFloat(document.querySelector('.bal').textContent.replace(',', '.')) >= m, min, { timeout: 120000 });
};
await getSui(1);
const key = await p.evaluate(() => localStorage.getItem('suicasino:browser-wallet-key'));
for (const [kind, q] of [['desktop', p], ['mobile', await connect(devices['iPhone 13'], key)]]) {
  const price = await buyPrice(q), low = price + 0.05 > 1;
  check(`${kind} 1 SUI: bonus for ${price} ${low ? 'disabled' : 'enabled'}`, await q.locator('.sb-buy').isDisabled(), low);
  check(`${kind} 1 SUI: ${low ? 'hint' : 'no hint'} by the bonus`, await hint(q), low ? 1 : 0);
  check(`${kind} 1 SUI: spin enabled`, await q.locator('.sb-spin').isEnabled(), true);
  await q.locator('.slot-buy').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await q.screenshot({ path: `${out}-${kind}.png` });
}
await p.waitForTimeout(4500); // the faucet button shows its result for 4 s
await getSui(2);
check('desktop 2 SUI: bonus enabled', await p.locator('.sb-buy').isEnabled(), true);
check('desktop 2 SUI: no hint', await hint(p), 0);
await open(p, 'oracle');
await p.locator('.sb-spin').click();
await p.locator('.slot-verify').waitFor({ timeout: 60000 });
check('desktop 2 SUI: oracle spin goes through', await p.locator('.err-text').count(), 0);
await b.close();
process.exit(bad ? 1 : 0);
