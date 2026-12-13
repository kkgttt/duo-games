import {boardSurface} from '../gomoku/tabletop.js'
import {SIZE, EMPTY, BLACK, WHITE, inBounds, legalMoves, stoneOf, flipsFor} from './logic.js'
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
  const surface = boardSurface(canvas)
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
    surface(ctx, w, h, ctx => {
      const bg = ctx.createLinearGradient(left, top, left + edge, top + edge)
      bg.addColorStop(0, '#568962')
      bg.addColorStop(0.48, '#296751')
      bg.addColorStop(1, '#113d35')
      ctx.fillStyle = '#174c40'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = bg
      ctx.fillRect(left, top, edge, edge)
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          ctx.fillStyle = (r + c) % 2 ? '#0e342047' : '#fdec9b14'
          ctx.fillRect(left + c * cell, top + r * cell, cell, cell)
        }
      }
      // 斜裁绒布，微小的纤维纹理仅在换尺寸时生成。
      ctx.fillStyle = '#ffeead26'
      for (let i = 0; i < 4100; i++) {
        const x = (i * 1831) % 4099
        const y = ((i * 3257) ^ x) % 4099
        ctx.fillRect(left + edge * x / 4099, top + edge * y / 4099, 1.7, 0.85)
      }
      // 胡桃木框里的烫金缝线与叶纹
      ctx.save()
      const glint = ctx.createLinearGradient(0, 0, w, h)
      for (const [pos, tint] of [[0, '#ffebaf'], [0.25, '#ad7b40'], [0.5, '#ffda87'], [1, '#926030']]) glint.addColorStop(pos, tint)
      ctx.strokeStyle = '#492f20'
      ctx.lineWidth = pad * 0.4
      ctx.strokeRect(0, 0, w, h)
      ctx.strokeStyle = glint
      ctx.lineWidth = pad * 0.06
      ctx.setLineDash([pad * 0.34, pad * 0.16])
      ctx.strokeRect(pad * 0.83, pad * 0.83, w - pad * 1.66, h - pad * 1.66)
      ctx.setLineDash([])
      for (let side = 0; side < 4; side++) {
        for (let i = 1; i <= 12; i++) {
          ctx.fillStyle = glint
          const x = left + i * edge / 13
          ctx.beginPath()
          ctx.ellipse(x, pad * 0.4, pad * 0.26, pad * 0.073, i < 7 ? 0.35 : -0.35, 0, 2 * Math.PI)
          ctx.fill()
        }
        ctx.translate(w, 0)
        ctx.rotate(Math.PI / 2)
      }
      ctx.restore()
      ctx.strokeStyle = '#dbba77'
      ctx.lineWidth = Math.max(1.2, pad * 0.12)
      ctx.strokeRect(left - pad * 0.4, top - pad * 0.4, edge + pad * 0.8, edge + pad * 0.8)
      ctx.save()
      for (const x of [left * 0.6, w - left * 0.6]) {
        for (const y of [top * 0.6, h - top * 0.6]) {
          ctx.fillStyle = '#f4d27c'
          ctx.beginPath()
          ctx.moveTo(x, y - pad * 0.36)
          ctx.lineTo(x + pad * 0.28, y)
          ctx.lineTo(x, y + pad * 0.36)
          ctx.lineTo(x - pad * 0.28, y)
          ctx.fill()
        }
      }
      ctx.restore()
      ctx.strokeStyle = '#173d34'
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
    })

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
      const affected = flipsFor(state.board, ghost[0], ghost[1], stone)
      if (!affected.length) return
      drawStone(ctx, x, y, stoneRadius, stone === BLACK, pending ? 0.68 : 0.48)
      ctx.strokeStyle = '#ffe47e'
      ctx.lineWidth = Math.max(1.5, cell * 0.045)
      for (const [r, c] of affected) {
        const [px, py] = cellCenter(r, c)
        ctx.beginPath()
        // 烫金虚线指向被夹的整串，浅色半面展示翻转结果。
        ctx.save()
        ctx.setLineDash([cell * 0.1, cell * 0.08])
        ctx.lineWidth = cell * 0.055
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(px, py)
        ctx.stroke()
        ctx.restore()
        ctx.beginPath()
        ctx.arc(px, py, stoneRadius * 0.84, Math.PI * 0.75, Math.PI * 1.75)
        ctx.fillStyle = stone === BLACK ? '#14382f' : '#fff8dc'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(px, py, stoneRadius * 1.12, 0, 2 * Math.PI)
        ctx.stroke()
      }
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
    get cell() { return metrics?.cell || 0 },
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
