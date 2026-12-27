// Music and effects of the seven slots: every sound is synthesized here, there are no samples.
import { ac, isMuted, noise, tone } from '../../sound';
import type { SevenId } from './games.ts';

type Voice = { type: OscillatorType; dur: number; gain: number; cut?: number; attack?: number; vib?: number };
/** One note through a low-pass filter. */
function note(freq: number, at: number, v: Voice) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
  o.type = v.type; o.frequency.value = freq;
  f.type = 'lowpass'; f.frequency.setValueAtTime(v.cut ?? 6000, t); f.frequency.exponentialRampToValueAtTime(Math.max(200, (v.cut ?? 6000) * 0.4), t + v.dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v.gain, t + (v.attack ?? 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + v.dur);
  if (v.vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = 5.5; lg.gain.value = freq * v.vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + v.dur); }
  o.connect(f).connect(g).connect(a.destination);
  o.start(t); o.stop(t + v.dur + 0.05);
}
function hit(at: number, freq: number, dur: number, gain: number) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + at, len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9; g.gain.value = gain;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}

/** A tune of 32 steps: degrees of the scale, '.' = rest, letters a.. = 10 and up. Percussion: k = low drum, s = snap, h = shaker. */
type Tune = { bpm: number; root: number; scale: number[]; lead: string; bass: string; drums: string; voice: Voice; low: Voice };
const MAJ = [0, 2, 4, 7, 9], HIJ = [0, 1, 4, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], BLUES = [0, 3, 5, 6, 7, 10], JP = [0, 2, 5, 7, 9];
const TUNES: Record<SevenId, Tune> = {
  pearl: { bpm: 104, root: 261.6, scale: MAJ, lead: '0.2.4.5.4.2.....1.3.5.6.5.3.....', bass: '0...2...0...2...3...1...3...1...', drums: 'k.h.s.h.k.hks.h.k.h.s.h.k.hks.hh', voice: { type: 'triangle', dur: 0.34, gain: 0.045, cut: 3200 }, low: { type: 'sine', dur: 0.4, gain: 0.07 } },
  honey: { bpm: 116, root: 349.2, scale: MAJ, lead: '4.5.4.2.0...2.4.5.7.5.4.2.......', bass: '0...3...0...3...1...4...0...3...', drums: 'k...h...k...h...k...h...k..hh.h.', voice: { type: 'sine', dur: 0.26, gain: 0.055 }, low: { type: 'triangle', dur: 0.24, gain: 0.05, cut: 1400 } },
  fjord: { bpm: 84, root: 146.8, scale: DOR, lead: '7...6.4.....4.5.6...4.2.........', bass: '0.......4.......3.......0.......', drums: 'k.......k..k....k.......k..k.kk.', voice: { type: 'sawtooth', dur: 0.8, gain: 0.03, cut: 1500, attack: 0.06, vib: 0.006 }, low: { type: 'sawtooth', dur: 1.3, gain: 0.035, cut: 420, attack: 0.08 } },
  caravan: { bpm: 100, root: 196, scale: HIJ, lead: '7.6.5.4.5...4.3.4.2.1.0.1.......', bass: '0..0..0.0..0..0.1..1..1.0..0..0.', drums: 'k..s..kss.h.k.s.k..s..kss.h.kss.', voice: { type: 'sawtooth', dur: 0.26, gain: 0.032, cut: 2600, vib: 0.008 }, low: { type: 'triangle', dur: 0.3, gain: 0.07, cut: 900 } },
  gelato: { bpm: 126, root: 392, scale: MAJ, lead: '0.4.2.4.5...4...1.5.3.5.7.......', bass: '0.2.0.2.3.5.3.5.1.3.1.3.0.2.0.2.', drums: 'k.h.s.h.k.h.s.h.k.h.s.h.k.h.shhh', voice: { type: 'square', dur: 0.12, gain: 0.02, cut: 3000 }, low: { type: 'triangle', dur: 0.16, gain: 0.05, cut: 1600 } },
  cats: { bpm: 108, root: 220, scale: BLUES, lead: '0..2.3.4..5..4..3.2.0....0.2.0..', bass: '0..0.3..4..4.5..3..3.2..0..2.4..', drums: 'h..h.hh..s.h.hh.h..h.hh..s.h.hh.', voice: { type: 'triangle', dur: 0.3, gain: 0.05, cut: 2000 }, low: { type: 'sine', dur: 0.32, gain: 0.09 } },
  tea: { bpm: 80, root: 293.7, scale: JP, lead: '5...4.2.....1.2.4...5.7.5.......', bass: '0.......3.......1.......0.......', drums: '........s...............s.....h.', voice: { type: 'triangle', dur: 0.75, gain: 0.05, cut: 2800 }, low: { type: 'sine', dur: 1.2, gain: 0.06 } },
};
const degree = (t: Tune, d: number) => t.root * 2 ** ((t.scale[((d % t.scale.length) + t.scale.length) % t.scale.length] + 12 * Math.floor(d / t.scale.length)) / 12);

