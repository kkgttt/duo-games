import {COLS, ROWS, PALETTE, COLORS, cellsOf, PIECES} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

/** 方块类型是字母（I/O/T…），调色板按数字索引：这里做一次转换 */
const colorOf = (type) => PALETTE[COLORS[type]] || '#888'

function cellRect(ctx, x, y, size, color, alpha = 1) {
  const inset = size * 0.06
  const r = size * 0.17
  ctx.save()
  ctx.globalAlpha = alpha
  const glass = ctx.createLinearGradient(x, y, x, y + size)
  glass.addColorStop(0, '#fff6f3')
  glass.addColorStop(0.17, color)
  glass.addColorStop(0.73, color)
  glass.addColorStop(1, '#302658')
  ctx.fillStyle = size < 8 ? color : glass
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
  ctx.strokeStyle = size < 8 ? '#1e2245' : color
  ctx.stroke()
  // 透亮切角与侧边的反光，缩略棋盘只保留轮廓。
  if (size < 8) {
    ctx.restore()
    return
  }
  ctx.beginPath()
  ctx.moveTo(px + s * 0.1, py + s * 0.1)
  ctx.lineTo(px + s * 0.88, py + s * 0.1)
  ctx.lineTo(px + s * 0.32, py + s * 0.62)
  ctx.lineTo(px + s * 0.1, py + s * 0.62)
  ctx.fillStyle = '#fffaff28'
  ctx.fill()
  ctx.fillStyle = '#fffafa73'
  ctx.fillRect(px + s * 0.16, py + s * 0.12, s * 0.68, s * 0.13)
  ctx.fillStyle = 'rgba(0,0,0,.18)'
  ctx.fillRect(px + s * 0.1, py + s * 0.82, s * 0.8, s * 0.1)
  ctx.restore()
}

// 高楼、霓虹与倒影在棋盘尺寸变化时重绘一次。
const backgrounds = new WeakMap()

function nightCity(canvas) {
  const cached = backgrounds.get(canvas)
  if (cached?.width === canvas.width && cached.height === canvas.height) return cached
  const layer = document.createElement('canvas')
  layer.width = canvas.width
  layer.height = canvas.height
  const ctx = layer.getContext('2d')
  ctx.scale(layer.width / 100, layer.height / 200)
  const sky = ctx.createLinearGradient(0, 0, 0, 200)
  sky.addColorStop(0, '#141933')
  sky.addColorStop(0.54, '#242458')
  sky.addColorStop(0.77, '#703f76')
  sky.addColorStop(1, '#232c5f')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 100, 200)
  ctx.fillStyle = '#faf9fd55'
  for (let i = 0; i < 74; i++) {
    ctx.fillRect((i * 29 + i ** 2 * 11) % 100, (i * 13 + i ** 2 * 17) % 127, 0.56, 0.56)
  }
  // 横向光带构成日落剪影。
  ctx.save()
  ctx.beginPath()
  ctx.arc(65, 123, 19, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = '#ff98964c'
  for (let j = 0; j < 14; j++) ctx.fillRect(44, 104 + j * 3, 42, 3.4 - 0.15 * j)
  ctx.restore()
  for (let i = 0; i < 15; i++) {
    const x = i * 7
    const h = (i * 59) % 35 + 12
    const y = 158 - h
    ctx.fillStyle = i % 2 ? '#20214e' : '#171f44'
    ctx.fillRect(x, y, 7, h)
    ctx.fillStyle = i % 2 ? '#56cfe666' : '#ff81ce66'
    ctx.fillRect(x, y, 7, 0.58)
    if (i % 3 === 2) ctx.fillRect(x + 4, y - 7, 0.43, 7)
    for (let row = 0; row < 12; row++) {
      if (row * 3 + 5 > h) break
      ctx.fillRect(x + 1 + (i + row) % 2 * 2.8, y + 2 + row * 3, 1.48, 1.18)
    }
  }
  ctx.fillStyle = '#0b182f99'
  ctx.fillRect(0, 158, 100, 42)
  ctx.fillStyle = '#e984ee40'
  for (let i = 0; i < 9; i++) ctx.fillRect(0, 158 + i * i * 0.57, 100, 0.45)
  backgrounds.set(canvas, layer)
  return layer
}

/**
 * 画一块棋盘。view: {board, cur, ghostY?}
 * opts: {ghost: 是否画落点虚影}
 */
export function renderBoard(canvas, view, {ghost = true, print = false} = {}) {
  const {w, h, ctx} = print ? {w: canvas.width, h: canvas.height, ctx: canvas.getContext('2d')} : fitCanvas(canvas)
  const cell = Math.min(w / COLS, h / ROWS)
  const ox = (w - cell * COLS) / 2
  const oy = (h - cell * ROWS) / 2
  ctx.clearRect(0, 0, w, h)

  // 背景与网格
  ctx.drawImage(nightCity(canvas), ox, oy, cell * COLS, cell * ROWS)
  ctx.strokeStyle = '#afcbff29'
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
  ctx.strokeStyle = '#79cde4'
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

// 从双方最后的状态重新排版，避免把手机上的对手小窗放大到模糊。
export function comparisonCard(me, peer, won) {
  const page = document.createElement('canvas')
  page.width = 984
  page.height = 566
  const g = page.getContext('2d')
  const sky = g.createLinearGradient(0, 0, 0, page.height)
  sky.addColorStop(0, '#191d46')
  sky.addColorStop(0.65, '#442c65')
  sky.addColorStop(1, '#0d1834')
  g.fillStyle = sky
  g.fillRect(0, 0, page.width, page.height)
  g.textAlign = 'center'
  for (const [state, x, center, label, color] of [[me, 24, 412, '我', '#76f5fc'], [peer, 700, 572, '对方', '#ffadcf']]) {
    const stage = document.createElement('canvas')
    stage.width = 260
    stage.height = 520
    renderBoard(stage, state, {ghost: false, print: true})
    g.drawImage(stage, x, 23)
    g.strokeStyle = color
    g.lineWidth = 3
    g.strokeRect(x, 23, 260, 520)
    g.fillStyle = color
    g.font = 'bold 32px sans-serif'
    g.fillText(label, center, 223)
    g.font = 'bold 72px monospace'
    g.fillText(state.lines, center, 314, 133)
    for (let y = 0; y < 6; y++) g.fillRect(x > 492 ? 678 : 298, 244 + y * 13, 8, 8)
  }
  g.fillStyle = '#ffe1a5'
  g.font = 'bold 37px sans-serif'
  g.fillText('消行记录', 492, 130)
  g.font = 'bold 46px sans-serif'
  g.fillText('·', 492, 302)
  g.fillText(won ? '我方胜出' : '对方胜出', 492, 445)
  return {canvas: page, caption: '午夜霓虹街 · 双人终局'}
}
