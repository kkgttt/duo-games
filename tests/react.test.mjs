import test from 'node:test'
import assert from 'node:assert/strict'
import {
  WIN_SCORE,
  MIN_WAIT_MS,
  MAX_WAIT_MS,
  GRACE_MS,
  createState,
  isGo,
  tick,
  buzz,
  noteFor
} from '../js/games/react/logic.js'
import {BOT_REACTION, planBuzz} from '../js/games/react/bot.js'

/** 亮灯前的一局：现在 1000，灯在 1000 + MIN_WAIT_MS 亮 */
function waiting(rng = () => 0) {
  return createState({now: 1000, rng})
}

function buzzOk(state, role, now, rng = () => 0) {
  const result = buzz(state, role, now, rng)
  assert.equal(result.ok, true, `拍下去应该被接受：${result.error || ''}`)
  return result
}

test('开局：处于等待，亮灯时间落在随机范围内', () => {
  const early = waiting(() => 0)
  assert.equal(early.phase, 'wait')
  assert.equal(early.goAt, 1000 + MIN_WAIT_MS)
  const late = waiting(() => 0.999)
  assert.ok(late.goAt >= 1000 + MIN_WAIT_MS && late.goAt <= 1000 + MAX_WAIT_MS)
  assert.deepEqual(early.score, {host: 0, guest: 0})
})

test('时间没到不亮灯，到了才亮', () => {
  const state = waiting()
  assert.equal(tick(state, state.goAt - 1).changed, false)
  const lit = tick(state, state.goAt)
  assert.equal(lit.changed, true)
  assert.equal(lit.state.phase, 'go')
  assert.equal(lit.state.seq, state.seq + 1)
  assert.equal(tick(lit.state, state.goAt + 500).changed, false, '已经亮了就不要再亮一次')
})

test('能不能拍按时间算：灯没亮不行，亮了才行', () => {
  const state = waiting()
  assert.equal(isGo(state, state.goAt - 1), false)
  assert.equal(isGo(state, state.goAt), true, '到点就算亮，哪怕状态还没广播成 go')
  const over = {...state, phase: 'over', winner: 'host'}
  assert.equal(isGo(over, state.goAt + 9999), false)
})

test('抢跑：扣 1 分（最低 0），重新开始等待', () => {
  const state = waiting()
  const result = buzzOk(state, 'guest', 1500)
  assert.equal(result.event, 'early')
  assert.equal(result.state.score.guest, 0, '本来就是 0 分，不会扣成负数')
  assert.equal(result.state.last.early, true)
  assert.equal(result.state.last.role, 'guest')
  assert.equal(result.state.phase, 'wait')
  assert.ok(result.state.goAt > 1500, '要重新等一段时间')

  const withPoint = {...state, score: {host: 0, guest: 2}}
  assert.equal(buzzOk(withPoint, 'guest', 1500).state.score.guest, 1)
})

test('灯亮后拍：得分、进入下一轮', () => {
  const state = waiting()
  const lit = tick(state, state.goAt).state
  const result = buzzOk(lit, 'host', lit.goAt + 250)
  assert.equal(result.event, 'win')
  assert.equal(result.state.score.host, 1)
  assert.equal(result.state.round, 2)
  assert.equal(result.state.phase, 'wait')
  assert.equal(result.state.last.early, false)
  assert.equal(result.state.last.ms, 250)
  assert.ok(result.state.goAt > lit.goAt + 250)
})

test('刚好到点、状态还没广播成 go 时拍，也算抢到（不会被误判成抢跑）', () => {
  const state = waiting()
  const result = buzzOk(state, 'guest', state.goAt)
  assert.equal(result.event, 'win')
  assert.equal(result.state.score.guest, 1)
  assert.equal(result.state.last.ms, 0)
})

test('刚分出胜负的一小段时间里，后到的拍子被忽略（不会被当成抢跑）', () => {
  const state = waiting()
  const lit = tick(state, state.goAt).state
  const won = buzzOk(lit, 'host', lit.goAt + 200).state
  const late = buzz(won, 'guest', lit.goAt + 200 + GRACE_MS - 1)
  assert.equal(late.ok, false)
  assert.equal(late.error, '慢了一步')
  assert.equal(won.score.guest, 0)
  // 过了保护时间再拍，就是新一轮的抢跑了
  const after = buzz(won, 'guest', lit.goAt + 200 + GRACE_MS + 1)
  assert.equal(after.ok, true)
  assert.equal(after.event, 'early')
})

test('先得 WIN_SCORE 分拿下这一局，之后再拍无效', () => {
  const state = waiting()
  state.score = {host: WIN_SCORE - 1, guest: 0}
  const lit = tick(state, state.goAt).state
  const result = buzzOk(lit, 'host', lit.goAt + 300)
  assert.equal(result.event, 'over')
  assert.equal(result.state.winner, 'host')
  assert.equal(result.state.phase, 'over')
  assert.equal(noteFor(result.state), `抢答 ${WIN_SCORE} : 0`)

  const again = buzz(result.state, 'guest', lit.goAt + 2000)
  assert.equal(again.ok, false)
  assert.equal(tick(result.state, lit.goAt + 99999).changed, false)
})

test('buzz / tick 不修改传进去的状态', () => {
  const state = waiting()
  const snapshot = JSON.stringify(state)
  tick(state, state.goAt + 100)
  buzz(state, 'host', state.goAt + 100)
  buzz(state, 'guest', 1200)
  assert.equal(JSON.stringify(state), snapshot)
})

/* ---------- 人机 ---------- */

test('人机：反应时间落在难度范围内，困难档更快', () => {
  const state = waiting()
  const normal = planBuzz(state, 1000, 'normal', () => 0.5)
  const hard = planBuzz(state, 1000, 'hard', () => 0.5)
  assert.equal(normal.early, false)
  assert.equal(normal.delay, state.goAt - 1000 + Math.round((BOT_REACTION.normal.min + BOT_REACTION.normal.max) / 2))
  assert.ok(hard.delay < normal.delay, '困难档应该反应更快')
  assert.ok(BOT_REACTION.hard.max < BOT_REACTION.normal.min, '困难档的上限也比普通档的下限快')
})

test('人机：偶尔抢跑，提前一小段时间拍', () => {
  const state = waiting()
  // 三次随机数依次是：反应时间、这次抢不抢跑、提前多少
  const plan = planBuzz(state, 1000, 'normal', (() => {
    const values = [0, 0.05, 0.5]
    let i = 0
    return () => values[i++ % values.length]
  })())
  assert.equal(plan.early, true)
  assert.ok(plan.delay < state.goAt - 1000, '应该在亮灯之前拍')
  assert.ok(plan.delay >= 0)
})

test('人机：已经过了亮灯时间就立刻拍', () => {
  const state = waiting()
  const plan = planBuzz(state, state.goAt + 5000, 'hard', () => 0.99)
  assert.equal(plan.delay, 0)
})