let playing: { id: SevenId; bonus: boolean; step: number; timer: ReturnType<typeof setTimeout> } | null = null;
/** Starts the tune of a slot, or switches it between the main game and the bonus. */
export function music(id: SevenId, bonus: boolean) {
  if (playing?.id === id && playing.bonus === bonus) return;
  stopMusic();
  const t = TUNES[id], len = 60 / t.bpm / 2 / (bonus ? 1.14 : 1);
  const me = (playing = { id, bonus, step: 0, timer: 0 as unknown as ReturnType<typeof setTimeout> });
  const tick = () => {
    if (playing !== me) return;
    if (!isMuted() && !document.hidden) {
      const i = me.step % 32, l = t.lead[i], b = t.bass[i], d = t.drums[i], quiet = bonus ? 1 : 0.6;
      if (l !== '.') { const f = degree(t, parseInt(l, 16)); note(f, 0, { ...t.voice, gain: t.voice.gain * quiet }); if (bonus) note(f * 2, len / 2, { ...t.voice, gain: t.voice.gain * 0.45 }); }
      if (b !== '.') note(degree(t, parseInt(b, 16)) / 2, 0, { ...t.low, gain: t.low.gain * quiet });
      if (d === 'k') note(70, 0, { type: 'sine', dur: 0.16, gain: 0.1 * quiet }); else if (d === 's') hit(0, 1900, 0.09, 0.07 * quiet); else if (d === 'h') hit(0, 6500, 0.04, 0.05 * quiet);
    }
    me.step++;
    me.timer = setTimeout(tick, len * 1000);
  };
  tick();
}
export function stopMusic() { if (playing) clearTimeout(playing.timer); playing = null; }

const chord = (id: SevenId, steps: number[], gap: number, v: Partial<Voice> = {}) => { const t = TUNES[id]; steps.forEach((d, i) => note(degree(t, d) * (t.root < 200 ? 2 : 1), i * gap, { ...t.voice, dur: Math.max(0.28, t.voice.dur), gain: 0.085, attack: 0.008, ...v })); };
const bubble = (at = 0, f = 500) => tone(f, 0.12, { gain: 0.09, slide: f * 2.4, delay: at });
const meow = (f = 520) => { const a = ac(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), q = a.createBiquadFilter(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.5, t + 0.16); o.frequency.linearRampToValueAtTime(f * 0.8, t + 0.5); q.type = 'bandpass'; q.Q.value = 3; q.frequency.setValueAtTime(700, t); q.frequency.linearRampToValueAtTime(1900, t + 0.18); q.frequency.linearRampToValueAtTime(600, t + 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52); o.connect(q).connect(g).connect(a.destination); o.start(t); o.stop(t + 0.55); };
const gongHit = (gain = 0.12) => [98, 147, 233, 311, 415].forEach((f, i) => note(f, 0, { type: 'sine', dur: 2.2 - i * 0.3, gain: gain / (i + 1) }));
const buzz = () => note(210, 0, { type: 'sawtooth', dur: 0.4, gain: 0.05, cut: 1200, vib: 0.05 });
const hornCall = () => { note(147, 0, { type: 'sawtooth', dur: 1.1, gain: 0.09, cut: 900, attack: 0.09 }); note(220, 0.25, { type: 'sawtooth', dur: 1, gain: 0.07, cut: 1100, attack: 0.09 }); };
const coin = (at = 0) => { tone(1480, 0.08, { type: 'square', gain: 0.035, delay: at }); tone(1976, 0.28, { type: 'square', gain: 0.03, delay: at + 0.07 }); };

