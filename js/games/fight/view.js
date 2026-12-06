import {STAGE, FIGHTER} from './logic.js'
import {SKINS, skinById} from './skins.js'
import {fitCanvas} from '../../core/gamekit.js'

// 房主披红斗篷、客人披蓝斗篷（斗篷颜色由角色决定，所有皮肤共用）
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
  ctx.fillRect(0, floorY, w, floor)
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

/** 一个角色：把舞台坐标摆好（平移、挨打 / 倒地时的旋转），身体交给皮肤去画 */
function drawHero(ctx, fighter, role, time, flash, skinId) {
  const {w, h} = FIGHTER
  const dir = fighter.facing
  ctx.save()
  ctx.translate(fighter.x, STAGE.h - fighter.y)

  if (fighter.state === 'ko') {
    ctx.translate(0, -w * 0.35)
    ctx.rotate(dir * 1.45)
    ctx.translate(0, w * 0.35)
  } else if (fighter.state === 'hit') {
    ctx.rotate(-dir * 0.2)
  }

  const skin = skinById(skinId)
  const options = {time, cape: CAPE[role], role}
  // 皮肤没画出来（比如图片还没加载好）就退回默认皮肤
  if (skin.draw(ctx, fighter, options) === false) SKINS[0].draw(ctx, fighter, options)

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

/** 大便超人绘制：卫生间舞台 + 两个角色（按各自选的皮肤）+ 血条 */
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
      drawHero(ctx, fighter, role, time, seen[role].flash, fight.skins?.[role])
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
