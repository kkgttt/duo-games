import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GRID,
  STEP,
  ROUND_MS,
  TANK,
  BULLET,
  SPAWN,
  EMPTY_INPUT,
  buildMaze,
  isWall,
  blocked,
  lineOfSight,
  createTank,
  setInput,
  step,
  noteFor,
  snapshotOf,
  parseSnapshot
} from '../js/games/tank/logic.js'
import {planTankInput, findPath} from '../js/games/tank/bot.js'

function press(fight, role, input) {
  assert.equal(setInput(fight, role, {...EMPTY_INPUT, ...input}), true)
}

function run(fight, seconds) {
  const events = []
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) events.push(...step(fight))
  return events
}

/** 一张没有内部墙的空迷宫（只留外圈），用来单独测移动和子弹 */
function openFight() {
  const fight = createTank(1)
  const {cols, rows} = GRID
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) fight.walls[y * cols + x] = 0
  }
  return fight
}

/** 在 (x, y) 放一格墙 */
function wall(fight, x, y) {
  fight.walls[y * GRID.cols + x] = 1
}

test('开局：房主在左朝右、客人在右朝左，90 秒', () => {
  const fight = createTank(7)
  assert.equal(fight.t, 'tank')
  assert.equal(fight.tanks.host.x, SPAWN.host.x)
  assert.equal(fight.tanks.guest.x, SPAWN.guest.x)
  assert.equal(fight.tanks.host.a, 0)
  assert.ok(Math.abs(fight.tanks.guest.a - Math.PI) < 1e-9)
  assert.equal(fight.tanks.host.alive, true)
  assert.equal(fight.time, ROUND_MS)
  assert.equal(fight.winner, null)
  assert.deepEqual(fight.bullets, [])
})

test('迷宫：外圈是墙、左右对称、出生点是空地、同一个种子结果一样', () => {
  for (const seed of [1, 2, 3, 99, 123456]) {
    const walls = buildMaze(seed)
    const {cols, rows} = GRID
    for (let x = 0; x < cols; x++) {
      assert.equal(walls[x], 1, '上边是墙')
      assert.equal(walls[(rows - 1) * cols + x], 1, '下边是墙')
    }
    for (let y = 0; y < rows; y++) {
      assert.equal(walls[y * cols], 1, '左边是墙')
      assert.equal(walls[y * cols + cols - 1], 1, '右边是墙')
      for (let x = 0; x < cols; x++) {
        assert.equal(walls[y * cols + x], walls[y * cols + (cols - 1 - x)], `第 ${y} 行第 ${x} 列应该和镜像一致`)
      }
    }
    assert.equal(isWall(walls, Math.floor(SPAWN.host.x), Math.floor(SPAWN.host.y)), false)
    assert.equal(isWall(walls, Math.floor(SPAWN.guest.x), Math.floor(SPAWN.guest.y)), false)
    assert.equal(blocked(walls, SPAWN.host.x, SPAWN.host.y, TANK.r), false, '出生点放得下坦克')
    assert.equal(blocked(walls, SPAWN.guest.x, SPAWN.guest.y, TANK.r), false)
    assert.deepEqual(buildMaze(seed), walls, '同一个种子生成同一张图')
  }
  assert.notDeepEqual(buildMaze(1), buildMaze(2), '不同种子不一样')
})

test('迷宫：所有空地都连得通（坦克不会被封死在角落里）', () => {
  for (const seed of [1, 5, 42, 777, 2024]) {
    const walls = buildMaze(seed)
    const {cols, rows} = GRID
    const seen = new Set()
    const queue = [[Math.floor(SPAWN.host.x), Math.floor(SPAWN.host.y)]]
    seen.add(queue[0].join(','))
    while (queue.length) {
      const [x, y] = queue.shift()
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        if (isWall(walls, nx, ny) || seen.has(nx + ',' + ny)) continue
        seen.add(nx + ',' + ny)
        queue.push([nx, ny])
      }
    }
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (!isWall(walls, x, y)) assert.ok(seen.has(x + ',' + y), `种子 ${seed}：(${x}, ${y}) 应该走得到`)
      }
    }
  }
})

test('视线：中间隔着墙就看不见', () => {
  const fight = openFight()
  assert.equal(lineOfSight(fight.walls, 2.5, 4.5, 6.5, 4.5), true)
  wall(fight, 4, 4)
  assert.equal(lineOfSight(fight.walls, 2.5, 4.5, 6.5, 4.5), false)
  assert.equal(isWall(fight.walls, -1, 0), true, '出界算墙')
})

