// Original art for "Sky Oracle": gems, lyre, chalice, ring, crown, oracle eye.
import { gem, ring, svg } from './prismArt';

const G = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4C4"/><stop offset=".45" stop-color="#F4C542"/><stop offset="1" stop-color="#9A6406"/></linearGradient>`;

const blue = gem([[50, 8], [80, 26], [80, 74], [50, 92], [20, 74], [20, 26]].map(([x, y]) => [x, y] as [number, number]), [[50, 30], [64, 40], [64, 60], [50, 70], [36, 60], [36, 40]], '#3B82F6', 'ob');
const green = gem(ring(5, 42, 50, 54), ring(5, 21, 50, 54), '#22C55E', 'og');
const yellow = gem([[50, 12], [86, 50], [50, 88], [14, 50]], [[50, 34], [64, 50], [50, 66], [36, 50]], '#FACC15', 'oy');
const purple = gem(ring(10, 40), ring(10, 22, 50, 50, -72), '#A855F7', 'op');
const red = gem([[50, 88], [14, 50], [14, 34], [28, 18], [42, 18], [50, 28], [58, 18], [72, 18], [86, 34], [86, 50]], [[50, 70], [30, 48], [30, 38], [38, 32], [44, 34], [50, 42], [56, 34], [62, 32], [70, 38], [70, 48]], '#EF4444', 'or');

const lyre = svg(`
  <ellipse cx="50" cy="93" rx="24" ry="4" fill="#000" opacity=".35"/>
  <path d="M30 20C18 26 16 46 26 58C30 64 34 70 34 80H66C66 70 70 64 74 58C84 46 82 26 70 20C66 30 70 40 62 50C58 56 56 62 56 68H44C44 62 42 56 38 50C30 40 34 30 30 20Z" fill="url(#g)" stroke="#6B4404" stroke-width="2" stroke-linejoin="round"/>
  <rect x="30" y="78" width="40" height="10" rx="3" fill="url(#g)" stroke="#6B4404" stroke-width="2"/>
  <path d="M30 20c-4-6 0-12 6-10M70 20c4-6 0-12-6-10" fill="none" stroke="url(#g)" stroke-width="4" stroke-linecap="round"/>
  <path d="M27 30H73" stroke="#6B4404" stroke-width="3" stroke-linecap="round"/>
  <path d="M42 31V78M50 31V78M58 31V78" stroke="#FFF4C4" stroke-width="1.4" opacity=".9"/>`, G);

const chalice = svg(`
  <ellipse cx="50" cy="93" rx="24" ry="4" fill="#000" opacity=".35"/>
  <path d="M22 14H78C78 40 66 54 50 56C34 54 22 40 22 14Z" fill="url(#g)" stroke="#6B4404" stroke-width="2" stroke-linejoin="round"/>
  <path d="M28 20H72C70 36 62 46 50 48" fill="none" stroke="#FFF4C4" stroke-width="2" opacity=".7"/>
  <rect x="45" y="56" width="10" height="20" fill="url(#g)" stroke="#6B4404" stroke-width="1.5"/>
  <path d="M30 90C30 80 40 76 50 76C60 76 70 80 70 90Z" fill="url(#g)" stroke="#6B4404" stroke-width="2"/>
  <circle cx="50" cy="32" r="7" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.5"/><circle cx="48" cy="30" r="2" fill="#fff" opacity=".8"/>
  <circle cx="34" cy="28" r="3.5" fill="#2563EB"/><circle cx="66" cy="28" r="3.5" fill="#16A34A"/>`, G);

const ringSym = svg(`
  <ellipse cx="50" cy="93" rx="24" ry="4" fill="#000" opacity=".35"/>
  <ellipse cx="50" cy="62" rx="30" ry="26" fill="none" stroke="url(#g)" stroke-width="9"/>
  <ellipse cx="50" cy="62" rx="30" ry="26" fill="none" stroke="#6B4404" stroke-width="1.2"/>
  <ellipse cx="50" cy="62" rx="21" ry="17" fill="none" stroke="#6B4404" stroke-width="1.2"/>
  <path d="M34 34L42 22H58L66 34L50 48Z" fill="url(#rg)" stroke="#E0F2FE" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M34 34H66M42 22L46 34L50 48L54 34L58 22" fill="none" stroke="#E0F2FE" stroke-width="1"/>
  <path d="M76 18l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z" fill="#fff"/>`,
  `${G}<linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E0F7FF"/><stop offset="1" stop-color="#38BDF8"/></linearGradient>`);

