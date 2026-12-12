// 方块对战纯逻辑（无 DOM / 网络依赖）
export const COLS = 10
export const ROWS = 20

const SHAPES = {
  I: [
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1]
  ],
  O: [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1]
  ],
  T: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1]
  ],
  S: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1]
  ],
  Z: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1]
  ],
  J: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1]
  ],
  L: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1]
  ]
}

export const TYPES = Object.keys(SHAPES)

function rotateCells(cells) {
  const rotated = cells.map(([x, y]) => [-y, x])
  const minX = Math.min(...rotated.map((c) => c[0]))
  const minY = Math.min(...rotated.map((c) => c[1]))
  return rotated.map(([x, y]) => [x - minX, y - minY])
}

/** 每种方块的 4 个朝向 */
export const PIECES = Object.fromEntries(
  TYPES.map((type) => {
    const rotations = [SHAPES[type]]
    for (let i = 1; i < 4; i++) rotations.push(rotateCells(rotations[i - 1]))
    return [type, rotations]
  })
)

/** 棋盘里的颜色编号：1–7 是方块，8 是垃圾行 */
export const COLORS = {
  I: 1,
  O: 2,
  T: 3,
  S: 4,
  Z: 5,
  J: 6,
  L: 7,
  garbage: 8
}

export const PALETTE = [null, '#57bace', '#f6c344', '#a78ada', '#6bc28f', '#e96860', '#688ad6', '#f99451', '#89918b']