test('移动：按住前进就往前走，松开停下；倒车比前进慢', () => {
  const fight = openFight()
  const start = fight.tanks.host.x
  press(fight, 'host', {up: true})
  run(fight, 0.5)
  assert.ok(fight.tanks.host.x > start + 0.8, '应该往前走了')
  const forward = fight.tanks.host.x - start

  press(fight, 'host', {})
  const stopped = fight.tanks.host.x
  run(fight, 0.3)
  assert.equal(fight.tanks.host.x, stopped, '松开就停')

  press(fight, 'host', {down: true})
  run(fight, 0.5)
  const backward = stopped - fight.tanks.host.x
  assert.ok(backward > 0.3, '应该倒回去了')
  assert.ok(backward < forward, '倒车比前进慢')
})

test('转向：左转右转方向相反，转一整圈回到原位', () => {
  const fight = openFight()
  press(fight, 'host', {right: true})
  run(fight, 0.2)
  assert.ok(fight.tanks.host.a > 0.3, '右转角度变大')
  press(fight, 'host', {left: true})
  run(fight, 0.2)
  const back = fight.tanks.host.a
  assert.ok(Math.min(back, Math.PI * 2 - back) < 0.05, `应该转回来，实际 ${back}`)

  press(fight, 'host', {right: true})
  const full = (Math.PI * 2) / TANK.turn
  run(fight, full)
  press(fight, 'host', {})
  const a = fight.tanks.host.a
  assert.ok(Math.min(a, Math.PI * 2 - a) < 0.05, `转一整圈应该回到 0，实际 ${a}`)
})

test('撞墙：走不进墙里，也不会卡进墙', () => {
  const fight = openFight()
  press(fight, 'host', {up: true})
  run(fight, 5)
  const tank = fight.tanks.host
  assert.ok(tank.x <= GRID.cols - 1 - TANK.r + 1e-6, `不应该穿墙，实际 x=${tank.x}`)
  assert.equal(blocked(fight.walls, tank.x, tank.y, TANK.r), false, '坦克不应该和墙重叠')

  press(fight, 'host', {up: true, left: true})
  run(fight, 3)
  assert.equal(blocked(fight.walls, tank.x, tank.y, TANK.r), false)
})

test('撞到对方：两辆坦克不会叠在一起', () => {
  const fight = openFight()
  fight.tanks.host.x = 5
  fight.tanks.guest.x = 6.2
  fight.tanks.host.y = fight.tanks.guest.y = 4.5
  press(fight, 'host', {up: true})
  run(fight, 1)
  const gap = Math.hypot(fight.tanks.host.x - fight.tanks.guest.x, fight.tanks.host.y - fight.tanks.guest.y)
  assert.ok(gap >= TANK.r * 2 - 1e-6, `两车不能重叠，实际间距 ${gap}`)
})

test('开炮：按住就按冷却连发，场上最多 5 发', () => {
  const fight = openFight()
  fight.tanks.guest.y = 1.5 // 挪开，别挡在弹道上
  press(fight, 'host', {fire: true})
  let most = 0
  let fired = 0
  for (let i = 0; i < 240; i++) {
    fired += step(fight).filter((e) => e === 'fire:host').length
    most = Math.max(most, fight.bullets.filter((b) => b.owner === 'host').length)
  }
  assert.ok(fired >= 5, `按住应该连发，实际 ${fired} 发`)
  assert.equal(most, TANK.maxShots, '场上同时最多 5 发')
  assert.equal(fight.tanks.host.shots, fight.bullets.filter((b) => b.owner === 'host').length)
})

test('开炮：炮弹从炮口飞出，方向跟着车头', () => {
  const fight = openFight()
  fight.tanks.host.a = Math.PI / 2 // 车头朝下
  press(fight, 'host', {fire: true})
  run(fight, STEP)
  const bullet = fight.bullets[0]
  assert.ok(bullet, '应该有一发炮弹')
  assert.ok(bullet.y > fight.tanks.host.y, '朝下飞')
  assert.ok(Math.abs(bullet.vx) < 1e-6)
  assert.ok(Math.abs(bullet.vy - BULLET.speed) < 1e-6)
  assert.equal(bullet.bounces, 0)
})

