import { useEffect, useRef, useState } from 'react';
import { sfx } from '../sound';
import type { Phase, Outcome } from './types';

export function DiceStage({ phase, outcome, target, setTarget, recent, onDone }: {
  phase: Phase; outcome: Outcome; target: number; setTarget: (v: number) => void; recent: { v: number; won: boolean }[]; onDone: () => void;
}) {
  const [val, setVal] = useState<number | null>(null);
  const [pos, setPos] = useState(50);
  const [settle, setSettle] = useState(false);
  const lastTick = useRef(0);

  useEffect(() => {
    let raf = 0;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (phase === 'wait') {
      setSettle(false);
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = now - t0;
        // bubble sweeps back and forth while numbers flicker
        const p = 50 + Math.sin(t / 180) * 42;
        setPos(p);
        if (now - lastTick.current > 70) { lastTick.current = now; setVal(1 + Math.floor(Math.random() * 100)); sfx.tick(); }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } else if (phase === 'reveal' && outcome) {
      setSettle(true);
      setPos(outcome.result);
      const D = reduce ? 100 : 900;
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = (now - t0) / D;
        if (k < 1) {
          if (now - lastTick.current > 50 + 250 * k) { lastTick.current = now; setVal(1 + Math.floor(Math.random() * 100)); sfx.tick(); }
          raf = requestAnimationFrame(tick);
        } else {
          setVal(outcome.result);
          setTimeout(onDone, 120);
        }
      };
      raf = requestAnimationFrame(tick);
    } else if (phase === 'idle' && !outcome) {
      setVal(null);
    }
    return () => cancelAnimationFrame(raf);
  }, [phase, outcome, onDone]);

  const done = phase === 'idle' && outcome;
  const cls = done ? (outcome!.won ? 'win' : 'lose') : '';
  return (
    <div className={`stage dice-stage ${done ? (outcome!.won ? 'is-win' : 'is-lose') : ''}`}>
      <div className="recent">
        {recent.slice(0, 8).map((r, i) => <span key={i} className={r.won ? 'win' : 'lose'}>{r.v}</span>)}
      </div>
      <div className="rail-wrap">
        <div className="rail-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        <div className="rail">
          <div className="rail-win" style={{ width: `${target}%` }} />
          <div className="rail-lose" style={{ left: `${target}%` }} />
          <input type="range" min={1} max={95} value={target} aria-label="Цель: выигрыш, если выпадет не больше"
            disabled={phase !== 'idle'} onChange={(e) => { setTarget(Number(e.target.value)); sfx.click(); }} />
          {val !== null && (
            <div className={`bubble ${cls} ${settle ? 'settle' : ''}`} style={{ left: `${pos}%` }}>{val}</div>
          )}
        </div>
      </div>
      <div className="stage-label">Выигрыш, если выпадет от 1 до <b>{target}</b></div>
    </div>
  );
}
