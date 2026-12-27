// Rules of the seven slots: replays a round from the random draws in its event and turns it
// into a script of steps for the stage (SevenSlot.tsx). Must match casino/sources exactly;
// tools/slots/seven/check.mjs compares it with the contracts and the simulator.
import { bcs } from '@mysten/sui/bcs';
import { FREE_CAP, MAX_X, caravan, cats, fjord, gelato, honey, pearl, tea } from './tables.ts';

export const RoundBcs = bcs.struct('SlotRound', {
  game: bcs.u8(), player: bcs.Address, bet: bcs.u64(), stake: bcs.u64(), cells: bcs.vector(bcs.u8()), free: bcs.u64(), units: bcs.u64(), payout: bcs.u64(), capped: bcs.bool(),
});

export type SevenId = 'pearl' | 'honey' | 'fjord' | 'caravan' | 'gelato' | 'cats' | 'tea';
/** Number of each slot in the events. */
export const GAME_NO: Record<SevenId, number> = { pearl: 13, honey: 14, fjord: 15, caravan: 16, gelato: 17, cats: 18, tea: 19 };

export type Cell = [col: number, row: number];
/** Symbol codes by column, top row first. */
export type Grid = number[][];
/** All amounts are in 1/100 of the bet; `total` is the win of the round so far. */
export type Win = { sym: number; count: number; units: number; cells: Cell[]; line?: number; ways?: number; mult?: number };
export type Act =
  /** A new spin. `vals` are numbers on symbols (0 = none), `held` cells do not move, `watch` is the scatter to wait for and how many are needed. */
  | { t: 'drop'; grid: Grid; vals?: Grid; held?: boolean[][]; spin?: { i: number; of: number }; watch?: [sym: number, need: number]; total: number }
  | { t: 'win'; wins: Win[]; units: number; mult: number; total: number }
  /** Winning symbols are gone. from[c][r] = row in the old grid, -1 = new symbol. */
  | { t: 'fall'; grid: Grid; from: number[][]; vals?: Grid }
  /** Honeycombs on the cells, 0 = none, 1 = marked, else the multiplier. */
  | { t: 'combs'; combs: Grid }
  | { t: 'mult'; value: number }
  /** Special symbols (divers, sundaes) work on the win. */
  | { t: 'collect'; from: { cell: Cell; units: number }[]; by: Cell[]; level: number; units: number; total: number }
  | { t: 'boost'; cells: { cell: Cell; x: number }[]; pay: number; mult: number; total: number }
  | { t: 'scatter'; cells: Cell[]; units: number; total: number }
  | { t: 'intro'; spins: number }
  | { t: 'roof'; windows: number[]; spins: number }
  | { t: 'more'; spins: number; level?: number }
  | { t: 'meter'; value: number; level: number }
  | { t: 'hold'; cells: Cell[]; prize: number }
  /** One respin: suns that landed and how many respins are left after it. */
  | { t: 'respin'; added: { cell: Cell; units: number }[]; left: number; prize: number }
  | { t: 'prizes'; suns: { cell: Cell; units: number }[]; grand: number; total: number };
export type Play = { acts: Act[]; units: number; free: number; used: number };

/** Where the random draws come from: the event of a round, or (demo) a local generator. */
export type Source = { cells: number[]; at: number; live: boolean };
const next = (s: Source, make: () => number) => { if (s.live) s.cells.push(make()); return s.cells[s.at++]; };
const rnd = (n: number) => Math.floor(Math.random() * n);
const draw = (s: Source, table: number[]) => next(s, () => table[rnd(1024)]);
const grid2 = (cols: number, rows: number, v = 0): Grid => Array.from({ length: cols }, () => Array(rows).fill(v));
const each = (g: Grid, f: (v: number, c: number, r: number) => void) => g.forEach((col, c) => col.forEach((v, r) => f(v, c, r)));
const find = (g: Grid, sym: number): Cell[] => { const o: Cell[] = []; each(g, (v, c, r) => { if (v === sym) o.push([c, r]); }); return o; };
const more = (left: number, extra: number, done: number) => (done + left + extra > FREE_CAP ? FREE_CAP - done : left + extra);

