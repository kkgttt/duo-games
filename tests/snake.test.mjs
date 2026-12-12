import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COLS,
  ROWS,
  START_LEN,
  FOOD_COUNT,
  TICK_MS,
  MIN_TICK_MS,
  SPEEDUP_MS,
  ROUND_MS,
  DIRS,
  createSim,
  turn,
  step,
  snapshotOf,
  parseSnapshot,
  acceptSnapshot,
  inBounds
} from '../js/games/snake/logic.js'
import {chooseDirection} from '../js/games/snake/bot.js'
import {createInitial} from '../js/games/snake/index.js'

/** 手工摆一条蛇（cells[0] 是头） */
function place(sim, role, cells, dir) {
  sim.snakes[role] = {cells, dir, queue: [], alive: true, score: 0, crash: null}
}

/** 一张没有食物的地图：两条蛇离得远，互不影响 */
function quietSim() {
  const sim = createSim({rng: () => 0})
  sim.foods = []
  place(sim, 'host', [[4, 5], [3, 5], [2, 5]], 'right')
  place(sim, 'guest', [[15, 15], [16, 15], [17, 15]], 'left')
  return sim
}

test('开局：两条蛇对称、各 3 节、食物不压在蛇身上', () => {
  const sim = createSim()
  const {host, guest} = sim.snakes
  assert.equal(host.cells.length, START_LEN)
  assert.equal(guest.cells.length, START_LEN)
  assert.equal(host.dir, 'right')
  assert.equal(guest.dir, 'left')
  assert.equal(sim.foods.length, FOOD_COUNT)
  const taken = new Set()
  for (const role of ['host', 'guest']) {
    for (const [x, y] of sim.snakes[role].cells) {
      assert.ok(inBounds(x, y))
      taken.add(y * COLS + x)
    }
  }
  for (const [x, y] of sim.foods) {
    assert.ok(inBounds(x, y))
    assert.ok(!taken.has(y * COLS + x), '食物不能和蛇重叠')
  }
  // 房主和客人的出生点镜像对称
  assert.notEqual(host.cells[0][1], guest.cells[0][1])
  assert.equal(host.cells[0][0] + guest.cells[0][0], COLS - 1)
  assert.equal(host.cells[0][1] + guest.cells[0][1], ROWS - 1)
})

test('双方共用房主发出的出生位置与食物，无输入至少两秒安全', () => {
  const initial = createInitial().initial
  const host = parseSnapshot(initial)
  const guest = parseSnapshot(JSON.parse(JSON.stringify(initial)))
  assert.equal(host.foods.length, FOOD_COUNT)
  assert.deepEqual(host.foods, guest.foods)
  assert.deepEqual(host.snakes, guest.snakes)
  while (host.elapsed < 2000) {
    step(host)
    assert.equal(host.over, null)
    assert.deepEqual(host.foods, guest.foods)
  }
})

test('客人只接收前进快照或同 tick 首个撞击快照', () => {
  const host = quietSim()
  const start = snapshotOf(host)
  step(host)
  const guest = acceptSnapshot(parseSnapshot(start), snapshotOf(host))
  assert.equal(guest.tick, 1)
  assert.equal(acceptSnapshot(guest, start), null)
  assert.equal(acceptSnapshot(guest, snapshotOf(host)), null)
  place(host, 'host', [[0, 0], [1, 0], [2, 0]], 'left')
  step(host)
  const final = acceptSnapshot(guest, snapshotOf(host))
  assert.equal(final.reason, 'crash')
  assert.equal(acceptSnapshot(final, snapshotOf(host)), null)
})

test('前进：头往前一格、尾巴让出一格，长度不变', () => {
  const sim = quietSim()
  step(sim)
  assert.deepEqual(sim.snakes.host.cells[0], [5, 5])
  assert.equal(sim.snakes.host.cells.length, START_LEN)
  assert.deepEqual(sim.snakes.host.cells[sim.snakes.host.cells.length - 1], [3, 5])
  assert.equal(sim.over, null)
  assert.equal(sim.tick, 1)
})

test('转向：不能掉头、不能重复同向，最多排两步', () => {
  const sim = quietSim()
  assert.equal(turn(sim, 'host', 'left'), false, '不能原地掉头')
  assert.equal(turn(sim, 'host', 'right'), false, '同方向不用记')
  assert.equal(turn(sim, 'host', 'up'), true)
  assert.equal(turn(sim, 'host', 'down'), false, '不能相对排队的最后一步掉头')
  assert.equal(turn(sim, 'host', 'left'), true, '可以连拐两个弯')
  assert.equal(turn(sim, 'host', 'down'), false, '最多排两步')
  assert.equal(turn(sim, 'host', 'nope'), false, '不存在的方向')
  assert.equal(turn(sim, 'nobody', 'up'), false)

  step(sim)
  assert.equal(sim.snakes.host.dir, 'up')
  step(sim)
  assert.equal(sim.snakes.host.dir, 'left')
})

