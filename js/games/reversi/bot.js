// 黑白棋人机：纯逻辑的选点 + 一个很薄的「想一下再落子」外壳
import {BLACK, WHITE, stoneOf, legalCells, playBoard} from './logic.js'

/**
 * 位置权重表：角最高、边次之、中心附近最低。
 * 贴角的斜位（X 位）扣分，角旁直位（C 位）略加分。
 */
const WEIGHTS = [
  [120, -20, 20, 5, 5, 20, -20, 120],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [120, -20, 20, 5, 5, 20, -20, 120]
]

/**
 * 给一步落子打分（越大越好）。
 * 共同部分：位置权重 + 落子后翻子数 + 行动力（自己的路越多越好、对方的路越少越好）。
 * - normal：只看到这一步，再加一点随机噪声，偶尔下错
 * - hard：多看一层——我方落子后对方最好的应手（对我是扣分）
 */
function scoreOf(board, r, c, stone, level, rng) {
  const opponent = stone === BLACK ? WHITE : BLACK
  const played = playBoard(board, r, c, stone)
  const myCells = legalCells(played.board, stone)
  const oppCells = legalCells(played.board, opponent)
  let score = WEIGHTS[r][c] + played.flipped.length * 4 + myCells.length * 2 - oppCells.length * 4

  if (level === 'hard') {
    // 前瞻：对方这一步之后最好的应手（对我是扣分）
    let worst = 0
    for (const [orr, occ] of oppCells) {
      const reply = playBoard(played.board, orr, occ, opponent)
      const back = legalCells(reply.board, stone)
      const again = legalCells(reply.board, opponent)
      const value = WEIGHTS[orr][occ] * 0.5 + reply.flipped.length * 2 + again.length * 2 - back.length * 4
      if (value > worst) worst = value
    }
    score -= worst * 0.9
  } else {
    score += rng() * 30
  }
  return score
}

/**
 * 给所有合法落点打分并从高到低排好。level: 'normal' | 'hard'
 * 返回 [{r, c, score}]，没有合法落点时返回空数组。
 */
export function scoreMoves(state, role, level = 'normal', rng = Math.random) {
  if (!state || !state.board || state.winner) return []
  const stone = stoneOf(role, state.first)
  const out = []
  for (const [r, c] of legalCells(state.board, stone)) {
    out.push({r, c, score: scoreOf(state.board, r, c, stone, level, rng)})
  }
  out.sort((a, b) => b.score - a.score)
  return out
}

/**
 * 人机这一步下哪里。level: 'normal' | 'hard'
 * 返回 {r, c} 或 null（没得下 / 已经结束）。
 */
export function chooseMove(state, role, level = 'normal', rng = Math.random) {
  const scored = scoreMoves(state, role, level, rng)
  if (!scored.length) return null
  // 困难档只走最好的一步；普通档在前几名里随机挑，偶尔下错
  const top = level === 'hard' ? 1 : 3
  const index = Math.min(scored.length - 1, Math.floor(rng() * Math.min(top, scored.length)))
  const pick = scored[index]
  return {r: pick.r, c: pick.c}
}

/** 人机外壳：轮到自己时想一下再落子（走和真实客人一样的入口） */
export function createReversiBot({ctx, level = 'normal'}) {
  let seenMoves = -1
  let timer = 0

  return {
    update() {
      const state = ctx.state()
      if (!state || state.winner || !ctx.live()) return
      if (state.turn !== 'guest') {
        seenMoves = state.moves
        return
      }
      if (state.moves === seenMoves) return
      seenMoves = state.moves
      const delay = level === 'hard' ? 380 + Math.random() * 280 : 700 + Math.random() * 560
      clearTimeout(timer)
      timer = setTimeout(() => {
        const current = ctx.state()
        if (!current || current.winner || current.turn !== 'guest' || current.moves !== seenMoves) return
        const move = chooseMove(current, 'guest', level)
        if (move) ctx.botSend('reversi', {r: move.r, c: move.c})
      }, delay)
    },

    onAction() {
      /* 黑白棋没有人机要应答的动作 */
    },

    destroy() {
      clearTimeout(timer)
    }
  }
}
