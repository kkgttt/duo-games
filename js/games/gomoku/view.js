import {boardSurface} from './tabletop.js'
import {SIZE, EMPTY, BLACK, stoneOf, inBounds, forbiddenReason} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'
import {drawStone, dropScale} from './stones.js'

// 棋盘绘制（Canvas 2D）。只负责画，不负责规则。
export function createBoardView(canvas, fx = {}, review = false) {
  const surface = boardSurface(canvas)
  let state = null
  let pending = null
  let hover = null
  let anim = null
  let metrics = null
  let forbidden = {key: '', cells: []} // 黑方禁手点（按局面缓存，不用每帧重算）

  function computeMetrics(w, h) {
    const size = Math.min(w, h)
    const pad = size * 0.055
    const cell = (size - pad * 2) / (SIZE - 1)
    return {size, pad, cell, ox: (w - size) / 2 + pad, oy: (h - size) / 2 + pad}
  }

  function cellCenter(r, c) {
    return [metrics.ox + c * metrics.cell, metrics.oy + r * metrics.cell]
  }

  function draw(now = performance.now()) {
    const {w, h, ctx} = review
      ? {w: canvas.width, h: canvas.height, ctx: canvas.getContext('2d')}
      : fitCanvas(canvas)
    metrics = computeMetrics(w, h)
    const {cell, ox, oy, size} = metrics
    if (anim && (fx.reduced || document.hidden || now - anim.start >= (state?.winLine?.length ? 410 : 205))) anim = null

    surface(ctx, w, h, ctx => {
      // 固定木纹，尺寸变化只重排纹路，不随重绘闪动。
      const maple = ctx.createLinearGradient(0, 0, size, size)
      maple.addColorStop(0, '#e3a360')
      maple.addColorStop(0.21, '#f6cb84')
      maple.addColorStop(0.48, '#f6d497')
      maple.addColorStop(1, '#dca567')
      ctx.fillStyle = maple
      ctx.fillRect(0, 0, w, h)
      ctx.save()
      ctx.scale(w, h)
      for (let i = 0; i < 113; i++) {
        const y = (i + Math.sin(i * 22.56) * 0.5) / 113
        ctx.strokeStyle = i % 3 ? 'rgba(129,67,15,.12)' : 'rgba(255,245,207,.28)'
        ctx.lineWidth = 0.0014 + (i % 5) * 0.0005
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.bezierCurveTo(0.26, y - 0.033 * Math.sin(y * 16), 0.71, y + 0.035 * Math.cos(i / 6), 1, y - 0.012)
        ctx.stroke()
      }
      // 枫木切面。深浅交错的木节环、树脂线和缎面反光都与棋盘一起缓存。
      for (const [x, y, stretch] of [[0.17, 0.21, 1], [0.84, 0.78, 1.4], [0.57, 0.42, 0.7]]) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(-0.075)
        ctx.scale(stretch, 1)
        for (let i = 1; i <= 22; i++) {
          ctx.beginPath()
          ctx.ellipse(0.004 * Math.cos(i), 0, i * 0.0103, 0.002 + i * 0.0019, 0, 0, Math.PI * 2)
          ctx.lineWidth = 0.0017
          ctx.strokeStyle = i % 4 ? '#ad572219' : '#ffffd232'
          ctx.stroke()
        }
        ctx.restore()
      }
      ctx.restore()
      const sun = ctx.createLinearGradient(0, 0, w, h * 0.35)
      for (const [at, color] of [[0, '#ffe8a831'], [0.31, '#fff7c349'], [0.34, '#73391018'],
        [0.42, '#73391015'], [0.46, '#fff9cc35'], [0.77, '#fff6c133'], [0.81, '#893f140f'], [1, '#91400d24']]) {
        sun.addColorStop(at, color)
      }
      ctx.fillStyle = sun
      ctx.fillRect(0, 0, w, h)
      const bevel = ctx.createLinearGradient(0, 0, w, h)
      bevel.addColorStop(0, '#fff6be')
      bevel.addColorStop(0.48, '#c88139')
      bevel.addColorStop(1, '#67331d')
      ctx.strokeStyle = bevel
      ctx.lineWidth = Math.max(2, size * 0.012)
      ctx.strokeRect(0, 0, w, h)
      // 胡桃木包边和嵌铜压线
      ctx.lineWidth = size * 0.009
      ctx.strokeStyle = '#86441c'
      ctx.strokeRect(0, 0, w, h)
      ctx.lineWidth = size * 0.003
      ctx.strokeStyle = '#ffe5a4'
      ctx.strokeRect(size * 0.008, size * 0.008, w - size * 0.016, h - size * 0.016)
      ctx.font = 'bold ' + Math.round(cell * 0.43) + 'px Georgia, serif'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#754522'
      for (let i = 0; i < SIZE; i++) {
        const [x, y] = cellCenter(i, i)
        ctx.fillText(String.fromCharCode(65 + i), x, oy * 0.53)
        ctx.fillText(SIZE - i, ox * 0.51, y)
      }
      ctx.strokeStyle = '#653815d6'
      ctx.lineWidth = Math.max(0.8, size / 455)
      ctx.beginPath()
      for (let i = 0; i < SIZE; i++) {
        ctx.moveTo(ox + i * cell, oy)
        ctx.lineTo(ox + i * cell, oy + (SIZE - 1) * cell)
        ctx.moveTo(ox, oy + i * cell)
        ctx.lineTo(ox + (SIZE - 1) * cell, oy + i * cell)
      }
      ctx.stroke()

      ctx.save()
      ctx.fillStyle = '#56311e'
      for (const [r, c] of [
        [3, 3],
        [3, 11],
        [7, 7],
        [11, 3],
        [11, 11]
      ]) {
        const [x, y] = cellCenter(r, c)
        ctx.beginPath()
        const rad = Math.max(2, cell * 0.13)
        ctx.arc(x, y, rad, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#ffe9ac'
        ctx.lineWidth = rad * 0.25
        ctx.stroke()
      }
      ctx.restore()
    })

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
          scale = dropScale(now - anim.start)
        }
        drawStone(ctx, x, y, radius * scale, stone === BLACK)
      }
    }

    // 朱砂落点，黑白棋子上都用细浅边描出轮廓。
    if (state.lastMove) {
      const [x, y] = cellCenter(...state.lastMove)
      ctx.fillStyle = '#ce4023'
      ctx.strokeStyle = '#fff5d2'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(x, y, Math.max(2.5, radius * 0.29), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }

    // 悬停 / 待确认的落点
    const ghost = pending || hover
    if (ghost && !state.winner && state.board[ghost[0] * SIZE + ghost[1]] === EMPTY) {
      const [x, y] = cellCenter(ghost[0], ghost[1])
      const stone = stoneOf(state.turn, state.first)
      ctx.save()
      ctx.strokeStyle = '#813a1b94'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(ox, y)
      ctx.lineTo(w - ox, y)
      ctx.moveTo(x, oy)
      ctx.lineTo(x, h - oy)
      ctx.stroke()
      drawStone(ctx, x, y, radius, stone === BLACK, pending ? 0.67 : 0.54)
      ctx.strokeStyle = pending ? '#fff5cd' : '#9f4123'
      ctx.beginPath()
      ctx.arc(x, y, radius * 1.15, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // 黑方的禁手点：画一个小红叉，提醒这里不能下
    if (!review && !state.winner && stoneOf(state.turn, state.first) === BLACK) {
      const key = state.board
      if (forbidden.key !== key) {
        const cells = []
        for (let r = 0; r < SIZE; r++) {
          for (let c = 0; c < SIZE; c++) {
            if (state.board[r * SIZE + c] !== EMPTY) continue
            if (forbiddenReason(state.board, r, c)) cells.push([r, c])
          }
        }
        forbidden = {key, cells}
      }
      ctx.save()
      ctx.strokeStyle = '#b0331f'
      ctx.lineWidth = Math.max(1.5, cell * 0.07)
      ctx.lineCap = 'round'
      const d = cell * 0.17
      for (const [r, c] of forbidden.cells) {
        const [x, y] = cellCenter(r, c)
        ctx.beginPath()
        ctx.moveTo(x - d, y - d)
        ctx.lineTo(x + d, y + d)
        ctx.moveTo(x + d, y - d)
        ctx.lineTo(x - d, y + d)
        ctx.stroke()
      }
      ctx.restore()
    }

    if (state.winLine?.length) {
      const [x, y] = cellCenter(...state.winLine[0])
      const [ex, ey] = cellCenter(...state.winLine[state.winLine.length - 1])
      const t = anim ? Math.min(1, (now - anim.start) / 410) : 1
      const distance = Math.hypot(ex - x, ey - y) * (1 - (1 - t) ** 2)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.atan2(ey - y, ex - x))
      ctx.lineCap = 'round'
      // 同一笔的赭色底、金粉和亮丝依次叠画。
      for (const [width, color, offset] of [[0.22, '#a96517', 0], [0.16, '#ffca2e', 0], [0.05, '#fff6af', -0.04]]) {
        ctx.strokeStyle = color
        ctx.lineWidth = cell * width
        ctx.beginPath()
        ctx.moveTo(0, offset * cell)
        ctx.quadraticCurveTo(distance * 0.45, (offset + 0.026) * cell, distance, offset * cell)
        ctx.stroke()
      }
      ctx.restore()
      // 五颗相连棋子各留一圈金线，明信片保留最后一步的朱印。
      ctx.strokeStyle = '#ffd75d'
      ctx.lineWidth = Math.max(1, cell * 0.06)
      for (const pos of state.winLine) {
        const [px, py] = cellCenter(...pos)
        ctx.beginPath()
        ctx.arc(px, py, radius, 0, Math.PI * 2)
        ctx.stroke()
      }
      const [px, py] = cellCenter(...state.lastMove)
      ctx.beginPath()
      ctx.arc(px, py, radius * 0.39, 0, Math.PI * 2)
      ctx.fillStyle = '#b5311d'
      ctx.fill()
      ctx.stroke()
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
    if (x < 0 || x >= rect.width || y < 0 || y >= rect.height) return null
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
      if (next?.moves !== state?.moves) {
        anim = null
        pending = null
        hover = null
      }
      state = next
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
    animate(cell) {
      if (!fx.reduced) anim = {r: cell[0], c: cell[1], start: performance.now()}
    },
    isAnimating() {
      return Boolean(anim)
    }
  }
}
