// Visual check of a slot in demo mode: node e2e/slotdemo.mjs <url> <out-prefix> <width> <height> [clicks]
import { chromium } from 'playwright';
const [url, out, w, h, clicks = '1'] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
p.on('console', (m) => { if (m.type() === 'error' && !/slush|metadata|TUNNEL|ERR_|fullnode|Failed to load/.test(m.text())) console.log('console:', m.text().slice(0, 300)); });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto(url, { waitUntil: 'load' });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}-0.png` });
for (let i = 0; i < +clicks; i++) {
  await p.locator('.sb-spin').click();
  for (const t of [300, 1200, 2200, 3500]) { await p.waitForTimeout(t === 300 ? 300 : t - [300, 1200, 2200, 3500][[300, 1200, 2200, 3500].indexOf(t) - 1]); await p.screenshot({ path: `${out}-${i}-${t}.png` }); }
}
if (process.env.LONG) { for (let k = 0; k < +process.env.LONG; k++) { await p.waitForTimeout(2500); await p.screenshot({ path: `${out}-L${k}.png` }); } }
await b.close();
