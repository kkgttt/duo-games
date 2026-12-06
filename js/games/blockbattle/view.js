import {COLS, ROWS, PALETTE, cellsOf, PIECES} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

function cellRect(ctx, x, y, size, color, alpha = 1) {
  const inset = size * 0.06
  const r = Math.max(1.5, size * 0.18)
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
  ctx.fillStyle = 'rgba(255,255,255,.22)'
  ctx.fillRect(px + s * 0.14, py + s * 0.12, s * 0.72, s * 0.14)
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
  ctx.fillStyle = 'rgba(8,12,28,.72)'
  ctx.fillRect(ox, oy, cell * COLS, cell * ROWS)
  ctx.strokeStyle = 'rgba(255,255,255,.06)'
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
      const probe = {...cur}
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
          cellRect(ctx, ox + (cur.x + px) * cell, oy + ty * cell, cell, PALETTE[cur.type], 0.22)
        }
      }
      void probe
    }
    for (const [x, y] of cellsOf(cur)) {
      if (y < 0) continue
      cellRect(ctx, ox + x * cell, oy + y * cell, cell, PALETTE[cur.type])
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
  for (const [x, y] of cells) cellRect(ctx, ox + x * cell, oy + y * cell, cell, PALETTE[type])
}
