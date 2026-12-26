// Star Atlas math. Must match casino/sources/star_atlas.move exactly
// (reel strips, paytable, paylines). Simulator: tools/slots/book.mjs.
import { bcs } from '@mysten/sui/bcs';

export const AtlasBcs = bcs.struct('AtlasSpin', {
  player: bcs.Address, bet: bcs.u64(), stops: bcs.vector(bcs.u8()), special: bcs.u8(), free_stops: bcs.vector(bcs.u8()),
  units: bcs.u64(), payout: bcs.u64(), capped: bcs.bool(),
});

export const STRIPS: number[][] = [[0,7,4,1,8,5,2,9,6,3,3,0,7,4,1,8,5,2,6,6,3,0,4,1,5,2,3,0,4,1,2,2,3,0,1,0,1,0],[1,8,5,2,9,6,3,0,7,4,4,1,8,5,2,6,3,0,7,4,1,5,2,6,3,0,0,4,1,2,3,3,0,1,2,0,1,0],[2,9,6,3,0,7,4,1,8,5,5,2,6,3,0,7,4,1,8,5,2,6,3,0,4,1,1,2,3,0,4,1,2,3,0,1,0,0],[3,0,7,4,1,8,5,2,9,6,6,3,0,7,4,1,8,5,2,6,3,0,4,1,5,2,2,3,0,4,1,2,3,0,1,0,1,0],[4,1,8,5,2,9,6,3,0,7,7,4,1,8,5,2,6,3,0,0,4,1,5,2,6,3,3,0,4,1,2,3,0,1,2,0,1,0]];
export const L = 38;
export const BOOK = 9;
/** x line bet (= bet / 10), index = count */
export const PAY: number[][] = [
  [0, 0, 0, 5, 25, 100], [0, 0, 0, 5, 25, 100], [0, 0, 0, 5, 25, 100],
  [0, 0, 0, 5, 40, 150], [0, 0, 0, 5, 40, 150],
  [0, 0, 5, 30, 100, 750], [0, 0, 5, 30, 100, 750], [0, 0, 5, 40, 400, 2000], [0, 0, 10, 100, 1000, 5000],
];
/** in line bets */
export const SCATTER = [0, 0, 0, 20, 200, 2000];
export const LINES = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [1, 2, 2, 2, 1], [1, 0, 0, 0, 1], [2, 2, 1, 0, 0], [0, 0, 1, 2, 2], [2, 1, 1, 1, 0],
];
export const RTP = 96.29;
export const MAX_WIN_X = 5000;
export const MAX_BET = 0.1;

export type LineWin = { line: number; sym: number; count: number; pay: number; cells: [number, number][] };
export type SpinEval = {
  grid: number[][];
  lines: LineWin[];
  books: number;
  bookCells: [number, number][];
  scatter: number;
  expand: { sym: number; reels: number[]; pay: number } | null;
  units: number;
};

export const gridOf = (stops: number[]) => STRIPS.map((s, r) => [0, 1, 2].map((i) => s[(stops[r] + i) % L]));

export function evalSpin(stops: number[], special = 255): SpinEval {
  const grid = gridOf(stops);
  const lines: LineWin[] = [];
  LINES.forEach((ln, li) => {
    let sym = -1, n = 0;
    for (let r = 0; r < 5; r++) {
      const s = grid[r][ln[r]];
      if (s === BOOK) { n++; continue; }
      if (sym === -1) { sym = s; n++; continue; }
      if (s === sym) { n++; continue; }
      break;
    }
    if (sym < 0) return;
    const pay = PAY[sym][n];
    if (pay > 0) lines.push({ line: li, sym, count: n, pay, cells: Array.from({ length: n }, (_, r) => [r, ln[r]] as [number, number]) });
  });
  const bookCells: [number, number][] = [];
  grid.forEach((col, r) => col.forEach((s, i) => { if (s === BOOK) bookCells.push([r, i]); }));
  const books = bookCells.length;
  const scatter = SCATTER[Math.min(5, books)];
  let expand: SpinEval['expand'] = null;
  if (special < BOOK) {
    const reels = [0, 1, 2, 3, 4].filter((r) => grid[r].includes(special));
    const p = PAY[special][reels.length];
    if (p > 0) expand = { sym: special, reels, pay: p * 10 };
  }
  const units = lines.reduce((a, l) => a + l.pay, 0) + scatter + (expand?.pay ?? 0);
  return { grid, lines, books, bookCells, scatter, expand, units };
}

