import {fitCanvas} from '../../core/gamekit.js'
import {courseFor, landing, roleAt} from './logic.js'
import {drawCourse} from './course-art.js'

export const FLIGHT_MS = 420
export const REPLAY_MS = 800

// 以每次房主确认的落点为终点。屏幕朝上是正 y 方向，离地高度单独计算。
export function ringPose(shot, age, reduced = false) {
  if (reduced) return {x: shot.x, y: shot.y, lift: 0, spin: 0}
  const t = Math.max(0, Math.min(1, age / FLIGHT_MS))
  const rebound = Math.max(0, Math.min(1, (age - FLIGHT_MS) / 165))
  const lift = 0.64 * t * (1 - t) + 0.13 * rebound * (1 - rebound)
  return {x: shot.x * t, y: shot.y * t, lift, spin: Math.PI * (3.75 * t + 0.25 * rebound)}
}

export function targetIndex(state, feedback) {
  if (feedback) return feedback.shot.target
  return Math.min(courseFor(state.variant).targets.length - 1, Math.floor(state.seq / 2))
}

function woodRing(ctx, x, y, radius, spin, lift, role) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(0.4 * Math.sin(spin) * Math.min(1, lift * 14))
  ctx.scale(1, 1 - 0.42 * Math.abs(Math.sin(spin * 0.5)))
  ctx.rotate(spin)
  function arc(r, width, color, from = 0, to = Math.PI * 2) {
    ctx.beginPath()
    ctx.arc(0, 0, r, from, to)
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1, width)
    ctx.stroke()
  }
  arc(radius, radius * 0.49, '#553321')
  arc(radius, radius * 0.34, '#c47636')
  arc(radius * 1.08, radius * 0.12, '#f5c577')
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3
    arc(radius, radius * 0.47, role === 'host' ? '#bc3c28' : '#244c7b', a, a + 0.48)
    arc(radius, radius * 0.47, '#fff3c8', a + 0.09, a + 0.16)
  }
  ctx.restore()
}

function markScore(ctx, layout, shot, x, y, elapsed, reduced) {
  const {scale, w, h} = layout
  const t = Math.min(1, elapsed / (REPLAY_MS - FLIGHT_MS))
  ctx.save()
  if (shot.points && !reduced) {
    ctx.beginPath()
    ctx.arc(x, y, (0.07 + t * 0.17) * scale, 0, Math.PI * 2)
    ctx.lineWidth = 2.8 * (1 - t)
    ctx.strokeStyle = '#fff0a7'
    ctx.stroke()
  }
  const size = Math.max(16, Math.min(30, 0.115 * scale))
  const label = shot.points ? '+' + shot.points : '偏了'
  ctx.font = '900 ' + size + 'px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = '#fff4d6'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.fillStyle = shot.points ? '#86401f' : '#634c40'
  ctx.globalAlpha = reduced ? 1 : Math.min(1, (1 - t) * 5)
  const tx = Math.max(size, Math.min(w - size, x))
  const ty = Math.max(size, Math.min(h - size, y - scale * 0.13 - (reduced ? 0 : t * size)))
  ctx.strokeText(label, tx, ty)
  ctx.fillText(label, tx, ty)
  ctx.restore()
}

export function createLane(canvas, background) {
  let layout = null
  let lastTarget = null
  let idle = false

  function resize() {
    const {w, h, ctx} = fitCanvas(canvas)
    const ground = fitCanvas(background).ctx
    const scale = Math.min(w / 1.45, h / 1.36)
    layout = {ctx, ground, scale, w, h, ox: w / 2, oy: h / 2 + 0.51 * scale}
    lastTarget = null
    idle = false
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
  observer?.observe(canvas)
  window.addEventListener('resize', resize)
  resize()

  function draw(state, aim, power, mine, feedback, age, reduced) {
    if (!state) return
    const {ctx, ground, w, h, ox, oy, scale} = layout
    const target = courseFor(state.variant).targets[targetIndex(state, feedback)]
    const still = !mine && !feedback
    if (target !== lastTarget) {
      drawCourse(ground, layout, state.variant, target)
      lastTarget = target
    } else if (still && idle) return
    idle = still
    ctx.clearRect(0, 0, w, h)
    const x = v => ox + v * scale
    const y = v => oy - v * scale
    if (mine && !feedback) {
      const far = landing(aim, power ?? 1)
      ctx.save()
      ctx.beginPath()
      ctx.setLineDash([5, 5])
      ctx.moveTo(ox, oy)
      ctx.lineTo(x(far.x), y(far.y))
      ctx.strokeStyle = '#323f36'
      ctx.lineWidth = 2
      ctx.stroke()
      if (power != null) {
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.arc(x(far.x), y(far.y), 0.045 * scale, 0, Math.PI * 2)
        ctx.strokeStyle = '#823d26'
        ctx.stroke()
      }
      ctx.restore()
    }
    const latest = feedback?.shot || state.shots[state.shots.length - 1]
    if (latest && latest.target === targetIndex(state, feedback)) {
      const pose = ringPose(latest, feedback ? age : REPLAY_MS, reduced)
      const radius = scale * 0.061
      ctx.beginPath()
      ctx.ellipse(x(pose.x), y(pose.y) + 3, radius, radius * 0.8, 0, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(69, 41, 23, ' + (0.34 - pose.lift) + ')'
      ctx.lineWidth = radius * 0.55
      ctx.stroke()
      woodRing(ctx, x(pose.x), y(pose.y + pose.lift), radius, pose.spin, pose.lift, latest.role)
      if (feedback && (age >= FLIGHT_MS || reduced)) {
        markScore(ctx, layout, latest, x(latest.x), y(latest.y), Math.max(0, age - FLIGHT_MS), reduced)
      }
    }
    if (!feedback && !state.winner) woodRing(ctx, ox, oy, scale * 0.06, 0, 0, roleAt(state.seq))
  }

  function impact(shot, fx) {
    const rect = canvas.getBoundingClientRect()
    const {ox, oy, scale} = layout
    const x = rect.left + ox + scale * shot.x
    const y = rect.top + oy - scale * shot.y
    fx.burst(x, y, shot.points ? '#ffd875' : '#a66337', shot.points ? 9 : 4, shot.points ? 'spark' : 'wood')
  }

  return {
    draw,
    impact,
    destroy() {
      observer?.disconnect()
      window.removeEventListener('resize', resize)
    }
  }
}
