// 桌面冰球纯物理（无 DOM / 网络依赖）
// 坐标系：宽 100 × 高 170。y=0 是客人的球门（上方），y=h 是房主的球门（下方）。
export const TABLE = {
  w: 100,
  h: 170,
  goalW: 36,
  puckR: 4.2,
  paddleR: 8.5,
  maxSpeed: 170,
  maxPaddleSpeed: 220,
  friction: 0.996
}

export const WIN_SCORE = 7
export const STEP = 1 / 60

export function createSim() {
  return {
    puck: {x: TABLE.w / 2, y: TABLE.h / 2, vx: 0, vy: 0},
    paddles: {
      host: {x: TABLE.w / 2, y: TABLE.h - 22, vx: 0, vy: 0},
      guest: {x: TABLE.w / 2, y: 22, vx: 0, vy: 0}
    },
    score: {host: 0, guest: 0},
    pause: 0.8
  }
}

export function resetPuck(sim, direction = 0) {
  sim.puck = {
    x: TABLE.w / 2,
    y: TABLE.h / 2,
    vx: (Math.random() - 0.5) * 30,
    vy: direction * 45
  }
  sim.pause = 0.9
}

/** 把球拍限制在自己半场 */
export function clampPaddle(role, x, y) {
  const {w, h, paddleR} = TABLE
  const cx = Math.min(w - paddleR, Math.max(paddleR, x))
  if (role === 'host') {
    return {x: cx, y: Math.min(h - paddleR, Math.max(h / 2 + paddleR, y))}
  }
  return {x: cx, y: Math.min(h / 2 - paddleR, Math.max(paddleR, y))}
}

export function setPaddle(sim, role, x, y, dt = STEP) {
  const pad = sim.paddles[role]
  const next = clampPaddle(role, x, y)
  const vx = (next.x - pad.x) / dt
  const vy = (next.y - pad.y) / dt
  const speed = Math.hypot(vx, vy)
  const limit = TABLE.maxPaddleSpeed
  const scale = speed > limit ? limit / speed : 1
  pad.vx = vx * scale
  pad.vy = vy * scale
  pad.x = next.x
  pad.y = next.y
  return pad
}

/**
 * 推进一帧。返回事件数组：
 *   'wall' | 'hit' | 'goal:host' | 'goal:guest'
 */
export function step(sim, dt = STEP) {
  const events = []
  const {w, h, goalW, puckR, paddleR, maxSpeed, friction} = TABLE

  for (const role of ['host', 'guest']) {
    const pad = sim.paddles[role]
    pad.vx *= 0.86
    pad.vy *= 0.86
  }

  if (sim.pause > 0) {
    sim.pause = Math.max(0, sim.pause - dt)
    // 第一球也要发出来，避免两边都在等球、练习陪练始终守门。
    if (!sim.pause && !sim.puck.vx && !sim.puck.vy) {
      sim.puck.vx = (Math.random() - 0.5) * 30
      sim.puck.vy = Math.random() < 0.5 ? 45 : -45
    }
    return events
  }

  const p = sim.puck
  p.x += p.vx * dt
  p.y += p.vy * dt
  p.vx *= friction
  p.vy *= friction

  if (p.x < puckR) {
    p.x = puckR
    p.vx = Math.abs(p.vx)
    events.push('wall')
  } else if (p.x > w - puckR) {
    p.x = w - puckR
    p.vx = -Math.abs(p.vx)
    events.push('wall')
  }

  const inGoal = Math.abs(p.x - w / 2) < goalW / 2 - puckR * 0.4
  if (p.y < puckR) {
    if (inGoal) {
      sim.landing = {x: p.x, y: p.y}
      sim.score.host += 1
      events.push('goal:host')
      resetPuck(sim, -1)
      return events
    }
    p.y = puckR
    p.vy = Math.abs(p.vy)
    events.push('wall')
  } else if (p.y > h - puckR) {
    if (inGoal) {
      sim.landing = {x: p.x, y: p.y}
      sim.score.guest += 1
      events.push('goal:guest')
      resetPuck(sim, 1)
      return events
    }
    p.y = h - puckR
    p.vy = -Math.abs(p.vy)
    events.push('wall')
  }

  for (const role of ['host', 'guest']) {
    const pad = sim.paddles[role]
    const dx = p.x - pad.x
    const dy = p.y - pad.y
    const dist = Math.hypot(dx, dy)
    const min = puckR + paddleR
    if (dist >= min || dist < 1e-4) continue
    const nx = dx / dist
    const ny = dy / dist
    p.x = pad.x + nx * min
    p.y = pad.y + ny * min
    const rel = (p.vx - pad.vx) * nx + (p.vy - pad.vy) * ny
    if (rel < 0) {
      p.vx -= 2 * rel * nx
      p.vy -= 2 * rel * ny
    }
    p.vx += pad.vx * 0.45
    p.vy += pad.vy * 0.45
    const speed = Math.hypot(p.vx, p.vy)
    if (speed > maxSpeed) {
      p.vx *= maxSpeed / speed
      p.vy *= maxSpeed / speed
    }
    events.push('hit')
  }

  return events
}

export function snapshotOf(sim) {
  const {x, y, vx, vy} = sim.puck
  return {x, y, vx, vy, p: sim.pause > 0 ? 1 : 0}
}

/** 两边按同一次比分变化播进球。初始同步、重复状态、回房追分不重播。 */
export function scorerOf(before, after) {
  if (!before || !after) return null
  const host = after.host - before.host
  const guest = after.guest - before.guest
  if (host === 1 && guest === 0) return 'host'
  if (guest === 1 && host === 0) return 'guest'
  return null
}

export const QUICK_MS = 90000

/** 只在双方均支持新版时启用限时快赛，旧客户端始终沿用七分制。 */
export function matchRules(room) {
  const quick = room?.features === 3 && room.variant === 1
  return {target: quick ? 3 : WIN_SCORE, deadline: quick ? room.startedAt + QUICK_MS : 0}
}

export function matchResult({target, deadline}, score, now) {
  if (score.host >= target) return 'host'
  if (score.guest >= target) return 'guest'
  if (!deadline || now < deadline) return null
  if (score.host === score.guest) return 'draw'
  return score.host > score.guest ? 'host' : 'guest'
}
