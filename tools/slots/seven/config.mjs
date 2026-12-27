// The only place where the numbers of the seven slots are set. `node gen.mjs` writes them
// to the C simulator (tables.h), the contracts (casino/sources) and the site (web/src/slots/seven/tables.ts).
//
// Pays are in 1/100 of the bet. A cell table has 1024 entries, one u16 draw picks one; `w` are the
// weights of the codes 0, 1, 2, ... and must add up to 1024. Reel strips have 64 stops.

/** Strip of 64 symbols: count[s] pieces of symbol s, spread evenly; `clump` lists symbols laid in runs of that length. */
export function strip(count, clump = {}, shift = 0) {
  const items = [];
  count.forEach((n, s) => {
    const len = clump[s] ?? 1, runs = Math.ceil(n / len);
    for (let k = 0, left = n; k < runs; k++, left -= len) items.push({ pos: (k + 0.5) / runs + ((s * 0.618 + shift * 0.37) % 1) / runs / 1.5, s, n: Math.min(len, left) });
  });
  items.sort((a, b) => a.pos - b.pos || a.s - b.s);
  const out = items.flatMap((i) => Array(i.n).fill(i.s));
  if (out.length !== 64) throw new Error('strip has ' + out.length + ' stops');
  return out;
}

/** Gives symbol 0 what is left of the 64 stops. */
const fill = (a) => [64 - a.reduce((x, y) => x + y, 0), ...a.slice(1)];

/** Most free spins in a round (keeps the gas of the longest round within the budget). */
export const FREE_CAP = 30;
export const MAX_X = 5000;

export const pearl = {
  // 0-4 = 10 J Q K A, 5 starfish, 6 anchor, 7 turtle, 8 chest, 9 pearl shell, 10 helmet (scatter), 11 diver (wild, bonus only)
  lines: [1,1,1,1,1, 0,0,0,0,0, 2,2,2,2,2, 0,1,2,1,0, 2,1,0,1,2, 1,0,0,0,1, 1,2,2,2,1, 0,0,1,2,2, 2,2,1,0,0, 1,0,1,2,1],
  // [symbol][0..5 of a kind]
  pay: [[0,0,0,100,500,2000],[0,0,0,100,500,2000],[0,0,0,100,500,2000],[0,0,0,250,1000,3000],[0,0,0,300,1000,3000],[0,0,0,600,2500,8000],[0,0,0,1000,3500,10000],[0,0,0,1500,5000,15000],[0,0,150,2000,8000,40000],[0,0,0,750,2500,8000],[0,0,0,0,0,0],[0,0,0,0,0,0]],
  base: [0,1,2,3,4].map((r) => strip(fill([0,10,9,8,7,5,4,3,2,4,2,0]), { 9: 2 }, r)),
  free: [0,1,2,3,4].map((r) => strip(fill([0,8,8,7,6,5,5,3,3,9,0,[1,1,2,1,1][r]]), { 9: 3 }, r + 5)),
  spins: [0, 0, 0, 10, 15, 20],
  // value of a pearl, 1/100 bet
  val: [100, 200, 300, 500, 1000, 1500, 3000, 20000],
  valW: [406, 290, 174, 82, 43, 21, 7, 1],
  level: [1, 2, 3, 10],
  buySpins: 12,
};

export const honey = {
  // 0-6 symbols, 7 scatter
  w: [282, 212, 157, 122, 98, 77, 69, 7],
  wf: [294, 212, 158, 119, 97, 76, 61, 7],
  // by cluster size 5..15+
  pay: [[25,35,45,60,75,120,180,300,500,800,1500],[30,40,50,65,85,140,240,350,600,1000,2000],[40,50,60,75,100,180,300,500,800,1500,3000],[50,60,80,100,125,220,400,700,1200,2000,4000],[75,100,125,150,200,350,600,1000,1800,3000,6000],[100,125,150,200,250,500,1000,1800,3000,5000,8000],[150,200,300,400,500,1000,2000,3500,6000,8000,12000]],
  spins: [0,0,0,10,12,15,20,30],
  maxSpot: 6, // x32
  buySpins: 12,
};

export const fjord = {
  // 0-5 = 9 10 J Q K A, 6 horn, 7 shield, 8 axe, 9 ship, 10 wild (reels 2-5), 11 scatter
  heights: [2,3,4,5,6,7], hw: [120, 210, 230, 220, 150, 94],
  wEdge: [160, 152, 142, 130, 116, 100, 80, 60, 40, 22, 0, 22],
  wMid: [156, 148, 138, 126, 114, 98, 78, 58, 39, 21, 26, 22],
  pay: [[0,0,0,3,6,10,20],[0,0,0,3,6,10,20],[0,0,0,4,6,12,25],[0,0,0,5,10,15,30],[0,0,0,6,12,20,40],[0,0,0,6,15,30,60],[0,0,0,12,30,60,120],[0,0,0,15,45,90,180],[0,0,0,35,75,150,350],[0,0,20,75,200,400,1500],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]],
  spins: 12, spinsExtra: 5, retrig: 5,
  buySpins: 15,
};

