import {STAGE, FIGHTER, SHOTS, SHOT_BY_K, SKILLS} from './logic.js'
import {SKINS, skinById} from './skins.js'
import {fitCanvas} from '../../core/gamekit.js'

// 房主穿红衣、客人穿蓝衣（颜色跟着角色走，两边一眼分得清）
const CAPE = {
  host: ['#e8323c', '#ff7a6b'],
  guest: ['#2f7de0', '#7bb4ff']
}
const OUTLINE = '#2a1a12'

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 舞台：照 4399 版的画风——蓝天、白云、草地，左边吊着一个翻白眼的布偶 */
function drawStage(ctx, time) {
  const {w, h, floor} = STAGE
  const floorY = h - floor

  const sky = ctx.createLinearGradient(0, 0, 0, floorY)
  sky.addColorStop(0, '#a9e4f6')
  sky.addColorStop(1, '#e2f8fd')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, floorY)

  // 云（慢慢飘）
  const cloud = (x, y, s) => {
    ctx.beginPath()
    ctx.arc(x, y, 5 * s, 0, Math.PI * 2)
    ctx.arc(x + 6 * s, y - 2.2 * s, 6.2 * s, 0, Math.PI * 2)
    ctx.arc(x + 13 * s, y, 5 * s, 0, Math.PI * 2)
    ctx.arc(x + 6.5 * s, y + 2 * s, 5.6 * s, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(255,255,255,.95)'
  const drift = (time / 90) % 140
  cloud(6 + drift * 0.2, 11, 1.2)
  cloud(48 + drift * 0.12, 7, 1)
  cloud(78 + drift * 0.08, 17, 1.35)
  cloud(28 + drift * 0.15, 24, 0.8)

  // 吊着的布偶（纯装饰，致敬原版）
  ctx.save()
  ctx.strokeStyle = '#3a3a3a'
  ctx.lineWidth = 0.4
  ctx.beginPath()
  ctx.moveTo(11, 0)
  ctx.lineTo(11, 15)
  ctx.stroke()
  ctx.translate(11, 15)
  ctx.rotate(Math.sin(time / 800) * 0.14)
  ctx.fillStyle = '#e9f0d4'
  ctx.strokeStyle = '#5b6b4a'
  ctx.lineWidth = 0.4
  roundRect(ctx, -3, 0, 6, 12, 2.4)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, -3.2, 3.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-1.6, -4.2)
  ctx.lineTo(-0.4, -3)
  ctx.moveTo(-0.4, -4.2)
  ctx.lineTo(-1.6, -3)
  ctx.moveTo(0.6, -4.2)
  ctx.lineTo(1.8, -3)
  ctx.moveTo(1.8, -4.2)
  ctx.lineTo(0.6, -3)
  ctx.moveTo(-3, 3)
  ctx.lineTo(-5.4, 7)
  ctx.moveTo(3, 3)
  ctx.lineTo(5.4, 7)
  ctx.moveTo(-1.4, 12)
  ctx.lineTo(-2, 16)
  ctx.moveTo(1.4, 12)
  ctx.lineTo(2, 16)
  ctx.stroke()
  ctx.restore()

  // 草地
  const ground = ctx.createLinearGradient(0, floorY, 0, h)
  ground.addColorStop(0, '#62c24c')
  ground.addColorStop(1, '#3f9a36')
  ctx.fillStyle = ground
  ctx.beginPath()
  ctx.moveTo(0, floorY + 0.6)
  ctx.quadraticCurveTo(w * 0.5, floorY - 1.6, w, floorY + 0.6)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,.25)'
  ctx.fillRect(0, floorY + 0.6, w, 0.35)
  // 小黄花
  for (let i = 0; i < 14; i++) {
    const x = 4 + ((i * 7.3) % (w - 8))
    const y = floorY + 2 + ((i * 3.1) % (floor - 3))
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#ffe04a'
    ctx.beginPath()
    ctx.arc(x, y, 0.45, 0, Math.PI * 2)
    ctx.fill()
  }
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

/** 飞行物：便便弹（小坨）、巨屎（大）、屎雷（带引信） */
function drawShot(ctx, shot, time) {
  const spec = SHOT_BY_K[shot.k]
  if (!spec) return
  const r = spec.r
  ctx.save()
  ctx.translate(shot.x, STAGE.h - shot.y)
  ctx.strokeStyle = OUTLINE
  ctx.lineWidth = 0.3
  if (shot.k === SHOTS.mine.k) {
    ctx.fillStyle = '#6b4423'
    ctx.beginPath()
    ctx.ellipse(0, 0, r * 1.25, r * 0.8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = Math.sin(time / 60) > 0 ? '#ff5a3c' : '#ffd23c'
    ctx.beginPath()
    ctx.arc(r * 0.5, -r * 0.9, r * 0.38, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.scale(shot.vx >= 0 ? 1 : -1, 1)
    ctx.fillStyle = spec.k === SHOTS.ultra.k ? '#c98a4b' : '#a8703a'
    const tiers = [
      [r * 0.3, r, r * 0.55],
      [-r * 0.25, r * 0.75, r * 0.45],
      [-r * 0.7, r * 0.45, r * 0.35]
    ]
    for (const [cy, rx, ry] of tiers) {
      ctx.beginPath()
      ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(255,255,255,.35)'
    ctx.beginPath()
    ctx.ellipse(-r * 0.3, -r * 0.2, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2)
    ctx.fill()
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

/** 大便超人绘制：蓝天草地舞台 + 两个角色（按各自选的皮肤）+ 飞行物 + 血条 */
export function createFightView(canvas) {
  const seen = {
    host: {state: '', flash: 0, name: '', nameT: 0, skill: 0},
    guest: {state: '', flash: 0, name: '', nameT: 0, skill: 0}
  }

  function track(role, fighter, dt) {
    const info = seen[role]
    if (fighter.state !== info.state) {
      if (fighter.state === 'hit' || fighter.state === 'ko') info.flash = 1
      info.state = fighter.state
    }
    const skill = fighter.lastSkill || 0
    if (skill !== info.skill) {
      info.skill = skill
      const def = SKILLS[skill - 1]
      if (def) {
        info.name = def.name
        info.nameT = 1
      }
    }
    info.flash = Math.max(0, info.flash - dt / 160)
    info.nameT = Math.max(0, info.nameT - dt / 700)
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
    drawStage(ctx, time)

    for (const role of ['host', 'guest']) track(role, fight.fighters[role], dt)

    // 影子
    for (const role of ['host', 'guest']) {
      const fighter = fight.fighters[role]
      const lift = Math.max(0, fighter.y - STAGE.floor)
      const radius = FIGHTER.w * 0.55 * Math.max(0.45, 1 - lift / 40)
      ctx.fillStyle = 'rgba(20,60,20,.25)'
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
    for (const shot of fight.shots || []) drawShot(ctx, shot, time)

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
