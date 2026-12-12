import test from 'node:test'
import assert from 'node:assert/strict'
import {SIZE, EMPTY, BLACK, WHITE, createState, applyMove, undoLast, canUndo, applyUndo, undoRequest, currentUndo, acceptsUndo, checkWin, inBounds, stoneOf, forbiddenReason} from '../js/games/gomoku/logic.js'
import {dropScale} from '../js/games/gomoku/stones.js'
import {chooseMove, createGomokuBot} from '../js/games/gomoku/bot.js'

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

/* ---------------- 禁手（黑方） ---------------- */

/** 一张只有指定黑子的棋盘 */
function boardWith(black = [], white = []) {
  const board = new Array(SIZE * SIZE).fill(EMPTY)
  for (const [r, c] of black) board[r * SIZE + c] = BLACK
  for (const [r, c] of white) board[r * SIZE + c] = WHITE
  return board
}

/** 轮到黑方（房主先手）下的局面 */
function blackTurn(board) {
  return {...createState(), board, turn: 'host', first: 'host', moves: 8}
}

test('禁手：普通落子不是禁手；白方永远没有禁手', () => {
  assert.equal(forbiddenReason(boardWith(), 7, 7), '', '空盘随便下')
  assert.equal(forbiddenReason(boardWith([[7, 5], [7, 6]]), 7, 7), '', '只有一个活三不算禁手')
  assert.equal(forbiddenReason(boardWith([[7, 5], [7, 6], [5, 7], [6, 7]]), 7, 7, WHITE), '', '白方双三也允许')
  assert.equal(forbiddenReason(boardWith(), 7, 7, WHITE), '')
  assert.equal(forbiddenReason(boardWith([[7, 7]]), 7, 7), '', '已经有子的点不算禁手（由落子规则拒绝）')
})

test('禁手：长连（六子以上）', () => {
  const board = boardWith([[7, 2], [7, 3], [7, 4], [7, 5], [7, 6]])
  assert.match(forbiddenReason(board, 7, 7), /长连/)
  const result = applyMove(blackTurn(board), 'host', 7, 7)
  assert.equal(result.ok, false)
  assert.match(result.error, /长连/)
  assert.equal(result.state.board[7 * SIZE + 7], EMPTY, '被拒绝的落子不会改变棋盘')
})

test('禁手：双三（两个活三）', () => {
  // 横、竖各一个活三：落 (7,7) 会同时造出两个
  const board = boardWith([[7, 5], [7, 6], [5, 7], [6, 7]])
  assert.match(forbiddenReason(board, 7, 7), /双三/)
  assert.equal(applyMove(blackTurn(board), 'host', 7, 7).ok, false)
})

test('禁手：双四（两个四）', () => {
  const board = boardWith([[7, 5], [7, 6], [7, 8], [5, 7], [6, 7], [8, 7]])
  assert.match(forbiddenReason(board, 7, 7), /双四/)
  assert.equal(applyMove(blackTurn(board), 'host', 7, 7).ok, false)
})

test('禁手：成五优先——同时成五和双三时不算禁手，而且直接获胜', () => {
  const board = boardWith([[7, 4], [7, 5], [7, 6], [7, 8], [5, 7], [6, 7]])
  assert.equal(forbiddenReason(board, 7, 7), '')
  const result = applyMove(blackTurn(board), 'host', 7, 7)
  assert.equal(result.ok, true)
  assert.equal(result.state.winner, 'host')
  assert.equal(result.state.winLine.length, 5)
})

test('禁手：白方下出六连不算禁手，直接获胜', () => {
  const board = boardWith([], [[7, 2], [7, 3], [7, 4], [7, 5], [7, 6]])
  const state = {...createState(), board, turn: 'guest', first: 'host', moves: 9}
  const result = applyMove(state, 'guest', 7, 7)
  assert.equal(result.ok, true)
  assert.equal(result.state.winner, 'guest')
  assert.ok(result.state.winLine.length >= 5)
})

test('禁手：人机执黑时不会选禁手点', () => {
  const board = boardWith([[7, 5], [7, 6], [5, 7], [6, 7]], [[0, 0]])
  const state = {...createState(), board, turn: 'host', first: 'host', moves: 5, winner: null}
  for (let i = 0; i < 20; i++) {
    const move = chooseMove(state, 'host', i % 2 ? 'hard' : 'normal', () => i / 20)
    assert.ok(move, '应该给出一个落点')
    assert.equal(forbiddenReason(board, move.r, move.c, BLACK), '', `人机不该下禁手点 (${move.r}, ${move.c})`)
  }
})

test('落子轻弹先放大再恢复，30、60 和 120Hz 以同一时间归位', () => {
  for (const hz of [30, 60, 120]) {
    const frames = Array.from({length: hz / 3}, (_, frame) => dropScale(frame * 1000 / hz))
    assert.ok(frames[0] > 0 && frames[0] < 1)
    assert.ok(Math.max(...frames) > 1.1 && Math.max(...frames) < 1.2)
    assert.equal(frames[frames.length - 1], 1)
  }
  assert.equal(dropScale(205), 1)
})

test('悔棋必须匹配请求者、局号、手数与请求编号，落回原点也不能复用旧响应', () => {
  const state = applyMove(createState(), 'host', 7, 7).state
  const req = undoRequest(state, 'host', 345, 1)
  const reply = {...req, type: 'res', ok: true}
  const valid = (input, board = state) => acceptsUndo(req, input, board, 'host', 345)
  assert.equal(valid(reply), true)
  assert.equal(undoRequest(state, 'guest', 345, 1), null)
  assert.equal(currentUndo(req, state, 'guest', 345), false)
  assert.equal(currentUndo(req, state, 'host', 346), false)
  for (const bad of [{ok: false}, {type: 'req'}, {serial: 2}, {role: 'guest'}, {roundId: 4}, {revision: 'old'}]) {
    assert.equal(valid({...reply, ...bad}), false)
  }
  const advanced = applyMove(state, 'guest', 6, 7).state
  assert.equal(valid(reply, advanced), false)
  const undone = applyUndo(state, 'host').state
  const replay = applyMove(undone, 'host', 7, 7).state
  assert.equal(valid(reply, undone), false)
  assert.equal(valid(reply, replay), false)
})

test('人机即将落子时请求悔棋，暂停落子并仅扣请求者一次，重下后恢复', t => {
  t.mock.timers.enable({apis: ['setTimeout']})
  t.mock.method(Math, 'random', () => 0)
  let state = applyMove(createState(), 'host', 7, 7).state
  const req = undoRequest(state, 'host', 99, 2)
  const left = state.undoLeft
  const sent = []
  const bot = createGomokuBot({ctx: {
    state: () => state, live: () => true,
    botSend(name, data) {
      sent.push(name)
      if (name === 'undo') {
        assert.equal(acceptsUndo(req, data, state, 'host', 99), true)
        state = applyUndo(state, data.role).state
      }
    }
  }})
  bot.update()
  t.mock.timers.tick(570)
  bot.onAction('undo', req)
  bot.update()
  t.mock.timers.tick(100)
  assert.deepEqual(sent, [])
  t.mock.timers.tick(80)
  bot.update()
  t.mock.timers.tick(1200)
  assert.deepEqual(sent, ['undo'])
  assert.equal(state.moves, 0)
  assert.equal(state.turn, 'host')
  assert.deepEqual(state.undoLeft, {host: left.host - 1, guest: left.guest})
  state = applyMove(state, 'host', 6, 6).state
  bot.update()
  t.mock.timers.tick(1100)
  assert.deepEqual(sent, ['undo', 'move'])
  bot.destroy()
})
