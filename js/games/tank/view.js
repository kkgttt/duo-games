import {GRID, TANK, BULLET} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

// 房主蓝、客人橙：两边一眼分得清
const BODY = {
  host: {main: '#3b82f6', dark: '#1d4ed8', light: '#93c5fd'},
  guest: {main: '#f59e0b', dark: '#b45309', light: '#fcd34d'}
}
const FLOOR = '#e9eef5'
const WALL_TOP = '#3b4560'
const WALL_SIDE = '#262e45'

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 地板 + 墙：墙带一点厚度和顶面高光，俯视角也立体 */
function drawMaze(ctx, walls, time) {
  const {cols, rows} = GRID
  ctx.fillStyle = FLOOR
  ctx.fillRect(0, 0, cols, rows)

  // 地板上的浅格子线
  ctx.strokeStyle = 'rgba(120,140,170,.18)'
  ctx.lineWidth = 0.02
  ctx.beginPath()
  for (let x = 1; x < cols; x++) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, rows)
  }
  for (let y = 1; y < rows; y++) {
    ctx.moveTo(0, y)
    ctx.lineTo(cols, y)
  }
  ctx.stroke()

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (walls[y * cols + x] !== 1) continue
      // 墙脚的影子
      ctx.fillStyle = 'rgba(20,30,50,.18)'
      ctx.fillRect(x + 0.06, y + 0.1, 1, 1)
      ctx.fillStyle = WALL_SIDE
      ctx.fillRect(x, y, 1, 1)
      ctx.fillStyle = WALL_TOP
      roundRect(ctx, x + 0.06, y + 0.04, 0.88, 0.82, 0.12)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,.1)'
      roundRect(ctx, x + 0.12, y + 0.08, 0.76, 0.2, 0.08)
      ctx.fill()
    }
  }
  void time
}

