import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DOTS,
  BOXES,
  EMPTY,
  BLACK,
  WHITE,
  createState,
  applyMove,
  score,
  stoneOf,
  edgeIndex,
  edgeKey,
  isEdgeSet,
  inBounds,
  boxesCompleted,
  boxesOpened,
  totalEdges
} from '../js/games/dots/logic.js'
import {strokeProgress, pickEdge} from '../js/games/dots/view.js'
import {chooseMove, chainCost} from '../js/games/dots/bot.js'

/** 造一个指定局面的状态（测试用：直接摆好已连的边） */
function build({dots = DOTS, first = 'host', turn = 'host', edges = [], boxes = []}) {
  const state = createState({first, dots})
  for (const [type, r, c] of edges) state[type][edgeIndex(state, type, r, c)] = BLACK
  const size = dots - 1
  for (const [br, bc, owner] of boxes) state.boxes[br * size + bc] = owner
  state.turn = turn
  return state
}

/** 棋盘上所有边（横边在前，纵边在后） */
function allEdgesOf(dots) {
  const list = []
  for (let r = 0; r < dots; r++) {
    for (let c = 0; c < dots - 1; c++) list.push(['h', r, c])
  }
  for (let r = 0; r < dots - 1; r++) {
    for (let c = 0; c < dots; c++) list.push(['v', r, c])
  }
  return list
}

/** 按顺序把边连完（角色始终跟着回合走） */
function playAll(state, order) {
  let cur = state
  for (const [type, r, c] of order) {
    const res = applyMove(cur, cur.turn, type, r, c)
    assert.equal(res.ok, true, `这一步应该能连：${res.error || ''}`)
    cur = res.state
  }
  return cur
}

test('初始状态：没有边、没有格子，房主先手', () => {
  const state = createState()
  assert.equal(state.t, 'dots')
  assert.equal(state.dots, DOTS)
  assert.equal(state.h.length, DOTS * BOXES)
  assert.equal(state.v.length, BOXES * DOTS)
  assert.equal(state.boxes.length, BOXES * BOXES)
  assert.ok(state.h.every((v) => v === EMPTY), '横边都没连')
  assert.ok(state.v.every((v) => v === EMPTY), '纵边都没连')
  assert.ok(state.boxes.every((v) => v === EMPTY), '格子都没占')
  assert.equal(state.turn, 'host')
  assert.equal(state.first, 'host')
  assert.equal(state.moves, 0)
  assert.equal(state.winner, null)
  assert.equal(state.lastEdge, null)
  assert.deepEqual(score(state), {host: 0, guest: 0})
  assert.equal(totalEdges(state), 60)
})

test('先后手：交换后客人先手并执黑', () => {
  const swapped = createState({first: 'guest'})
  assert.equal(swapped.turn, 'guest')
  assert.equal(swapped.first, 'guest')
  assert.equal(stoneOf('guest', swapped.first), BLACK, '先手执黑')
  assert.equal(stoneOf('host', swapped.first), WHITE)
  const early = applyMove(swapped, 'host', 'h', 0, 0)
  assert.equal(early.ok, false, '客人先手时房主不能抢')
  const good = applyMove(swapped, 'guest', 'h', 0, 0)
  assert.equal(good.ok, true)
  assert.equal(good.state.h[edgeIndex(swapped, 'h', 0, 0)], BLACK)
})

test('连一条普通边：换手，并记下最后一条边', () => {
  const state = createState()
  const first = applyMove(state, 'host', 'h', 0, 0)
  assert.equal(first.ok, true)
  assert.equal(first.state.h[edgeIndex(state, 'h', 0, 0)], BLACK)
  assert.equal(isEdgeSet(first.state, 'h', 0, 0), true)
  assert.equal(first.state.turn, 'guest', '没补到格子就换手')
  assert.equal(first.state.moves, 1)
  assert.deepEqual(first.state.lastEdge, {type: 'h', r: 0, c: 0})
  assert.deepEqual(score(first.state), {host: 0, guest: 0})

  const second = applyMove(first.state, 'guest', 'v', 1, 1)
  assert.equal(second.ok, true)
  assert.equal(second.state.v[edgeIndex(state, 'v', 1, 1)], WHITE)
  assert.equal(second.state.turn, 'host')
  assert.equal(second.state.moves, 2)
})

