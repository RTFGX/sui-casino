// Bets of a wallet whose SUI is split between coins and the address balance so that neither part alone covers the
// 0.3 SUI gas budget of Sky Oracle. Testnet: KEY=<suiprivkey...> node e2e/split-gas.mjs <url>
// The wallet needs 0.35-0.5 SUI and 5 tUSDC; run `node deploy/split-sui.mjs <MIST>` with the same KEY first.
import { chromium } from 'playwright';
const [url = 'http://localhost:4173/'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
let bad = 0;
for (const coin of ['usdc', 'sui']) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.addInitScript(([k, c]) => { localStorage.setItem('suicasino:browser-wallet-key', k); localStorage.setItem('suicasino:coin', c); }, [process.env.KEY, coin]);
  const p = await ctx.newPage();
  await p.goto(url + '#oracle', { waitUntil: 'load' });
  await p.getByText('Connect Wallet', { exact: true }).first().click();
  await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
  await p.locator('.sb-spin:enabled').waitFor({ timeout: 30000 });
  await p.locator('.sb-spin').click();
  await p.waitForSelector('.sb-spin.busy');
  await p.waitForSelector('.sb-spin:not(.busy)', { timeout: 60000 });
  const err = (await p.locator('.err-text').allInnerTexts()).join(' '), res = await p.locator('a.slot-verify').first().innerText().catch(() => '');
  if (err || !res) bad++;
  console.log(err || !res ? 'FAIL' : 'OK  ', `oracle in ${coin}`, err || res);
  await ctx.close();
}
await b.close();
process.exit(bad ? 1 : 0);
