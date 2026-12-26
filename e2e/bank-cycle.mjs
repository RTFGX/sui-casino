// Deposit, settlement, lock and withdrawal through the site. Needs a build whose
// tUSDC pool has a short epoch and lock (seconds), and a wallet that is an operator there.
// KEY=<suiprivkey...> node e2e/bank-cycle.mjs <url> <out-prefix>
import { chromium } from 'playwright';
const [url, out = '/tmp/cycle'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript((k) => { localStorage.setItem('suicasino:browser-wallet-key', k); localStorage.setItem('suicasino:coin', 'usdc'); }, process.env.KEY);
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(url + '#bank', { waitUntil: 'load' });
await p.getByText('Connect Wallet', { exact: true }).first().click();
await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
const card = p.locator('.b-cols .p-card').first();
const log = async (step) => console.log(`-- ${step}:`, (await card.innerText()).replace(/\n+/g, ' | '));
const press = async (name, timeout = 90000) => { await card.getByRole('button', { name }).click({ timeout }); await card.locator('.ok-text, .err-text').waitFor({ timeout: 30000 }); };
await p.locator('.b-cols input').fill('50');
await press('Внести в банк'); await log('deposit requested');
await p.screenshot({ path: `${out}-pending.png`, fullPage: true });
await press('Получить долю'); await log('share received');
await card.getByRole('button', { name: 'Вывести' }).click();
await log('locked');
await card.getByRole('button', { name: 'Всё' }).click({ timeout: 90000 });
await press('Подать заявку на вывод'); await log('withdrawal requested');
await press('Забрать деньги'); await log('money received');
await b.close();
