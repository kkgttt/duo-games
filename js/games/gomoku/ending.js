import {SIZE, EMPTY, BLACK} from './logic.js'
import {createBoardView} from './view.js'
import {el} from '../../core/ui.js'

// 从实际终盘倒排，悔掉的落子不会混进复盘，离开游戏后也不必保留棋盘组件。
export function finalMoves(state) {
  if (!state?.winner || !state.history?.length) return []
  const history = state.history.slice(-5)
  const board = state.board.slice()
  const result = []
  for (let i = history.length - 1; i >= 0; i--) {
    const [r, c] = history[i]
    const end = i === history.length - 1
    result.unshift({
      moves: state.moves - history.length + i + 1,
      board: board.slice(),
      stone: board[r * SIZE + c],
      lastMove: [r, c],
      winLine: end ? state.winLine : null,
      winner: end ? state.winner : null
    })
    board[r * SIZE + c] = EMPTY
  }
  return result
}

export function endingReview(state) {
  const frames = finalMoves(state)
  if (!frames.length) return null
  const canvas = el('canvas', {width: 760, height: 760, 'aria-label': '终局复盘'})
  const label = el('strong', {'aria-live': 'polite'})
  const view = createBoardView(canvas, {reduced: true}, true)
  const steps = frames.map((frame, i) => el('button', {
    type: 'button', 'aria-label': '第 ' + frame.moves + ' 手', onclick: () => show(i)
  }, el('i', {class: frame.stone === BLACK ? 'black' : 'ivory'}), frame.moves))
  function show(i) {
    const frame = frames[i]
    const [r, c] = frame.lastMove
    for (const [k, button] of steps.entries()) button.setAttribute('aria-pressed', String(k === i))
    label.textContent = '第 ' + frame.moves + ' 手 · ' + (frame.stone === BLACK ? '黑' : '白') +
      ' ' + String.fromCharCode(65 + c) + (SIZE - r)
    view.setState(frame)
    view.draw()
  }
  show(frames.length - 1)
  return el('div', {class: 'ending-review'}, label, canvas, el('div', {class: 'ending-steps'}, steps))
}
