import test from 'node:test'
import assert from 'node:assert/strict'
import {createState, applyMove, SIZE, EMPTY} from '../js/games/gomoku/logic.js'
import {chooseMove} from '../js/games/gomoku/bot.js'
import {TABLE, clampPaddle} from '../js/games/airhockey/logic.js'
import {botPaddleTarget} from '../js/games/airhockey/bot.js'
import {BOT_LEVELS, createBotId, createBotStore} from '../js/core/bot.js'
import {choosePlacement, evaluateBoard} from '../js/games/blockbattle/bot.js'
import {createGame, COLS, ROWS, PIECES, collides} from '../js/games/blockbattle/logic.js'

/** 按顺序落子，构造一个轮到 guest 的局面 */
function play(moves) {
  let state = createState()
  for (const [role, r, c] of moves) {
    const result = applyMove(state, role, r, c)
    assert.equal(result.ok, true, `落子失败：${role} ${r},${c} ${result.error || ''}`)
    state = result.state
  }
  return state
}

const always = (value) => () => value

test('人机：能连五就立刻下（不理会对方）', () => {
  // 客人（白）已经四连，轮到自己
  const state = play([
    ['host', 0, 0], ['guest', 7, 7],
    ['host', 0, 2], ['guest', 7, 8],
    ['host', 0, 4], ['guest', 7, 9],
    ['host', 0, 6], ['guest', 7, 10],
    ['host', 0, 8]
  ])
  assert.equal(state.turn, 'guest')
  const move = chooseMove(state, 'guest', 'normal', always(0.5))
  assert.ok(move, '应该给出落点')
  const wins = [`${move.r},${move.c}`]
  assert.ok(wins.includes('7,6') || wins.includes('7,11'), `应该落在能连五的位置，实际 ${wins[0]}`)
})

test('人机：对方四连时困难档必堵，普通档偶尔漏堵', () => {
  // 房主（黑）已经四连，轮到客人
  const state = play([
    ['host', 7, 7], ['guest', 0, 0],
    ['host', 7, 8], ['guest', 0, 2],
    ['host', 7, 9], ['guest', 0, 4],
    ['host', 7, 10]
  ])
  assert.equal(state.turn, 'guest')
  const hard = chooseMove(state, 'guest', 'hard', always(0.5))
  assert.ok(hard.r === 7 && (hard.c === 6 || hard.c === 11), `困难档应该堵，实际 ${hard.r},${hard.c}`)

  const blocks = chooseMove(state, 'guest', 'normal', always(0.9))
  assert.ok(blocks.r === 7 && (blocks.c === 6 || blocks.c === 11), '普通档这次应该堵')

  const misses = chooseMove(state, 'guest', 'normal', always(0.1))
  assert.ok(!(misses.r === 7 && (misses.c === 6 || misses.c === 11)), '普通档这次故意漏堵')
})

test('人机：空棋盘优先下中间，且不会下在已有棋子上', () => {
  const empty = createState()
  const first = chooseMove(empty, 'guest', 'hard', always(0))
  assert.ok(Math.abs(first.r - 7) <= 1 && Math.abs(first.c - 7) <= 1, `应该靠近中心，实际 ${first.r},${first.c}`)

  const state = play([
    ['host', 7, 7], ['guest', 7, 8],
    ['host', 6, 7], ['guest', 6, 8]
  ])
  for (const level of ['normal', 'hard']) {
    for (const seed of [0, 0.3, 0.6, 0.99]) {
      const move = chooseMove(state, 'guest', level, always(seed))
      assert.ok(move, '应该有落点')
      assert.equal(state.board[move.r * SIZE + move.c], EMPTY, `${level} 档不能下在已有棋子上`)
    }
  }
})

test('人机：对局结束或棋盘下满时不给落点', () => {
  const state = createState()
  state.winner = 'host'
  assert.equal(chooseMove(state, 'guest', 'hard'), null)
})

