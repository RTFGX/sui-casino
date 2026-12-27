// One stage for the seven slots: games.ts turns a round into steps, this file shows them.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BigWin, SlotBar, fmtSui, missingFunds, useBet, useCountUp, useTimeline, type SlotCtx } from '../slotKit';
import { IMG } from './art';
import { GAME_NO, RoundBcs, demoRound, replay, type Act, type Cell, type Grid, type SevenId, type Win } from './games';
import { SCENE } from './scenes';
import { music, sevenSfx, stopMusic } from './sevenSound';
import { FREE_CAP, MAX_X, caravan, cats, gelato, pearl, tea } from './tables';
import { THEMES } from './themes';
import './seven.css';

/** Price of a bonus in bets, as PRICE_X in slot_kit.move. */
const BUY_X = 100;
type Tile = { id: number; v: number; val: number; c: number; r: number; /** Rows in this column. */ n: number; y: number; st: '' | 'win' | 'dim' | 'pop' | 'glow' | 'hit' | 'turn'; d: number; anim: boolean; gone?: boolean; held?: boolean };
type Fly = { id: number; from: Cell; to: Cell; n1: number; n2: number; text: string };
type Hud = { fs?: { i: number; of: number }; mult?: number; pulse?: number; meter?: { value: number; level: number }; hold?: { left: number; prize: number }; ways?: number; boost?: number };
type Overlay = { kind: 'intro' | 'more' | 'summary' | 'roof' | 'grand' | 'ask'; title?: string; text?: string; amount?: number; windows?: number[]; open?: number };

let nextId = 1;
const frame = () => new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())));
const LINE_COLORS = ['#F87171', '#FBBF24', '#34D399', '#60A5FA', '#F472B6', '#A78BFA', '#FB923C', '#22D3EE', '#A3E635', '#E879F9', '#FACC15', '#2DD4BF', '#818CF8', '#FB7185', '#4ADE80', '#38BDF8', '#F0ABFC', '#FDBA74', '#86EFAC', '#C4B5FD'];
/** Shown before the first round and under the rolling symbols: only paying symbols, no wins. */
const START: Record<SevenId, Grid> = {
  pearl: [[8, 0, 9], [3, 7, 1], [5, 10, 2], [9, 4, 6], [1, 8, 0]],
  honey: [[0, 3, 5, 1, 6, 2, 4], [2, 6, 1, 4, 0, 5, 3], [4, 0, 2, 7, 3, 1, 6], [1, 5, 3, 0, 6, 4, 2], [6, 2, 4, 5, 1, 3, 0], [3, 1, 0, 2, 4, 6, 5], [5, 4, 6, 3, 2, 0, 1]],
  fjord: [[9, 2, 5, 0], [6, 1, 3, 7, 4], [10, 0, 8, 2, 5, 1], [7, 4, 11, 0, 3, 6], [2, 8, 1, 5, 0], [3, 6, 9, 4]],
  caravan: [[8, 1, 5], [10, 6, 3], [9, 2, 7], [4, 10, 0], [1, 8, 6]],
  gelato: [[0, 5, 2, 7, 1], [6, 3, 0, 4, 8], [2, 9, 5, 1, 3], [7, 0, 6, 2, 4], [1, 8, 3, 5, 0], [4, 2, 7, 6, 1]],
  cats: [[9, 1, 5], [0, 10, 3], [7, 11, 2], [6, 4, 10], [8, 2, 0]],
  tea: [[7, 0, 5, 2], [1, 22, 3, 4], [6, 2, 9, 0], [3, 5, 23, 1], [4, 0, 6, 2]],
};
const START_VALS: Partial<Record<SevenId, [Cell, number][]>> = { caravan: [[[1, 0], 500], [[3, 1], 5000]], cats: [[[1, 1], 2], [[3, 2], 3]] };
const PRIZES: Record<number, string> = { 2000: 'Mini', 5000: 'Minor', 15000: 'Major' };
/** Value on a coin or pearl in bets. */
const xOf = (units: number) => `${units / 100}×`;
const heat = (x: number) => (x >= 50 ? 'h4' : x >= 15 ? 'h3' : x >= 8 ? 'h2' : 'h1');

function Face({ id, v, val }: { id: SevenId; v: number; val: number }) {
  const code = v & 15, gold = v >= 16;
  if (id === 'gelato' && v > 9) return <><img src={IMG.gelato[10]} alt="" draggable={false} /><b className={`sv-x ${heat(gelato.MULT[v - 10])}`}>×{gelato.MULT[v - 10]}</b></>;
  if (id === 'caravan' && v === 10) return <><img src={IMG.caravan[10]} alt="" draggable={false} />{val > 0 && <b className={`sv-coin ${PRIZES[val] ? `pz ${PRIZES[val].toLowerCase()}` : ''}`}>{PRIZES[val] ?? xOf(val)}</b>}</>;
  if (id === 'pearl' && v === 9) return <><img src={IMG.pearl[9]} alt="" draggable={false} />{val > 0 && <b className={`sv-val ${val >= 1500 ? 'rich' : ''}`}>{xOf(val)}</b>}</>;
  if (id === 'cats' && v === 10) return <><img src={IMG.cats[10]} alt="" draggable={false} />{val > 0 && <b className={`sv-cat ${val === 3 ? 'three' : ''}`}>×{val}</b>}</>;
  return <>{gold && <i className="sv-gold" />}<img src={IMG[id][code]} alt="" draggable={false} /></>;
}

