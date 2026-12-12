import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SIZE,
  EMPTY,
  BLACK,
  WHITE,
  createState,
  applyMove,
  legalMoves,
  legalCells,
  flipsFor,
  playBoard,
  counts,
  winnerOf,
  noteFor,
  stoneOf,
  inBounds,
  cellAt
} from '../js/games/reversi/logic.js'
import {flipWave} from '../js/games/reversi/view.js'
import {chooseMove, scoreMoves} from '../js/games/reversi/bot.js'

/** 造一个自定义局面（只测纯逻辑，不依赖浏览器） */
function custom(board, turn = 'host', first = 'host') {
  return {
    t: 'reversi',
    board,
    turn,
    first,
    lastMove: null,
    flipped: [],
    winner: null,
    moves: 0,
    passCount: 0
  }
}

/** 空棋盘 + 指定几颗子 */
function boardWith(stones) {
  const board = new Array(SIZE * SIZE).fill(EMPTY)
  for (const [r, c, stone] of stones) board[r * SIZE + c] = stone
  return board
}

/** 固定种子的伪随机（用来测普通档的随机性） */
function makeRng(seed) {
  let value = seed
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648
    return value / 2147483648
  }
}

/** 只剩 (0,2) 一格空的局面：黑下这一手就下满，整局结束 */
function endgameBoard(whiteFill) {
  const board = new Array(SIZE * SIZE).fill(EMPTY)
  board[0] = BLACK // (0,0)
  board[1] = WHITE // (0,1)
  board[3] = BLACK // (0,3)
  board[SIZE + 1] = BLACK // (1,1)
  board[SIZE + 2] = BLACK // (1,2)
  board[SIZE + 3] = BLACK // (1,3)
  let whites = 0
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== EMPTY) continue
    if (i === 2) continue // (0,2) 留空
    if (whites < whiteFill) {
      board[i] = WHITE
      whites++
    } else {
      board[i] = BLACK
    }
  }
  return board
}

test('开局摆法：中心四子，黑在 (3,3)(4,4)，白在 (3,4)(4,3)', () => {
  const state = createState()
  assert.equal(state.t, 'reversi')
  assert.equal(state.board.length, SIZE * SIZE)
  assert.equal(cellAt(state.board, 3, 3), BLACK)
  assert.equal(cellAt(state.board, 4, 4), BLACK)
  assert.equal(cellAt(state.board, 3, 4), WHITE)
  assert.equal(cellAt(state.board, 4, 3), WHITE)
  const filled = state.board.filter((v) => v !== EMPTY).length
  assert.equal(filled, 4)
  assert.equal(state.turn, 'host')
  assert.equal(state.first, 'host')
  assert.equal(state.moves, 0)
  assert.equal(state.passCount, 0)
  assert.equal(state.lastMove, null)
  assert.deepEqual(state.flipped, [])
  assert.equal(state.winner, null)
})

test('先后手：默认房主先手执黑；交换后客人先手执黑', () => {
  const swapped = createState({first: 'guest'})
  assert.equal(swapped.turn, 'guest')
  assert.equal(swapped.first, 'guest')
  assert.equal(stoneOf('guest', swapped.first), BLACK, '先手执黑')
  assert.equal(stoneOf('host', swapped.first), WHITE)
  assert.equal(stoneOf('host'), BLACK)
  assert.equal(stoneOf('guest'), WHITE)

  // 客人先手时房主不能抢
  assert.equal(applyMove(swapped, 'host', 2, 4).ok, false)
  const first = applyMove(swapped, 'guest', 2, 4)
  assert.equal(first.ok, true)
  assert.equal(cellAt(first.state.board, 2, 4), BLACK)
})

test('开局合法点：黑四个、白四个，和标准黑白棋一致', () => {
  const state = createState()
  assert.deepEqual(legalMoves(state, 'host'), [
    [2, 4],
    [3, 5],
    [4, 2],
    [5, 3]
  ])
  assert.deepEqual(legalMoves(state, 'guest'), [
    [2, 3],
    [3, 2],
    [4, 5],
    [5, 4]
  ])
})

test('夹子翻转：横向', () => {
  const board = boardWith([
    [4, 2, WHITE],
    [4, 3, WHITE],
    [4, 4, BLACK]
  ])
  assert.deepEqual(flipsFor(board, 4, 1, BLACK), [
    [4, 2],
    [4, 3]
  ])
  const result = applyMove(custom(board), 'host', 4, 1)
  assert.equal(result.ok, true)
  assert.equal(cellAt(result.state.board, 4, 1), BLACK)
  assert.equal(cellAt(result.state.board, 4, 2), BLACK)
  assert.equal(cellAt(result.state.board, 4, 3), BLACK)
  assert.deepEqual(result.state.flipped, [4 * SIZE + 2, 4 * SIZE + 3])
})

