// 大厅卡片的封面插画（内联 SVG，无外部素材）
// 风格：圆润卡通 + 霓虹点缀——大圆角、糖果渐变、顶部高光、小星星
const svg = (body, defs = '') =>
  `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#7b88ff"/><stop offset="1" stop-color="#2fdcff"/>
      </linearGradient>
      <linearGradient id="g2" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ff7bb0"/><stop offset="1" stop-color="#ffcb5c"/>
      </linearGradient>
      <linearGradient id="g3" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#45e3a0"/><stop offset="1" stop-color="#2fdcff"/>
      </linearGradient>
      <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      ${defs}
    </defs>
    ${body}
  </svg>`

/** 四角小星星 */
const sparkle = (x, y, r = 7, color = '#fff', opacity = 0.9) =>
  `<path d="M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z" fill="${color}" opacity="${opacity}"/>`

/** 带高光的圆棋子 / 圆球 */
const ball = (cx, cy, r, fill, hi = 'rgba(255,255,255,.55)') =>
  `<g><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/><ellipse cx="${cx - r * 0.28}" cy="${cy - r * 0.36}" rx="${r * 0.42}" ry="${r * 0.26}" fill="${hi}"/></g>`

/** 大便超人：三层便便 + 斗篷 + 眼睛微笑（dir: 1 朝右 / -1 朝左） */
const hero = (cx, baseY, dir, cape) =>
  `<g>
    <path d="M${cx - dir * 6} ${baseY - 40} Q${cx - dir * 46} ${baseY - 30} ${cx - dir * 40} ${baseY - 2} Q${cx - dir * 24} ${baseY - 12} ${cx - dir * 4} ${baseY - 10} Z" fill="${cape}"/>
    <ellipse cx="${cx}" cy="${baseY - 10}" rx="26" ry="12" fill="#a8703a"/>
    <ellipse cx="${cx}" cy="${baseY - 24}" rx="20" ry="11" fill="#b97f45"/>
    <ellipse cx="${cx}" cy="${baseY - 37}" rx="14" ry="9" fill="#c98f52"/>
    <path d="M${cx - 6} ${baseY - 44} Q${cx} ${baseY - 58} ${cx + 4} ${baseY - 45} Z" fill="#c98f52"/>
    <ellipse cx="${cx - 10}" cy="${baseY - 26}" rx="5" ry="3" fill="rgba(255,255,255,.28)"/>
    <circle cx="${cx + dir * 5 - 8}" cy="${baseY - 30}" r="5.5" fill="#fff"/>
    <circle cx="${cx + dir * 5 + 8}" cy="${baseY - 30}" r="5.5" fill="#fff"/>
    <circle cx="${cx + dir * 7 - 8}" cy="${baseY - 30}" r="2.6" fill="#2b1a0e"/>
    <circle cx="${cx + dir * 7 + 8}" cy="${baseY - 30}" r="2.6" fill="#2b1a0e"/>
    <path d="M${cx + dir * 4 - 8} ${baseY - 20} Q${cx + dir * 4} ${baseY - 13} ${cx + dir * 4 + 8} ${baseY - 20}" fill="none" stroke="#3a2413" stroke-width="2.4" stroke-linecap="round"/>
  </g>`