export const caravan = {
  // 0-4 = 10 J Q K A, 5 teapot, 6 lamp, 7 tent, 8 camel, 9 wild, 10 sun coin
  lines: [1,1,1,1,1, 0,0,0,0,0, 2,2,2,2,2, 0,1,2,1,0, 2,1,0,1,2, 1,0,0,0,1, 1,2,2,2,1, 0,0,1,2,2, 2,2,1,0,0, 1,0,1,2,1, 1,2,1,0,1, 0,1,1,1,0, 2,1,1,1,2, 0,1,0,1,0, 2,1,2,1,2, 1,1,0,1,1, 1,1,2,1,1, 0,0,2,0,0, 2,2,0,2,2, 0,2,2,2,0],
  pay: [[0,0,0,50,125,500],[0,0,0,50,125,500],[0,0,0,60,150,500],[0,0,0,80,250,800],[0,0,0,80,250,800],[0,0,0,150,500,2000],[0,0,0,250,800,3000],[0,0,0,350,1200,4000],[0,0,0,600,2200,8000],[0,0,0,750,2500,12500],[0,0,0,0,0,0]],
  reels: [0,1,2,3,4].map((r) => strip(fill([0,10,9,8,7,5,5,4,4, r === 0 ? 0 : 2, r % 4 ? 5 : 6]), { 10: 3, 8: 2 }, r)),
  // coin values: 1/100 bet; the last three are the Mini, Minor and Major prizes
  val: [100, 200, 300, 400, 500, 800, 1000, 1500, 2000, 5000, 15000],
  valW: [380, 250, 150, 90, 60, 40, 24, 12, 12, 5, 1],
  grand: 100000,
  // of 1024: a free cell gets a coin during respins
  hit: 56,
  buyCoins: 8,
};

export const gelato = {
  // 0-8 symbols, 9 scatter, 10.. bombs (bonus only)
  w: [220, 179, 148, 122, 102, 85, 67, 47, 29, 25],
  wf: [223, 179, 143, 119, 97, 81, 64, 44, 27, 13, 8, 7, 5, 4, 4, 3, 1, 1, 1],
  mult: [2, 3, 5, 8, 10, 15, 25, 50, 100],
  pay: [[25,75,200],[40,90,400],[50,100,500],[80,120,800],[100,150,1000],[150,200,1200],[200,500,1500],[250,1000,2500],[1200,3000,6000]],
  scat: [0,0,0,0,300,500,10000],
  spins: 10, retrig: 5,
  buySpins: 12,
};

export const cats = {
  // 0-4 = 10 J Q K A, 5 fish, 6 yarn, 7 black cat, 8 white cat, 9 ginger cat, 10 wild (reels 2-4), 11 scatter (reels 1, 3, 5)
  lines: caravan.lines,
  pay: [[0,0,0,20,50,150],[0,0,0,20,50,150],[0,0,0,25,50,150],[0,0,0,30,70,200],[0,0,0,30,70,200],[0,0,0,60,150,400],[0,0,0,80,200,600],[0,0,0,100,300,1000],[0,0,0,150,500,1500],[0,0,0,250,800,3000],[0,0,0,0,0,0],[0,0,0,0,0,0]],
  base: [0,1,2,3,4].map((r) => strip(fill([0,8,8,8,7,6,6,5,4,4, [0, 2, 3, 2, 0][r], [4, 0, 4, 0, 3][r]]), {}, r)),
  free: [0,1,2,3,4].map((r) => strip(fill([0,10,9,8,7,6,5,4,4,3, [0, 2, 1, 2, 0][r], 0]), {}, r)),
  scatPay: 500,
  // chances of a x2 and a x3 cat, of 4
  three: 1,
  // free spins = sum of nine draws of 1, 2, 3 (of 4: 2 / 1 / 1)
  roof: [1, 1, 2, 3],
  buySpins: 0,
};

export const tea = {
  // 0-3 low, 4-7 high, 8 wild, 9 scatter; +16 = gold frame (reels 2-4)
  wEdge: [175, 168, 158, 146, 122, 103, 84, 54, 0, 14],
  wMid: [152, 147, 138, 129, 109, 93, 76, 50, 4, 14], // rest is gold
  wGold: [20, 20, 18, 17, 14, 11, 8, 4],
  // free spins: much more gold
  fEdge: [175, 168, 158, 146, 122, 103, 84, 54, 0, 14],
  fMid: [116, 112, 105, 99, 83, 71, 58, 38, 4, 14],
  fGold: [56, 55, 51, 47, 40, 33, 26, 16],
  pay: [[0,0,0,1,3,6],[0,0,0,1,3,6],[0,0,0,2,4,8],[0,0,0,2,4,10],[0,0,0,4,10,25],[0,0,0,4,12,35],[0,0,0,8,20,60],[0,0,0,10,35,110]],
  mBase: [1, 2, 3, 5], mFree: [2, 4, 6, 10],
  spins: 12, spinsExtra: 2,
  buySpins: 18,
};

/** House edge in 1/100 of a percent, below 100% - RTP of the last ./run.sh: [spin, bought bonus]. */
export const edgeBps = { pearl: [370, 580], honey: [430, 470], fjord: [370, 420], caravan: [380, 0], gelato: [350, 1030], cats: [390, 510], tea: [390, 640] };
