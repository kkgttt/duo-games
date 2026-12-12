import test from 'node:test'
import assert from 'node:assert/strict'
import {
  COLS,
  ROWS,
  PIECES,
  COLORS,
  PALETTE,
  createGame,
  move,
  rotate,
  hardDrop,
  tick,
  lock,
  spawn,
  clearLines,
  garbageFromCleared,
  insertGarbage,
  addGarbage,
  serialize,
  parseSnapshot,
  gravityMs,
  collides,
  cellsOf
} from '../js/games/blockbattle/logic.js'

function emptyGame(seed = 7) {
  const state = createGame(seed)
  state.board.fill(0)
  state.garbage = 0
  state.over = false
  return state
}

test('每种方块都有 4 个朝向，每个朝向 4 格', () => {
  for (const [type, rotations] of Object.entries(PIECES)) {
    assert.equal(rotations.length, 4, type)
    for (const cells of rotations) assert.equal(cells.length, 4)
  }
})

test('生成方块并给出下一个', () => {
  const state = createGame(1)
  assert.ok(state.cur)
  assert.ok(state.next)
  assert.equal(cellsOf(state.cur).length, 4)
})

test('左右移动会被墙挡住', () => {
  const state = emptyGame()
  state.cur = {type: 'O', rot: 0, x: 0, y: 5}
  assert.equal(move(state, -1), false)
  assert.equal(state.cur.x, 0)
  state.cur = {type: 'O', rot: 0, x: COLS - 2, y: 5}
  assert.equal(move(state, 1), false)
  assert.equal(move(state, -1), true)
})

test('旋转会换朝向，O 方块旋转不变', () => {
  const state = emptyGame()
  state.cur = {type: 'T', rot: 0, x: 3, y: 5}
  assert.equal(rotate(state), true)
  assert.equal(state.cur.rot, 1)
  const o = emptyGame()
  o.cur = {type: 'O', rot: 0, x: 3, y: 5}
  rotate(o)
  assert.deepEqual(cellsOf(o.cur).length, 4)
})

test('消行：满行被移除，其余行整体下移', () => {
  const board = new Array(COLS * ROWS).fill(0)
  for (let c = 0; c < COLS; c++) board[19 * COLS + c] = 1
  for (let c = 0; c < COLS - 1; c++) board[18 * COLS + c] = 1
  const {board: next, cleared} = clearLines(board)
  assert.equal(cleared, 1)
  assert.ok(next.slice(0, COLS).every((v) => v === 0), '顶部补空')
  assert.equal(next[19 * COLS + 0], 1, '未满的那行落到最底')
  assert.equal(next[19 * COLS + (COLS - 1)], 0, '缺口保留')
})

test('消行 → 垃圾行数量映射', () => {
  assert.equal(garbageFromCleared(0), 0)
  assert.equal(garbageFromCleared(1), 0)
  assert.equal(garbageFromCleared(2), 1)
  assert.equal(garbageFromCleared(3), 2)
  assert.equal(garbageFromCleared(4), 4)
})

test('插入垃圾行：底部新增整行（每行一个缺口），整体上移', () => {
  const state = emptyGame()
  state.board[19 * COLS + 0] = 3
  insertGarbage(state, 2)
  assert.equal(state.board[17 * COLS + 0], 3, '原有内容上移两行')
  for (let r = ROWS - 2; r < ROWS; r++) {
    const row = state.board.slice(r * COLS, (r + 1) * COLS)
    assert.equal(row.filter((v) => v === 0).length, 1, '每行一个缺口')
    assert.equal(row.filter((v) => v === 8).length, COLS - 1)
  }
})

test('硬降到底并锁定，同时消两行送 1 行垃圾', () => {
  const state = emptyGame()
  for (let r = 18; r < 20; r++) {
    for (let c = 0; c < COLS; c++) if (c !== 3 && c !== 4) state.board[r * COLS + c] = 1
  }
  state.cur = {type: 'O', rot: 0, x: 3, y: 0}
  const result = hardDrop(state)
  assert.equal(result.cleared, 2)
  assert.deepEqual(result.rows, [18, 19])
  assert.equal(result.locked, true)
  assert.equal(result.sent, 1)
  assert.equal(state.lines, 2)
  assert.ok(state.cur, '锁定后应生成新方块')
})

test('排队的垃圾行会在下一次锁定时插入', () => {
  const state = emptyGame()
  state.cur = {type: 'O', rot: 0, x: 3, y: 0}
  addGarbage(state, 1)
  assert.equal(state.garbage, 1)
  const result = lock(state)
  assert.equal(state.garbage, 0)
  assert.equal(result.cleared, 0)
  const bottom = state.board.slice((ROWS - 1) * COLS)
  assert.equal(bottom.filter((v) => v === 8).length, COLS - 1)
})