/** Free spin schedule exactly as the contract: `count` spins, +10 on 3+ books while total <= 50. */
export function freeSchedule(free: number[][], special: number, count: number) {
  let left = count, done = 0;
  return free.map((s) => {
    left--; done++;
    const e = evalSpin(s, special);
    let retrigger = false;
    if (e.books >= 3 && done + left + 10 <= 50) { left += 10; retrigger = true; }
    return { stops: s, e, retrigger, total: done + left };
  });
}

/** Local round for the hidden demo mode (?demo, ?demo=fs). Same rules as the contract. */
/** Bonus buy: price = bet * 100; the contract needs 10% of the bank >= 10 x price. RTP 92.9% uncapped, 91.4% at the smallest bank. */
export const BUY_PRICE_X = 100, BUY_MIN_CAP_X = 10, BUY_RTP = 92.9, BUY_RTP_MIN = 91.4;
/** A bought bonus: 15 spins, expanding symbol never the ace (4) or the owl (7). */
export const FREE_SPINS = 10, BUY_FREE_SPINS = 15;
export const BUY_SPECIALS = [0, 1, 2, 3, 5, 6, 8];
export const buyPriceMist = (betMist: number) => betMist * BUY_PRICE_X;

/** Demo round of a bought bonus: no base spin, empty stops (as on-chain). */
export function demoAtlasBuy(betMist: number) {
  const rnd = () => [0, 1, 2, 3, 4].map(() => Math.floor(Math.random() * L));
  const special = BUY_SPECIALS[Math.floor(Math.random() * BUY_SPECIALS.length)];
  const free: number[] = [];
  let units = 0, left = BUY_FREE_SPINS, done = 0;
  while (left > 0) {
    left--; done++;
    const s = rnd(); free.push(...s);
    const e = evalSpin(s, special); units += e.units;
    if (e.books >= 3 && done + left + 10 <= 50) left += 10;
  }
  const full = Math.floor((betMist * units) / 10);
  const payout = Math.min(full, betMist * MAX_WIN_X);
  return AtlasBcs.serialize({ player: '0x0', bet: BigInt(buyPriceMist(betMist)), stops: [], special, free_stops: free, units: BigInt(units), payout: BigInt(payout), capped: payout < full }).toBytes();
}

export function demoAtlas(betMist: number, forceFs: boolean) {
  const rnd = () => [0, 1, 2, 3, 4].map(() => Math.floor(Math.random() * L));
  let stops = rnd();
  if (forceFs) while (evalSpin(stops).books < 3) stops = rnd();
  let units = evalSpin(stops).units;
  let special = 255;
  const free: number[] = [];
  if (evalSpin(stops).books >= 3) {
    special = Math.floor(Math.random() * 9);
    let left = 10, done = 0;
    while (left > 0) {
      left--; done++;
      const s = rnd(); free.push(...s);
      const e = evalSpin(s, special); units += e.units;
      if (e.books >= 3 && done + left + 10 <= 50) left += 10;
    }
  }
  const full = Math.floor((betMist * units) / 10);
  const payout = Math.min(full, betMist * MAX_WIN_X);
  return AtlasBcs.serialize({ player: '0x0', bet: BigInt(betMist), stops, special, free_stops: free, units: BigInt(units), payout: BigInt(payout), capped: payout < full }).toBytes();
}
