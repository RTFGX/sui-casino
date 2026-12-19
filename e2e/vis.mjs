import { chromium } from 'playwright-core';
import { execSync } from 'child_process';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--proxy-server=' + process.env.HTTPS_PROXY, '--proxy-bypass-list=localhost;127.0.0.1'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
p.on('console', m => { if (m.type() === 'error' && !/slush|metadata|TUNNEL/.test(m.text())) console.log('console:', m.text().slice(0, 300)); });
p.on('pageerror', e => console.log('pageerror', e.message));
await p.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
await p.getByText('Connect Wallet', { exact: true }).click();
await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
await p.waitForSelector('code[data-addr]');
const addr = await p.getAttribute('code[data-addr]', 'data-addr');
execSync(`cd /home/user/sui-casino/deploy && NODE_USE_ENV_PROXY=1 node send.mjs ${addr} 700000000 2>/dev/null`, { stdio: 'inherit' });
await p.waitForTimeout(11000);
let i = 0;
for (const tab of ['Монетка', 'Кости', 'Краш']) {
  await p.getByRole('tab', { name: tab }).click();
  await p.getByRole('button', { name: 'Сделать ставку' }).click();
  await p.waitForTimeout(700);
  await p.locator('.card').first().screenshot({ path: `/tmp/v${i++}.png` });
  await p.waitForSelector('.result, .err', { timeout: 60000 });
  await p.locator('.card').first().screenshot({ path: `/tmp/v${i++}.png` });
  console.log(tab, '=>', (await p.locator('.result, .err').first().innerText()).replace(/\n/g, ' | '));
}
await b.close();
