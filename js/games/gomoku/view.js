import {SIZE, EMPTY, BLACK, inBounds} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

// 棋盘绘制（Canvas 2D）。只负责画，不负责规则。
export function createBoardView(canvas) {
  let state = null
  let pending = null
  let hover = null
  let anim = null
  let metrics = null

  function computeMetrics(w, h) {
    const size = Math.min(w, h)
    const pad = size * 0.055
    const cell = (size - pad * 2) / (SIZE - 1)
    return {size, pad, cell, ox: (w - size) / 2 + pad, oy: (h - size) / 2 + pad}
  }

  function cellCenter(r, c) {
    return [metrics.ox + c * metrics.cell, metrics.oy + r * metrics.cell]
  }

  function roundRect(ctx, x, y, w, h, radius) {
    ctx.beginPath()
    ctx.moveTo(x + radius, y)
    ctx.arcTo(x + w, y, x + w, y + h, radius)
    ctx.arcTo(x + w, y + h, x, y + h, radius)
    ctx.arcTo(x, y + h, x, y, radius)
    ctx.arcTo(x, y, x + w, y, radius)
    ctx.closePath()
  }

  function drawStone(ctx, x, y, radius, stone, alpha = 1, scale = 1) {
    const r = radius * scale
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.shadowColor = 'rgba(0,0,0,.45)'
    ctx.shadowBlur = radius * 0.5
    ctx.shadowOffsetY = radius * 0.16
    const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
    if (stone === BLACK) {
      grad.addColorStop(0, '#4a5aa8')
      grad.addColorStop(0.5, '#161d42')
      grad.addColorStop(1, '#070a1c')
    } else {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(0.6, '#e4e9ff')
      grad.addColorStop(1, '#aab4e0')
    }
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  function draw(now = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    metrics = computeMetrics(w, h)
    const {cell, ox, oy, size} = metrics
    ctx.clearRect(0, 0, w, h)

    // 棋盘底
    const boardX = ox - cell * 0.85
    const boardY = oy - cell * 0.85
    const boardSize = size - cell * 0.7 + cell * 1.7
    const bg = ctx.createLinearGradient(boardX, boardY, boardX + boardSize, boardY + boardSize)
    bg.addColorStop(0, '#24306b')
    bg.addColorStop(1, '#141a40')
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.5)'
    ctx.shadowBlur = 24
    roundRect(ctx, boardX, boardY, boardSize, boardSize, cell * 0.6)
    ctx.fillStyle = bg
    ctx.fill()
    ctx.restore()

    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,.2)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i < SIZE; i++) {
      ctx.moveTo(ox + i * cell, oy)
      ctx.lineTo(ox + i * cell, oy + (SIZE - 1) * cell)
      ctx.moveTo(ox, oy + i * cell)
      ctx.lineTo(ox + (SIZE - 1) * cell, oy + i * cell)
    }
    ctx.stroke()

    // 星位
    ctx.fillStyle = 'rgba(255,255,255,.45)'
    for (const [r, c] of [
      [3, 3],
      [3, 11],
      [7, 7],
      [11, 3],
      [11, 11]
    ]) {
      const [x, y] = cellCenter(r, c)
      ctx.beginPath()
      ctx.arc(x, y, Math.max(2, cell * 0.11), 0, Math.PI * 2)
      ctx.fill()
    }

    if (!state) return
    const radius = cell * 0.44

    // 棋子
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const stone = state.board[r * SIZE + c]
        if (stone === EMPTY) continue
        const [x, y] = cellCenter(r, c)
        let scale = 1
        if (anim && anim.r === r && anim.c === c) {
          const t = Math.min(1, (now - anim.start) / 190)
          scale = 0.45 + 0.55 * (1 - Math.pow(1 - t, 3))
        }
        drawStone(ctx, x, y, radius, stone, 1, scale)
      }
    }

    // 最后一手标记
    if (state.lastMove) {
      const [x, y] = cellCenter(state.lastMove[0], state.lastMove[1])
      ctx.strokeStyle = '#22d3ee'
      ctx.lineWidth = Math.max(1.5, cell * 0.08)
      ctx.beginPath()
      ctx.arc(x, y, radius * 0.34, 0, Math.PI * 2)
      ctx.stroke()
    }

    // 悬停 / 待确认的落点
    const ghost = pending || hover
    if (ghost && !state.winner && state.board[ghost[0] * SIZE + ghost[1]] === EMPTY) {
      const [x, y] = cellCenter(ghost[0], ghost[1])
      const stone = state.turn === 'host' ? BLACK : 2
      drawStone(ctx, x, y, radius, stone, pending ? 0.55 : 0.3)
    }

    // 五连高亮
    if (state.winLine && state.winLine.length) {
      const first = cellCenter(state.winLine[0][0], state.winLine[0][1])
      const last = cellCenter(state.winLine[state.winLine.length - 1][0], state.winLine[state.winLine.length - 1][1])
      ctx.save()
      ctx.lineCap = 'round'
      ctx.shadowColor = '#ffc24b'
      ctx.shadowBlur = 18
      const grad = ctx.createLinearGradient(first[0], first[1], last[0], last[1])
      grad.addColorStop(0, '#ff6ea8')
      grad.addColorStop(1, '#ffc24b')
      ctx.strokeStyle = grad
      ctx.lineWidth = Math.max(3, cell * 0.2)
      ctx.beginPath()
      ctx.moveTo(first[0], first[1])
      ctx.lineTo(last[0], last[1])
      ctx.stroke()
      ctx.restore()
    }
  }

  function cellFromEvent(event) {
    if (!metrics) return null
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const c = Math.round((x - metrics.ox) / metrics.cell)
    const r = Math.round((y - metrics.oy) / metrics.cell)
    if (!inBounds(r, c)) return null
    const [cx, cy] = cellCenter(r, c)
    if (Math.hypot(x - cx, y - cy) > metrics.cell * 0.48) return null
    return [r, c]
  }

  return {
    draw,
    cellFromEvent,
    cellCenter: (r, c) => (metrics ? cellCenter(r, c) : [0, 0]),
    get cell() {
      return metrics?.cell ?? 0
    },
    setState(next) {
      state = next
    },
    setPending(cell) {
      pending = cell
    },
    setHover(cell) {
      hover = cell
    },
    animate(cell) {
      anim = {r: cell[0], c: cell[1], start: performance.now()}
    },
    isAnimating() {
      return Boolean(anim && performance.now() - anim.start < 220)
    }
  }
}
