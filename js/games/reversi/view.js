import {SIZE, EMPTY, BLACK, WHITE, inBounds, legalMoves, stoneOf} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

// 黑白棋棋盘绘制（Canvas 2D）。只负责画，不负责规则。
export function createReversiView(canvas) {
  let state = null
  let pending = null
  let hover = null
  let role = 'host' // 提示可落子点用：轮到谁就提示谁能下的点
  let anim = null
  let metrics = null

  const ANIM_MS = 280

  function computeMetrics(w, h) {
    const size = Math.min(w, h)
    const pad = size * 0.05
    const cell = (size - pad * 2) / SIZE
    return {size, pad, cell, ox: (w - size) / 2 + pad, oy: (h - size) / 2 + pad}
  }

  function cellCenter(r, c) {
    if (!metrics) return [0, 0]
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
    if (r < 0.5) return
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.shadowColor = 'rgba(0,0,0,.5)'
    ctx.shadowBlur = radius * 0.55
    ctx.shadowOffsetY = radius * 0.18
    const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
    if (stone === BLACK) {
      grad.addColorStop(0, '#5a6bc4')
      grad.addColorStop(0.5, '#1b2350')
      grad.addColorStop(1, '#0a0e26')
    } else {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(0.6, '#e8edff')
      grad.addColorStop(1, '#b4bff0')
    }
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    // 果冻质感：外圈一道细高光 + 左上角一块镜面反光
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.strokeStyle = stone === BLACK ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.9)'
    ctx.lineWidth = Math.max(1, r * 0.07)
    ctx.beginPath()
    ctx.arc(x, y, r * 0.94, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = stone === BLACK ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.95)'
    ctx.beginPath()
    ctx.ellipse(x - r * 0.3, y - r * 0.38, r * 0.3, r * 0.17, -0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  /** 这一手的动画缩放：新落的子弹一下，被翻的子转一圈 */
  function animScale(r, c, now) {
    if (!anim) return 1
    const t = Math.min(1, (now - anim.start) / ANIM_MS)
    if (t >= 1) return 1
    if (anim.lastMove && r === anim.lastMove[0] && c === anim.lastMove[1]) {
      return 0.45 + 0.55 * (1 - Math.pow(1 - t, 3))
    }
    if (anim.flipped.indexOf(r * SIZE + c) >= 0) {
      return Math.abs(Math.cos(t * Math.PI))
    }
    return 1
  }

  function draw(now = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    metrics = computeMetrics(w, h)
    const {cell, ox, oy, size, pad} = metrics
    ctx.clearRect(0, 0, w, h)

    // 棋盘底：绿色果冻板 + 顶部柔光 + 外发光
    const boardX = ox - pad
    const boardY = oy - pad
    const boardSize = size + pad * 2
    const radius = cell * 0.85
    const bg = ctx.createLinearGradient(boardX, boardY, boardX + boardSize, boardY + boardSize)
    bg.addColorStop(0, '#43b87c')
    bg.addColorStop(0.55, '#258a58')
    bg.addColorStop(1, '#14603c')
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.55)'
    ctx.shadowBlur = 26
    roundRect(ctx, boardX, boardY, boardSize, boardSize, radius)
    ctx.fillStyle = bg
    ctx.fill()
    ctx.restore()
    const sheen = ctx.createLinearGradient(0, boardY, 0, boardY + boardSize * 0.5)
    sheen.addColorStop(0, 'rgba(255,255,255,.18)')
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.save()
    roundRect(ctx, boardX, boardY, boardSize, boardSize, radius)
    ctx.clip()
    ctx.fillStyle = sheen
    ctx.fillRect(boardX, boardY, boardSize, boardSize * 0.5)
    ctx.restore()

    // 格线
    ctx.strokeStyle = 'rgba(255,255,255,.28)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i < SIZE; i++) {
      const offset = i * cell
      ctx.moveTo(ox + offset, oy)
      ctx.lineTo(ox + offset, oy + (SIZE - 1) * cell)
      ctx.moveTo(ox, oy + offset)
      ctx.lineTo(ox + (SIZE - 1) * cell, oy + offset)
    }
    ctx.stroke()

    if (!state) return
    const stoneRadius = cell * 0.42

    // 可落子点提示：轮到谁就画谁的点
    if (!state.winner && state.turn === role) {
      const mine = stoneOf(role, state.first)
      for (const [r, c] of legalMoves(state, role)) {
        const [x, y] = cellCenter(r, c)
        ctx.save()
        ctx.shadowColor = mine === BLACK ? 'rgba(10,14,38,.6)' : 'rgba(255,255,255,.55)'
        ctx.shadowBlur = cell * 0.22
        ctx.fillStyle = mine === BLACK ? 'rgba(16,22,54,.5)' : 'rgba(255,255,255,.55)'
        ctx.beginPath()
        ctx.arc(x, y, cell * 0.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
    }

    // 棋子
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const stone = state.board[r * SIZE + c]
        if (stone === EMPTY) continue
        const [x, y] = cellCenter(r, c)
        drawStone(ctx, x, y, stoneRadius, stone, 1, animScale(r, c, now))
      }
    }

    // 上一手标记（带光晕）
    if (state.lastMove) {
      const [x, y] = cellCenter(state.lastMove[0], state.lastMove[1])
      ctx.save()
      ctx.shadowColor = '#ffcb5c'
      ctx.shadowBlur = cell * 0.5
      ctx.strokeStyle = '#ffcb5c'
      ctx.lineWidth = Math.max(2, cell * 0.09)
      ctx.beginPath()
      ctx.arc(x, y, stoneRadius * 1.12, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // 悬停 / 待确认的落点
    const ghost = pending || hover
    if (ghost && !state.winner && state.board[ghost[0] * SIZE + ghost[1]] === EMPTY) {
      const [x, y] = cellCenter(ghost[0], ghost[1])
      const stone = stoneOf(state.turn, state.first)
      drawStone(ctx, x, y, stoneRadius, stone, pending ? 0.55 : 0.3)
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
    cellCenter,
    setState(next) {
      state = next
    },
    setPending(cell) {
      pending = cell
    },
    setHover(cell) {
      hover = cell
    },
    setRole(next) {
      role = next === 'guest' ? 'guest' : 'host'
    },
    animate(lastMove, flipped) {
      anim = {start: performance.now(), lastMove, flipped: flipped || []}
    },
    isAnimating() {
      return Boolean(anim && performance.now() - anim.start < ANIM_MS)
    }
  }
}