/** Sounds of one slot. */
export function sevenSfx(id: SevenId) {
  return {
    spin: () => { noise(0.25, 300, 1500, 0.06); if (id === 'pearl') [0, 0.08, 0.17].forEach((d, i) => bubble(d, 320 + i * 90)); },
    land: (c: number) => {
      if (id === 'pearl') { tone(150 - c * 6, 0.12, { gain: 0.13, slide: 70 }); bubble(0.03, 420 + c * 40); }
      else if (id === 'tea') { hit(0, 2400 - c * 120, 0.05, 0.22); hit(0.02, 1400, 0.05, 0.12); }
      else if (id === 'gelato') tone(240 + c * 26, 0.1, { gain: 0.09, slide: 130 });
      else if (id === 'fjord') { tone(92 - c * 3, 0.16, { gain: 0.16, slide: 48 }); hit(0, 700, 0.07, 0.1); }
      else { tone(150 - c * 6, 0.12, { gain: 0.14, slide: 70 }); hit(0, 1700, 0.05, 0.09); }
    },
    scatter: (n: number) => {
      const up = [0, 2, 4, 5, 7, 9][Math.min(5, n)];
      chord(id, [up + 3, up + 5, up + 7], 0.05, { dur: 0.6, gain: 0.08 });
      if (id === 'tea') gongHit(0.08); else if (id === 'honey') buzz(); else if (id === 'fjord') note(147 + n * 30, 0, { type: 'sawtooth', dur: 0.6, gain: 0.06, cut: 1000, attack: 0.05 });
    },
    wait: () => { const t = TUNES[id]; for (let i = 0; i < 9; i++) note(t.root * (1 + i * 0.09), i * 0.075, { type: 'triangle', dur: 0.12, gain: 0.05 }); },
    win: (k: number) => { chord(id, k > 4 ? [0, 2, 4, 5, 7] : [2, 4, 5].map((d) => d + Math.min(3, k)), 0.07); if (id === 'cats' && k > 2) meow(480 + k * 20); },
    pop: (k: number) => {
      if (id === 'honey') { [0, 0.05, 0.1].forEach((d, i) => bubble(d, 600 + k * 70 + i * 120)); }
      else if (id === 'gelato') { [0, 0.06].forEach((d, i) => bubble(d, 380 + k * 60 + i * 90)); hit(0, 3500, 0.06, 0.08); }
      else if (id === 'fjord') { hit(0, 1100, 0.2, 0.2); tone(110 + k * 14, 0.2, { gain: 0.12, slide: 55 }); }
      else { hit(0, 2600, 0.08, 0.16); hit(0.05, 3400, 0.08, 0.12); tone(700 + k * 80, 0.16, { type: 'triangle', gain: 0.05, slide: 1300 }); }
    },
    mult: (k: number) => chord(id, [k + 2, k + 4], 0.06, { dur: 0.4, gain: 0.09 }),
    special: () => { if (id === 'cats') meow(); else if (id === 'pearl') { bubble(0, 300); chord(id, [4, 7], 0.08); } else if (id === 'caravan') coin(); else if (id === 'gelato') { chord(id, [5, 7, 9], 0.04); } else if (id === 'tea') { hit(0, 5200, 0.2, 0.1); chord(id, [5, 9], 0.06); } else chord(id, [4, 7, 9], 0.05); },
    collect: (k: number) => { coin(); tone(700 + Math.min(12, k) * 70, 0.14, { type: 'triangle', gain: 0.07 }); },
    tick: () => hit(0, 3000, 0.03, 0.07),
    bonus: () => { if (id === 'fjord') hornCall(); else if (id === 'tea') gongHit(0.2); else if (id === 'cats') { meow(440); setTimeout(() => meow(600), 380); } else if (id === 'honey') buzz(); chord(id, [0, 2, 4, 5, 7, 9, 7, 9], 0.1, { gain: 0.1 }); },
    more: () => chord(id, [4, 5, 7, 9], 0.08, { gain: 0.1 }),
    summary: () => { chord(id, [0, 2, 4, 5, 7], 0.11, { gain: 0.1, dur: 0.6 }); if (id === 'tea') gongHit(0.12); if (id === 'fjord') hornCall(); },
  };
}
