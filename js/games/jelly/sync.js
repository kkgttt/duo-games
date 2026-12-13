import {clamp, DT} from './common.js'

// 不直接信任网络对象，仅接受本局定义的限长数组。
const person = p => [p.x,p.y,p.vx,p.vy,p.face,p.grounded?1:0,p.squash*100,p.swing,p.lock,p.cooldown,p.held,p.jump,p.grace || 0].map(Math.round)
export function snapshot(s) {
  const b=s.ball
  return {
    n:s.tick, p:s.players.map(person),
    e:s.event, pause:s.pause, grab:s.grab, carry:s.carry, slow:s.slow,
    b:b ? [b.x,b.y,b.vx,b.vy,b.angle*100,b.spin,b.cool,b.last,s.ready,s.power,s.claim,s.server,s.rally].map(Math.round) : null
  }
}

const vector = list => Array.isArray(list) && list.length === 13 && list.every(n=>Number.isSafeInteger(n) && Math.abs(n)<100000)

export function restore(s, frame) {
  if (!frame || !Number.isInteger(frame.n) || frame.n<0 || frame.n>1e8 ||
      !Number.isInteger(frame.pause) || frame.pause<0 || frame.pause>70 ||
      !Array.isArray(frame.p) || frame.p.length !== 2 || !frame.p.every(vector)) return false
  if (s.ball) {
    if (!vector(frame.b) || ![0,1].includes(frame.b[11])) return false
  } else if (![-1,0,1].includes(frame.grab) || !Number.isInteger(frame.carry) || !Number.isInteger(frame.slow)) return false
  s.tick=frame.n
  s.pause=frame.pause
  s.players.forEach((p,i)=>{
    const [x,y,vx,vy,face,grounded,scale,swing,lock,cooldown,held,jump,grace] = frame.p[i]
    Object.assign(p,{x,y,vx,vy,face,grounded:!!grounded,squash:clamp(scale/100,.5,1.5),swing,lock,cooldown,held,jump,grace})
  })
  if (s.ball) {
    const [x,y,vx,vy,angle,spin,cool,last,ready,power,claim,server,rally] = frame.b
    Object.assign(s.ball,{x,y,vx,vy,angle:angle/100,spin,cool,last})
    Object.assign(s,{ready,power,claim,server,rally})
  } else Object.assign(s,{grab:frame.grab,carry:frame.carry,slow:frame.slow})
  return true
}

export function acceptFrame(data, round, start, last) {
  return data?.r === round && data.at === start && data.frame?.n > last
}

// 快照只影响预测状态。独立绘制位置在几个显示帧内追上目标，不参与物理判定。
export function interpolate(old,p,ms,mine) {
  if (!old || Math.abs(p.x-old.x)+Math.abs(p.y-old.y)>156) return {...p}
  const k = 1 - Math.exp(-ms/(mine ? 14 : 36))
  return {...p,x:old.x+(p.x-old.x)*k,y:old.y+(p.y-old.y)*k}
}

export function predict(s, step, keys, lag) {
  const frames = Math.min(7,Math.max(0,Math.round(lag/(DT*1000))))
  for (let i=0;i<frames && !s.pause && !s.winner;i++) step(s,keys)
}