test('连成第四面：补全格子归自己，回合不变', () => {
  // 3×3 个点的小棋盘：左上格子已经有三条边（h00 / h10 / v01）
  const state = build({dots: 3, edges: [['h', 0, 0], ['h', 1, 0], ['v', 0, 1]]})
  assert.equal(boxesCompleted(state, 'v', 0, 0), 1, '这条边能补满一个格子')
  const result = applyMove(state, 'host', 'v', 0, 0)
  assert.equal(result.ok, true)
  assert.equal(result.state.boxes[0], BLACK, '格子归连上这条边的人')
  assert.equal(result.state.turn, 'host', '补到格子继续自己的回合')
  assert.deepEqual(score(result.state), {host: 1, guest: 0})
})

test('一条边补两个格子', () => {
  // 中间那条纵边 v(0,1) 同时挨着左上、右上两个格子
  const state = build({
    dots: 3,
    edges: [['h', 0, 0], ['h', 1, 0], ['v', 0, 0], ['h', 0, 1], ['h', 1, 1], ['v', 0, 2]]
  })
  assert.equal(boxesCompleted(state, 'v', 0, 1), 2)
  const result = applyMove(state, 'host', 'v', 0, 1)
  assert.equal(result.ok, true)
  assert.equal(result.state.boxes[0], BLACK)
  assert.equal(result.state.boxes[1], BLACK)
  assert.equal(result.state.turn, 'host')
  assert.deepEqual(score(result.state), {host: 2, guest: 0})
})

test('非法连边被拒绝：不换手、不改状态', () => {
  const state = createState()
  const notYourTurn = applyMove(state, 'guest', 'h', 0, 0)
  assert.equal(notYourTurn.ok, false, '不是自己的回合')
  assert.equal(notYourTurn.state, state, '失败时状态是原对象')
  assert.match(notYourTurn.error, /还没轮到你/)

  const outRow = applyMove(state, 'host', 'h', -1, 0)
  assert.equal(outRow.ok, false, '横边越界')
  assert.match(outRow.error, /棋盘外/)
  const outCol = applyMove(state, 'host', 'v', 0, DOTS)
  assert.equal(outCol.ok, false, '纵边越界')
  assert.match(outCol.error, /棋盘外/)
  const badType = applyMove(state, 'host', 'x', 0, 0)
  assert.equal(badType.ok, false, '没有这种边')
  assert.match(badType.error, /不存在/)

  const after = applyMove(state, 'host', 'h', 0, 0).state
  const again = applyMove(after, 'guest', 'h', 0, 0)
  assert.equal(again.ok, false, '同一条边不能连两次')
  assert.match(again.error, /已经连过/)
  assert.equal(again.state, after)
})

test('边连满时结算：格子多的一方获胜', () => {
  const finished = playAll(createState(), allEdgesOf(DOTS))
  assert.equal(finished.moves, totalEdges(finished))
  assert.ok(finished.winner, '棋盘满了要判胜负')
  assert.notEqual(finished.winner, 'draw', '25 个格子不会平局')
  const s = score(finished)
  assert.equal(s.host + s.guest, BOXES * BOXES, '格子都被占满了')
  const expect = s.host > s.guest ? 'host' : 'guest'
  assert.equal(finished.winner, expect)
  const after = applyMove(finished, finished.turn, 'h', 0, 0)
  assert.equal(after.ok, false, '结束之后不能再连')
  assert.match(after.error, /已经结束/)
})

test('边连满时结算：一样多算平局', () => {
  // 3×3 个点的小棋盘（4 个格子），按脚本走正好 2 : 2
  const script = [
    ['host', 'h', 0, 0],
    ['guest', 'h', 0, 1],
    ['host', 'h', 1, 0],
    ['guest', 'h', 1, 1],
    ['host', 'v', 0, 1],
    ['guest', 'v', 0, 2],
    ['guest', 'v', 1, 0],
    ['host', 'v', 0, 0],
    ['host', 'v', 1, 1],
    ['guest', 'h', 2, 0],
    ['guest', 'v', 1, 2],
    ['host', 'h', 2, 1]
  ]
  let state = createState({dots: 3})
  for (const [role, type, r, c] of script) {
    assert.equal(state.turn, role, `这一步轮到 ${role}`)
    const res = applyMove(state, role, type, r, c)
    assert.equal(res.ok, true, res.error)
    state = res.state
  }
  assert.equal(state.moves, 12, '边全部连完')
  assert.deepEqual(score(state), {host: 2, guest: 2})
  assert.equal(state.winner, 'draw')
})