const crown = svg(`
  <ellipse cx="50" cy="93" rx="28" ry="4" fill="#000" opacity=".35"/>
  <path d="M14 34L30 56L42 24L50 46L58 24L70 56L86 34L80 78H20Z" fill="url(#g)" stroke="#6B4404" stroke-width="2.4" stroke-linejoin="round"/>
  <rect x="18" y="74" width="64" height="12" rx="3" fill="url(#g)" stroke="#6B4404" stroke-width="2"/>
  <circle cx="14" cy="32" r="5" fill="url(#g)" stroke="#6B4404" stroke-width="1.5"/><circle cx="42" cy="22" r="5" fill="url(#g)" stroke="#6B4404" stroke-width="1.5"/>
  <circle cx="58" cy="22" r="5" fill="url(#g)" stroke="#6B4404" stroke-width="1.5"/><circle cx="86" cy="32" r="5" fill="url(#g)" stroke="#6B4404" stroke-width="1.5"/>
  <circle cx="50" cy="64" r="7" fill="#DC2626" stroke="#7F1D1D" stroke-width="1.5"/><circle cx="32" cy="66" r="4.5" fill="#2563EB"/><circle cx="68" cy="66" r="4.5" fill="#16A34A"/>
  <circle cx="30" cy="80" r="2" fill="#FFF4C4"/><circle cx="50" cy="80" r="2" fill="#FFF4C4"/><circle cx="70" cy="80" r="2" fill="#FFF4C4"/>`, G);

const eye = svg(`
  <circle cx="50" cy="50" r="47" fill="url(#halo)"/>
  ${ring(16, 44).map((p, i) => `<line x1="50" y1="50" x2="${p[0]}" y2="${p[1]}" stroke="#FDE68A" stroke-width="${i % 2 ? 1.5 : 3}" stroke-linecap="round" opacity=".85"/>`).join('')}
  <circle cx="50" cy="50" r="30" fill="url(#sun)" stroke="#FFF4C4" stroke-width="2"/>
  <path d="M24 50C32 38 41 33 50 33C59 33 68 38 76 50C68 62 59 67 50 67C41 67 32 62 24 50Z" fill="#FFFBEB" stroke="#7C2D12" stroke-width="2"/>
  <circle cx="50" cy="50" r="11" fill="url(#iris)"/><circle cx="50" cy="50" r="5" fill="#111"/><circle cx="46.5" cy="46.5" r="2.4" fill="#fff"/>
  <text x="50" y="93" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="800" font-size="11" fill="#fff" stroke="#7C2D12" stroke-width="2.6" paint-order="stroke" letter-spacing="1">ОРАКУЛ</text>`,
  `<radialGradient id="halo"><stop offset="0" stop-color="#FDE68A" stop-opacity=".8"/><stop offset="1" stop-color="#F59E0B" stop-opacity="0"/></radialGradient>
   <radialGradient id="sun" cx="40%" cy="35%"><stop offset="0" stop-color="#FFF7CC"/><stop offset=".6" stop-color="#FBBF24"/><stop offset="1" stop-color="#D97706"/></radialGradient>
   <radialGradient id="iris"><stop offset="0" stop-color="#38BDF8"/><stop offset="1" stop-color="#0E4C92"/></radialGradient>`);

const SVGS = [blue, green, yellow, purple, red, lyre, chalice, ringSym, crown, eye];
export const ORACLE_IMG = SVGS.map((s) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`);
export const ORACLE_NAME = ['Сапфир', 'Изумруд', 'Топаз', 'Аметист', 'Рубин', 'Лира', 'Кубок', 'Перстень', 'Корона', 'Оракул'];
/** Orb colour by multiplier value. */
export const orbTone = (m: number) => (m >= 100 ? 'gold' : m >= 25 ? 'red' : m >= 10 ? 'purple' : m >= 5 ? 'blue' : 'green');
