import {forecast, flight} from './logic.js'
import {botDriver, clamp} from '../jelly/common.js'

export function volleyBot(s, level) {
  if (s.pause || s.winner) return 0
  const p = s.players[1], b = s.ball
  const hard = level === 'hard', easy = level === 'easy'
  let x = 716, burst = 0
  if (!s.ready && (b.vx>0 || b.x>520 && b.vy>0)) {
    const delay = hard ? .32 : easy ? .1 : .21
    const t = flight(b.y,b.vy)
    const miss = Math.sin((s.rally*5+s.score.host+s.score.guest*2)*1.98+.5)
    x = clamp(forecast(b)-delay*b.vx + miss*(hard ? 18 : easy ? 135 : 77),523,900)
    if ((hard || !easy && miss<.45) && b.x>450 && b.y<171 && b.vy>0 && Math.abs(p.x-b.x)<114) {
      burst = t>.22 && p.grounded ? 4 : 8
    } else if (t<.26 && !easy && b.x>480) burst = 8
  }
  return (Math.abs(p.x-x)<16 ? 0 : p.x<x ? 2 : 1) | burst
}
export const createBot = ctx => botDriver(ctx,volleyBot)
