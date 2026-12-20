// Slot sounds, synthesized (no files).
import { noise, tone } from '../sound';

let spinTimer: ReturnType<typeof setInterval> | null = null;
export const slotSfx = {
  spinStart() {
    noise(0.25, 300, 1400, 0.06);
    if (spinTimer) clearInterval(spinTimer);
    let k = 0;
    spinTimer = setInterval(() => { tone(k++ % 2 ? 190 : 240, 0.04, { type: 'triangle', gain: 0.035 }); }, 70);
  },
  spinEnd() { if (spinTimer) clearInterval(spinTimer); spinTimer = null; },
  reelStop(i: number) {
    tone(150 - i * 6, 0.12, { type: 'sine', gain: 0.16, slide: 70 });
    noise(0.05, 2400, 900, 0.05);
  },
  special(n: number) { // scatter / wild landing, rising pitch
    const base = [660, 784, 988, 1175, 1319][Math.min(4, n)];
    tone(base, 0.5, { type: 'sine', gain: 0.12 });
    tone(base * 1.5, 0.45, { type: 'sine', gain: 0.06, delay: 0.03 });
    tone(base * 2, 0.35, { type: 'triangle', gain: 0.04, delay: 0.06 });
  },
  tension() { tone(220, 1.0, { type: 'sawtooth', gain: 0.035, slide: 660 }); tone(330, 1.0, { type: 'sine', gain: 0.04, slide: 990 }); },
  smallWin() { [784, 988, 1175].forEach((f, i) => tone(f, 0.18, { type: 'triangle', gain: 0.09, delay: i * 0.07 })); },
  lineWin(k: number) { tone(523 * Math.pow(1.122, k % 8), 0.16, { type: 'triangle', gain: 0.07 }); },
  count() { tone(1500 + Math.random() * 200, 0.025, { type: 'square', gain: 0.018 }); },
  trigger() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.1, delay: i * 0.09 })); },
  page() { noise(0.09, 1800, 4000, 0.05); },
  chosen() { tone(1047, 0.7, { gain: 0.12 }); tone(1568, 0.7, { gain: 0.07, delay: 0.05 }); tone(2093, 0.6, { gain: 0.05, delay: 0.1 }); },
  expand() { noise(0.5, 300, 3000, 0.08); tone(392, 0.5, { type: 'triangle', gain: 0.08, slide: 784 }); },
  expand4() { noise(0.6, 200, 2500, 0.1); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.1, delay: 0.15 + i * 0.08 })); tone(131, 0.8, { type: 'sine', gain: 0.14, delay: 0.1 }); },
  expand5() {
    noise(0.9, 150, 2200, 0.12); tone(98, 1.2, { type: 'sine', gain: 0.16, delay: 0.05 });
    [523, 659, 784, 1047, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.32, { type: 'triangle', gain: 0.11, delay: 0.2 + i * 0.09 }));
    [1047, 1319, 1568].forEach((f) => tone(f, 1.2, { type: 'sine', gain: 0.06, delay: 1.05 }));
  },
  retrigger() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.2, { type: 'triangle', gain: 0.1, delay: i * 0.08 })); },
  bigWin() {
    const seq = [523, 659, 784, 1047, 784, 1047, 1319, 1568, 1319, 1568, 2093];
    seq.forEach((f, i) => { tone(f, 0.26, { type: 'triangle', gain: 0.1, delay: i * 0.12 }); tone(f / 2, 0.26, { type: 'sine', gain: 0.06, delay: i * 0.12 }); });
  },
  summary() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.09, delay: i * 0.11 })); },
};