function spinReels(s: Source, strips: number[]): Grid {
  return Array.from({ length: 5 }, (_, reel) => { const p = next(s, () => rnd(64)); return [0, 1, 2].map((k) => strips[reel * 64 + ((p + k) & 63)]); });
}

/** Line wins from the left. `wild` = 0 or the multiplier of a wild on that cell, -1 = plain wild. */
function lineWins(g: Grid, lines: number[], pay: number[], wild: (c: number, r: number) => number, allWild: number): Win[] {
  const wins: Win[] = [];
  for (let l = 0; l * 5 < lines.length; l++) {
    let sym = -1, n = 0, mult = 0;
    const cells: Cell[] = [];
    for (; n < 5; n++) {
      const r = lines[l * 5 + n], w = wild(n, r);
      if (w) mult += Math.max(0, w);
      else if (sym < 0) sym = g[n][r];
      else if (g[n][r] !== sym) break;
      cells.push([n, r]);
    }
    if (sym < 0) sym = allWild;
    const p = pay[sym * 6 + n];
    if (p) wins.push({ sym, count: n, units: p * (mult || 1), cells, line: l, mult: mult || undefined });
  }
  return wins;
}

/** Removes cells, lets the rest fall, draws new ones on top (column by column, top row first). */
function tumble(g: Grid, gone: (v: number, c: number, r: number) => boolean, fill: (c: number) => number): { grid: Grid; from: number[][] } {
  const grid: Grid = [], from: number[][] = [];
  g.forEach((col, c) => {
    const keep = col.map((v, r) => ({ v, r })).filter(({ v, r }) => !gone(v, c, r));
    const miss = col.length - keep.length;
    grid.push([...Array.from({ length: miss }, () => fill(c)), ...keep.map((k) => k.v)]);
    from.push([...Array(miss).fill(-1), ...keep.map((k) => k.r)]);
  });
  return { grid, from };
}

const sum = (w: Win[]) => w.reduce((a, x) => a + x.units, 0);

/** Collects the steps and the running total. */
class Script {
  acts: Act[] = [];
  total = 0;
  free = 0;
  win(wins: Win[], mult = 1) { const units = sum(wins) * mult; this.total += units; this.acts.push({ t: 'win', wins, units, mult, total: this.total }); }
}

// ---------- Pearl Diver ----------
function pearlSpin(s: Source, o: Script, strips: number[], bonus: { spin: { i: number; of: number }; level: number } | null) {
  const g = spinReels(s, strips);
  const wins = lineWins(g, pearl.LINES, pearl.PAY, (c, r) => (g[c][r] === 11 ? -1 : 0), 8);
  const vals = grid2(5, 3);
  if (bonus) each(g, (v, c, r) => { if (v === 9) vals[c][r] = pearl.VAL[draw(s, pearl.VAL_T)]; });
  o.acts.push({ t: 'drop', grid: g, vals, spin: bonus?.spin, watch: bonus ? undefined : [10, 3], total: o.total });
  if (wins.length) o.win(wins);
  const divers = find(g, 11);
  if (bonus && divers.length) {
    const from = find(g, 9).map((cell) => ({ cell, units: vals[cell[0]][cell[1]] }));
    if (from.length) {
      const units = divers.length * from.reduce((a, f) => a + f.units, 0) * bonus.level;
      o.total += units;
      o.acts.push({ t: 'collect', from, by: divers, level: bonus.level, units, total: o.total });
    }
  }
  return { g, divers: divers.length };
}
function pearlBonus(s: Source, o: Script, spins: number) {
  let left = spins, of = spins, i = 0, divers = 0, level = 0;
  o.acts.push({ t: 'intro', spins }, { t: 'meter', value: 0, level: 1 });
  while (left > 0) {
    left--; i++; o.free++;
    const n = pearlSpin(s, o, pearl.FREE, { spin: { i, of }, level: pearl.LEVEL[level] }).divers;
    divers += n;
    if (n) o.acts.push({ t: 'meter', value: divers, level: pearl.LEVEL[level] });
    if (left === 0 && level < 3 && divers >= 4 * (level + 1)) {
      level++; left = 10; of += 10;
      o.acts.push({ t: 'more', spins: 10, level: pearl.LEVEL[level] }, { t: 'meter', value: divers, level: pearl.LEVEL[level] });
    }
  }
}
function playPearl(s: Source, o: Script, buy: boolean) {
  if (buy) return pearlBonus(s, o, pearl.BUY_SPINS);
  const { g } = pearlSpin(s, o, pearl.BASE, null);
  const sc = find(g, 10);
  if (sc.length < 3) return;
  o.acts.push({ t: 'scatter', cells: sc, units: 0, total: o.total });
  pearlBonus(s, o, pearl.SPINS[Math.min(5, sc.length)]);
}

