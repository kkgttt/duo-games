import {deck} from './logic.js'
import {botDriver} from './common.js'

export function jellyBot(s, level) {
  if (s.pause || s.winner) return 0
  const [a, b] = s.players
  const hard = level === 'hard'
  if (s.tick-s.born < (hard ? 29 : 70) && Math.abs(a.x-b.x)>125) return 0
  const dx = a.x - b.x, distance = Math.abs(dx)
  const toward = dx < 0 ? 1 : 2
  const edge = deck(s).edge
  if (s.grab === 0) return s.carry === (hard ? 8 : 21) ? 4 : 0
  if (s.grab === 1) {
    const right = b.x >= 480
    return (right ? 2 : 1) | (s.carry < 27 && Math.min(960-b.x,b.x)>edge+101 ? 8 : 0)
  }
  if (b.x < edge+41 || b.x > 919-edge) return (b.x<480 ? 2 : 1) | (b.grounded ? 0 : 4)
  if (a.swing && hard && b.grounded && distance<160) return toward | 4
  if (!b.cooldown && distance < (hard ? 183 : 150) && Math.abs(a.y-b.y)<77) return toward | 8
  if (b.swing && (hard || Math.floor(s.tick/60)%2)) return toward | 8
  return distance > 83 ? toward : 0
}
export const createBot = ctx => botDriver(ctx,jellyBot)
