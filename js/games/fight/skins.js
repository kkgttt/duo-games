// 大便超人的皮肤表：加新皮肤只需要在这里加一项。
// draw(ctx, fighter, {time, cape, role}) 用舞台坐标画一个角色：
//   原点已经在脚底中心（view 做好了平移，挨打 / 倒地时的旋转也由 view 处理），y 向上为负。
//   fighter.facing 是朝向（1 右 / -1 左），fighter.state 是当前动作。
//   返回 false 表示这次没画出来（比如图片还没加载好），view 会退回默认皮肤。
// 也可以不写 draw，只给 image（图片地址）：用图片当皮肤，白底按正片叠底处理成透明。
import {FIGHTER, ATTACKS, attackDuration} from './logic.js'

const {w, h} = FIGHTER
const LIMB = '#7a4f25'
const OUTLINE = '#2a1a12'

/** 背后的斗篷：颜色由角色决定（房主红、客人蓝） */
function drawCape(ctx, fighter, colors, time) {
  const dir = fighter.facing
  const wave = Math.sin(time / 180 + (fighter.x > 50 ? 2 : 0)) * w * 0.08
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
}

/** 出招时手脚伸出去多远：前摇收着、判定伸到最长、收招往回收 */
function reach(fighter, name) {
  const atk = ATTACKS[name]
  const elapsed = attackDuration(name) - fighter.t
  const longest = name === 'kick' ? 1.2 : name === 'smash' ? 1.15 : 1.05
  const mid = name === 'kick' ? 0.8 : 0.7
  if (elapsed < atk.startup) return 0.55
  if (elapsed <= atk.startup + atk.active) return longest
  return mid
}

