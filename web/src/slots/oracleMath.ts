// Sky Oracle math. Must match casino/sources/oracle.move exactly. Simulator: tools/slots/oracle.c.
import { bcs } from '@mysten/sui/bcs';

export const OracleBcs = bcs.struct('OracleSpin', {
  player: bcs.Address, bet: bcs.u64(), cells: bcs.vector(bcs.u8()), free: bcs.u64(), units: bcs.u64(), payout: bcs.u64(), capped: bcs.bool(),
});

export const COLS = 6, ROWS = 5, SCATTER = 9, ORB = 10;
export const W_BASE = [145, 135, 123, 110, 97, 84, 73, 63, 53, 16, 3, 3, 2, 2, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
export const W_FREE = [161, 149, 133, 110, 92, 77, 65, 56, 46, 10, 10, 8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1, 1, 0, 0];
/** 1/100 of bet for 8-9, 10-11, 12+ */
export const PAY = [[25, 75, 200], [40, 90, 400], [50, 100, 500], [80, 120, 800], [100, 150, 1000], [150, 200, 1200], [200, 500, 1500], [250, 1000, 2500], [1000, 2500, 5000]];
export const SCAT = [0, 0, 0, 0, 300, 500, 10000];
export const MULT = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 50, 100, 250, 500];
export const RTP = 95.9;
export const MAX_WIN_X = 5000;
export const MAX_BET = 0.1;
const MAX_TUMBLES = 30;

export const tier = (n: number) => (n >= 12 ? 2 : n >= 10 ? 1 : 0);
export type Win = { sym: number; count: number; pay: number };
export type Step = { before: number[]; wins: Win[]; remove: boolean[]; after: number[]; fall: number[]; fresh: boolean[] };
export type SpinPlay = { first: number[]; steps: Step[]; final: number[]; pay: number; msum: number; scat: number; free: boolean; totalMult: number; units: number };

/** Index of cell (column c, row r from top). */
export const idx = (c: number, r: number) => c * ROWS + r;

function playOne(take: () => number, free: boolean): Omit<SpinPlay, 'totalMult' | 'units'> {
  let grid = Array.from({ length: COLS * ROWS }, take);
  const first = [...grid];
  const scat = grid.filter((v) => v === SCATTER).length;
  const steps: Step[] = [];
  let pay = 0;
  for (let k = 0; k < MAX_TUMBLES; k++) {
    const cnt = Array(9).fill(0);
    grid.forEach((v) => { if (v < SCATTER) cnt[v]++; });
    const wins: Win[] = [];
    cnt.forEach((n, s) => { if (n >= 8) wins.push({ sym: s, count: n, pay: PAY[s][tier(n)] }); });
    if (!wins.length) break;
    pay += wins.reduce((a, w) => a + w.pay, 0);
    const rm = new Set(wins.map((w) => w.sym));
    const remove = grid.map((v) => v < SCATTER && rm.has(v));
    const after = Array(COLS * ROWS).fill(-1), fall = Array(COLS * ROWS).fill(0), fresh = Array(COLS * ROWS).fill(false);
    for (let c = 0; c < COLS; c++) {
      const keep: { v: number; r: number }[] = [];
      for (let r = ROWS - 1; r >= 0; r--) { const v = grid[idx(c, r)]; if (!(v < SCATTER && rm.has(v))) keep.push({ v, r }); }
      const miss = ROWS - keep.length;
      keep.forEach((s, j) => { const nr = ROWS - 1 - j; after[idx(c, nr)] = s.v; fall[idx(c, nr)] = nr - s.r; });
      for (let r = 0; r < miss; r++) { after[idx(c, r)] = take(); fall[idx(c, r)] = miss; fresh[idx(c, r)] = true; }
    }
    steps.push({ before: grid, wins, remove, after, fall, fresh });
    grid = after;
  }
  const msum = grid.reduce((a, v) => a + (v >= ORB ? MULT[v - ORB] : 0), 0);
  return { first, steps, final: grid, pay, msum, scat, free };
}

/** Replays a whole round from the drawn cells, exactly as the contract scores it. */
export function playOracle(cells: number[], freeCount: number) {
  let p = 0;
  const take = () => cells[p++];
  const spins: SpinPlay[] = [];
  const b = playOne(take, false);
  let units = (b.pay > 0 && b.msum > 0 ? b.pay * b.msum : b.pay) + SCAT[Math.min(6, b.scat)];
  spins.push({ ...b, totalMult: 0, units });
  let total = 0;
  for (let k = 0; k < freeCount; k++) {
    const f = playOne(take, true);
    if (f.pay > 0 && f.msum > 0) total += f.msum;
    const u = (f.pay > 0 ? f.pay * (total > 0 ? total : 1) : 0) + SCAT[Math.min(6, f.scat)];
    units += u;
    spins.push({ ...f, totalMult: total, units: u });
  }
  return { spins, units: Math.min(units, MAX_WIN_X * 100), used: p };
}

/** Local round for the hidden demo mode. */
export function demoOracle(betMist: number, forceFs: boolean) {
  const draw = (w: number[]) => { const t = w.reduce((a, b) => a + b, 0); let x = Math.floor(Math.random() * t); for (let k = 0; k < w.length; k++) { if (x < w[k]) return k; x -= w[k]; } return 0; };
  for (;;) {
    const cells: number[] = [];
    let w = W_BASE;
    const take = () => { const v = draw(w); cells.push(v); return v; };
    const b = playOne(take, false);
    if (forceFs && b.scat < 4) continue;
    let free = 0;
    if (b.scat >= 4) {
      w = W_FREE;
      let left = 15;
      while (left > 0) { left--; free++; const f = playOne(take, true); if (f.scat >= 3 && free + left + 5 <= 50) left += 5; }
    }
    const { units } = playOracle(cells, free);
    const payout = Math.floor((betMist * units) / 100);
    return OracleBcs.serialize({ player: '0x0', bet: BigInt(betMist), cells, free: BigInt(free), units: BigInt(units), payout: BigInt(payout), capped: false }).toBytes();
  }
}