test('score：按格子归属统计双方', () => {
  const state = build({
    dots: 3,
    boxes: [
      [0, 0, BLACK],
      [0, 1, WHITE],
      [1, 0, BLACK],
      [1, 1, WHITE]
    ]
  })
  assert.deepEqual(score(state), {host: 2, guest: 2})
  // 交换先后手时，黑方变成客人
  const swapped = build({
    dots: 3,
    first: 'guest',
    boxes: [
      [0, 0, BLACK],
      [0, 1, WHITE]
    ]
  })
  assert.deepEqual(score(swapped), {host: 1, guest: 1})
})

test('boxesCompleted：只有补满第四面才算补到格子', () => {
  const state = build({dots: 3, edges: [['h', 0, 0], ['h', 1, 0], ['v', 0, 1]]})
  assert.equal(boxesCompleted(state, 'v', 0, 0), 1, '补满一格')
  assert.equal(boxesCompleted(state, 'h', 0, 1), 0, '只挨着半拉格子')
  assert.equal(boxesCompleted(state, 'v', 0, 1), 0, '这条边已经连过了')
  assert.equal(boxesCompleted(state, 'h', 9, 0), 0, '越界的边')
  assert.equal(boxesOpened(state, 'v', 0, 0), 0, '补满不等于送出去')
})

test('edgeKey / inBounds / isEdgeSet 的边界', () => {
  const state = createState()
  assert.equal(edgeKey('h', 1, 2), 'h:1:2')
  assert.equal(inBounds(state, 'h', 0, 0), true)
  assert.equal(inBounds(state, 'h', 0, BOXES), false, '横向边没有第 BOXES 列')
  assert.equal(inBounds(state, 'v', BOXES, 0), false, '纵向边没有第 BOXES 行')
  assert.equal(inBounds(state, 'v', 0, DOTS - 1), true)
  assert.equal(isEdgeSet(state, 'h', 0, 0), false)
})

test('确定性：同样的输入得到同样的状态，而且不改原状态', () => {
  const a = applyMove(createState(), 'host', 'h', 2, 3)
  const b = applyMove(createState(), 'host', 'h', 2, 3)
  assert.deepEqual(a.state, b.state)
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state))

  const c = applyMove(a.state, 'guest', 'v', 1, 1)
  const d = applyMove(b.state, 'guest', 'v', 1, 1)
  assert.deepEqual(c.state, d.state)

  const state = createState()
  const snapshot = JSON.stringify(state)
  applyMove(state, 'host', 'h', 0, 0)
  applyMove(state, 'host', 'v', 0, 0)
  assert.equal(JSON.stringify(state), snapshot, 'applyMove 不修改传进去的状态')
})

/* ---------- 人机 ---------- */

// 有安全边（不会送出第三面）的局面：guest 可以补左上角的格子
const TAKE_STATE = build({dots: 3, turn: 'guest', edges: [['h', 0, 0], ['h', 1, 0], ['v', 0, 1]]})

// 没有安全边的局面：每条边都会送出第三面（4×4 个点，边框全连 + 两条中间横边）
const FORCED_EDGES = [
  ['h', 0, 0],
  ['h', 0, 1],
  ['h', 0, 2],
  ['h', 3, 0],
  ['h', 3, 1],
  ['h', 3, 2],
  ['v', 0, 0],
  ['v', 1, 0],
  ['v', 2, 0],
  ['v', 0, 3],
  ['v', 1, 3],
  ['v', 2, 3],
  ['h', 1, 1],
  ['h', 2, 1]
]
const FORCED_STATE = build({dots: 4, turn: 'guest', edges: FORCED_EDGES})

test('人机：能补格时一定补', () => {
  for (const level of ['normal', 'hard']) {
    const move = chooseMove(TAKE_STATE, 'guest', level)
    assert.ok(move, '应该给出一条边')
    assert.equal(boxesCompleted(TAKE_STATE, move.type, move.r, move.c), 1, '人机要补满格子')
  }
})

test('人机：一次能补两格时优先补两格', () => {
  const state = build({
    dots: 3,
    turn: 'guest',
    edges: [['h', 0, 0], ['h', 1, 0], ['v', 0, 0], ['h', 0, 1], ['h', 1, 1], ['v', 0, 2]]
  })
  const move = chooseMove(state, 'guest', 'normal')
  assert.ok(move)
  assert.equal(boxesCompleted(state, move.type, move.r, move.c), 2, '两条边的补格数一样时挑补两格那条')
})

