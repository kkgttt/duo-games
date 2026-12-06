import {STAGE, FIGHTER, ATTACKS, attackDuration} from './logic.js'
import {fitCanvas} from '../../core/gamekit.js'

// 房主披红斗篷、客人披蓝斗篷（便便 + 超人斗篷 + 眼睛微笑的通用形象，画面全部自己画）
const CAPE = {
  host: ['#ff5a6a', '#ff9a6b'],
  guest: ['#3aa0ff', '#8f9bff']
}
const MOVE_NAME = {punch: '便便拳', kick: '黄金旋风腿'}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 舞台：卫生间主题——瓷砖墙、地砖、马桶、洗手台和一块 WC 牌子 */
function drawStage(ctx) {
  const {w, h, floor} = STAGE
  const floorY = h - floor

  const wall = ctx.createLinearGradient(0, 0, 0, floorY)
  wall.addColorStop(0, '#9fd8f2')
  wall.addColorStop(1, '#cdeefb')
  ctx.fillStyle = wall
  ctx.fillRect(0, 0, w, floorY)

  // 瓷砖
  ctx.strokeStyle = 'rgba(255,255,255,.75)'
  ctx.lineWidth = 0.35
  ctx.beginPath()
  for (let x = 0; x <= w; x += 8) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, floorY)
  }
  for (let y = floorY; y >= 0; y -= 8) {
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
  }
  ctx.stroke()

  // 墙上的高光
  const sheen = ctx.createLinearGradient(0, 0, 0, floorY * 0.6)
  sheen.addColorStop(0, 'rgba(255,255,255,.35)')
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, w, floorY * 0.6)

  // WC 牌子
  ctx.save()
  roundRect(ctx, 43, 12, 14, 8, 2)
  ctx.fillStyle = '#2a3478'
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 5px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('WC', 50, 16.4)
  ctx.restore()

  // 马桶（左侧）
  ctx.save()
  ctx.fillStyle = '#f7f8fc'
  roundRect(ctx, 8, floorY - 15, 10, 7, 2)
  ctx.fill()
  roundRect(ctx, 9.5, floorY - 8, 7, 8, 1.5)
  ctx.fill()
  ctx.fillStyle = '#dfe6f5'
  roundRect(ctx, 7, floorY - 16.5, 12, 2.4, 1.2)
  ctx.fill()
  ctx.restore()

  // 洗手台 + 镜子（右侧）
  ctx.save()
  ctx.fillStyle = 'rgba(255,255,255,.55)'
  roundRect(ctx, 76, 14, 14, 14, 3)
  ctx.fill()
  ctx.strokeStyle = '#f7f8fc'
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.fillStyle = '#f7f8fc'
  roundRect(ctx, 74, floorY - 12, 18, 4, 1.6)
  ctx.fill()
  roundRect(ctx, 81.5, floorY - 8, 3, 8, 1)
  ctx.fill()
  ctx.restore()

  // 地面
  const ground = ctx.createLinearGradient(0, floorY, 0, h)
  ground.addColorStop(0, '#6d7fb8')
  ground.addColorStop(1, '#46538a')
  ctx.fillStyle = ground
  ctx.fillRect(0, floorY, w, floor - 0)
  ctx.strokeStyle = 'rgba(255,255,255,.28)'
  ctx.lineWidth = 0.35
  ctx.beginPath()
  for (let x = 0; x <= w; x += 10) {
    ctx.moveTo(x, floorY)
    ctx.lineTo(x - 3, h)
  }
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,.5)'
  ctx.fillRect(0, floorY, w, 0.5)
}