test('撞墙：出界的那条蛇输', () => {
  const sim = quietSim()
  place(sim, 'host', [[0, 5], [1, 5], [2, 5]], 'left')
  const events = step(sim)
  assert.ok(events.includes('die:host'))
  assert.ok(events.includes('over:guest'))
  assert.equal(sim.over, 'guest')
  assert.equal(sim.reason, 'crash')
  assert.equal(sim.snakes.host.alive, false)
  assert.deepEqual(sim.snakes.host.crash, [-1, 5])
  assert.equal(step(sim).length, 0, '结束后再推进不产生事件')
  assert.equal(turn(sim, 'host', 'up'), false, '结束后不再接受转向')
})

test('撞自己：头撞上自己身体（尾巴除外）算输', () => {
  const sim = quietSim()
  place(sim, 'host', [[5, 5], [5, 6], [6, 6], [6, 5], [7, 5]], 'right')
  const events = step(sim)
  assert.ok(events.includes('die:host'))
  assert.equal(sim.over, 'guest')
})

test('追着对方尾巴走是安全的（尾巴会让出一格）', () => {
  const sim = quietSim()
  place(sim, 'host', [[4, 5], [3, 5], [2, 5]], 'right')
  place(sim, 'guest', [[7, 5], [6, 5], [5, 5]], 'right')
  const events = step(sim)
  assert.equal(events.length, 0)
  assert.equal(sim.over, null)
  assert.deepEqual(sim.snakes.host.cells[0], [5, 5])
  assert.deepEqual(sim.snakes.guest.cells[0], [8, 5])
})

test('撞对方身体：撞上的那条蛇输', () => {
  const sim = quietSim()
  place(sim, 'host', [[4, 5], [3, 5], [2, 5]], 'right')
  place(sim, 'guest', [[5, 5], [5, 6], [5, 7]], 'up')
  const events = step(sim)
  assert.ok(events.includes('die:host'))
  assert.ok(!events.includes('die:guest'))
  assert.equal(sim.over, 'guest')
})

test('头对头撞进同一格：两条蛇都算撞，平局', () => {
  const sim = quietSim()
  place(sim, 'host', [[4, 5], [3, 5], [2, 5]], 'right')
  place(sim, 'guest', [[6, 5], [7, 5], [8, 5]], 'left')
  const events = step(sim)
  assert.ok(events.includes('die:host'))
  assert.ok(events.includes('die:guest'))
  assert.equal(sim.over, 'draw')
})

test('吃食物：变长、得分、补上新食物、速度加快', () => {
  const sim = quietSim()
  sim.foods = [[5, 5]]
  const events = step(sim)
  assert.ok(events.includes('eat:host'))
  assert.equal(sim.snakes.host.score, 1)
  assert.equal(sim.snakes.host.cells.length, START_LEN + 1)
  assert.deepEqual(sim.snakes.host.cells[0], [5, 5])
  assert.equal(sim.foods.length, FOOD_COUNT, '吃掉后应该补上新食物')
  assert.ok(!sim.foods.some(([x, y]) => x === 5 && y === 5), '被吃掉的那格不能还有食物')
  assert.equal(sim.tickMs, TICK_MS - SPEEDUP_MS)
})

test('速度有下限：吃得再多也不会快过 MIN_TICK_MS', () => {
  const sim = quietSim()
  sim.snakes.host.score = 500
  sim.snakes.guest.score = 500
  step(sim)
  assert.equal(sim.tickMs, MIN_TICK_MS)
})

test('时间到：比长度，长的赢；一样长算平局', () => {
  const longer = quietSim()
  longer.elapsed = ROUND_MS - 10
  place(longer, 'guest', [[15, 15], [16, 15], [17, 15], [18, 15]], 'left')
  const events = step(longer)
  assert.ok(events.includes('over:guest'))
  assert.equal(longer.reason, 'time')
  assert.equal(longer.snakes.guest.alive, true, '时间到不算撞死')

  const even = quietSim()
  even.elapsed = ROUND_MS - 10
  step(even)
  assert.equal(even.over, 'draw')
  assert.equal(even.reason, 'time')
})

