// Original symbol art for "Star Atlas" (SVG strings -> data URLs, cheap to render many times).
const G = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF1C1"/><stop offset=".45" stop-color="#F2C14E"/><stop offset="1" stop-color="#8A5A06"/></linearGradient>`;
const wrap = (body: string, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${G}${defs}</defs>${body}</svg>`;

// Card ranks in the classic slot manner: chunky serif, dark outline, gold rim, gem-coloured fill.
const rank = (label: string, c1: string, c2: string, size = 70) => {
  const y = 50 + size * 0.36;
  const t = (extra: string) => `<text x="50" y="${y}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${size}" letter-spacing="-3" ${extra}>${label}</text>`;
  return wrap(
    `${t('fill="none" stroke="#1A0F02" stroke-width="10" stroke-linejoin="round"')}
     ${t('fill="none" stroke="url(#g)" stroke-width="5.5" stroke-linejoin="round"')}
     ${t('fill="url(#r)"')}
     ${t('fill="url(#sh)"')}`,
    `<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
     <linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".42" stop-color="#fff" stop-opacity=".08"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
  );
};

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

// The atlas: a closed leather-bound book with gold corners, a clasp and our own star-and-orbit emblem.
const atlas = wrap(`
  <circle cx="50" cy="50" r="48" fill="url(#glow)"/>
  <path d="M22 12H80Q84 12 84 16V86Q84 90 80 90H22Z" fill="#F3E3BC"/>
  <path d="M80 15V87M77 15V87" stroke="#CDB27A" stroke-width=".9"/>
  <path d="M14 8H76Q80 8 80 12V84Q80 88 76 88H14Q10 88 10 84V12Q10 8 14 8Z" fill="url(#cv)" stroke="#070C24" stroke-width="1.6"/>
  <path d="M10 12Q10 8 14 8H22V88H14Q10 88 10 84Z" fill="#070C24" opacity=".5"/>
  <path d="M11 22H21M11 74H21" stroke="url(#g)" stroke-width="3"/>
  <rect x="26" y="13" width="49" height="70" rx="2" fill="none" stroke="url(#g)" stroke-width="1.6"/>
  <rect x="29.5" y="16.5" width="42" height="63" rx="1" fill="none" stroke="#E7C26A" stroke-opacity=".6" stroke-width=".8" stroke-dasharray="2 2"/>
  <circle cx="50.5" cy="48" r="17" fill="none" stroke="url(#g)" stroke-width="2"/>
  <ellipse cx="50.5" cy="48" rx="23" ry="7" fill="none" stroke="url(#g)" stroke-width="1.6" transform="rotate(-24 50.5 48)"/>
  <path d="M50.5 29l3.6 12.4L67 45l-12.9 3.6L50.5 61l-3.6-12.4L34 45l12.9-3.6z" fill="url(#g)" stroke="#5A3A04" stroke-width=".8"/>
  <circle cx="50.5" cy="47" r="3" fill="#FFF6D8"/>
  <circle cx="36" cy="26" r="1.3" fill="#FFE7A0"/><circle cx="66" cy="70" r="1.3" fill="#FFE7A0"/><circle cx="64" cy="24" r="1" fill="#FFE7A0"/><circle cx="37" cy="70" r="1" fill="#FFE7A0"/>
  <path d="M22 8H36L22 20Z M80 26V12Q80 8 76 8H66Z M22 88H36L22 76Z M80 70V84Q80 88 76 88H66Z" fill="url(#g)" stroke="#5A3A04" stroke-width=".8"/>
  <rect x="76" y="41" width="10" height="14" rx="2" fill="url(#g)" stroke="#5A3A04" stroke-width=".9"/>
  <circle cx="81" cy="48" r="1.8" fill="#5A3A04"/>
  <path d="M15 10Q48 6 76 10" stroke="#fff" stroke-opacity=".25" stroke-width="1.4" fill="none"/>
  <path d="M88 2l2.4 5.6L96 10l-5.6 2.4L88 18l-2.4-5.6L80 10l5.6-2.4z" fill="#FFF6D8"/>`,
  `<radialGradient id="glow"><stop offset="0" stop-color="#FFD978" stop-opacity=".45"/><stop offset="1" stop-color="#FFD978" stop-opacity="0"/></radialGradient>
   <linearGradient id="cv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F4FA8"/><stop offset=".55" stop-color="#1B2F72"/><stop offset="1" stop-color="#0E1A45"/></linearGradient>`);

const SVGS = [
  rank('10', '#7FF5E0', '#0E9F8A', 58),
  rank('J', '#9CC8FF', '#2563EB'),
  rank('Q', '#E3B6FF', '#8B3FD9'),
  rank('K', '#FFB3C4', '#D6336C'),
  rank('A', '#FFE08A', '#E07A00'),
  hourglass, astrolabe, owl, astronomer, atlas,
];
export const SYM_IMG = SVGS.map((s) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`);
export const SYM_NAME = ['10', 'Валет', 'Дама', 'Король', 'Туз', 'Песочные часы', 'Астролябия', 'Сова', 'Звездочёт', 'Атлас'];
export const LINE_COLORS = ['#F5C451', '#60A5FA', '#F472B6', '#34D399', '#A78BFA', '#FB923C', '#22D3EE', '#F87171', '#A3E635', '#E879F9'];
