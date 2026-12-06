import {COLS, ROWS, DIRS, inBounds} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

const HOST_GRADIENT = ['#7b88ff', '#2fdcff']
const GUEST_GRADIENT = ['#ff7bb0', '#ffcb5c']
const FOOD_COLOR = '#45e3a0'

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 贪吃蛇对战绘制：一张圆角棋盘 + 两条果冻蛇 + 发光食物 */
export function createSnakeView(canvas) {
  function drawFood(ctx, x, y, cell, time) {
    const cx = (x + 0.5) * cell
    const cy = (y + 0.5) * cell
    const r = cell * 0.36 * (1 + Math.sin(time / 240 + x * 1.7 + y) * 0.08)
    ctx.save()
    ctx.shadowColor = FOOD_COLOR
    ctx.shadowBlur = cell * 0.9
    ctx.fillStyle = FOOD_COLOR
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = 'rgba(255,255,255,.7)'
    ctx.beginPath()
    ctx.ellipse(cx - r * 0.3, cy - r * 0.36, r * 0.36, r * 0.2, -0.5, 0, Math.PI * 2)
    ctx.fill()
  }

  function drawSnake(ctx, snake, colors, cell) {
    const cells = snake.cells
    if (!cells.length) return
    const head = cells[0]
    const tail = cells[cells.length - 1]
    ctx.save()
    if (!snake.alive) ctx.globalAlpha = 0.42
    // 身体：沿格子连成一条圆头粗线，头到尾一个渐变
    const grad = ctx.createLinearGradient(
      head[0] * cell,
      head[1] * cell,
      tail[0] * cell + cell,
      tail[1] * cell + cell
    )
    grad.addColorStop(0, colors[0])
    grad.addColorStop(1, colors[1])
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.5)'
    ctx.shadowBlur = cell * 0.5
    ctx.strokeStyle = grad
    ctx.lineWidth = cell * 0.78
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let i = 0; i < cells.length; i++) {
      const cx = (cells[i][0] + 0.5) * cell
      const cy = (cells[i][1] + 0.5) * cell
      if (i === 0) ctx.moveTo(cx, cy)
      else ctx.lineTo(cx, cy)
    }
    ctx.stroke()
    ctx.restore()
    // 身体上的高光条
    ctx.strokeStyle = 'rgba(255,255,255,.28)'
    ctx.lineWidth = cell * 0.16
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (let i = 0; i < cells.length; i++) {
      const cx = (cells[i][0] + 0.5) * cell - cell * 0.12
      const cy = (cells[i][1] + 0.5) * cell - cell * 0.14
      if (i === 0) ctx.moveTo(cx, cy)
      else ctx.lineTo(cx, cy)
    }
    ctx.stroke()

    // 头：比身体粗一圈 + 朝向眼睛
    const [dx, dy] = DIRS[snake.dir] || DIRS.right
    const hx = (head[0] + 0.5) * cell
    const hy = (head[1] + 0.5) * cell
    ctx.fillStyle = colors[0]
    ctx.beginPath()
    ctx.arc(hx, hy, cell * 0.47, 0, Math.PI * 2)
    ctx.fill()
    for (const side of [-1, 1]) {
      const ex = hx + dx * cell * 0.14 - dy * side * cell * 0.2
      const ey = hy + dy * cell * 0.14 + dx * side * cell * 0.2
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(ex, ey, cell * 0.15, 0, Math.PI * 2)
      ctx.fill()
      if (snake.alive) {
        ctx.fillStyle = '#0b1024'
        ctx.beginPath()
        ctx.arc(ex + dx * cell * 0.05, ey + dy * cell * 0.05, cell * 0.075, 0, Math.PI * 2)
        ctx.fill()
      } else {
        // 撞死了：眼睛变成叉
        ctx.strokeStyle = '#0b1024'
        ctx.lineWidth = Math.max(1, cell * 0.06)
        ctx.beginPath()
        ctx.moveTo(ex - cell * 0.09, ey - cell * 0.09)
        ctx.lineTo(ex + cell * 0.09, ey + cell * 0.09)
        ctx.moveTo(ex + cell * 0.09, ey - cell * 0.09)
        ctx.lineTo(ex - cell * 0.09, ey + cell * 0.09)
        ctx.stroke()
      }
    }
    ctx.restore()

    // 撞击点：画一颗小星星，输的人一眼看得见撞在哪
    if (snake.crash && inBounds(snake.crash[0], snake.crash[1])) {
      const cx = (snake.crash[0] + 0.5) * cell
      const cy = (snake.crash[1] + 0.5) * cell
      ctx.save()
      ctx.fillStyle = '#ffffff'
      ctx.globalAlpha = 0.85
      ctx.beginPath()
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2
        const radius = cell * (i % 2 === 0 ? 0.42 : 0.16)
        const px = cx + Math.cos(angle) * radius
        const py = cy + Math.sin(angle) * radius
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  }

  function draw(sim, time = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    const cell = Math.min(w / COLS, h / ROWS)
    const ox = (w - cell * COLS) / 2
    const oy = (h - cell * ROWS) / 2
    const bw = cell * COLS
    const bh = cell * ROWS
    ctx.clearRect(0, 0, w, h)

    ctx.save()
    ctx.translate(ox, oy)

    // 棋盘：圆角 + 深蓝渐变 + 顶部柔光
    const bg = ctx.createLinearGradient(0, 0, bw, bh)
    bg.addColorStop(0, '#1f2f72')
    bg.addColorStop(1, '#131a44')
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.55)'
    ctx.shadowBlur = 20
    roundRect(ctx, 0, 0, bw, bh, cell * 1.4)
    ctx.fillStyle = bg
    ctx.fill()
    ctx.restore()
    ctx.save()
    roundRect(ctx, 0, 0, bw, bh, cell * 1.4)
    ctx.clip()
    // 淡淡的棋盘格：方便数格子
    ctx.fillStyle = 'rgba(255,255,255,.035)'
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * cell, y * cell, cell, cell)
      }
    }
    const sheen = ctx.createLinearGradient(0, 0, 0, bh * 0.4)
    sheen.addColorStop(0, 'rgba(255,255,255,.16)')
    sheen.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = sheen
    ctx.fillRect(0, 0, bw, bh * 0.4)
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,.3)'
    ctx.lineWidth = 1.4
    roundRect(ctx, 0, 0, bw, bh, cell * 1.4)
    ctx.stroke()

    for (const [fx, fy] of sim.foods || []) drawFood(ctx, fx, fy, cell, time)
    drawSnake(ctx, sim.snakes.host, HOST_GRADIENT, cell)
    drawSnake(ctx, sim.snakes.guest, GUEST_GRADIENT, cell)

    ctx.restore()
    return {cell, ox, oy}
  }

  /** 画布事件坐标 → 格子坐标（越界返回 null） */
  function cellFromEvent(event, metrics) {
    if (!metrics) return null
    const rect = canvas.getBoundingClientRect()
    const x = Math.floor((event.clientX - rect.left - metrics.ox) / metrics.cell)
    const y = Math.floor((event.clientY - rect.top - metrics.oy) / metrics.cell)
    return inBounds(x, y) ? [x, y] : null
  }

  return {draw, cellFromEvent}
}