test('人机：不补格时不会主动送出第三面', () => {
  // 这个局面里既有安全的边，也有没有安全边的边（没有任何格子能被补满）
  const state = build({
    dots: 3,
    turn: 'guest',
    edges: [['h', 0, 0], ['v', 0, 0], ['h', 0, 1], ['h', 2, 0], ['v', 1, 0], ['h', 2, 1]]
  })
  const unsafe = []
  for (const [type, r, c] of allEdgesOf(3)) {
    if (isEdgeSet(state, type, r, c)) continue
    if (boxesOpened(state, type, r, c) > 0) unsafe.push([type, r, c])
  }
  assert.ok(unsafe.length, '这个局面里应该有会送出第三面的边')
  const safe = allEdgesOf(3).filter(([type, r, c]) => !isEdgeSet(state, type, r, c) && boxesOpened(state, type, r, c) === 0)
  assert.ok(safe.length, '也应该有安全的边')

  for (const level of ['normal', 'hard']) {
    const move = chooseMove(state, 'guest', level)
    assert.ok(move)
    assert.equal(boxesOpened(state, move.type, move.r, move.c), 0, `${level} 档不该送出第三面`)
  }
})

test('人机：实在没有安全边时也会给一条边', () => {
  for (const level of ['normal', 'hard']) {
    const move = chooseMove(FORCED_STATE, 'guest', level)
    assert.ok(move, `${level} 档也要给一条边`)
    assert.equal(isEdgeSet(FORCED_STATE, move.type, move.r, move.c), false, '不能连已经连过的边')
    assert.ok(boxesOpened(FORCED_STATE, move.type, move.r, move.c) > 0, '这个局面没有安全边')
  }
})

test('人机：hard 会数链子，normal 只看眼前', () => {
  const hardMove = chooseMove(FORCED_STATE, 'guest', 'hard')
  const normalMove = chooseMove(FORCED_STATE, 'guest', 'normal', () => 0)
  const hardCost = chainCost(FORCED_STATE, hardMove.type, hardMove.r, hardMove.c)
  const normalCost = chainCost(FORCED_STATE, normalMove.type, normalMove.r, normalMove.c)
  assert.ok(hardCost < normalCost, `hard 应该挑链子更短的那条（${hardCost} vs ${normalCost}）`)
  assert.ok(hardMove.type === 'v' && (hardMove.r === 1 || hardMove.r === 0), 'hard 走中间那条链短的边')
})

test('人机：不是它的回合或者已经结束就不给边', () => {
  assert.equal(chooseMove(createState(), 'guest', 'normal'), null)
  const over = createState()
  over.winner = 'host'
  assert.equal(chooseMove(over, 'guest', 'normal'), null)
})

test('人机：给的边一定合法，而且能走完整局', () => {
  let state = createState()
  for (let guard = 0; guard < 200 && !state.winner; guard++) {
    const move = chooseMove(state, state.turn, 'normal', () => 0.5)
    assert.ok(move, '轮到自己时应该有边可连')
    assert.ok(inBounds(state, move.type, move.r, move.c), '边要在棋盘上')
    assert.equal(isEdgeSet(state, move.type, move.r, move.c), false, '不能连已经连过的边')
    const res = applyMove(state, state.turn, move.type, move.r, move.c)
    assert.equal(res.ok, true, res.error)
    state = res.state
  }
  assert.ok(state.winner, '棋局一定会结束')
  assert.equal(state.moves, totalEdges(state))
})

test('铅笔线先行，再铺格色，刷新率变化时最终都完整显示', () => {
  assert.deepEqual(strokeProgress(0), {edge: 0, fill: 0})
  assert.ok(strokeProgress(90).edge > 0.5)
  assert.equal(strokeProgress(90).fill, 0)
  assert.equal(strokeProgress(140).edge, 1)
  assert.ok(strokeProgress(140).fill > 0 && strokeProgress(140).fill < 1)
  for (const hz of [30, 60, 120]) {
    const finished = Math.ceil(hz * 0.296) * 1000 / hz
    assert.deepEqual(strokeProgress(finished), {edge: 1, fill: 1})
  }
})

test('密集点位选边：抓取最近的有效边，忽略格心、交点、等距和占用操作', () => {
  const state = build({dots: 4, edges: [['v', 1, 2]]})
  assert.deepEqual(pickEdge(state, 2.48, 3.07), {type: 'h', r: 3, c: 2})
  assert.deepEqual(pickEdge(state, -.09, 1.4), {type: 'v', r: 1, c: 0})
  assert.deepEqual(pickEdge(state, 1.24, 1.11), {type: 'h', r: 1, c: 1})
  assert.deepEqual(pickEdge(state, 1.11, 1.24), {type: 'v', r: 1, c: 1})
  for (const [x, y] of [[1, 1], [1.5, 2.5], [1.2, 1.2], [2, 1.5], [-1, 1], [4, 2]]) {
    assert.equal(pickEdge(state, x, y), null)
  }
})
