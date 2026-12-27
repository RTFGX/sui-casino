// Shared pieces for slot games: context from the app, skippable timing,
// count-up, big-win overlay and the bottom control bar.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { slotSfx } from './slotSound';
import { sfx } from '../sound';
import { confetti } from '../fx';
import type { Coin } from '../config';

export type SlotCtx = {
  connected: boolean;
  connect: ReactNode;
  /** Coin the player bets in. */
  unit: Coin;
  /** Player's balance in that coin, base units; null while unknown. */
  balance: number | null;
  /** Player's SUI (gas) in MIST; null while unknown. */
  gasBalance: number | null;
  /** Largest bet the pool of this coin takes now (null = not loaded yet). */
  maxBet: number | null;
  paused: boolean;
  /** Signs and executes `${latest}::${fn}(house, pool, random, coin)`; returns the event of type `${module}::${event}`. */
  run: (fn: string, betMist: bigint, event: string, extraU64?: bigint) => Promise<{ digest: string; bcs: Uint8Array }>;
  /** Call when the round's animation is over: the balance updates only then. */
  after: (digest: string) => void;
  explorer: string;
  /** Hidden demo mode: rounds are generated locally, nothing is sent on-chain. */
  demo: '' | 'on' | 'fs';
};

export const fmtSui = (v: number, d = 4) => v.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** The chosen bet, lowered to the largest step the pool takes now. */
export function useBet(ctx: SlotCtx) {
  const { steps, start } = ctx.unit;
  const [wanted, setBet] = useState(start);
  const maxBet = ctx.maxBet ?? start;
  const bet = Math.max(steps[0], ...steps.filter((v) => v <= Math.min(wanted, maxBet) + 1e-9));
  return { bet, setBet, maxBet };
}

/** Gas budget of a slot call. Unused gas is not charged, but the wallet must hold the whole budget on top of the bet.
 *  It must cover the longest bonus round, or a big win would be reverted. */
export const slotGasMist = (fn: string) => (/^(oracle|honey|fjord|tea)/.test(fn) ? 300_000_000 : fn.startsWith('gelato') ? 100_000_000 : 50_000_000);

/** What the wallet lacks for a bet of `cost` units and a gas budget of `gas` MIST; '' if nothing (or not loaded yet). */
export function fundsHint(unit: Coin, balance: number | null, gasBalance: number | null, cost: number, gas: number) {
  const spare = 'с запасом на комиссию. Неизрасходованный запас не списывается.';
  if (balance === null || gasBalance === null) return '';
  if (unit.id === 'sui') return balance < cost + gas ? `Не хватает SUI: на балансе нужно ${fmtSui((cost + gas) / unit.scale, 3)} ${spare}` : '';
  if (balance < cost) return `Не хватает ${unit.sym}: нужно ${fmtSui(cost / unit.scale, 2)}. Нажмите «Получить» вверху.`;
  return gasBalance < gas ? `Не хватает SUI на комиссию: на балансе нужно ${fmtSui(gas / 1e9, 3)}. Переключитесь на SUI и нажмите «Получить». Неизрасходованный запас не списывается.` : '';
}
export const missingFunds = (ctx: SlotCtx, fn: string, cost: number) => (ctx.demo ? '' : fundsHint(ctx.unit, ctx.balance, ctx.gasBalance, cost, slotGasMist(fn)));

/** Timer that can be hurried by the player (click / tap on the stage). */
export function useTimeline(turbo: boolean) {
  const pending = useRef(new Set<() => void>());
  const hurry = useRef(false);
  const sleep = (ms: number) => new Promise<void>((res) => {
    const f = hurry.current ? 0.12 : turbo ? 0.5 : 1;
    const done = () => { clearTimeout(t); pending.current.delete(done); res(); };
    const t = setTimeout(done, ms * f);
    pending.current.add(done);
  });
  const skip = () => { hurry.current = true; [...pending.current].forEach((d) => d()); };
  const reset = () => { hurry.current = false; };
  return { sleep, skip, reset, hurried: () => hurry.current };
}

