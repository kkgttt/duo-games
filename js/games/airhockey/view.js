import {paintIce} from './ice.js'
import {TABLE} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

const INK = '#0c2437'
const PADS = {host: ['#5bcdff', '#0874bd'], guest: ['#ff9b5c', '#cb5028']}

function circle(ctx, x, y, r, fill, stroke, width = 0.85) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.lineWidth = width
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}

/**
 * 球台绘制。rotated=true 时整体旋转 180°（客人的视角：自己的球门在下）。
 */
export function createHockeyView(canvas, {rotated = false, fx} = {}) {
  const trail = []
  let glow = null
  let ice = null

  function goal(scorer) {
    trail.length = 0
    const top = scorer === 'host'
    if (!fx?.reduced) glow = {top: top !== rotated, at: performance.now()}
    return [TABLE.w / 2, top ? 2 : TABLE.h - 2]
  }

  function toView(x, y, horizontal = false) {
    const px = rotated ? TABLE.w - x : x
    const py = rotated ? TABLE.h - y : y
    return horizontal ? [TABLE.h - py, px] : [px, py]
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  function drawPaddle(ctx, pad, role, pressed) {
    const [x, y] = toView(pad.x, pad.y)
    const [color, edge] = PADS[role]
    const r = TABLE.paddleR
    const lift = pressed ? 0 : 1.05
    if (pressed) circle(ctx, x, y, r + 1.6, null, edge, 0.65)
    ctx.beginPath()
    ctx.ellipse(x, y + 1.45, r + 0.45, r, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#021d347d'
    ctx.fill()
    const ring = ctx.createLinearGradient(x - r, y - r, x + r, y + r)
    ring.addColorStop(0, '#fffef8')
    ring.addColorStop(0.44, color)
    ring.addColorStop(1, edge)
    circle(ctx, x, y + 0.52, r, edge, '#d7fcff', 0.42)
    circle(ctx, x, y - lift, r - 0.4, ring, INK)
    circle(ctx, x, y - lift, r - 2, null, '#fffae6', 0.58)
    circle(ctx, x, y - lift, r * 0.55, edge)
    circle(ctx, x, y - lift * 2, r * 0.48, ring)
    ctx.fillStyle = '#ffffff96'
    ctx.beginPath()
    ctx.ellipse(x - 1.1, y - 1.3 - lift * 2, 1.85, 0.82, -0.58, 0, Math.PI * 2)
    ctx.fill()
  }

  function drawRink(ctx, now) {
    const {w, h, goalW} = TABLE
    roundRect(ctx, 0.7, 0.7, w - 1.4, h - 1.4, 6)
    const iw = Math.min(canvas.width, canvas.height)
    const ih = Math.max(canvas.width, canvas.height)
    if (!ice || ice.width !== iw || ice.height !== ih) ice = paintIce(iw, ih)
    ctx.save()
    ctx.clip()
    ctx.drawImage(ice, 0, 0, w, h)
    ctx.restore()
    ctx.strokeStyle = '#bdfff0'
    ctx.lineWidth = 1.2
    ctx.stroke()
    roundRect(ctx, 2, 2, w - 4, h - 4, 5)
    ctx.strokeStyle = '#c9fff972'
    ctx.lineWidth = 0.42
    ctx.stroke()
    const mid = h / 2
    ctx.setLineDash([3, 2])
    ctx.beginPath()
    ctx.moveTo(1.5, mid)
    ctx.lineTo(w - 1.5, mid)
    ctx.strokeStyle = '#a6efeaaa'
    ctx.lineWidth = 0.64
    ctx.stroke()
    ctx.setLineDash([])
    circle(ctx, w / 2, mid, 16, '#e1ffff14', '#a6efeaaa')
    circle(ctx, w / 2, mid, 7, null, '#eefbff99', 0.5)
    ctx.save()
    ctx.translate(w / 2, mid)
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = '#baf6ff7c'
      ctx.beginPath()
      ctx.moveTo(-1.4, 8)
      ctx.lineTo(0, i % 2 ? 15 : 11)
      ctx.lineTo(1.4, 8)
      ctx.fill()
    }
    ctx.restore()
    for (const top of [true, false]) {
      const role = top !== rotated ? 'guest' : 'host'
      const [color, edge] = PADS[role]
      const y = top ? 0 : h
      ctx.save()
      ctx.translate(w / 2, y)
      if (!top) ctx.rotate(Math.PI)
      ctx.beginPath()
      ctx.arc(0, 0, goalW * 0.64, 0, Math.PI)
      ctx.fillStyle = color + '3d'
      ctx.fill()
      ctx.strokeStyle = top !== rotated ? '#ffba83' : '#99eaff'
      ctx.lineWidth = 0.72
      ctx.stroke()
      const age = glow && glow.top === top && !fx?.reduced ? (now - glow.at) / 480 : 1
      if (age < 1) {
        ctx.globalAlpha = 1 - age
        ctx.beginPath()
        ctx.arc(0, 0, 9 + age * 25, 0, Math.PI)
        ctx.strokeStyle = '#ec9c30'
        ctx.lineWidth = 2.2
        ctx.stroke()
        ctx.globalAlpha = 1
      }
      roundRect(ctx, -goalW / 2, -1, goalW, 4.6, 1.7)
      ctx.fillStyle = age < 0.66 ? '#ec9c30' : edge
      ctx.fill()
      for (let i = -3; i <= 3; i++) {
        circle(ctx, i * 4.4, 1.92, age < 0.85 ? 1.2 : 0.62, age < 0.85 ? '#fffed1' : '#ffffffb5')
      }
      for (const side of [-1, 1]) {
        circle(ctx, side * 27, 47, 7.4, null, color, 0.52)
        circle(ctx, side * 27, 47, 1.35, color)
        circle(ctx, side * goalW / 2, 1.8, 1.3, '#fffbea', INK, 0.48)
      }
      ctx.restore()
    }
  }

  function draw({puck, paddles}, pressed = false) {
    const {w, h, ctx} = fitCanvas(canvas)
    const horizontal = w > h
    const width = horizontal ? TABLE.h : TABLE.w
    const height = horizontal ? TABLE.w : TABLE.h
    const scale = Math.min(w / width, h / height)
    const ox = (w - width * scale) / 2
    const oy = (h - height * scale) / 2
    ctx.clearRect(0, 0, w, h)

    ctx.save()
    ctx.translate(ox, oy)
    ctx.scale(scale, scale)
    if (horizontal) ctx.transform(0, 1, -1, 0, TABLE.h, 0)

    const now = performance.now()
    drawRink(ctx, now)
    const [px, py] = toView(puck.x, puck.y)
    const speed = Math.hypot(puck.vx, puck.vy)
    const prev = trail[trail.length - 1]
    if (fx?.reduced || speed < 12 || (prev && Math.hypot(px - prev.x, py - prev.y) > 22)) {
      trail.length = 0
    } else {
      const life = 65 + 100 * Math.min(1, speed / TABLE.maxSpeed)
      while (trail.length && (now - trail[0].at > life || trail.length > 16)) trail.shift()
      for (const point of trail) {
        const strength = 1 - (now - point.at) / life
        ctx.globalAlpha = strength * 0.42
        circle(ctx, point.x, point.y, 1 + 2.5 * strength, '#ffefac')
      }
      ctx.globalAlpha = 1
      if (!prev || prev.x !== px || prev.y !== py) trail.push({x: px, y: py, at: now})
    }
    drawPaddle(ctx, paddles.host, 'host', pressed && !rotated)
    drawPaddle(ctx, paddles.guest, 'guest', pressed && rotated)
    circle(ctx, px, py + 0.65, TABLE.puckR, '#22474245')
    circle(ctx, px, py, TABLE.puckR, INK, '#fff9c0', 0.39)
    circle(ctx, px, py - 0.52, TABLE.puckR - 0.86, '#ef9724')
    circle(ctx, px, py - 0.76, TABLE.puckR - 1.17, '#ffdb56')
    circle(ctx, px, py - 0.66, 1.65, null, '#ce803db0', 0.28)
    circle(ctx, px - 0.9, py - 1.45, 0.9, '#fff6c4')

    ctx.restore()
    return {scale, ox, oy, horizontal}
  }

  /** 画布事件坐标 → 世界坐标 */
  function toWorld(event, metrics) {
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left - metrics.ox) / metrics.scale
    const y = (event.clientY - rect.top - metrics.oy) / metrics.scale
    return metrics.horizontal ? toView(y, TABLE.h - x) : toView(x, y)
  }

  return {draw, goal, toView, toWorld, clearTrail: () => (trail.length = 0)}
}