export const ART = {
  gomoku: svg(
    `
    <rect width="320" height="200" fill="url(#bgGomoku)"/>
    <circle cx="250" cy="34" r="96" fill="url(#glow)"/>
    <rect x="44" y="26" width="232" height="148" rx="30" fill="#2a3478" stroke="rgba(255,255,255,.22)" stroke-width="2"/>
    <rect x="44" y="26" width="232" height="60" rx="30" fill="url(#sheen)" opacity=".22"/>
    <g stroke="rgba(255,255,255,.18)" stroke-width="1.6" stroke-linecap="round">
      ${Array.from({length: 7}, (_, i) => `<line x1="66" y1="${46 + i * 18}" x2="254" y2="${46 + i * 18}"/>`).join('')}
      ${Array.from({length: 11}, (_, i) => `<line x1="${66 + i * 18.8}" y1="46" x2="${66 + i * 18.8}" y2="154"/>`).join('')}
    </g>
    ${ball(122, 100, 10, '#0b1024')}
    ${ball(141, 118, 10, '#f5f7ff', 'rgba(0,0,0,.18)')}
    ${ball(160, 100, 10, '#0b1024')}
    ${ball(179, 82, 10, '#f5f7ff', 'rgba(0,0,0,.18)')}
    ${ball(198, 100, 10, '#0b1024')}
    ${ball(160, 82, 10, '#f5f7ff', 'rgba(0,0,0,.18)')}
    <path d="M122 100 L198 100" stroke="url(#g2)" stroke-width="5" stroke-linecap="round" opacity=".95"/>
    ${sparkle(238, 44, 9, '#ffcb5c')}
    ${sparkle(72, 152, 6, '#2fdcff', 0.8)}
  `,
    `<linearGradient id="bgGomoku" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#27307a"/><stop offset="1" stop-color="#3a1f66"/>
    </linearGradient>`
  ),

  airhockey: svg(
    `
    <rect width="320" height="200" fill="url(#bgHockey)"/>
    <circle cx="70" cy="170" r="90" fill="url(#glow)"/>
    <rect x="62" y="16" width="196" height="168" rx="34" fill="#14457a" stroke="rgba(255,255,255,.24)" stroke-width="2.5"/>
    <rect x="62" y="16" width="196" height="56" rx="34" fill="url(#sheen)" opacity=".18"/>
    <line x1="62" y1="100" x2="258" y2="100" stroke="rgba(255,255,255,.24)" stroke-width="2.5"/>
    <circle cx="160" cy="100" r="28" fill="none" stroke="rgba(255,255,255,.24)" stroke-width="2.5"/>
    <rect x="130" y="12" width="60" height="12" rx="6" fill="#0b1024"/>
    <rect x="130" y="176" width="60" height="12" rx="6" fill="#0b1024"/>
    <path d="M204 78 L150 112" stroke="#fff" stroke-opacity=".4" stroke-width="12" stroke-linecap="round"/>
    ${ball(204, 78, 10, '#ffffff', 'rgba(255,255,255,.9)')}
    ${ball(160, 56, 22, 'url(#g2)')}
    ${ball(124, 142, 22, 'url(#g1)')}
    ${sparkle(246, 40, 8, '#2fdcff')}
    ${sparkle(84, 44, 6, '#ffcb5c', 0.85)}
  `,
    `<linearGradient id="bgHockey" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f3a66"/><stop offset="1" stop-color="#1b2a6b"/>
    </linearGradient>`
  ),

  drawguess: svg(
    `
    <rect width="320" height="200" fill="url(#bgDraw)"/>
    <circle cx="56" cy="28" r="88" fill="url(#glow)"/>
    <rect x="46" y="30" width="228" height="140" rx="26" fill="#f7f8fc"/>
    <rect x="46" y="30" width="228" height="44" rx="26" fill="url(#sheen)" opacity=".5"/>
    <path d="M88 130 C106 78, 138 78, 150 108 S190 134, 214 84" fill="none" stroke="#7b88ff" stroke-width="9" stroke-linecap="round"/>
    ${ball(88, 130, 10, '#ff7bb0')}
    ${ball(214, 84, 10, '#2fdcff')}
    <g transform="translate(202 124)">
      <rect x="0" y="0" width="52" height="30" rx="15" fill="#7b88ff"/>
      <rect x="0" y="0" width="52" height="14" rx="7" fill="url(#sheen)" opacity=".45"/>
      <circle cx="15" cy="16" r="3.4" fill="#fff"/><circle cx="26" cy="16" r="3.4" fill="#fff"/><circle cx="37" cy="16" r="3.4" fill="#fff"/>
    </g>
    <g transform="translate(60 44)">
      <rect x="0" y="0" width="46" height="30" rx="15" fill="#ff7bb0"/>
      <rect x="0" y="0" width="46" height="14" rx="7" fill="url(#sheen)" opacity=".45"/>
      <circle cx="14" cy="16" r="3.4" fill="#fff"/><circle cx="32" cy="16" r="3.4" fill="#fff"/>
    </g>
    <g transform="translate(232 60) rotate(28)">
      <rect x="0" y="0" width="16" height="52" rx="8" fill="#ffcb5c"/>
      <rect x="0" y="0" width="16" height="20" rx="8" fill="#ff7bb0"/>
      <path d="M0 52 L8 64 L16 52 Z" fill="#2a3478"/>
    </g>
    ${sparkle(266, 36, 8, '#ffcb5c')}
  `,
    `<linearGradient id="bgDraw" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3a2270"/><stop offset="1" stop-color="#5a1f5e"/>
    </linearGradient>`
  ),

  blockbattle: svg(
    `
    <rect width="320" height="200" fill="url(#bgBlocks)"/>
    <circle cx="252" cy="168" r="88" fill="url(#glow)"/>
    <rect x="84" y="26" width="112" height="148" rx="26" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.2)" stroke-width="2"/>
    <g>
      ${[
        [96, 40, '#7b88ff'], [118, 40, '#7b88ff'], [140, 40, '#7b88ff'], [162, 40, '#7b88ff'],
        [96, 62, '#2fdcff'], [118, 62, '#2fdcff'], [140, 62, '#ffcb5c'], [162, 62, '#ffcb5c'],
        [96, 84, '#ff7bb0'], [118, 84, '#45e3a0'], [140, 84, '#45e3a0'], [162, 84, '#ff7bb0'],
        [96, 106, '#ffcb5c'], [118, 106, '#ff7bb0'], [140, 106, '#7b88ff'], [162, 106, '#2fdcff'],
        [96, 128, '#45e3a0'], [118, 128, '#ffcb5c'], [140, 128, '#7b88ff'], [162, 128, '#45e3a0']
      ]
        .map(
          ([x, y, c]) =>
            `<g><rect x="${x}" y="${y}" width="20" height="20" rx="6" fill="${c}"/><rect x="${x + 3}" y="${y + 2}" width="14" height="7" rx="3.5" fill="url(#sheen)" opacity=".55"/></g>`
        )
        .join('')}
    </g>
    <g transform="translate(210 96)">
      <rect x="0" y="0" width="20" height="20" rx="6" fill="#ff7bb0"/>
      <rect x="22" y="0" width="20" height="20" rx="6" fill="#ff7bb0"/>
      <rect x="0" y="22" width="20" height="20" rx="6" fill="#ff7bb0"/>
      <rect x="22" y="22" width="20" height="20" rx="6" fill="#ff7bb0"/>
      <rect x="3" y="2" width="14" height="7" rx="3.5" fill="url(#sheen)" opacity=".55"/>
      <rect x="25" y="2" width="14" height="7" rx="3.5" fill="url(#sheen)" opacity=".55"/>
      <path d="M10 -14 L10 -30 M32 -14 L32 -30" stroke="rgba(255,255,255,.55)" stroke-width="4" stroke-linecap="round"/>
    </g>
    <path d="M186 58 L206 58 M196 48 L206 58 L196 68" fill="none" stroke="#ffcb5c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    ${sparkle(62, 48, 8, '#2fdcff')}
    ${sparkle(272, 44, 7, '#ffcb5c', 0.85)}
  `,
    `<linearGradient id="bgBlocks" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#12305c"/><stop offset="1" stop-color="#2b1d66"/>
    </linearGradient>`
  ),

  snake: svg(
    `
    <rect width="320" height="200" fill="url(#bgSnake)"/>
    <circle cx="252" cy="168" r="90" fill="url(#glow)"/>
    <rect x="40" y="24" width="240" height="152" rx="30" fill="#1c2a6a" stroke="rgba(255,255,255,.22)" stroke-width="2"/>
    <rect x="40" y="24" width="240" height="58" rx="30" fill="url(#sheen)" opacity=".18"/>
    <g fill="rgba(255,255,255,.13)">
      ${Array.from({length: 5}, (_, r) =>
        Array.from({length: 8}, (_, c) => `<circle cx="${71 + c * 26}" cy="${50 + r * 26}" r="2.2"/>`).join('')
      ).join('')}
    </g>
    <path d="M70 128 L122 128 L122 76 L174 76" fill="none" stroke="url(#g1)" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M250 72 L198 72 L198 124 L146 124" fill="none" stroke="url(#g2)" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="174" cy="76" r="15" fill="#7b88ff"/>
    <circle cx="179" cy="69.5" r="4.2" fill="#fff"/><circle cx="179" cy="82.5" r="4.2" fill="#fff"/>
    <circle cx="180.5" cy="69.5" r="2" fill="#0b1024"/><circle cx="180.5" cy="82.5" r="2" fill="#0b1024"/>
    <circle cx="146" cy="124" r="15" fill="#ff7bb0"/>
    <circle cx="141" cy="117.5" r="4.2" fill="#fff"/><circle cx="141" cy="130.5" r="4.2" fill="#fff"/>
    <circle cx="139.5" cy="117.5" r="2" fill="#0b1024"/><circle cx="139.5" cy="130.5" r="2" fill="#0b1024"/>
    ${ball(236, 100, 10, '#45e3a0')}
    ${ball(96, 52, 9, '#45e3a0')}
    ${sparkle(268, 40, 8, '#ffcb5c')}
    ${sparkle(56, 152, 6, '#2fdcff', 0.8)}
  `,
    `<linearGradient id="bgSnake" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#123a5e"/><stop offset="1" stop-color="#2b1d66"/>
    </linearGradient>`
  ),

  memory: svg(
    `
    <rect width="320" height="200" fill="url(#bgMemory)"/>
    <circle cx="58" cy="168" r="88" fill="url(#glow)"/>
    <g>
      ${[
        [62, 34, 'back'], [118, 34, 'back'], [174, 34, 'open'], [230, 34, 'back'],
        [62, 86, 'open'], [118, 86, 'back'], [174, 86, 'open'], [230, 86, 'back'],
        [62, 138, 'back'], [118, 138, 'back'], [174, 138, 'back'], [230, 138, 'back']
      ]
        .map(([x, y, kind]) =>
          kind === 'open'
            ? `<g><rect x="${x}" y="${y}" width="46" height="42" rx="12" fill="#f7f8fc"/><circle cx="${x + 23}" cy="${y + 21}" r="10" fill="url(#g2)"/></g>`
            : `<g><rect x="${x}" y="${y}" width="46" height="42" rx="12" fill="url(#g1)"/><rect x="${x + 5}" y="${y + 4}" width="36" height="14" rx="7" fill="url(#sheen)" opacity=".45"/></g>`
        )
        .join('')}
    </g>
    <path d="M84 128 L148 128" stroke="#45e3a0" stroke-width="5" stroke-linecap="round" opacity=".9"/>
    <path d="M197 46 L197 106" stroke="#45e3a0" stroke-width="5" stroke-linecap="round" opacity=".9"/>
    ${sparkle(286, 30, 8, '#ffcb5c')}
    ${sparkle(34, 44, 6, '#2fdcff', 0.8)}
  `,
    `<linearGradient id="bgMemory" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3a2270"/><stop offset="1" stop-color="#12305c"/>
    </linearGradient>`
  ),

  react: svg(
    `
    <rect width="320" height="200" fill="url(#bgReact)"/>
    <circle cx="160" cy="100" r="96" fill="url(#glow)"/>
    <circle cx="160" cy="100" r="62" fill="url(#g3)"/>
    <ellipse cx="160" cy="76" rx="34" ry="16" fill="url(#sheen)" opacity=".5"/>
    <path d="M170 62 L144 104 L160 104 L150 140 L182 92 L164 92 Z" fill="#05261a"/>
    <circle cx="60" cy="150" r="20" fill="url(#g1)"/>
    <circle cx="260" cy="50" r="20" fill="url(#g2)"/>
    <path d="M84 140 L112 122 M236 60 L208 78" stroke="rgba(255,255,255,.4)" stroke-width="6" stroke-linecap="round"/>
    ${sparkle(282, 148, 8, '#45e3a0')}
    ${sparkle(40, 46, 7, '#ffcb5c', 0.85)}
  `,
    `<linearGradient id="bgReact" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#123a5e"/><stop offset="1" stop-color="#2b1d66"/>
    </linearGradient>`
  ),

  fight: svg(
    `
    <rect width="320" height="200" fill="url(#bgFight)"/>
    <g stroke="rgba(255,255,255,.4)" stroke-width="1.4">
      ${Array.from({length: 9}, (_, i) => `<line x1="${i * 40}" y1="0" x2="${i * 40}" y2="150"/>`).join('')}
      ${Array.from({length: 4}, (_, i) => `<line x1="0" y1="${i * 40 + 20}" x2="320" y2="${i * 40 + 20}"/>`).join('')}
    </g>
    <rect x="0" y="150" width="320" height="50" fill="#5a6aa6"/>
    <rect x="0" y="150" width="320" height="4" fill="rgba(255,255,255,.45)"/>
    <rect x="18" y="14" width="118" height="14" rx="7" fill="rgba(11,16,36,.55)"/>
    <rect x="18" y="14" width="92" height="14" rx="7" fill="#ff5a6a"/>
    <rect x="184" y="14" width="118" height="14" rx="7" fill="rgba(11,16,36,.55)"/>
    <rect x="210" y="14" width="92" height="14" rx="7" fill="#3aa0ff"/>
    <circle cx="160" cy="21" r="15" fill="#0b1024" stroke="rgba(255,255,255,.75)" stroke-width="2"/>
    <text x="160" y="26" font-size="13" font-weight="700" fill="#fff" text-anchor="middle" font-family="sans-serif">60</text>
    ${hero(96, 152, 1, '#ff5a6a')}
    ${hero(224, 152, -1, '#3aa0ff')}
    <path d="M138 100 L182 100" stroke="#ffe08a" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 10"/>
    ${sparkle(288, 62, 8, '#ffe08a')}
    ${sparkle(34, 70, 6, '#2fdcff', 0.8)}
  `,
    `<linearGradient id="bgFight" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#9fd8f2"/><stop offset="1" stop-color="#cdeefb"/>
    </linearGradient>`
  )
}
