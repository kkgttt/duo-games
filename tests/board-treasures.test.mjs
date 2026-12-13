import test from 'node:test'
import assert from 'node:assert/strict'
import {createState as gomoku, applyMove, applyUndo, SIZE, BLACK, WHITE} from '../js/games/gomoku/logic.js'
import {finalMoves} from '../js/games/gomoku/ending.js'
import {createState as memory, flip} from '../js/games/memory/logic.js'
import {perfectAlbum, pictureTile} from '../js/games/memory/picture.js'
import {dragStep} from '../js/games/blockbattle/gesture.js'
import {landing} from '../js/games/blockbattle/view.js'
import {createGame, hardDrop, rotate, move} from '../js/games/blockbattle/logic.js'

test('五子棋末五手复盘按实际落子复原，悔掉的棋子不会出现', () => {
  let state = gomoku({first: 'guest'})
  assert.deepEqual(finalMoves(state), [])
  state = applyMove(state, 'guest', 0, 0).state
  state = applyUndo(state, 'guest').state
  for (let n = 0; n < 9; n++) {
    const move = applyMove(state, state.turn, n % 2 ? 2 : 7, 3 + Math.floor(n / 2))
    assert.ok(move.ok)
    state = move.state
  }
  const frames = finalMoves(state)
  assert.deepEqual(frames.map(f => f.moves), [5, 6, 7, 8, 9])
  assert.deepEqual(frames.map(f => f.stone), [BLACK, WHITE, BLACK, WHITE, BLACK])
  for (const f of frames) {
    assert.equal(f.board.filter(Boolean).length, f.moves)
    assert.equal(f.board[0], 0)
    assert.equal(f.board[f.lastMove[0] * SIZE + f.lastMove[1]], f.stone)
    assert.equal(Boolean(f.winLine), f.moves === 9)
  }
  assert.deepEqual(frames[4].board, state.board)
  assert.notEqual(frames[4].board, state.board)
})

test('翻牌插画的 16 个拼片无重叠，覆盖整张图', () => {
  const pieces = new Set()
  for (let i = 0; i < 16; i++) {
    const [x, y, w, h] = pictureTile(i, 800)
    assert.equal(w, 200)
    assert.equal(h, 200)
    assert.ok(x >= 0 && y >= 0 && x + w <= 800 && y + h <= 800)
    pieces.add(x + ',' + y)
  }
  assert.equal(pieces.size, 16)
})

test('完美翻牌只授予 16 手配满八对的玩家', () => {
  let state = memory({first: 'guest'})
  for (let id = 0; id < 8; id++) {
    for (const [index, type] of state.deck.entries()) {
      if (id === type) state = flip(state, 'guest', index).state
    }
  }
  assert.equal(perfectAlbum(state, 'guest'), true)
  assert.equal(perfectAlbum(state, 'host'), false)
  assert.equal(perfectAlbum({...state, moves: 18}, 'guest'), false)
})

test('方块单指拖动主轴吸附，慢拖保留余量，上滑不会触发硬降', () => {
  const start = {x: 110, y: 88}
  const left = dragStep(start, 59, 94, 20)
  assert.deepEqual(left, {x: 70, y: 94, horizontal: -2, down: 0})
  assert.equal(dragStep(left, 50, 94, 20).horizontal, -1)
  assert.equal(dragStep(start, 110, 106, 20).down, 0)
  assert.equal(dragStep(start, 116, 128, 20).down, 2)
  assert.equal(dragStep(start, 110, 4, 20).down, 0)
})

test('方块引导线落点与真实硬降距离一致，含旋转、堆叠和贴边', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const game = createGame(seed)
    for (let n = 0; n < 12 && !game.over; n++) {
      if (n % 2) rotate(game)
      for (let j = 0; j < n % 6; j++) move(game, n % 3 ? -1 : 1)
      const distance = landing(game.board, game.cur) - game.cur.y
      assert.equal(hardDrop(game).dropped, distance)
    }
  }
})