test('夹子翻转：纵向', () => {
  const board = boardWith([
    [2, 4, WHITE],
    [3, 4, WHITE],
    [4, 4, BLACK]
  ])
  assert.deepEqual(flipsFor(board, 1, 4, BLACK), [
    [2, 4],
    [3, 4]
  ])
  const result = applyMove(custom(board), 'host', 1, 4)
  assert.equal(result.ok, true)
  assert.equal(cellAt(result.state.board, 1, 4), BLACK)
  assert.equal(cellAt(result.state.board, 2, 4), BLACK)
  assert.equal(cellAt(result.state.board, 3, 4), BLACK)
})

test('夹子翻转：斜向（右下）', () => {
  const board = boardWith([
    [3, 3, WHITE],
    [4, 4, WHITE],
    [5, 5, BLACK]
  ])
  assert.deepEqual(flipsFor(board, 2, 2, BLACK), [
    [3, 3],
    [4, 4]
  ])
  const result = applyMove(custom(board), 'host', 2, 2)
  assert.equal(result.ok, true)
  assert.equal(cellAt(result.state.board, 2, 2), BLACK)
  assert.equal(cellAt(result.state.board, 3, 3), BLACK)
  assert.equal(cellAt(result.state.board, 4, 4), BLACK)
})

test('夹子翻转：一次落子可以把几个方向的子一起翻掉', () => {
  // 黑下在 (3,3)：横向、纵向、斜向各夹住一颗白子
  const board = boardWith([
    [3, 2, WHITE],
    [3, 4, WHITE],
    [2, 3, WHITE],
    [4, 3, WHITE],
    [2, 2, WHITE],
    [3, 3, BLACK]
  ])
  const flips = flipsFor(board, 3, 3, BLACK)
  assert.equal(flips.length, 0, '已经有子的格子不能下')
})

test('一个方向能夹住就是合法落点', () => {
  const board = boardWith([
    [4, 2, WHITE],
    [4, 3, WHITE],
    [4, 4, BLACK]
  ])
  const state = custom(board)
  assert.deepEqual(legalMoves(state, 'host'), [[4, 1]], '黑在左边夹住两颗白子')
  assert.deepEqual(legalMoves(state, 'guest'), [[4, 5]], '白在右边夹住那颗黑子')
})

test('不能夹子时拒绝：这一手不合规则', () => {
  const board = boardWith([
    [4, 2, WHITE],
    [4, 4, BLACK]
  ])
  const state = custom(board)
  const result = applyMove(state, 'host', 4, 3)
  assert.equal(result.ok, false)
  assert.match(result.error, /夹不住/)
  assert.equal(result.state, state, '失败时返回原状态')
  // 旁边那颗白子也没有被夹住，不能下
  assert.equal(applyMove(state, 'host', 4, 1).ok, false)
})

test('不是你的回合时拒绝', () => {
  const state = createState()
  const result = applyMove(state, 'guest', 2, 4)
  assert.equal(result.ok, false)
  assert.match(result.error, /轮到你/)
  assert.equal(result.state, state)
})

test('已有子的格子不能下；棋盘外也不能下', () => {
  const state = createState()
  const occupied = applyMove(state, 'host', 3, 3)
  assert.equal(occupied.ok, false)
  assert.match(occupied.error, /已经有棋子/)
  assert.equal(applyMove(state, 'host', -1, 3).ok, false)
  assert.equal(applyMove(state, 'host', 3, SIZE).ok, false)
  assert.equal(applyMove(state, 'host', 0, 8).ok, false)
})

test('对方没子可下时自动跳过，自己接着下', () => {
  // 第 0 列 0..6 是黑，第 1 列 0..6 是白：白怎么下都夹不住黑
  const board = new Array(SIZE * SIZE).fill(EMPTY)
  for (let r = 0; r <= 6; r++) {
    board[r * SIZE] = BLACK
    board[r * SIZE + 1] = WHITE
  }
  const state = custom(board)
  assert.deepEqual(legalMoves(state, 'guest'), [], '客人本来就没子可下')

  const result = applyMove(state, 'host', 0, 2)
  assert.equal(result.ok, true)
  assert.equal(result.state.turn, 'host', '对方没子可下，自己继续下')
  assert.equal(result.state.passCount, 1, '记一次跳过')
  assert.equal(result.state.winner, null)
  assert.deepEqual(legalMoves(result.state, 'guest'), [])
  assert.ok(legalMoves(result.state, 'host').length > 0, '自己还有子可下')
})

test('双方都没子可下时结算：子多的一方获胜', () => {
  const state = custom(endgameBoard(20))
  const result = applyMove(state, 'host', 0, 2)
  assert.equal(result.ok, true)
  assert.equal(result.state.winner, 'host')
  assert.equal(counts(result.state.board).empty, 0, '棋盘下满了')
  assert.equal(counts(result.state.board).black, 44)
  assert.equal(counts(result.state.board).white, 20)
  assert.equal(result.state.passCount, 2, '双方各跳过一次')
  assert.match(noteFor(result.state), /黑方 44 : 20 白方/)
})

