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
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < SIZE && c >= 0 && c < SIZE
}

/** 先手执黑。first 是本局先手（默认房主） */
export function stoneOf(role, first = 'host') {
  return role === first ? BLACK : WHITE
}

export function cellAt(board, r, c) {
  return board[r * SIZE + c]
}

const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1]
]

/** 以 (r,c) 为中心检查是否五连，返回连珠坐标（按方向顺序）或 null。黑方必须正好五子（长连是禁手），白方五子以上都算 */
export function checkWin(board, r, c, stone) {
  for (const [dr, dc] of DIRS) {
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
    if (stone === BLACK ? line.length === 5 : line.length >= 5) return line
  }
  return null
}

/* ---------------- 禁手（黑方） ---------------- */
// 规则：黑方（先手）不能下出「长连」（六子以上）、「双四」、「双三」；白方没有禁手。
// 成五优先：一步棋如果同时成五，就不算禁手。

// 前后各取 5 格：够数出「六子以上」的长连（取 4 格会把六连截成五连，误判成成五）
const REACH = 5
const CENTER = REACH

/** 取以 (r,c) 为中心、沿某个方向前后各 REACH 格的线；出界记 -1 */
function lineAt(board, r, c, dr, dc) {
  const cells = []
  for (let i = -REACH; i <= REACH; i++) {
    const nr = r + dr * i
    const nc = c + dc * i
    cells.push(inBounds(nr, nc) ? board[nr * SIZE + nc] : -1)
  }
  return cells
}

const val = (cells, center, extra, stone, i) => (i === center || i === extra ? stone : cells[i])

/** 从 center 往两边数连续同色（center 和 extra 都当作 stone） */
function runLen(cells, center, stone, extra = -1) {
  let len = 1
  for (let i = center - 1; i >= 0 && val(cells, center, extra, stone, i) === stone; i--) len += 1
  for (let i = center + 1; i < cells.length && val(cells, center, extra, stone, i) === stone; i++) len += 1
  return len
}

/** 这条线上两端是不是空的 */
function openEnds(cells, center, stone, extra = -1) {
  let l = center - 1
  while (l >= 0 && val(cells, center, extra, stone, l) === stone) l -= 1
  let rr = center + 1
  while (rr < cells.length && val(cells, center, extra, stone, rr) === stone) rr += 1
  return (l >= 0 && val(cells, center, extra, stone, l) === EMPTY ? 1 : 0) + (rr < cells.length && val(cells, center, extra, stone, rr) === EMPTY ? 1 : 0)
}

/** 这条线上有没有「四」：存在一个空点，在那里补一子就能成五 */
function hasFour(cells, center, stone) {
  for (let e = 0; e < cells.length; e++) {
    if (e === center || cells[e] !== EMPTY) continue
    if (runLen(cells, center, stone, e) >= 5) return true
  }
  return false
}

/** 这条线上有没有「活三」：存在一个空点，在那里补一子就变成两端都空的四 */
function hasOpenThree(cells, center, stone) {
  for (let e = 0; e < cells.length; e++) {
    if (e === center || cells[e] !== EMPTY) continue
    if (runLen(cells, center, stone, e) !== 4) continue
    if (openEnds(cells, center, stone, e) === 2) return true
  }
  return false
}

/**
 * 黑方在 (r,c) 落子是不是禁手。不是禁手返回空字符串，是就返回原因（给界面提示用）。
 * 白方永远返回空字符串。成五不算禁手。
 */
export function forbiddenReason(board, r, c, stone = BLACK) {
  if (stone !== BLACK) return ''
  if (!inBounds(r, c) || cellAt(board, r, c) !== EMPTY) return ''
  let five = false
  let overline = false
  let fours = 0
  let threes = 0
  for (const [dr, dc] of DIRS) {
    const cells = lineAt(board, r, c, dr, dc)
    const len = runLen(cells, CENTER, BLACK)
    if (len >= 6) overline = true
    else if (len === 5) five = true
    else {
      if (hasFour(cells, CENTER, BLACK)) fours += 1
      if (hasOpenThree(cells, CENTER, BLACK)) threes += 1
    }
  }
  if (five) return ''
  if (overline) return '禁手：长连（六子以上）'
  if (fours >= 2) return '禁手：双四'
  if (threes >= 2) return '禁手：双三'
  return ''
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
  if (stone === BLACK) {
    const reason = forbiddenReason(state.board, r, c, BLACK)
    if (reason) return {ok: false, state, error: reason}
  }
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
 * 能不能悔棋。悔棋是撤回「自己上一手」，对方落子前才允许；
 * 每人每局次数有限。
 */
export function canUndo(state, role) {
  if (state.winner) return {ok: false, error: '这一局已经结束了'}
  if (role !== 'host' && role !== 'guest') return {ok: false, error: '请求者不在对局中'}
  if ((state.undoLeft?.[role] ?? 0) <= 0) return {ok: false, error: '本局悔棋次数已经用完'}
  if (state.turn === role) return {ok: false, error: '只能在自己落子后、对方落子前悔棋'}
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

// 第几手相同也可能是撤回后重下。额外记录双方剩余次数以区别两份局面。
export function undoRequest(state, role, roundId, serial) {
  if (!state || !canUndo(state, role).ok) return null
  const revision = [state.moves, state.undoLeft.host, state.undoLeft.guest].join('/')
  return {type: 'req', role, roundId, serial, revision}
}

export function currentUndo(request, state, role, roundId) {
  if (!request || !Number.isSafeInteger(request.serial) || request.serial < 1) return false
  const current = undoRequest(state, role, roundId, request.serial)
  return Boolean(current && current.role === request.role && request.roundId === roundId &&
    request.revision === current.revision)
}

export function acceptsUndo(request, response, state, role, roundId) {
  return currentUndo(request, state, role, roundId) && response?.type === 'res' &&
    response.ok === true && response.serial === request.serial && currentUndo(response, state, role, roundId)
}
