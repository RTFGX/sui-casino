// Original faceted-gem art for "Prism" (SVG strings -> data URLs).
export const svg = (body: string, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${defs}</defs>${body}</svg>`;
export type P = [number, number];
const pts = (a: P[]) => a.map((p) => p.join(',')).join(' ');
const mix = (h: string, k: number) => { // lighten (k>0) or darken (k<0) a hex color
  const n = parseInt(h.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c.join(',')})`;
};

/** Gem: outer polygon, inner "table" polygon, facets between them shaded around the light. */
export function gem(outer: P[], inner: P[], color: string, id: string) {
  let facets = '';
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const mx = (outer[i][0] + outer[j][0]) / 2, my = (outer[i][1] + outer[j][1]) / 2;
    const light = (50 - mx) * 0.6 + (50 - my) * 0.8; // light from top-left
    const k = Math.max(-0.55, Math.min(0.55, light / 60));
    facets += `<polygon points="${pts([outer[i], outer[j], inner[j], inner[i]])}" fill="${mix(color, k)}"/>`;
  }
  return svg(`
    <ellipse cx="50" cy="93" rx="26" ry="4" fill="#000" opacity=".35"/>
    <polygon points="${pts(outer)}" fill="${mix(color, -0.4)}" />
    ${facets}
    <polygon points="${pts(inner)}" fill="url(#t${id})"/>
    <polygon points="${pts(outer)}" fill="none" stroke="${mix(color, 0.7)}" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="${pts(inner)}" fill="none" stroke="${mix(color, 0.6)}" stroke-opacity=".7" stroke-width=".8"/>
    <path d="M30 28l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff" opacity=".85"/>`,
    `<linearGradient id="t${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(color, 0.55)}"/><stop offset=".6" stop-color="${color}"/><stop offset="1" stop-color="${mix(color, -0.3)}"/></linearGradient>`);
}
export const ring = (n: number, r: number, cx = 50, cy = 50, rot = -90, sy = 1): P[] =>
  Array.from({ length: n }, (_, i) => { const a = ((rot + (360 / n) * i) * Math.PI) / 180; return [+(cx + r * Math.cos(a)).toFixed(1), +(cy + r * Math.sin(a) * sy).toFixed(1)]; });

const amethyst = gem(ring(6, 40), ring(6, 20), '#9B4DFF', 'a');
const sapphire = gem(ring(12, 40), ring(12, 22, 50, 50, -75), '#2F7BFF', 's');
const amber = gem([[50, 8], [70, 34], [80, 58], [72, 80], [50, 90], [28, 80], [20, 58], [30, 34]], [[50, 30], [60, 44], [64, 58], [58, 70], [50, 74], [42, 70], [36, 58], [40, 44]], '#FF8A1F', 'o');
const emerald = gem([[30, 12], [70, 12], [86, 28], [86, 72], [70, 88], [30, 88], [14, 72], [14, 28]], [[38, 28], [62, 28], [70, 36], [70, 64], [62, 72], [38, 72], [30, 64], [30, 36]], '#19C27A', 'e');
const citrine = gem([[50, 10], [90, 82], [10, 82]], [[50, 38], [70, 72], [30, 72]], '#FFD21F', 'c');

const seven = svg(`
  <ellipse cx="50" cy="93" rx="24" ry="4" fill="#000" opacity=".35"/>
  <path d="M20 14H82V28L52 90H32L62 30H34V40H20Z" fill="url(#sv)" stroke="#5A0A12" stroke-width="3" stroke-linejoin="round"/>
  <path d="M24 18H78V27L50 84" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linejoin="round"/>
  <path d="M78 46l2.6 6 6 2.6-6 2.6-2.6 6-2.6-6-6-2.6 6-2.6z" fill="#fff"/>`,
  `<linearGradient id="sv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A8A"/><stop offset=".5" stop-color="#E11D48"/><stop offset="1" stop-color="#7F0D23"/></linearGradient>`);

const diamond = (() => {
  const outer: P[] = [[24, 22], [76, 22], [92, 40], [50, 92], [8, 40]];
  const c = '#7FE7FF';
  return svg(`
    <ellipse cx="50" cy="95" rx="24" ry="3.5" fill="#000" opacity=".35"/>
    <polygon points="${pts(outer)}" fill="${mix(c, -0.35)}"/>
    <polygon points="24,22 34,22 26,40 8,40" fill="${mix(c, 0.35)}"/>
    <polygon points="66,22 76,22 92,40 74,40" fill="${mix(c, -0.1)}"/>
    <polygon points="34,22 66,22 74,40 26,40" fill="url(#dt)"/>
    <polygon points="8,40 26,40 50,92" fill="${mix(c, 0.15)}"/>
    <polygon points="26,40 50,40 50,92" fill="${mix(c, 0.5)}"/>
    <polygon points="50,40 74,40 50,92" fill="${mix(c, -0.05)}"/>
    <polygon points="74,40 92,40 50,92" fill="${mix(c, -0.35)}"/>
    <polygon points="${pts(outer)}" fill="none" stroke="#E8FBFF" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M26 40H74" stroke="#E8FBFF" stroke-width="1"/>
    <path d="M30 8l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff"/>
    <path d="M80 56l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" opacity=".8"/>`,
    `<linearGradient id="dt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="${c}"/></linearGradient>`);
})();

const star = (() => {
  const o = ring(8, 46, 50, 50, -90); const i = ring(8, 18, 50, 50, -67.5);
  const p: P[] = []; o.forEach((q, k) => { p.push(q, i[k]); });
  return svg(`
    <circle cx="50" cy="50" r="46" fill="url(#halo)"/>
    <polygon points="${pts(p)}" fill="url(#rb)" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
    ${o.map((q) => `<line x1="50" y1="50" x2="${q[0]}" y2="${q[1]}" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>`).join('')}
    <circle cx="50" cy="50" r="10" fill="#fff"/>
    <circle cx="50" cy="50" r="16" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>`,
    `<radialGradient id="halo"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".5" stop-color="#C4B5FD" stop-opacity=".35"/><stop offset="1" stop-color="#7C3AED" stop-opacity="0"/></radialGradient>
     <linearGradient id="rb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF6BD6"/><stop offset=".25" stop-color="#FFD166"/><stop offset=".5" stop-color="#5EF2C2"/><stop offset=".75" stop-color="#5AA9FF"/><stop offset="1" stop-color="#B26BFF"/></linearGradient>`);
})();

const SVGS = [amethyst, sapphire, amber, emerald, citrine, seven, diamond, star];
export const PRISM_IMG = SVGS.map((s) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`);
export const PRISM_NAME = ['Аметист', 'Сапфир', 'Янтарь', 'Изумруд', 'Цитрин', 'Семёрка', 'Бриллиант', 'Призма'];
export const PRISM_LINE_COLORS = ['#FF6BD6', '#5AA9FF', '#FFD166', '#5EF2C2', '#B26BFF', '#FF9F5A', '#7FE7FF', '#F87171', '#A3E635', '#FDE68A'];