// ---------- Honey Garden ----------
const combValue = (n: number) => (n > 1 ? 2 ** (n - 1) : n);
function honeySpin(s: Source, o: Script, table: number[], combs: Grid, spin?: { i: number; of: number }) {
  let g: Grid = Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => draw(s, table)));
  o.acts.push({ t: 'drop', grid: g, spin, watch: [7, 3], total: o.total });
  for (let k = 0; k < 30; k++) {
    const seen = grid2(7, 7), wins: Win[] = [];
    each(g, (sym, c0, r0) => {
      if (sym > 6 || seen[c0][r0]) return;
      const cells: Cell[] = [[c0, r0]];
      seen[c0][r0] = 1;
      for (let i = 0; i < cells.length; i++) {
        const [c, r] = cells[i];
        for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as Cell[]) {
          if (g[x]?.[y] === sym && !seen[x][y]) { seen[x][y] = 1; cells.push([x, y]); }
        }
      }
      if (cells.length < 5) return;
      const mult = cells.reduce((a, [c, r]) => a + (combs[c][r] > 1 ? combValue(combs[c][r]) : 0), 0) || 1;
      wins.push({ sym, count: cells.length, units: honey.PAY[sym * 11 + Math.min(15, cells.length) - 5] * mult, cells, mult: mult > 1 ? mult : undefined });
    });
    if (!wins.length) break;
    o.win(wins);
    const gone = grid2(7, 7);
    wins.forEach((w) => w.cells.forEach(([c, r]) => { gone[c][r] = 1; combs[c][r] = Math.min(honey.MAX_SPOT, combs[c][r] + 1); }));
    o.acts.push({ t: 'combs', combs: combs.map((c) => c.map(combValue)) });
    const f = tumble(g, (_, c, r) => !!gone[c][r], () => draw(s, table));
    g = f.grid;
    o.acts.push({ t: 'fall', ...f });
  }
  return find(g, 7);
}
function honeyBonus(s: Source, o: Script, spins: number) {
  const combs = grid2(7, 7);
  let left = Math.min(FREE_CAP, spins), i = 0;
  o.acts.push({ t: 'intro', spins: left }, { t: 'combs', combs: grid2(7, 7) });
  while (left > 0) {
    left--; i++; o.free++;
    const bees = honeySpin(s, o, honey.FREE, combs, { i, of: i + left });
    if (bees.length >= 3) left = addSpins(o, bees, left, honey.SPINS[Math.min(7, bees.length)], i);
  }
}
/** A retrigger; says so only if it added spins. */
function addSpins(o: Script, cells: Cell[], left: number, extra: number, done: number) {
  const n = more(left, extra, done);
  if (n > left) o.acts.push({ t: 'scatter', cells, units: 0, total: o.total }, { t: 'more', spins: n - left });
  return n;
}
function playHoney(s: Source, o: Script, buy: boolean) {
  if (buy) return honeyBonus(s, o, honey.BUY_SPINS);
  const bees = honeySpin(s, o, honey.BASE, grid2(7, 7));
  if (bees.length < 3) return;
  o.acts.push({ t: 'scatter', cells: bees, units: 0, total: o.total });
  honeyBonus(s, o, honey.SPINS[Math.min(7, bees.length)]);
}

// ---------- ways to win (Fjord, Tea House) ----------
/** Wins on neighbouring reels from reel 1, and how many reels each symbol's win covers. */
function waysWins(g: Grid, symbols: number, wild: number, pay: (sym: number, n: number) => number) {
  const wins: Win[] = [], reach = Array(symbols).fill(0);
  for (let sym = 0; sym < symbols; sym++) {
    const cells: Cell[] = [];
    let ways = 1, n = 0;
    for (; n < g.length; n++) {
      const hit = g[n].map((v, r) => [v & 15, r]).filter(([v]) => v === sym || (v === wild && n > 0));
      if (!hit.length) break;
      ways *= hit.length;
      hit.forEach(([, r]) => cells.push([n, r]));
    }
    const p = n ? pay(sym, n) : 0;
    if (p) { reach[sym] = n; wins.push({ sym, count: n, ways, units: ways * p, cells }); }
  }
  return { wins, reach, widest: Math.max(...reach) };
}