test('快照：打包再还原后和模拟器里的内容一致', () => {
  const sim = createSim({rng: () => 0.5})
  step(sim)
  step(sim)
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(sim))))
  assert.ok(parsed)
  for (const role of ['host', 'guest']) {
    assert.deepEqual(parsed.snakes[role].cells, sim.snakes[role].cells)
    assert.equal(parsed.snakes[role].dir, sim.snakes[role].dir)
    assert.equal(parsed.snakes[role].score, sim.snakes[role].score)
    assert.equal(parsed.snakes[role].alive, sim.snakes[role].alive)
  }
  assert.deepEqual(parsed.foods, sim.foods)
  assert.equal(parsed.tick, sim.tick)
  assert.equal(parsed.over, sim.over)
  assert.equal(parsed.elapsed, Math.round(sim.elapsed))

  assert.equal(parseSnapshot(null), null)
  assert.equal(parseSnapshot({}), null)
})

test('快照：撞死后的撞击点也带得过去', () => {
  const sim = quietSim()
  place(sim, 'host', [[0, 5], [1, 5], [2, 5]], 'left')
  step(sim)
  const parsed = parseSnapshot(snapshotOf(sim))
  assert.deepEqual(parsed.snakes.host.crash, [-1, 5])
  assert.equal(parsed.snakes.host.alive, false)
  assert.equal(parsed.over, 'guest')
  assert.equal(parsed.reason, 'crash')
})

/* ---------- 人机 ---------- */

/** 这个方向走一步会不会立刻撞死 */
function lethal(sim, role, dir) {
  const snake = sim.snakes[role]
  const [dx, dy] = DIRS[dir]
  const x = snake.cells[0][0] + dx
  const y = snake.cells[0][1] + dy
  if (!inBounds(x, y)) return true
  for (const other of ['host', 'guest']) {
    const cells = sim.snakes[other].cells
    const body = cells.slice(0, -1)
    if (body.some(([cx, cy]) => cx === x && cy === y)) return true
  }
  return false
}

test('人机：困难档朝着最近的食物走', () => {
  const sim = quietSim()
  place(sim, 'guest', [[10, 10], [11, 10], [12, 10]], 'left')
  sim.foods = [[6, 10], [18, 18]]
  assert.equal(chooseDirection(sim, 'guest', 'hard', () => 0.5), 'left')
})

test('人机：不会选立刻撞死的方向', () => {
  const sim = quietSim()
  place(sim, 'guest', [[0, 0], [1, 0], [2, 0]], 'left')
  sim.foods = [[10, 10]]
  const dir = chooseDirection(sim, 'guest', 'hard', () => 0.5)
  assert.ok(dir === 'up' || dir === 'down', `贴墙时不能往左撞，实际 ${dir}`)
  assert.equal(lethal(sim, 'guest', dir), false)
})

test('人机：四面都是死路时返回 null', () => {
  const sim = quietSim()
  // 头在左上角，右边和下边都被自己的身体堵住
  place(sim, 'guest', [[0, 0], [1, 0], [1, 1], [0, 1], [0, 2]], 'up')
  assert.equal(chooseDirection(sim, 'guest', 'hard', () => 0.5), null)
})

test('人机：普通档偶尔不走最优解，但仍然安全', () => {
  const sim = quietSim()
  place(sim, 'guest', [[10, 10], [11, 10], [12, 10]], 'left')
  sim.foods = [[6, 10], [18, 18]]
  const best = chooseDirection(sim, 'guest', 'hard', () => 0.5)
  const sloppy = chooseDirection(sim, 'guest', 'normal', () => 0)
  assert.notEqual(sloppy, best, '普通档这次应该走一条别的路')
  assert.equal(lethal(sim, 'guest', sloppy), false)
  // 随机数大的时候普通档和困难档一样走最优
  assert.equal(chooseDirection(sim, 'guest', 'normal', () => 0.9), best)
})

test('人机：两条蛇都用它乱打一整局也不会出错', () => {
  for (const seed of [0.1, 0.35, 0.6, 0.85]) {
    const sim = createSim({rng: () => seed})
    for (let i = 0; i < 400 && !sim.over; i++) {
      for (const role of ['host', 'guest']) {
        const dir = chooseDirection(sim, role, role === 'host' ? 'hard' : 'normal', () => seed)
        if (dir) turn(sim, role, dir)
      }
      step(sim)
      for (const role of ['host', 'guest']) {
        const seen = new Set()
        for (const [x, y] of sim.snakes[role].cells) {
          assert.ok(inBounds(x, y), `${role} 的身体出界了`)
          const id = y * COLS + x
          assert.ok(!seen.has(id), `${role} 的身体自己重叠了`)
          seen.add(id)
        }
      }
      assert.ok(sim.foods.length <= FOOD_COUNT)
    }
    assert.ok(sim.over, '一局迟早会结束（撞死或时间到）')
  }
})
