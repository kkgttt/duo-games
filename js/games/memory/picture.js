import {COLS, ROWS, PAIRS} from './logic.js'

// 翻错一次便需要额外两步，完美徽章只属于首轮就配齐的人。
export function perfectAlbum(state, role) {
  return state?.moves === PAIRS * 2 && state.winner === role && state.score[role] === PAIRS
}

export function pictureTile(i, size) {
  return [(i % COLS) * size / COLS, Math.floor(i / COLS) * size / ROWS, size / COLS, size / ROWS]
}

export const titles = ['苹果树下的午餐', '帆船驶向白沙湾', '去月亮上野餐']

// 三套独立构图，共用小狐狸纸偶。一次画完的底画在翻牌时按格揭开。
export function makePicture(theme) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 800
  sheet.className = 'memory-picture'
  sheet.setAttribute('aria-label', titles[theme])
  const g = sheet.getContext('2d')
  g.scale(2, 2)
  g.lineJoin = g.lineCap = 'round'
  const ink = '#352b2b'
  const white = '#fff3d4'
  const gold = '#ffcf57'
  const coral = '#ec6444'
  const orange = '#f78332'
  function path(d, fill, stroke, width = 2) {
    const shape = new Path2D(d)
    if (fill) { g.fillStyle = fill; g.fill(shape) }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(shape) }
  }
  function oval(x, y, rx, ry, color, a = 0) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
  }
  function prop(x, y, scale, angle, fn) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.scale(scale, scale)
    fn()
    g.restore()
  }
  function star() {
    path('M0 -14 Q2 -1 11 0 Q2 2 0 14 Q-2 1 -11 0 Q-2 -2 0 -14', gold)
  }
  function apple() {
    path('M0 -7 C-19 -16 -14 14 -2 12 C8 16 21 -15 0 -7', '#cf4736', '#893b2b', 1.4)
    oval(-4, -2, 2.4, 1.8, '#ffcb82', -0.5)
    oval(3, -10, 6, 3, '#81b951', -0.65)
  }
  const bg = g.createLinearGradient(0, 0, 0, 400)
  const palette = [['#6bb8af', '#fff4ad'], ['#53b7d0', '#ffe3af'], ['#142148', '#a480bd']][theme]
  bg.addColorStop(0, palette[0])
  bg.addColorStop(0.77, palette[1])
  g.fillStyle = bg
  g.fillRect(0, 0, 400, 400)
  if (theme === 2) {
    for (let i = 1; i < 180; i++) {
      const x = i * 153.65 % 400
      const y = (i * 71.372 + i * i * 19.23) % 319
      oval(x, y, 0.7 + i % 4 * 0.27, 1, '#fff5b7')
      if (i % 9 === 0) prop(x, y, 0.4 + i % 6 / 10, 0, star)
    }
    prop(98, 89, 1.1, -0.35, () => {
      oval(0, 0, 43, 43, '#f0a551')
      path('M-43 1 Q-20 21 42 6 L40 15 Q-8 31 -40 12', '#e78a4d')
      path('M-36 -15 Q-110 -6 -58 8 Q-4 24 65 5 Q99 -7 39 -14', null, '#ffe69b', 7)
    })
    path('M268 108 Q307 67 401 23 Q338 67 291 121Z', '#ffd86d99')
    prop(273, 117, 1.32, -0.37, star)
    oval(191, 429, 295, 170, '#f5ce8a')
    oval(191, 452, 295, 174, '#ffe8ad')
    for (let i = 0; i < 14; i++) oval(i * 57.1 % 400, 311 + i * 27.3 % 84, 9 + i % 3 * 7, 4 + i % 5, '#d79a5966', i / 14 - 0.5)
  } else {
    oval(270, 83, 39, 39, '#ffefa6')
    for (const [x, y, s] of [[50, 66, 1.1], [197, 125, 0.63], [356, 57, 0.8]]) {
      prop(x, y, s, 0, () => path('M-68 0 Q-62 -21 -37 -17 C-26 -49 26 -48 32 -16 Q65 -19 68 0', white))
    }
    if (theme === 1) {
      path('M0 195 Q86 153 140 184 Q215 141 299 179 Q336 116 400 101 V240 H0Z', '#4c9c8a')
      path('M0 182 Q89 177 213 201 Q277 204 400 164 V400 H0Z', '#13657a')
      path('M0 208 Q86 225 199 210 Q320 198 400 229 V400 H0Z', '#4fc2bd')
      for (let i = 0; i < 60; i++) oval(i * 153.7 % 400, 212 + i * 127.6 % 181, 4 + i % 16, 1.1, '#fff8d997')
      path('M290 182 L302 79 H327 L338 182Z', white, '#28565c', 3)
      path('M299 102 H330 L332 124 H296Z M294 143 H334 L336 164 H292Z M292 77 L314 59 L337 77 V83 H292Z', coral)
      path('M303 85 H326 V100 H303Z', gold, '#2d3944', 4)
      path('M98 24 L13 237 L98 221Z M109 65 L162 187 H109Z', white, '#825e40', 2)
      path('M98 15 V312 M109 64 L164 189', null, '#784834', 6)
      path('M97 17 H47 L64 29 L47 44 H97Z', coral)
    } else {
      for (const [x, y, r, s, color] of [[140, 308, 220, 153, '#71995e'], [376, 251, 126, 135, '#618d55'], [165, 379, 322, 176, '#b4cd6d']]) oval(x, y, r, s, color)
      path('M26 301 Q40 191 -13 75 L51 56 Q66 100 128 81 V104 Q62 116 81 267Z', '#734a35')
      for (let i = 0; i < 10; i++) {
        const x = i * 83 % 462 - 40
        const y = i * 137 % 82 - 31
        oval(x, y, 101, 88, ['#214e3e', '#4d8752', '#306a45'][i % 3])
        for (let j = 0; j < 11; j++) oval(x - 55 + j * 71 % 136, y - 37 + j * 33 % 103, 11, 5, j % 2 ? '#88b357' : '#60984c', j)
      }
      for (let i = 0; i < 11; i++) prop(i * 57.7 % 390, 16 + i * 81.1 % 76, 0.9 + i % 4 / 6, i * 1.7, apple)
      path('M46 300 L350 283 L391 391 L13 400Z', '#feedd3')
      for (let i = 0; i < 10; i++) {
        path('M' + (47 + i * 32) + ' 302 l' + (i * 6 - 27) + ' 98', null, '#ce634765', 15)
      }
      path('M41 324 L358 304 M26 363 L371 343 M17 396 L384 376', null, '#ce634765', 15)
    }
  }
  // 狐狸、蓬松的尾巴和风中的领巾
  prop(211, 226, 1.05, -0.06, () => {
    oval(21, 97, 100, 11, '#64382242')
    path('M40 88 C126 88 133 27 126 4 Q97 18 78 29 Q38 46 40 88', orange, '#7c4132')
    path('M78 30 L96 37 L92 50 L123 43 Q132 21 126 4 Q100 16 78 30', white)
    path('M-51 91 Q-62 53 -38 20 L29 20 Q56 48 62 93Z', orange, '#7c4132')
    oval(0, 68, 32, 34, white)
    oval(-35, 89, 26, 15, ink)
    oval(34, 89, 24, 15, ink)
    path('M-48 27 Q-56 37 -94 19 L-85 42 L-97 55 Q-74 62 -43 43 L-48 27', coral)
    path('M-46 26 Q3 39 41 24 L43 43 Q-3 62 -49 46Z', '#205e65', '#163e3c')
    path('M-68 -8 Q-64 -74 -49 -98 L-20 -66 Q0 -71 23 -64 L53 -94 Q69 -49 64 -10 Q83 10 58 27 Q0 56 -57 23 Q-82 9 -68 -8Z', orange, '#804323', 3)
    path('M-57 -50 L-49 -81 L-32 -60Z M34 -60 L49 -78 L57 -46Z', '#ffe8a9')
    path('M-71 3 Q-53 -7 -2 7 Q50 -6 70 4 Q42 38 0 36 Q-52 33 -71 3', white)
    for (const side of [-1, 1]) {
      oval(29 * side, -13, 6, 7.5, ink)
      oval(29 * side - 1, -16, 2, 2, 'white')
      oval(44 * side, -1, 9, 4, '#cf5439')
    }
    path('M-10 7 Q0 2 10 7 Q1 22 -10 7', ink)
    path('M-11 17 Q-6 24 0 15 Q6 24 12 17', null, ink, 2)
    if (theme === 2) {
      oval(0, -20, 91, 86, '#c7fff414')
      path('M-66 40 C-143 -61 -26 -138 48 -92 Q112 -53 77 17 L51 47', null, '#faffec', 6)
      path('M-77 -53 Q-72 -70 -56 -76', null, 'white', 7)
    }
  })
  if (theme === 1) {
    path('M24 270 Q181 302 369 256 L326 326 Q204 351 76 338Z', coral, '#913d30', 4)
    path('M35 282 Q189 318 358 271', null, white, 8)
    for (let i = 0; i < 4; i++) {
      const x = 115 + i * 57
      const y = 317 - i * 3
      oval(x, y, 12, 12, white)
      oval(x, y, 8, 8, '#35454c')
    }
    path('M0 352 Q70 323 138 348 Q248 371 311 330 Q380 291 417 337 V400 H0Z', '#1e938e')
    path('M0 352 Q70 323 138 348 Q248 371 311 330 Q380 291 417 337', null, '#fff8d6', 5)
  } else if (theme === 0) {
    for (const [x, y, a] of [[99, 339, -0.4], [119, 355, 0.4], [304, 334, 0.08]]) prop(x, y, 1.7, a, apple)
  } else {
    prop(196, 286, 1.35, 0, star)
    prop(67, 226, 1.1, -0.22, star)
  }
  g.strokeStyle = '#ffedbe'
  g.lineWidth = 5
  g.strokeRect(4, 4, 392, 392)
  return sheet
}
