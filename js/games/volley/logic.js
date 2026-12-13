import {award, base, clamp, direction, DT, emit, player, side, steer} from '../jelly/common.js'

export const COURTS = ['晴日海滩', '落日海湾', '星夜派对']
export const FLOOR = 344, NET = 201, R = 23, G = 828

export function createVolley(variant = 0, round = 1, first) {
  const s = base('volley',variant)
  s.target = variant === 1 ? 11 : 5
  // 房间比分结算后 round 会回到 1。新房间以首发席位为准，兼容旧版按局号初始化。
  s.server = first === 'guest' ? 1 : first === 'host' ? 0 : (round-1)%2
  serve(s)
  return s
}

function serve(s) {
  s.players = [player(0,192,FLOOR),player(1,768,FLOOR)]
  s.rally = 0
  s.ready = 48
  s.ball = {x:s.players[s.server].x, y:FLOOR-156, vx:0, vy:0, spin:0, angle:0, cool:0, last:-1}
  // 星夜的三种道具按比赛进度轮换，双方看到同一颗星星。
  s.power = s.variant === 2 ? 1+(s.score.host+s.score.guest)%3 : 0
  s.claim = 0
}

function shift(s, i, keys) {
  const p = s.players[i]
  const edges = steer(p,keys,p.grounded ? 68 : 36,368,p.grounded ? .66 : .88)
  p.face = side(i)
  if (p.jump && p.grounded) {
    p.jump = 0
    p.vy = -627
    p.squash = 1.12
    p.grounded = false
    emit(s,'jump',p.x,p.y)
  }
  if ((edges & 8) && !p.cooldown) {
    p.swing = 18
    p.cooldown = 34
    emit(s,'dash',p.x,p.y-64)
  }
  p.x = clamp(p.x + p.vx*DT, i ? 517 : 48, i ? 912 : 443)
  p.vy += 1400*DT
  p.y += p.vy*DT
  if (p.y >= FLOOR) {
    if (!p.grounded) {
      p.squash = .71
      emit(s,'land',p.x,FLOOR)
    }
    p.y = FLOOR
    p.grounded = true
    p.vy = 0
  }
}

// 意图控制落点，力度由触球高度和起跳时机决定。
function returnBall(s, i, keys) {
  const p = s.players[i], b = s.ball
  const dx = b.x-p.x, dy = b.y-(p.y-52)
  if ((i === 0) !== (b.x<480) || b.cool || dy>35 || (dy<0 && b.vy < -40)) return
  const reach = p.swing ? 88 : 70
  if (dx*dx+dy*dy>reach*reach) return
  const spike = p.swing && !p.grounded && b.y < NET-10
  const perfect = spike && p.swing>=10 && Math.abs(dx)<35
  const aim = direction(keys)
  const target = 480 + side(i)*208 + aim*118
  let vx = side(i)*clamp(366 + s.rally*12 + (p.swing ? 70 : 0), 345, 526)
  let distance = Math.abs(target-b.x)
  let t = Math.max(distance/Math.abs(vx), .85)
  if (spike) {
    vx = side(i)*(perfect ? 822 : 700)
    t = Math.max(distance/Math.abs(vx), .46)
  }
  let vy = (FLOOR-R-b.y)/t-G*t/2
  // 网口近身救球仍能向上托出，但没扣准的低平球会被球网挡回。
  if (!spike) {
    vy = Math.min(vy,-Math.sqrt(2*G*Math.max(0,b.y-114)))
    t = flight(b.y,vy)
    vx = clamp((target-b.x)/t,-539,539)
  }
  b.vx = vx
  b.vy = vy
  b.spin = (aim || side(i))*(spike ? 17 : 7)
  b.last = i
  b.cool = 13
  p.squash = .84
  p.swing = 0
  s.rally++
  emit(s,perfect ? 'perfect' : spike ? 'spike' : 'hit',b.x,b.y)
}

export function flight(y, vy) {
  return (-vy + Math.sqrt(Math.max(0,vy*vy + 2*G*(FLOOR-R-y)))) / G
}

export function forecast(b) {
  // 预测碰墙后的落点，仅用于脚印和预判；球网实际碰撞时再刷新。
  const span = 960-2*R
  const x = b.x + b.vx*flight(b.y,b.vy) - R
  const folded = (x%(2*span)+2*span)%(2*span)
  return R + (folded < span ? folded : 2*span-folded)
}

function collision(s, oldX, oldY) {
  const b = s.ball
  if (b.x < R || b.x > 960-R) {
    b.x = clamp(b.x,R,960-R)
    b.vx *= -.85
    b.spin *= -.82
    emit(s,'wall',b.x,b.y)
  }
  if (b.y<R) {
    b.y = R
    b.vy = Math.abs(b.vy)*.8
    emit(s,'wall',b.x,b.y)
  }
  if (Math.abs(b.x-480) < R+6 && b.y>NET-R) {
    if (oldY<=NET-R+2 && b.vy>0) {
      b.y = NET-R
      b.vy = -Math.max(120,b.vy*.63)
      b.vx = (b.vx>0 ? 1 : -1)*Math.max(167,Math.abs(b.vx)*.78)
    } else {
      const sign = oldX < 480 ? -1 : 1
      b.x = 480 + sign*(R+6)
      b.vx = sign*Math.max(124,Math.abs(b.vx)*.69)
    }
    b.spin *= -.54
    emit(s,'net',b.x,b.y)
  }
  if (s.power && s.rally && (b.x-480)**2 + (b.y-112)**2 < 58*58) {
    s.claim = s.power
    s.power = 0
    if (s.claim === 1) b.vx *= 1.42
    if (s.claim === 2) b.vy = Math.max(b.vy,0) + 216
    if (s.claim === 3) b.vx *= .56
    emit(s,'star',480,112)
  }
}

export function stepVolley(s, keys) {
  if (s.winner) return
  s.tick++
  if (s.pause) {
    if (--s.pause===0) serve(s)
    return
  }
  for (let i=0;i<2;i++) shift(s,i,keys[i])
  const b = s.ball
  if (s.ready) {
    if (--s.ready) return
    b.vx = side(s.server)*370
    b.vy = -412
    b.spin = side(s.server)*5
    b.last = s.server
    b.cool = 18
    emit(s,'serve',b.x,b.y)
  }
  if (b.cool) b.cool--
  const oldX = b.x, oldY = b.y
  b.vy += G*DT
  b.x += b.vx*DT
  b.y += b.vy*DT
  b.angle += b.spin*DT
  collision(s,oldX,oldY)
  for (let i=0;i<2;i++) returnBall(s,i,keys[i])
  if (b.y >= FLOOR-R) {
    b.y = FLOOR-R
    const scorer = b.x<480 ? 1 : 0
    s.server = 1-s.server
    award(s,scorer,s.target,b.x,FLOOR-4)
  }
}
