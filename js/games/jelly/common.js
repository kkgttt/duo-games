// 两项运动共用 60 Hz 模拟。位置在脚底中心，坐标不受视口或缩放影响。
export const DT = 1 / 60
export const roles = ['host', 'guest']
export const clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a))
export const side = i => i ? -1 : 1
export const direction = k => Number(Boolean(k & 2)) - Number(Boolean(k & 1))
export const mask = keys => (keys.left ? 1 : 0) | (keys.right ? 2 : 0) | (keys.jump ? 4 : 0) | (keys.action ? 8 : 0)

export function player(i, x, y) {
  return {x, y, vx:0, vy:0, face:side(i), grounded:true, held:0, squash:1, lock:0, cooldown:0, swing:0, jump:0}
}

export function base(t, variant) {
  return {t, variant, tick:0, players:[], pause:0, score:{host:0, guest:0}, winner:null, event:null, serial:0}
}

export function emit(s, kind, x, y) {
  s.event = [++s.serial, kind, Math.round(x), Math.round(y)]
}

export function award(s, i, target, x, y) {
  if (s.winner || s.pause) return
  if (i >= 0) {
    const role = roles[i]
    if (++s.score[role] >= target) s.winner = role
  }
  s.pause = 67
  emit(s, i < 0 ? 'tie' : 'point', x, y)
}

export function steer(p, keys, accel, speed, damping) {
  const d = direction(keys)
  const edges = keys & ~p.held
  p.held = keys
  if (p.cooldown > 0) p.cooldown--
  if (p.swing > 0) p.swing--
  if (p.lock > 0) p.lock--
  p.squash += (1 - p.squash) * .2
  p.jump = edges & 4 ? 8 : Math.max(0, p.jump - 1)
  if (!p.lock) {
    if (d) {
      p.face = d
      // 脚底着地时先制动再折返，空中和冰面仍保留惯性。
      const impulse = d*p.vx<0 && p.grounded && damping<.9 ? accel*1.85 : accel
      p.vx += clamp(d*speed - p.vx, -impulse, impulse)
    } else p.vx *= damping
  } else p.vx *= .994
  return edges
}

// 局内序号与开始时间都须匹配，避免重赛后旧包落入新一局。
export function validInput(packet, round, start, last) {
  return packet && packet.r === round && packet.at === start &&
    Number.isSafeInteger(packet.n) && packet.n > last &&
    Number.isInteger(packet.keys) && packet.keys >= 0 && packet.keys <= 15
}

export function botDriver(ctx, think) {
  let tick = 0, last = 0, seq = 0
  const {round:r, startedAt:at} = ctx.room()
  return {
    update(s) {
      const keys = think(s, ctx.bot?.level || 'normal')
      if (keys !== last || ++tick >= 8) {
        ctx.botSend('sportin', {n:++seq, r, at, keys})
        tick = 0
        last = keys
      }
    },
    destroy() { last = 0 }
  }
}
