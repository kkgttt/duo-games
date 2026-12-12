// 五子棋人机：纯逻辑的选点 + 一个很薄的「想一下再落子」外壳
import {SIZE, EMPTY, BLACK, WHITE, stoneOf, inBounds, forbiddenReason} from './logic.js'

const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1]
]
const CHAIN_WEIGHT = [0, 12, 120, 1200, 12000]
const WIN = 1e6

/** 在 (r,c) 落 stone 后，四个方向里最长的连子数与开放端数 */
function bestLine(board, r, c, stone) {
  let best = {len: 0, open: 0}
  for (const [dr, dc] of DIRS) {
    let len = 1
    let open = 0
    for (const sign of [-1, 1]) {
      let nr = r + dr * sign
      let nc = c + dc * sign
      while (inBounds(nr, nc) && board[nr * SIZE + nc] === stone) {
        len += 1
        nr += dr * sign
        nc += dc * sign
      }
      if (inBounds(nr, nc) && board[nr * SIZE + nc] === EMPTY) open += 1
    }
    if (len > best.len || (len === best.len && open > best.open)) best = {len, open}
  }
  return best
}

function value(line) {
  if (line.len >= 5) return WIN
  const base = CHAIN_WEIGHT[Math.min(line.len, 4)]
  return base * (line.open === 2 ? 2 : line.open === 1 ? 1 : 0.35)
}

/** 越靠中间越好 */
function centerBonus(r, c) {
  const mid = (SIZE - 1) / 2
  return Math.max(0, 6 - (Math.abs(r - mid) + Math.abs(c - mid))) * 1.5
}

/**
 * 人机这一步下哪里。level: 'normal' | 'hard'
 * - 自己能连五就下；对方能连五就堵（普通档有 25% 概率漏堵）
 * - 否则按「自己的连子价值 + 对方连子价值 × 0.95 + 中心偏好」打分，普通档在前几名里随机挑
 */
export function chooseMove(state, role, level = 'normal', rng = Math.random) {
  if (!state || state.winner) return null
  const mine = stoneOf(role, state.first)
  const theirs = mine === BLACK ? WHITE : BLACK
  const board = state.board
  const cells = []
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r * SIZE + c] !== EMPTY) continue
      // 黑方有禁手：禁手点直接跳过（成五的点不算禁手，forbiddenReason 会放行）
      if (mine === BLACK && forbiddenReason(board, r, c)) continue
      cells.push({
        r,
        c,
        attack: value(bestLine(board, r, c, mine)),
        defend: value(bestLine(board, r, c, theirs))
      })
    }
  }
  if (!cells.length) return null
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]

  const wins = cells.filter((cell) => cell.attack >= WIN)
  if (wins.length) return pick(wins)

  const blocks = cells.filter((cell) => cell.defend >= WIN)
  const seesThreat = level === 'hard' || rng() >= 0.25
  if (blocks.length && seesThreat) return pick(blocks)

  // 普通档偶尔「没看见」对方的连五威胁：这时把堵点排除在外，当普通一步来挑
  const pool = blocks.length && !seesThreat ? cells.filter((cell) => cell.defend < WIN) : cells
  const noise = level === 'hard' ? 3 : 40
  const scored = (pool.length ? pool : cells)
    .map((cell) => ({
      ...cell,
      score: cell.attack + cell.defend * 0.95 + centerBonus(cell.r, cell.c) + rng() * noise
    }))
    .sort((a, b) => b.score - a.score)
  const top = level === 'hard' ? 1 : 3
  return scored[Math.min(scored.length - 1, Math.floor(rng() * Math.min(top, scored.length)))]
}

/** 人机外壳：轮到自己时想一下再落子；房主请求悔棋时同意 */
export function createGomokuBot({ctx, level = 'normal'}) {
  let seenMoves = -1
  let timer = 0
  let undoTimer = 0

  return {
    update() {
      if (undoTimer) return
      const state = ctx.state()
      if (!state || state.winner || !ctx.live()) return
      if (state.turn !== 'guest') {
        seenMoves = state.moves
        return
      }
      if (state.moves === seenMoves) return
      seenMoves = state.moves
      const delay = level === 'hard' ? 320 + Math.random() * 260 : 620 + Math.random() * 520
      clearTimeout(timer)
      timer = setTimeout(() => {
        const current = ctx.state()
        if (!current || current.winner || current.turn !== 'guest' || current.moves !== seenMoves) return
        const move = chooseMove(current, 'guest', level)
        if (move) ctx.botSend('move', {r: move.r, c: move.c})
      }, delay)
    },

    onAction(name, data) {
      if (name === 'undo' && data?.type === 'req') {
        clearTimeout(timer)
        clearTimeout(undoTimer)
        seenMoves = -1
        undoTimer = setTimeout(() => {
          undoTimer = 0
          if (ctx.live()) ctx.botSend('undo', {...data, type: 'res', ok: true, role: 'host'})
        }, 180)
      }
    },

    destroy() {
      clearTimeout(timer)
      clearTimeout(undoTimer)
    }
  }
}