/** Animated number. */
export function useCountUp() {
  const [val, setVal] = useState(0);
  const raf = useRef(0);
  const cur = useRef(0);
  const to = (target: number, ms: number, tick = true) => new Promise<void>((res) => {
    cancelAnimationFrame(raf.current);
    const from = cur.current, t0 = performance.now();
    let last = 0;
    const f = (now: number) => {
      const x = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms);
      const v = from + (target - from) * (1 - Math.pow(1 - x, 2));
      cur.current = v; setVal(v);
      if (tick && now - last > 60 && x < 1) { slotSfx.count(); last = now; }
      if (x < 1) raf.current = requestAnimationFrame(f); else res();
    };
    raf.current = requestAnimationFrame(f);
  });
  const set = (v: number) => { cancelAnimationFrame(raf.current); cur.current = v; setVal(v); };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { val, to, set };
}

export const winTier = (x: number) => (x >= 100 ? 'Эпический выигрыш' : x >= 40 ? 'Огромный выигрыш' : x >= 15 ? 'Крупный выигрыш' : '');

export function BigWin({ sym, amount, x, onClose }: { sym: string; amount: number; x: number; onClose: () => void }) {
  const c = useCountUp();
  useEffect(() => {
    slotSfx.bigWin();
    confetti(0.5, 0.3, 260);
    const t2 = setTimeout(() => confetti(0.3, 0.4, 140), 700);
    const t3 = setTimeout(() => confetti(0.7, 0.4, 140), 1300);
    c.to(amount, Math.min(4200, 1600 + x * 12)).then(() => setTimeout(onClose, 1500));
    return () => { clearTimeout(t2); clearTimeout(t3); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="bigwin" onClick={() => { c.set(amount); setTimeout(onClose, 250); }}>
      <div className="bw-rays" />
      <div className="bw-title">{winTier(x)}</div>
      <div className="bw-amt">{fmtSui(c.val, 4)} <small>{sym}</small></div>
      <div className="bw-x">{x.toFixed(1)}× ставки</div>
    </div>
  );
}

export function SlotBar(p: {
  steps: number[]; bet: number; setBet: (v: number) => void; maxBet: number; win: number; winNote?: string;
  canSpin: boolean; spinning: boolean; onSpin: () => void; turbo: boolean; setTurbo: (v: boolean) => void;
  auto: number; setAuto: (v: number) => void; onInfo: () => void; connected: boolean; connect: ReactNode;
}) {
  const steps = p.steps.filter((v) => v <= p.maxBet + 1e-9);
  const idx = Math.max(0, steps.findIndex((v) => Math.abs(v - p.bet) < 1e-9));
  const change = (d: number) => { sfx.click(); const n = steps[Math.min(steps.length - 1, Math.max(0, idx + d))]; if (n) p.setBet(n); };
  return (
    <div className="slot-bar">
      <div className="sb-box">
        <span>Ставка</span>
        <div className="sb-bet">
          <button onClick={() => change(-1)} disabled={p.spinning || idx <= 0} aria-label="Меньше">−</button>
          <b>{fmtSui(p.bet, 3)}</b>
          <button onClick={() => change(1)} disabled={p.spinning || idx >= steps.length - 1} aria-label="Больше">+</button>
        </div>
      </div>
      <div className="sb-box sb-win">
        <span>Выигрыш{p.winNote ? ` · ${p.winNote}` : ''}</span>
        <b className={p.win > 0 ? 'pos' : ''}>{fmtSui(p.win, 4)}</b>
      </div>
      <div className="sb-actions">
        <button className="sb-small" onClick={p.onInfo} aria-label="Таблица выплат" title="Таблица выплат">i</button>
        <button className={`sb-small ${p.turbo ? 'on' : ''}`} onClick={() => { sfx.click(); p.setTurbo(!p.turbo); }} title="Быстрая игра" aria-label="Быстрая игра">
          <svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>
        </button>
        {p.connected ? (
          <button className={`sb-spin ${p.spinning ? 'busy' : ''}`} onClick={p.onSpin} disabled={!p.canSpin && !p.spinning} aria-label="Крутить">
            <svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-2.34-5.66" /><path d="M20 4v5h-5" /></svg>
          </button>
        ) : <div className="sb-connect">{p.connect}</div>}
        <button className={`sb-small sb-auto ${p.auto > 0 ? 'on' : ''}`} onClick={() => { sfx.click(); p.setAuto(p.auto > 0 ? 0 : 10); }} disabled={!p.connected || (!p.canSpin && !p.spinning && p.auto === 0)} title="Автоигра: 10 вращений">
          {p.auto > 0 ? p.auto : 'Авто'}
        </button>
      </div>
    </div>
  );
}