export function SevenSlot({ id, ctx }: { id: SevenId; ctx: SlotCtx }) {
  const th = THEMES[id], { unit } = ctx, C = th.cols;
  const sfx = useMemo(() => sevenSfx(id), [id]);
  const lay = (g: Grid, vals?: Grid): Tile[] => g.flatMap((col, c) => col.map((v, r) => ({ id: nextId++, v, val: vals?.[c][r] ?? 0, c, r, n: col.length, y: r, st: '' as const, d: 0, anim: false })));
  const [tiles, setTiles] = useState<Tile[]>(() => { const t = lay(START[id]); START_VALS[id]?.forEach(([[c, r], v]) => { t.find((x) => x.c === c && x.r === r)!.val = v; }); return t; });
  const cur = useRef(tiles);
  const put = (t: Tile[]) => { cur.current = t; setTiles(t); };
  const { bet, setBet, maxBet } = useBet(ctx);
  // symbols rolling through the columns: 'in' = running, 'out' = leaving, each column after its own delay
  const [roll, setRoll] = useState<{ mode: 'in' | 'out'; d: number[] } | null>(null);
  const [tense, setTense] = useState<boolean[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [bonus, setBonus] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [auto, setAuto] = useState(0);
  const [labels, setLabels] = useState<string[]>([]);
  const [lines, setLines] = useState<Win[]>([]);
  const [combs, setCombs] = useState<Grid | null>(null);
  const [flies, setFlies] = useState<Fly[]>([]);
  const [hud, setHud] = useState<Hud>({});
  const [holdFree, setHoldFree] = useState<{ cells: Set<string>; spin: boolean } | null>(null);
  const [ov, setOv] = useState<Overlay | null>(null);
  const [cheer, setCheer] = useState(0);
  const [big, setBig] = useState<{ amount: number; x: number } | null>(null);
  const [info, setInfo] = useState(false);
  const [err, setErr] = useState('');
  const [last, setLast] = useState<{ digest: string; payout: number; stake: number; capped: boolean } | null>(null);
  const win = useCountUp();
  const tl = useTimeline(turbo);
  const autoRef = useRef(0);
  useEffect(() => { autoRef.current = auto; }, [auto]);
  const bigDone = useRef<(() => void) | null>(null);
  const alive = useRef(true);
  const chain = useRef(0); // wins in a row in this spin, raises the pitch
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    alive.current = true;
    const t = timers.current;
    return () => { alive.current = false; t.forEach(clearTimeout); stopMusic(); };
  }, []);
  const later = (f: () => void, ms: number) => { const t = setTimeout(() => { timers.current.delete(t); f(); }, ms); timers.current.add(t); };

  const money = (units: number, betUnits: number) => fmtSui((units * betUnits) / 100 / unit.scale, 4);
  const mark = (cells: Cell[], st: Tile['st'], rest: Tile['st'] = '') => { const s = new Set(cells.map(([c, r]) => `${c},${r}`)); put(cur.current.map((t) => ({ ...t, st: s.has(`${t.c},${t.r}`) ? st : rest, anim: false }))); };
  const clear = () => put(cur.current.map((t) => ({ ...t, st: '', anim: false })));

  /** The old symbols leave and new ones start rolling. */
  const startRoll = () => {
    put(cur.current.map((t) => (t.held ? t : { ...t, y: t.r + t.n + 1, anim: true, d: th.kind === 'reel' ? t.c * 40 : t.c * 30 + (t.n - t.r) * 12, st: '', gone: true })));
    setRoll({ mode: 'in', d: Array.from({ length: C }, (_, c) => (th.kind === 'reel' ? 150 : 180) + c * 35) });
  };

  /** Rolling stops: columns land from left to right, the last ones later when a bonus is near. */
  const land = async (a: Extract<Act, { t: 'drop' }>, inBonus: boolean) => {
    const hurry = tl.hurried(), k = hurry ? 0.15 : turbo ? 0.5 : 1;
    const gap = th.kind === 'reel' ? 230 : 95;
    const delays: number[] = [], slow: boolean[] = [];
    let t = 0, n = 0;
    a.grid.forEach((col, c) => {
      const near = !!a.watch && !hurry && c > 0 && n < a.watch[1] + 2 && (id === 'caravan' ? c > 2 && n >= 3 : n >= a.watch[1] - 1);
      if (c) t += near ? (turbo ? 600 : 1000) : gap * k;
      delays.push(t); slow.push(near);
      if (a.watch) n += col.filter((v) => v === a.watch![0]).length;
    });
    const heldTile = (c: number, r: number) => (a.held?.[c][r] ? cur.current.find((x) => x.held && x.c === c && x.r === r) : undefined);
    const fresh: Tile[] = a.grid.flatMap((col, c) => col.map((v, r) => heldTile(c, r) ?? { id: nextId++, v, val: a.vals?.[c][r] ?? 0, c, r, n: col.length, y: r - col.length - 0.4, st: '' as const, d: 0, anim: false }));
    put(fresh);
    setRoll({ mode: 'out', d: delays });
    await frame();
    const step = th.kind === 'reel' ? 0 : 26;
    put(fresh.map((x) => (x.held ? x : { ...x, y: x.r, anim: true, d: hurry ? 0 : delays[x.c] + 90 + (x.n - 1 - x.r) * step })));
    let seen = 0;
    a.grid.forEach((col, c) => {
      const at = delays[c] + (hurry ? 120 : 420);
      later(() => sfx.land(c), at - 60);
      if (a.watch) col.forEach((v) => { if (v === a.watch![0]) { const q = seen++; if (id !== 'caravan' || q < 6) later(() => (id === 'caravan' ? sfx.collect(q) : sfx.scatter(q)), at + 20); } });
      if (col.some((v) => (id === 'cats' && v === 10) || (id === 'pearl' && v === 11) || (id === 'gelato' && v > 9) || (id === 'fjord' && v === 10))) later(sfx.special, at + 60);
      if (slow[c]) later(() => { setTense(slow.map((s, i) => s && i === c)); sfx.wait(); }, delays[c - 1] + 260);
    });
    await tl.sleep(hurry ? 1200 : (t + (th.kind === 'reel' ? 520 : 700)) / (turbo ? 0.5 : 1));
    setRoll(null); setTense([]);
    // sticky cats stay where they are for the rest of the bonus
    if (id === 'cats' && inBonus) put(cur.current.map((x) => (x.v === 10 ? { ...x, held: true } : x)));
  };

  const show = async (a: Act, bu: number, inBonus: boolean) => {
    const to = (u: number, ms: number) => win.to((u * bu) / 100 / unit.scale, tl.hurried() ? 80 : turbo ? ms / 2 : ms);
    const amt = (u: number) => `${money(u, bu)} ${unit.sym}`;
    switch (a.t) {
      case 'drop': {
        setLabels([]); setLines([]); chain.current = 0;
        if (a.spin) {
          tl.reset(); // a tap hurries only the current spin
          setHud((h) => ({ ...h, fs: a.spin, boost: undefined, ways: undefined }));
          sfx.spin(); startRoll();
          await tl.sleep(th.kind === 'reel' ? 520 : 460);
        }
        await land(a, inBonus);
        if (id === 'fjord') setHud((h) => ({ ...h, ways: a.grid.reduce((p, c) => p * c.length, 1) }));
        await tl.sleep(a.spin ? 180 : 60);
        return;
      }
      case 'win': {
        chain.current++;
        mark(a.wins.flatMap((w) => w.cells), 'win', 'dim');
        if (th.lines) setLines(a.wins);
        const best = [...a.wins].sort((x, y) => y.units - x.units);
        const text = best.slice(0, best.length > 3 ? 2 : 3).map((w) => {
          const x = (w.mult && w.mult > 1 && !th.lines ? ` · соты ×${w.mult}` : w.mult ? ` · ×${w.mult}` : '') + (w.ways && w.ways > 1 ? ` · ${w.ways} сп.` : '') + (a.mult > 1 ? ` · ×${a.mult}` : '');
          return `${w.count} × ${th.sym[w.sym]}${x} · ${amt(w.units * a.mult)}`;
        });
        setLabels(best.length > 3 ? [...text, `и ещё ${best.length - 2}: всего ${amt(a.units)}`] : text);
        sfx.win(Math.min(6, Math.floor(Math.log2(1 + a.units / 25))));
        if (a.units >= 500) setCheer(Date.now());
        await Promise.all([to(a.total, 600), tl.sleep(th.kind === 'reel' ? 1150 : 900)]);
        if (th.kind === 'reel') { clear(); setLines([]); setLabels([]); }
        return;
      }
      case 'combs': setCombs(a.combs); return;
      case 'mult':
        setHud((h) => (h.mult === a.value ? h : { ...h, mult: a.value, pulse: Date.now() }));
        if (a.value > 1 && (id !== 'tea' || a.value > (inBonus ? 2 : 1))) sfx.mult(Math.min(8, a.value));
        return;
      case 'fall': {
        const stay = new Set(a.from.flatMap((col, c) => col.map((r) => `${c},${r}`)));
        put(cur.current.map((t) => (stay.has(`${t.c},${t.r}`) ? { ...t, st: '' } : { ...t, st: 'pop' })));
        sfx.pop(chain.current);
        setLabels([]);
        await tl.sleep(290);
        const next: Tile[] = a.grid.flatMap((col, c) => {
          const miss = a.from[c].filter((r) => r < 0).length;
          return col.map((v, r) => {
            const old = a.from[c][r] < 0 ? undefined : cur.current.find((t) => t.c === c && t.r === a.from[c][r]);
            const val = a.vals?.[c][r] ?? 0;
            return old ? { ...old, v, val, r, st: old.v !== v ? 'turn' as const : '' as const, d: 0, anim: false } : { id: nextId++, v, val, c, r, n: col.length, y: r - miss - 0.2, st: '' as const, d: 0, anim: false };
          });
        });
        if (next.some((t) => t.st === 'turn')) later(sfx.special, 60);
        put(next);
        await frame();
        put(next.map((t) => (t.y === t.r ? t : { ...t, y: t.r, anim: true, d: t.c * 28 + (t.n - 1 - t.r) * 16 })));
        new Set(next.filter((t) => t.y !== t.r).map((t) => t.c)).forEach((c) => later(() => sfx.land(c), c * 28 + 340));
        await tl.sleep(640);
        return;
      }
      case 'collect': {
        // pearls fly to the diver one by one
        const by = a.by[0];
        setLabels(['Ныряльщик собирает жемчуг']);
        for (let k = 0; k < a.from.length; k++) {
          const f = a.from[k];
          put(cur.current.map((t) => ({ ...t, st: a.by.some(([c, r]) => c === t.c && r === t.r) ? 'glow' : t.c === f.cell[0] && t.r === f.cell[1] ? 'hit' : '', anim: false })));
          setFlies((x) => [...x.slice(-6), { id: nextId++, from: f.cell, to: by, n1: 3, n2: 3, text: xOf(f.units) }]);
          sfx.collect(k);
          await tl.sleep(300);
        }
        await tl.sleep(260);
        const s = a.from.reduce((x, f) => x + f.units, 0);
        setLabels([`${xOf(s)}${a.by.length > 1 ? ` · ${a.by.length} ныряльщика` : ''}${a.level > 1 ? ` · сбор ×${a.level}` : ''} = ${amt(a.units)}`]);
        sfx.special(); setCheer(Date.now());
        await Promise.all([to(a.total, 700), tl.sleep(1100)]);
        clear(); setLabels([]); setFlies([]);
        return;
      }
      case 'boost': {
        let sum = 0;
        for (const b of a.cells) {
          put(cur.current.map((t) => (t.c === b.cell[0] && t.r === b.cell[1] ? { ...t, st: 'hit' } : t)));
          sum += b.x; const now = sum;
          setHud((h) => ({ ...h, boost: now, pulse: Date.now() }));
          sfx.collect(Math.min(12, b.x));
          await tl.sleep(420);
        }
        setLabels([`${amt(a.pay)} × ${a.mult} = ${amt(a.pay * a.mult)}`]);
        sfx.more(); setCheer(Date.now());
        await Promise.all([to(a.total, 800), tl.sleep(1200)]);
        clear(); setLabels([]);
        return;
      }
      case 'scatter':
        mark(a.cells, 'glow', a.cells.length ? 'dim' : '');
        if (a.units) setLabels([`${th.sym[th.scatter]}: ${amt(a.units)}`]);
        sfx.bonus();
        await Promise.all([to(a.total, 500), tl.sleep(inBonus ? 900 : 1700)]);
        clear(); setLabels([]);
        return;
      case 'intro':
        setOv({ kind: 'intro', title: `${a.spins} бесплатных вращений`, text: th.intro });
        music(id, true);
        await tl.sleep(2500);
        setBonus(true); setOv(null); tl.reset();
        return;
      case 'roof': {
        setBonus(true); music(id, true);
        setOv({ kind: 'roof', windows: a.windows, open: 0 });
        await tl.sleep(700);
        for (let k = 1; k <= a.windows.length; k++) {
          setOv({ kind: 'roof', windows: a.windows, open: k });
          sfx.collect(a.windows.slice(0, k).reduce((x, y) => x + y, 0) / 2);
          await tl.sleep(330);
        }
        sfx.more();
        await tl.sleep(1700);
        setOv(null); tl.reset();
        put(cur.current.map((t) => ({ ...t, held: false })));
        return;
      }
      case 'more':
        setHud((h) => (h.fs ? { ...h, fs: { ...h.fs, of: h.fs.of + a.spins } } : h));
        setOv({ kind: 'more', title: `+${a.spins} вращений`, text: a.level ? `Множитель сбора ×${a.level}` : undefined });
        sfx.more();
        await tl.sleep(1500);
        setOv(null);
        return;
      case 'meter': setHud((h) => ({ ...h, meter: { value: a.value, level: a.level } })); return;
      case 'hold': {
        mark(a.cells, 'glow', 'dim');
        sfx.bonus();
        await tl.sleep(1700);
        setOv({ kind: 'intro', title: 'Сокровищница открыта', text: th.intro });
        music(id, true);
        await tl.sleep(2300);
        setOv(null); setBonus(true); tl.reset();
        const keep = new Set(a.cells.map(([c, r]) => `${c},${r}`));
        put(cur.current.filter((t) => keep.has(`${t.c},${t.r}`)).map((t) => ({ ...t, st: '' })));
        setHoldFree({ cells: new Set(START.caravan.flatMap((col, c) => col.map((_, r) => `${c},${r}`)).filter((k) => !keep.has(k))), spin: false });
        setHud((h) => ({ ...h, hold: { left: 3, prize: a.prize } }));
        await Promise.all([to(a.prize, 500), tl.sleep(700)]);
        return;
      }
      case 'respin': {
        setHoldFree((h) => h && { ...h, spin: true });
        setHud((h) => ({ ...h, hold: { left: Math.max(0, (h.hold?.left ?? 1) - 1), prize: h.hold?.prize ?? 0 } }));
        for (let k = 0; k < 6; k++) later(sfx.tick, k * 90);
        await tl.sleep(720);
        const got = new Set(a.added.map((x) => `${x.cell[0]},${x.cell[1]}`));
        setHoldFree((h) => h && { cells: new Set([...h.cells].filter((k) => !got.has(k))), spin: false });
        let prize = a.prize - a.added.reduce((x, y) => x + y.units, 0);
        for (const x of a.added) {
          put([...cur.current, { id: nextId++, v: 10, val: x.units, c: x.cell[0], r: x.cell[1], n: 3, y: x.cell[1], st: 'hit', d: 0, anim: false }]);
          prize += x.units; const now = prize;
          sfx.scatter(Math.min(5, Math.floor(x.units / 300)));
          setHud((h) => ({ ...h, hold: { left: h.hold?.left ?? 0, prize: now } }));
          void to(now, 300);
          await tl.sleep(360);
        }
        if (a.added.length) { setHud((h) => ({ ...h, hold: { left: a.left, prize: a.prize } })); sfx.mult(3); }
        await tl.sleep(320);
        return;
      }
      case 'prizes': {
        setHud((h) => ({ ...h, hold: { left: 0, prize: h.hold?.prize ?? 0 } }));
        let sum = 0;
        for (let k = 0; k < a.suns.length; k++) {
          const s = a.suns[k]; sum += s.units;
          put(cur.current.map((t) => (t.c === s.cell[0] && t.r === s.cell[1] ? { ...t, st: 'win' } : t)));
          setLabels([`${k + 1} из ${a.suns.length} · ${amt(sum)}`]);
          sfx.collect(k);
          await tl.sleep(170);
        }
        if (a.grand) { setOv({ kind: 'grand', title: 'Grand 1000×', amount: (a.grand * bu) / 100 / unit.scale }); sfx.summary(); await tl.sleep(2600); setOv(null); }
        await Promise.all([to(a.total, 600), tl.sleep(700)]);
        setLabels([]);
      }
    }
  };

  const spin = async (buy = false) => {
    if (spinning || (!ctx.connected && !ctx.demo)) return;
    const betUnits = Math.round(bet * unit.scale), cost = buy ? betUnits * BUY_X : betUnits;
    // autoplay does not go through the disabled button
    if (missingFunds(ctx, buy ? `${id}::buy_bonus` : `${id}::spin`, cost)) { setAuto(0); return; }
    setErr(''); setLabels([]); setLines([]); setLast(null); setHud({}); setCombs(null); setHoldFree(null); setFlies([]); win.set(0); tl.reset();
    setSpinning(true);
    if (buy) setAuto(0);
    music(id, false);
    sfx.spin();
    // the board starts moving at once and keeps moving until the chain answers
    const before = cur.current.filter((t) => !t.gone), rowsBefore = Math.max(...before.map((t) => t.n));
    put(before.map((t) => ({ ...t, held: false })));
    startRoll();
    const minSpin = new Promise((res) => setTimeout(res, turbo ? 380 : 650));
    let ev, play;
    try {
      const r = ctx.demo
        ? await new Promise<{ digest: string; bcs: Uint8Array }>((res) => setTimeout(() => res({ digest: 'demo', bcs: demoRound(id, betUnits, buy, ctx.demo === 'fs') }), 500))
        : buy
          ? await ctx.run(`${id}::buy_bonus`, BigInt(cost), 'slot_kit::SlotRound', BigInt(betUnits))
          : await ctx.run(`${id}::spin`, BigInt(cost), 'slot_kit::SlotRound');
      const p = RoundBcs.parse(r.bcs);
      if (p.game !== GAME_NO[id]) throw new Error('Результат другой игры в транзакции');
      ev = { digest: r.digest, bet: Number(p.bet), stake: Number(p.stake), free: Number(p.free), payout: Number(p.payout), capped: p.capped };
      play = replay(id, p.cells, buy);
    } catch (e) {
      if (!alive.current) return;
      const msg = e instanceof Error ? e.message : String(e);
      setErr(/reject|cancel/i.test(msg) ? 'Подпись отменена.' : /insufficient|balance|gas/i.test(msg) ? 'Недостаточно монет на ставку и комиссию. Нажмите «Получить» вверху.' : msg);
      setAuto(0);
      await minSpin;
      // no round was played: the previous board comes back (or the first one after a treasury round)
      const full = before.length >= C * (th.rows || 2) && rowsBefore > 0;
      const grid = full ? Array.from({ length: C }, (_, c) => before.filter((t) => t.c === c).sort((a, b) => a.r - b.r)) : null;
      await land({ t: 'drop', grid: grid ? grid.map((c) => c.map((t) => t.v)) : START[id], vals: grid?.map((c) => c.map((t) => t.val)), total: 0 }, false);
      setSpinning(false);
      return;
    }
    await minSpin;
    // a bought bonus has no paid spin: a show-only board with scatters lands first
    if (buy) {
      const n = id === 'fjord' ? 4 : id === 'gelato' ? 4 : 3, at = id === 'cats' ? [0, 2, 4] : [0, 2, 4, 5].slice(0, n);
      const grid = START[id].map((col, c) => col.map((v, r) => (r === (c % 2 ? 0 : 1) && at.includes(c) ? th.scatter : v === th.scatter ? 0 : v)));
      const cells = at.map((c): Cell => [c, c % 2 ? 0 : 1]);
      await show({ t: 'drop', grid, total: 0 }, ev.bet, false);
      await show({ t: 'scatter', cells, units: 0, total: 0 }, ev.bet, false);
    }
    let inBonus = false;
    for (const a of play.acts) {
      if (!alive.current) return;
      await show(a, ev.bet, inBonus);
      if (a.t === 'intro' || a.t === 'roof') inBonus = true;
    }
    if (!alive.current) return;
    clear(); setLabels([]);
    if (ev.free > 0) {
      setOv({ kind: 'summary', amount: ev.payout / unit.scale, text: id === 'caravan' ? 'Сокровищница' : `Бесплатные вращения: ${ev.free}` });
      sfx.summary();
      await tl.sleep(2600);
      setOv(null); setBonus(false); music(id, false);
    }
    win.set(ev.payout / unit.scale);
    const x = ev.payout / ev.bet;
    if (buy ? ev.payout >= 2 * ev.stake : x >= 15) await new Promise<void>((res) => { bigDone.current = res; setBig({ amount: ev.payout / unit.scale, x }); });
    if (!alive.current) return;
    setHud((h) => ({ ways: h.ways }));
    setLast({ digest: ev.digest, payout: ev.payout, stake: ev.stake, capped: ev.capped });
    setSpinning(false);
    if (!ctx.demo) ctx.after(ev.digest);
    if (autoRef.current > 0) setAuto((a) => a - 1);
  };

  useEffect(() => {
    if (auto > 0 && !spinning) { const t = setTimeout(() => { if (autoRef.current > 0) spin(); }, 500); return () => clearTimeout(t); }
  }, [auto, spinning]); // eslint-disable-line react-hooks/exhaustive-deps

  // the tune fades out when nobody plays
  useEffect(() => { if (!spinning) { const t = setTimeout(stopMusic, 15000); return () => clearTimeout(t); } }, [spinning]);

  const lowFunds = missingFunds(ctx, `${id}::spin`, Math.round(bet * unit.scale));
  const canSpin = (ctx.connected || !!ctx.demo) && !spinning && !lowFunds && !ctx.paused && bet <= maxBet + 1e-9 && bet >= unit.min;
  const price = bet * BUY_X;
  const buyLow = missingFunds(ctx, `${id}::buy_bonus`, Math.round(bet * unit.scale) * BUY_X);
  const rowsMax = th.rows || 7;
  const tape = (c: number) => { const pool = th.pays.codes.length, t = Array.from({ length: 10 }, (_, k) => (k * 3 + c * 4 + (k > 6 ? 1 : 0)) % pool); return [...t, ...t]; };
  const ladder = id === 'tea' ? (bonus ? tea.M_FREE : tea.M_BASE) : null;
  const n = (v: number, d = 1) => fmtSui(v, d);
  const cellPos = (c: number, r: number, rows: number) => ({ left: `${(c * 100) / C}%`, top: `${(r * 100) / rows}%`, width: `${100 / C}%`, height: `${100 / rows}%` });

  return (
    <div className={`slot seven sv-${id} ${bonus ? 'bonus' : ''}`}>
      <div className="slot-stage" style={{ backgroundImage: SCENE[id] }} onClick={() => spinning && tl.skip()}>
        <div className="sv-bits" aria-hidden="true">{Array.from({ length: 12 }, (_, k) => <i key={k} />)}</div>
        <div className="slot-head">
          <span className="slot-logo">{th.name}</span>
          {hud.fs ? (
            <span className="slot-fs">Бесплатные вращения <b>{hud.fs.i}</b> из <b>{Math.max(hud.fs.of, hud.fs.i)}</b></span>
          ) : hud.hold ? (
            <span className="slot-fs">Осталось попыток <b>{hud.hold.left}</b></span>
          ) : last && !spinning ? (
            <a className={`slot-verify ${last.payout > 0 ? 'win' : ''}`} href={last.digest === 'demo' ? undefined : `${ctx.explorer}/tx/${last.digest}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              {last.payout > 0 ? `+${fmtSui(last.payout / unit.scale, 4)} ${unit.sym}` : `−${fmtSui(last.stake / unit.scale, 3)} ${unit.sym}`}{last.digest === 'demo' ? ' · демо' : ' · проверить ↗'}
            </a>
          ) : <span className="slot-sub">{th.sub}</span>}
        </div>

        <div className="sv-wrap">
          {id === 'caravan' && (
            <div className="sv-prizes">
              {([['mini', 'Mini', 2000], ['minor', 'Minor', 5000], ['major', 'Major', 15000], ['grand', 'Grand', caravan.GRAND]] as const).map(([k, name, u]) => (
                <span key={k} className={k}><i>{name}</i><b>{n((bet * u) / 100, 3)}</b></span>
              ))}
            </div>
          )}
          {ladder && (
            <div className="sv-ladder">{ladder.map((m) => <span key={m} className={spinning && hud.mult === m ? 'on' : ''}>×{m}</span>)}</div>
          )}
          {id === 'pearl' && bonus && hud.meter && (
            <div className="sv-meter">
              <span className="dots">{Array.from({ length: 4 }, (_, k) => <img key={k} src={IMG.pearl[11]} alt="" className={hud.meter!.level === 10 || k < hud.meter!.value - 4 * pearl.LEVEL.indexOf(hud.meter!.level) ? 'on' : ''} />)}</span>
              {pearl.LEVEL.map((l) => <b key={l} className={hud.meter!.level === l ? 'on' : ''}>×{l}</b>)}
            </div>
          )}
          <div className="sv-frame">
            <div className="sv-grid" style={{ aspectRatio: `${C} / ${id === 'fjord' ? 5.4 : rowsMax * (id === 'tea' ? 1.06 : 1)}` }}>
              {id === 'fjord' ? <div className="sv-cells cols">{Array.from({ length: C }, (_, c) => <i key={c} />)}</div>
                : <div className="sv-cells" style={{ backgroundSize: `${100 / C}% ${100 / rowsMax}%`, gridTemplateColumns: `repeat(${C}, 1fr)` }}>{th.kind === 'reel' && Array.from({ length: C }, (_, c) => <i key={c} />)}</div>}
              {combs && combs.flatMap((col, c) => col.map((v, r) => v > 0 && (
                <div key={`h${c}-${r}-${v}`} className={`sv-comb ${v > 1 ? `m${v}` : ''}`} style={cellPos(c, r, 7)}><svg viewBox="0 0 100 100"><path d="M50 3L93 26V74L50 97L7 74V26Z" /></svg>{v > 1 && <b>×{v}</b>}</div>
              )))}
              {roll && Array.from({ length: C }, (_, c) => {
                const rows = th.rows || tiles.find((t) => t.c === c)?.n || 5;
                return (
                  <div key={`roll${c}`} className={`sv-roll ${roll.mode} ${tense[c] ? 'tense' : ''}`} style={{ left: `${(c * 100) / C}%`, width: `${100 / C}%`, animationDelay: `${roll.d[c]}ms` }}>
                    <div className="sv-tape" style={{ height: `${(2000 / rows)}%` }}>{tape(c).map((v, k) => <div key={k}><img src={IMG[id][th.pays.codes[v]]} alt="" draggable={false} /></div>)}</div>
                  </div>
                );
              })}
              {tiles.map((t) => (
                <div key={t.id} className={`sv-tile ${th.kind === 'reel' ? 'rl' : ''} ${t.st} ${t.gone ? 'gone' : ''} ${t.held ? 'held' : ''} ${t.v === th.scatter ? 'sc' : ''}`}
                  style={{ left: `${(t.c * 100) / C}%`, top: `${(t.y * 100) / t.n}%`, width: `${100 / C}%`, height: `${100 / t.n}%`, transition: t.anim ? undefined : 'none', transitionDelay: t.anim ? `${t.d}ms` : undefined }}>
                  <Face id={id} v={t.v} val={t.val} />
                </div>
              ))}
              {holdFree && [...holdFree.cells].map((k) => { const [c, r] = k.split(',').map(Number); return <div key={k} className={`sv-free ${holdFree.spin ? 'spin' : ''}`} style={cellPos(c, r, 3)}><span><img src={IMG.caravan[10]} alt="" /></span></div>; })}
              {tense.map((on, c) => on && <div key={`t${c}`} className="sv-tense" style={{ left: `${(c * 100) / C}%`, width: `${100 / C}%` }} />)}
              {th.lines && lines.length > 0 && (
                <svg className="paylines sv-lines" viewBox={`0 0 ${C * 100} 300`} preserveAspectRatio="none">
                  {lines.map((w) => <polyline key={w.line} stroke={LINE_COLORS[w.line! % LINE_COLORS.length]} points={Array.from({ length: 5 }, (_, c) => `${c * 100 + 50},${th.lines![w.line! * 5 + c] * 100 + 50}`).join(' ')} />)}
                </svg>
              )}
              {flies.map((f) => (
                <b key={f.id} className="sv-fly" style={{ ['--x1' as string]: `${((f.from[0] + 0.5) * 100) / C}%`, ['--y1' as string]: `${((f.from[1] + 0.5) * 100) / f.n1}%`, ['--x2' as string]: `${((f.to[0] + 0.5) * 100) / C}%`, ['--y2' as string]: `${((f.to[1] + 0.5) * 100) / f.n2}%` }}>{f.text}</b>
              ))}
            </div>
            {labels.length > 0 && <div className="sv-labels">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>}
          </div>
          {id === 'fjord' && <div className="sv-plate"><span>{hud.ways ? `${fmtSui(hud.ways, 0)} способов` : 'До 117 649 способов'}</span>{bonus && <b key={hud.pulse}>×{hud.mult ?? 1}</b>}</div>}
          {id === 'gelato' && !!hud.boost && <div className="sv-plate"><span>Множитель</span><b key={hud.pulse}>×{hud.boost}</b></div>}
          <img key={cheer} className={`sv-mascot ${cheer ? 'cheer' : ''}`} src={IMG[id][th.mascot]} alt="" />
        </div>

        {ov && ov.kind !== 'ask' && (
          <div className="slot-ov sv-ov">
            {ov.kind === 'roof' ? (
              <>
                <div className="sv-roof">{ov.windows!.map((w, k) => <span key={k} className={k < ov.open! ? 'on' : ''}>{k < ov.open! && <b>{w}</b>}</span>)}</div>
                <h3 className="glow">{ov.windows!.slice(0, ov.open).reduce((a, b) => a + b, 0)} бесплатных вращений</h3>
                <p>{th.intro}</p>
              </>
            ) : (
              <>
                {ov.kind === 'intro' && <img className="ov-book" src={IMG[id][th.scatter]} alt="" />}
                {ov.kind === 'summary' && <p>{ov.text}</p>}
                <h3 className="glow">{ov.kind === 'summary' ? `${fmtSui(ov.amount ?? 0, 4)} ${unit.sym}` : ov.title}</h3>
                {ov.kind === 'grand' && <h3>{fmtSui(ov.amount ?? 0, 4)} {unit.sym}</h3>}
                {ov.kind !== 'summary' && ov.text && <p>{ov.text}</p>}
              </>
            )}
          </div>
        )}
        {ov?.kind === 'ask' && th.buy && (
          <div className="slot-ov ask sv-ov" onClick={(e) => e.stopPropagation()}>
            <img className="ov-book" src={IMG[id][th.scatter]} alt="" />
            <h3>Купить {th.buy.what} за {fmtSui(price, 3)} {unit.sym}?</h3>
            <p>Ставка {fmtSui(bet, 3)} {unit.sym}, цена {BUY_X}× ставки. Средняя отдача {n(th.buy.rtp)}%, в обычной игре {n(th.rtp)}%.</p>
            <div className="ask-btns">
              <button className="ghost" onClick={() => setOv(null)}>Отмена</button>
              <button className="primary" onClick={() => { setOv(null); spin(true); }}>Купить</button>
            </div>
          </div>
        )}
        {big && <BigWin sym={unit.sym} amount={big.amount} x={big.x} onClose={() => { setBig(null); bigDone.current?.(); }} />}
      </div>

      <SlotBar steps={unit.steps} bet={bet} setBet={setBet} maxBet={maxBet} win={win.val} winNote={last?.capped ? 'лимит' : undefined}
        canSpin={canSpin && ov?.kind !== 'ask'} spinning={spinning} onSpin={() => (spinning ? tl.skip() : spin())} turbo={turbo} setTurbo={setTurbo}
        auto={auto} setAuto={setAuto} onInfo={() => setInfo(true)} connected={ctx.connected || !!ctx.demo} connect={ctx.connect} />
      {th.buy && (ctx.connected || !!ctx.demo) && (
        <div className="slot-buy">
          <button className="sb-buy" disabled={!canSpin || !!buyLow} onClick={() => setOv({ kind: 'ask' })}>Купить бонус <b>{fmtSui(price, 3)} {unit.sym}</b></button>
          <span className="hint">{!lowFunds && buyLow && !spinning ? buyLow : `${th.buy.text} сразу, цена ${BUY_X}× ставки, RTP ${n(th.buy.rtp)}%`}</span>
        </div>
      )}
      {err && <p className="err-text slot-err">{err}</p>}
      {!err && !spinning && ctx.connected && lowFunds && <p className="hint slot-err">{lowFunds}</p>}
      {maxBet < unit.min && <p className="hint slot-err">Банк казино сейчас слишком мал для этого слота.</p>}

      {info && (
        <div className="paytable" onClick={() => setInfo(false)}>
          <div className="pt-card" onClick={(e) => e.stopPropagation()}>
            <div className="pt-head"><h3>{th.name}: выплаты {th.pays.note} при ставке {fmtSui(bet, 3)} {unit.sym}</h3><button onClick={() => setInfo(false)} aria-label="Закрыть">×</button></div>
            <div className="pt-grid">
              {th.pays.codes.map((s) => (
                <div key={s} className="pt-row">
                  <img src={IMG[id][s]} alt={th.sym[s]} />
                  <div>{th.pays.cols.map(([label, k]) => [label, th.pays.table[s * th.pays.size + k]] as const).filter(([, p]) => p > 0).map(([label, p]) => <span key={label}>{label} <b>{fmtSui((p * bet) / 100, 5)}</b></span>)}</div>
                </div>
              ))}
              <div className="pt-row wide"><img src={IMG[id][th.scatter]} alt={th.sym[th.scatter]} /><div>{th.rules.map((r) => <p key={r}>{r}</p>)}</div></div>
            </div>
            {th.lines && (
              <svg className="pt-lines" viewBox={`0 0 520 ${th.lines.length > 50 ? 116 : 60}`}>
                {Array.from({ length: th.lines.length / 5 }, (_, l) => (
                  <g key={l} transform={`translate(${(l % 10) * 52 + 2} ${Math.floor(l / 10) * 56 + 4})`}>
                    <rect width="46" height="28" rx="3" fill="#0E1628" stroke="#243252" />
                    <polyline points={th.lines!.slice(l * 5, l * 5 + 5).map((row, c) => `${c * 9 + 5},${row * 9 + 5}`).join(' ')} fill="none" stroke={LINE_COLORS[l % LINE_COLORS.length]} strokeWidth="2.5" />
                    <text x="23" y="42" textAnchor="middle" fontSize="11" fill="#8C9BB7">{l + 1}</text>
                  </g>
                ))}
              </svg>
            )}
            <p className="pt-foot">{th.lines ? 'Выплаты на линии идут слева направо. ' : ''}Теоретический возврат игроку (RTP) около {n(th.rtp)}% по симуляции 1 млрд раундов. Максимальный выигрыш за раунд {fmtSui(MAX_X, 0)}× ставки, но не больше 10% банка казино. На самой большой ставке этот лимит срабатывает с 1000×, и возврат снижается до {n(th.rtpMin)}%. Весь раунд решается одной транзакцией со случайным числом Sui.{id === 'cats' || id === 'pearl' || id === 'caravan' ? '' : ` За раунд бывает до ${FREE_CAP} бесплатных вращений.`}</p>
            {th.buy && <p className="pt-foot">Покупка бонуса: {th.buy.text} сразу за {BUY_X}× ставки{id === 'cats' ? `, без выплаты ${cats.SCAT_PAY / 100}× за луны` : ''}. Возврат при покупке {n(th.buy.rtp)}%, на самой большой ставке {n(th.buy.rtpMin)}%.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
