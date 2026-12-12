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

function board(ctx) {
  ctx.fillStyle = '#fff9e4'
  ctx.fillRect(0, 0, COLS, ROWS)
  ctx.beginPath()
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, ROWS)
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.moveTo(0, y)
    ctx.lineTo(COLS, y)
  }
  ctx.lineWidth = 0.04
  ctx.strokeStyle = '#cbdbc7'
  ctx.stroke()
  ctx.lineWidth = 0.13
  ctx.strokeStyle = '#53775e'
  ctx.strokeRect(0.065, 0.065, COLS - 0.13, ROWS - 0.13)
}

function fruit(ctx, x, y) {
  disc(ctx, x, y + 0.1, 0.37, '#f44e47', '#852f28')
  disc(ctx, x - 0.12, y, 0.09, '#fff6cc')
  ctx.fillStyle = '#348352'
  ctx.beginPath()
  ctx.ellipse(x + 0.12, y - 0.33, 0.21, 0.105, -0.56, 0, Math.PI * 2)
  ctx.fill()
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
  ctx.lineWidth = 0.86
  ctx.strokeStyle = EDGE[role]
  ctx.stroke()
  ctx.lineWidth = 0.67
  ctx.strokeStyle = COLORS[role]
  ctx.stroke()
  for (let i = 1; i < cells.length; i++) disc(ctx, cells[i][0], cells[i][1] - 0.08, 0.11, '#fff8d6')

  // 吃到时果屑向蛇头聚拢，隆起沿着身体向后传。
  if (growth < 1) {
    const wave = Math.floor(growth * Math.min(5, cells.length))
    if (wave > 0) disc(ctx, cells[wave][0], cells[wave][1], 0.45, COLORS[role], EDGE[role])
    if (growth < 0.6) {
      const radius = 1.5 - growth * 2.35
      for (let i = 0; i < 7; i++) {
        const angle = i * 2 * Math.PI / 7 + growth
        disc(ctx, hx + Math.cos(angle) * radius, hy + Math.sin(angle) * radius, 0.105, i % 2 ? '#e74636' : '#efaa26')
      }
    }
  }

  disc(ctx, hx, hy, growth < 0.4 ? 0.56 : 0.47, COLORS[role], EDGE[role])
  for (const side of [-1, 1]) {
    const ex = hx + dx * 0.12 - dy * side * 0.19
    const ey = hy + dy * 0.12 + dx * side * 0.19
    disc(ctx, ex, ey, 0.18, '#ffffff')
    if (alive) disc(ctx, ex + dx * 0.05, ey + dy * 0.05, 0.092, INK)
    else {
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
    board(ctx)
    ctx.translate(0.5, 0.5)
    for (const [x, y] of sim.foods) fruit(ctx, x, y)
    const still = fx?.reduced || sim.over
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
