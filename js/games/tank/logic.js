// 坦克动荡（俯视角迷宫坦克对战）纯逻辑：无 DOM / 网络依赖
// 坐标系：迷宫有多少格，舞台就多宽多高（1 格 = 1 个单位）；x 向右、y 向下，角度 0 朝右、顺时针为正。
// 房主权威：房主跑模拟，客人只发输入、收快照。
// 玩法照 4399 上的「坦克动荡」来：随机迷宫、子弹撞墙反弹（最多反弹几次）、会打到自己、击毁对方得分。

export const GRID = {cols: 15, rows: 9}
export const STEP = 1 / 60
export const ROUND_MS = 90000
export const ROLES = ['host', 'guest']

export const TANK = {
  r: 0.34, // 车身半径（格）
  speed: 2.5, // 前进速度（格 / 秒）
  reverse: 1.7, // 倒车速度
  turn: 2.7, // 转向速度（弧度 / 秒）
  fireCd: 0.5, // 开火冷却（秒）
  maxShots: 5 // 场上最多同时有几发自己的炮弹
}

export const BULLET = {
  r: 0.1,
  speed: 6.5,
  bounces: 5, // 反弹超过这么多次就消失
  life: 8 // 最长存活秒数
}

export const EMPTY_INPUT = {up: false, down: false, left: false, right: false, fire: false}

/** 出生点：房主在左、客人在右，左右镜像 */
export const SPAWN = {
  host: {x: 1.5, y: (GRID.rows - 1) / 2 + 0.5, a: 0},
  guest: {x: GRID.cols - 1.5, y: (GRID.rows - 1) / 2 + 0.5, a: Math.PI}
}

/* ---------------- 迷宫 ---------------- */

function mulberry32(seed) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let x = t
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

const idx = (x, y) => y * GRID.cols + x
const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID.cols && y < GRID.rows

/** 这个格子是不是墙（出界也算墙） */
export function isWall(walls, x, y) {
  if (!inGrid(x, y)) return true
  return walls[idx(x, y)] === 1
}

/** 圆（坦克 / 炮弹）是否和某面墙相交 */
export function blocked(walls, x, y, r) {
  const x0 = Math.floor(x - r)
  const x1 = Math.floor(x + r)
  const y0 = Math.floor(y - r)
  const y1 = Math.floor(y + r)
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      if (!isWall(walls, cx, cy)) continue
      const nx = Math.max(cx, Math.min(x, cx + 1))
      const ny = Math.max(cy, Math.min(y, cy + 1))
      const dx = x - nx
      const dy = y - ny
      if (dx * dx + dy * dy < r * r) return true
    }
  }
  return false
}

function flood(walls, fromX, fromY) {
  const seen = new Array(GRID.cols * GRID.rows).fill(false)
  if (isWall(walls, fromX, fromY)) return seen
  const queue = [[fromX, fromY]]
  seen[idx(fromX, fromY)] = true
  while (queue.length) {
    const [x, y] = queue.shift()
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx
      const ny = y + dy
      if (isWall(walls, nx, ny) || seen[idx(nx, ny)]) continue
      seen[idx(nx, ny)] = true
      queue.push([nx, ny])
    }
  }
  return seen
}

/**
 * 按种子生成一张左右对称的迷宫：外圈是墙，中间随机摆墙，再保证所有空地都连得通。
 * 对称是为了公平——两边地形一模一样。
 */
export function buildMaze(seed) {
  const {cols, rows} = GRID
  const rand = mulberry32(seed)
  const walls = new Array(cols * rows).fill(0)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) walls[idx(x, y)] = 1
    }
  }
  const half = Math.ceil(cols / 2)
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < half; x++) {
      const wall = rand() < 0.26 ? 1 : 0
      walls[idx(x, y)] = wall
      walls[idx(cols - 1 - x, y)] = wall
    }
  }
  // 出生点周围清空（左右一起清，保持对称）
  for (const spawn of [SPAWN.host, SPAWN.guest]) {
    const cx = Math.floor(spawn.x)
    const cy = Math.floor(spawn.y)
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx
        const y = cy + dy
        if (x > 0 && y > 0 && x < cols - 1 && y < rows - 1) walls[idx(x, y)] = 0
      }
    }
  }
  // 有空地被墙封死就凿开一面，直到全部连通
  const start = [Math.floor(SPAWN.host.x), Math.floor(SPAWN.host.y)]
  for (let guard = 0; guard < 400; guard++) {
    const reach = flood(walls, start[0], start[1])
    let carved = false
    for (let y = 1; y < rows - 1 && !carved; y++) {
      for (let x = 1; x < cols - 1 && !carved; x++) {
        if (walls[idx(x, y)] !== 1) continue
        const around = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
        const touchesReach = around.some(([a, b]) => inGrid(a, b) && !isWall(walls, a, b) && reach[idx(a, b)])
        const touchesLost = around.some(([a, b]) => inGrid(a, b) && !isWall(walls, a, b) && !reach[idx(a, b)])
        if (!touchesReach || !touchesLost) continue
        walls[idx(x, y)] = 0
        walls[idx(cols - 1 - x, y)] = 0
        carved = true
      }
    }
    if (!carved) break
  }
  return walls
}

