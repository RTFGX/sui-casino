// Star Atlas (book mechanic): 5x3, 10 lines, book = wild + scatter, 10 free spins
// with a random expanding symbol. Shared math: reel strips, paytable, evaluation.
export const NSYM = 10; // 0..4 low (10,J,Q,K,A), 5..8 high, 9 = book
export const BOOK = 9;
export const PAY = [ // x line bet, index = count (0..5)
  [0,0,0,5,25,100],[0,0,0,5,25,100],[0,0,0,5,25,100],
  [0,0,0,5,40,150],[0,0,0,5,40,150],
  [0,0,5,30,100,750],[0,0,5,30,100,750],[0,0,5,40,400,2000],[0,0,10,100,1000,5000],
];
export const SCATTER = [0,0,0,2,20,200]; // x total bet
export const LINES = [
  [1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],
  [1,2,2,2,1],[1,0,0,0,1],[2,2,1,0,0],[0,0,1,2,2],[2,1,1,1,0],
];
export const FREE_SPINS = 10, MAX_FREE = 50, MAX_WIN_X = 5000;
// counts per symbol per reel
export function makeStrips(counts) {
  return counts.map((c, r) => {
    const s = [];
    // round-robin spread so equal symbols are not clumped; deterministic
    const left = c.slice();
    let k = r;
    while (left.some(x => x > 0)) {
      for (let i = 0; i < NSYM; i++) { const j = (i * 7 + k) % NSYM; if (left[j] > 0) { s.push(j); left[j]--; } }
      k += 3;
    }
    return s;
  });
}
export function grid(strips, stops) { // g[reel][row]
  return strips.map((s, r) => [0,1,2].map(i => s[(stops[r] + i) % s.length]));
}
// returns {lineWin (x line bet), lines:[[lineIdx,sym,count,pay]], books}
export function evalBase(g) {
  let win = 0; const lines = [];
  LINES.forEach((L, li) => {
    let sym = -1, n = 0;
    for (let r = 0; r < 5; r++) {
      const s = g[r][L[r]];
      if (s === BOOK) { n++; continue; }
      if (sym === -1) { sym = s; n++; continue; }
      if (s === sym) { n++; continue; }
      break;
    }
    if (sym === -1) return; // all books: scatter only
    const p = PAY[sym][n];
    if (p > 0) { win += p; lines.push([li, sym, n, p]); }
  });
  let books = 0; for (let r = 0; r < 5; r++) for (let i = 0; i < 3; i++) if (g[r][i] === BOOK) books++;
  return { win, lines, books };
}
// expanding symbol win in free spins (x line bet): reels containing sym, pays on all 10 lines
export function evalExpand(g, sym) {
  let n = 0; const reels = [];
  for (let r = 0; r < 5; r++) if (g[r].includes(sym)) { n++; reels.push(r); }
  const p = PAY[sym][n];
  return p > 0 ? { win: p * 10, reels } : { win: 0, reels: [] };
}