/** 一个大便超人：三层便便身体 + 斗篷 + 眼睛微笑 + 按状态摆的手脚 */
function drawHero(ctx, fighter, role, time, flash) {
  const {w, h} = FIGHTER
  const dir = fighter.facing
  const colors = CAPE[role]
  ctx.save()
  ctx.translate(fighter.x, STAGE.h - fighter.y)

  if (fighter.state === 'ko') {
    ctx.translate(0, -w * 0.35)
    ctx.rotate(dir * 1.45)
    ctx.translate(0, w * 0.35)
  } else if (fighter.state === 'hit') {
    ctx.rotate(-dir * 0.2)
  }

  // 斗篷（在身后飘）
  const wave = Math.sin(time / 180 + (role === 'host' ? 0 : 2)) * w * 0.08
  const cape = ctx.createLinearGradient(0, -h * 0.7, 0, 0)
  cape.addColorStop(0, colors[0])
  cape.addColorStop(1, colors[1])
  ctx.fillStyle = cape
  ctx.beginPath()
  ctx.moveTo(-dir * w * 0.1, -h * 0.66)
  ctx.quadraticCurveTo(-dir * w * (0.95 + wave), -h * 0.5, -dir * w * (0.82 + wave), -h * 0.04)
  ctx.quadraticCurveTo(-dir * w * 0.5, -h * 0.2, -dir * w * 0.08, -h * 0.16)
  ctx.closePath()
  ctx.fill()

  // 身体：三层便便 + 顶上一个小尖
  const body = ctx.createLinearGradient(0, -h, 0, 0)
  body.addColorStop(0, '#d39a58')
  body.addColorStop(1, '#8f5f2e')
  ctx.fillStyle = body
  const tiers = [
    [h * 0.2, w * 0.5, h * 0.2],
    [h * 0.46, w * 0.4, h * 0.18],
    [h * 0.68, w * 0.28, h * 0.16]
  ]
  for (const [cy, rx, ry] of tiers) {
    ctx.beginPath()
    ctx.ellipse(0, -cy, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.moveTo(-w * 0.12, -h * 0.78)
  ctx.quadraticCurveTo(0, -h * 1.02, w * 0.08, -h * 0.8)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,.24)'
  ctx.beginPath()
  ctx.ellipse(-w * 0.2, -h * 0.5, w * 0.1, h * 0.06, -0.5, 0, Math.PI * 2)
  ctx.fill()

  // 眼睛
  const hurt = fighter.state === 'hit' || fighter.state === 'ko'
  const eyeY = -h * 0.48
  for (const side of [-1, 1]) {
    const ex = dir * w * 0.1 + side * w * 0.16
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(ex, eyeY, w * 0.14, 0, Math.PI * 2)
    ctx.fill()
    if (hurt) {
      ctx.strokeStyle = '#3a2413'
      ctx.lineWidth = w * 0.05
      ctx.beginPath()
      ctx.moveTo(ex - w * 0.07, eyeY - w * 0.07)
      ctx.lineTo(ex + w * 0.07, eyeY + w * 0.07)
      ctx.moveTo(ex + w * 0.07, eyeY - w * 0.07)
      ctx.lineTo(ex - w * 0.07, eyeY + w * 0.07)
      ctx.stroke()
    } else {
      ctx.fillStyle = '#2b1a0e'
      ctx.beginPath()
      ctx.arc(ex + dir * w * 0.04, eyeY, w * 0.065, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // 嘴：平时微笑，挨打时张嘴
  ctx.strokeStyle = '#3a2413'
  ctx.lineWidth = w * 0.055
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (hurt) ctx.arc(dir * w * 0.1, -h * 0.26, w * 0.09, 0, Math.PI * 2)
  else ctx.arc(dir * w * 0.1, -h * 0.3, w * 0.15, 0.15 * Math.PI, 0.85 * Math.PI)
  ctx.stroke()

  // 手脚
  const limb = '#7a4f25'
  ctx.fillStyle = limb
  ctx.strokeStyle = limb
  ctx.lineWidth = w * 0.16
  if (fighter.state === 'punch') {
    const atk = ATTACKS.punch
    const elapsed = attackDuration('punch') - fighter.t
    const reach = elapsed < atk.startup ? 0.55 : elapsed <= atk.startup + atk.active ? 1.05 : 0.7
    ctx.beginPath()
    ctx.moveTo(dir * w * 0.25, -h * 0.36)
    ctx.lineTo(dir * w * reach, -h * 0.38)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(dir * w * (reach + 0.12), -h * 0.38, w * 0.19, 0, Math.PI * 2)
    ctx.fill()
  } else if (fighter.state === 'kick') {
    const atk = ATTACKS.kick
    const elapsed = attackDuration('kick') - fighter.t
    const reach = elapsed < atk.startup ? 0.6 : elapsed <= atk.startup + atk.active ? 1.2 : 0.8
    ctx.beginPath()
    ctx.moveTo(dir * w * 0.15, -h * 0.08)
    ctx.lineTo(dir * w * reach, -h * 0.12)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(dir * w * (reach + 0.14), -h * 0.13, w * 0.22, w * 0.13, 0, 0, Math.PI * 2)
    ctx.fill()
  } else {
    const step = fighter.state === 'walk' ? Math.sin(time / 70) * w * 0.14 : 0
    const tuck = fighter.state === 'jump' ? h * 0.08 : 0
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(side * w * 0.24 + side * step, -tuck, w * 0.18, w * 0.1, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(side * w * 0.48, -h * 0.34, w * 0.12, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // 挨打瞬间闪白
  if (flash > 0) {
    ctx.globalAlpha = Math.min(0.7, flash)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(0, -h * 0.42, w * 0.62, h * 0.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

/** 头顶冒一下招式名 */
function drawMoveName(ctx, fighter, text, alpha) {
  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
  ctx.font = 'bold 3.4px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const x = fighter.x
  const y = STAGE.h - fighter.y - FIGHTER.h - 5
  ctx.lineWidth = 1.2
  ctx.strokeStyle = 'rgba(11,16,36,.85)'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = '#ffe08a'
  ctx.fillText(text, x, y)
  ctx.restore()
}

/** 顶部血条 + 中间回合计时 */
function drawBars(ctx, fight) {
  const barW = 40
  const barH = 4.4
  const top = 3.6
  const ratio = (fighter) => Math.max(0, Math.min(1, fighter.hp / FIGHTER.maxHp))
  const draw = (x, width, color) => {
    roundRect(ctx, x, top, width, barH, 2.2)
    ctx.fillStyle = color
    ctx.fill()
  }
  // 房主血条靠左往中间掉，客人血条靠右往中间掉
  draw(4, barW, 'rgba(11,16,36,.55)')
  draw(4, barW * ratio(fight.fighters.host), CAPE.host[0])
  draw(STAGE.w - 4 - barW, barW, 'rgba(11,16,36,.55)')
  draw(STAGE.w - 4 - barW * ratio(fight.fighters.guest), barW * ratio(fight.fighters.guest), CAPE.guest[0])
  ctx.strokeStyle = 'rgba(255,255,255,.7)'
  ctx.lineWidth = 0.5
  roundRect(ctx, 4, top, barW, barH, 2.2)
  ctx.stroke()
  roundRect(ctx, STAGE.w - 4 - barW, top, barW, barH, 2.2)
  ctx.stroke()

  ctx.save()
  ctx.fillStyle = '#0b1024'
  ctx.beginPath()
  ctx.arc(STAGE.w / 2, top + barH / 2, 4.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,.75)'
  ctx.lineWidth = 0.6
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 4.6px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(Math.max(0, Math.ceil(fight.time / 1000))), STAGE.w / 2, top + barH / 2 + 0.3)
  ctx.restore()
}

/** 大便超人绘制：卫生间舞台 + 两个大便超人 + 血条 */
export function createFightView(canvas) {
  const seen = {
    host: {state: '', flash: 0, name: '', nameT: 0},
    guest: {state: '', flash: 0, name: '', nameT: 0}
  }

  function track(role, fighter, dt) {
    const info = seen[role]
    if (fighter.state !== info.state) {
      if (fighter.state === 'hit' || fighter.state === 'ko') info.flash = 1
      if (fighter.state === 'punch' || fighter.state === 'kick') {
        info.name = MOVE_NAME[fighter.state]
        info.nameT = 1
      }
      info.state = fighter.state
    }
    info.flash = Math.max(0, info.flash - dt / 160)
    info.nameT = Math.max(0, info.nameT - dt / 620)
  }

  function draw(fight, dt = 16, time = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    const scale = Math.min(w / STAGE.w, h / STAGE.h)
    const ox = (w - STAGE.w * scale) / 2
    const oy = (h - STAGE.h * scale) / 2
    ctx.clearRect(0, 0, w, h)

    ctx.save()
    ctx.translate(ox, oy)
    ctx.scale(scale, scale)
    ctx.save()
    roundRect(ctx, 0, 0, STAGE.w, STAGE.h, 3)
    ctx.clip()
    drawStage(ctx)

    for (const role of ['host', 'guest']) track(role, fight.fighters[role], dt)

    // 影子
    for (const role of ['host', 'guest']) {
      const fighter = fight.fighters[role]
      const lift = Math.max(0, fighter.y - STAGE.floor)
      const radius = FIGHTER.w * 0.55 * Math.max(0.45, 1 - lift / 40)
      ctx.fillStyle = 'rgba(11,16,36,.28)'
      ctx.beginPath()
      ctx.ellipse(fighter.x, STAGE.h - STAGE.floor + 1.2, radius, 1.3, 0, 0, Math.PI * 2)
      ctx.fill()
    }

    // 挨打的人先画，出招的人盖在上面
    const order = ['host', 'guest'].sort((a, b) => {
      const rank = (role) => (fight.fighters[role].state === 'hit' ? 0 : 1)
      return rank(a) - rank(b)
    })
    for (const role of order) {
      const fighter = fight.fighters[role]
      drawHero(ctx, fighter, role, time, seen[role].flash)
      if (seen[role].nameT > 0 && seen[role].name) {
        drawMoveName(ctx, fighter, seen[role].name, seen[role].nameT)
      }
    }

    drawBars(ctx, fight)
    ctx.restore()

    ctx.strokeStyle = 'rgba(255,255,255,.4)'
    ctx.lineWidth = 0.5
    roundRect(ctx, 0, 0, STAGE.w, STAGE.h, 3)
    ctx.stroke()
    ctx.restore()
    return {scale, ox, oy}
  }

  return {draw}
}