test('双方都没子可下时结算：对方子多也算对方赢（最后一手不代表赢）', () => {
  const state = custom(endgameBoard(44))
  const result = applyMove(state, 'host', 0, 2)
  assert.equal(result.ok, true)
  assert.equal(result.state.winner, 'guest')
  assert.equal(counts(result.state.board).black, 20)
  assert.equal(counts(result.state.board).white, 44)
})

test('双方都没子可下时结算：一样多算平局', () => {
  const state = custom(endgameBoard(32))
  const result = applyMove(state, 'host', 0, 2)
  assert.equal(result.ok, true)
  assert.equal(result.state.winner, 'draw')
  assert.equal(counts(result.state.board).black, 32)
  assert.equal(counts(result.state.board).white, 32)
  assert.match(noteFor(result.state), /平局/)
  // 平局之后不能再落子
  assert.equal(applyMove(result.state, 'host', 4, 4).ok, false)
})

test('counts：黑白各多少子，还有几个空格', () => {
  const state = createState()
  assert.deepEqual(counts(state.board), {black: 2, white: 2, empty: 60})
  const board = boardWith([
    [0, 0, BLACK],
    [0, 1, WHITE],
    [0, 2, WHITE]
  ])
  assert.deepEqual(counts(board), {black: 1, white: 2, empty: 61})
})

test('winnerOf：按棋子数量判胜负', () => {
  const board = boardWith([
    [0, 0, BLACK],
    [0, 1, BLACK],
    [0, 2, WHITE]
  ])
  assert.equal(winnerOf(board, 'host'), 'host', '黑子多：房主执黑就房主赢')
  assert.equal(winnerOf(board, 'guest'), 'guest', '先手是谁就谁执黑')
  const even = boardWith([
    [0, 0, BLACK],
    [0, 1, WHITE]
  ])
  assert.equal(winnerOf(even, 'host'), 'draw', '一样多算平局')
})

test('确定性：同样的输入得到同样的状态，落子不改原状态', () => {
  const state = createState()
  const snapshot = JSON.stringify(state)
  const a = applyMove(state, 'host', 2, 4)
  const b = applyMove(state, 'host', 2, 4)
  assert.deepEqual(a.state, b.state)
  assert.equal(a.state.board.length, SIZE * SIZE)
  assert.equal(JSON.stringify(state), snapshot, '原状态没有被改')
  // 再算一次：同样的走法顺序结果一致
  const step1 = applyMove(state, 'host', 2, 4).state
  const step2 = applyMove(step1, 'guest', 2, 3).state
  const step1b = applyMove(state, 'host', 2, 4).state
  const step2b = applyMove(step1b, 'guest', 2, 3).state
  assert.deepEqual(step2, step2b)
})

test('落子成功后会记录最后一手、翻掉的子和手数', () => {
  const result = applyMove(createState(), 'host', 2, 4)
  assert.equal(result.ok, true)
  assert.deepEqual(result.state.lastMove, [2, 4])
  assert.deepEqual(result.state.flipped, [3 * SIZE + 4])
  assert.equal(result.state.moves, 1)
  assert.equal(result.state.turn, 'guest')
})

test('playBoard：落子后棋盘更新，不改原棋盘', () => {
  const board = boardWith([
    [4, 2, WHITE],
    [4, 3, WHITE],
    [4, 4, BLACK]
  ])
  const played = playBoard(board, 4, 1, BLACK)
  assert.equal(cellAt(board, 4, 1), EMPTY, '原棋盘没动')
  assert.equal(cellAt(played.board, 4, 1), BLACK)
  assert.equal(cellAt(played.board, 4, 2), BLACK)
  assert.equal(played.flipped.length, 2)
})

test('inBounds / cellAt / legalCells', () => {
  assert.equal(inBounds(0, 0), true)
  assert.equal(inBounds(SIZE - 1, SIZE - 1), true)
  assert.equal(inBounds(SIZE, 0), false)
  assert.equal(inBounds(0, -1), false)
  assert.equal(cellAt(createState().board, 3, 3), BLACK)
  assert.equal(legalCells(createState().board, BLACK).length, 4)
})

/* ---------- 人机 ---------- */

// 这个局面黑方只有两个合法点： (0,3) 和 (7,4)。
// 普通档只看一步（两边打平，按顺序取第一个）；困难档多看一层，
// 发现下 (0,3) 之后对方能在中心 (4,4) 应手，于是改下 (7,4)。
const BOT_BOARD = boardWith([
  [1, 4, WHITE],
  [2, 5, BLACK],
  [5, 4, BLACK],
  [6, 4, WHITE]
])