/** 从 (fromX, fromY) 到 (toX, toY) 有没有直线视线（只用来判断能不能直接瞄） */
export function lineOfSight(walls, fromX, fromY, toX, toY) {
  const dx = toX - fromX
  const dy = toY - fromY
  const dist = Math.hypot(dx, dy)
  const steps = Math.max(1, Math.ceil(dist / 0.2))
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (isWall(walls, Math.floor(fromX + dx * t), Math.floor(fromY + dy * t))) return false
  }
  return true
}

/* ---------------- 状态 ---------------- */

function makeTank(role) {
  const spawn = SPAWN[role]
  return {x: spawn.x, y: spawn.y, a: spawn.a, cd: 0, shots: 0, alive: true}
}

/** 新开一回合。seed 决定迷宫；同一个 seed 生成的迷宫永远一样 */
export function createTank(seed = 1) {
  return {
    t: 'tank',
    seed: seed >>> 0,
    walls: buildMaze(seed),
    tanks: {host: makeTank('host'), guest: makeTank('guest')},
    bullets: [],
    shotSeq: 0,
    time: ROUND_MS,
    winner: null,
    reason: '',
    tick: 0
  }
}

/** 记下某个人的输入：前进 / 倒车 / 左转 / 右转 / 开火（都是「按住了没有」） */
export function setInput(fight, role, input) {
  const tank = fight?.tanks?.[role]
  if (!tank || !input) return false
  fight.input = fight.input || {}
  fight.input[role] = {
    up: Boolean(input.up),
    down: Boolean(input.down),
    left: Boolean(input.left),
    right: Boolean(input.right),
    fire: Boolean(input.fire)
  }
  return true
}

function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

/**
 * 推进一帧。返回事件数组：
 *   'fire:角色' | 'bounce' | 'boom:被打中的角色' | 'over:胜者'
 */
export function step(fight, dt = STEP) {
  const events = []
  if (!fight || fight.winner) return events
  const {walls} = fight
  const inputs = fight.input || {}

  // 坦克：先转向，再前进 / 倒车；撞墙就停住，撞到对方也停住
  for (const role of ROLES) {
    const tank = fight.tanks[role]
    if (!tank.alive) continue
    const other = fight.tanks[role === 'host' ? 'guest' : 'host']
    const input = inputs[role] || EMPTY_INPUT
    if (tank.cd > 0) tank.cd = Math.max(0, tank.cd - dt)

    const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    tank.a = (tank.a + turn * TANK.turn * dt) % (Math.PI * 2)
    if (tank.a < 0) tank.a += Math.PI * 2

    const move = (input.up ? 1 : 0) - (input.down ? 1 : 0)
    if (move !== 0) {
      const v = (move > 0 ? TANK.speed : TANK.reverse) * move * dt
      const nx = tank.x + Math.cos(tank.a) * v
      const ny = tank.y + Math.sin(tank.a) * v
      const hitsOther = (x, y) => other.alive && Math.hypot(x - other.x, y - other.y) < TANK.r * 2
      if (!blocked(walls, nx, tank.y, TANK.r) && !hitsOther(nx, tank.y)) tank.x = nx
      if (!blocked(walls, tank.x, ny, TANK.r) && !hitsOther(tank.x, ny)) tank.y = ny
    }

    if (input.fire && tank.cd <= 0 && tank.shots < TANK.maxShots) {
      tank.cd = TANK.fireCd
      tank.shots += 1
      fight.shotSeq += 1
      fight.bullets.push({
        id: fight.shotSeq,
        owner: role,
        x: tank.x + Math.cos(tank.a) * (TANK.r + BULLET.r + 0.04),
        y: tank.y + Math.sin(tank.a) * (TANK.r + BULLET.r + 0.04),
        vx: Math.cos(tank.a) * BULLET.speed,
        vy: Math.sin(tank.a) * BULLET.speed,
        bounces: 0,
        life: BULLET.life
      })
      events.push('fire:' + role)
    }
  }

  // 炮弹：撞墙反弹，反弹次数用完就消失；会打到自己（至少弹过一次之后）
  for (const bullet of fight.bullets) {
    bullet.life -= dt
    let nx = bullet.x + bullet.vx * dt
    if (blocked(walls, nx, bullet.y, BULLET.r)) {
      bullet.vx = -bullet.vx
      bullet.bounces += 1
      nx = bullet.x
      events.push('bounce')
    }
    bullet.x = nx
    let ny = bullet.y + bullet.vy * dt
    if (blocked(walls, bullet.x, ny, BULLET.r)) {
      bullet.vy = -bullet.vy
      bullet.bounces += 1
      ny = bullet.y
      events.push('bounce')
    }
    bullet.y = ny
    if (bullet.bounces > BULLET.bounces || bullet.life <= 0) {
      bullet.life = 0
      continue
    }
    for (const role of ROLES) {
      const tank = fight.tanks[role]
      if (!tank.alive) continue
      if (role === bullet.owner && bullet.bounces === 0) continue
      if (Math.hypot(bullet.x - tank.x, bullet.y - tank.y) >= TANK.r + BULLET.r) continue
      tank.alive = false
      bullet.life = 0
      events.push('boom:' + role)
      fight.winner = role === 'host' ? 'guest' : 'host'
      fight.reason = 'ko'
      events.push('over:' + fight.winner)
      break
    }
  }
  const before = fight.bullets.length
  fight.bullets = fight.bullets.filter((bullet) => bullet.life > 0)
  if (fight.bullets.length !== before) {
    for (const role of ROLES) {
      const tank = fight.tanks[role]
      tank.shots = fight.bullets.filter((bullet) => bullet.owner === role).length
    }
  }
  if (fight.winner) return events

  fight.tick += 1
  fight.time -= dt * 1000
  if (fight.time <= 0) {
    fight.time = 0
    fight.reason = 'time'
    fight.winner = 'draw'
    events.push('over:draw')
  }
  return events
}

