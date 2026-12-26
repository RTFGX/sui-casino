// Checks that bets the wallet cannot cover are disabled, with a hint: node e2e/low-funds.mjs <url> <out-prefix>
// An empty wallet, then the same wallet with 1 test SUI (bonus for 0.575 is allowed, for 1.15 is not).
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
const hint = (p) => p.locator('.hint', { hasText: 'Не хватает SUI' }).count();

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

await open(p, 'atlas');
await p.locator('button.get').click();
await p.waitForFunction(() => parseFloat(document.querySelector('.bal').textContent.replace(',', '.')) >= 1, null, { timeout: 120000 });
const key = await p.evaluate(() => localStorage.getItem('suicasino:browser-wallet-key'));
for (const [kind, q] of [['desktop', p], ['mobile', await connect(devices['iPhone 13'], key)]]) {
  check(`${kind} 1 SUI: bonus for 0.575 enabled`, await q.locator('.sb-buy').isEnabled(), true);
  await q.getByLabel('Больше').click();
  check(`${kind} 1 SUI: bonus for 1.15 disabled`, await q.locator('.sb-buy').isDisabled(), true);
  check(`${kind} 1 SUI: hint by the bonus`, await hint(q), 1);
  check(`${kind} 1 SUI: spin still enabled`, await q.locator('.sb-spin').isEnabled(), true);
  await q.locator('.sb-buy').scrollIntoViewIfNeeded();
  await q.screenshot({ path: `${out}-${kind}.png` });
}
await open(p, 'oracle');
await p.locator('.sb-spin').click();
await p.locator('.slot-verify').waitFor({ timeout: 60000 });
check('desktop 1 SUI: oracle spin goes through', await p.locator('.err-text').count(), 0);
await b.close();
process.exit(bad ? 1 : 0);
