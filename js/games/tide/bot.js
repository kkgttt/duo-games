import {coast} from './logic.js'

// 水獭只看自己一侧的机关和伙伴状态，救援优先，桥面完全升起才出发。
export function otterKeys(s) {
  const p=s.people[1]
  if(p.fall||s.win||s.fade) return 0
  const c=coast(s.level,s.zone)
  const target=s.open===42?869:s.lit[1]?369:c.otter
  const walk=p.x<target-5?2:p.x>target+5?1:0
  const need=!s.lit[1]&&(c.pool||c.crate)||s.people[0].fall
  const skip=s.open===42&&p.x>461&&p.x<507&&p.ground&&!p.hold&&s.level>=4
  return walk|(need?8:0)|(skip?4:0)
}

export function tideBot(ctx) {
  let last=-1,seq=0
  return {
    update(s) {
      const k=otterKeys(s)
      if(k!==last || s.tick%9===0) {
        last=k
        ctx.botSend('tidein',{k,n:++seq,r:ctx.room().startedAt,z:s.zone})
      }
    },
    destroy() { last=-1 }
  }
}
