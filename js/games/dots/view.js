import {boardSurface} from '../gomoku/tabletop.js'
import {EMPTY, BLACK, stoneOf} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

// 点格棋绘制（Canvas 2D）。只负责画，不负责规则。
const BLACK_LINE = '#116756'
const WHITE_LINE = '#c85332'
const DOT_COLOR = '#203f37'

export function strokeProgress(elapsed) {
  const edge = Math.min(1, Math.max(0, elapsed / 135))
  const fill = Math.min(1, Math.max(0, (elapsed - 96) / 200))
  return {edge, fill: 1 - (1 - fill) ** 3}
}

// 网格坐标，整数为点。靠近交叉处优先选择靠近边中点的空边。
// 正压在点或格心时没有明确方向，保持预览空白，不抢选第一条横边。
export function pickEdge(state, x, y) {
  const n = state.dots
  const dx = Math.abs(x - Math.round(x))
  const dy = Math.abs(y - Math.round(y))
  if (Math.hypot(dx, dy) < 0.105 || Math.min(dx, dy) > 0.425) return null
  let result = null
  let nearest = Infinity
  for (const type of ['h', 'v']) {
    const h = type === 'h'
    const normal = h ? dy : dx
    const along = h ? dx : dy
    const r = h ? Math.round(y) : Math.floor(y)
    const c = h ? Math.floor(x) : Math.round(x)
    const cols = h ? n - 1 : n
    if (r < 0 || r >= (h ? n : n - 1) || c < 0 || c >= cols) continue
    if (state[type][r * cols + c] !== EMPTY || normal > 0.425 || along < 0.085) continue
    const weight = normal + 0.25 * (0.5 - along)
    if (Math.abs(weight - nearest) < 0.025) return null
    if (weight < nearest) {
      nearest = weight
      result = {type, r: r || 0, c: c || 0}
    }
  }
  return result
}

