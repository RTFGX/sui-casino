// Tiny synthesized sound kit (no audio files). Muted state is remembered.
let ctx: AudioContext | null = null;
let muted = (() => { try { return localStorage.getItem('suicasino:muted') === '1'; } catch { return false; } })();

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem('suicasino:muted', m ? '1' : '0'); } catch { /* ignore */ }
}

export function ac() {
  if (muted) return null;
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; delay?: number; slide?: number } = {}) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + (opts.delay ?? 0);
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.slide) o.frequency.exponentialRampToValueAtTime(opts.slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.15, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function noise(dur: number, from: number, to: number, gain = 0.12) {
  const a = ac();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(to, a.currentTime + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

export const sfx = {
  click: () => tone(660, 0.05, { type: 'square', gain: 0.04 }),
  bet: () => { tone(440, 0.08, { type: 'triangle', gain: 0.08 }); tone(880, 0.1, { type: 'triangle', gain: 0.06, delay: 0.06 }); },
  toss: () => noise(0.35, 400, 2400, 0.1),
  tick: () => tone(1200 + Math.random() * 300, 0.03, { type: 'square', gain: 0.025 }),
  land: () => { tone(2100, 0.35, { gain: 0.08 }); tone(3150, 0.25, { gain: 0.05, delay: 0.01 }); noise(0.08, 3000, 1500, 0.08); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.1, delay: i * 0.08 })),
  bigWin: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.1, delay: i * 0.07 })),
  lose: () => tone(220, 0.35, { type: 'sawtooth', gain: 0.05, slide: 110 }),
  launch: () => noise(0.9, 200, 900, 0.07),
  boom: () => { noise(0.6, 900, 80, 0.2); tone(90, 0.5, { gain: 0.15, slide: 40 }); },
};
