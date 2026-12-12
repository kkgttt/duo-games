import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_ROUNDS,
  ROUND_MS,
  normalize,
  isCorrect,
  maskWord,
  pointsFor,
  createState,
  startRound,
  applyGuess,
  albumResult,
  applyTimeout,
  advance,
  winnerOf,
  guesserOf
} from '../js/games/drawguess/logic.js'
import {WORDS, pickWord, createWordPicker} from '../js/games/drawguess/words.js'
import {
  createWordLink,
  onState as linkOnState,
  onWord as linkOnWord,
  needsWord,
  hostShouldSendWord
} from '../js/games/drawguess/wordlink.js'

test('猜词归一化：忽略大小写、空格和标点', () => {
  assert.equal(normalize(' Ice Cream '), 'icecream')
  assert.equal(normalize('西瓜！'), '西瓜')
  assert.equal(isCorrect('Ice Cream', 'ice cream'), true)
  assert.equal(isCorrect('西瓜', '西 瓜'), true)
  assert.equal(isCorrect('西瓜', '东瓜'), false)
  assert.equal(isCorrect('西瓜', ''), false)
})

test('掩码只暴露长度', () => {
  assert.equal(maskWord('西瓜'), '＿＿')
  assert.equal(maskWord('冰淇淋'), '＿＿＿')
  assert.equal(maskWord('a b'), '＿ ＿')
})

test('得分随剩余时间递减，范围 40–100', () => {
  assert.equal(pointsFor(ROUND_MS, ROUND_MS), 100)
  assert.equal(pointsFor(0, ROUND_MS), 40)
  assert.ok(pointsFor(30000, 60000) > pointsFor(10000, 60000))
  assert.equal(pointsFor(-500, 60000), 40)
  assert.equal(pointsFor(999999, 60000), 100)
})

test('开始回合：共享状态里不能出现答案', () => {
  const state = startRound(createState(), {
    round: 1,
    drawer: 'host',
    word: '长颈鹿',
    category: '动物',
    now: 1000
  })
  assert.equal(state.phase, 'drawing')
  assert.equal(state.round, 1)
  assert.equal(state.wordLen, 3)
  assert.equal(state.masked, '＿＿＿')
  assert.equal(state.endsAt, 1000 + ROUND_MS)
  assert.ok(!JSON.stringify(state).includes('长颈鹿'), '答案不能进入共享状态')
  assert.equal(guesserOf(state), 'guest')
})

test('猜中：给猜词方加分并结束回合', () => {
  const state = startRound(createState(), {
    round: 1,
    drawer: 'host',
    word: '西瓜',
    category: '食物',
    now: 0
  })
  const wrong = applyGuess(state, {word: '西瓜', guess: '冬瓜', now: 5000})
  assert.equal(wrong.ok, true)
  assert.equal(wrong.correct, false)
  assert.equal(wrong.state, undefined)

  const right = applyGuess(state, {word: '西瓜', guess: '西瓜', now: 10000})
  assert.equal(right.correct, true)
  assert.equal(right.guesser, 'guest')
  assert.equal(right.state.phase, 'roundEnd')
  assert.equal(right.state.points.guest, right.points)
  assert.equal(right.state.points.host, 0)
  assert.equal(right.state.result.word, '西瓜')
  assert.equal(right.state.result.reason, 'correct')
})

test('超时：不得分但公布答案', () => {
  const state = startRound(createState(), {
    round: 1,
    drawer: 'guest',
    word: '火箭',
    category: '交通',
    now: 0
  })
  const result = applyTimeout(state, {word: '火箭'})
  assert.equal(result.ok, true)
  assert.equal(result.state.phase, 'roundEnd')
  assert.equal(result.state.result.reason, 'timeout')
  assert.equal(result.state.result.word, '火箭')
  assert.deepEqual(result.state.points, {host: 0, guest: 0})
  assert.equal(applyTimeout(result.state, {word: '火箭'}).ok, false, '回合已结束')
})

test('回合推进：两人各画一次后结束', () => {
  let state = createState()
  assert.equal(state.totalRounds, DEFAULT_ROUNDS)
  state = startRound(state, {round: 1, drawer: 'host', word: '企鹅', category: '动物', now: 0})
  state = applyTimeout(state, {word: '企鹅'}).state
  const second = advance(state)
  assert.equal(second.done, false)
  assert.equal(second.state.phase, 'idle')

  const round2 = startRound(second.state, {round: 2, drawer: 'guest', word: '灯塔', category: '地点', now: 0})
  const done = advance(applyTimeout(round2, {word: '灯塔'}).state)
  assert.equal(done.done, true)
})

test('胜负判定', () => {
  assert.equal(winnerOf({points: {host: 80, guest: 40}}), 'host')
  assert.equal(winnerOf({points: {host: 40, guest: 80}}), 'guest')
  assert.equal(winnerOf({points: {host: 50, guest: 50}}), 'draw')
})

test('题库非空且不重复出题', () => {
  assert.ok(WORDS.length >= 40)
  for (const item of WORDS) {
    assert.ok(item.w && item.c)
  }
  const used = [WORDS[0].w]
  for (let i = 0; i < 20; i++) {
    const picked = pickWord(used)
    assert.ok(!used.includes(picked.w))
    used.push(picked.w)
  }
  assert.ok(pickWord(WORDS.map((w) => w.w)), '全部用完后仍能出题')
})

