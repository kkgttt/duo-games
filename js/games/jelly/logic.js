import {award, base, clamp, DT, emit, player, side, steer} from './common.js'

export const JELLY_SCENES = ['摇晃轮船', '甜甜圈工厂', '融化冰川', '云端弹床']

// 满蓄与强制松手之间保留约 180 毫秒，以便双方看清提示并选择时机。
export const charge = age => clamp((age-4)/24,0,1)

// 运动、绘制、阴影和机器人都使用同一块平台。
export function deck(s) {
  const t = s.tick * DT
  const slope = s.variant === 0 ? .084 * Math.sin(1.68*t) : 0
  const edge = s.variant === 2 ? 75 + Math.min(159, t*2.5) : 86
  const middle = s.variant === 0 ? 328 + 11*Math.sin(t*2.7) : 336
  const belt = s.variant === 1 ? 115*Math.sin(t*1.3) : 0
  return {edge, slope, middle, belt, floor:x => middle + slope*(x-480)}
}

function spawn(s) {
  const d = deck(s)
  s.players = [0,1].map(i => {
    const x = 480 - side(i)*Math.min(156,(480-d.edge)*.58)
    return {...player(i, x, d.floor(x)), grace:5}
  })
  s.born = s.tick
  s.grab = -1
  s.carry = 0
  s.slow = 0
}

export function createJelly(variant = 0) {
  const s = base('jelly', variant)
  spawn(s)
  return s
}

export function jellyTimeout(s) {
  if (!s.winner) {
    const {host,guest} = s.score
    s.winner = host === guest ? 'draw' : host > guest ? 'host' : 'guest'
  }
  return s.winner
}

function knock(p, sign, force, up) {
  p.vx = force*sign
  p.vy = -up
  p.grounded = false
  p.grace = p.swing = p.jump = 0
  p.lock = 19
  p.squash = .72
}

function move(s, d, i, keys) {
  const p = s.players[i]
  const onIce = s.variant === 2
  const carrying = s.grab === i
  const speed = carrying ? 208 : 347
  const edges = steer(p, keys, onIce ? 18 : p.grounded ? 59 : 27, speed, onIce ? .967 : p.grounded ? .73 : .89)
  if (p.lock) p.jump = 0
  if (edges & 8 && !p.cooldown && !p.lock && !carrying) {
    p.swing = 13
    p.cooldown = 36
    p.squash = .81
    emit(s,'dash',p.x,p.y - 20)
  }
  if (p.swing) p.vx = p.face * (p.swing > 5 ? 594 : 402)
  if (p.grounded) p.grace = 5
  else if (p.grace) p.grace--
  if (p.jump && p.grace) {
    p.jump = p.grace = 0
    p.grounded = false
    p.vy = carrying ? -440 : -558
    p.squash = 1.17
    emit(s,'jump',p.x,p.y)
  }
  const prevY = p.y
  const grounded = p.grounded
  p.x += (p.vx + (grounded ? d.slope*900+d.belt : 0))*DT
  p.vy += 1430*DT
  p.y += p.vy*DT
  const floor = d.floor(p.x)
  p.grounded = p.x >= d.edge - 17 && p.x <= 977 - d.edge &&
    (grounded || (p.vy >= 0 && prevY <= floor+5 && p.y >= floor))
  if (!p.grounded) return
  if (!grounded) {
    p.squash = .68
    emit(s,'land',p.x,p.y)
    if (s.variant === 3 && Math.abs(p.x - 480) > 244) {
      p.grounded = false
      p.vy = -741
      p.y = floor
      emit(s,'spring',p.x,p.y)
      return
    }
  }
  p.y = floor
  p.vy = 0
}

function grapple(s, keys) {
  const i = s.grab, a = s.players[i], b = s.players[1-i]
  const flail = keys[1-i] & ~b.held & 12
  b.held = keys[1-i]
  b.x = a.x + a.face*16
  b.y = a.y - 82
  b.vx = a.vx
  b.vy = a.vy
  b.grounded = false
  const age = ++s.carry
  if (flail && age >= 5) {
    knock(b, a.face, 170, 395)
    knock(a, -a.face, 310, 220)
    s.grab = -1
    emit(s,'break',b.x,b.y)
  } else if (age >= 39 || (age >= 4 && !(keys[i]&8))) {
    const power=charge(age)
    knock(b, a.face, 602+132*power, 211+45*power)
    a.vx = -a.face*120
    a.cooldown = 26
    s.grab = -1
    s.slow = 7
    emit(s,'throw',b.x,b.y)
  }
}

function contact(s, keys) {
  const [a,b] = s.players
  const dx = b.x-a.x, dy = b.y-a.y
  const sign = dx < 0 ? -1 : 1
  if (Math.abs(dx)>88 || Math.abs(dy)>78) return
  const lunge = [a.swing && a.face === sign, b.swing && b.face === -sign]
  if (!!lunge[0] !== !!lunge[1]) {
    const i = lunge[0] ? 0 : 1
    const attacker = s.players[i], victim = s.players[1-i]
    if (keys[i]&8) {
      s.grab = i
      s.carry = 0
      attacker.swing = 0
      attacker.vx *= .18
      victim.lock = victim.swing = 0
      victim.held = keys[1-i]
      emit(s,'grab',victim.x,victim.y-40)
    } else {
      knock(victim, attacker.face, 756, 246)
      attacker.swing = 0
      attacker.vx = -attacker.face * 98
      s.slow = 7
      emit(s,'hit',victim.x,victim.y-35)
    }
    return
  }
  const overlap = 73 - Math.abs(dx)
  if (overlap <= 0) return
  a.x -= overlap*sign*.5
  b.x += overlap*sign*.5
  const relative = sign*(a.vx - b.vx)
  if (relative < 0) return
  if (relative > 580 || lunge[0] && lunge[1]) {
    knock(a,-sign,478,288)
    knock(b,sign,478,288)
    s.slow = 6
    emit(s,'hit', (a.x+b.x)*.5, Math.min(a.y,b.y)-35)
  } else {
    a.vx -= relative*.75*sign
    b.vx += relative*.75*sign
    if (relative>125) {
      a.squash = b.squash = .8
      emit(s,'bump',(a.x+b.x)*.5,(a.y+b.y)*.5-30)
    }
  }
}

export function stepJelly(s, keys) {
  if (s.winner) return
  s.tick++
  if (s.tick >= 5400) { jellyTimeout(s); return }
  if (s.pause) {
    if (--s.pause === 0) spawn(s)
    return
  }
  // 击飞时两端减速七帧，比赛钟照常走。
  if (s.slow && --s.slow % 2) return
  const d = deck(s)
  for (let i=0;i<2;i++) if (s.grab !== 1-i) move(s,d,i,keys[i])
  if (s.grab >= 0) grapple(s,keys)
  else contact(s,keys)
  const fallen = s.players.map(p => p.y>440 || p.x< -28 || p.x>988)
  if (fallen[0] || fallen[1]) {
    const i = fallen[0] ? 0 : 1
    const p = s.players[i]
    award(s, fallen[0] && fallen[1] ? -1 : 1-i, 3, clamp(p.x,30,930), Math.min(p.y-35,418))
  }
}
