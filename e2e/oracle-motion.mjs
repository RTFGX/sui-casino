// Checks on testnet that the Sky Oracle board moves from the click until the round lands, and comes back after a failed bet:
// node e2e/oracle-motion.mjs <url>
import { chromium } from 'playwright';
const [url = 'http://localhost:4173/'] = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {});
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
let bad = 0;
const check = (name, ok, note = '') => { if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', name, note); };
await p.goto(url + '#oracle', { waitUntil: 'load' });
await p.getByText('Connect Wallet', { exact: true }).first().click();
await p.getByRole('button', { name: /Кошелёк в браузере/ }).click();
await p.locator('button.get').click();
await p.waitForFunction(() => parseFloat(document.querySelector('.bal')?.textContent.replace(',', '.')) > 0.7, null, { timeout: 120000 });
await p.waitForTimeout(3000);
// from here on: the faucet's proof of work may run out of Wasm memory in a container, which says nothing about the slot
p.on('pageerror', (e) => check('page error', false, e.message));

/** Clicks spin and returns [first movement, longest pause before the new board starts landing, time the stream ran], ms. */
const motion = () => p.evaluate(() => new Promise((res) => {
  const grid = document.querySelector('.og-grid');
  const pos = () => [...grid.querySelectorAll('.og-tile, .og-tape')].map((e) => e.getBoundingClientRect().top.toFixed(1)).join();
  const t0 = performance.now();
  let prev = pos(), moved = t0, first = 0, pause = 0;
  document.querySelector('.sb-spin').click();
  const f = () => {
    const now = performance.now(), cur = pos();
    if (cur !== prev) { first ||= now - t0; pause = Math.max(pause, now - moved); moved = now; prev = cur; }
    if ((first && grid.querySelector('.og-rain.out')) || now - t0 > 60000) return res([first, pause, now - t0].map(Math.round));
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}));
const idle = () => p.waitForFunction(() => !document.querySelector('.sb-spin.busy'), null, { timeout: 240000 });
const board = () => p.locator('.og-tile img, .og-tile .orb').evaluateAll((l) => l.map((e) => e.getAttribute('src') ?? e.textContent).join('|'));

const [first, pause, ran] = await motion();
check('spin: moves at once', first > 0 && first < 250, `${first} ms`);
check('spin: never stops while waiting', pause < 250, `longest pause ${pause} ms, answer shown after ${ran} ms`);
await idle();
check('spin: round went through', await p.locator('.slot-verify').count() === 1 && await p.locator('.err-text').count() === 0);
check('spin: stream is gone, 30 tiles', await p.locator('.og-rain').count() === 0 && await p.locator('.og-tile').count() === 30);

await p.waitForTimeout(3000);
const before = await board();
await ctx.setOffline(true);
await p.locator('.sb-spin').click();
await p.locator('.err-text').waitFor({ timeout: 60000 });
await idle();
check('failed bet: previous board is back', await board() === before && await p.locator('.og-rain').count() === 0, await p.locator('.err-text').innerText());
await b.close();
process.exit(bad ? 1 : 0);
