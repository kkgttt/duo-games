import {TABLE} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

const HOST_GRADIENT = ['#6c7bff', '#22d3ee']
const GUEST_GRADIENT = ['#ff6ea8', '#ffc24b']

/**
 * 球台绘制。rotated=true 时整体旋转 180°（客人的视角：自己的球门在下）。
 */
export function createHockeyView(canvas, {rotated = false} = {}) {
  const trail = []

  function toView(x, y) {
    return rotated ? [TABLE.w - x, TABLE.h - y] : [x, y]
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

  function drawPaddle(ctx, pad, colors, scale) {
    const [x, y] = toView(pad.x, pad.y)
    const r = TABLE.paddleR * scale
    const grad = ctx.createLinearGradient(x - r, y - r, x + r, y + r)
    grad.addColorStop(0, colors[0])
    grad.addColorStop(1, colors[1])
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.5)'
    ctx.shadowBlur = r * 0.7
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,.55)'
    ctx.lineWidth = Math.max(1, r * 0.12)
    ctx.beginPath()
    ctx.arc(x, y, r * 0.72, 0, Math.PI * 2)
    ctx.stroke()
  }

  function draw({puck, paddles}) {
    const {w, h, ctx} = fitCanvas(canvas)
    const scale = Math.min(w / TABLE.w, h / TABLE.h)
    const ox = (w - TABLE.w * scale) / 2
    const oy = (h - TABLE.h * scale) / 2
    ctx.clearRect(0, 0, w, h)

    ctx.save()
    ctx.translate(ox, oy)
    ctx.scale(scale, scale)

    // 台面
    const bg = ctx.createLinearGradient(0, 0, TABLE.w, TABLE.h)
    bg.addColorStop(0, '#16436f')
    bg.addColorStop(1, '#0f2b4a')
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.55)'
    ctx.shadowBlur = 18
    roundRect(ctx, 0, 0, TABLE.w, TABLE.h, 9)
    ctx.fillStyle = bg
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,.28)'
    ctx.lineWidth = 1.2
    roundRect(ctx, 0, 0, TABLE.w, TABLE.h, 9)
    ctx.stroke()

    // 中线与中圈
    ctx.strokeStyle = 'rgba(255,255,255,.2)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, TABLE.h / 2)
    ctx.lineTo(TABLE.w, TABLE.h / 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(TABLE.w / 2, TABLE.h / 2, 16, 0, Math.PI * 2)
    ctx.stroke()

    // 球门
    const goalLeft = (TABLE.w - TABLE.goalW) / 2
    ctx.fillStyle = '#07122a'
    ctx.fillRect(goalLeft, -1.5, TABLE.goalW, 4)
    ctx.fillRect(goalLeft, TABLE.h - 2.5, TABLE.goalW, 4)

    // 球与拖尾
    const [px, py] = toView(puck.x, puck.y)
    trail.push([px, py])
    if (trail.length > 10) trail.shift()
    for (let i = 0; i < trail.length; i++) {
      const [tx, ty] = trail[i]
      ctx.globalAlpha = (i / trail.length) * 0.28
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(tx, ty, TABLE.puckR * (0.5 + (i / trail.length) * 0.5), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.save()
    ctx.shadowColor = 'rgba(255,255,255,.8)'
    ctx.shadowBlur = 8
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(px, py, TABLE.puckR, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    drawPaddle(ctx, paddles.host, HOST_GRADIENT, 1)
    drawPaddle(ctx, paddles.guest, GUEST_GRADIENT, 1)

    ctx.restore()
    return {scale, ox, oy}
  }

  /** 画布事件坐标 → 世界坐标 */
  function toWorld(event, metrics) {
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left - metrics.ox) / metrics.scale
    const y = (event.clientY - rect.top - metrics.oy) / metrics.scale
    return rotated ? [TABLE.w - x, TABLE.h - y] : [x, y]
  }

  return {draw, toWorld, clearTrail: () => (trail.length = 0)}
}
