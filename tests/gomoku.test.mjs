import test from 'node:test'
import assert from 'node:assert/strict'
import {SIZE, EMPTY, BLACK, WHITE, createState, applyMove, undoLast, canUndo, applyUndo, checkWin, inBounds, stoneOf} from '../js/games/gomoku/logic.js'

test('初始状态：空棋盘、房主先行', () => {
  const state = createState()
  assert.equal(state.board.length, SIZE * SIZE)
  assert.ok(state.board.every((v) => v === EMPTY))
  assert.equal(state.turn, 'host')
  assert.equal(state.moves, 0)
  assert.equal(state.winner, null)
})

test('落子后轮换，并记录最后一手', () => {
  const first = applyMove(createState(), 'host', 7, 7)
  assert.equal(first.ok, true)
  assert.equal(first.state.board[7 * SIZE + 7], BLACK)
  assert.equal(first.state.turn, 'guest')
  assert.deepEqual(first.state.lastMove, [7, 7])
  assert.equal(first.state.moves, 1)

  const second = applyMove(first.state, 'guest', 0, 0)
  assert.equal(second.ok, true)
  assert.equal(second.state.board[0], WHITE)
  assert.equal(second.state.turn, 'host')
})

test('非法落子被拒绝且不改变状态', () => {
  const state = createState()
  assert.equal(applyMove(state, 'guest', 7, 7).ok, false, '还没轮到客人')
  assert.equal(applyMove(state, 'host', -1, 3).ok, false, '越界')
  assert.equal(applyMove(state, 'host', 3, SIZE).ok, false, '越界')

  const after = applyMove(state, 'host', 7, 7).state
  assert.equal(applyMove(after, 'guest', 7, 7).ok, false, '已有棋子')
  assert.equal(applyMove(after, 'guest', 7, 7).state, after)
})

test('横、竖、斜四个方向都能判定五连', () => {
  const board = new Array(SIZE * SIZE).fill(EMPTY)
  for (let i = 0; i < 5; i++) board[7 * SIZE + 3 + i] = BLACK
  assert.equal(checkWin(board, 7, 5, BLACK)?.length, 5, '横向')

  const vertical = new Array(SIZE * SIZE).fill(EMPTY)
  for (let i = 0; i < 5; i++) vertical[(2 + i) * SIZE + 4] = WHITE
  assert.equal(checkWin(vertical, 4, 4, WHITE)?.length, 5, '纵向')

  const down = new Array(SIZE * SIZE).fill(EMPTY)
  for (let i = 0; i < 5; i++) down[(3 + i) * SIZE + (3 + i)] = BLACK
  assert.equal(checkWin(down, 5, 5, BLACK)?.length, 5, '右下斜')

  const up = new Array(SIZE * SIZE).fill(EMPTY)
  for (let i = 0; i < 5; i++) up[(9 - i) * SIZE + (3 + i)] = WHITE
  assert.equal(checkWin(up, 7, 5, WHITE)?.length, 5, '右上斜')

  const four = new Array(SIZE * SIZE).fill(EMPTY)
  for (let i = 0; i < 4; i++) four[7 * SIZE + 3 + i] = BLACK
  assert.equal(checkWin(four, 7, 5, BLACK), null, '四连不算赢')
})

test('下满五连即判胜，之后不能再落子', () => {
  let state = createState()
  const hostMoves = [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]]
  const guestMoves = [[8, 3], [8, 4], [8, 5], [8, 6]]
  for (let i = 0; i < 4; i++) {
    state = applyMove(state, 'host', ...hostMoves[i]).state
    state = applyMove(state, 'guest', ...guestMoves[i]).state
  }
  const last = applyMove(state, 'host', ...hostMoves[4])
  assert.equal(last.ok, true)
  assert.equal(last.state.winner, 'host')
  assert.equal(last.state.winLine.length, 5)
  assert.equal(applyMove(last.state, 'guest', 0, 0).ok, false)
})

test('悔棋撤销最后一手并恢复轮次', () => {
  const first = applyMove(createState(), 'host', 7, 7).state
  const second = applyMove(first, 'guest', 8, 8).state
  const undone = undoLast(second)
  assert.equal(undone.ok, true)
  assert.equal(undone.state.board[8 * SIZE + 8], EMPTY)
  assert.equal(undone.state.board[7 * SIZE + 7], BLACK)
  assert.equal(undone.state.turn, 'guest')
  assert.equal(undone.state.moves, 1)
  assert.deepEqual(undone.state.lastMove, [7, 7])
  assert.equal(undoLast(createState()).ok, false, '没有棋可悔')
})

