import test from 'node:test'
import assert from 'node:assert/strict'
import {
  WIN_SCORE,
  MIN_WAIT_MS,
  MAX_WAIT_MS,
  GRACE_MS,
  AUTO_NEXT_MS,
  BOMB_CHANCE,
  createState,
  pickKind,
  isGo,
  tick,
  buzz,
  noteFor,
  sampleBuzz,
  collectBuzz,
  judgeBuzz,
  JUDGE_MS
} from '../js/games/react/logic.js'
import {BOT_REACTION, planBuzz, pressesBomb} from '../js/games/react/bot.js'
import {createInitial} from '../js/games/react/index.js'

test('第一轮从倒计时完成后随机等待，不能提前亮灯', () => {
  const startedAt = 4200
  const state = createInitial({now: () => 1000, room: () => ({startedAt})})
  assert.ok(state.goAt >= startedAt + MIN_WAIT_MS && state.goAt <= startedAt + MAX_WAIT_MS)
  assert.equal(isGo(state, startedAt), false)
})

test('炸弹扣到负分时，抢跑不能把分数升回零', () => {
  const state = waiting(() => 0, 'bomb')
  const next = buzzOk(state, 'guest', state.goAt + 200).state
  const early = buzzOk(next, 'guest', next.goAt - 100).state
  assert.equal(early.score.guest, -1)
  assert.equal(early.last.deducted, false)
  assert.equal(early.last.ms, -100)
})

