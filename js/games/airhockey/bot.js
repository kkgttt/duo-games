// 桌面冰球人机：纯逻辑的球拍目标点 + 一个按速度上限移动的外壳
import {TABLE, clampPaddle} from './logic.js'

/** 把 x 折回球台内（模拟一次左右墙反弹） */
function reflectX(x) {
  const {w, puckR} = TABLE
  const min = puckR
  const max = w - puckR
  const span = max - min
  if (span <= 0) return w / 2
  let v = (x - min) % (span * 2)
  if (v < 0) v += span * 2
  return min + (v > span ? span * 2 - v : v)
}

/**
 * 人机（客人，球门在上方 y 小的一侧）球拍该去哪。
 * - 球朝自己这边来或已经在自己半场：去接，目标点略高于球（把球往下打）
 * - 否则回到防守位，横向跟着球走一半
 */
export function botPaddleTarget({puck, level = 'normal'}) {
  const {w, h, paddleR} = TABLE
  const hitY = Math.min(h / 2 - paddleR, 30)
  let x
  let y
  if (puck.vy < -1 || puck.y < h / 2) {
    const t = puck.vy < -1 ? Math.max(0, (hitY - puck.y) / puck.vy) : 0
    x = reflectX(puck.x + puck.vx * t)
    y = Math.max(paddleR, Math.min(h / 2 - paddleR, puck.y - 5))
  } else {
    x = w / 2 + (puck.x - w / 2) * (level === 'hard' ? 0.6 : 0.4)
    y = 24
  }
  return {x, y}
}

/** 人机外壳：每隔一小段时间重新想一次目标，然后按速度上限把球拍移过去 */
export function createHockeyBot({ctx, sim, level = 'normal'}) {
  const speed = level === 'hard' ? 260 : 150 // 每秒最多移动多少（球台单位）
  const thinkMs = level === 'hard' ? 40 : 140
  const jitter = level === 'hard' ? 0.6 : 5
  let target = {x: sim.paddles.guest.x, y: sim.paddles.guest.y}
  let nextThink = 0

  return {
    /** dt 单位：秒 */
    update(dt) {
      if (!ctx.live()) return
      const now = performance.now()
      if (now >= nextThink) {
        nextThink = now + thinkMs
        const base = botPaddleTarget({puck: sim.puck, level})
        target = {
          x: base.x + (Math.random() - 0.5) * jitter,
          y: base.y + (Math.random() - 0.5) * jitter
        }
      }
      const pad = sim.paddles.guest
      const dx = target.x - pad.x
      const dy = target.y - pad.y
      const dist = Math.hypot(dx, dy)
      if (dist < 0.2) return
      const step = Math.min(dist, speed * dt)
      const next = clampPaddle('guest', pad.x + (dx / dist) * step, pad.y + (dy / dist) * step)
      ctx.botUserState('paddle', {x: next.x, y: next.y})
    },

    onAction() {},

    destroy() {}
  }
}