/** 手脚：平时收在身体两边，出拳伸手、出腿伸脚 */
function drawLimbs(ctx, fighter, time, color) {
  const dir = fighter.facing
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = w * 0.16
  if (fighter.state === 'punch') {
    const r = reach(fighter, 'punch')
    ctx.beginPath()
    ctx.moveTo(dir * w * 0.25, -h * 0.36)
    ctx.lineTo(dir * w * r, -h * 0.38)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(dir * w * (r + 0.12), -h * 0.38, w * 0.19, 0, Math.PI * 2)
    ctx.fill()
  } else if (fighter.state === 'kick') {
    const r = reach(fighter, 'kick')
    ctx.beginPath()
    ctx.moveTo(dir * w * 0.15, -h * 0.08)
    ctx.lineTo(dir * w * r, -h * 0.12)
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(dir * w * (r + 0.14), -h * 0.13, w * 0.22, w * 0.13, 0, 0, Math.PI * 2)
    ctx.fill()
  } else if (fighter.state === 'guard') {
    // 举盾：两只手一上一下挡在身前
    ctx.beginPath()
    ctx.moveTo(dir * w * 0.3, -h * 0.36)
    ctx.lineTo(dir * w * 0.74, -h * 0.48)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(dir * w * 0.78, -h * 0.48, w * 0.17, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(dir * w * 0.62, -h * 0.64, w * 0.15, 0, Math.PI * 2)
    ctx.fill()
  } else if (fighter.state === 'dodge') {
    // 闪避：手脚收成一团
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(side * w * 0.32, -h * 0.22, w * 0.2, w * 0.12, 0, 0, Math.PI * 2)
      ctx.fill()
    }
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
}

/** 眼睛和嘴：平时微笑看前方，挨打 / 倒地时变成叉眼和张嘴 */
function drawFace(ctx, fighter, {eyeY = -h * 0.48, spread = 0.16, eyeR = 0.14, iris = '#ffffff', pupil = '#2b1a0e'} = {}) {
  const dir = fighter.facing
  const hurt = fighter.state === 'hit' || fighter.state === 'ko'
  for (const side of [-1, 1]) {
    const ex = dir * w * 0.1 + side * w * spread
    ctx.fillStyle = iris
    ctx.beginPath()
    ctx.arc(ex, eyeY, w * eyeR, 0, Math.PI * 2)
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
      ctx.fillStyle = pupil
      ctx.beginPath()
      ctx.arc(ex + dir * w * 0.04, eyeY, w * 0.065, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.strokeStyle = '#3a2413'
  ctx.lineWidth = w * 0.055
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (hurt) ctx.arc(dir * w * 0.1, eyeY + h * 0.22, w * 0.09, 0, Math.PI * 2)
  else ctx.arc(dir * w * 0.1, eyeY + h * 0.18, w * 0.15, 0.15 * Math.PI, 0.85 * Math.PI)
  ctx.stroke()
}

/** 便便身体（三层 + 顶上小尖），top / bottom 是渐变的两个颜色 */
function drawPoopBody(ctx, fighter, top, bottom) {
  const body = ctx.createLinearGradient(0, -h, 0, 0)
  body.addColorStop(0, top)
  body.addColorStop(1, bottom)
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
}

/** 便便造型（老版本的默认皮肤） */
function drawPoop(ctx, fighter, {time, cape}) {
  drawCape(ctx, fighter, cape, time)
  drawPoopBody(ctx, fighter, '#d39a58', '#8f5f2e')
  drawFace(ctx, fighter)
  drawLimbs(ctx, fighter, time, LIMB)
}

/** 黄金便便：同一套动作，换成金色 */
function drawGold(ctx, fighter, {time, cape}) {
  drawCape(ctx, fighter, cape, time)
  drawPoopBody(ctx, fighter, '#fff0a8', '#e0a020')
  drawFace(ctx, fighter, {iris: '#fffdf0'})
  drawLimbs(ctx, fighter, time, '#b97f1e')
  const twinkle = (Math.sin(time / 160) + 1) / 2
  ctx.fillStyle = `rgba(255,255,255,${0.35 + twinkle * 0.45})`
  ctx.beginPath()
  ctx.arc(w * 0.18, -h * 0.6, w * 0.07, 0, Math.PI * 2)
  ctx.fill()
}

/** 圆滚滚：黄色胖乎乎的一团，绿眼睛、棕色手脚 */
function drawRound(ctx, fighter, {time, cape}) {
  const dir = fighter.facing
  drawCape(ctx, fighter, cape, time)
  const body = ctx.createLinearGradient(0, -h, 0, 0)
  body.addColorStop(0, '#ffe46b')
  body.addColorStop(1, '#f2a63a')
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.ellipse(0, -h * 0.33, w * 0.62, h * 0.35, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(dir * w * 0.05, -h * 0.68, w * 0.42, h * 0.28, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,244,205,.8)'
  ctx.beginPath()
  ctx.ellipse(dir * w * 0.08, -h * 0.32, w * 0.4, h * 0.25, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,.3)'
  ctx.beginPath()
  ctx.ellipse(-w * 0.24, -h * 0.72, w * 0.12, h * 0.06, -0.5, 0, Math.PI * 2)
  ctx.fill()
  drawFace(ctx, fighter, {eyeY: -h * 0.72, spread: 0.17, eyeR: 0.15, iris: '#8fb97f'})
  drawLimbs(ctx, fighter, time, '#8a6a3a')
}

/**
 * 红衣超人（默认皮肤，照 4399 版「大便超人」的形象画）：
 * 瘦长的紧身衣小人——同色脑袋、两只一大一小的白眼、咧嘴露齿、胸口一个白色 D。
 * 衣服颜色跟着角色走（房主红、客人蓝），这样两边分得清。
 */
function drawSuit(ctx, fighter, {time, cape, role}) {
  const dir = fighter.facing
  const suit = role === 'guest' ? '#2f7de0' : '#e8323c'
  const hurt = fighter.state === 'hit' || fighter.state === 'ko'
  const lying = fighter.state === 'lie'

  ctx.save()
  if (lying) {
    // 躺屎：整个人躺平，头朝后
    ctx.translate(0, -w * 0.35)
    ctx.rotate(-dir * Math.PI / 2)
    ctx.translate(0, w * 0.35)
  } else if (fighter.state === 'dash') {
    ctx.rotate(dir * 0.35)
  }
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = OUTLINE
  ctx.lineWidth = 0.55

  const limb = (x1, y1, x2, y2, width = 1.5) => {
    ctx.strokeStyle = OUTLINE
    ctx.lineWidth = width + 0.8
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    ctx.strokeStyle = suit
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  }
  const blob = (x, y, rx, ry, fill = suit) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  // 腿
  const step = fighter.state === 'walk' ? Math.sin(time / 70) * w * 0.16 : 0
  const tuck = fighter.state === 'jump' ? h * 0.06 : fighter.state === 'dodge' ? h * 0.14 : 0
  const wide = fighter.state === 'guard' ? w * 0.1 : 0 // 举盾时扎马步
  if (fighter.state === 'kick') {
    const r = reach(fighter, 'kick')
    limb(-dir * w * 0.12, -h * 0.3, -dir * w * 0.2, -tuck)
    limb(dir * w * 0.12, -h * 0.3, dir * w * r, -h * 0.2, 1.7)
    blob(dir * w * (r + 0.12), -h * 0.2, w * 0.2, w * 0.11)
  } else {
    limb(-dir * w * 0.12 - step, -h * 0.3, -dir * w * 0.2 - step - wide, -tuck)
    limb(dir * w * 0.12 + step, -h * 0.3, dir * w * 0.2 + step + wide, -tuck)
    blob(-dir * w * 0.22 - step - wide, -tuck + 0.4, w * 0.17, w * 0.09)
    blob(dir * w * 0.24 + step + wide, -tuck + 0.4, w * 0.17, w * 0.09)
  }

  // 上身：待机时轻轻起伏，走路时跟着步子一颠一颠
  const bob = fighter.state === 'idle' ? Math.sin(time / 300) * 0.35 : fighter.state === 'walk' ? Math.abs(Math.sin(time / 70)) * 0.4 : 0
  ctx.translate(0, -bob)

  // 身体 + 胸口的 D
  ctx.beginPath()
  ctx.moveTo(-w * 0.3, -h * 0.64)
  ctx.quadraticCurveTo(-w * 0.38, -h * 0.45, -w * 0.26, -h * 0.28)
  ctx.lineTo(w * 0.26, -h * 0.28)
  ctx.quadraticCurveTo(w * 0.38, -h * 0.45, w * 0.3, -h * 0.64)
  ctx.closePath()
  ctx.fillStyle = suit
  ctx.fill()
  ctx.stroke()
  // 身体侧面一条暗影，看起来有体积
  ctx.fillStyle = 'rgba(0,0,0,.16)'
  ctx.beginPath()
  ctx.moveTo(-dir * w * 0.3, -h * 0.64)
  ctx.quadraticCurveTo(-dir * w * 0.38, -h * 0.45, -dir * w * 0.26, -h * 0.28)
  ctx.lineTo(-dir * w * 0.1, -h * 0.28)
  ctx.quadraticCurveTo(-dir * w * 0.2, -h * 0.45, -dir * w * 0.16, -h * 0.64)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = `bold ${Math.round(h * 0.2)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('D', dir * w * 0.02, -h * 0.46)

  // 手臂
  const swing = fighter.state === 'combo' ? Math.sin(time / 55) : 0
  const stride = fighter.state === 'walk' ? Math.sin(time / 70) : 0
  if (fighter.state === 'punch' || fighter.state === 'smash') {
    const r = reach(fighter, fighter.state)
    limb(-dir * w * 0.28, -h * 0.6, -dir * w * 0.42, -h * 0.44)
    limb(dir * w * 0.28, -h * 0.6, dir * w * r, -h * (fighter.state === 'smash' ? 0.8 : 0.6), 1.7)
    blob(dir * w * (r + 0.14), -h * (fighter.state === 'smash' ? 0.8 : 0.6), w * 0.17, w * 0.15)
  } else if (fighter.state === 'cast' || fighter.state === 'dash') {
    limb(-dir * w * 0.28, -h * 0.6, -dir * w * 0.46, -h * 0.4)
    limb(dir * w * 0.28, -h * 0.6, dir * w * 0.8, -h * 0.66, 1.7)
    blob(dir * w * 0.9, -h * 0.67, w * 0.15, w * 0.14)
  } else if (fighter.state === 'combo') {
    limb(-dir * w * 0.28, -h * 0.6, dir * w * (0.5 + swing * 0.4), -h * 0.56, 1.6)
    limb(dir * w * 0.28, -h * 0.6, dir * w * (0.5 - swing * 0.4), -h * 0.62, 1.6)
    blob(dir * w * (0.6 + swing * 0.4), -h * 0.56, w * 0.15, w * 0.14)
    blob(dir * w * (0.6 - swing * 0.4), -h * 0.62, w * 0.15, w * 0.14)
  } else if (fighter.state === 'guard') {
    // 举盾：双臂一上一下挡在身前
    limb(-dir * w * 0.28, -h * 0.6, dir * w * 0.44, -h * 0.5, 1.6)
    limb(dir * w * 0.28, -h * 0.6, dir * w * 0.52, -h * 0.72, 1.6)
    blob(dir * w * 0.48, -h * 0.5, w * 0.15, w * 0.14)
    blob(dir * w * 0.56, -h * 0.74, w * 0.15, w * 0.14)
  } else if (fighter.state === 'dodge') {
    // 闪避：抱成一团
    limb(-dir * w * 0.28, -h * 0.6, -dir * w * 0.08, -h * 0.42, 1.6)
    limb(dir * w * 0.28, -h * 0.6, dir * w * 0.36, -h * 0.42, 1.6)
    blob(-dir * w * 0.06, -h * 0.4, w * 0.15, w * 0.14)
    blob(dir * w * 0.38, -h * 0.4, w * 0.15, w * 0.14)
  } else if (fighter.state === 'walk') {
    // 走路：两只手前后摆
    limb(-dir * w * 0.28, -h * 0.6, -dir * w * 0.32 + stride * w * 0.34, -h * 0.38, 1.5)
    limb(dir * w * 0.28, -h * 0.6, dir * w * 0.32 - stride * w * 0.34, -h * 0.38, 1.5)
    blob(-dir * w * 0.32 + stride * w * 0.34, -h * 0.36, w * 0.15, w * 0.14)
    blob(dir * w * 0.32 - stride * w * 0.34, -h * 0.36, w * 0.15, w * 0.14)
  } else {
    // 叉腰
    limb(-dir * w * 0.28, -h * 0.6, -dir * w * 0.5, -h * 0.48)
    limb(-dir * w * 0.5, -h * 0.48, -dir * w * 0.3, -h * 0.36)
    limb(dir * w * 0.28, -h * 0.6, dir * w * 0.5, -h * 0.48)
    limb(dir * w * 0.5, -h * 0.48, dir * w * 0.3, -h * 0.36)
  }

  // 头
  blob(0, -h * 0.8, w * 0.38, h * 0.17)
  // 头顶一点高光
  ctx.fillStyle = 'rgba(255,255,255,.28)'
  ctx.beginPath()
  ctx.ellipse(-dir * w * 0.12, -h * 0.9, w * 0.14, h * 0.035, -0.3, 0, Math.PI * 2)
  ctx.fill()
  // 一大一小的白眼
  const eyeY = -h * 0.83
  const eyes = [
    [dir * w * 0.02 - w * 0.13, w * 0.15],
    [dir * w * 0.02 + w * 0.15, w * 0.11]
  ]
  for (const [ex, er] of eyes) {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(ex, eyeY, er, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    if (hurt) {
      ctx.beginPath()
      ctx.moveTo(ex - er * 0.5, eyeY - er * 0.5)
      ctx.lineTo(ex + er * 0.5, eyeY + er * 0.5)
      ctx.moveTo(ex + er * 0.5, eyeY - er * 0.5)
      ctx.lineTo(ex - er * 0.5, eyeY + er * 0.5)
      ctx.stroke()
    } else {
      ctx.fillStyle = '#111111'
      ctx.beginPath()
      ctx.arc(ex + dir * er * 0.3, eyeY, er * 0.45, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  // 咧嘴：白牙一条
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(-w * 0.2, -h * 0.74)
  ctx.quadraticCurveTo(dir * w * 0.05, -h * 0.66, w * 0.24, -h * 0.75)
  ctx.quadraticCurveTo(dir * w * 0.05, -h * 0.71, -w * 0.2, -h * 0.74)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** 图片皮肤：把一张图按角色身高画出来；白底用正片叠底处理成透明 */
const images = new Map()
function loadImage(src) {
  if (images.has(src)) return images.get(src)
  const entry = {img: new Image(), ready: false}
  entry.img.onload = () => {
    entry.ready = true
  }
  entry.img.src = src
  images.set(src, entry)
  return entry
}

function imageDraw(src) {
  return (ctx, fighter) => {
    const entry = loadImage(src)
    if (!entry.ready) return false
    ctx.save()
    ctx.globalCompositeOperation = 'multiply'
    ctx.scale(fighter.facing, 1)
    ctx.drawImage(entry.img, -w * 0.95, -h * 1.02, w * 1.9, h * 1.02)
    ctx.restore()
    return true
  }
}

const RAW_SKINS = [
  {id: 'doodie', name: '红衣超人', draw: drawSuit},
  {id: 'poop', name: '便便造型', draw: drawPoop},
  {id: 'round', name: '圆滚滚', draw: drawRound},
  {id: 'gold', name: '黄金便便', draw: drawGold}
  // 加新皮肤：在上面照抄一行；想用图片就写 {id: 'xxx', name: '名字', image: 'assets/xxx.png'}
]

export const SKINS = RAW_SKINS.map((skin) => (skin.draw ? skin : {...skin, draw: imageDraw(skin.image)}))
export const DEFAULT_SKIN = SKINS[0].id

export function isSkinId(id) {
  return SKINS.some((skin) => skin.id === id)
}

/** 拿皮肤；不认识的 id 一律退回默认皮肤 */
export function skinById(id) {
  return SKINS.find((skin) => skin.id === id) || SKINS[0]
}
