// 坦克动荡的人机：纯逻辑的「这一步怎么开」+ 一个按节奏出手的薄外壳
import {EMPTY_INPUT, TANK, GRID, isWall, lineOfSight, angleDelta} from './logic.js'

/** 广度优先找一条从自己格子到目标格子的路（走空地），返回格子列表；走不通返回 null */
export function findPath(walls, fromX, fromY, toX, toY) {
  const {cols, rows} = GRID
  if (isWall(walls, fromX, fromY) || isWall(walls, toX, toY)) return null
  const key = (x, y) => y * cols + x
  const prev = new Map()
  const queue = [[fromX, fromY]]
  prev.set(key(fromX, fromY), null)
  while (queue.length) {
    const [x, y] = queue.shift()
    if (x === toX && y === toY) {
      const path = []
      let cur = [x, y]
      while (cur) {
        path.unshift(cur)
        cur = prev.get(key(cur[0], cur[1]))
      }
      return path
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      if (isWall(walls, nx, ny) || prev.has(key(nx, ny))) continue
      prev.set(key(nx, ny), [x, y])
      queue.push([nx, ny])
    }
  }
  return null
}

/** 有没有炮弹正朝我飞过来，而且已经很近了 */
function incoming(fight, me, role) {
  for (const bullet of fight.bullets || []) {
    const dx = me.x - bullet.x
    const dy = me.y - bullet.y
    const dist = Math.hypot(dx, dy)
    if (dist > 2.2) continue
    if (dx * bullet.vx + dy * bullet.vy <= 0) continue
    return bullet
  }
  return null
}

/**
 * 人机这一步的输入。level: 'normal' | 'hard'
 * - 有炮弹逼近：倒车躲
 * - 看得见对手：对准了再开火，太近就退
 * - 看不见：沿最短路绕过去，路上偶尔打一枪（打墙反弹碰运气）
 */
export function planTankInput(fight, role, level = 'normal', rng = Math.random) {
  const plan = {...EMPTY_INPUT}
  const me = fight?.tanks?.[role]
  const other = fight?.tanks?.[role === 'host' ? 'guest' : 'host']
  if (!me || !other || fight.winner || !me.alive || !other.alive) return plan
  const walls = fight.walls
  const hard = level === 'hard'

  const threat = incoming(fight, me, role)
  if (threat) {
    // 倒车 + 稍微偏一点方向，别原地挨打
    plan.down = true
    const away = angleDelta(me.a, Math.atan2(me.y - threat.y, me.x - threat.x))
    if (away > 0.3) plan.left = true
    else if (away < -0.3) plan.right = true
    return plan
  }

  const dx = other.x - me.x
  const dy = other.y - me.y
  const dist = Math.hypot(dx, dy)
  const sees = lineOfSight(walls, me.x, me.y, other.x, other.y)
  const noise = hard ? 0.12 : 0.45

  let aim = Math.atan2(dy, dx)
  let drive = true
  if (!sees) {
    const path = findPath(walls, Math.floor(me.x), Math.floor(me.y), Math.floor(other.x), Math.floor(other.y))
    if (path && path.length > 1) {
      const next = path[1]
      aim = Math.atan2(next[1] + 0.5 - me.y, next[0] + 0.5 - me.x)
    }
  } else if (dist < 1.7) {
    drive = false
    plan.down = true
  }

  const delta = angleDelta(me.a, aim + (rng() - 0.5) * noise)
  if (delta > 0.08) plan.right = true
  else if (delta < -0.08) plan.left = true
  else if (drive) plan.up = true

  // 开火：看得见且对得准就打；看不见时偶尔打一枪，让子弹在迷宫里弹
  const aligned = Math.abs(delta) < (hard ? 0.16 : 0.3)
  if (sees && aligned && rng() < (hard ? 0.9 : 0.55)) plan.fire = true
  else if (!sees && aligned && rng() < (hard ? 0.22 : 0.1)) plan.fire = true
  return plan
}

/**
 * 人机外壳：每隔一小段时间想一次。动作走和真实客人一样的入口（tankin）。
 */
export function createTankBot({ctx, fight, level = 'normal'}) {
  const thinkMs = level === 'hard' ? 110 : 240
  let nextThink = 0
  let release = false

  return {
    update() {
      if (!ctx.live() || fight.winner) return
      const now = performance.now()
      if (now < nextThink) return
      nextThink = now + thinkMs
      const plan = planTankInput(fight, 'guest', level)
      if (release) {
        // 上一拍按下了开火键，这一拍先松开（开火看的是按住的状态，冷却到了才出）
        plan.fire = false
        release = false
      } else if (plan.fire) {
        release = true
      }
      ctx.botSend('tankin', plan)
    },

    onAction() {},

    destroy() {}
  }
}

export {TANK}
