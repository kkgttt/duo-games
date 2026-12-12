// 方块对战的人机：纯逻辑的「这块放哪」+ 一个按节奏落子的薄外壳
import {COLS, ROWS, PIECES, cellsOf, collides, clearLines, createGame, move, rotate, hardDrop, tick, addGarbage, serialize, gravityMs} from './logic.js'

/** 给一个棋盘打分：消行加分，堆得高、有洞、坑坑洼洼都扣分 */
export function evaluateBoard(board, cleared) {
  const heights = new Array(COLS).fill(0)
  let holes = 0
  for (let c = 0; c < COLS; c++) {
    let seen = false
    for (let r = 0; r < ROWS; r++) {
      if (board[r * COLS + c] !== 0) {
        if (!seen) {
          heights[c] = ROWS - r
          seen = true
        }
      } else if (seen) {
        holes += 1
      }
    }
  }
  const aggregate = heights.reduce((sum, height) => sum + height, 0)
  let bump = 0
  for (let c = 0; c < COLS - 1; c++) bump += Math.abs(heights[c] - heights[c + 1])
  return cleared * 9 - aggregate * 0.5 - holes * 3.2 - bump * 0.18
}

/**
 * 当前方块该放在哪（朝向 + 列）。level: 'normal' | 'hard'
 * 把每个朝向、每一列都落到底试一遍，挑分数最高的；普通档偶尔会走一步错棋。
 */
export function choosePlacement(board, piece, level = 'normal', rng = Math.random) {
  if (!piece) return null
  const options = []
  for (let rot = 0; rot < 4; rot++) {
    const cells = PIECES[piece.type][rot]
    for (let x = -2; x < COLS; x++) {
      if (collides(board, cells.map(([cx, cy]) => [x + cx, cy]))) continue
      let y = 0
      while (!collides(board, cells.map(([cx, cy]) => [x + cx, y + cy + 1]))) y += 1
      const next = board.slice()
      for (const [cx, cy] of cells) {
        const row = y + cy
        if (row >= 0 && row < ROWS) next[row * COLS + x + cx] = 1
      }
      const {board: after, cleared} = clearLines(next)
      options.push({rot, x, score: evaluateBoard(after, cleared)})
    }
  }
  if (!options.length) return {rot: piece.rot, x: piece.x}
  options.sort((a, b) => b.score - a.score)
  if (level !== 'hard' && options.length > 1 && rng() < 0.25) {
    return options[1 + Math.floor(rng() * Math.min(3, options.length - 1))]
  }
  return options[0]
}

/**
 * 人机外壳：自己维护一份棋盘，按「转 → 平移 → 落底」落子；
 * 消行送给房主的垃圾、被塞垃圾、顶出都走和真实客人一样的动作入口。
 */
export function createBlocksBot({ctx, level = 'normal'}) {
  const state = createGame((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0)
  let acc = 0
  let think = 0
  let lastSnapshot = 0

  function afterLock(result) {
    if (result.cleared) {
      ctx.audio.play('clear')
      if (result.sent > 0) ctx.botSend('garbage', {lines: result.sent})
    }
    if (result.over) {
      ctx.botUserState('board', serialize(state))
      ctx.botSend('topout', {})
    }
  }

  return {
    update(dt) {
      if (!ctx.live() || state.over) return
      acc += dt
      const interval = gravityMs(state.level)
      while (acc >= interval && !state.over) {
        acc -= interval
        afterLock(tick(state))
      }
      think -= dt
      if (think <= 0 && state.cur && !state.over) {
        think = level === 'hard' ? 90 : 190
        const target = choosePlacement(state.board, state.cur, level)
        if (state.cur.rot !== target.rot) rotate(state)
        else if (state.cur.x < target.x) move(state, 1)
        else if (state.cur.x > target.x) move(state, -1)
        else afterLock(hardDrop(state))
      }
      const now = performance.now()
      if (now - lastSnapshot > 150) {
        lastSnapshot = now
        ctx.botUserState('board', serialize(state))
      }
    },

    onAction(name, data) {
      if (name === 'garbage') addGarbage(state, Number(data?.lines) || 0)
    },

    destroy() {}
  }
}