/** 结算文案 */
export function noteFor(fight) {
  if (!fight || !fight.winner) return ''
  if (fight.reason === 'time') return '时间到，谁也没打中谁'
  const loser = fight.winner === 'host' ? 'guest' : 'host'
  return `${loser === 'host' ? '蓝方' : '橙方'}被击毁`
}

const r2 = (value) => Math.round(value * 100) / 100

function packTank(tank) {
  return [r2(tank.x), r2(tank.y), r2(tank.a), tank.alive ? 1 : 0, Math.round(tank.cd * 100) / 100]
}

/** 房主发给客人的状态快照（迷宫只发种子，两边各自生成） */
export function snapshotOf(fight) {
  return {
    n: fight.tick,
    ms: Math.round(fight.time),
    o: fight.winner,
    r: fight.reason,
    s: fight.seed,
    h: packTank(fight.tanks.host),
    g: packTank(fight.tanks.guest),
    b: fight.bullets.map((bullet) => [bullet.id, r2(bullet.x), r2(bullet.y), r2(bullet.vx), r2(bullet.vy), bullet.bounces, bullet.owner === 'host' ? 0 : 1])
  }
}

/** 把快照还原成和模拟器一样的结构（客人只画不改） */
export function parseSnapshot(data) {
  if (!data || !Array.isArray(data.h) || !Array.isArray(data.g)) return null
  const tank = (p) => ({
    x: Number(p[0]) || 0,
    y: Number(p[1]) || 0,
    a: Number(p[2]) || 0,
    alive: p[3] !== 0,
    cd: Number(p[4]) || 0,
    shots: 0
  })
  const bullets = Array.isArray(data.b)
    ? data.b
        .filter((b) => Array.isArray(b) && b.length >= 7)
        .map((b) => ({
          id: Number(b[0]) || 0,
          x: Number(b[1]) || 0,
          y: Number(b[2]) || 0,
          vx: Number(b[3]) || 0,
          vy: Number(b[4]) || 0,
          bounces: Number(b[5]) || 0,
          owner: b[6] === 1 ? 'guest' : 'host',
          life: 1
        }))
    : []
  const seed = Number(data.s) || 1
  return {
    t: 'tank',
    seed,
    walls: buildMaze(seed),
    tanks: {host: tank(data.h), guest: tank(data.g)},
    bullets,
    shotSeq: 0,
    time: Number(data.ms) || 0,
    winner: data.o || null,
    reason: data.r || '',
    tick: Number(data.n) || 0
  }
}

export {angleDelta, idx}