// ---------- Fjord ----------
const fjordTable = (c: number) => (c === 0 || c === 5 ? fjord.EDGE : fjord.MID);
function fjordSpin(s: Source, o: Script, mult: number, free: boolean, spin?: { i: number; of: number }) {
  const heights = Array.from({ length: 6 }, () => draw(s, fjord.HEIGHTS));
  let g: Grid = heights.map((h, c) => Array.from({ length: h }, () => draw(s, fjordTable(c))));
  o.acts.push({ t: 'drop', grid: g, spin, watch: [11, free ? 3 : 4], total: o.total });
  for (let k = 0; k < 30; k++) {
    const { wins, reach, widest } = waysWins(g, 10, 10, (sym, n) => fjord.PAY[sym * 7 + n]);
    if (!wins.length) break;
    o.win(wins, mult);
    if (free) { mult++; o.acts.push({ t: 'mult', value: mult }); }
    const f = tumble(g, (v, c) => (v === 10 ? c < widest : v < 10 && c < reach[v]), (c) => draw(s, fjordTable(c)));
    g = f.grid;
    o.acts.push({ t: 'fall', ...f });
  }
  return { beacons: find(g, 11), mult };
}
function fjordBonus(s: Source, o: Script, spins: number) {
  let left = Math.min(FREE_CAP, spins), i = 0, mult = 1;
  o.acts.push({ t: 'intro', spins: left }, { t: 'mult', value: 1 });
  while (left > 0) {
    left--; i++; o.free++;
    const r = fjordSpin(s, o, mult, true, { i, of: i + left });
    mult = r.mult;
    if (r.beacons.length >= 3) left = addSpins(o, r.beacons, left, fjord.RETRIGGER, i);
  }
}
function playFjord(s: Source, o: Script, buy: boolean) {
  if (buy) return fjordBonus(s, o, fjord.BUY_SPINS);
  const { beacons } = fjordSpin(s, o, 1, false);
  if (beacons.length < 4) return;
  o.acts.push({ t: 'scatter', cells: beacons, units: 0, total: o.total });
  fjordBonus(s, o, fjord.FREE_SPINS + (beacons.length - 4) * fjord.EXTRA);
}

// ---------- Caravan ----------
function playCaravan(s: Source, o: Script) {
  const g = spinReels(s, caravan.REELS);
  const wins = lineWins(g, caravan.LINES, caravan.PAY, (c, r) => (g[c][r] === 9 ? -1 : 0), 9);
  const suns = find(g, 10).map((cell) => ({ cell, units: caravan.VAL[draw(s, caravan.VAL_T)] }));
  const vals = grid2(5, 3);
  suns.forEach(({ cell: [c, r], units }) => { vals[c][r] = units; });
  o.acts.push({ t: 'drop', grid: g, vals, watch: [10, 6], total: 0 });
  if (wins.length) o.win(wins);
  if (suns.length < 6) return;
  let prize = suns.reduce((a, x) => a + x.units, 0), left = 3;
  o.acts.push({ t: 'hold', cells: suns.map((x) => x.cell), prize });
  while (left > 0 && suns.length < 15) {
    left--; o.free++;
    const added: { cell: Cell; units: number }[] = [];
    each(vals, (v, c, r) => { if (!v && next(s, () => (rnd(1024) < caravan.HIT ? 1 : 0))) added.push({ cell: [c, r], units: caravan.VAL[draw(s, caravan.VAL_T)] }); });
    added.forEach((x) => { vals[x.cell[0]][x.cell[1]] = x.units; prize += x.units; suns.push(x); });
    if (added.length) left = 3;
    o.acts.push({ t: 'respin', added, left, prize });
  }
  const grand = suns.length === 15 ? caravan.GRAND : 0;
  o.total += prize + grand;
  suns.sort((a, b) => a.cell[0] - b.cell[0] || a.cell[1] - b.cell[1]);
  o.acts.push({ t: 'prizes', suns, grand, total: o.total });
}

