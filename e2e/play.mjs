import { chromium } from 'playwright-core';
import { execSync } from 'child_process';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--proxy-server=' + process.env.HTTPS_PROXY + '', '--proxy-bypass-list=localhost;127.0.0.1'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
p.on('console', m => { if (m.type() === 'error' && !/slush|metadata|TUNNEL/.test(m.text())) console.log('console:', m.text().slice(0, 300)); });
await p.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
await p.getByText('Connect Wallet', { exact: true }).click();
await p.getByRole('button', { name: 'Unsafe Burner Wallet logo' }).click();
await p.waitForSelector('code[data-addr]');
const addr = await p.getAttribute('code[data-addr]', 'data-addr');
console.log('burner', addr);
execSync(`cd /home/user/sui-casino/deploy && NODE_USE_ENV_PROXY=1 node send.mjs ${addr} 600000000`, { stdio: 'inherit' });
await p.waitForTimeout(10000);
await p.waitForTimeout(2000);
console.log(await p.locator('.stats').innerText());
for (const tab of ['Монетка', 'Кости', 'Краш']) {
  await p.getByRole('tab', { name: tab }).click();
  await p.getByRole('button', { name: 'Сделать ставку' }).click();
  await p.waitForSelector('.result, .err', { timeout: 60000 });
  console.log(tab, '=>', (await p.locator('.result, .err').first().innerText()).replace(/\n/g, ' | '));
}
await p.screenshot({ path: '/tmp/s4.png', fullPage: true });
await b.close();
