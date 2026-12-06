import {STAGE, FIGHTER, SHOTS, SHOT_BY_K, SKILLS, GUARD} from './logic.js'
import {SKINS, skinById} from './skins.js'
import {fitCanvas} from '../../core/gamekit.js'

// 房主穿红衣、客人穿蓝衣（颜色跟着角色走，两边一眼分得清）
const CAPE = {
  host: ['#e8323c', '#ff7a6b'],
  guest: ['#2f7de0', '#7bb4ff']
}
const OUTLINE = '#2a1a12'
const SHOT_COLOR = '#a8703a'

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/* ---------------- 舞台 ---------------- */

/** 舞台：蓝天、太阳、远山、云、草地，左边吊着一个翻白眼的布偶 */
function drawStage(ctx, time) {
  const {w, h, floor} = STAGE
  const floorY = h - floor

  const sky = ctx.createLinearGradient(0, 0, 0, floorY)
  sky.addColorStop(0, '#6ec8f2')
  sky.addColorStop(0.55, '#aee6fa')
  sky.addColorStop(1, '#e9fbff')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, floorY)

  // 太阳 + 光晕
  const sunX = 84
  const sunY = 12
  const glow = ctx.createRadialGradient(sunX, sunY, 1, sunX, sunY, 22)
  glow.addColorStop(0, 'rgba(255,250,210,.95)')
  glow.addColorStop(0.25, 'rgba(255,244,170,.55)')
  glow.addColorStop(1, 'rgba(255,244,170,0)')
  ctx.fillStyle = glow
  ctx.fillRect(sunX - 24, sunY - 24, 48, 48)
  ctx.fillStyle = '#fff7c8'
  ctx.beginPath()
  ctx.arc(sunX, sunY, 4.6, 0, Math.PI * 2)
  ctx.fill()

  // 远山（两层，越远越淡）
  const hills = (baseY, amp, color, offset) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, floorY)
    for (let x = 0; x <= w; x += 4) {
      const y = baseY - amp * (0.5 + 0.5 * Math.sin((x + offset) / 13)) - amp * 0.35 * Math.sin((x + offset) / 5.3)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(w, floorY)
    ctx.closePath()
    ctx.fill()
  }
  hills(floorY, 11, '#bfe6d6', 4)
  hills(floorY, 7, '#9bd8a4', 21)

  // 云（慢慢飘，带一点底影）
  const cloud = (x, y, s) => {
    ctx.beginPath()
    ctx.arc(x, y, 5 * s, 0, Math.PI * 2)
    ctx.arc(x + 6 * s, y - 2.2 * s, 6.2 * s, 0, Math.PI * 2)
    ctx.arc(x + 13 * s, y, 5 * s, 0, Math.PI * 2)
    ctx.arc(x + 6.5 * s, y + 2 * s, 5.6 * s, 0, Math.PI * 2)
    ctx.fill()
  }
  const drift = (time / 90) % 140
  const clouds = [
    [6 + drift * 0.2, 11, 1.2],
    [48 + drift * 0.12, 7, 1],
    [70 + drift * 0.08, 19, 1.35],
    [28 + drift * 0.15, 24, 0.8]
  ]
  for (const [x, y, s] of clouds) {
    ctx.fillStyle = 'rgba(120,170,200,.22)'
    cloud(x + 0.8, y + 1.2, s)
    ctx.fillStyle = 'rgba(255,255,255,.97)'
    cloud(x, y, s)
  }

  // 吊着的布偶（纯装饰，致敬原版）
  ctx.save()
  ctx.strokeStyle = '#3a3a3a'
  ctx.lineWidth = 0.4
  ctx.beginPath()
  ctx.moveTo(11, 0)
  ctx.lineTo(11, 15)
  ctx.stroke()
  ctx.translate(11, 15)
  ctx.rotate(Math.sin(time / 800) * 0.16)
  ctx.fillStyle = '#e9f0d4'
  ctx.strokeStyle = '#5b6b4a'
  ctx.lineWidth = 0.45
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

  // 草地：一条亮边 + 草丛 + 小花
  const ground = ctx.createLinearGradient(0, floorY, 0, h)
  ground.addColorStop(0, '#6fd04f')
  ground.addColorStop(1, '#3a9433')
  ctx.fillStyle = ground
  ctx.beginPath()
  ctx.moveTo(0, floorY + 0.6)
  ctx.quadraticCurveTo(w * 0.5, floorY - 1.6, w, floorY + 0.6)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,.28)'
  ctx.fillRect(0, floorY + 0.6, w, 0.35)
  ctx.fillStyle = '#4fb53d'
  for (let i = 0; i < 46; i++) {
    const x = 1 + ((i * 2.17) % (w - 2))
    const sway = Math.sin(time / 500 + i) * 0.25
    ctx.beginPath()
    ctx.moveTo(x - 0.5, floorY + 1)
    ctx.lineTo(x + sway, floorY - 1.1)
    ctx.lineTo(x + 0.5, floorY + 1)
    ctx.closePath()
    ctx.fill()
  }
  for (let i = 0; i < 14; i++) {
    const x = 4 + ((i * 7.3) % (w - 8))
    const y = floorY + 2.4 + ((i * 3.1) % (floor - 3.4))
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#ffe04a'
    ctx.beginPath()
    ctx.arc(x, y, 0.45, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** 四周压暗一点，中心更亮：画面更聚焦 */
function drawVignette(ctx) {
  const {w, h} = STAGE
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, h * 1.05)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(10,30,40,.28)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
}

/* ---------------- 角色 ---------------- */

/** 一个角色：把舞台坐标摆好（平移、挨打 / 倒地时的旋转），身体交给皮肤去画 */
function drawHero(ctx, fighter, role, time, flash, skinId, alpha = 1) {
  const {w, h} = FIGHTER
  const dir = fighter.facing
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(fighter.x, STAGE.h - fighter.y)

  if (fighter.state === 'ko') {
    ctx.translate(0, -w * 0.35)
    ctx.rotate(dir * 1.45)
    ctx.translate(0, w * 0.35)
  } else if (fighter.state === 'hit') {
    ctx.rotate(-dir * 0.24)
  } else if (fighter.state === 'dodge') {
    ctx.translate(0, -h * 0.4)
    ctx.rotate(dir * 0.5)
    ctx.translate(0, h * 0.4)
  }

  const skin = skinById(skinId)
  const options = {time, cape: CAPE[role], role}
  // 皮肤没画出来（比如图片还没加载好）就退回默认皮肤
  if (skin.draw(ctx, fighter, options) === false) SKINS[0].draw(ctx, fighter, options)

  // 挨打瞬间闪白
  if (flash > 0) {
    ctx.globalAlpha = Math.min(0.75, flash) * alpha
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.ellipse(0, -h * 0.42, w * 0.62, h * 0.5, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** 举盾时在身前画一面半透明的盾：越接近破防越红 */
function drawShield(ctx, fighter, time, ripple) {
  const dir = fighter.facing
  const ratio = Math.max(0, Math.min(1, (fighter.shield ?? GUARD.max) / GUARD.max))
  const cx = fighter.x + dir * FIGHTER.w * 0.62
  const cy = STAGE.h - fighter.y - FIGHTER.h * 0.5
  const rx = FIGHTER.w * 0.42 + ripple * 1.4
  const ry = FIGHTER.h * 0.52 + ripple * 1.4
  ctx.save()
  const hue = 190 - (1 - ratio) * 170
  ctx.strokeStyle = `hsla(${hue}, 95%, 62%, ${0.75 + ripple * 0.25})`
  ctx.fillStyle = `hsla(${hue}, 95%, 70%, ${0.16 + ripple * 0.25})`
  ctx.lineWidth = 0.7 + ripple * 0.8
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, dir > 0 ? -1.25 : Math.PI - 1.25, dir > 0 ? 1.25 : Math.PI + 1.25)
  ctx.fill()
  ctx.stroke()
  // 盾面上滑动的光
  const sweep = (time / 260) % 1
  ctx.strokeStyle = `hsla(${hue}, 100%, 88%, ${0.5 * (1 - sweep)})`
  ctx.lineWidth = 0.5
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx * (0.55 + sweep * 0.4), ry * (0.55 + sweep * 0.4), 0, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9)
  ctx.stroke()
  ctx.restore()
}

/* ---------------- 飞行物 ---------------- */

/** 飞行物：便便弹（小坨）、巨屎（大）、屎雷（带引信）；trail 是它飞过的位置 */
function drawShot(ctx, shot, time, trail) {
  const spec = SHOT_BY_K[shot.k]
  if (!spec) return
  const r = spec.r

  // 拖尾：越早的位置越淡越小
  for (let i = 0; i < trail.length; i++) {
    const p = trail[i]
    const k = (i + 1) / (trail.length + 1)
    ctx.fillStyle = `rgba(168,112,58,${0.28 * k})`
    ctx.beginPath()
    ctx.arc(p.x, STAGE.h - p.y, r * (0.35 + 0.5 * k), 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.save()
  ctx.translate(shot.x, STAGE.h - shot.y)
  ctx.strokeStyle = OUTLINE
  ctx.lineWidth = 0.35
  if (shot.k === SHOTS.mine.k) {
    ctx.fillStyle = '#6b4423'
    ctx.beginPath()
    ctx.ellipse(0, 0, r * 1.25, r * 0.8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    const blink = Math.sin(time / 60) > 0
    ctx.fillStyle = blink ? '#ff5a3c' : '#ffd23c'
    ctx.beginPath()
    ctx.arc(r * 0.5, -r * 0.9, r * 0.38, 0, Math.PI * 2)
    ctx.fill()
    if (blink) {
      ctx.fillStyle = 'rgba(255,90,60,.3)'
      ctx.beginPath()
      ctx.arc(r * 0.5, -r * 0.9, r * 0.9, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    const spin = shot.g > 0 ? time / 90 : 0
    ctx.scale(shot.vx >= 0 ? 1 : -1, 1)
    ctx.rotate(spin)
    const body = ctx.createLinearGradient(0, -r, 0, r)
    body.addColorStop(0, spec.k === SHOTS.ultra.k ? '#e8b06a' : '#c98a4b')
    body.addColorStop(1, spec.k === SHOTS.ultra.k ? '#a86a2c' : '#8a5a2c')
    ctx.fillStyle = body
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
    ctx.fillStyle = 'rgba(255,255,255,.4)'
    ctx.beginPath()
    ctx.ellipse(-r * 0.3, -r * 0.2, r * 0.22, r * 0.12, -0.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/* ---------------- 头顶文字 / 血条 ---------------- */

/** 头顶冒一下招式名 */
function drawMoveName(ctx, fighter, text, alpha) {
  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
  ctx.font = 'bold 3.4px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const x = fighter.x
  const y = STAGE.h - fighter.y - FIGHTER.h - 5 - (1 - alpha) * 2
  ctx.lineWidth = 1.2
  ctx.strokeStyle = 'rgba(11,16,36,.85)'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = '#ffe08a'
  ctx.fillText(text, x, y)
  ctx.restore()
}

/** 顶部血条（带掉血拖影）+ 护盾条 + 中间回合计时 */
function drawBars(ctx, fight, seen) {
  const barW = 40
  const barH = 4.4
  const top = 3.6
  const ratio = (hp) => Math.max(0, Math.min(1, hp / FIGHTER.maxHp))
  const side = (role, x, alignRight) => {
    const fighter = fight.fighters[role]
    const fill = barW * ratio(fighter.hp)
    const lag = barW * ratio(seen[role].hpShown)
    roundRect(ctx, x, top, barW, barH, 2.2)
    ctx.fillStyle = 'rgba(11,16,36,.6)'
    ctx.fill()
    // 掉血拖影：白色，慢慢缩回去
    if (lag > fill + 0.2) {
      ctx.fillStyle = 'rgba(255,255,255,.85)'
      roundRect(ctx, alignRight ? x + barW - lag : x, top, lag, barH, 2.2)
      ctx.fill()
    }
    const grad = ctx.createLinearGradient(0, top, 0, top + barH)
    grad.addColorStop(0, CAPE[role][1])
    grad.addColorStop(1, CAPE[role][0])
    ctx.fillStyle = grad
    roundRect(ctx, alignRight ? x + barW - fill : x, top, fill, barH, 2.2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,.75)'
    ctx.lineWidth = 0.5
    roundRect(ctx, x, top, barW, barH, 2.2)
    ctx.stroke()
    // 护盾条：只有掉过才显示
    const shield = Math.max(0, Math.min(1, (fighter.shield ?? GUARD.max) / GUARD.max))
    if (shield < 0.999) {
      const sw = barW * shield
      ctx.fillStyle = shield < 0.3 ? '#ff6b6b' : '#59e0ff'
      roundRect(ctx, alignRight ? x + barW - sw : x, top + barH + 0.7, sw, 1.1, 0.55)
      ctx.fill()
    }
  }
  side('host', 4, false)
  side('guest', STAGE.w - 4 - barW, true)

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

/* ---------------- 特效 ---------------- */

/**
 * 大便超人的画面：蓝天草地舞台 + 两个角色（按各自选的皮肤）+ 飞行物 + 血条，
 * 外加一整套反馈：命中火花、伤害数字、震屏、闪白、拖尾、尘土、护盾波纹、K.O. 大字。
 */
export function createFightView(canvas) {
  const seen = {
    host: {state: '', flash: 0, name: '', nameT: 0, skill: 0, hp: 0, hpShown: 0, fx: 0, y: STAGE.floor, trail: []},
    guest: {state: '', flash: 0, name: '', nameT: 0, skill: 0, hp: 0, hpShown: 0, fx: 0, y: STAGE.floor, trail: []}
  }
  const shotTrails = new Map() // 飞行物 id → 飞过的位置
  const effects = [] // 正在播的一次性效果
  let shake = 0
  let flash = 0
  let koAt = 0

  const chestY = (fighter) => STAGE.h - fighter.y - FIGHTER.h * 0.55

  function add(effect) {
    if (effects.length < 220) effects.push({age: 0, ...effect})
  }

  function burst(x, y, count, {color = '#ffffff', speed = 16, r = 0.6, g = 30, life = 0.45, spread = Math.PI * 2, base = 0} = {}) {
    for (let i = 0; i < count; i++) {
      const a = base + (Math.random() - 0.5) * spread
      const v = speed * (0.45 + Math.random() * 0.75)
      add({type: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, r: r * (0.6 + Math.random() * 0.7), color, life: life * (0.7 + Math.random() * 0.6)})
    }
  }

  function hitSpark(x, y, big) {
    add({type: 'star', x, y, r: big ? 6.5 : 4.4, color: '#fff6c8', life: 0.22})
    add({type: 'ring', x, y, r0: 1.2, r1: big ? 9 : 6, color: 'rgba(255,255,255,.9)', life: 0.26, width: 0.7})
    burst(x, y, big ? 16 : 9, {color: '#ffe08a', speed: big ? 26 : 18, r: 0.55})
    burst(x, y, big ? 8 : 4, {color: '#ffffff', speed: 12, r: 0.4, life: 0.3})
  }

  function splat(x, y, big) {
    add({type: 'ring', x, y, r0: 0.8, r1: big ? 8 : 4.5, color: 'rgba(140,90,45,.85)', life: 0.28, width: 0.6})
    burst(x, y, big ? 18 : 9, {color: SHOT_COLOR, speed: big ? 22 : 14, r: 0.7, g: 46, life: 0.5})
  }

  function explosion(x, y) {
    add({type: 'ring', x, y, r0: 1, r1: 13, color: 'rgba(255,214,90,.95)', life: 0.34, width: 1.1})
    add({type: 'ring', x, y, r0: 0.5, r1: 8, color: 'rgba(255,255,255,.9)', life: 0.24, width: 0.8})
    add({type: 'star', x, y, r: 9, color: '#fff3b0', life: 0.26})
    burst(x, y, 22, {color: '#ffb347', speed: 30, r: 0.8, g: 40, life: 0.55})
    burst(x, y, 12, {color: SHOT_COLOR, speed: 20, r: 0.8, g: 50, life: 0.6})
    shake = Math.max(shake, 1.5)
    flash = Math.max(flash, 0.28)
  }

  function dust(x, y, dir = 0) {
    for (let i = 0; i < 7; i++) {
      add({
        type: 'puff',
        x: x + (Math.random() - 0.5) * 4,
        y: y - Math.random() * 0.8,
        vx: dir * 6 + (Math.random() - 0.5) * 6,
        vy: -1 - Math.random() * 2.5,
        r: 0.9 + Math.random() * 0.9,
        color: 'rgba(255,255,255,.75)',
        life: 0.42
      })
    }
  }

  function floatText(x, y, text, color = '#ffffff', size = 4) {
    add({type: 'text', x, y, vy: -9, text, color, size, life: 0.8})
  }

  function track(role, fighter, dt) {
    const info = seen[role]
    if (fighter.state !== info.state) {
      if (fighter.state === 'hit' || fighter.state === 'ko') info.flash = 1
      if (fighter.state === 'dodge') dust(fighter.x, STAGE.h - fighter.y, -fighter.facing)
      info.state = fighter.state
    }
    // 落地扬尘
    if (info.y > STAGE.floor + 0.5 && fighter.y <= STAGE.floor + 0.001) dust(fighter.x, STAGE.h - STAGE.floor, 0)
    info.y = fighter.y
    // 掉血：火花 + 伤害数字 + 震屏
    if (info.hp && fighter.hp < info.hp) {
      const dmg = info.hp - fighter.hp
      const big = dmg >= 10
      hitSpark(fighter.x, chestY(fighter), big)
      floatText(fighter.x, STAGE.h - fighter.y - FIGHTER.h - 2, '-' + dmg, big ? '#ff6b6b' : '#ffffff', big ? 5 : 4)
      shake = Math.max(shake, Math.min(1.6, 0.35 + dmg / 12))
      if (big) flash = Math.max(flash, 0.2)
    }
    info.hp = fighter.hp
    // 掉血拖影慢慢缩回去
    if (info.hpShown > fighter.hp) info.hpShown = Math.max(fighter.hp, info.hpShown - dt / 28)
    else info.hpShown = fighter.hp
    // 格挡 / 闪避的效果（逻辑层给编号）
    if (fighter.fx !== info.fx) {
      info.fx = fighter.fx
      const dir = fighter.facing
      const frontX = fighter.x + dir * FIGHTER.w * 0.6
      const midY = chestY(fighter)
      if (fighter.fxKind === 'block') {
        add({type: 'ring', x: frontX, y: midY, r0: 1, r1: 6, color: 'rgba(120,220,255,.95)', life: 0.24, width: 0.8})
        burst(frontX, midY, 8, {color: '#bff1ff', speed: 16, r: 0.45, life: 0.35})
        floatText(fighter.x, STAGE.h - fighter.y - FIGHTER.h - 2, '挡', '#8fe3ff', 4)
        shake = Math.max(shake, 0.35)
      } else if (fighter.fxKind === 'parry') {
        add({type: 'star', x: frontX, y: midY, r: 8, color: '#ffffff', life: 0.26})
        add({type: 'ring', x: frontX, y: midY, r0: 1.5, r1: 12, color: 'rgba(255,255,255,.95)', life: 0.32, width: 1})
        burst(frontX, midY, 18, {color: '#fff6a8', speed: 28, r: 0.5, life: 0.45})
        floatText(fighter.x, STAGE.h - fighter.y - FIGHTER.h - 3, '完美格挡', '#fff27a', 5)
        shake = Math.max(shake, 0.9)
        flash = Math.max(flash, 0.22)
      } else if (fighter.fxKind === 'break') {
        burst(frontX, midY, 20, {color: '#9be7ff', speed: 24, r: 0.6, g: 50, life: 0.6})
        floatText(fighter.x, STAGE.h - fighter.y - FIGHTER.h - 3, '破防', '#ff7a7a', 5)
        shake = Math.max(shake, 1.2)
      } else if (fighter.fxKind === 'evade') {
        floatText(fighter.x, STAGE.h - fighter.y - FIGHTER.h - 2, '闪', '#c9f7c0', 4)
      }
      info.ripple = 1
    }
    info.ripple = Math.max(0, (info.ripple || 0) - dt / 220)
    // 闪避残影：记下最近几个位置
    if (fighter.invuln > 0) {
      info.trail.push({x: fighter.x, y: fighter.y, facing: fighter.facing})
      if (info.trail.length > 4) info.trail.shift()
    } else if (info.trail.length) {
      info.trail.length = 0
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

  function trackShots(shots) {
    const alive = new Set()
    for (const shot of shots) {
      alive.add(shot.id)
      let entry = shotTrails.get(shot.id)
      if (!entry) {
        entry = {k: shot.k, trail: []}
        shotTrails.set(shot.id, entry)
        // 新飞出来的：出招口喷一下
        burst(shot.x, STAGE.h - shot.y, 5, {color: 'rgba(255,255,255,.9)', speed: 7, r: 0.6, g: 0, life: 0.22})
      }
      entry.trail.push({x: shot.x, y: shot.y})
      if (entry.trail.length > 7) entry.trail.shift()
    }
    for (const [id, entry] of shotTrails) {
      if (alive.has(id)) continue
      const last = entry.trail[entry.trail.length - 1]
      if (last) {
        // 消失了：地雷是爆炸，其它是一坨溅开
        if (entry.k === SHOTS.mine.k) explosion(last.x, STAGE.h - last.y)
        else splat(last.x, STAGE.h - last.y, entry.k === SHOTS.giant.k)
      }
      shotTrails.delete(id)
    }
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
      } else if (e.type === 'puff') {
        e.x += e.vx * (dt / 1000)
        e.y += e.vy * (dt / 1000)
        ctx.globalAlpha = (1 - k) * 0.8
        ctx.fillStyle = e.color
        ctx.beginPath()
        ctx.arc(e.x, e.y, e.r * (1 + k * 1.4), 0, Math.PI * 2)
        ctx.fill()
      } else if (e.type === 'ring') {
        const r = e.r0 + (e.r1 - e.r0) * (1 - (1 - k) * (1 - k))
        ctx.globalAlpha = 1 - k
        ctx.strokeStyle = e.color
        ctx.lineWidth = (e.width || 0.6) * (1 - k * 0.6)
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
      } else if (e.type === 'text') {
        e.y += e.vy * (dt / 1000)
        e.vy *= 0.94
        ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
        ctx.font = `bold ${e.size}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.lineWidth = 1.1
        ctx.strokeStyle = 'rgba(11,16,36,.9)'
        ctx.strokeText(e.text, e.x, e.y)
        ctx.fillStyle = e.color
        ctx.fillText(e.text, e.x, e.y)
      }
    }
    ctx.globalAlpha = 1
  }

  function draw(fight, dt = 16, time = performance.now()) {
    const {w, h, ctx} = fitCanvas(canvas)
    const scale = Math.min(w / STAGE.w, h / STAGE.h)
    const ox = (w - STAGE.w * scale) / 2
    const oy = (h - STAGE.h * scale) / 2
    ctx.clearRect(0, 0, w, h)

    for (const role of ['host', 'guest']) track(role, fight.fighters[role], dt)
    const shots = fight.shots || []
    trackShots(shots, fight)

    // 震屏：幅度随时间衰减
    shake = Math.max(0, shake - dt / 90)
    const sx = shake ? Math.sin(time / 23) * shake * 0.9 : 0
    const sy = shake ? Math.cos(time / 19) * shake * 0.7 : 0

    ctx.save()
    ctx.translate(ox, oy)
    ctx.scale(scale, scale)
    ctx.save()
    roundRect(ctx, 0, 0, STAGE.w, STAGE.h, 3)
    ctx.clip()
    ctx.translate(sx, sy)
    drawStage(ctx, time)

    // 影子
    for (const role of ['host', 'guest']) {
      const fighter = fight.fighters[role]
      const lift = Math.max(0, fighter.y - STAGE.floor)
      const radius = FIGHTER.w * 0.55 * Math.max(0.45, 1 - lift / 40)
      ctx.fillStyle = 'rgba(20,60,20,.28)'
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
      const info = seen[role]
      // 闪避残影
      for (const [index, ghost] of info.trail.entries()) {
        drawHero(ctx, {...fighter, x: ghost.x, y: ghost.y, facing: ghost.facing, state: 'dodge'}, role, time, 0, fight.skins?.[role], 0.14 + index * 0.07)
      }
      drawHero(ctx, fighter, role, time, info.flash, fight.skins?.[role])
      if (fighter.state === 'guard') drawShield(ctx, fighter, time, info.ripple || 0)
      if (info.nameT > 0 && info.name) drawMoveName(ctx, fighter, info.name, info.nameT)
    }
    for (const shot of shots) drawShot(ctx, shot, time, shotTrails.get(shot.id)?.trail || [])

    drawEffects(ctx, dt)
    drawVignette(ctx)
    drawBars(ctx, fight, seen)

    // K.O.：压暗 + 大字
    if (fight.winner) {
      if (!koAt) koAt = time
      const k = Math.min(1, (time - koAt) / 260)
      ctx.fillStyle = `rgba(8,12,30,${0.42 * k})`
      ctx.fillRect(-2, -2, STAGE.w + 4, STAGE.h + 4)
      const pop = 1 + (1 - k) * 0.6
      ctx.save()
      ctx.translate(STAGE.w / 2, STAGE.h * 0.46)
      ctx.scale(pop, pop)
      ctx.font = 'bold 15px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 2.4
      ctx.strokeStyle = 'rgba(11,16,36,.95)'
      const label = fight.winner === 'draw' ? '平局' : 'K.O.'
      ctx.strokeText(label, 0, 0)
      ctx.fillStyle = '#ffd84a'
      ctx.fillText(label, 0, 0)
      ctx.restore()
    } else {
      koAt = 0
    }

    // 闪白
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${flash})`
      ctx.fillRect(-2, -2, STAGE.w + 4, STAGE.h + 4)
      flash = Math.max(0, flash - dt / 180)
    }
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
