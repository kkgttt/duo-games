import {lakeAction,project} from './logic.js'

export function angler(ctx,current) {
  let due=0, serial=0
  const lag=({easy:590,normal:340,hard:190})[ctx.bot.level] || 340
  return {update(now) {
    const s=current()
    if (!s || now<due || !ctx.live() || s.winner) return
    const send=(op,value)=>ctx.botSend('lakeact',lakeAction(s,'guest',op,value,++serial))
    due=now+lag
    if (s.vote.host && !s.variant) return send('finish',true)
    const line=project(s.giant||s.guest,now)
    if (line.phase==='idle' && !s.calling) {
      due=now+900
      send('cast',true)
    } else if (line.phase==='bite') send('hold',true)
    else if (line.phase==='fight') {
      if (line.held.guest && line.tension>.72) send('hold',false)
      else if (!line.held.guest && line.tension<.37) send('hold',true)
    }
  }}
}