/* ---------------- 画手拿词（wordlink） ---------------- */

const drawing = (round, drawer = 'guest') => ({phase: 'drawing', round, drawer})

test('拿词：动作先到、状态后到时不能把词清掉（旧 bug）', () => {
  let link = createWordLink()
  link = linkOnWord(link, {word: '西瓜', round: 2}) // 动作先到
  link = linkOnState(link, drawing(2)) // 状态后到
  assert.equal(link.word, '西瓜')
  assert.equal(link.round, 2)
})

test('拿词：状态先到、动作后到也能拿到词', () => {
  let link = createWordLink()
  link = linkOnState(link, drawing(2))
  assert.equal(link.word, null)
  link = linkOnWord(link, {word: '西瓜', round: 2})
  assert.equal(link.word, '西瓜')
})

test('拿词：换回合或离开绘画阶段就丢词', () => {
  let link = linkOnWord(createWordLink(), {word: '西瓜', round: 2})
  assert.equal(linkOnState(link, drawing(3)).word, null, '换回合')
  assert.equal(linkOnState(link, {phase: 'roundEnd', round: 2}).word, null, '回合结束')
  assert.equal(linkOnState(link, {phase: 'idle', round: 2}).word, null, '回到准备')
  // 上一回合迟到的词，在新回合状态下会被丢掉
  link = linkOnWord(createWordLink(), {word: '旧词', round: 1})
  assert.equal(linkOnState(link, drawing(2)).word, null)
})

test('拿词：画手缺词时才主动要词', () => {
  const empty = createWordLink()
  const have = linkOnWord(createWordLink(), {word: '西瓜', round: 2})
  assert.equal(needsWord(empty, drawing(2), {isHost: false, role: 'guest'}), true)
  assert.equal(needsWord(have, drawing(2), {isHost: false, role: 'guest'}), false)
  assert.equal(needsWord(empty, drawing(2, 'host'), {isHost: false, role: 'guest'}), false, '自己是猜词方')
  assert.equal(needsWord(empty, drawing(2), {isHost: true, role: 'host'}), false, '房主自己就是画手')
  assert.equal(needsWord(empty, {phase: 'roundEnd', round: 2}, {isHost: false, role: 'guest'}), false)
  assert.equal(needsWord(have, drawing(3), {isHost: false, role: 'guest'}), true, '回合号对不上也要要词')
})

test('拿词：房主在画手确认前持续重发，确认后停止', () => {
  assert.equal(hostShouldSendWord(drawing(2), {drawerIsGuest: true, acked: false}), true)
  assert.equal(hostShouldSendWord(drawing(2), {drawerIsGuest: true, acked: true}), false)
  assert.equal(hostShouldSendWord(drawing(2, 'host'), {drawerIsGuest: false, acked: false}), false, '画手是房主自己')
  assert.equal(hostShouldSendWord({phase: 'roundEnd', round: 2}, {drawerIsGuest: true, acked: false}), false)
  assert.equal(hostShouldSendWord(null, {drawerIsGuest: true, acked: false}), false)
})

test('120 个不同的题目，连续换局仍不重复最近 20 题', () => {
  assert.equal(WORDS.length, 120)
  assert.equal(new Set(WORDS.map(item => item.w)).size, 120)
  const pick = createWordPicker()
  const history = []
  for (let i = 0; i < 500; i++) {
    const {w} = pick()
    assert.ok(!history.slice(-20).includes(w))
    history.push(w)
  }
})

test('补发也只给本轮画手，不能把答案发给猜手或响应上回合的请求', () => {
  const request = {drawerIsGuest: true, acked: true, requestedRound: 2}
  assert.equal(hostShouldSendWord(drawing(2, 'host'), request), false)
  assert.equal(hostShouldSendWord(drawing(3), request), false)
  assert.equal(hostShouldSendWord(drawing(2), request), true)
  assert.equal(hostShouldSendWord({...drawing(2), phase: 'roundEnd'}, request), false)
})

test('截止时刻起拒绝猜词，迟到的旧回合答案不生效', () => {
  const state = startRound(createState(),{round:2,drawer:'guest',word:'风筝',category:'物品',now:30})
  const shot = {word:'风筝',guess:'风筝',now:state.endsAt-1,round:2}
  assert.equal(applyGuess(state,shot).correct,true)
  for (const extra of [{round:1},{now:state.endsAt},{now:state.endsAt+1},{now:NaN}]) {
    assert.equal(applyGuess(state,{...shot,...extra}).ok,false)
  }
})

test('合作画册至少一人猜中即共同完成，原对战胜负不受影响', () => {
  const empty = createState()
  assert.equal(albumResult(empty).winner,'team-loss')
  const first = {...empty,points:{host:0,guest:100}}
  assert.equal(albumResult(first).winner,'team-win')
  assert.equal(albumResult(first).hits,1)
  assert.equal(winnerOf(first),'guest')
  const two = {...empty,points:{host:60,guest:100}}
  assert.equal(albumResult(two).hits,2)
  assert.equal(winnerOf(two),'guest')
})
