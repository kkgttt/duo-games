import {el,confirmDialog} from './ui.js'
import {GAMES,GAME_LIST} from '../games/registry.js'
import {boxArt} from './catalog.js'
import {glyph} from './portraits.js'
import {printTools,partyStrip} from './keepsakes.js'

const btn = (label,onclick,cls='',disabled=false) =>
  el('button',{class:'btn '+cls,type:'button',onclick,disabled},label)

function tripPrint(p,players,photos) {
  const {art,ready} = partyStrip(p,players,photos[p.id] || [])
  const tools = el('div')
  ready.then(()=>{ if (art.isConnected) tools.append(printTools(art,'三局小聚')) })
  return el('div',{class:'strip-preview'},art,tools)
}

export function gathering(s,st,photos) {
  const p = st.party
  const run = (action,id) => s.gather(action,id)
  if (!p) {
    if (!s.harbor || s.bot || st.phase !== 'lobby') return null
    return el('div',{class:'gather-intro'},
      btn([glyph('dice'),'三局小聚'],()=>run('join'),'gather-start'),
      el('small',null,'各选一款，再掷骰子选第三款。'),
      st.lastParty && el('details',{class:'old-strip',ontoggle:e=>{
        const details = e.currentTarget
        if (details.open && !details.querySelector('canvas')) details.append(tripPrint(st.lastParty,s.players(),photos))
      }},el('summary',null,'上次小聚')))
  }
  const mine = p.votes[s.isHost?'host':'guest']
  const theirs = p.votes[s.isHost?'guest':'host']
  const n = p.results.length
  const action = (name,value) => btn(mine?'已确认 · 取消':name,()=>run(mine?'cancel':value),'btn--primary btn--block',!s.harbor)
  const end = btn(p.stage==='offer'?'这次不玩':'结束小聚',async()=>{
    if (p.stage==='offer' || await confirmDialog('提前结束小聚？','双方都会退出小聚，已完成的结果会保留。',{okLabel:'结束小聚'})) {
      if (s.state?.party?.id === p.id && s.state.ticket === st.ticket) run('end')
    }
  },'btn--ghost')
  const panel = el('section',{class:'gather-panel',dataset:{stage:p.stage}},
    el('h2',null,glyph('dice'),p.stage==='done'?'小聚留影':'三局小聚'))
  if (p.stage === 'offer') {
    panel.append(el('p',null,mine?'邀请已送到，等朋友回应…':'朋友邀你玩三局，各选一款，再掷骰子定第三款。'),
      action('一起玩三局','join'))
    if (!mine) panel.append(end)
    return panel
  }
  if (p.stage !== 'active') panel.append(el('ol',{class:'trip-list'},[0,1,2].map(i=>{
    const game = GAMES[p.games[i]], result = p.results[i]
    return el('li',{class:result?'finished':i===n?'current':''},
      el('img',{src:boxArt(game?.id || 'random'),alt:''}),
      el('small',null,game?.name || ['房主挑','伙伴挑','掷骰子'][i]),
      result && el('b',null,({host:'房主胜',guest:'客人胜',draw:'平局','team-win':'一起完成','team-loss':'共同挑战'})[result.winner]))
  })))
  if (p.stage==='pick') {
    const turn = s.isHost ? !p.games.length : !!p.games.length
    panel.append(el('p',null,turn?'轮到你挑第'+(p.games.length+1)+'款':'朋友正在挑选…'))
    if (turn) panel.append(el('div',{class:'pick-drawer'},el('div',{class:'game-switch'},
      GAME_LIST.filter(item=>s.town || !item.town).map(item=>el('button',{type:'button',class:'chip',disabled:p.games.includes(item.id),
        onclick:()=>run('pick',item.id)},el('img',{src:boxArt(item.id),alt:''}),item.name)))))
  } else if (p.stage==='review') {
    panel.append(btn([glyph('dice'),'重掷第三款'],()=>run('roll')),action('确认这三款','confirm'))
  } else if (p.stage==='active') {
    panel.append(el('strong',null,'第 '+(n+1)+' / 3 局 · '+GAMES[st.game].name))
  } else if (p.stage==='break') {
    panel.append(action('继续 · '+GAMES[p.games[n]].name,'next'))
  } else if (p.stage==='done') {
    panel.append(tripPrint(p,s.players(),photos),btn('回到原桌',()=>run('close'),'btn--primary btn--block'))
    return panel
  }
  if (theirs && !mine) panel.append(el('small',null,'朋友已确认'))
  panel.append(end)
  return panel
}