// ---------- Gelato ----------
function gelatoSpin(s: Source, o: Script, table: number[], free: boolean, spin?: { i: number; of: number }) {
  let g: Grid = Array.from({ length: 6 }, () => Array.from({ length: 5 }, () => draw(s, table)));
  const valsOf = (x: Grid) => x.map((col) => col.map((v) => (v > 9 ? gelato.MULT[v - 10] : 0)));
  o.acts.push({ t: 'drop', grid: g, vals: valsOf(g), spin, watch: [9, free ? 3 : 4], total: o.total });
  const cones = find(g, 9);
  let pay = 0;
  for (let k = 0; k < 30; k++) {
    const wins: Win[] = [];
    for (let sym = 0; sym < 9; sym++) {
      const cells = find(g, sym), n = cells.length;
      if (n >= 8) wins.push({ sym, count: n, units: gelato.PAY[sym * 3 + (n >= 12 ? 2 : n >= 10 ? 1 : 0)], cells });
    }
    if (!wins.length) break;
    pay += sum(wins);
    o.win(wins);
    const syms = new Set(wins.map((w) => w.sym));
    const f = tumble(g, (v) => syms.has(v), () => draw(s, table));
    g = f.grid;
    o.acts.push({ t: 'fall', ...f, vals: valsOf(g) });
  }
  const boosts: { cell: Cell; x: number }[] = [];
  each(g, (v, c, r) => { if (v > 9) boosts.push({ cell: [c, r], x: gelato.MULT[v - 10] }); });
  if (pay && boosts.length) {
    const mult = boosts.reduce((a, b) => a + b.x, 0);
    o.total += pay * (mult - 1);
    o.acts.push({ t: 'boost', cells: boosts, pay, mult, total: o.total });
  }
  const units = gelato.SCAT[Math.min(6, cones.length)];
  if (units) { o.total += units; o.acts.push({ t: 'scatter', cells: free ? [] : find(g, 9), units, total: o.total }); }
  return cones.length;
}
function gelatoBonus(s: Source, o: Script, spins: number) {
  let left = Math.min(FREE_CAP, spins), i = 0;
  o.acts.push({ t: 'intro', spins: left });
  while (left > 0) {
    left--; i++; o.free++;
    if (gelatoSpin(s, o, gelato.FREE, true, { i, of: i + left }) >= 3) left = addSpins(o, [], left, gelato.RETRIGGER, i);
  }
}
function playGelato(s: Source, o: Script, buy: boolean) {
  if (buy) return gelatoBonus(s, o, gelato.BUY_SPINS);
  if (gelatoSpin(s, o, gelato.BASE, false) >= 4) gelatoBonus(s, o, gelato.FREE_SPINS);
}

// ---------- Rooftop Cats ----------
function catsSpin(s: Source, o: Script, strips: number[], wild: Grid, spin?: { i: number; of: number }) {
  const g = spinReels(s, strips);
  const held = wild.map((col) => col.map((m) => m > 0));
  each(g, (v, c, r) => { if (v === 10 && !wild[c][r]) wild[c][r] = next(s, () => (rnd(4) < cats.THREE ? 3 : 2)); });
  const moons = find(g, 11);
  const shown = g.map((col, c) => col.map((v, r) => (wild[c][r] ? 10 : v)));
  o.acts.push({ t: 'drop', grid: shown, vals: wild.map((c) => [...c]), held, spin, watch: spin ? undefined : [11, 3], total: o.total });
  const wins = lineWins(g, cats.LINES, cats.PAY, (c, r) => wild[c][r], 0);
  if (wins.length) o.win(wins);
  return moons;
}
function catsBonus(s: Source, o: Script) {
  const windows = Array.from({ length: 9 }, () => next(s, () => cats.ROOF[rnd(4)]));
  const spins = windows.reduce((a, b) => a + b, 0), wild = grid2(5, 3);
  o.acts.push({ t: 'roof', windows, spins });
  for (let i = 1; i <= spins; i++) { o.free++; catsSpin(s, o, cats.FREE, wild, { i, of: spins }); }
}
function playCats(s: Source, o: Script, buy: boolean) {
  if (buy) return catsBonus(s, o);
  const moons = catsSpin(s, o, cats.BASE, grid2(5, 3));
  if (moons.length < 3) return;
  o.total += cats.SCAT_PAY;
  o.acts.push({ t: 'scatter', cells: moons, units: cats.SCAT_PAY, total: o.total });
  catsBonus(s, o);
}

