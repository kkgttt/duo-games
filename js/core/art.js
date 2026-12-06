// 大厅卡片的封面插画（内联 SVG，无外部素材）
const svg = (body, defs = '') =>
  `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#6c7bff"/><stop offset="1" stop-color="#22d3ee"/>
      </linearGradient>
      <linearGradient id="g2" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ff6ea8"/><stop offset="1" stop-color="#ffc24b"/>
      </linearGradient>
      <linearGradient id="g3" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3ddc97"/><stop offset="1" stop-color="#22d3ee"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      ${defs}
    </defs>
    ${body}
  </svg>`

export const ART = {
  gomoku: svg(`
    <rect width="320" height="200" fill="#1a2150"/>
    <circle cx="240" cy="40" r="90" fill="url(#glow)"/>
    <g stroke="rgba(255,255,255,.16)" stroke-width="1.4">
      ${Array.from({length: 7}, (_, i) => `<line x1="60" y1="${40 + i * 20}" x2="260" y2="${40 + i * 20}"/>`).join('')}
      ${Array.from({length: 11}, (_, i) => `<line x1="${60 + i * 20}" y1="40" x2="${60 + i * 20}" y2="160"/>`).join('')}
    </g>
    <g>
      <circle cx="120" cy="100" r="9" fill="#0b1024"/><circle cx="117" cy="97" r="3" fill="rgba(255,255,255,.35)"/>
      <circle cx="140" cy="120" r="9" fill="#f5f7ff"/><circle cx="137" cy="117" r="3" fill="rgba(0,0,0,.2)"/>
      <circle cx="160" cy="100" r="9" fill="#0b1024"/><circle cx="157" cy="97" r="3" fill="rgba(255,255,255,.35)"/>
      <circle cx="180" cy="80" r="9" fill="#f5f7ff"/><circle cx="177" cy="77" r="3" fill="rgba(0,0,0,.2)"/>
      <circle cx="200" cy="100" r="9" fill="#0b1024"/><circle cx="197" cy="97" r="3" fill="rgba(255,255,255,.35)"/>
      <circle cx="160" cy="80" r="9" fill="#f5f7ff"/><circle cx="157" cy="77" r="3" fill="rgba(0,0,0,.2)"/>
    </g>
    <path d="M120 100 L200 100" stroke="url(#g2)" stroke-width="4" stroke-linecap="round" opacity=".9"/>
  `),

  airhockey: svg(`
    <rect width="320" height="200" fill="#0f2b4a"/>
    <rect x="70" y="18" width="180" height="164" rx="26" fill="#123a63" stroke="rgba(255,255,255,.2)" stroke-width="2"/>
    <line x1="70" y1="100" x2="250" y2="100" stroke="rgba(255,255,255,.22)" stroke-width="2"/>
    <circle cx="160" cy="100" r="26" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="2"/>
    <rect x="132" y="14" width="56" height="10" rx="5" fill="#0b1024"/>
    <rect x="132" y="176" width="56" height="10" rx="5" fill="#0b1024"/>
    <circle cx="160" cy="60" r="20" fill="url(#g2)"/>
    <circle cx="160" cy="60" r="20" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2"/>
    <circle cx="128" cy="140" r="20" fill="url(#g1)"/>
    <circle cx="128" cy="140" r="20" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2"/>
    <circle cx="196" cy="84" r="9" fill="#fff"/>
    <path d="M196 84 L150 118" stroke="#fff" stroke-opacity=".45" stroke-width="6" stroke-linecap="round"/>
  `),

  drawguess: svg(`
    <rect width="320" height="200" fill="#2a1b4a"/>
    <circle cx="60" cy="30" r="80" fill="url(#glow)"/>
    <rect x="52" y="34" width="216" height="132" rx="16" fill="#f7f8fc"/>
    <path d="M92 128 C110 78, 140 78, 152 108 S190 132, 214 84" fill="none" stroke="#6c7bff" stroke-width="7" stroke-linecap="round"/>
    <circle cx="92" cy="128" r="8" fill="#ff6ea8"/>
    <circle cx="214" cy="84" r="8" fill="#22d3ee"/>
    <g transform="translate(206 126)">
      <rect x="0" y="0" width="44" height="26" rx="13" fill="#6c7bff"/>
      <circle cx="13" cy="13" r="3" fill="#fff"/><circle cx="22" cy="13" r="3" fill="#fff"/><circle cx="31" cy="13" r="3" fill="#fff"/>
    </g>
    <g transform="translate(64 46)">
      <rect x="0" y="0" width="38" height="26" rx="13" fill="#ff6ea8"/>
      <circle cx="12" cy="13" r="3" fill="#fff"/><circle cx="26" cy="13" r="3" fill="#fff"/>
    </g>
  `),

  blockbattle: svg(`
    <rect width="320" height="200" fill="#10203f"/>
    <g>
      ${[
        [96, 40, '#6c7bff'], [116, 40, '#6c7bff'], [136, 40, '#6c7bff'], [156, 40, '#6c7bff'],
        [96, 60, '#22d3ee'], [116, 60, '#22d3ee'], [136, 60, '#ffc24b'], [156, 60, '#ffc24b'],
        [96, 80, '#ff6ea8'], [116, 80, '#3ddc97'], [136, 80, '#3ddc97'], [156, 80, '#ff6ea8'],
        [96, 100, '#ffc24b'], [116, 100, '#ff6ea8'], [136, 100, '#6c7bff'], [156, 100, '#22d3ee'],
        [96, 120, '#3ddc97'], [116, 120, '#ffc24b'], [136, 120, '#6c7bff'], [156, 120, '#3ddc97']
      ]
        .map(([x, y, c]) => `<rect x="${x}" y="${y}" width="18" height="18" rx="4" fill="${c}"/>`)
        .join('')}
    </g>
    <g transform="translate(196 96)">
      <rect x="0" y="0" width="18" height="18" rx="4" fill="#ff6ea8"/>
      <rect x="20" y="0" width="18" height="18" rx="4" fill="#ff6ea8"/>
      <rect x="0" y="20" width="18" height="18" rx="4" fill="#ff6ea8"/>
      <rect x="20" y="20" width="18" height="18" rx="4" fill="#ff6ea8"/>
      <path d="M9 -14 L9 -30 M29 -14 L29 -30" stroke="rgba(255,255,255,.5)" stroke-width="3" stroke-linecap="round"/>
    </g>
    <path d="M176 60 L196 60 M186 50 L196 60 L186 70" fill="none" stroke="#ffc24b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  `)
}
