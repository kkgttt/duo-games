// 贪吃蛇对战纯逻辑（无 DOM / 网络依赖）
// 坐标系：COLS × ROWS 的格子，x 向右、y 向下。两条蛇共用一张地图：
// 房主从左边出发往右走，客人从右边出发往左走。撞墙、撞自己、撞对方都算输。
// 模拟由房主权威推进（固定步长），客人只发方向。

export const COLS = 21
export const ROWS = 21
export const START_LEN = 3
export const FOOD_COUNT = 2
export const TICK_MS = 170 // 每走一格的间隔
export const MIN_TICK_MS = 100 // 吃得越多走得越快，但不会快过这个值
export const SPEEDUP_MS = 4 // 每吃一个食物加快多少
export const ROUND_MS = 90000 // 一局最长 90 秒，到时比谁长

export const ROLES = ['host', 'guest']

export const DIRS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0]
}

export const OPPOSITE = {up: 'down', down: 'up', left: 'right', right: 'left'}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS
}

function makeSnake(cells, dir) {
  return {cells, dir, queue: [], alive: true, score: 0, crash: null}
}

/** 新开一局。rng 可注入，方便单测里固定结果 */
export function createSim({rng = Math.random} = {}) {
  const mid = Math.floor(ROWS / 2)
  const sim = {
    snakes: {
      host: makeSnake(
        Array.from({length: START_LEN}, (_, i) => [3 - i, mid + 4]),
        'right'
      ),
      guest: makeSnake(
        Array.from({length: START_LEN}, (_, i) => [COLS - 4 + i, mid - 4]),
        'left'
      )
    },
    foods: [],
    tick: 0,
    elapsed: 0,
    tickMs: TICK_MS,
    over: null,
    reason: '',
    rng
  }
  // 两条起跑线错开。第一对果子与出生点中心对称，离直线路径一至三格。
  const x = 6 + Math.floor(rng() * 5)
  const y = mid + 1 + Math.floor(rng() * 3)
  sim.foods.push([x, y], [COLS - 1 - x, ROWS - 1 - y])
  return sim
}

/** 这个格子现在是不是空的（在地图内、没被蛇占、也没有食物） */
export function isFree(sim, x, y) {
  if (!inBounds(x, y)) return false
  for (const role of ROLES) {
    for (const [cx, cy] of sim.snakes[role].cells) {
      if (cx === x && cy === y) return false
    }
  }
  for (const [fx, fy] of sim.foods) {
    if (fx === x && fy === y) return false
  }
  return true
}

/** 随机找一个空格放食物；地图满了返回 null */
export function spawnFood(sim) {
  const free = []
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (isFree(sim, x, y)) free.push([x, y])
    }
  }
  if (!free.length) return null
  const cell = free[Math.min(free.length - 1, Math.floor(sim.rng() * free.length))]
  sim.foods.push(cell)
  return cell
}

/**
 * 记一次转向。同一时间最多排两步（连按两下可以拐两个弯），
 * 不能原地掉头、不能连按同一个方向。对局结束后不再接受。
 */
export function turn(sim, role, dir) {
  const snake = sim.snakes[role]
  if (!snake || !DIRS[dir] || sim.over || !snake.alive) return false
  const last = snake.queue.length ? snake.queue[snake.queue.length - 1] : snake.dir
  if (dir === last || dir === OPPOSITE[last]) return false
  if (snake.queue.length >= 2) return false
  snake.queue.push(dir)
  return true
}

/**
 * 推进一格。两条蛇同时走：先各自算出下一个头，再统一判撞，最后一起移动。
 * 返回事件数组：
 *   'eat:host' | 'eat:guest' | 'die:host' | 'die:guest' | 'over:host' | 'over:guest' | 'over:draw'
 */
