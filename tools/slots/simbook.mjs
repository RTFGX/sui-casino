import { makeStrips, grid, evalBase, evalExpand, SCATTER, FREE_SPINS, MAX_FREE, MAX_WIN_X } from './book.mjs';
const counts = JSON.parse(process.argv[2]);
const N = +process.argv[3] || 2e6;
const strips = makeStrips(counts);
// fast xorshift
let x = 88172645463325252n; let s32 = 2463534242;
const rnd = n => { s32 ^= s32 << 13; s32 >>>= 0; s32 ^= s32 >>> 17; s32 ^= s32 << 5; s32 >>>= 0; return s32 % n; };
let total = 0, base = 0, fsTot = 0, trig = 0, hits = 0, capped = 0; const big = [0,0,0,0];
const spin = () => grid(strips, strips.map(s => rnd(s.length)));
for (let t = 0; t < N; t++) {
  const g = spin(); const b = evalBase(g);
  let w = b.win / 10 + SCATTER[Math.min(b.books,5)]; // x total bet
  base += w;
  if (b.books >= 3) {
    trig++; const sp = rnd(9); let left = FREE_SPINS, done = 0, fw = 0;
    while (left > 0) {
      left--; done++;
      const g2 = spin(); const b2 = evalBase(g2);
      fw += b2.win / 10 + SCATTER[Math.min(b2.books,5)] + evalExpand(g2, sp).win / 10;
      if (b2.books >= 3 && done + left + FREE_SPINS <= MAX_FREE) left += FREE_SPINS;
    }
    w += fw; fsTot += fw;
  }
  if (w > MAX_WIN_X) { w = MAX_WIN_X; capped++; }
  if (w > 0) hits++;
  if (w >= 100) big[0]++; if (w >= 500) big[1]++; if (w >= 1000) big[2]++;
  total += w;
}
console.log(JSON.stringify({ RTP: +(total/N*100).toFixed(3), base: +(base/N*100).toFixed(2), fs: +(fsTot/N*100).toFixed(2), trig: Math.round(N/trig), hit: +(hits/N).toFixed(3), x100: big[0], x500: big[1], x1000: big[2], capped, lens: strips.map(s=>s.length) }));