test('悔棋规则：只能撤回自己刚下的一手', () => {
  let state = createState()
  assert.equal(state.undoLeft.host, 3)
  assert.equal(state.undoLeft.guest, 3)

  // 还没下过：谁都悔不了
  assert.equal(canUndo(state, 'host').ok, false)
  assert.equal(canUndo(state, 'guest').ok, false)

  state = applyMove(state, 'host', 7, 7).state
  // 房主刚下完：可以撤回自己这一手；客人还没下过，不能悔
  assert.equal(canUndo(state, 'host').ok, true)
  assert.equal(canUndo(state, 'guest').ok, false)

  state = applyMove(state, 'guest', 8, 8).state
  // 客人刚下完：客人可以悔；房主现在轮到他下，不能悔
  assert.equal(canUndo(state, 'guest').ok, true)
  assert.equal(canUndo(state, 'host').ok, false)
})

test('悔棋执行：撤回最后一手、轮次回到自己、扣一次机会', () => {
  const state = applyMove(createState(), 'host', 7, 7).state
  const result = applyUndo(state, 'host')
  assert.equal(result.ok, true)
  assert.equal(result.state.moves, 0)
  assert.equal(result.state.board[7 * SIZE + 7], EMPTY)
  assert.equal(result.state.turn, 'host')
  assert.equal(result.state.undoLeft.host, 2)
  assert.equal(result.state.undoLeft.guest, 3)
})

test('悔棋次数用完就不能再悔', () => {
  let state = createState()
  for (let i = 0; i < 3; i++) {
    state = applyMove(state, 'host', 0, i).state
    const result = applyUndo(state, 'host')
    assert.equal(result.ok, true)
    state = result.state
  }
  assert.equal(state.undoLeft.host, 0)
  state = applyMove(state, 'host', 1, 0).state
  const result = applyUndo(state, 'host')
  assert.equal(result.ok, false)
  assert.match(result.error, /用完/)
})

test('对局结束后不能悔棋', () => {
  let state = createState()
  const hostMoves = [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]]
  const guestMoves = [[8, 3], [8, 4], [8, 5], [8, 6]]
  for (let i = 0; i < 4; i++) {
    state = applyMove(state, 'host', ...hostMoves[i]).state
    state = applyMove(state, 'guest', ...guestMoves[i]).state
  }
  state = applyMove(state, 'host', ...hostMoves[4]).state
  assert.equal(state.winner, 'host')
  assert.equal(canUndo(state, 'host').ok, false)
  assert.equal(applyUndo(state, 'host').ok, false)
})

test('inBounds 边界判断', () => {
  assert.equal(inBounds(0, 0), true)
  assert.equal(inBounds(SIZE - 1, SIZE - 1), true)
  assert.equal(inBounds(SIZE, 0), false)
  assert.equal(inBounds(0, -1), false)
})

test('先后手：默认房主先手；交换后客人先手并执黑', () => {
  const base = createState()
  assert.equal(base.turn, 'host')
  assert.equal(base.first, 'host')
  assert.equal(stoneOf('host'), BLACK)
  assert.equal(stoneOf('guest'), WHITE)

  const swapped = createState({first: 'guest'})
  assert.equal(swapped.turn, 'guest')
  assert.equal(swapped.first, 'guest')
  assert.equal(stoneOf('guest', swapped.first), BLACK, '先手执黑')
  assert.equal(stoneOf('host', swapped.first), WHITE)

  // 客人先手时：房主不能抢，客人落的是黑子
  const early = applyMove(swapped, 'host', 7, 7)
  assert.equal(early.ok, false)
  const good = applyMove(swapped, 'guest', 7, 7)
  assert.equal(good.ok, true)
  assert.equal(good.state.board[7 * SIZE + 7], BLACK)
  assert.equal(good.state.turn, 'host')

  // 交换先后手不影响悔棋规则
  const after = applyMove(good.state, 'host', 7, 8)
  assert.equal(after.ok, true)
  assert.equal(after.state.board[7 * SIZE + 8], WHITE)
})
