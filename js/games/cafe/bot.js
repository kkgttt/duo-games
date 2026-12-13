import {cookAction,recipe,stepFor} from './logic.js'

export function nextDish(s,playerLane) {
  const i=1-playerLane
  const order=s.lanes[i]
  const op=stepFor(order)
  return op==='wait' ? null : cookAction(s,i,op,recipe(order)[0])
}
export function chef(ctx,current,lane) {
  let due=0
  const wait={easy:2600,normal:1800,hard:1050}[ctx.bot.level] || 1800
  return {update(now) {
    if (!current() || !ctx.live() || now < due) return
    due=now+wait
    const m=nextDish(current(),lane())
    if (m) ctx.botSend('cafeact',m)
  }}
}
