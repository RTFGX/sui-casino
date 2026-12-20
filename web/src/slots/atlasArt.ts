// Original symbol art for "Star Atlas" (SVG strings -> data URLs, cheap to render many times).
const G = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1C1"/><stop offset=".45" stop-color="#F2C14E"/><stop offset="1" stop-color="#8A5A06"/></linearGradient>`;
const wrap = (body: string, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${G}${defs}</defs>${body}</svg>`;

const rank = (label: string, c1: string, c2: string, size = 66) =>
  wrap(
    `<text x="50" y="${50 + size * 0.36}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${size}" fill="url(#r)" stroke="#0A0F22" stroke-width="5" paint-order="stroke" letter-spacing="-3">${label}</text>
     <text x="50" y="${50 + size * 0.36}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${size}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1" letter-spacing="-3">${label}</text>
     <path d="M80 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" opacity=".8"/>`,
    `<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`,
  );

const hourglass = wrap(`
  <ellipse cx="50" cy="92" rx="30" ry="4" fill="#000" opacity=".35"/>
  <path d="M34 19H66C66 37 54 44 52 50C54 56 66 63 66 81H34C34 63 46 56 48 50C46 44 34 37 34 19Z" fill="#BFE3FF" fill-opacity=".18" stroke="#E8F4FF" stroke-opacity=".7" stroke-width="1.6"/>
  <path d="M38 29H62C60 39 52 45 50 49C48 45 40 39 38 29Z" fill="#F5C451"/>
  <rect x="49.2" y="48" width="1.6" height="22" fill="#F5C451"/>
  <path d="M36 80C40 70 46 67 50 66C54 67 60 70 64 80Z" fill="#E0A82E"/>
  <path d="M40 24C40 34 46 40 48 44" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none" stroke-linecap="round"/>
  <rect x="22" y="9" width="56" height="10" rx="3" fill="url(#g)" stroke="#5A3A04" stroke-width="1.2"/>
  <rect x="22" y="81" width="56" height="10" rx="3" fill="url(#g)" stroke="#5A3A04" stroke-width="1.2"/>
  <rect x="25" y="19" width="5" height="62" rx="2" fill="url(#g)"/><rect x="70" y="19" width="5" height="62" rx="2" fill="url(#g)"/>`);

const astrolabe = wrap(`
  <circle cx="50" cy="12" r="6.5" fill="none" stroke="url(#g)" stroke-width="4"/>
  <circle cx="50" cy="55" r="37" fill="url(#g)" stroke="#5A3A04" stroke-width="1.2"/>
  <circle cx="50" cy="55" r="30" fill="#14234A"/>
  <circle cx="50" cy="55" r="33.5" fill="none" stroke="#7A4E05" stroke-width="1.2" stroke-dasharray="1.2 3.1"/>
  <circle cx="50" cy="55" r="22" fill="none" stroke="#E0A82E" stroke-width="1.4"/>
  <ellipse cx="50" cy="61" rx="24" ry="14" fill="none" stroke="#F2C14E" stroke-width="1.6"/>
  <path d="M50 25V85M20 55H80" stroke="#E0A82E" stroke-width="1" opacity=".6"/>
  <path d="M50 55L71 36" stroke="#FFE7A0" stroke-width="3" stroke-linecap="round"/>
  <path d="M50 55L32 70" stroke="#FFE7A0" stroke-width="2" stroke-linecap="round"/>
  <path d="M50 31l2.4 5.4 5.6.6-4.2 3.8 1.2 5.6L50 43.5 45 46.4l1.2-5.6-4.2-3.8 5.6-.6z" fill="#FFF1C1"/>
  <circle cx="35" cy="47" r="1.6" fill="#fff"/><circle cx="65" cy="66" r="1.6" fill="#fff"/><circle cx="61" cy="45" r="1.2" fill="#fff"/>
  <circle cx="50" cy="55" r="4" fill="url(#g)" stroke="#5A3A04"/>`);

const owl = wrap(`
  <ellipse cx="50" cy="93" rx="26" ry="4" fill="#000" opacity=".35"/>
  <path d="M24 30L30 14L40 26Z M76 30L70 14L60 26Z" fill="#6B4426"/>
  <ellipse cx="50" cy="58" rx="29" ry="34" fill="url(#ob)"/>
  <ellipse cx="50" cy="70" rx="17" ry="19" fill="#E2C79B"/>
  <path d="M42 64l3 4 3-4M52 64l3 4 3-4M38 74l3 4 3-4M47 75l3 4 3-4M56 74l3 4 3-4" stroke="#8B6A3E" stroke-width="1.6" fill="none"/>
  <path d="M21 58C16 70 22 84 32 88C26 78 25 66 27 56Z M79 58C84 70 78 84 68 88C74 78 75 66 73 56Z" fill="#4A2E1A"/>
  <circle cx="38" cy="43" r="13" fill="#F3E6C8"/><circle cx="62" cy="43" r="13" fill="#F3E6C8"/>
  <circle cx="38" cy="43" r="8.5" fill="url(#oe)"/><circle cx="62" cy="43" r="8.5" fill="url(#oe)"/>
  <circle cx="38" cy="43" r="4.4" fill="#0B0B12"/><circle cx="62" cy="43" r="4.4" fill="#0B0B12"/>
  <circle cx="36.4" cy="41.2" r="1.6" fill="#fff"/><circle cx="60.4" cy="41.2" r="1.6" fill="#fff"/>
  <path d="M46 52L50 60L54 52Z" fill="#E0A82E" stroke="#7A4E05" stroke-width="1"/>`,
  `<linearGradient id="ob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9A6A40"/><stop offset="1" stop-color="#4A2E1A"/></linearGradient>
   <radialGradient id="oe" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#FFE27A"/><stop offset="1" stop-color="#E08A00"/></radialGradient>`);

const astronomer = wrap(`
  <path d="M50 4C34 22 18 44 16 92H84C82 44 66 22 50 4Z" fill="url(#hood)" stroke="url(#g)" stroke-width="2.2"/>
  <path d="M30 40l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z M70 34l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z M66 66l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1z M28 70l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z M50 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#FFE7A0"/>
  <path d="M33 52C33 38 41 31 50 31C59 31 67 38 67 52C67 62 60 70 50 70C40 70 33 62 33 52Z" fill="#1C1240"/>
  <ellipse cx="50" cy="51" rx="12.5" ry="14" fill="#F1C9A5"/>
  <path d="M42 46h5M53 46h5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="45" cy="50" r="1.4" fill="#2A1B12"/><circle cx="55" cy="50" r="1.4" fill="#2A1B12"/>
  <path d="M38 55C40 66 44 80 50 90C56 80 60 66 62 55C58 60 54 61 50 59C46 61 42 60 38 55Z" fill="#EEF0F8" stroke="#B9BFD6" stroke-width="1"/>
  <path d="M44 58C47 57 53 57 56 58" stroke="#B9BFD6" stroke-width="1.4" fill="none"/>
  <path d="M18 92C30 86 40 84 50 84C60 84 70 86 82 92" stroke="url(#g)" stroke-width="2.2" fill="none"/>`,
  `<linearGradient id="hood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6D4BD0"/><stop offset="1" stop-color="#2A1B5C"/></linearGradient>`);

const atlas = wrap(`
  <circle cx="50" cy="52" r="46" fill="url(#glow)"/>
  <path d="M8 28C22 22 38 22 50 30C62 22 78 22 92 28V84C78 78 62 78 50 86C38 78 22 78 8 84Z" fill="#14306E" stroke="url(#g)" stroke-width="2.4"/>
  <path d="M12 26C24 20 40 20 50 28V80C40 73 24 73 12 78Z" fill="url(#pg)"/>
  <path d="M88 26C76 20 60 20 50 28V80C60 73 76 73 88 78Z" fill="url(#pg)"/>
  <path d="M50 28V80" stroke="#8A5A06" stroke-width="1.6"/>
  <polyline points="18,62 26,44 34,52 42,36" fill="none" stroke="#2B4C9A" stroke-width="1.3"/>
  <circle cx="18" cy="62" r="2" fill="#1A3A8A"/><circle cx="26" cy="44" r="2.6" fill="#1A3A8A"/><circle cx="34" cy="52" r="2" fill="#1A3A8A"/><circle cx="42" cy="36" r="2.4" fill="#1A3A8A"/>
  <polyline points="58,40 66,54 74,38 82,58 70,66" fill="none" stroke="#2B4C9A" stroke-width="1.3"/>
  <circle cx="58" cy="40" r="2.2" fill="#1A3A8A"/><circle cx="66" cy="54" r="2.6" fill="#1A3A8A"/><circle cx="74" cy="38" r="2" fill="#1A3A8A"/><circle cx="82" cy="58" r="2.4" fill="#1A3A8A"/><circle cx="70" cy="66" r="2" fill="#1A3A8A"/>
  <path d="M50 2l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" fill="#FFF6D8"/>
  <text x="50" y="97" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="11" fill="#FFE7A0" stroke="#0A0F22" stroke-width="2.4" paint-order="stroke" letter-spacing="1.5">АТЛАС</text>`,
  `<radialGradient id="glow"><stop offset="0" stop-color="#7FB0FF" stop-opacity=".55"/><stop offset="1" stop-color="#7FB0FF" stop-opacity="0"/></radialGradient>
   <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF8E6"/><stop offset="1" stop-color="#E9D6A8"/></linearGradient>`);

const SVGS = [
  rank('10', '#7FF5E0', '#0E9F8A', 56),
  rank('J', '#9CC8FF', '#2563EB'),
  rank('Q', '#E3B6FF', '#8B3FD9'),
  rank('K', '#FFB3C4', '#D6336C'),
  rank('A', '#FFE08A', '#E07A00'),
  hourglass, astrolabe, owl, astronomer, atlas,
];
export const SYM_IMG = SVGS.map((s) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`);
export const SYM_NAME = ['10', 'Валет', 'Дама', 'Король', 'Туз', 'Песочные часы', 'Астролябия', 'Сова', 'Звездочёт', 'Атлас'];
export const LINE_COLORS = ['#F5C451', '#60A5FA', '#F472B6', '#34D399', '#A78BFA', '#FB923C', '#22D3EE', '#F87171', '#A3E635', '#E879F9'];
