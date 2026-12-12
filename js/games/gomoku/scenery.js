import {drawStone} from './stones.js'

// 只在舞台尺寸或主题改变时绘制。装饰物铺在棋盘下方，窄屏时自然裁切。
export function tableScene(stage, theme) {
  const layer = document.createElement('canvas')
  stage.classList.add('table-stage')
  layer.style.position = 'absolute'
  layer.style.pointerEvents = 'none'
  layer.className = 'table-mural'
  layer.setAttribute('aria-hidden', 'true')
  stage.append(layer)
  let previous
  function draw() {
    const w = stage.clientWidth
    const h = stage.clientHeight
    const key = [theme, w, h].join(':')
    if (!w || !h || previous === key) return
    previous = key
    const ratio = Math.min(1.7, window.devicePixelRatio || 1, 1800 / Math.max(w, h))
    layer.width = Math.round(w * ratio)
    layer.height = Math.round(h * ratio)
    const ctx = layer.getContext('2d')
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    paint(ctx, theme, w, h)
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null
  observer?.observe(stage)
  window.addEventListener('resize', draw)
  draw()
  return {
    choose(next) {
      theme = next
      draw()
    },
    destroy() {
      window.removeEventListener('resize', draw)
      observer?.disconnect()
      layer.remove()
    }
  }
}

function paint(ctx, theme, w, h) {
  const palettes = {
    maple: ['#fff0bc', '#efc993', '#c98c58'],
    fern: ['#a3c98b', '#477f60', '#1a4a41'],
    ledger: ['#abd1c3', '#93c9bb', '#5d9f95'],
    orchard: ['#fff2be', '#d8e6a6', '#90bb83'],
    sea: ['#c8f3eb', '#79c3cb', '#2b869a'],
    sky: ['#51446f', '#2e426b', '#151f42']
  }
  const palette = palettes[theme]
  const bg = ctx.createLinearGradient(0, 0, w * 0.42, h)
  palette.forEach((color, i) => bg.addColorStop(i / 2, color))
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const unit = Math.max(0.72, Math.min(1.5, Math.min(w, h) / 365))
  function prop(x, y, angle, scale, draw) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(unit * scale, unit * scale)
    draw()
    ctx.restore()
  }
  function path(d, fill, stroke, width = 2) {
    const shape = new Path2D(d)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill(shape)
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke(shape)
    }
  }
  function dot(x, y, r, color) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  function leaf(length, color, vein) {
    ctx.save()
    ctx.scale(length / 50, length / 50)
    path('M0 0 Q22 -27 50 -5 Q25 19 0 0', color, '#25492565', 1.4)
    path('M1 0 L42 -5 M18 -2 L11 -8 M26 -3 L24 5 M33 -4 L27 -10', null, vein, 1)
    ctx.restore()
  }
  function branch() {
    path('M-10 5 Q43 -12 106 4', null, '#355736', 2)
    for (let i = 0; i < 5; i++) {
      const x = i * 18 + 2
      for (const sign of [-1, 1]) {
        ctx.save()
        ctx.translate(x, i === 0 ? 1 : i === 4 ? -2 : -4)
        ctx.rotate(sign * (0.96 - i * 0.1))
        leaf(53 - i * 4, ['#286857', '#5e985e', '#87ac5b', '#a9c566'][(i + sign + 1) % 4], '#ffefbc80')
        ctx.restore()
      }
    }
  }
  function blossom() {
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3)
      path('M0 0 C-13 -6 -6 -18 0 -15 C8 -18 12 -6 0 0', '#fff6d9', '#f2c583', 1)
    }
    dot(0, 0, 5, '#de8e2c')
    dot(-1, -1, 3, '#ffcf58')
  }
  function pencil(color) {
    path('M0 4 H124 L148 12 L124 20 H0Z', '#21403238')
    path('M9 0 H122 L148 7 L122 14 H9Z', '#f2cc85', '#533f36', 1.4)
    path('M9 0 H122 L118 4 L122 8 L118 11 L122 14 H9Z', color, '#4d453a', 1)
    path('M138 4 L148 7 L138 10Z', '#394440')
    path('M21 3 H116', null, '#fff9cb9c', 2.5)
    path('M22 12 H116', null, '#46353a47', 2.5)
    path('M2 0 H15 V14 H2 Q-4 8 2 0', '#ed8977', '#503f37', 1.5)
    path('M11 0 H20 V14 H11Z', '#d8d7b6', '#534737', 1.5)
  }
  function tea() {
    dot(3, 7, 38, '#65403545')
    dot(0, 0, 38, '#544632')
    dot(0, 0, 36, '#fcf1d1')
    dot(1, 2, 30, '#50957e')
    dot(1, 3, 27, '#27665a')
    path('M23 -6 Q43 -11 39 6 Q38 13 23 9', null, '#e4d7ae', 6)
    dot(1, 3, 24, '#346e63')
    dot(0, -1, 24, '#fff9dd')
    dot(0, -1, 20, '#bd8d49')
    dot(0, 0, 18, '#964e26')
    path('M-15 -3 Q-12 -16 3 -15', null, '#ffe2a780', 3)
    path('M-4 3 Q-4 -5 8 -5 Q5 4 -4 3', '#d9c159')
  }
  if (theme === 'maple') {
    for (let y = 3; y < h + 16; y += 5) {
      const drift = Math.sin(y * 0.052) * 12
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(w * 0.33, y - drift, w * 0.55, y + drift, w, y - 2)
      ctx.lineWidth = y % 3 ? 1 : 2
      ctx.strokeStyle = y % 3 ? '#9a512422' : '#fff7c638'
      ctx.stroke()
    }
    // 午后的窗影。
    ctx.fillStyle = '#99532520'
    ctx.save()
    ctx.transform(1, 0, -0.52, 1, 0, 0)
    for (let x = 0; x < w + h; x += 178) ctx.fillRect(x, 0, 17, h)
    ctx.fillRect(0, h * 0.18, w + h, 21)
    ctx.restore()
    prop(w - 34 * unit, 21 * unit, 0.33, 0.98, tea)
    prop(-14, 6, 0.15, 1, branch)
    prop(w + 8, h - 9, Math.PI + 0.02, 1.1, branch)
    for (const [x, y, black] of [[24, 23, 1], [52, 35, 0], [67, 14, 1], [92, 21, 0]]) {
      drawStone(ctx, x * unit, h - y * unit, 12 * unit, black)
    }
  } else if (theme === 'fern' || theme === 'orchard') {
    for (let i = 0; i < 42; i++) {
      dot(i * 139 % w, (i * 197 + 10) % h, i % 5 * 8, '#fff8bb15')
    }
    prop(-3, 4, 0.37, 1.2, branch)
    prop(w + 5, 26, Math.PI + 0.23, 1, branch)
    prop(w + 8, h + 8, Math.PI + 0.31, 1.4, branch)
    prop(-16, h - 3, -0.39, 1, branch)
    for (const [x, y, scale] of [[0.14, 16, 1.1], [0.21, 34, 0.62], [0.87, h / unit - 23, 1.3], [0.92, h / unit - 44, 0.56]]) {
      prop(x * w, y * unit, y, scale, blossom)
    }
    if (theme === 'orchard') {
      for (const [x, y] of [[39, h - 15], [62, h - 30], [w - 33, 19]]) {
        dot(x, y + 2, 15, '#9e483b')
        dot(x, y, 14, '#ea6642')
        dot(x - 5, y - 6, 3, '#ffc193')
        prop(x, y - 13, -0.3, 1, () => leaf(22, '#507347', '#b7cf86'))
      }
    }
  } else if (theme === 'ledger') {
    ctx.fillStyle = '#fff5d534'
    for (let x = 0; x < w; x += 22) ctx.fillRect(x, 0, 11, h)
    for (let y = 0; y < h; y += 22) ctx.fillRect(0, y, w, 11)
    prop(-8, 28, -0.16, 1, () => pencil('#c8563b'))
    prop(w - 15, h - 47, 2.92, 1.1, () => pencil('#207d70'))
    prop(w - 18, 24, 2.9, 0.86, () => pencil('#eaaf3b'))
    prop(37, h - 20, -0.36, 1, () => {
      path('M-22 -11H24V11H-22Z', '#f9d0b5', '#945944')
      path('M-11 -11H14V11H-11Z', '#fff3d2', '#593f37')
      path('M-5 -5H8M-5 0H8M-5 5H8', null, '#bb624c', 2.5)
    })
  } else if (theme === 'sea') {
    for (let y = 1; y < h; y += 17) {
      for (let x = -30; x < w; x += 48) {
        prop(x + y % 11, y, 0, 1, () => path('M0 0 Q12 8 24 0 Q35 8 48 0', null, '#fff9de66', 1.6))
      }
    }
    prop(w - 46, 22, -0.09, 0.8, () => {
      path('M-34 6 H35 L22 21 H-17Z', '#f6704c', '#874737')
      path('M0 4 V-30 L-28 4 Z M5 3 V-18 L22 3Z', '#fffde4', '#286776')
    })
    prop(29, h - 20, 0.1, 1, () => path('M0 -24 L7 -7 L25 -5 L11 5 L15 21 L0 13 L-15 21 L-11 5 L-25 -5 L-7 -7Z', '#f89c52', '#a76333'))
  } else {
    for (let i = 0; i < 110; i++) {
      const x = (i * 153.31) % w
      const y = (i * 179.53) % h
      dot(x, y, 0.6 + (i % 3) * 0.5, '#ffe8b9bb')
      if (i % 7 === 1) prop(x, y, 0, 1, () => path('M0 -7 L2 -1 L7 0 L2 1 L0 7 L-2 1 L-7 0 L-2 -1Z', '#fff2a1'))
    }
    prop(34, 23, -0.38, 0.78, () => {
      dot(0, 0, 25, '#f8b043')
      path('M-24 -10 Q-61 -6 -40 6 Q0 23 45 4 Q55 -5 23 -10', null, '#fbde9f', 6)
    })
    prop(w - 42, h - 21, 0.4, 1, () => path('M0 -21 C-15 -15 -8 15 16 13 C-8 36 -42 -7 0 -21', '#ffdc8f'))
  }
}
