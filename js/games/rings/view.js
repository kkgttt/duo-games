import {fitCanvas} from '../../core/gamekit.js'
import {TARGETS, RADII, landing} from './logic.js'

// 同一个投掷坐标系绘制目标、准星和落点，转屏后按可用空间等比重画。
export function drawLane(canvas, state, angle, power, mine, feedback) {
  const {ctx, w, h} = fitCanvas(canvas)
  const scale = Math.min(w / 1.55, h / 1.29)
  const ox = w / 2,
    oy = h / 2 + 0.51 * scale
  const x = v => ox + v * scale,
    y = v => oy - v * scale
  ctx.fillStyle = '#efe0bd'
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.strokeStyle = '#cab995'
  ctx.lineWidth = 1
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath()
    ctx.moveTo(x(i / 8), y(-0.1))
    ctx.lineTo(x(i / 8), y(1.15))
    ctx.stroke()
  }
  for (let i = 0; i <= 9; i++) {
    ctx.beginPath()
    ctx.moveTo(x(-0.75), y(i / 8))
    ctx.lineTo(x(0.75), y(i / 8))
    ctx.stroke()
  }
  const targetId = feedback ? feedback.shot.target : Math.min(4, Math.floor((state?.seq || 0) / 2))
  const target = TARGETS[targetId]
  function circle(at, radius, fill, stroke) {
    ctx.beginPath()
    ctx.arc(x(at.x), y(at.y), radius * scale, 0, Math.PI * 2)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = Math.max(1.3, scale * 0.012)
      ctx.stroke()
    }
  }
  for (let k = 2; k >= 0; k--) circle(target, RADII[k], ['#e78b56', '#f5cc7b', '#93b5a1'][k], '#45584a')
  // 木钉和投掷线让玩家能看清目标的中心与出手位置。
  circle(target, 0.032, '#485843')
  ctx.fillStyle = '#a66037'
  ctx.fillRect(x(target.x) - scale * 0.014, y(target.y) - scale * 0.08, scale * 0.028, scale * 0.08)
  circle({x: target.x, y: target.y + 0.08}, 0.017, '#ffe3a1', '#795c3d')
  ctx.strokeStyle = '#596b54'
  ctx.lineWidth = Math.max(1, scale * 0.008)
  ctx.beginPath()
  ctx.moveTo(x(-0.28), y(-0.035))
  ctx.lineTo(x(0.28), y(-0.035))
  ctx.stroke()
  const origin = {x: 0, y: 0}
  if (mine && !feedback) {
    const far = landing(angle, power == null ? 1 : power)
    ctx.beginPath()
    ctx.setLineDash([5, 6])
    ctx.moveTo(ox, oy)
    ctx.lineTo(x(far.x), y(far.y))
    ctx.strokeStyle = '#5b6c50'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.setLineDash([])
    if (power != null) circle(far, 0.035, null, '#bd5734')
  }
  circle(origin, 0.055, null, '#b95433')
  circle(origin, 0.034, null, '#edd099')
  const last = feedback?.shot || state?.shots[state.shots.length - 1]
  if (last && last.target === targetId) {
    const t = feedback ? Math.min(1, (performance.now() - feedback.at) / 450) : 1
    const point = {x: last.x * t, y: last.y * t + Math.sin(Math.PI * t) * 0.17}
    circle(point, 0.058, null, last.role === 'host' ? '#c24f2e' : '#294e83')
    circle(point, 0.046, null, '#ffe9b9')
  }
  ctx.restore()
}
