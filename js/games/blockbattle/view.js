import {COLS, ROWS, PALETTE, COLORS, cellsOf, PIECES} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

/** 方块类型是字母（I/O/T…），调色板按数字索引：这里做一次转换 */
const colorOf = (type) => PALETTE[COLORS[type]] || '#888'

function cellRect(ctx, x, y, size, color, alpha = 1) {
  const inset = size * 0.06
  const r = size * 0.17
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath()
  const px = x + inset
  const py = y + inset
  const s = size - inset * 2
  ctx.moveTo(px + r, py)
  ctx.arcTo(px + s, py, px + s, py + s, r)
  ctx.arcTo(px + s, py + s, px, py + s, r)
  ctx.arcTo(px, py + s, px, py, r)
  ctx.arcTo(px, py, px + s, py, r)
  ctx.closePath()
  ctx.fill()
  ctx.lineWidth = size * 0.064
  ctx.strokeStyle = '#273f39'
  ctx.stroke()
  // 木块的亮边和底边，缩略棋盘只保留轮廓。
  if (size < 8) {
    ctx.restore()
    return
  }
  ctx.fillStyle = 'rgba(255,255,255,.34)'
  ctx.fillRect(px + s * 0.16, py + s * 0.12, s * 0.68, s * 0.13)
  ctx.fillStyle = 'rgba(0,0,0,.18)'
  ctx.fillRect(px + s * 0.1, py + s * 0.82, s * 0.8, s * 0.1)
  ctx.restore()
}

/**
 * 画一块棋盘。view: {board, cur, ghostY?}
 * opts: {ghost: 是否画落点虚影}
 */
export function renderBoard(canvas, view, {ghost = true} = {}) {
  const {w, h, ctx} = fitCanvas(canvas)
  const cell = Math.min(w / COLS, h / ROWS)
  const ox = (w - cell * COLS) / 2
  const oy = (h - cell * ROWS) / 2
  ctx.clearRect(0, 0, w, h)

  // 背景与网格
  ctx.fillStyle = '#fff8e6'
  ctx.fillRect(ox, oy, cell * COLS, cell * ROWS)
  ctx.strokeStyle = '#e6dfc9'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let c = 1; c < COLS; c++) {
    ctx.moveTo(ox + c * cell, oy)
    ctx.lineTo(ox + c * cell, oy + cell * ROWS)
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.moveTo(ox, oy + r * cell)
    ctx.lineTo(ox + cell * COLS, oy + r * cell)
  }
  ctx.stroke()
  ctx.strokeStyle = '#496754'
  ctx.lineWidth = ghost ? 2 : 1
  ctx.strokeRect(ox, oy, cell * COLS, cell * ROWS)

  if (!view) return {cell, ox, oy}

  const {board, cur} = view
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const value = board[r * COLS + c]
      if (!value) continue
      cellRect(ctx, ox + c * cell, oy + r * cell, cell, PALETTE[value] || '#888')
    }
  }

  if (cur) {
    if (ghost) {
      // 落点虚影
      let y = cur.y
      const fits = (yy) =>
        !PIECES[cur.type][cur.rot].some(([px, py]) => {
          const x = cur.x + px
          const ty = yy + py
          return x < 0 || x >= COLS || ty >= ROWS || (ty >= 0 && board[ty * COLS + x] !== 0)
        })
      while (fits(y + 1)) y++
      if (y !== cur.y) {
        for (const [px, py] of PIECES[cur.type][cur.rot]) {
          const ty = y + py
          if (ty < 0) continue
          cellRect(ctx, ox + (cur.x + px) * cell, oy + ty * cell, cell, colorOf(cur.type), 0.38)
        }
      }
    }
    for (const [x, y] of cellsOf(cur)) {
      if (y < 0) continue
      cellRect(ctx, ox + x * cell, oy + y * cell, cell, colorOf(cur.type))
    }
  }

  return {cell, ox, oy}
}

/** 只画一个方块（用于「下一个」预览） */
export function renderPiece(canvas, type) {
  const {w, h, ctx} = fitCanvas(canvas)
  ctx.clearRect(0, 0, w, h)
  if (!type || !PIECES[type]) return
  const cells = PIECES[type][0]
  const xs = cells.map((c) => c[0])
  const ys = cells.map((c) => c[1])
  const width = Math.max(...xs) - Math.min(...xs) + 1
  const height = Math.max(...ys) - Math.min(...ys) + 1
  const cell = Math.min(w / (width + 0.6), h / (height + 0.6))
  const ox = (w - width * cell) / 2 - Math.min(...xs) * cell
  const oy = (h - height * cell) / 2 - Math.min(...ys) * cell
  for (const [x, y] of cells) cellRect(ctx, ox + x * cell, oy + y * cell, cell, colorOf(type))
}