test('反弹：炮弹撞墙掉头，反弹次数用完就消失', () => {
  const fight = openFight()
  fight.tanks.host.x = 2
  fight.tanks.host.y = 2
  press(fight, 'host', {fire: true})
  run(fight, STEP)
  const bullet = fight.bullets[0]
  assert.ok(bullet.vx > 0)

  // 飞到右边的墙
  const events = run(fight, 3)
  assert.ok(events.includes('bounce'), '应该撞过墙')
  assert.ok(fight.bullets.length === 0 || fight.bullets[0].bounces >= 1)
  assert.ok(!events.some((e) => e.startsWith('boom:')), '这一路不该打中谁')
})

test('反弹：撞墙时只翻转撞上的那个方向', () => {
  const fight = openFight()
  fight.tanks.host.x = 3
  fight.tanks.host.y = 4.5
  fight.tanks.guest.y = 1.5 // 挪开，别挡在弹道上
  fight.tanks.host.a = Math.PI / 4 // 斜着朝右下
  press(fight, 'host', {fire: true})
  run(fight, STEP)
  const bullet = fight.bullets[0]
  assert.ok(bullet.vx > 0 && bullet.vy > 0)
  const speed = Math.hypot(bullet.vx, bullet.vy)
  // 一直飞到第一次撞墙
  let guard = 0
  while (bullet.bounces === 0 && guard++ < 400) step(fight)
  assert.equal(bullet.bounces, 1)
  assert.ok(bullet.vx < 0 !== bullet.vy < 0, '横向和纵向恰好翻转一个')
  assert.ok(Math.abs(Math.hypot(bullet.vx, bullet.vy) - speed) < 1e-6, '速度大小不变')
})

test('命中：打中对方就赢下这一局，结束后不再推进', () => {
  const fight = openFight()
  fight.tanks.host.x = 4
  fight.tanks.guest.x = 7
  fight.tanks.host.y = fight.tanks.guest.y = 4.5
  press(fight, 'host', {fire: true})
  const events = run(fight, 1)
  assert.ok(events.includes('boom:guest'))
  assert.ok(events.includes('over:host'))
  assert.equal(fight.winner, 'host')
  assert.equal(fight.reason, 'ko')
  assert.equal(fight.tanks.guest.alive, false)
  assert.match(noteFor(fight), /橙方被击毁/)
  assert.deepEqual(step(fight), [], '结束后不再产生事件')
})

test('命中：刚打出去的炮弹不会打到自己，弹回来之后会', () => {
  const fight = openFight()
  fight.tanks.host.x = 2
  fight.tanks.host.y = 4.5
  fight.tanks.guest.y = 1.5 // 挪开，别挡在弹道上
  press(fight, 'host', {fire: true})
  run(fight, STEP)
  assert.equal(fight.tanks.host.alive, true, '出膛的炮弹不打自己')

  // 炮弹撞右墙弹回来，正好打中停在原地的自己
  const events = []
  let guard = 0
  while (guard++ < 600 && !fight.winner) events.push(...step(fight))
  assert.equal(fight.winner, 'guest', '被自己的炮弹打中，算对方赢')
  assert.equal(fight.tanks.host.alive, false)
  assert.ok(events.includes('boom:host'))
})

test('命中：对方打过来的炮弹会打中自己', () => {
  const fight = openFight()
  fight.tanks.guest.x = 10
  fight.tanks.guest.a = Math.PI // 朝左
  fight.tanks.host.x = 4
  fight.tanks.host.y = fight.tanks.guest.y = 4.5
  press(fight, 'guest', {fire: true})
  const events = run(fight, 1.5)
  assert.ok(events.includes('boom:host'))
  assert.equal(fight.winner, 'guest')
  assert.match(noteFor(fight), /蓝方被击毁/)
})

test('时间到：谁也没打中就算平局', () => {
  const fight = openFight()
  fight.time = 50
  const events = run(fight, 0.2)
  assert.ok(events.includes('over:draw'))
  assert.equal(fight.winner, 'draw')
  assert.equal(fight.reason, 'time')
  assert.match(noteFor(fight), /时间到/)
})

test('setInput：不存在的人或空输入直接忽略', () => {
  const fight = createTank(3)
  assert.equal(setInput(fight, 'nobody', {up: true}), false)
  assert.equal(setInput(fight, 'host', null), false)
  assert.equal(setInput(null, 'host', {up: true}), false)
})