export function createDotsView(canvas, fx = {}) {
  const surface = boardSurface(canvas)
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

  function drawBox(ctx, r, c, owner, fill) {
    if (!fill) return
    const {cell} = metrics
    const [x, y] = pointAt(r, c)
    const dark = owner === BLACK
    ctx.save()
    ctx.translate(x + cell / 2, y + cell / 2)
    ctx.scale(cell * fill, cell * fill)
    ctx.fillStyle = dark ? '#b4dfc9' : '#ffceaf'
    ctx.fillRect(-0.5, -0.5, 1, 1)
    ctx.strokeStyle = dark ? BLACK_LINE : WHITE_LINE
    ctx.lineCap = 'round'
    ctx.globalAlpha = 0.13
    ctx.lineWidth = 0.035
    ctx.beginPath()
    for (let i = 1; i <= 12; i++) {
      const start = i / 13 - 0.5
      ctx.moveTo(start, -0.49)
      ctx.lineTo(-0.49, start)
      ctx.moveTo(0.49, -start)
      ctx.lineTo(-start, 0.49)
    }
    ctx.stroke()
    // 纸质徽章有阴影、模切边和轻微歪斜，圈叉在缩小后仍能辨认。
    ctx.globalAlpha = 1
    ctx.rotate(0.12 * Math.sin((r + 1) * 7 + c * 3))
    for (const offset of [0.044, 0]) {
      ctx.fillStyle = offset ? '#342a1a42' : '#fffbe8'
      ctx.beginPath()
      for (let k = 0; k < 24; k++) {
        const angle = k * Math.PI / 12
        const radius = k % 2 ? 0.315 : 0.367
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius + offset)
      }
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = dark ? '#c4ebda' : '#ffcfbb'
    ctx.beginPath()
    ctx.arc(0, 0, 0.277, 0, Math.PI * 2)
    ctx.fill()
    // 加上圈、叉符号，即使分不清红绿也能认出自己的格子。
    ctx.globalAlpha = 0.9
    ctx.lineWidth = 0.065
    ctx.beginPath()
    if (dark) ctx.arc(0, 0, 0.19, 0, Math.PI * 2)
    else {
      ctx.moveTo(-0.15, -0.18)
      ctx.lineTo(0.15, 0.16)
      ctx.moveTo(0.16, -0.17)
      ctx.lineTo(-0.16, 0.17)
    }
    ctx.stroke()
    ctx.restore()
  }

  function drawEdge(ctx, type, r, c, owner, isLast, progress) {
    const [x, y] = pointAt(r, c)
    const {cell} = metrics
    ctx.save()
    ctx.translate(x, y)
    if (type === 'v') ctx.rotate(Math.PI / 2)
    const span = cell * (isLast ? progress : 1)
    const ink = owner === BLACK ? BLACK_LINE : WHITE_LINE
    const bend = (r + c) % 2 ? 1 : -1
    ctx.lineCap = 'round'
    const stroke = (color, width, offset) => {
      ctx.strokeStyle = color
      ctx.lineWidth = Math.max(0.7, width * cell)
      ctx.beginPath()
      ctx.moveTo(0, offset * cell)
      ctx.quadraticCurveTo(span * 0.54, (offset + bend * 0.025) * cell, span, offset * cell)
      ctx.stroke()
    }
    if (isLast) stroke('#f5c34a', 0.165, 0)
    stroke(ink, 0.078, 0)
    ctx.globalAlpha = 0.65
    stroke(ink, 0.015, 0.052)
    stroke(ink, 0.011, -0.046)
    ctx.restore()
  }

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

    const elapsed = anim ? now - anim.start : Infinity
    if (anim && (fx.reduced || document.hidden || elapsed >= (anim.boxes.length ? 296 : 135))) anim = null
    const {edge, fill} = strokeProgress(anim ? elapsed : Infinity)
    surface(ctx, w, h, ctx => {
      ctx.fillStyle = '#fff9eb'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = '#d3e1d5'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      for (let i = -2; i <= 4 * (dots - 1) + 2; i++) {
        ctx.moveTo(ox + i * cell / 4, 0)
        ctx.lineTo(ox + i * cell / 4, h)
        ctx.moveTo(0, oy + i * cell / 4)
        ctx.lineTo(w, oy + i * cell / 4)
      }
      ctx.stroke()
      ctx.fillStyle = '#d5786230'
      ctx.fillRect(ox * 0.54, 0, 1.8, h)
      // 活页孔和铅笔的标注线。
      for (let c = 0; c < dots; c++) {
        const x = ox + c * cell
        ctx.fillStyle = '#b3a57c'
        ctx.beginPath()
        ctx.ellipse(x, oy * 0.38, cell * 0.072, cell * 0.059, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.moveTo(x, -1)
        ctx.lineTo(x, oy * 0.38)
        ctx.lineCap = 'round'
        ctx.lineWidth = cell * 0.069
        ctx.strokeStyle = '#537269'
        ctx.stroke()
        ctx.lineWidth *= 0.35
        ctx.strokeStyle = '#b6d1bb'
        ctx.stroke()
      }
      ctx.strokeStyle = '#c29859'
      ctx.lineWidth = size * 0.009
      ctx.strokeRect(0, 0, w, h)
    })

    if (!state) return
    const boxes = dots - 1

    // 已经拿到的格子：填上归属颜色
    for (let br = 0; br < boxes; br++) {
      for (let bc = 0; bc < boxes; bc++) {
        const owner = state.boxes[br * boxes + bc]
        if (owner === EMPTY) continue
        const recent = anim?.boxes.some(([r, c]) => r === br && c === bc)
        drawBox(ctx, br, bc, owner, recent ? fill : 1)
      }
    }

    for (const type of ['h', 'v']) {
      const cols = type === 'h' ? boxes : dots
      state[type].forEach((owner, index) => {
        if (owner === EMPTY) return
        const r = Math.floor(index / cols)
        const c = index % cols
        const last = state.lastEdge
        drawEdge(ctx, type, r, c, owner, last && last.type === type && last.r === r && last.c === c, edge)
      })
    }
    ctx.fillStyle = DOT_COLOR
    for (let r = 0; r < dots; r++) {
      for (let c = 0; c < dots; c++) {
        const [x, y] = pointAt(r, c)
        ctx.beginPath()
        ctx.arc(x, y, Math.max(2, cell * 0.085), 0, Math.PI * 2)
        ctx.fillStyle = DOT_COLOR
        ctx.fill()
        ctx.beginPath()
        ctx.arc(x - cell * 0.02, y - cell * 0.024, cell * 0.032, 0, Math.PI * 2)
        ctx.fillStyle = '#fff8d588'
        ctx.fill()
      }
    }

    // 悬停 / 待确认的边
    const turnOwner = stoneOf(state.turn, state.first)
    const ghost = pending || hover
    if (ghost && !state.winner) {
      const used = ghost.type === 'h' ? state.h[ghost.r * (dots - 1) + ghost.c] : state.v[ghost.r * dots + ghost.c]
      if (used === EMPTY) {
        drawGhost(ctx, ghost.type, ghost.r, ghost.c, turnOwner, pending ? 0.75 : 0.62, Boolean(pending))
        for (const [x, y] of edgePoints(ghost.type, ghost.r, ghost.c)) {
          ctx.beginPath()
          ctx.arc(x, y, cell * 0.11, 0, Math.PI * 2)
          ctx.strokeStyle = '#de912a'
          ctx.lineWidth = 2
          ctx.stroke()
        }
      }
    }
  }

  /** 点到哪条未连的边（取最近的一条，方便手指操作） */
  function edgeFromEvent(event) {
    if (!state) return null
    if (!metrics) layout()
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null
    return pickEdge(state, (x - metrics.ox) / metrics.cell, (y - metrics.oy) / metrics.cell)
  }

  return {
    draw,
    edgeFromEvent,
    edgeCenter(type, r, c) {
      if (!metrics) layout()
      const [a, b] = edgePoints(type, r, c)
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    },
    get cell() { return metrics?.cell || 0 },
    setState(next) {
      if (state?.moves !== next.moves) {
        anim = null
        pending = null
        hover = null
      }
      state = next
    },
    setPending(edge) {
      if (!pending && !edge) return
      pending = edge
      draw()
    },
    setHover(edge) {
      if (hover?.r === edge?.r && hover?.c === edge?.c && hover?.type === edge?.type) return
      hover = edge
      draw()
    },
    animate(edge, completed) {
      if (!edge || fx.reduced) return
      anim = {boxes: completed || [], start: performance.now()}
    },
    isAnimating() {
      return Boolean(anim)
    }
  }
}