/** 一辆坦克：履带 + 车身 + 炮塔 + 炮管，绕中心旋转 */
function drawTank(ctx, tank, role, time, alpha = 1) {
  if (!tank.alive) return
  const c = BODY[role]
  const r = TANK.r
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(tank.x, tank.y)
  ctx.rotate(tank.a)

  // 影子
  ctx.fillStyle = 'rgba(20,30,50,.22)'
  roundRect(ctx, -r * 1.05 + 0.04, -r * 0.95 + 0.06, r * 2.1, r * 1.9, r * 0.3)
  ctx.fill()

  // 两条履带
  ctx.fillStyle = '#1f2937'
  roundRect(ctx, -r * 1.05, -r * 0.98, r * 2.1, r * 0.42, r * 0.14)
  ctx.fill()
  roundRect(ctx, -r * 1.05, r * 0.56, r * 2.1, r * 0.42, r * 0.14)
  ctx.fill()
  // 履带上的齿：走动时滚动
  const roll = (tank.x + tank.y) * 4
  ctx.strokeStyle = 'rgba(255,255,255,.22)'
  ctx.lineWidth = 0.03
  for (let i = -3; i <= 3; i++) {
    const tx = i * r * 0.3 + ((roll % (r * 0.3)) - r * 0.15)
    ctx.beginPath()
    ctx.moveTo(tx, -r * 0.95)
    ctx.lineTo(tx, -r * 0.6)
    ctx.moveTo(tx, r * 0.6)
    ctx.lineTo(tx, r * 0.95)
    ctx.stroke()
  }

  // 车身
  const body = ctx.createLinearGradient(0, -r, 0, r)
  body.addColorStop(0, c.light)
  body.addColorStop(0.35, c.main)
  body.addColorStop(1, c.dark)
  ctx.fillStyle = body
  roundRect(ctx, -r * 0.92, -r * 0.7, r * 1.84, r * 1.4, r * 0.3)
  ctx.fill()
  ctx.strokeStyle = 'rgba(15,23,42,.55)'
  ctx.lineWidth = 0.035
  ctx.stroke()

  // 炮管
  ctx.fillStyle = '#111827'
  roundRect(ctx, 0, -r * 0.16, r * 1.5, r * 0.32, r * 0.1)
  ctx.fill()
  ctx.fillStyle = '#374151'
  roundRect(ctx, r * 1.2, -r * 0.2, r * 0.32, r * 0.4, r * 0.08)
  ctx.fill()

  // 炮塔
  ctx.fillStyle = c.dark
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = c.light
  ctx.beginPath()
  ctx.arc(-r * 0.08, -r * 0.08, r * 0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  void time
}

/** 炮弹：亮色圆点 + 拖尾 */
function drawBullet(ctx, bullet, trail, role) {
  for (let i = 0; i < trail.length; i++) {
    const p = trail[i]
    const k = (i + 1) / (trail.length + 1)
    ctx.fillStyle = `rgba(251,191,36,${0.3 * k})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, BULLET.r * (0.4 + 0.6 * k), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(15,23,42,.35)'
  ctx.beginPath()
  ctx.arc(bullet.x + 0.03, bullet.y + 0.05, BULLET.r * 1.15, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = BODY[role]?.main || '#f59e0b'
  ctx.beginPath()
  ctx.arc(bullet.x, bullet.y, BULLET.r * 1.25, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff7d6'
  ctx.beginPath()
  ctx.arc(bullet.x, bullet.y, BULLET.r * 0.7, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * 坦克动荡的画面：迷宫 + 两辆坦克 + 炮弹，外加开炮火光、撞墙火花、爆炸、震屏、闪白。
 */
export function createTankView(canvas) {
  const trails = new Map() // 炮弹 id → {trail, vx, vy}
  const alive = {host: true, guest: true}
  const effects = []
  let shake = 0
  let flash = 0
  let koAt = 0

  function add(effect) {
    if (effects.length < 200) effects.push({age: 0, ...effect})
  }

  function burst(x, y, count, {color = '#ffffff', speed = 3, r = 0.07, g = 0, life = 0.4, spread = Math.PI * 2, base = 0} = {}) {
    for (let i = 0; i < count; i++) {
      const a = base + (Math.random() - 0.5) * spread
      const v = speed * (0.4 + Math.random() * 0.8)
      add({type: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, r: r * (0.6 + Math.random() * 0.8), color, life: life * (0.7 + Math.random() * 0.6)})
    }
  }

  function explosion(x, y, role) {
    const c = BODY[role]
    add({type: 'ring', x, y, r0: 0.1, r1: 1.5, color: 'rgba(255,214,90,.95)', life: 0.36, width: 0.12})
    add({type: 'ring', x, y, r0: 0.05, r1: 0.9, color: 'rgba(255,255,255,.9)', life: 0.24, width: 0.09})
    add({type: 'star', x, y, r: 0.9, color: '#fff3b0', life: 0.26})
    burst(x, y, 22, {color: '#ffb347', speed: 4.2, r: 0.08, life: 0.55})
    burst(x, y, 14, {color: c.main, speed: 3.2, r: 0.09, life: 0.7})
    burst(x, y, 8, {color: '#1f2937', speed: 2.4, r: 0.07, life: 0.8})
    shake = Math.max(shake, 0.22)
    flash = Math.max(flash, 0.3)
  }

  function drawEffects(ctx, dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i]
      e.age += dt / 1000
      if (e.age >= e.life) {
        effects.splice(i, 1)
        continue
      }
      const k = e.age / e.life
      if (e.type === 'dot') {
        e.vy += (e.g || 0) * (dt / 1000)
        e.x += e.vx * (dt / 1000)
        e.y += e.vy * (dt / 1000)
        ctx.globalAlpha = 1 - k
        ctx.fillStyle = e.color
        ctx.beginPath()
        ctx.arc(e.x, e.y, e.r * (1 - k * 0.5), 0, Math.PI * 2)
        ctx.fill()
      } else if (e.type === 'ring') {
        const r = e.r0 + (e.r1 - e.r0) * (1 - (1 - k) * (1 - k))
        ctx.globalAlpha = 1 - k
        ctx.strokeStyle = e.color
        ctx.lineWidth = (e.width || 0.08) * (1 - k * 0.6)
        ctx.beginPath()
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2)
        ctx.stroke()
      } else if (e.type === 'star') {
        const r = e.r * (0.4 + 0.6 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5))
        ctx.globalAlpha = 1 - k * k
        ctx.fillStyle = e.color
        ctx.beginPath()
        for (let p = 0; p < 16; p++) {
          const a = (p / 16) * Math.PI * 2 + k * 0.6
          const rr = p % 2 === 0 ? r : r * 0.38
          const px = e.x + Math.cos(a) * rr
          const py = e.y + Math.sin(a) * rr
          if (p === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.globalAlpha = 1
  }

  function draw(fight, dt = 16, time = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    const scale = Math.min(w / GRID.cols, h / GRID.rows)
    const ox = (w - GRID.cols * scale) / 2
    const oy = (h - GRID.rows * scale) / 2
    ctx.clearRect(0, 0, w, h)

    // 炮弹：新飞出来的喷一下火光，方向变了说明撞墙了（火花），消失时留个小烟
    const seenIds = new Set()
    for (const bullet of fight.bullets || []) {
      seenIds.add(bullet.id)
      let entry = trails.get(bullet.id)
      if (!entry) {
        entry = {trail: [], vx: bullet.vx, vy: bullet.vy}
        trails.set(bullet.id, entry)
        burst(bullet.x, bullet.y, 6, {color: '#fff7d6', speed: 1.4, r: 0.06, life: 0.18})
      } else if (Math.sign(entry.vx) !== Math.sign(bullet.vx) || Math.sign(entry.vy) !== Math.sign(bullet.vy)) {
        burst(bullet.x, bullet.y, 7, {color: '#fde68a', speed: 1.8, r: 0.05, life: 0.25})
        entry.vx = bullet.vx
        entry.vy = bullet.vy
      }
      entry.trail.push({x: bullet.x, y: bullet.y})
      if (entry.trail.length > 8) entry.trail.shift()
    }
    for (const [id, entry] of trails) {
      if (seenIds.has(id)) continue
      const last = entry.trail[entry.trail.length - 1]
      if (last) burst(last.x, last.y, 5, {color: 'rgba(100,116,139,.8)', speed: 0.8, r: 0.06, life: 0.3})
      trails.delete(id)
    }

    // 坦克被击毁：爆炸
    for (const role of ['host', 'guest']) {
      const tank = fight.tanks[role]
      if (alive[role] && !tank.alive) explosion(tank.x, tank.y, role)
      alive[role] = tank.alive
    }

    shake = Math.max(0, shake - dt / 140)
    const sx = shake ? Math.sin(time / 21) * shake : 0
    const sy = shake ? Math.cos(time / 17) * shake : 0

    ctx.save()
    ctx.translate(ox, oy)
    ctx.scale(scale, scale)
    ctx.save()
    roundRect(ctx, 0, 0, GRID.cols, GRID.rows, 0.35)
    ctx.clip()
    ctx.translate(sx, sy)
    drawMaze(ctx, fight.walls, time)

    for (const role of ['host', 'guest']) drawTank(ctx, fight.tanks[role], role, time)
    for (const bullet of fight.bullets || []) drawBullet(ctx, bullet, trails.get(bullet.id)?.trail || [], bullet.owner)

    drawEffects(ctx, dt)

    // 击毁：压暗 + 大字
    if (fight.winner) {
      if (!koAt) koAt = time
      const k = Math.min(1, (time - koAt) / 260)
      ctx.fillStyle = `rgba(8,12,30,${0.4 * k})`
      ctx.fillRect(-1, -1, GRID.cols + 2, GRID.rows + 2)
      const pop = 1 + (1 - k) * 0.6
      ctx.save()
      ctx.translate(GRID.cols / 2, GRID.rows / 2)
      ctx.scale(pop, pop)
      ctx.font = 'bold 1.7px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 0.26
      ctx.strokeStyle = 'rgba(11,16,36,.95)'
      const label = fight.winner === 'draw' ? '平局' : '击毁！'
      ctx.strokeText(label, 0, 0)
      ctx.fillStyle = '#ffd84a'
      ctx.fillText(label, 0, 0)
      ctx.restore()
    } else {
      koAt = 0
    }

    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${flash})`
      ctx.fillRect(-1, -1, GRID.cols + 2, GRID.rows + 2)
      flash = Math.max(0, flash - dt / 180)
    }
    ctx.restore()

    ctx.strokeStyle = 'rgba(255,255,255,.35)'
    ctx.lineWidth = 0.05
    roundRect(ctx, 0, 0, GRID.cols, GRID.rows, 0.35)
    ctx.stroke()
    ctx.restore()
    return {scale, ox, oy}
  }

  return {draw}
}