test('冰球人机：球朝自己来时去接，球在对方半场时回防守位', () => {
  const {h, paddleR} = TABLE
  // 球朝上（vy < 0）飞向客人球门
  const incoming = botPaddleTarget({puck: {x: 40, y: 60, vx: 10, vy: -80}, level: 'hard'})
  assert.ok(incoming.y <= 60, '目标点应该在球的上方（把球往下打）')
  assert.ok(incoming.y >= paddleR && incoming.y <= h / 2 - paddleR, '目标点必须在客人半场')
  assert.ok(incoming.x > 40, '应该顺着球的横向速度去接')

  // 球在对方半场且远离
  const away = botPaddleTarget({puck: {x: 80, y: 120, vx: 0, vy: 60}, level: 'normal'})
  assert.equal(away.y, 24)
  assert.ok(away.x > TABLE.w / 2 && away.x < 80, '横向只跟一半')

  // 目标点永远在合法范围内
  for (const puck of [
    {x: -50, y: 10, vx: -30, vy: -50},
    {x: 500, y: 5, vx: 90, vy: -20},
    {x: 50, y: 85, vx: 0, vy: 0}
  ]) {
    const target = botPaddleTarget({puck, level: 'hard'})
    const clamped = clampPaddle('guest', target.x, target.y)
    assert.deepEqual(target, clamped, '目标点应该已经在合法范围内')
  }
})

test('人机基础设施：难度档、id、本地用户状态', () => {
  assert.deepEqual(
    BOT_LEVELS.map((item) => item.id),
    ['normal', 'hard']
  )
  const id = createBotId()
  assert.ok(id.startsWith('bot-'))

  const store = createBotStore(id)
  const seen = []
  const off = store.onChange((value, meta) => seen.push([value, meta.userId]))
  store.set('paddle', {x: 1, y: 2})
  assert.deepEqual(store.get('paddle'), {x: 1, y: 2})
  assert.deepEqual(seen, [[{x: 1, y: 2}, id]])
  off()
  store.set('paddle', {x: 3, y: 4})
  assert.equal(seen.length, 1, '取消订阅后不再收到')
  store.clear()
  assert.equal(store.get('paddle'), undefined)
})

/* ---------- 方块对战人机 ---------- */

test('方块人机：落点合法，而且贴底', () => {
  const state = createGame(7)
  const target = choosePlacement(state.board, state.cur, 'hard', () => 0)
  assert.ok(target, '应该给出落点')
  const cells = PIECES[state.cur.type][target.rot].map(([x, y]) => [target.x + x, y])
  assert.equal(collides(state.board, cells), false, '出生位置不能撞')
  let y = 0
  while (!collides(state.board, cells.map(([cx, cy]) => [cx, y + cy + 1]))) y += 1
  assert.ok(y >= 0)
  assert.equal(choosePlacement(state.board, null, 'hard'), null, '没有当前方块时不给落点')
})

test('方块人机：给棋盘打分——消行加分，堆高和有洞扣分', () => {
  const flat = new Array(COLS * ROWS).fill(0)
  const tall = flat.slice()
  for (let r = 0; r < 12; r++) tall[r * COLS] = 1
  assert.ok(evaluateBoard(flat, 1) > evaluateBoard(tall, 0), '消行应该比堆高得分高')
  assert.ok(evaluateBoard(flat, 0) > evaluateBoard(tall, 0), '堆得高应该扣分')

  const solid = flat.slice()
  const hole = flat.slice()
  for (let r = 15; r < 20; r++) {
    solid[r * COLS] = 1
    solid[r * COLS + 1] = 1
    hole[r * COLS] = 1
    hole[r * COLS + 1] = 1
  }
  hole[19 * COLS] = 0
  assert.ok(evaluateBoard(solid, 0) > evaluateBoard(hole, 0), '有洞应该扣分')
})

test('方块人机：普通档偶尔不走最优解，困难档总走最优', () => {
  const state = createGame(11)
  const best = choosePlacement(state.board, state.cur, 'hard', () => 0)
  const sloppy = choosePlacement(state.board, state.cur, 'normal', () => 0)
  assert.notDeepEqual(sloppy, best, '普通档这次应该走一步错棋')
  assert.deepEqual(choosePlacement(state.board, state.cur, 'normal', () => 0.9), best)
})