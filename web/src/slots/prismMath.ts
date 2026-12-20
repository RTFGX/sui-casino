// Prism math. Must match casino/sources/prism.move exactly. Tools: tools/slots/prism.mjs, exactprism.c.
import { bcs } from '@mysten/sui/bcs';

export const PrismBcs = bcs.struct('PrismSpin', {
  player: bcs.Address, bet: bcs.u64(), stops: bcs.vector(bcs.u8()), respins: bcs.vector(bcs.u8()),
  units: bcs.u64(), payout: bcs.u64(), capped: bcs.bool(),
});

export const STRIPS: number[][] = [[0,3,6,1,4,2,5,5,0,3,1,4,2,2,0,3,1,4,2,0,3,1,4,2,0,3,1,1,2,0,0],[2,5,0,3,6,1,4,7,2,5,0,3,6,1,4,4,2,5,0,3,6,1,1,4,2,5,0,3,6,6,1,4,2,5,0,3,3,1,4,2,5,0,0,3,1,4,2,5,0,3,1,4,2,2,0,3,1,4,2,0,3,1,4,4,2,0,3,1,1,4,2,0,3,1,4,2,0,3,3,1,4,2,0,0,3,1,2,0,3,1,2,2,0,1,2,0,1,0,1,1,0],[4,7,2,5,0,3,6,1,1,4,2,5,0,3,6,6,1,4,2,5,0,3,3,6,1,4,2,5,0,0,3,6,1,4,2,5,5,0,3,1,4,2,2,5,0,3,1,4,2,0,3,1,4,4,2,0,3,1,1,4,2,0,3,1,4,2,0,3,3,1,4,2,0,0,3,1,4,2,0,3,1,4,2,2,0,3,1,2,0,3,1,2,0,1,1,2,0,1,0,1,0],[6,1,4,7,2,5,0,3,3,6,1,4,2,5,0,0,3,6,1,4,2,5,5,0,3,6,1,4,2,2,5,0,3,6,1,4,2,5,0,3,1,4,4,2,5,0,3,1,1,4,2,0,3,1,4,2,0,3,3,1,4,2,0,0,3,1,4,2,0,3,1,4,2,2,0,3,1,4,2,0,3,1,4,2,0,3,1,1,2,0,3,1,2,0,1,2,0,0,1,0,1],[0,3,6,1,4,2,5,5,0,3,1,4,2,2,0,3,1,4,2,0,3,1,4,2,0,3,1,1,2,0,0]];
export const WILD = 7;
export const PAY: number[][] = [
  [0, 0, 0, 5, 10, 25], [0, 0, 0, 5, 10, 25], [0, 0, 0, 7, 15, 40], [0, 0, 0, 8, 20, 50], [0, 0, 0, 10, 25, 60], [0, 0, 0, 12, 60, 120], [0, 0, 0, 25, 100, 250],
];
export const LINES = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 1, 2, 1], [1, 2, 1, 0, 1], [0, 1, 1, 1, 0],
];
export const RTP = 95.99;
export const MAX_WIN_X = 500;
export const MAX_BET = 0.1;

export type PLine = { line: number; sym: number; count: number; pay: number; dir: 'l' | 'r'; cells: [number, number][] };
export type PEval = { grid: number[][]; wild: number; newWild: number; lines: PLine[]; units: number };

export const gridOf = (stops: number[]) => STRIPS.map((s, r) => [0, 1, 2].map((i) => s[(stops[r] + i) % s.length]));

export function evalPrism(stops: number[], held: number): PEval {
  const grid = gridOf(stops);
  let wild = held;
  grid.forEach((col, r) => { if (col.includes(WILD)) wild |= 1 << r; });
  const sym = (r: number, row: number) => ((wild >> r) & 1 ? WILD : grid[r][row]);
  const lines: PLine[] = [];
  LINES.forEach((ln, li) => {
    const a = sym(0, ln[0]);
    let n = 1;
    for (let r = 1; r < 5; r++) { const s = sym(r, ln[r]); if (s === a || s === WILD) n++; else break; }
    if (PAY[a][n]) lines.push({ line: li, sym: a, count: n, pay: PAY[a][n], dir: 'l', cells: Array.from({ length: n }, (_, r) => [r, ln[r]] as [number, number]) });
    if (n < 5) {
      const b = sym(4, ln[4]);
      let m = 1;
      for (let r = 3; r >= 0; r--) { const s = sym(r, ln[r]); if (s === b || s === WILD) m++; else break; }
      if (PAY[b][m]) lines.push({ line: li, sym: b, count: m, pay: PAY[b][m], dir: 'r', cells: Array.from({ length: m }, (_, k) => [4 - k, ln[4 - k]] as [number, number]) });
    }
  });
  return { grid, wild, newWild: wild & ~held, lines, units: lines.reduce((a, l) => a + l.pay, 0) };
}

/** The whole round as the contract plays it. */
export function playPrism(stops: number[], respins: number[]) {
  const steps: { stops: number[]; held: number; e: PEval }[] = [];
  let held = 0;
  const all = [stops];
  for (let k = 0; k < respins.length; k += 5) all.push(respins.slice(k, k + 5));
  for (const s of all) { const e = evalPrism(s, held); steps.push({ stops: s, held, e }); held = e.wild; }
  return steps;
}

/** Local round for the hidden demo mode. forceWild: start with a prism. */
export function demoPrism(betMist: number, forceWild: boolean) {
  const draw = (r: number) => Math.floor(Math.random() * STRIPS[r].length);
  let stops = [0, 1, 2, 3, 4].map(draw);
  if (forceWild) while (!evalPrism(stops, 0).wild) stops = [0, 1, 2, 3, 4].map(draw);
  let e = evalPrism(stops, 0); let units = e.units; let held = e.wild; let nw = e.wild; let n = 0;
  const respins: number[] = []; const cur = [...stops];
  while (nw && n < 3) {
    n++;
    for (let r = 0; r < 5; r++) if (!((held >> r) & 1)) cur[r] = draw(r);
    respins.push(...cur);
    e = evalPrism(cur, held); units += e.units; nw = e.wild & ~held; held |= e.wild;
  }
  const full = Math.floor((betMist * units) / 10);
  const payout = Math.min(full, betMist * MAX_WIN_X);
  return PrismBcs.serialize({ player: '0x0', bet: BigInt(betMist), stops, respins, units: BigInt(units), payout: BigInt(payout), capped: payout < full }).toBytes();
}
