import test from 'node:test'
import assert from 'node:assert/strict'
import {COLS, ROWS, PAIRS, createState, flip, canFlip, noteFor} from '../js/games/memory/logic.js'
import {THEMES, paintCard} from '../js/games/memory/cards.js'
import {chooseFlip} from '../js/games/memory/bot.js'

// 16 张牌：0/4、1/5、2/6、3/7、8/12、9/13、10/14、11/15 分别是同一对
const DECK = [0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 7, 4, 5, 6, 7]
const PAIRS_AT = [
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
  [8, 12],
  [9, 13],
  [10, 14],
  [11, 15]
]

function custom(turn = 'host') {
  return {
    t: 'memory',
    cols: COLS,
    rows: ROWS,
    deck: [...DECK],
    matched: new Array(DECK.length).fill(false),
    open: [],
    turn,
    first: turn,
    score: {host: 0, guest: 0},
    winner: null,
    moves: 0
  }
}

function flipOk(state, role, index) {
  const result = flip(state, role, index)
  assert.equal(result.ok, true, `翻牌应该成功：${result.error || ''}`)
  return result
}

test('开局：16 张牌、8 对，每种图案正好两张', () => {
  const state = createState({rng: () => 0.42})
  assert.equal(state.deck.length, COLS * ROWS)
  const count = new Array(PAIRS).fill(0)
  for (const value of state.deck) count[value] += 1
  assert.deepEqual(count, new Array(PAIRS).fill(2))
  assert.equal(state.turn, 'host')
  assert.deepEqual(state.open, [])
  assert.equal(state.matched.length, 16)
  assert.equal(state.matched.some(Boolean), false)
})

test('先后手：createState 跟着 first 走', () => {
  assert.equal(createState({first: 'guest'}).turn, 'guest')
  assert.equal(createState({first: 'host'}).turn, 'host')
  assert.equal(createState({first: '乱写'}).turn, 'host')
})

test('翻第一张：亮出来、回合不变', () => {
  const state = custom('host')
  const result = flipOk(state, 'host', 3)
  assert.equal(result.event, 'flip')
  assert.deepEqual(result.state.open, [3])
  assert.equal(result.state.turn, 'host')
  assert.equal(result.state.moves, 1)
})

test('配对成功：两张都收走、得分、继续翻', () => {
  const state = custom('host')
  const first = flipOk(state, 'host', 0)
  const second = flipOk(first.state, 'host', 4)
  assert.equal(second.event, 'match')
  assert.deepEqual(second.state.open, [])
  assert.equal(second.state.matched[0], true)
  assert.equal(second.state.matched[4], true)
  assert.equal(second.state.score.host, 1)
  assert.equal(second.state.turn, 'host', '配对成功后还是自己翻')
})

test('没配上：换人，那一对先亮着，下一个人翻牌时才盖回去', () => {
  const state = custom('host')
  const first = flipOk(state, 'host', 0)
  const second = flipOk(first.state, 'host', 1)
  assert.equal(second.event, 'miss')
  assert.equal(second.state.turn, 'guest')
  assert.deepEqual(second.state.open, [0, 1], '没配上的两张先亮着')
  assert.equal(second.state.score.host, 0)

  const third = flipOk(second.state, 'guest', 2)
  assert.deepEqual(third.state.open, [2], '上一次的牌盖回去了')
  assert.equal(third.state.matched[0], false)
})

test('不能翻：不是自己的回合 / 已配对 / 已翻开 / 不存在的牌 / 已结束', () => {
  const state = custom('host')
  assert.equal(canFlip(state, 'guest', 0).ok, false, '不是自己的回合')
  assert.equal(canFlip(state, 'host', 99).ok, false, '不存在的牌')
  assert.equal(canFlip(state, 'host', -1).ok, false)
  assert.equal(canFlip(state, 'host', 1.5).ok, false)

  const opened = flipOk(state, 'host', 0).state
  assert.equal(canFlip(opened, 'host', 0).ok, false, '已经翻开')

  const matched = flipOk(opened, 'host', 4).state
  assert.equal(canFlip(matched, 'host', 0).ok, false, '已经配对')

  const over = custom('host')
  over.winner = 'host'
  assert.equal(canFlip(over, 'host', 0).ok, false, '已经结束')
  assert.equal(flip(over, 'host', 0).ok, false)
})

test('flip 不修改传进去的状态', () => {
  const state = custom('host')
  const snapshot = JSON.stringify(state)
  flip(state, 'host', 0)
  flip(state, 'host', 4)
  assert.equal(JSON.stringify(state), snapshot)
})

test('牌翻完：配对多的人赢', () => {
  let state = custom('host')
  for (const [a, b] of PAIRS_AT) {
    state = flipOk(state, 'host', a).state
    state = flipOk(state, 'host', b).state
  }
  assert.equal(state.winner, 'host')
  assert.equal(state.score.host, PAIRS)
  assert.equal(state.matched.every(Boolean), true)
  assert.equal(noteFor(state), `配对 ${PAIRS} : 0`)
})

