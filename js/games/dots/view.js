import {EMPTY, BLACK, stoneOf} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

// 点格棋绘制（Canvas 2D）。只负责画，不负责规则。
const BLACK_LINE = '#7f8cf5'
const WHITE_LINE = '#eef2ff'
const DOT_COLOR = 'rgba(226, 234, 255, .82)'
const LAST_COLOR = '#2fdcff'

export function createDotsView(canvas) {
  let state = null
  let pending = null
  let hover = null
  let anim = null
  let metrics = null

  function computeMetrics(w, h) {
    const dots = state ? state.dots : 6
    const size = Math.min(w, h)
    const pad = size * 0.09
    const cell = (size - pad * 2) / (dots - 1)
    return {size, pad, cell, ox: (w - size) / 2 + pad, oy: (h - size) / 2 + pad}
  }

  /** 按当前画布尺寸算一次布局 */
  function layout() {
    const rect = canvas.getBoundingClientRect()
    metrics = computeMetrics(Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)))
    return metrics
  }

  function pointAt(r, c) {
    return [metrics.ox + c * metrics.cell, metrics.oy + r * metrics.cell]
  }

  /** 一条边的两个端点 */
  function edgePoints(type, r, c) {
    const a = pointAt(r, c)
    if (type === 'h') {
      const b = pointAt(r, c + 1)
      return [a, b]
    }
    const b = pointAt(r + 1, c)
    return [a, b]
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

  /** 格子涂色（黑方靛蓝、白方亮白） */
  function drawBox(ctx, br, bc, owner, scale = 1, alpha = 1) {
    const cell = metrics.cell
    const x = metrics.ox + bc * cell
    const y = metrics.oy + br * cell
    const size = cell * scale
    const off = (cell - size) / 2
    ctx.save()
    ctx.globalAlpha = alpha
    const grad =
      owner === BLACK
        ? ctx.createLinearGradient(x, y, x + size, y + size)
        : ctx.createLinearGradient(x + size, y, x, y + size)
    if (owner === BLACK) {
      grad.addColorStop(0, '#5d6bd2')
      grad.addColorStop(1, '#1b2350')
    } else {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(1, '#c3cdf7')
    }
    ctx.shadowColor = 'rgba(0,0,0,.45)'
    ctx.shadowBlur = cell * 0.3
    ctx.shadowOffsetY = cell * 0.08
    roundRect(ctx, x + off, y + off, size, size, cell * 0.18)
    ctx.fillStyle = grad
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.strokeStyle = owner === BLACK ? 'rgba(190,200,255,.45)' : 'rgba(255,255,255,.85)'
    ctx.lineWidth = Math.max(1, cell * 0.035)
    ctx.stroke()
    // 格子正中的小圆点，标出这一格归谁
    const cx = x + cell / 2
    const cy = y + cell / 2
    ctx.fillStyle = owner === BLACK ? 'rgba(226,234,255,.9)' : '#5d6bd2'
    ctx.beginPath()
    ctx.arc(cx, cy, cell * 0.11, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  /** 画一条已经连上的边 */
  function drawEdge(ctx, type, r, c, owner, width = 1, alpha = 1, glow = 0) {
    const [a, b] = edgePoints(type, r, c)
    const cell = metrics.cell
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(2, cell * 0.11 * width)
    if (glow) {
      ctx.shadowColor = LAST_COLOR
      ctx.shadowBlur = cell * glow
    }
    ctx.strokeStyle = owner === BLACK ? BLACK_LINE : WHITE_LINE
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
    ctx.restore()
  }

  /** 预览（悬停 / 客人待确认的那条边） */
  function drawGhost(ctx, type, r, c, owner, alpha, dashed) {
    const [a, b] = edgePoints(type, r, c)
    const cell = metrics.cell
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(2, cell * 0.1)
    if (dashed) ctx.setLineDash([cell * 0.22, cell * 0.16])
    ctx.strokeStyle = owner === BLACK ? BLACK_LINE : WHITE_LINE
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
    ctx.restore()
  }

  function draw(now = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    metrics = computeMetrics(w, h)
    const {cell, ox, oy, size} = metrics
    const dots = state ? state.dots : 6
    ctx.clearRect(0, 0, w, h)

    // 棋盘底：糖果靛蓝渐变 + 顶部柔光 + 外发光
    const boardX = ox - cell * 0.85
    const boardY = oy - cell * 0.85
    const boardSize = size - cell * 0.7 + cell * 1.7
    const bg = ctx.createLinearGradient(boardX, boardY, boardX + boardSize, boardY + boardSize)
    bg.addColorStop(0, '#33439c')
    bg.addColorStop(1, '#1a2158')
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.55)'
    ctx.shadowBlur = 26
    roundRect(ctx, boardX, boardY, boardSize, boardSize, cell * 0.9)
    ctx.fillStyle = bg
    ctx.fill()
    ctx.restore()
    const sheen = ctx.createLinearGradient(0, boardY, 0, boardY + boardSize * 0.5)
    sheen.addColorStop(0, 'rgba(255,255,255,.16)')
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.save()
    roundRect(ctx, boardX, boardY, boardSize, boardSize, cell * 0.9)
    ctx.clip()
    ctx.fillStyle = sheen
    ctx.fillRect(boardX, boardY, boardSize, boardSize * 0.5)
    ctx.restore()

    if (!state) return
    const boxes = dots - 1

    // 已经拿到的格子：填上归属颜色
    for (let br = 0; br < boxes; br++) {
      for (let bc = 0; bc < boxes; bc++) {
        const owner = state.boxes[br * boxes + bc]
        if (owner === EMPTY) continue
        let scale = 1
        let alpha = 1
        if (anim && anim.boxes) {
          for (let i = 0; i < anim.boxes.length; i++) {
            const box = anim.boxes[i]
            if (box[0] !== br || box[1] !== bc) continue
            const t = Math.min(1, (now - anim.start) / 240)
            scale = 0.55 + 0.45 * (1 - Math.pow(1 - t, 3))
            alpha = Math.min(1, t * 2)
          }
        }
        drawBox(ctx, br, bc, owner, scale, alpha)
      }
    }

    // 点阵
    ctx.save()
    ctx.fillStyle = DOT_COLOR
    for (let r = 0; r < dots; r++) {
      for (let c = 0; c < dots; c++) {
        const [x, y] = pointAt(r, c)
        ctx.beginPath()
        ctx.arc(x, y, Math.max(1.6, cell * 0.07), 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()

    // 已连的边：按连它的人着色
    for (let r = 0; r < dots; r++) {
      for (let c = 0; c < dots - 1; c++) {
        const owner = state.h[r * (dots - 1) + c]
        if (owner === EMPTY) continue
        const isLast = state.lastEdge && state.lastEdge.type === 'h' && state.lastEdge.r === r && state.lastEdge.c === c
        drawEdge(ctx, 'h', r, c, owner, 1, 1, 0)
        if (isLast) drawEdge(ctx, 'h', r, c, owner, 1.35, 0.95, 0.5)
      }
    }
    for (let r = 0; r < dots - 1; r++) {
      for (let c = 0; c < dots; c++) {
        const owner = state.v[r * dots + c]
        if (owner === EMPTY) continue
        const isLast = state.lastEdge && state.lastEdge.type === 'v' && state.lastEdge.r === r && state.lastEdge.c === c
        drawEdge(ctx, 'v', r, c, owner, 1, 1, 0)
        if (isLast) drawEdge(ctx, 'v', r, c, owner, 1.35, 0.95, 0.5)
      }
    }

    // 上一条边：单独高亮一下
    if (state.lastEdge) {
      const last = state.lastEdge
      const owner = last.type === 'h' ? state.h[last.r * (dots - 1) + last.c] : state.v[last.r * dots + last.c]
      drawEdge(ctx, last.type, last.r, last.c, owner === EMPTY ? BLACK : owner, 1.5, 0.9, 0.8)
    }

    // 悬停 / 待确认的边
    const turnOwner = stoneOf(state.turn, state.first)
    const ghost = pending || hover
    if (ghost && !state.winner) {
      const used = ghost.type === 'h' ? state.h[ghost.r * (dots - 1) + ghost.c] : state.v[ghost.r * dots + ghost.c]
      if (used === EMPTY) drawGhost(ctx, ghost.type, ghost.r, ghost.c, turnOwner, pending ? 0.75 : 0.4, true)
    }
  }

  /** 点到哪条未连的边（取最近的一条，方便手指操作） */
  function edgeFromEvent(event) {
    if (!state) return null
    if (!metrics) layout()
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const dots = state.dots
    const boxes = dots - 1
    let best = null
    let bestDist = Infinity
    for (let r = 0; r < dots; r++) {
      for (let c = 0; c < boxes; c++) {
        if (state.h[r * boxes + c] !== EMPTY) continue
        const [a, b] = edgePoints('h', r, c)
        const dist = distToSegment(x, y, a[0], a[1], b[0], b[1])
        if (dist < bestDist) {
          bestDist = dist
          best = {type: 'h', r, c}
        }
      }
    }
    for (let r = 0; r < boxes; r++) {
      for (let c = 0; c < dots; c++) {
        if (state.v[r * dots + c] !== EMPTY) continue
        const [a, b] = edgePoints('v', r, c)
        const dist = distToSegment(x, y, a[0], a[1], b[0], b[1])
        if (dist < bestDist) {
          bestDist = dist
          best = {type: 'v', r, c}
        }
      }
    }
    if (!best) return null
    if (bestDist > metrics.cell * 0.45) return null
    return best
  }

  /** 点到最近一条线段的距离 */
  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1
    const dy = y2 - y1
    const len2 = dx * dx + dy * dy
    let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0
    if (t < 0) t = 0
    else if (t > 1) t = 1
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
  }

  return {
    draw,
    edgeFromEvent,
    edgeCenter(type, r, c) {
      if (!metrics) layout()
      const [a, b] = edgePoints(type, r, c)
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    },
    setState(next) {
      state = next
    },
    setPending(edge) {
      pending = edge
    },
    setHover(edge) {
      hover = edge
    },
    animate(edge, completed) {
      if (!edge) return
      anim = {edge, boxes: completed || [], start: performance.now()}
    },
    isAnimating() {
      return Boolean(anim && performance.now() - anim.start < 280)
    }
  }
}