export function step(sim, dt = sim.tickMs) {
  const events = []
  if (sim.over) return events

  const next = {}
  const body = {}
  const ate = {}
  for (const role of ROLES) {
    const snake = sim.snakes[role]
    if (snake.queue.length) snake.dir = snake.queue.shift()
    const [dx, dy] = DIRS[snake.dir]
    const head = snake.cells[0]
    const cell = [head[0] + dx, head[1] + dy]
    next[role] = cell
    ate[role] = sim.foods.some(([fx, fy]) => fx === cell[0] && fy === cell[1])
    // 不吃食物时尾巴会让出一格，所以撞自己尾巴是安全的
    body[role] = ate[role] ? snake.cells : snake.cells.slice(0, -1)
  }

  const dead = {}
  for (const role of ROLES) {
    const [x, y] = next[role]
    let hit = !inBounds(x, y)
    for (const other of ROLES) {
      if (hit) break
      for (const [cx, cy] of body[other]) {
        if (cx === x && cy === y) {
          hit = true
          break
        }
      }
    }
    dead[role] = hit
  }
  // 两颗头撞进同一格
  if (next.host[0] === next.guest[0] && next.host[1] === next.guest[1]) {
    dead.host = true
    dead.guest = true
  }

  if (dead.host || dead.guest) {
    for (const role of ROLES) {
      if (!dead[role]) continue
      const snake = sim.snakes[role]
      snake.alive = false
      snake.crash = next[role]
      events.push('die:' + role)
    }
    sim.over = dead.host && dead.guest ? 'draw' : dead.host ? 'guest' : 'host'
    sim.reason = 'crash'
    events.push('over:' + sim.over)
    return events
  }

  for (const role of ROLES) {
    const snake = sim.snakes[role]
    const [x, y] = next[role]
    snake.cells.unshift([x, y])
    if (ate[role]) {
      snake.score += 1
      sim.foods = sim.foods.filter(([fx, fy]) => !(fx === x && fy === y))
      events.push('eat:' + role)
    } else {
      snake.cells.pop()
    }
  }
  while (sim.foods.length < FOOD_COUNT) {
    if (!spawnFood(sim)) break
  }

  sim.tick += 1
  sim.elapsed += dt
  const eaten = sim.snakes.host.score + sim.snakes.guest.score
  sim.tickMs = Math.max(MIN_TICK_MS, TICK_MS - eaten * SPEEDUP_MS)

  if (sim.elapsed >= ROUND_MS) {
    const a = sim.snakes.host.cells.length
    const b = sim.snakes.guest.cells.length
    sim.over = a === b ? 'draw' : a > b ? 'host' : 'guest'
    sim.reason = 'time'
    events.push('over:' + sim.over)
  }
  return events
}

function flatten(cells) {
  const out = []
  for (const [x, y] of cells) out.push(x, y)
  return out
}

function unflatten(list) {
  const cells = []
  if (!Array.isArray(list)) return cells
  for (let i = 0; i + 1 < list.length; i += 2) cells.push([list[i], list[i + 1]])
  return cells
}

/** 房主发给客人的状态快照（尽量紧凑：蛇身和食物都压成一维数组） */
export function snapshotOf(sim) {
  const snap = {
    n: sim.tick,
    ms: sim.tickMs,
    e: Math.round(sim.elapsed),
    o: sim.over,
    r: sim.reason,
    f: flatten(sim.foods),
    s: {host: flatten(sim.snakes.host.cells), guest: flatten(sim.snakes.guest.cells)},
    d: {host: sim.snakes.host.dir, guest: sim.snakes.guest.dir},
    p: {host: sim.snakes.host.score, guest: sim.snakes.guest.score},
    a: {host: sim.snakes.host.alive ? 1 : 0, guest: sim.snakes.guest.alive ? 1 : 0},
    c: {host: null, guest: null}
  }
  for (const role of ROLES) {
    const crash = sim.snakes[role].crash
    if (crash) snap.c[role] = flatten([crash])
  }
  return snap
}

/** 把快照还原成和模拟器一样的结构（客人只画不改） */
export function parseSnapshot(data) {
  if (!data || !data.s || !data.s.host || !data.s.guest) return null
  const snake = (role) => ({
    cells: unflatten(data.s[role]),
    dir: DIRS[data.d?.[role]] ? data.d[role] : 'right',
    queue: [],
    alive: data.a?.[role] !== 0,
    score: Number(data.p?.[role]) || 0,
    crash: data.c?.[role] ? unflatten(data.c[role])[0] || null : null
  })
  return {
    snakes: {host: snake('host'), guest: snake('guest')},
    foods: unflatten(data.f),
    tick: Number(data.n) || 0,
    elapsed: Number(data.e) || 0,
    tickMs: Number(data.ms) || TICK_MS,
    over: data.o || null,
    reason: data.r || '',
    rng: Math.random
  }
}

/** 撞墙时 tick 不增加，终局仍须接收一次。丢弃迟到和重复的帧。 */
export function acceptSnapshot(current, data) {
  const next = parseSnapshot(data)
  if (!next || current.over || next.tick < current.tick || (next.tick === current.tick && !next.over)) return null
  return next
}
