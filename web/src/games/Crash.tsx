import { useEffect, useRef, useState } from 'react';
import { sfx } from '../sound';
import type { Phase, Outcome } from './types';

// Rocket drawn with Path2D, nose pointing right (+x), centred on (0,0).
const BODY = new Path2D('M26 0C18-9 4-11-14-9l-6 9 6 9C4 11 18 9 26 0z');
const WINDOW_R = 4.2;
const FIN_T = new Path2D('M-10-8l-10-10 4 11z');
const FIN_B = new Path2D('M-10 8l-10 10 4-11z');

type P = { x: number; y: number; vx: number; vy: number; life: number; c: string };

export function CrashStage({ phase, outcome, target, onDone }: { phase: Phase; outcome: Outcome; target: number; onDone: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [m, setM] = useState(1);
  const [state, setState] = useState<'pad' | 'fly' | 'crash'>('pad');
  const s = useRef({ t: 0, m: 1, pts: [] as { t: number; m: number }[], parts: [] as P[], stars: [] as { x: number; y: number; z: number }[], crashed: false, wonAt: 0 });

  useEffect(() => {
    s.current.stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: 0.2 + Math.random() * 0.8 }));
  }, []);

  // drawing loop runs always (cheap), reading s.current
  useEffect(() => {
    let raf = 0;
    const c = cv.current!;
    const g = c.getContext('2d')!;
    const draw = (now: number) => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      const W = c.clientWidth, H = c.clientHeight;
      if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const S = s.current;
      const L = 40, B = 26, T = 18, R = 14; // paddings
      const tMax = Math.max(4, S.t * 1.12);
      const mMax = Math.max(2, S.m * 1.18);
      const X = (t: number) => L + (t / tMax) * (W - L - R);
      const Y = (mm: number) => H - B - ((mm - 1) / (mMax - 1)) * (H - B - T);

      // stars drift left faster as we speed up
      const speed = S.crashed ? 0 : 0.02 + Math.min(0.4, (S.m - 1) * 0.05);
      for (const st of S.stars) {
        if (S.pts.length) st.x -= speed * st.z * 0.02;
        if (st.x < 0) { st.x = 1; st.y = Math.random(); }
        g.fillStyle = `rgba(200,215,255,${0.25 + st.z * 0.5})`;
        g.fillRect(st.x * W, st.y * (H - B), st.z * 1.8, st.z * 1.8);
      }
      // grid + labels
      g.strokeStyle = 'rgba(138,155,184,.14)'; g.lineWidth = 1;
      g.fillStyle = 'rgba(138,155,184,.8)'; g.font = '11px Inter, sans-serif'; g.textAlign = 'right';
      const steps = 4;
      for (let i = 0; i <= steps; i++) {
        const mm = 1 + ((mMax - 1) * i) / steps, y = Y(mm);
        g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke();
        g.fillText(`${mm.toFixed(mm < 10 ? 1 : 0)}×`, L - 6, y + 4);
      }
      // target line
      const tg = target / 100;
      if (tg <= mMax) {
        g.setLineDash([5, 5]); g.strokeStyle = 'rgba(34,197,94,.7)';
        g.beginPath(); g.moveTo(L, Y(tg)); g.lineTo(W - R, Y(tg)); g.stroke(); g.setLineDash([]);
        g.textAlign = 'left'; g.fillStyle = 'rgba(34,197,94,.95)';
        g.fillText(`цель ${tg.toFixed(2)}×`, L + 6, Y(tg) - 6);
      }
      // curve with glow + filled area
      if (S.pts.length > 1) {
        const grad = g.createLinearGradient(0, T, 0, H - B);
        const col = S.crashed ? (S.wonAt ? '34,197,94' : '239,68,68') : '59,130,246';
        grad.addColorStop(0, `rgba(${col},.35)`); grad.addColorStop(1, `rgba(${col},0)`);
        g.beginPath(); g.moveTo(X(0), Y(1));
        for (const p of S.pts) g.lineTo(X(p.t), Y(p.m));
        g.lineTo(X(S.t), H - B); g.lineTo(X(0), H - B); g.closePath(); g.fillStyle = grad; g.fill();
        g.beginPath(); g.moveTo(X(0), Y(1));
        for (const p of S.pts) g.lineTo(X(p.t), Y(p.m));
        g.strokeStyle = `rgb(${col})`; g.lineWidth = 3; g.shadowColor = `rgba(${col},.8)`; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
        if (S.wonAt) { // cash-out flag
          const fx = X(S.wonAt), fy = Y(tg);
          g.fillStyle = '#22C55E'; g.beginPath(); g.arc(fx, fy, 5, 0, 7); g.fill();
        }
      }
      // rocket
      if (!S.crashed) {
        const n = S.pts.length;
        const tip = n ? S.pts[n - 1] : { t: 0, m: 1 };
        const prev = n > 3 ? S.pts[n - 4] : { t: 0, m: 1 };
        const x = X(tip.t), y = Y(tip.m);
        const ang = n > 3 ? Math.atan2(Y(tip.m) - Y(prev.m), X(tip.t) - X(prev.t)) : -0.25;
        const shake = S.pts.length ? 0 : Math.sin(now / 30) * 1.2;
        g.save(); g.translate(x + shake, y - 2); g.rotate(ang); g.scale(1.1, 1.1);
        // flame
        const fl = 10 + Math.random() * 8 * (S.pts.length ? 1 : 0.4);
        const fg = g.createLinearGradient(-20, 0, -20 - fl, 0);
        fg.addColorStop(0, '#FDE68A'); fg.addColorStop(.5, '#F97316'); fg.addColorStop(1, 'rgba(239,68,68,0)');
        g.fillStyle = fg; g.beginPath(); g.moveTo(-18, -5); g.lineTo(-20 - fl, 0); g.lineTo(-18, 5); g.fill();
        g.fillStyle = '#E5E7EB'; g.fill(BODY);
        g.fillStyle = '#3B82F6'; g.fill(FIN_T); g.fill(FIN_B);
        g.fillStyle = '#0B1220'; g.beginPath(); g.arc(6, 0, WINDOW_R, 0, 7); g.fill();
        g.fillStyle = '#93C5FD'; g.beginPath(); g.arc(6, 0, WINDOW_R - 1.6, 0, 7); g.fill();
        g.restore();
      }
      // particles
      S.parts = S.parts.filter((p) => p.life > 0);
      for (const p of S.parts) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.98; p.life -= 0.016;
        g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c;
        g.beginPath(); g.arc(X(0) + p.x, p.y, 2.2, 0, 7); g.fill(); g.globalAlpha = 1;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  useEffect(() => {
    let raf = 0;
    const S = s.current;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (phase === 'wait') {
      Object.assign(S, { t: 0, m: 1, pts: [], parts: [], crashed: false, wonAt: 0 });
      setM(1); setState('pad');
    } else if (phase === 'reveal' && outcome) {
      const end = Math.max(1, outcome.result / 100);
      let r = Math.LN2 / 1.6; // 2× after 1.6 s
      if (Math.log(end) / r > 6) r = Math.log(end) / 6; // never longer than 6 s
      const D = reduce ? 0.05 : Math.log(end) / r;
      const tg = target / 100;
      sfx.launch(); setState('fly');
      const t0 = performance.now();
      const tick = (now: number) => {
        const t = Math.min(D, (now - t0) / 1000);
        const mm = Math.min(end, Math.exp(r * t));
        S.t = t; S.m = mm; S.pts.push({ t, m: mm });
        if (!S.wonAt && outcome.won && mm >= tg) { S.wonAt = Math.log(tg) / r; sfx.win(); }
        setM(mm);
        if (t < D) raf = requestAnimationFrame(tick);
        else {
          S.crashed = true; setState('crash'); sfx.boom();
          // explosion at the tip, stored relative to the x-origin for simplicity
          const c = cv.current!;
          const W = c.clientWidth, H = c.clientHeight;
          const tMax = Math.max(4, S.t * 1.12), mMax = Math.max(2, S.m * 1.18);
          const x = (S.t / tMax) * (W - 54), y = H - 26 - ((S.m - 1) / (mMax - 1)) * (H - 44);
          for (let i = 0; i < 60; i++) {
            const a = Math.random() * 6.28, v = 1 + Math.random() * 4;
            S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.6, c: ['#FDE68A', '#F97316', '#EF4444', '#E5E7EB'][i % 4] });
          }
          setTimeout(onDone, 650);
        }
      };
      raf = requestAnimationFrame(tick);
    } else if (phase === 'idle' && !outcome) {
      Object.assign(S, { t: 0, m: 1, pts: [], parts: [], crashed: false, wonAt: 0 });
      setM(1); setState('pad');
    }
    return () => cancelAnimationFrame(raf);
  }, [phase, outcome, onDone, target]);

  const done = phase === 'idle' && outcome;
  return (
    <div className={`stage crash-stage ${done ? (outcome!.won ? 'is-win' : 'is-lose') : ''}`}>
      <canvas ref={cv} className="crash-canvas" />
      <div className={`crash-mult ${state === 'crash' ? (outcome?.won ? 'win' : 'lose') : ''}`}>
        {m.toFixed(2)}×
        <small>
          {phase === 'wait' ? 'Готовимся к взлёту…' : state === 'crash' ? (outcome?.won ? `Забрали на ${(target / 100).toFixed(2)}×` : 'Краш') : state === 'fly' ? 'Летим' : `Цель ${(target / 100).toFixed(2)}×`}
        </small>
      </div>
    </div>
  );
}