test('自己的消行可以抵消排队中的垃圾行', () => {
  const state = emptyGame()
  for (let c = 0; c < COLS; c++) if (c !== 3 && c !== 4) state.board[19 * COLS + c] = 1
  state.cur = {type: 'O', rot: 0, x: 3, y: 0}
  addGarbage(state, 3)
  const result = hardDrop(state)
  assert.equal(result.cleared, 1)
  assert.equal(state.garbage, 0, '抵消后剩余的垃圾行已插入')
  for (let r = ROWS - 2; r < ROWS; r++) {
    const row = state.board.slice(r * COLS, (r + 1) * COLS)
    assert.equal(row.filter((v) => v === 8).length, COLS - 1, '剩余 2 行垃圾已插入底部')
  }
})

test('顶部被占满时生成失败并判负', () => {
  const state = emptyGame()
  for (let r = 0; r < 2; r++) for (let c = 3; c < 7; c++) state.board[r * COLS + c] = 1
  assert.equal(spawn(state), false)
  assert.equal(state.over, true)
})

test('重力 tick 到底后会自动锁定', () => {
  const state = emptyGame()
  state.cur = {type: 'O', rot: 0, x: 3, y: ROWS - 2}
  const result = tick(state)
  assert.equal(result.locked, true)
  assert.deepEqual(result.rows, [])
  assert.equal(result.cleared, 0)
  assert.equal(state.board[(ROWS - 1) * COLS + 3] !== 0, true)
  assert.ok(state.cur)
})

test('普通落地也重置连消，正常重力移动不重置', () => {
  const state = emptyGame()
  for (let i = 1; i <= 2; i++) {
    for (let r = ROWS - 2; r < ROWS; r++) state.board.fill(1, r * COLS + 2, (r + 1) * COLS)
    state.cur = {type: 'O', rot: 0, x: 0, y: ROWS - 2}
    const result = i === 1 ? hardDrop(state) : tick(state)
    assert.deepEqual(result.rows, [ROWS - 2, ROWS - 1])
    assert.equal(state.combo, i)
  }
  assert.equal(Boolean(tick(state).locked), false)
  assert.equal(state.combo, 2)
  hardDrop(state)
  assert.equal(state.combo, 0)
})

test('攻击行只把已落地方块抬高，真正超出顶端才判负', () => {
  const state = emptyGame()
  state.cur = {type: 'O', rot: 0, x: 0, y: 0}
  addGarbage(state, 2)
  assert.equal(hardDrop(state).over, false)
  assert.equal(state.board[(ROWS - 3) * COLS], COLORS.O)
  assert.ok(state.cur)
  state.board[0] = COLORS.S
  addGarbage(state, 1)
  assert.equal(hardDrop(state).over, true)
})

test('对手棋盘快照支持包括 S 的全部七种方块', () => {
  const state = emptyGame()
  for (const type of Object.keys(PIECES)) {
    state.cur = {type, rot: 3, x: 1, y: 2}
    assert.deepEqual(parseSnapshot(serialize(state)).cur, state.cur)
  }
})

test('快照序列化与解析可往返', () => {
  const state = createGame(99)
  const text = serialize(state)
  assert.ok(text.length < 4096)
  const parsed = parseSnapshot(text)
  assert.deepEqual(parsed.board, state.board)
  assert.deepEqual(parsed.cur, state.cur)
  assert.equal(parsed.next, state.next)
  assert.equal(parsed.lines, state.lines)
  assert.equal(parseSnapshot('bad'), null)
})

test('碰撞检测：越界与重叠', () => {
  const board = new Array(COLS * ROWS).fill(0)
  assert.equal(collides(board, [[0, 0]]), false)
  assert.equal(collides(board, [[-1, 0]]), true)
  assert.equal(collides(board, [[0, ROWS]]), true)
  board[0] = 1
  assert.equal(collides(board, [[0, 0]]), true)
})

test('等级越高下落越快', () => {
  assert.ok(gravityMs(1) > gravityMs(5))
  assert.ok(gravityMs(20) >= 110)
})

test('每种方块都有对应颜色（当前方块、落点虚影和「下一个」预览靠它上色）', () => {
  for (const type of Object.keys(PIECES)) {
    assert.ok(COLORS[type], `${type} 缺少颜色编号`)
    assert.ok(PALETTE[COLORS[type]], `${type} 在调色板里没有颜色`)
  }
  assert.ok(PALETTE[COLORS.garbage], '垃圾行也要有颜色')
})