test('牌翻完：一样多算平局', () => {
  let state = custom('host')
  for (const [a, b] of PAIRS_AT.slice(0, 4)) {
    state = flipOk(state, 'host', a).state
    state = flipOk(state, 'host', b).state
  }
  assert.equal(state.score.host, 4)
  // 房主故意翻错（8 和 9 不是一对），轮到客人
  state = flipOk(state, 'host', 8).state
  const miss = flipOk(state, 'host', 9)
  assert.equal(miss.event, 'miss')
  state = miss.state
  // 客人先翻别的（把亮着的那两张盖回去），再把剩下 4 对配完
  for (const [a, b] of [
    [10, 14],
    [8, 12],
    [9, 13],
    [11, 15]
  ]) {
    state = flipOk(state, 'guest', a).state
    state = flipOk(state, 'guest', b).state
  }
  assert.equal(state.score.guest, 4)
  assert.equal(state.winner, 'draw')
  assert.match(noteFor(state), /平分秋色/)
})

/* ---------- 人机 ---------- */

test('人机：刚翻开一张、记得另一半在哪，就直接翻那一张', () => {
  const state = custom('guest')
  state.open = [0]
  const memory = new Map([
    [4, 0],
    [1, 1]
  ])
  assert.equal(chooseFlip(state, 'guest', memory, () => 0), 4)
})

test('人机：记得一对没配上的牌，就先翻其中一张', () => {
  const state = custom('guest')
  const memory = new Map([
    [2, 2],
    [6, 2]
  ])
  assert.equal(chooseFlip(state, 'guest', memory, () => 0), 2)
})

test('人机：什么都不记得就翻一张没见过的', () => {
  const state = custom('guest')
  state.matched[0] = true
  const memory = new Map([[1, 1]])
  const pick = chooseFlip(state, 'guest', memory, () => 0)
  assert.ok(pick !== 0 && pick !== 1, `应该翻没见过的，实际 ${pick}`)
})

test('人机：不是它的回合或已经结束就不给牌', () => {
  assert.equal(chooseFlip(custom('host'), 'guest', new Map()), null)
  const over = custom('guest')
  over.winner = 'host'
  assert.equal(chooseFlip(over, 'guest', new Map()), null)
})

test('人机：不会翻已配对或已经翻开的牌', () => {
  const state = custom('guest')
  state.matched[0] = true
  state.matched[4] = true
  state.open = [1]
  for (const seed of [0, 0.3, 0.7, 0.99]) {
    const pick = chooseFlip(state, 'guest', new Map(), () => seed)
    assert.ok(pick !== 0 && pick !== 4 && pick !== 1, `不该翻 ${pick}`)
    assert.equal(state.matched[pick], false)
  }
})

test('人机：把记得的牌都用上，一整局能正常打完', () => {
  let state = createState({first: 'host', rng: () => 0.3})
  const memory = new Map()
  for (let guard = 0; guard < 200 && !state.winner; guard++) {
    const role = state.turn
    for (const index of state.open) memory.set(index, state.deck[index])
    for (const index of [...memory.keys()]) if (state.matched[index]) memory.delete(index)
    const pick = chooseFlip(state, role, memory, () => 0.5)
    assert.notEqual(pick, null, '轮到自己时应该给出牌位')
    assert.equal(state.matched[pick], false)
    assert.equal(state.open.includes(pick), false)
    state = flipOk(state, role, pick).state
  }
  assert.ok(state.winner, '牌总会翻完')
  assert.equal(state.score.host + state.score.guest, PAIRS)
})

test('房主的三套图案只改变牌面，保留相同的配对位置、得分和人机选择', () => {
  const rng = () => 0.31
  const original = createState({first: 'guest', rng})
  assert.equal(original.variant, 0)
  assert.equal(createState({variant: 13}).variant, 0)
  for (const variant of [0, 1, 2]) {
    let state = createState({first: 'guest', variant, rng})
    assert.deepEqual(state.deck, original.deck)
    assert.equal(chooseFlip(state, 'guest', new Map(), rng), chooseFlip(original, 'guest', new Map(), rng))
    for (let id = 0; id < PAIRS; id++) {
      state = flipOk(state, 'guest', state.deck.indexOf(id)).state
      state = flipOk(state, 'guest', state.deck.lastIndexOf(id)).state
      assert.equal(state.variant, variant)
      assert.equal(state.score.guest, id + 1)
    }
    assert.equal(state.winner, 'guest')
  }
})

test('水果、海岸、星空有 24 个不同的牌面名称和绘制指令', t => {
  const old = globalThis.Path2D
  globalThis.Path2D = class {
    constructor(path) { this.path = path }
    arc(...values) { this.path = values }
  }
  t.after(() => {
    if (old === undefined) delete globalThis.Path2D
    else globalThis.Path2D = old
  })
  const drawings = new Set()
  for (const [variant, theme] of THEMES.entries()) {
    assert.equal(theme.faces.length, PAIRS)
    for (let id = 0; id < PAIRS; id++) {
      const marks = []
      const ctx = {
        setTransform() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
        fill(shape) { marks.push([this.fillStyle, shape.path]) },
        stroke(shape) { marks.push([this.strokeStyle, shape.path]) }
      }
      paintCard({getContext: () => ctx, width: 120, height: 120}, variant, id)
      assert.ok(marks.length > 2)
      drawings.add(JSON.stringify(marks))
    }
  }
  assert.equal(drawings.size, 24)
  assert.equal(new Set(THEMES.flatMap(theme => theme.faces)).size, 24)
})
