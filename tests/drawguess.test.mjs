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
  applyTimeout,
  advance,
  winnerOf,
  guesserOf
} from '../js/games/drawguess/logic.js'
import {WORDS, pickWord} from '../js/games/drawguess/words.js'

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