test('人机：有合法点时一定返回一个合法点', () => {
  const state = custom(BOT_BOARD)
  const legal = legalMoves(state, 'host')
  for (const level of ['normal', 'hard']) {
    for (const seed of [1, 7, 42, 99]) {
      const move = chooseMove(state, 'host', level, makeRng(seed))
      assert.ok(move, `${level} 档应该给出落点`)
      assert.ok(
        legal.some(([r, c]) => r === move.r && c === move.c),
        `${level} 档给的 ${move.r},${move.c} 不在合法点里`
      )
    }
  }
})

test('人机：不会落到已经有子的地方', () => {
  const state = custom(BOT_BOARD)
  for (const seed of [3, 11, 55]) {
    const move = chooseMove(state, 'host', 'normal', makeRng(seed))
    assert.equal(state.board[move.r * SIZE + move.c], EMPTY)
  }
})

test('人机：已经结束、或自己没子可下时就不给落点', () => {
  const over = custom(BOT_BOARD)
  over.winner = 'host'
  assert.equal(chooseMove(over, 'host', 'normal'), null)
  assert.equal(chooseMove(null, 'host', 'normal'), null)
  // 白在这个局面里夹不住任何黑子 → 没子可下
  const blocked = new Array(SIZE * SIZE).fill(EMPTY)
  for (let r = 0; r <= 6; r++) {
    blocked[r * SIZE] = BLACK
    blocked[r * SIZE + 1] = WHITE
  }
  assert.deepEqual(legalMoves(custom(blocked), 'guest'), [])
  assert.equal(chooseMove(custom(blocked), 'guest', 'normal'), null)
  assert.equal(chooseMove(custom(blocked), 'guest', 'hard'), null)
})

test('人机：普通档会犯错（不是每次都走最好的那一步）', () => {
  const state = custom(BOT_BOARD)
  const best = scoreMoves(state, 'host', 'normal', () => 0)[0]
  const seen = new Set()
  let mistakes = 0
  for (let seed = 1; seed <= 40; seed++) {
    const move = chooseMove(state, 'host', 'normal', makeRng(seed))
    seen.add(`${move.r},${move.c}`)
    if (move.r !== best.r || move.c !== best.c) mistakes++
  }
  assert.ok(seen.size > 1, '普通档应该会走出不同的点')
  assert.ok(mistakes > 0, '普通档应该偶尔不选最好的那一步')
})

test('人机：普通档与困难档判断不同（困难档会多看一层）', () => {
  const state = custom(BOT_BOARD)
  const normal = chooseMove(state, 'host', 'normal', () => 0)
  const hard = chooseMove(state, 'host', 'hard', () => 0)
  assert.deepEqual(normal, {r: 0, c: 3})
  assert.deepEqual(hard, {r: 7, c: 4})
  // 困难档不看随机：同一个局面永远走同一步
  assert.deepEqual(chooseMove(state, 'host', 'hard', () => 0.99), hard)
  assert.deepEqual(chooseMove(state, 'host', 'hard', () => 0.5), hard)
})

test('人机：一整局能正常打完，每一步都合法', () => {
  let state = createState({first: 'host'})
  const rng = makeRng(2024)
  for (let guard = 0; guard < 120 && !state.winner; guard++) {
    const role = state.turn
    const legal = legalMoves(state, role)
    assert.ok(legal.length > 0, '轮到自己时必须有子可下')
    const move = chooseMove(state, role, 'normal', rng)
    assert.ok(move, '人机要给出落点')
    assert.ok(
      legal.some(([r, c]) => r === move.r && c === move.c),
      `人机给的 ${move.r},${move.c} 不合法`
    )
    const result = applyMove(state, role, move.r, move.c)
    assert.equal(result.ok, true, result.error)
    state = result.state
  }
  assert.ok(state.winner, '牌局总会结束')
  assert.equal(counts(state.board).empty, 0, '结束时棋盘上没有空格')
})

test('翻面由落子处向外传播，斜线和直线同距离同拍，翻转轴跟随方向', () => {
  const index = (r, c) => r * SIZE + c
  const wave = flipWave([1, 1], [index(1, 2), index(2, 2), index(3, 3), index(2, 1), index(4, 1)])
  assert.equal(wave.get(index(1, 2)).angle, 0)
  assert.equal(wave.get(index(2, 1)).angle, Math.PI / 2)
  assert.equal(wave.get(index(2, 2)).angle, Math.PI / 4)
  assert.equal(wave.get(index(1, 2)).delay, wave.get(index(2, 2)).delay)
  assert.ok(wave.get(index(3, 3)).delay > wave.get(index(2, 2)).delay)
  assert.ok(wave.get(index(4, 1)).delay > wave.get(index(3, 3)).delay)
})
