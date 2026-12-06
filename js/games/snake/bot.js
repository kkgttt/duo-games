// 贪吃蛇人机：纯逻辑的选方向 + 一个「每步想一次」的薄外壳
import {COLS, ROWS, DIRS, OPPOSITE, ROLES, inBounds} from './logic.js'

const key = (x, y) => y * COLS + x

/** 接下来大概率会被占住的格子：两条蛇的身体（尾巴那一格马上会让出来，先不算） */
function blockedCells(sim) {
  const blocked = new Set()
  for (const role of ROLES) {
    const cells = sim.snakes[role].cells
    for (let i = 0; i < cells.length - 1; i++) blocked.add(key(cells[i][0], cells[i][1]))
  }
  return blocked
}

/** 从 (x, y) 出发往外走：到最近食物要几步、能走到多少格 */
function explore(x, y, blocked, foods) {
  const seen = new Set([key(x, y)])
  const queue = [[x, y, 0]]
  let area = 0
  let food = -1
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy, dist] = queue[i]
    area += 1
    if (food < 0 && foods.some(([fx, fy]) => fx === cx && fy === cy)) food = dist
    for (const dir of Object.keys(DIRS)) {
      const nx = cx + DIRS[dir][0]
      const ny = cy + DIRS[dir][1]
      if (!inBounds(nx, ny) || blocked.has(key(nx, ny)) || seen.has(key(nx, ny))) continue
      seen.add(key(nx, ny))
      queue.push([nx, ny, dist + 1])
    }
  }
  return {food, area}
}

function better(a, b) {
  const af = a.food >= 0
  const bf = b.food >= 0
  if (af !== bf) return af
  if (af && a.food !== b.food) return a.food < b.food
  return a.area > b.area
}

/**
 * 人机这一步往哪走。level: 'normal' | 'hard'
 * - 先排除会立刻撞死的方向
 * - 有能走到的食物就去最近的那个；都走不到就往更空的地方钻
 * - 普通档有三成概率不走最优解（偶尔犯傻），困难档每步都选最优
 * 返回方向名；四面都是死路时返回 null（保持原方向）
 */
export function chooseDirection(sim, role, level = 'normal', rng = Math.random) {
  const snake = sim.snakes[role]
  if (!snake || !snake.alive || sim.over || !snake.cells.length) return null
  const blocked = blockedCells(sim)
  const options = []
  for (const dir of Object.keys(DIRS)) {
    if (dir === OPPOSITE[snake.dir]) continue
    const x = snake.cells[0][0] + DIRS[dir][0]
    const y = snake.cells[0][1] + DIRS[dir][1]
    if (!inBounds(x, y) || blocked.has(key(x, y))) continue
    options.push({dir, ...explore(x, y, blocked, sim.foods)})
  }
  if (!options.length) return null

  const mine = snake.cells.length
  const roomy = options.filter((option) => option.area >= mine + 2)
  const pool = roomy.length ? roomy : options
  pool.sort((a, b) => (better(a, b) ? -1 : better(b, a) ? 1 : 0))

  if (level !== 'hard' && pool.length > 1 && rng() < 0.3) {
    return pool[1 + Math.floor(rng() * (pool.length - 1))].dir
  }
  return pool[0].dir
}

/** 人机外壳：房主每推进一步之前想一次方向，走和真实客人一样的动作入口 */
export function createSnakeBot({ctx, sim, level = 'normal'}) {
  let lastTick = -1

  return {
    update() {
      if (!ctx.live() || sim.over) return
      if (sim.tick === lastTick) return
      lastTick = sim.tick
      const dir = chooseDirection(sim, 'guest', level)
      if (dir) ctx.botSend('snakein', {dir})
    },

    onAction() {},

    destroy() {}
  }
}
