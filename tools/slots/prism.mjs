// Prism (expanding-wild respin mechanic): 5x3, 10 lines paying both ways,
// wild only on reels 2-4, expands, holds and gives a respin (max 3).
export const NSYM = 8; // 0..6 gems, 7 = wild
export const WILD = 7;
export const PAY = [ // x line bet, index = count
  [0,0,0,5,10,25],[0,0,0,5,10,25],[0,0,0,7,15,40],[0,0,0,8,20,50],[0,0,0,10,25,60],[0,0,0,12,60,120],[0,0,0,25,100,250],
];
export const LINES = [
  [1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],
  [0,0,1,2,2],[2,2,1,0,0],[1,0,1,2,1],[1,2,1,0,1],[0,1,1,1,0],
];
export function makeStrips(counts) {
  return counts.map((c, r) => {
    const s = []; const left = c.slice(); let k = r * 2;
    while (left.some(x => x > 0)) {
      for (let i = 0; i < NSYM; i++) { const j = (i * 3 + k) % NSYM; if (left[j] > 0) { s.push(j); left[j]--; } }
      k += 5;
    }
    return s;
  });
}
