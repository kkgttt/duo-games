// 黑白棋（翻转棋 / Reversi / Othello）纯逻辑（无 DOM / 网络依赖，可直接用 node --test 测试）
export const SIZE = 8
export const EMPTY = 0
export const BLACK = 1
export const WHITE = 2

/** 八个方向：横、竖、斜 */
const DIRS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1]
]

/** 开局四子：黑在 (3,3)(4,4)，白在 (3,4)(4,3) */
const START = [
  [3, 3, BLACK],
  [4, 4, BLACK],
  [3, 4, WHITE],
  [4, 3, WHITE]
]

/** 规整先后手：只认 'guest'，其它都当房主先手 */
function normalizeFirst(first) {
  return first === 'guest' ? 'guest' : 'host'
}

export function createState({first = 'host'} = {}) {
  const board = new Array(SIZE * SIZE).fill(EMPTY)
  for (const [r, c, stone] of START) board[r * SIZE + c] = stone
  const firstRole = normalizeFirst(first)
  return {
    t: 'reversi',
    board,
    turn: firstRole, // 先手先行（默认房主）
    first: firstRole, // 本局谁先手
    lastMove: null, // 上一手 [r, c]
    flipped: [], // 上一手翻掉的格子下标
    winner: null, // 'host' | 'guest' | 'draw' | null
    moves: 0, // 落子手数
    passCount: 0 // 跳过次数（对方无子可下记一次，双方都没子可下记两次）
  }
}

export function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE
}

export function cellAt(board, r, c) {
  return board[r * SIZE + c]
}

/** 先手执黑。first 是本局先手（默认房主） */
export function stoneOf(role, first = 'host') {
  return role === normalizeFirst(first) ? BLACK : WHITE
}

/** 这个颜色是谁在执（黑方就是先手） */
export function roleOfStone(stone, first = 'host') {
  const firstRole = normalizeFirst(first)
  if (stone === BLACK) return firstRole
  return firstRole === 'host' ? 'guest' : 'host'
}

/**
 * 落这一子会翻掉哪些子：八个方向里，自己这端紧贴、对方一段连续棋子、另一端是自己的颜色。
 * 返回被翻的格子坐标数组；空数组表示不能下。
 */
export function flipsFor(board, r, c, stone) {
  if (!board || !inBounds(r, c)) return []
  if (cellAt(board, r, c) !== EMPTY) return []
  const opponent = stone === BLACK ? WHITE : BLACK
  const out = []
  for (const [dr, dc] of DIRS) {
    let nr = r + dr
    let nc = c + dc
    const run = []
    while (inBounds(nr, nc) && cellAt(board, nr, nc) === opponent) {
      run.push([nr, nc])
      nr += dr
      nc += dc
    }
    // 连续对方棋子的另一端必须是自己的棋子，才算夹住
    if (run.length && inBounds(nr, nc) && cellAt(board, nr, nc) === stone) {
      for (const cell of run) out.push(cell)
    }
  }
  return out
}

/** 这个颜色在棋盘上能下的所有点 */
export function legalCells(board, stone) {
  const out = []
  if (!board) return out
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (cellAt(board, r, c) !== EMPTY) continue
      if (flipsFor(board, r, c, stone).length) out.push([r, c])
    }
  }
  return out
}

/** 这个角色现在能下的所有点 */
export function legalMoves(state, role) {
  if (!state || !state.board || state.winner) return []
  return legalCells(state.board, stoneOf(role, state.first))
}

/** 落一子并翻子，返回新棋盘（不改原棋盘） */
export function playBoard(board, r, c, stone) {
  const flipped = flipsFor(board, r, c, stone)
  const out = board.slice()
  out[r * SIZE + c] = stone
  for (const [fr, fc] of flipped) out[fr * SIZE + fc] = stone
  return {board: out, flipped}
}

/** 棋盘上黑白各多少子 */
export function counts(board) {
  let black = 0
  let white = 0
  let empty = 0
  for (let i = 0; i < board.length; i++) {
    const value = board[i]
    if (value === BLACK) black++
    else if (value === WHITE) white++
    else empty++
  }
  return {black, white, empty}
}

/** 结算：子多的一方获胜，一样多算平局 */
export function winnerOf(board, first = 'host') {
  const {black, white} = counts(board)
  if (black === white) return 'draw'
  const blackRole = roleOfStone(BLACK, first)
  return black > white ? blackRole : blackRole === 'host' ? 'guest' : 'host'
}

/** 这一局是否已经结束 */
export function isOver(state) {
  return Boolean(state && state.winner)
}

/**
 * 尝试落子。返回 {ok, state, error}；失败时 state 是原对象。
 * role: 'host' | 'guest'
 * 下完之后：对方没子可下而自己有 → 自己继续下（记一次跳过）；
 * 双方都没子可下 → 结算胜负。
 */
export function applyMove(state, role, r, c) {
  if (!state || !state.board) return {ok: false, state, error: '这一局还没开始'}
  if (state.winner) return {ok: false, state, error: '这一局已经结束了'}
  if (state.turn !== role) return {ok: false, state, error: '还没轮到你'}
  if (!inBounds(r, c)) return {ok: false, state, error: '落子在棋盘外'}
  if (cellAt(state.board, r, c) !== EMPTY) return {ok: false, state, error: '这里已经有棋子了'}

  const stone = stoneOf(role, state.first)
  const played = playBoard(state.board, r, c, stone)
  if (!played.flipped.length) {
    return {ok: false, state, error: '这里夹不住对方的棋子，不能下'}
  }

  const flippedIndex = []
  for (const [fr, fc] of played.flipped) flippedIndex.push(fr * SIZE + fc)

  const next = {
    ...state,
    board: played.board,
    lastMove: [r, c],
    flipped: flippedIndex,
    moves: state.moves + 1,
    winner: null
  }

  const opponent = role === 'host' ? 'guest' : 'host'
  const opponentMoves = legalMoves(next, opponent)
  if (opponentMoves.length) {
    next.turn = opponent
    return {ok: true, state: next}
  }

  // 对方没子可下：自己能下就继续下，双方都没子可下就结算
  const myMoves = legalMoves(next, role)
  if (myMoves.length) {
    next.turn = role
    next.passCount = state.passCount + 1
    return {ok: true, state: next}
  }

  next.turn = opponent
  next.passCount = state.passCount + 2
  next.winner = winnerOf(played.board, state.first)
  return {ok: true, state: next}
}

/** 结算文案 */
export function noteFor(state) {
  if (!state || !state.board) return ''
  const {black, white} = counts(state.board)
  const base = `黑方 ${black} : ${white} 白方`
  return state.winner === 'draw' ? `${base} · 平局` : base
}
