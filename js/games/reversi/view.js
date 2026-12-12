import {SIZE, EMPTY, BLACK, WHITE, inBounds, legalMoves, stoneOf} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'
import {drawStone, dropScale} from '../gomoku/stones.js'

const FLIP_MS = 185

// 同一条线上由近及远地翻面，斜向的每一格也只算一步。
export function flipWave([r, c], flipped) {
  const wave = new Map()
  for (const index of flipped) {
    const dr = Math.floor(index / SIZE) - r
    const dc = index % SIZE - c
    const step = Math.max(Math.abs(dr), Math.abs(dc))
    wave.set(index, {angle: Math.atan2(dr, dc), delay: step * 45})
  }
  return wave
}

// 黑白棋棋盘绘制（Canvas 2D）。只负责画，不负责规则。
export function createReversiView(canvas, fx = {}, onBeat = () => {}) {
  let state = null
  let pending = null
  let hover = null
  let role = 'host' // 提示可落子点用：轮到谁就提示谁能下的点
  let anim = null
  let metrics = null

  let hints = []

  function computeMetrics(w, h) {
    const size = Math.min(w, h)
    const pad = size * 0.05
    const cell = (size - pad * 2) / SIZE
    return {size, pad, cell, ox: (w - size) / 2 + pad + cell / 2, oy: (h - size) / 2 + pad + cell / 2}
  }

  function cellCenter(r, c) {
    if (!metrics) return [0, 0]
    return [metrics.ox + c * metrics.cell, metrics.oy + r * metrics.cell]
  }

  function draw(now = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    metrics = computeMetrics(w, h)
    const {cell, size, pad} = metrics
    const left = (w - size) / 2 + pad
    const top = (h - size) / 2 + pad
    const edge = size - pad * 2
    const bg = ctx.createLinearGradient(left, top, left + edge, top + edge)
    bg.addColorStop(0, '#52997a')
    bg.addColorStop(1, '#276953')
    ctx.fillStyle = '#174c40'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = bg
    ctx.fillRect(left, top, edge, edge)
    ctx.strokeStyle = '#dbba77'
    ctx.lineWidth = Math.max(1.2, pad * 0.12)
    ctx.strokeRect(left - pad * 0.4, top - pad * 0.4, edge + pad * 0.8, edge + pad * 0.8)
    ctx.strokeStyle = '#1c5144'
    ctx.lineWidth = Math.max(1, cell * 0.026)
    ctx.beginPath()
    for (let i = 0; i <= SIZE; i++) {
      const offset = i * cell
      ctx.moveTo(left + offset, top)
      ctx.lineTo(left + offset, top + edge)
      ctx.moveTo(left, top + offset)
      ctx.lineTo(left + edge, top + offset)
    }
    ctx.stroke()
    ctx.fillStyle = '#163f37'
    for (const r of [2, 6]) {
      for (const c of [2, 6]) {
        ctx.beginPath()
        ctx.arc(left + c * cell, top + r * cell, cell * 0.072, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    if (!state) return
    const stoneRadius = cell * 0.4
    const elapsed = anim ? now - anim.start : Infinity
    if (anim && (document.hidden || elapsed >= anim.duration)) anim = null
    if (anim && anim.beats[0] <= elapsed) {
      // 同时翻转的多条线共享一个节拍，掉帧时跳过积压的拍子。
      while (anim.beats[0] <= elapsed) anim.beats.shift()
      onBeat()
    }

    for (const [r, c] of hints) {
      const [x, y] = cellCenter(r, c)
      ctx.beginPath()
      ctx.arc(x, y, cell * 0.2, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(248,234,159,.18)'
      ctx.strokeStyle = '#fff1a6'
      ctx.lineWidth = Math.max(1.5, cell * 0.04)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y, cell * 0.064, 0, Math.PI * 2)
      ctx.fillStyle = '#fff7ca'
      ctx.fill()
    }

    for (let index = 0; index < state.board.length; index++) {
      const stone = state.board[index]
      if (stone === EMPTY) continue
      const r = Math.floor(index / SIZE)
      const c = index % SIZE
      const [x, y] = cellCenter(r, c)
      const flip = !fx.reduced && anim?.wave.get(index)
      if (flip && elapsed < flip.delay + FLIP_MS) {
        const t = Math.max(0, (elapsed - flip.delay) / FLIP_MS)
        ctx.save()
        ctx.translate(x, y - cell * 0.08 * Math.sin(Math.PI * t))
        ctx.rotate(flip.angle)
        ctx.scale(Math.max(0.08, Math.abs(Math.cos(Math.PI * t))), 1)
        ctx.rotate(-flip.angle)
        drawStone(ctx, 0, 0, stoneRadius, t < 0.5 ? stone === WHITE : stone === BLACK)
        ctx.restore()
      } else {
        const last = !fx.reduced && anim && r === anim.lastMove[0] && c === anim.lastMove[1]
        drawStone(ctx, x, y, stoneRadius * (last ? dropScale(elapsed) : 1), stone === BLACK)
      }
    }

    // 上一手标记
    if (state.lastMove) {
      const [x, y] = cellCenter(state.lastMove[0], state.lastMove[1])
      ctx.save()
      ctx.shadowColor = '#ffcb5c'
      ctx.shadowBlur = cell * 0.12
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
      drawStone(ctx, x, y, stoneRadius, stone === BLACK, pending ? 0.55 : 0.3)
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
    return [r, c]
  }

  return {
    draw,
    cellFromEvent,
    cellCenter,
    setState(next) {
      if (state?.moves !== next.moves) {
        anim = null
        pending = null
        hover = null
      }
      state = next
      hints = !state.winner && state.turn === role ? legalMoves(state, role) : []
    },
    setPending(cell) {
      if (!pending && !cell) return
      pending = cell
      draw()
    },
    setHover(cell) {
      if (hover?.[0] === cell?.[0] && hover?.[1] === cell?.[1]) return
      hover = cell
      draw()
    },
    setRole(next) {
      role = next === 'guest' ? 'guest' : 'host'
    },
    animate(lastMove, flipped) {
      const wave = flipWave(lastMove, flipped || [])
      const delays = [...new Set(Array.from(wave.values(), (item) => item.delay))].sort((a, b) => a - b)
      const duration = Math.max(205, Math.max(0, ...delays) + FLIP_MS)
      anim = {start: performance.now(), lastMove, wave, duration, beats: delays.map((delay) => delay + 80)}
    },
    isAnimating() {
      return Boolean(anim)
    }
  }
}
