// 五子棋纯逻辑（无 DOM / 网络依赖，可直接用 node --test 测试）
export const SIZE = 15
export const EMPTY = 0
export const BLACK = 1
export const WHITE = 2

/** 每人每局最多悔几次 */
export const UNDO_LIMIT = 3

export function createState({undoLimit = UNDO_LIMIT, first = 'host'} = {}) {
  return {
    t: 'gomoku',
    board: new Array(SIZE * SIZE).fill(EMPTY),
    turn: first, // 先手先行（默认房主；准备阶段双方同意后可以交换）
    first, // 本局谁先手
    lastMove: null,
    winner: null, // 'host' | 'guest' | 'draw' | null
    winLine: null,
    moves: 0,
    history: [],
    undoLeft: {host: undoLimit, guest: undoLimit}
  }
}

export function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE
}

/** 先手执黑。first 是本局先手（默认房主） */
export function stoneOf(role, first = 'host') {
  return role === first ? BLACK : WHITE
}

export function cellAt(board, r, c) {
  return board[r * SIZE + c]
}

/** 以 (r,c) 为中心检查是否五连，返回连珠坐标（按方向顺序）或 null */
export function checkWin(board, r, c, stone) {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ]
  for (const [dr, dc] of dirs) {
    const back = []
    const fwd = []
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign
      let nc = c + dc * sign
      const bucket = sign < 0 ? back : fwd
      while (inBounds(nr, nc) && board[nr * SIZE + nc] === stone) {
        bucket.push([nr, nc])
        nr += dr * sign
        nc += dc * sign
      }
    }
    const line = [...back.reverse(), [r, c], ...fwd]
    if (line.length >= 5) return line
  }
  return null
}

/**
 * 尝试落子。返回 {ok, state, error}；失败时 state 为原对象。
 * role: 'host' | 'guest'
 */
export function applyMove(state, role, r, c) {
  if (state.winner) return {ok: false, state, error: '这一局已经结束了'}
  if (state.turn !== role) return {ok: false, state, error: '还没轮到你'}
  if (!inBounds(r, c)) return {ok: false, state, error: '落子在棋盘外'}
  if (cellAt(state.board, r, c) !== EMPTY) return {ok: false, state, error: '这里已经有棋子了'}

  const stone = stoneOf(role, state.first)
  const board = state.board.slice()
  board[r * SIZE + c] = stone
  const line = checkWin(board, r, c, stone)
  const moves = state.moves + 1
  const winner = line ? role : moves >= SIZE * SIZE ? 'draw' : null

  return {
    ok: true,
    state: {
      ...state,
      board,
      turn: role === 'host' ? 'guest' : 'host',
      lastMove: [r, c],
      moves,
      winner,
      winLine: line,
      history: [...state.history, [r, c]]
    }
  }
}

/** 撤销最后一手（悔棋）。只有轮到自己的时候才有意义。 */
export function undoLast(state) {
  if (state.winner) return {ok: false, state, error: '这一局已经结束了'}
  if (!state.moves || !state.lastMove) return {ok: false, state, error: '没有可以撤销的棋'}
  const history = state.history.slice(0, -1)
  const board = state.board.slice()
  const [r, c] = state.lastMove
  board[r * SIZE + c] = EMPTY
  return {
    ok: true,
    state: {
      ...state,
      board,
      turn: state.turn === 'host' ? 'guest' : 'host',
      lastMove: history.length ? history[history.length - 1] : null,
      moves: state.moves - 1,
      winner: null,
      winLine: null,
      history
    }
  }
}

/**
 * 能不能悔棋。悔棋是撤回「自己上一手」，所以要等对方下完、轮回到对方回合时才允许；
 * 每人每局次数有限。
 */
export function canUndo(state, role) {
  if (state.winner) return {ok: false, error: '这一局已经结束了'}
  if ((state.undoLeft?.[role] ?? 0) <= 0) return {ok: false, error: '本局悔棋次数已经用完'}
  if (state.turn === role) return {ok: false, error: '悔棋是撤回你自己上一手，得等对方下完这一手'}
  if (!state.moves) return {ok: false, error: '还没有可以撤回的棋'}
  return {ok: true}
}

/** 房主执行悔棋：撤回 role 的上一手，并扣掉一次机会 */
export function applyUndo(state, role) {
  const check = canUndo(state, role)
  if (!check.ok) return {ok: false, state, error: check.error}
  const undone = undoLast(state)
  if (!undone.ok) return {ok: false, state, error: undone.error}
  return {
    ok: true,
    state: {...undone.state, undoLeft: {...state.undoLeft, [role]: state.undoLeft[role] - 1}}
  }
}
