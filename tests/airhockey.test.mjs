import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TABLE,
  WIN_SCORE,
  createSim,
  step,
  scorerOf,
  setPaddle,
  clampPaddle,
  snapshotOf,
  matchRules,
  matchResult,
  QUICK_MS
} from '../js/games/airhockey/logic.js'

test('首次等待后自动发球，双方无需主动到中线抢球', () => {
  const sim = createSim()
  for (let i = 0; i < 60; i++) step(sim)
  assert.notEqual(sim.puck.y, TABLE.h / 2)
  assert.ok(Math.abs(sim.puck.vy) > 0)
})

test('得分与失分都用比分差定位进球方，首次同步和重发不触发', () => {
  const a = {host: 2, guest: 1}
  const b = {host: 3, guest: 1}
  const c = {host: 3, guest: 2}
  assert.equal(scorerOf(a, b), 'host')
  assert.equal(scorerOf(b, c), 'guest')
  assert.equal(scorerOf(null, b), null)
  assert.equal(scorerOf(b, b), null)
  assert.equal(scorerOf(c, a), null)
  assert.equal(scorerOf(a, c), null)
})

function runningSim() {
  const sim = createSim()
  sim.pause = 0
  sim.puck = {x: TABLE.w / 2, y: TABLE.h / 2, vx: 0, vy: 0}
  return sim
}

test('球碰到左右边墙会反弹', () => {
  const sim = runningSim()
  sim.puck = {x: TABLE.puckR + 0.5, y: 80, vx: -60, vy: 0}
  const events = step(sim)
  assert.ok(events.includes('wall'))
  assert.ok(sim.puck.vx > 0, 'vx 应该反向')
  assert.ok(sim.puck.x >= TABLE.puckR)
})

test('球从上/下边墙（非球门处）反弹', () => {
  const sim = runningSim()
  sim.puck = {x: 10, y: TABLE.puckR + 0.5, vx: 0, vy: -60}
  step(sim)
  assert.ok(sim.puck.vy > 0)

  const down = runningSim()
  down.puck = {x: 10, y: TABLE.h - TABLE.puckR - 0.5, vx: 0, vy: 60}
  step(down)
  assert.ok(down.puck.vy < 0)
})

test('进球判定：进上方球门算房主得分，进下方算客人得分', () => {
  const top = runningSim()
  top.puck = {x: TABLE.w / 2, y: TABLE.puckR + 0.2, vx: 0, vy: -80}
  const events = step(top)
  assert.ok(events.includes('goal:host'))
  assert.equal(top.score.host, 1)
  assert.equal(top.score.guest, 0)
  assert.ok(top.pause > 0, '进球后应暂停并重置球')
  assert.ok(top.landing.y < TABLE.puckR, '重置后仍保留明信片落点')

  const bottom = runningSim()
  bottom.puck = {x: TABLE.w / 2, y: TABLE.h - TABLE.puckR - 0.2, vx: 0, vy: 80}
  assert.ok(step(bottom).includes('goal:guest'))
  assert.equal(bottom.score.guest, 1)
  assert.ok(bottom.landing.y > TABLE.h - TABLE.puckR)
})

test('球门外的上下边不会算进球', () => {
  const sim = runningSim()
  sim.puck = {x: TABLE.w / 2 + TABLE.goalW, y: TABLE.puckR + 0.2, vx: 0, vy: -80}
  const events = step(sim)
  assert.ok(!events.some((e) => e.startsWith('goal:')))
  assert.equal(sim.score.host, 0)
})

test('球拍碰撞会把球弹开并限制最大速度', () => {
  const sim = runningSim()
  sim.paddles.host = {x: 50, y: 120, vx: 0, vy: 0}
  sim.puck = {x: 50, y: 120 - TABLE.paddleR - TABLE.puckR + 0.5, vx: 0, vy: 140}
  const events = step(sim)
  assert.ok(events.includes('hit'))
  assert.ok(sim.puck.vy < 0, '球应该被弹回上方')
  assert.ok(Math.hypot(sim.puck.vx, sim.puck.vy) <= TABLE.maxSpeed + 1e-6)
})

test('球拍被限制在自己半场', () => {
  const host = clampPaddle('host', 200, 10)
  assert.ok(host.x <= TABLE.w - TABLE.paddleR)
  assert.ok(host.y >= TABLE.h / 2 + TABLE.paddleR)

  const guest = clampPaddle('guest', -50, 160)
  assert.ok(guest.x >= TABLE.paddleR)
  assert.ok(guest.y <= TABLE.h / 2 - TABLE.paddleR)
})

test('相同输入得到相同结果（确定性）', () => {
  const run = () => {
    const sim = runningSim()
    sim.puck = {x: 50, y: 85, vx: 40, vy: -60}
    for (let i = 0; i < 240; i++) {
      setPaddle(sim, 'host', 50 + Math.sin(i / 10) * 20, 140)
      setPaddle(sim, 'guest', 50 - Math.sin(i / 10) * 20, 30)
      step(sim)
    }
    return snapshotOf(sim)
  }
  assert.deepEqual(run(), run())
})

test('暂停期间球不动', () => {
  const sim = createSim()
  const before = {...sim.puck}
  step(sim)
  assert.deepEqual(sim.puck, before)
})

test('先得 7 分获胜的常量', () => {
  assert.equal(WIN_SCORE, 7)
})

test('新版快赛从正式开局起算 90 秒，先到三分立即结束，超时比较比分', () => {
  const rule = matchRules({startedAt: 3600, features: 3, variant: 1})
  assert.equal(rule.target, 3)
  assert.equal(QUICK_MS, 90000)
  assert.equal(rule.deadline, 93600)
  assert.equal(matchResult(rule, {host: 3, guest: 2}, 4500), 'host')
  assert.equal(matchResult(rule, {host: 2, guest: 3}, 5700), 'guest')
  assert.equal(matchResult(rule, {host: 2, guest: 1}, 93599), null)
  assert.equal(matchResult(rule, {host: 2, guest: 1}, 93600), 'host')
  assert.equal(matchResult(rule, {host: 1, guest: 2}, 93601), 'guest')
  assert.equal(matchResult(rule, {host: 2, guest: 2}, 93600), 'draw')
})

test('经典、旧版或无效的冰球场次均保留不限时七分制', () => {
  for (const room of [null, {features: 3, variant: 0}, {variant: 1}, {features: 3, variant: 2}]) {
    const rule = matchRules(room)
    assert.deepEqual(rule, {target: 7, deadline: 0})
    assert.equal(matchResult(rule, {host: 4, guest: 6}, 999999), null)
    assert.equal(matchResult(rule, {host: 4, guest: 7}, 999999), 'guest')
  }
})