// ---------- Tea House ----------
function teaSpin(s: Source, o: Script, edge: number[], mid: number[], mults: number[], spin?: { i: number; of: number }) {
  const table = (c: number) => (c === 0 || c === 4 ? edge : mid);
  let g: Grid = Array.from({ length: 5 }, (_, c) => Array.from({ length: 4 }, () => draw(s, table(c))));
  o.acts.push({ t: 'drop', grid: g, spin, watch: [9, 3], total: o.total }, { t: 'mult', value: mults[0] });
  for (let k = 0; k < 30; k++) {
    const { wins, reach, widest } = waysWins(g, 8, 8, (sym, n) => (n >= 3 ? tea.PAY[sym * 6 + n] : 0));
    if (!wins.length) break;
    o.win(wins, mults[Math.min(3, k)]);
    if (k < 3) o.acts.push({ t: 'mult', value: mults[k + 1] });
    const won = (v: number, c: number) => ((v & 15) === 8 ? c < widest : (v & 15) < 8 && c < reach[v & 15]);
    // a winning symbol in a gold frame stays as a wild
    const turned = g.map((col, c) => col.map((v) => (v >= 16 && won(v, c) ? -8 : v)));
    const f = tumble(turned, (v, c) => v >= 0 && won(v, c), (c) => draw(s, table(c)));
    g = f.grid.map((col) => col.map((v) => (v === -8 ? 8 : v)));
    o.acts.push({ t: 'fall', grid: g, from: f.from });
  }
  return find(g, 9);
}
const teaSpins = (gongs: number) => tea.FREE_SPINS + (gongs - 3) * tea.EXTRA;
function teaBonus(s: Source, o: Script, spins: number) {
  let left = Math.min(FREE_CAP, spins), i = 0;
  o.acts.push({ t: 'intro', spins: left });
  while (left > 0) {
    left--; i++; o.free++;
    const gongs = teaSpin(s, o, tea.F_EDGE, tea.F_MID, tea.M_FREE, { i, of: i + left });
    if (gongs.length >= 3) left = addSpins(o, gongs, left, teaSpins(gongs.length), i);
  }
}
function playTea(s: Source, o: Script, buy: boolean) {
  if (buy) return teaBonus(s, o, tea.BUY_SPINS);
  const gongs = teaSpin(s, o, tea.EDGE, tea.MID, tea.M_BASE);
  if (gongs.length < 3) return;
  o.acts.push({ t: 'scatter', cells: gongs, units: 0, total: o.total });
  teaBonus(s, o, teaSpins(gongs.length));
}

const PLAY: Record<SevenId, (s: Source, o: Script, buy: boolean) => void> = { pearl: playPearl, honey: playHoney, fjord: playFjord, caravan: playCaravan, gelato: playGelato, cats: playCats, tea: playTea };

function run(id: SevenId, s: Source, buy: boolean): Play {
  const o = new Script();
  PLAY[id](s, o, buy);
  return { acts: o.acts, units: Math.min(o.total, MAX_X * 100), free: o.free, used: s.at };
}

/** Replays a settled round from the draws in its event. */
export const replay = (id: SevenId, cells: number[], buy: boolean) => run(id, { cells, at: 0, live: false }, buy);

/** A local round for the hidden demo mode, as the contract would report it. */
export function demoRound(id: SevenId, bet: number, buy: boolean, bonus: boolean): Uint8Array {
  for (;;) {
    const s: Source = { cells: [], at: 0, live: true };
    const { units, free } = run(id, s, buy);
    if (bonus && !free) continue;
    const payout = Math.floor((bet * units) / 100);
    return RoundBcs.serialize({ game: GAME_NO[id], player: '0x0', bet: BigInt(bet), stake: BigInt(buy ? bet * 100 : bet), cells: s.cells, free: BigInt(free), units: BigInt(units), payout: BigInt(payout), capped: false }).toBytes();
  }
}
