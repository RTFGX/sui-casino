// The tUSDC faucet and a bonus bought in tUSDC, on testnet: KEY=<suiprivkey...> node e2e/bonus-usdc.mjs <url>
import { chromium } from 'playwright';
const [url = 'http://localhost:4173/'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
let bad = 0;
const check = (ok, name, info = '') => { if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', name, info); };
const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
await ctx.addInitScript((k) => { localStorage.setItem('suicasino:browser-wallet-key', k); localStorage.setItem('suicasino:coin', 'usdc'); }, process.env.KEY);
const p = await ctx.newPage();
const bal = async () => parseFloat((await p.locator('.bal').innerText()).replace(/\s/g, '').replace(',', '.'));
await p.goto(url + '#atlas', { waitUntil: 'load' });
await p.getByText('Connect Wallet', { exact: true }).first().click();
await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
await p.waitForFunction(() => /\d/.test(document.querySelector('.bal')?.textContent), null, { timeout: 30000 });
if (!(await p.locator('.wallet-pill .cur').innerText()).includes('tUSDC')) { await p.locator('.wallet-pill .cur').click(); await p.waitForFunction(() => /\d/.test(document.querySelector('.bal').textContent)); }
const before = await bal();
await p.locator('button.get').click();
await p.waitForFunction((v) => parseFloat(document.querySelector('.bal').textContent.replace(/\s/g, '').replace(',', '.')) > v, before + 900, { timeout: 40000 });
const full = await bal();
check(Math.abs(full - before - 1000) < 0.01, 'faucet gives 1000 tUSDC', `${before} -> ${full}`);
await p.locator('.sb-buy').click();
await p.locator('.slot-stage').getByRole('button', { name: /^Купить/ }).click();
await p.waitForSelector('.slot-fs', { timeout: 60000 });
check(Math.abs(full - (await bal()) - 100) < 0.01, 'bonus takes 100 tUSDC and free spins start');
check(!(await p.locator('.err-text').count()), 'no error');
await b.close();
process.exit(bad ? 1 : 0);
