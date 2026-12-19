import { useEffect, useRef, useState } from 'react';

// Visual "stage" above the controls. phase:
//  idle   – nothing in flight, shows the last result (or a neutral state)
//  wait   – transaction is being signed / executed: endless animation
//  reveal – result known: animate to it, then call onDone()
export type Phase = 'idle' | 'wait' | 'reveal';
export type Outcome = { result: number; choice: number; won: boolean } | null;

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function CoinStage({ phase, outcome, side, onDone }: { phase: Phase; outcome: Outcome; side: number; onDone: () => void }) {
  const [angle, setAngle] = useState(0);
  const [dur, setDur] = useState(0);
  const angleRef = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    clearInterval(timer.current);
    if (phase === 'wait') {
      // keep adding half-turns while we wait
      setDur(400);
      const step = () => { angleRef.current += 180; setAngle(angleRef.current); };
      step();
      timer.current = window.setInterval(step, 400);
    } else if (phase === 'reveal' && outcome) {
      // land on the result: 0° shows heads (О), 180° shows tails (Р), plus 3 extra turns
      const base = Math.ceil(angleRef.current / 360) * 360 + 1080;
      angleRef.current = base + (outcome.result === 1 ? 180 : 0);
      const d = reduced() ? 200 : 1400;
      setDur(d);
      setAngle(angleRef.current);
      const t = window.setTimeout(onDone, d + 100);
      return () => clearTimeout(t);
    }
    return () => clearInterval(timer.current);
  }, [phase, outcome, onDone]);

  const landed = phase === 'idle' && outcome;
  return (
    <div className="stage coin-stage">
      <div className={`coin ${landed ? (outcome!.won ? 'won' : 'lost') : ''}`}
        style={{ transform: `rotateY(${angle}deg)`, transition: `transform ${dur}ms ${phase === 'reveal' ? 'cubic-bezier(.15,.7,.2,1)' : 'linear'}` }}>
        <div className="face front">О</div>
        <div className="face back">Р</div>
      </div>
      <p className="stage-cap">
        {phase === 'wait' ? 'Монета в воздухе…' : landed ? (outcome!.won ? 'Угадали' : 'Не угадали') : `Ваш выбор: ${side === 0 ? 'орёл' : 'решка'}`}
      </p>
    </div>
  );
}

export function DiceStage({ phase, outcome, target, onDone }: { phase: Phase; outcome: Outcome; target: number; onDone: () => void }) {
  const [shown, setShown] = useState<number | null>(null);
  const [pos, setPos] = useState<number | null>(null);
  useEffect(() => {
    if (phase === 'wait') {
      const t = window.setInterval(() => { const v = 1 + Math.floor(Math.random() * 100); setShown(v); setPos(v); }, 70);
      return () => clearInterval(t);
    }
    if (phase === 'reveal' && outcome) {
      // slow down and settle on the real roll
      const d = reduced() ? 150 : 1100;
      const start = performance.now();
      let raf = 0;
      let lastFlip = 0;
      const tick = (now: number) => {
        const k = Math.min(1, (now - start) / d);
        if (k < 1) {
          if (now - lastFlip > 60 + 260 * k) { lastFlip = now; const v = 1 + Math.floor(Math.random() * 100); setShown(v); }
          raf = requestAnimationFrame(tick);
        } else {
          setShown(outcome.result); setPos(outcome.result);
          setTimeout(onDone, 150);
        }
      };
      setPos(outcome.result);
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    if (phase === 'idle' && !outcome) { setShown(null); setPos(null); }
  }, [phase, outcome, onDone]);

  const landed = phase === 'idle' && outcome;
  return (
    <div className="stage dice-stage">
      <div className={`roll ${landed ? (outcome!.won ? 'won' : 'lost') : ''}`}>{shown ?? '—'}</div>
      <div className="track">
        <div className="win-zone" style={{ width: `${target}%` }} />
        {pos !== null && <div className={`marker ${phase === 'wait' ? 'fast' : ''}`} style={{ left: `${pos - 0.5}%` }} />}
      </div>
      <div className="track-labels"><span>1</span><span>выигрыш до {target}</span><span>100</span></div>
    </div>
  );
}

// Crash: multiplier grows like 1.06^t (t in tenths of a second) until the crash point.
const GROWTH = Math.log(1.0075); // per frame-time unit (ms/16)
export function CrashStage({ phase, outcome, target, onDone }: { phase: Phase; outcome: Outcome; target: number; onDone: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(320);
  const [m, setM] = useState(1);
  const [pts, setPts] = useState<number[]>([1]);
  const [crashed, setCrashed] = useState(false);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let raf = 0;
    if (phase === 'wait') {
      setCrashed(false); setM(1); setPts([1]);
    } else if (phase === 'reveal' && outcome) {
      const end = outcome.result / 100;
      // time to reach the crash point, capped so 100× doesn't take forever
      const total = reduced() ? 1 : Math.min(260, Math.log(Math.max(end, 1.001)) / GROWTH);
      const g = Math.log(Math.max(end, 1.001)) / Math.max(total, 1);
      const start = performance.now();
      setCrashed(false);
      setPts([1]);
      const tick = (now: number) => {
        const t = (now - start) / 16;
        if (t >= total) {
          setM(end); setPts((p) => [...p, end]); setCrashed(true);
          setTimeout(onDone, 500);
          return;
        }
        const v = Math.exp(g * t);
        setM(v); setPts((p) => [...p, v]);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } else if (phase === 'idle' && !outcome) {
      setM(1); setPts([1]); setCrashed(false);
    }
    return () => cancelAnimationFrame(raf);
  }, [phase, outcome, onDone]);

  const H = 150, pad = 6;
  const tgt = target / 100;
  const top = Math.max(2, tgt * 1.15, m * 1.1);
  const y = (v: number) => H - pad - ((Math.log(v) / Math.log(top)) * (H - 2 * pad));
  const n = Math.max(pts.length - 1, 1);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${(pad + (i / n) * (w - 2 * pad)).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const passed = m >= tgt;
  const color = crashed ? (outcome && outcome.won ? '#047857' : '#B91C1C') : '#1A56DB';

  return (
    <div className="stage crash-stage">
      <div className={`mult ${crashed ? (outcome?.won ? 'won' : 'lost') : ''}`}>
        {m.toFixed(2)}×
        <small>{phase === 'wait' ? 'ждём блокчейн…' : crashed ? (outcome?.won ? `забрали на ${tgt.toFixed(2)}×` : 'краш') : passed && phase === 'reveal' ? `забрали на ${tgt.toFixed(2)}×` : ''}</small>
      </div>
      <svg ref={svgRef} className="chart" height={H} width="100%" role="img" aria-label="График множителя">
        <line x1={pad} x2={w - pad} y1={y(tgt)} y2={y(tgt)} className="tgt" />
        <text x={w - pad} y={y(tgt) - 4} textAnchor="end" className="tgt-label">цель {tgt.toFixed(2)}×</text>
        <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
