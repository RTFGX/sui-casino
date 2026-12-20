// Strip-based reels. The tape shows the real reel strip; while blurred at full
// speed the position may jump, so every stop takes the same time and lands
// exactly on the on-chain stop position with a small bounce.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

const SPEED = 30; // cells per second
const STOP_RUN = 4; // cells travelled during the stop ease
const C1 = 1.25, C3 = C1 + 1;
const easeOutBack = (x: number) => 1 + C3 * Math.pow(x - 1, 3) + C1 * Math.pow(x - 1, 2);
const STOP_T = (STOP_RUN * (3 * C3 - 2 * C1)) / SPEED; // initial ease speed == SPEED

type R = { p: number; mode: 'idle' | 'spin' | 'stop'; v: number; t0: number; from: number; to: number; land?: () => void; landed?: boolean; done?: () => void };

export type ReelsHandle = {
  spin: (stagger?: number, only?: boolean[]) => void;
  /** Stops reel i after delays[i] ms (from now). onLand fires when each reel hits its stop. */
  stop: (stops: number[], delays: number[], onLand?: (i: number) => void, only?: boolean[]) => Promise<void>;
  set: (stops: number[]) => void;
};

export const Reels = forwardRef<ReelsHandle, { strips: number[][]; img: string[]; rows?: number; initial: number[]; tension?: boolean[] }>(
  function Reels({ strips, img, rows = 3, initial, tension }, ref) {
    const tapes = useRef<(HTMLDivElement | null)[]>([]);
    const st = useRef<R[]>(initial.map((p) => ({ p, mode: 'idle', v: 0, t0: 0, from: p, to: p })));
    const raf = useRef(0);
    // pending staggered starts; a stop cancels them so a reel can't start after it was stopped
    const startT = useRef<(ReturnType<typeof setTimeout> | undefined)[]>([]);

    const draw = (i: number) => {
      const el = tapes.current[i];
      if (!el) return;
      const L = strips[i].length;
      const r = st.current[i];
      const p = ((r.p % L) + L) % L;
      el.style.transform = `translate3d(0, ${(-p / (L + rows + 1)) * 100}%, 0)`;
      const fast = r.mode === 'spin' && r.v > SPEED * 0.6;
      el.classList.toggle('blur', fast);
    };

    const loop = (now: number) => {
      let active = false;
      st.current.forEach((r, i) => {
        if (r.mode === 'spin') {
          const dt = Math.min(0.05, (now - r.t0) / 1000);
          r.t0 = now;
          r.v = Math.min(SPEED, r.v + SPEED * dt * 4);
          r.p -= r.v * dt;
          active = true;
        } else if (r.mode === 'stop') {
          const x = Math.min(1, (now - r.t0) / 1000 / STOP_T);
          r.p = r.from - (r.from - r.to) * easeOutBack(x);
          if (!r.landed && x > 0.45) { r.landed = true; r.land?.(); }
          if (x >= 1) { r.p = r.to; r.mode = 'idle'; r.v = 0; r.done?.(); } else active = true;
        }
        draw(i);
      });
      raf.current = active ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf.current) raf.current = requestAnimationFrame(loop); };

    useEffect(() => { st.current.forEach((_, i) => draw(i)); return () => cancelAnimationFrame(raf.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useImperativeHandle(ref, () => ({
      spin(stagger = 70, only) {
        st.current.forEach((r, i) => {
          if (only && !only[i]) return;
          clearTimeout(startT.current[i]);
          startT.current[i] = setTimeout(() => {
            startT.current[i] = undefined;
            // tiny wind-up: nudge the reel back before it accelerates
            r.mode = 'spin'; r.v = -SPEED * 0.25; r.t0 = performance.now(); kick();
          }, i * stagger);
        });
      },
      stop(stops, delays, onLand, only) {
        return Promise.all(stops.map((s, i) => new Promise<void>((done) => {
          if (only && !only[i]) return done();
          clearTimeout(startT.current[i]); startT.current[i] = undefined;
          setTimeout(() => {
            clearTimeout(startT.current[i]); startT.current[i] = undefined;
            const r = st.current[i];
            r.mode = 'stop'; r.t0 = performance.now(); r.landed = false;
            r.to = s; r.from = s + STOP_RUN; // jump while blurred, then ease exactly onto the stop
            r.p = r.from; r.land = () => onLand?.(i); r.done = done;
            tapes.current[i]?.classList.remove('blur');
            kick();
          }, delays[i]);
        }))).then(() => {});
      },
      set(stops) { stops.forEach((s, i) => { const r = st.current[i]; r.p = s; r.mode = 'idle'; draw(i); }); },
    }));

    return (
      <div className="reels" style={{ ['--rows' as string]: rows }}>
        {strips.map((strip, i) => {
          const cells = [...strip, ...strip.slice(0, rows + 1)];
          return (
            <div className={`reel ${tension?.[i] ? 'tension' : ''}`} key={i}>
              <div className="tape" ref={(el) => { tapes.current[i] = el; }} style={{ height: `${(cells.length / rows) * 100}%` }}>
                {cells.map((s, k) => (
                  <div className="sym" key={k}><img src={img[s]} alt="" draggable={false} /></div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  },
);