export function mulberry32(seed) {
  let a = seed >>> 0
  return function rng() {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createGame(seed = 1) {
  const state = {
    board: new Array(COLS * ROWS).fill(0),
    cur: null,
    next: null,
    bag: [],
    rng: mulberry32(seed),
    lines: 0,
    combo: 0,
    score: 0,
    level: 1,
    garbage: 0,
    over: false
  }
  refill(state)
  state.next = state.bag.pop()
  spawn(state)
  return state
}

function refill(state) {
  if (state.bag.length) return
  const bag = TYPES.slice()
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(state.rng() * (i + 1))
    ;[bag[i], bag[j]] = [bag[j], bag[i]]
  }
  state.bag = bag
}

export function cellsOf(piece) {
  if (!piece) return []
  return PIECES[piece.type][piece.rot].map(([x, y]) => [piece.x + x, piece.y + y])
}

export function collides(board, cells) {
  for (const [x, y] of cells) {
    if (x < 0 || x >= COLS || y >= ROWS) return true
    if (y >= 0 && board[y * COLS + x] !== 0) return true
  }
  return false
}

/** 生成下一个方块；顶出时返回 false */
export function spawn(state) {
  refill(state)
  const type = state.next || state.bag.pop()
  state.next = state.bag.pop()
  refill(state)
  state.cur = {type, rot: 0, x: Math.floor((COLS - 4) / 2), y: 0}
  if (collides(state.board, cellsOf(state.cur))) {
    state.over = true
    return false
  }
  return true
}

export function move(state, dx) {
  if (state.over || !state.cur) return false
  const piece = {...state.cur, x: state.cur.x + dx}
  if (collides(state.board, cellsOf(piece))) return false
  state.cur = piece
  return true
}

export function rotate(state) {
  if (state.over || !state.cur) return false
  const rot = (state.cur.rot + 1) % 4
  for (const kick of [0, -1, 1, -2, 2]) {
    const piece = {...state.cur, rot, x: state.cur.x + kick}
    if (!collides(state.board, cellsOf(piece))) {
      state.cur = piece
      return true
    }
  }
  return false
}

export function softDrop(state) {
  if (state.over || !state.cur) return {moved: false}
  const piece = {...state.cur, y: state.cur.y + 1}
  if (collides(state.board, cellsOf(piece))) return {moved: false}
  state.cur = piece
  return {moved: true}
}

/** 硬降：直接落到底并锁定 */
export function hardDrop(state) {
  if (state.over || !state.cur) return {dropped: 0}
  let dropped = 0
  while (!collides(state.board, cellsOf({...state.cur, y: state.cur.y + 1}))) {
    state.cur = {...state.cur, y: state.cur.y + 1}
    dropped++
  }
  state.score += dropped * 2
  return {dropped, ...lock(state)}
}

export function clearLines(board) {
  const kept = []
  const rows = []
  for (let r = 0; r < ROWS; r++) {
    const row = board.slice(r * COLS, (r + 1) * COLS)
    if (row.every((v) => v !== 0)) rows.push(r)
    else kept.push(row)
  }
  const next = new Array(COLS * ROWS).fill(0)
  const offset = (ROWS - kept.length) * COLS
  kept.forEach((row, i) => {
    for (let c = 0; c < COLS; c++) next[offset + i * COLS + c] = row[c]
  })
  return {board: next, cleared: rows.length, rows}
}

/** 消行 → 送给对手的垃圾行数 */
export function garbageFromCleared(cleared) {
  return [0, 0, 1, 2, 4][cleared] || 0
}

/** 从底部插入垃圾行（每行一个随机缺口） */
export function insertGarbage(state, lines) {
  const n = Math.min(lines, ROWS)
  if (n <= 0) return
  // 超出顶部的旧方块不能无声消失。
  if (state.board.slice(0, n * COLS).some(Boolean)) state.over = true
  const out = new Array(COLS * ROWS).fill(0)
  const keep = (ROWS - n) * COLS
  for (let i = 0; i < keep; i++) out[i] = state.board[n * COLS + i]
  for (let i = 0; i < n; i++) {
    const hole = Math.floor(state.rng() * COLS)
    const base = (ROWS - n + i) * COLS
    for (let c = 0; c < COLS; c++) out[base + c] = c === hole ? 0 : COLORS.garbage
  }
  state.board = out
  if (state.cur && collides(state.board, cellsOf(state.cur))) state.over = true
}

export function addGarbage(state, lines) {
  state.garbage += Math.max(0, lines | 0)
}

/** 锁定后返回消掉的原始行号，供两种落地方式共用。 */
export function lock(state) {
  for (const [x, y] of cellsOf(state.cur)) {
    if (y >= 0 && y < ROWS) state.board[y * COLS + x] = COLORS[state.cur.type]
  }
  // 已经落定的砖属于棋盘，插入攻击行时不能再拿它做移动中的碰撞检测。
  state.cur = null
  const {board, cleared, rows} = clearLines(state.board)
  state.board = board
  state.combo = cleared ? state.combo + 1 : 0
  let sent = 0
  if (cleared) {
    state.lines += cleared
    state.score += [0, 100, 300, 500, 800][cleared] * state.level
    state.level = 1 + Math.floor(state.lines / 8)
    // 自己的消行可以抵消排队中的垃圾行
    state.garbage = Math.max(0, state.garbage - cleared)
    sent = garbageFromCleared(cleared)
  }
  if (state.garbage > 0) {
    const pending = state.garbage
    state.garbage = 0
    insertGarbage(state, pending)
  }
  const alive = state.over ? false : spawn(state)
  return {locked: true, cleared, rows, sent, over: !alive}
}

/** 重力下落一格；到底则锁定 */
export function tick(state) {
  if (state.over || !state.cur) return {cleared: 0, sent: 0, over: state.over}
  const step = softDrop(state)
  if (step.moved) return {cleared: 0, sent: 0, over: false}
  return lock(state)
}

/** 紧凑快照：棋盘 200 个数字 + 当前/下一个方块 */
export function serialize(state) {
  const cur = state.cur ? `${state.cur.type}${state.cur.rot}${state.cur.x},${state.cur.y}` : '-'
  return `${state.board.join('')}|${cur}|${state.next || '-'}|${state.lines}|${state.garbage}|${state.over ? 1 : 0}`
}

export function parseSnapshot(text) {
  if (typeof text !== 'string') return null
  const [boardText, curText, next, lines, garbage, over] = text.split('|')
  if (!boardText || boardText.length !== COLS * ROWS) return null
  const board = Array.from(boardText, (ch) => Number(ch) || 0)
  let cur = null
  if (curText && curText !== '-') {
    const match = /^([IOTSZJL])([0-3])(-?\d+),(-?\d+)$/.exec(curText)
    if (match) cur = {type: match[1], rot: Number(match[2]), x: Number(match[3]), y: Number(match[4])}
  }
  return {board, cur, next: next && next !== '-' ? next : null, lines: Number(lines) || 0, garbage: Number(garbage) || 0, over: over === '1'}
}

/** 下落间隔（毫秒） */
export function gravityMs(level) {
  return Math.max(110, 820 - (level - 1) * 70)
}