test('快照：打包再还原后和模拟器里的内容一致，迷宫按种子重建', () => {
  const fight = createTank(11)
  press(fight, 'host', {up: true, fire: true})
  run(fight, 0.6)
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(fight))))
  assert.ok(parsed)
  assert.equal(parsed.t, 'tank')
  assert.equal(parsed.seed, fight.seed)
  assert.deepEqual(parsed.walls, fight.walls)
  for (const role of ['host', 'guest']) {
    assert.ok(Math.abs(parsed.tanks[role].x - fight.tanks[role].x) < 0.02)
    assert.ok(Math.abs(parsed.tanks[role].y - fight.tanks[role].y) < 0.02)
    assert.ok(Math.abs(parsed.tanks[role].a - fight.tanks[role].a) < 0.02)
    assert.equal(parsed.tanks[role].alive, fight.tanks[role].alive)
  }
  assert.equal(parsed.bullets.length, fight.bullets.length)
  assert.equal(parsed.bullets[0].owner, 'host')
  assert.equal(parsed.time, Math.round(fight.time))

  assert.equal(parseSnapshot(null), null)
  assert.equal(parseSnapshot({}), null)
  assert.equal(parseSnapshot({h: [1], g: 'x'}), null)
})

test('同一份输入得到同一场战斗（确定性）', () => {
  const play = () => {
    const fight = createTank(5)
    for (let i = 0; i < 300; i++) {
      press(fight, 'host', {up: i % 50 < 35, right: i % 40 < 12, fire: i % 30 === 0})
      press(fight, 'guest', {up: i % 60 < 40, left: i % 45 < 15, fire: i % 33 === 0})
      step(fight)
    }
    return JSON.stringify(snapshotOf(fight))
  }
  assert.equal(play(), play())
})

/* ---------------- 人机 ---------------- */

test('人机：看得见对手就对准并开炮；看不见就沿最短路绕过去', () => {
  const fight = openFight()
  fight.tanks.host.x = 4
  fight.tanks.guest.x = 9
  fight.tanks.host.y = fight.tanks.guest.y = 4.5
  fight.tanks.guest.a = Math.PI / 2 // 车头朝下，对手在左边
  const plan = planTankInput(fight, 'guest', 'hard', () => 0)
  assert.equal(plan.right, true, '应该往右转（顺时针）去对准左边的对手')
  assert.equal(plan.up, false, '没对准之前不前进')

  // 车头已经对准
  fight.tanks.guest.a = Math.PI
  const aimed = planTankInput(fight, 'guest', 'hard', () => 0)
  assert.equal(aimed.fire, true)

  // 中间有墙：先绕路（看不见时只会偶尔打一枪碰运气，这里让骰子落在「不开」上）
  wall(fight, 6, 4)
  const blockedPlan = planTankInput(fight, 'guest', 'hard', () => 0.99)
  assert.equal(blockedPlan.fire, false, '看不见时不该乱开炮')
  assert.ok(blockedPlan.up || blockedPlan.left || blockedPlan.right, '应该继续行动')
})

test('人机：找路能绕开墙', () => {
  const fight = openFight()
  for (let y = 2; y < GRID.rows - 1; y++) wall(fight, 6, y) // 留最上面一个口
  const path = findPath(fight.walls, 2, 4, 9, 4)
  assert.ok(path, '应该找得到路')
  assert.ok(path.length > 5, '要绕远路')
  for (const [x, y] of path) assert.equal(isWall(fight.walls, x, y), false, '路上不能有墙')
  assert.equal(findPath(fight.walls, 2, 4, 0, 0), null, '目标是墙就没有路')
})

test('人机：有炮弹逼近时倒车躲', () => {
  const fight = openFight()
  fight.tanks.guest.x = 9
  fight.tanks.guest.y = 4.5
  fight.tanks.host.x = 4
  fight.tanks.host.y = 4.5
  fight.bullets.push({id: 1, owner: 'host', x: 7.5, y: 4.5, vx: BULLET.speed, vy: 0, bounces: 1, life: 5})
  const plan = planTankInput(fight, 'guest', 'hard', () => 0)
  assert.equal(plan.down, true)
  assert.equal(plan.fire, false)
})

test('人机：打完了 / 自己没了就不操作', () => {
  const fight = openFight()
  fight.winner = 'host'
  assert.deepEqual(planTankInput(fight, 'guest', 'hard', () => 0), {...EMPTY_INPUT})

  const dead = openFight()
  dead.tanks.guest.alive = false
  assert.deepEqual(planTankInput(dead, 'guest', 'hard', () => 0), {...EMPTY_INPUT})
})
