import {COLS, ROWS, DIRS, ROLES, inBounds} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

const INK = '#263c37'
const COLORS = {host: '#53a9df', guest: '#f79446'}
const EDGE = {host: '#224974', guest: '#843f25'}
const mix = (from, to, p) => from + (to - from) * p

function disc(ctx, x, y, radius, color, edge) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
  if (edge) {
    ctx.strokeStyle = edge
    ctx.lineWidth = 0.085
    ctx.stroke()
  }
}

function garden(width, height) {
  const layer = document.createElement('canvas')
  layer.width = width
  layer.height = height
  const ctx = layer.getContext('2d')
  ctx.scale(width / COLS, height / ROWS)
  const paint = ctx.createLinearGradient(0, 0, 0, ROWS)
  paint.addColorStop(0, '#e8f6c9')
  paint.addColorStop(0.56, '#cae9b5')
  paint.addColorStop(1, '#a9dbb0')
  ctx.fillStyle = paint
  ctx.fillRect(0, 0, COLS, ROWS)
  for (let i = 0; i < COLS * ROWS; i++) {
    const x = i % COLS
    const y = Math.floor(i / COLS)
    if (i % 2) {
      ctx.fillStyle = '#fffccd58'
      ctx.fillRect(x, y, 1, 1)
    }
    if (i % 23 === 15 || i % 29 === 17) {
      for (let j = 0; j < 5; j++) {
        const angle = j * Math.PI * 2 / 5
        disc(ctx, x + 0.5 + Math.cos(angle) * 0.12, y + 0.5 + Math.sin(angle) * 0.12, 0.09, '#fffef1a8')
      }
      disc(ctx, x + 0.5, y + 0.5, 0.074, '#ecaf5499')
    } else if (i % 7 === 0) {
      ctx.fillStyle = '#47a9793f'
      for (const s of [-1, 1]) {
        ctx.beginPath()
        ctx.ellipse(x + 0.5 + s * 0.09, y + 0.53, 0.065, 0.16, s * 0.6, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  // 棋盘边是烤饼和奶霜，糖针只落在边缘，保持可吃的糖果容易辨认。
  ctx.strokeStyle = '#99502d'
  ctx.lineWidth = 0.28
  ctx.strokeRect(0, 0, COLS, ROWS)
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < COLS; i++) {
      disc(ctx, i + 0.5, -0.21, 0.53, '#b767389c')
      disc(ctx, i + 0.5, -0.22, 0.47, '#ffebda')
      ctx.fillStyle = ['#ee9572', '#67aca3', '#d1a44c'][i % 3]
      ctx.fillRect(i + 0.39, 0.14, 0.22, 0.06)
    }
    ctx.translate(COLS, 0)
    ctx.rotate(Math.PI / 2)
  }
  ctx.strokeStyle = '#a46943'
  ctx.lineWidth = 0.16
  ctx.strokeRect(0.08, 0.08, COLS - 0.16, ROWS - 0.16)
  ctx.setLineDash([0.52, 0.48])
  ctx.strokeStyle = '#fff7b7'
  ctx.lineWidth = 0.085
  ctx.strokeRect(0.08, 0.08, COLS - 0.16, ROWS - 0.16)
  return layer
}

function fruit(ctx, x, y, purple, time) {
  const bounce = Math.sin(time * 0.0055 + x) * 0.057
  disc(ctx, x, y + 0.12, 0.45, '#3d78464b')
  y += bounce
  const shade = purple ? '#722458' : '#a22c39'
  const color = purple ? '#d62f93' : '#fa414d'
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(purple ? -0.45 : 0.35)
  ctx.beginPath()
  for (const side of [-1, 1]) {
    ctx.moveTo(0, 0)
    ctx.lineTo(side * 0.55, -0.27)
    ctx.lineTo(side * 0.5, -0.02)
    ctx.lineTo(side * 0.55, 0.25)
    ctx.closePath()
  }
  ctx.strokeStyle = shade
  ctx.lineWidth = 0.07
  ctx.stroke()
  ctx.fillStyle = '#ffcb69'
  ctx.fill()
  disc(ctx, 0, 0, 0.4, color, shade)
  ctx.strokeStyle = '#fff6bd'
  ctx.lineWidth = 0.085
  ctx.beginPath()
  for (let i = 0; i <= 32; i++) {
    const a = i * 0.35
    ctx.lineTo(i * Math.cos(a) / 97, i * Math.sin(a) / 97)
  }
  ctx.stroke()
  disc(ctx, -0.135, -0.18, 0.073, '#fffde5')
  ctx.restore()
}

function drawSnake(ctx, role, snake, motion, progress, growth, opening) {
  const {cells, dir, alive, crash} = snake
  if (!cells.length) return
  const [dx, dy] = DIRS[dir]
  const [x, y] = cells[0]
  const hx = x - dx * (1 - progress)
  const hy = y - dy * (1 - progress)
  const tail = cells[cells.length - 1]

  // 只插值头尾，转弯处沿格线走，防止身体切过弯角。
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(hx, hy)
  for (let i = 1; i < cells.length; i++) ctx.lineTo(cells[i][0], cells[i][1])
  if (progress < 1 && motion.previous) {
    ctx.lineTo(mix(motion.previous[0], tail[0], progress), mix(motion.previous[1], tail[1], progress))
  }
  ctx.save()
  ctx.translate(0, 0.13)
  ctx.strokeStyle = '#39513238'
  ctx.lineWidth = 0.93
  ctx.stroke()
  ctx.restore()
  ctx.lineWidth = 0.78
  ctx.strokeStyle = EDGE[role]
  ctx.stroke()
  ctx.lineWidth = 0.67
  ctx.strokeStyle = COLORS[role]
  ctx.stroke()
  // 奶糖节沿蛇身依次跟随。转向时每一节只在相邻两格间移动。
  for (let i = cells.length - 1; i > 0; i--) {
    const [tx, ty] = cells[i]
    const from = cells[i + 1] || motion.previous || cells[i]
    const cx = mix(from[0], tx, progress)
    const cy = mix(from[1], ty, progress)
    const tint = role === 'host' ? '#a5e4fe' : '#ffd173'
    const swelling = growth < 1 ? Math.max(0, 1 - Math.abs(i - growth * Math.min(6, cells.length))) : 0
    const radius = (i === cells.length - 1 ? 0.34 : 0.41) + swelling * 0.086
    disc(ctx, cx, cy, radius, i % 2 ? tint : COLORS[role], EDGE[role])
    disc(ctx, cx, cy - 0.08, radius * 0.75, '#fffaf334')
    ctx.strokeStyle = '#ffffff7a'
    ctx.lineWidth = 0.052
    ctx.beginPath()
    ctx.arc(cx, cy, radius * 0.79, 0.21, 1.68)
    ctx.stroke()
    disc(ctx, cx - 0.11, cy - 0.15, 0.098, '#fffde2')
    disc(ctx, cx + 0.064, cy - 0.19, 0.046, '#fffde2')
  }

  // 吃到时果屑向蛇头聚拢，隆起沿着身体向后传。
  if (growth < 1) {
    if (growth < 0.6) {
      const radius = 1.5 - growth * 2.35
      for (let i = 0; i < 7; i++) {
        const angle = i * 2 * Math.PI / 7 + growth
        disc(ctx, hx + Math.cos(angle) * radius, hy + Math.sin(angle) * radius, 0.105, i % 2 ? '#e74636' : '#efaa26')
      }
    }
  }

  const chew = growth < 0.7 ? Math.sin(growth * 4 * Math.PI) ** 2 : 0
  const radius = 0.52 + chew * 0.085
  disc(ctx, hx, hy, radius, COLORS[role], EDGE[role])
  disc(ctx, hx - 0.08, hy - 0.09, radius * 0.78, '#fffde834')
  disc(ctx, hx - 0.27, hy - 0.27, 0.079, '#ffffffbc')
  if (alive && growth < 0.55) {
    disc(ctx, hx + dx * 0.42, hy + dy * 0.42, 0.06 + chew * 0.11, '#892c38', '#822534')
    disc(ctx, hx + dx * 0.48, hy + dy * 0.48, 0.035 + chew * 0.045, '#ffb3a3')
  }
  for (const side of [-1, 1]) {
    disc(ctx, hx - dx * 0.125 - dy * side * 0.3, hy - dy * 0.125 + dx * side * 0.3,
      0.078, role === 'host' ? '#ffaec4' : '#e76452')
  }
  for (const side of [-1, 1]) {
    const ex = hx + dx * 0.12 - dy * side * 0.19
    const ey = hy + dy * 0.12 + dx * side * 0.19
    disc(ctx, ex, ey, 0.18, '#ffffff')
    if (alive && growth < 0.42) {
      ctx.strokeStyle = INK
      ctx.lineWidth = 0.062
      ctx.beginPath()
      ctx.arc(ex, ey + 0.03, 0.092, Math.PI, Math.PI * 2)
      ctx.stroke()
    } else if (alive) {
      disc(ctx, ex + dx * 0.044, ey + dy * 0.044, 0.114, INK)
      disc(ctx, ex + dx * 0.044 - 0.03, ey + dy * 0.044 - 0.043, 0.035, '#ffffff')
    } else {
      ctx.strokeStyle = INK
      ctx.lineWidth = 0.065
      ctx.beginPath()
      ctx.moveTo(ex - 0.08, ey - 0.08)
      ctx.lineTo(ex + 0.08, ey + 0.08)
      ctx.moveTo(ex + 0.08, ey - 0.08)
      ctx.lineTo(ex - 0.08, ey + 0.08)
      ctx.stroke()
    }
  }
  if (opening) {
    ctx.strokeStyle = EDGE[role]
    ctx.lineWidth = 0.14
    for (const dist of [1.05, 1.65]) {
      const ax = hx + dx * dist
      ctx.beginPath()
      ctx.moveTo(ax - dx * 0.3, hy - 0.32)
      ctx.lineTo(ax, hy)
      ctx.lineTo(ax - dx * 0.3, hy + 0.32)
      ctx.stroke()
    }
  }
  if (crash) {
    const [px, py] = inBounds(...crash) ? crash : cells[0]
    ctx.save()
    ctx.translate(px, py)
    ctx.lineWidth = 0.11
    ctx.strokeStyle = '#f46a32'
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4)
      ctx.beginPath()
      ctx.moveTo(0.72, 0)
      ctx.lineTo(i % 2 ? 1.02 : 1.32, 0)
      ctx.stroke()
    }
    ctx.restore()
  }
  if (crash && inBounds(...crash)) {
    disc(ctx, crash[0], crash[1], 0.34, '#fbde7a', '#943c2d')
    disc(ctx, crash[0], crash[1], 0.15, '#943c2d')
  }
}