/** 亮灯前的一局：现在 1000，灯在 1000 + MIN_WAIT_MS 亮；kind 不写就固定绿灯 */
function waiting(rng = () => 0, kind = 'go') {
  return createState({now: 1000, rng, kind})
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
  assert.equal(early.kind, 'go')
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

/* ---------------- 炸弹 ---------------- */

test('炸弹：这一轮亮什么按概率随机，也可以指定', () => {
  assert.equal(pickKind(() => 0), 'bomb')
  assert.equal(pickKind(() => BOMB_CHANCE), 'go')
  assert.equal(pickKind(() => 0.99), 'go')
  assert.equal(createState({now: 0, rng: () => 0, kind: 'bomb'}).kind, 'bomb')
  assert.equal(createState({now: 0, rng: () => 0, kind: 'go'}).kind, 'go')
  assert.equal(createState({now: 0, rng: () => 0.99}).kind, 'go', '不指定就按概率')
})

test('炸弹：拍到扣 1 分（可以扣成负数），这一轮结束', () => {
  const state = waiting(() => 0, 'bomb')
  const lit = tick(state, state.goAt).state
  const result = buzzOk(lit, 'host', lit.goAt + 200)
  assert.equal(result.event, 'bomb')
  assert.equal(result.state.score.host, -1, '0 分也会扣成 -1')
  assert.equal(result.state.last.bomb, true)
  assert.equal(result.state.last.role, 'host')
  assert.equal(result.state.phase, 'wait')
  assert.equal(result.state.round, 2)
  assert.equal(result.state.winner, null, '拍到炸弹不会赢')
  assert.ok(result.state.goAt > lit.goAt + 200)
})

test('炸弹：扣分后不会因为分数变高而直接赢；对方不受影响', () => {
  const state = waiting(() => 0, 'bomb')
  state.score = {host: WIN_SCORE, guest: 3}
  const lit = tick(state, state.goAt).state
  const result = buzzOk(lit, 'host', lit.goAt + 100)
  assert.equal(result.event, 'bomb')
  assert.equal(result.state.score.host, WIN_SCORE - 1)
  assert.equal(result.state.score.guest, 3)
  assert.equal(result.state.winner, null)
})

test('炸弹：灯没亮时拍仍然算抢跑（不是炸弹）', () => {
  const state = waiting(() => 0, 'bomb')
  const result = buzzOk(state, 'guest', state.goAt - 300)
  assert.equal(result.event, 'early')
  assert.equal(result.state.score.guest, 0)
})

test('超时：亮灯后一直没人拍，自动进入下一轮、分数不变', () => {
  const state = waiting(() => 0, 'bomb')
  const lit = tick(state, state.goAt).state
  assert.equal(tick(lit, lit.goAt + AUTO_NEXT_MS - 1).changed, false, '还没到时间')
  const next = tick(lit, lit.goAt + AUTO_NEXT_MS, () => 0)
  assert.equal(next.changed, true)
  assert.equal(next.state.phase, 'wait')
  assert.equal(next.state.round, 2)
  assert.deepEqual(next.state.score, {host: 0, guest: 0})
  assert.equal(next.state.last.timeout, true)
  assert.equal(next.state.last.role, null)
  assert.ok(next.state.goAt > lit.goAt + AUTO_NEXT_MS)
  // 下一轮亮什么重新随机
  assert.equal(next.state.kind, 'bomb', 'rng 固定返回 0，所以还是炸弹')
})

test('超时：绿灯没人拍也会自动下一轮', () => {
  const state = waiting(() => 0, 'go')
  const lit = tick(state, state.goAt).state
  const next = tick(lit, lit.goAt + AUTO_NEXT_MS + 10)
  assert.equal(next.changed, true)
  assert.equal(next.state.round, 2)
  assert.equal(next.state.last.timeout, true)
})

/* ---------------- 人机 ---------------- */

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

test('人机：看到炸弹大部分时候忍住不拍，困难档更稳', () => {
  assert.equal(pressesBomb('normal', () => 0), true)
  assert.equal(pressesBomb('normal', () => 0.99), false)
  assert.equal(pressesBomb('hard', () => 0.01), true)
  assert.equal(pressesBomb('hard', () => 0.5), false)
  assert.ok(BOT_REACTION.hard.bomb < BOT_REACTION.normal.bomb, '困难档更少拍错')
})

test('成绩按各自亮灯耗时结算，客人 180ms 的包晚 80ms 仍胜房主 220ms', () => {
  const state = waiting()
  const first = collectBuzz(state, 1, null, 'host', sampleBuzz(state, 1, 220), state.goAt + 220, 1000)
  assert.equal(judgeBuzz(state, first, state.goAt + 230, 1010), null)
  const both = collectBuzz(state, 1, first, 'guest', sampleBuzz(state, 1, 180), state.goAt + 260, 1040)
  const next = judgeBuzz(state, both, state.goAt + 260, 1040)
  assert.deepEqual(next.score, {host: 0, guest: 1})
  assert.deepEqual(next.last.times, {host: 220, guest: 180})
})

test('有效首拍只等 250ms，不接受重复拍、过期拍、错误局、异常计时', () => {
  const state = waiting()
  const now = state.goAt + 300
  const packet = sampleBuzz(state, 1, 300)
  const input = (data, role = 'guest', clock = 0, pending = null) =>
    collectBuzz(state, 1, pending, role, data, now + clock, clock)
  for (const data of [null, {}, {...packet, round: 0}, {...packet, signal: now},
    {...packet, startedAt: 2}, ...[NaN, -4000, 0.7, '1', AUTO_NEXT_MS].map(ms => ({...packet, ms}))]) {
    assert.equal(input(data), null)
  }
  assert.equal(input(packet, 'other'), null)
  assert.equal(collectBuzz(state, 1, null, 'host', packet, state.goAt - 1, 0), null)
  assert.equal(input(packet, 'host', AUTO_NEXT_MS), null)
  const first = input(packet)
  assert.equal(first.deadline, 250)
  assert.equal(input({...packet, ms: 1}, 'guest', 100, first), first)
  assert.equal(input(packet, 'host', JUDGE_MS + 1, first), first)
  assert.equal(judgeBuzz(state, first, now + 249, 249), null)
  const next = judgeBuzz(state, first, now + 250, 250)
  assert.equal(next.score.guest, 1)
  assert.equal(judgeBuzz(next, first, now + 900, 900), null)
  assert.equal(judgeBuzz({...next, goAt: state.goAt}, first, now + 900, 900), null)
})

test('平手不加分，抢跑和炸弹扣分，下一轮保留双方毫秒数，达标立刻判胜', () => {
  for (const [kind, host, guest, score] of [
    ['go', 125, 125, [4, 1]], ['go', -1, 0, [3, 1]], ['bomb', 304, 232, [4, 0]], ['go', 90, 100, [5, 1]]
  ]) {
    const state = {...waiting(() => 0, kind), score: {host: 4, guest: 1}}
    const now = state.goAt + 330
    const first = collectBuzz(state, 1, null, 'host', sampleBuzz(state, 1, host), now, 1000)
    const both = collectBuzz(state, 1, first, 'guest', sampleBuzz(state, 1, guest), now + 40, 1040)
    const next = judgeBuzz(state, both, now + 40, 1040)
    assert.deepEqual(next.score, {host: score[0], guest: score[1]})
    assert.equal(next.winner, score[0] === 5 ? 'host' : null)
    assert.equal(next.last.tied, host === guest)
    assert.deepEqual(next.last.times, {host, guest})
  }
})
