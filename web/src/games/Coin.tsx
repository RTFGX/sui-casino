import { useEffect, useRef } from 'react';
import { sfx } from '../sound';
import type { Phase, Outcome } from './types';

const LAYERS = 14; // coin thickness in px (stacked discs make a solid metal edge)

function Face({ kind }: { kind: 'heads' | 'tails' }) {
  const id = `g-${kind}`;
  return (
    <svg viewBox="0 0 200 200" className="coin-svg" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-m`} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#FFF1C1" />
          <stop offset=".35" stopColor="#F5C451" />
          <stop offset=".75" stopColor="#C98A12" />
          <stop offset="1" stopColor="#8A5A06" />
        </radialGradient>
        <linearGradient id={`${id}-r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFE7A0" />
          <stop offset=".5" stopColor="#B57A0C" />
          <stop offset="1" stopColor="#FFD36B" />
        </linearGradient>
        <linearGradient id={`${id}-e`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF6D8" />
          <stop offset="1" stopColor="#9C6508" />
        </linearGradient>
      </defs>
      <circle cx="100" cy="100" r="98" fill={`url(#${id}-r)`} />
      <circle cx="100" cy="100" r="86" fill={`url(#${id}-m)`} />
      <circle cx="100" cy="100" r="80" fill="none" stroke="#8A5A06" strokeOpacity=".45" strokeWidth="1.5" strokeDasharray="2 4" />
      {kind === 'heads' ? (
        <g fill={`url(#${id}-e)`} stroke="#7A4E05" strokeWidth="2" strokeLinejoin="round">
          {/* stylised eagle: head, spread wings, tail */}
          <path d="M100 52c9 0 15 7 15 15 0 5-2 9-6 12l10 4-12 4c-2 3-4 5-7 6-3-1-5-3-7-6l-12-4 10-4c-4-3-6-7-6-12 0-8 6-15 15-15z" />
          <path d="M92 96c-14-4-30-14-44-30 2 14 7 26 15 34-6 0-12-2-17-5 7 12 19 19 33 20-4 3-9 5-15 5 12 7 22 7 30 3zM108 96c14-4 30-14 44-30-2 14-7 26-15 34 6 0 12-2 17-5-7 12-19 19-33 20 4 3 9 5 15 5-12 7-22 7-30 3z" />
          <path d="M92 104h16l6 34-14 10-14-10z" />
        </g>
      ) : (
        <g>
          <text x="100" y="122" textAnchor="middle" fontFamily="Manrope, Inter, sans-serif" fontSize="76" fontWeight="800" fill={`url(#${id}-e)`} stroke="#7A4E05" strokeWidth="2">1</text>
          <text x="100" y="150" textAnchor="middle" fontFamily="Manrope, Inter, sans-serif" fontSize="18" fontWeight="800" letterSpacing="4" fill="#7A4E05">SUI</text>
          {Array.from({ length: 18 }, (_, i) => {
            const a = (i / 18) * Math.PI * 2;
            return <circle key={i} cx={100 + Math.cos(a) * 70} cy={100 + Math.sin(a) * 70} r="2.6" fill="#7A4E05" opacity=".55" />;
          })}
        </g>
      )}
    </svg>
  );
}

export function CoinStage({ phase, outcome, side, onDone }: { phase: Phase; outcome: Outcome; side: number; onDone: () => void }) {
  const coin = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const st = useRef({ angle: 0, y: 0 });

  const apply = () => {
    const { angle, y } = st.current;
    if (coin.current) coin.current.style.transform = `translateY(${y}px) rotateX(${angle}deg)`;
    if (shadow.current) {
      const k = 1 + y / 260; // y is negative when in the air
      shadow.current.style.transform = `scale(${Math.max(0.35, k)})`;
      shadow.current.style.opacity = String(Math.max(0.15, 0.55 * k));
    }
  };

  useEffect(() => {
    let raf = 0;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (phase === 'wait') {
      sfx.toss();
      let last = performance.now();
      const t0 = last;
      const tick = (now: number) => {
        const dt = now - last; last = now;
        const t = now - t0;
        st.current.angle += dt * 0.9; // ~2.5 turns per second
        const rise = Math.min(1, t / 350);
        st.current.y = -110 * (1 - (1 - rise) ** 3) + Math.sin(t / 260) * 8;
        apply();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } else if (phase === 'reveal' && outcome) {
      const from = st.current.angle, fromY = st.current.y;
      const target = Math.ceil(from / 360) * 360 + 720 + (outcome.result === 1 ? 180 : 0);
      const D = reduce ? 200 : 1300;
      const t0 = performance.now();
      let landed = false;
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / D);
        const e = 1 - (1 - k) ** 3;
        st.current.angle = from + (target - from) * e;
        // fall with a small bounce at the end
        const fall = Math.min(1, k / 0.8);
        let y = fromY * (1 - fall * fall);
        if (k > 0.8) { const b = (k - 0.8) / 0.2; y = -14 * Math.sin(b * Math.PI) * (1 - b); }
        st.current.y = y;
        apply();
        if (!landed && k > 0.8) { landed = true; sfx.land(); }
        if (k < 1) raf = requestAnimationFrame(tick);
        else { st.current.angle = target % 360; apply(); onDone(); }
      };
      raf = requestAnimationFrame(tick);
    } else if (phase === 'idle' && !outcome) {
      st.current = { angle: side === 1 ? 180 : 0, y: 0 };
      apply();
    }
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, outcome, onDone]);

  useEffect(() => {
    if (phase === 'idle' && !outcome) { st.current = { angle: side === 1 ? 180 : 0, y: 0 }; apply(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side]);

  const done = phase === 'idle' && outcome;
  return (
    <div className={`stage coin-stage ${done ? (outcome!.won ? 'is-win' : 'is-lose') : ''}`}>
      <div className="coin-scene">
        <div className="coin3d" ref={coin}>
          {Array.from({ length: LAYERS }, (_, i) => (
            <div key={i} className="coin-edge" style={{ transform: `translateZ(${i - LAYERS / 2}px)` }} />
          ))}
          <div className="coin-face" style={{ transform: `translateZ(${LAYERS / 2}px)` }}><Face kind="heads" /></div>
          <div className="coin-face" style={{ transform: `rotateX(180deg) translateZ(${LAYERS / 2}px)` }}><Face kind="tails" /></div>
        </div>
        <div className="coin-shadow" ref={shadow} />
      </div>
      <div className="stage-label">
        {phase === 'wait' ? 'Монета в воздухе…' : done ? (outcome!.result === 0 ? 'Орёл' : 'Решка') : side === 0 ? 'Вы ставите на орла' : 'Вы ставите на решку'}
      </div>
    </div>
  );
}