export function createSnakeView(canvas, fx) {
  const motion = {host: {}, guest: {}}
  let tick = -1
  let started = 0
  let crashed = false
  let background = null

  function draw(sim, time = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    const cell = Math.min(w / COLS, h / ROWS)
    const ox = (w - cell * COLS) / 2
    const oy = (h - cell * ROWS) / 2
    if (sim.tick !== tick) {
      // 跳帧、断线重连时直接落在新位置，不让蛇身横跨棋盘。
      started = tick >= 0 && sim.tick === tick + 1 ? time : -Infinity
      tick = sim.tick
      for (const role of ROLES) {
        const track = motion[role]
        const snake = sim.snakes[role]
        track.previous = track.tail
        track.tail = snake.cells[snake.cells.length - 1]
        if (snake.score > track.score) track.grew = started
        track.score = snake.score
      }
    }

    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.translate(ox, oy)
    ctx.scale(cell, cell)
    if (!background || background.width !== canvas.width || background.height !== canvas.height) {
      background = garden(canvas.width, canvas.height)
    }
    ctx.drawImage(background, 0, 0, COLS, ROWS)
    ctx.translate(0.5, 0.5)
    const still = fx?.reduced || sim.over
    sim.foods.forEach(([x, y], i) => fruit(ctx, x, y, i % 2, still ? 0 : time))
    const progress = still ? 1 : Math.min(1, (time - started) / sim.tickMs)
    for (const role of ROLES) {
      const track = motion[role]
      const snake = sim.snakes[role]
      const growth = still || track.grew == null ? 1 : (time - track.grew) / 340
      drawSnake(ctx, role, snake, track, progress, growth, !sim.over && sim.tick < 6 && !DIRS[snake.dir][1])
      if (snake.crash && !crashed && fx && !fx.reduced) {
        const [x, y] = inBounds(...snake.crash) ? snake.crash : snake.cells[0]
        const rect = canvas.getBoundingClientRect()
        fx.burst(rect.left + ox + (x + 0.5) * cell, rect.top + oy + (y + 0.5) * cell, COLORS[role], 10, 'paper')
      }
    }
    if (sim.over) crashed = true
    ctx.restore()
    return {cell, ox, oy}
  }

  function cellFromEvent(event, metrics) {
    if (!metrics) return null
    const rect = canvas.getBoundingClientRect()
    const x = Math.floor((event.clientX - rect.left - metrics.ox) / metrics.cell)
    const y = Math.floor((event.clientY - rect.top - metrics.oy) / metrics.cell)
    return inBounds(x, y) ? [x, y] : null
  }

  return {draw, cellFromEvent}
}
