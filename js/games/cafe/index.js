import {el} from '../../core/ui.js'
import {createHud,createCountdown,createLoop} from '../../core/gamekit.js'
import {createTurnInput} from '../../core/turn-input.js'
import {cook,createCafe,cookAction,TARGET,PERSONAL,DURATION,MENUS,recipe,stepFor,secondsLeft} from './logic.js'
import {food,kitchenView,receipt} from './view.js'
import {chef} from './bot.js'

export function createInitial(ctx) {
  const room=ctx.room()
  return createCafe(room.startedAt,room.variant,!!ctx.bot)
}
const update=(el,text)=>{if(el.textContent!==text) el.textContent=text}
export function mount(container,ctx) {
  let state=null, lane=ctx.isHost?0:1, lastTick=0, lastDraw=0, ended=false, changed=0
  const hud=createHud(ctx)
  const input=createTurnInput(ctx,'cafeact',(s,role,m)=>cook(s,role,m,ctx.now()))
  const canvas=el('canvas',{'aria-label':'海滨厨房，轻触甲或乙工作台切换订单'})
  const stage=el('div',{class:'stage resort-stage'},canvas)
  const countdown=createCountdown(ctx,stage)
  const menu=MENUS[ctx.room().variant] || MENUS[0]
  function select(i) {
    lane=i
    ctx.audio.play('paper')
    lastDraw=0
    render()
  }
  canvas.addEventListener('click',e=>select(e.clientX<canvas.getBoundingClientRect().left+canvas.clientWidth/2?0:1))
  const orders=[0,1].map(i=>el('button',{type:'button',class:'cafe-ticket',onclick:()=>select(i)},
    el('strong'),el('span'),el('small')))
  function move(op,id) {
    if (!state || state.winner || !ctx.live()) return
    input.submit(cookAction(state,lane,op,id))
  }
  const ingredients=menu.foods.map((title,i)=>{
    const icon=el('canvas',{width:72,height:64,'aria-hidden':'true'})
    food(icon.getContext('2d'),ctx.room().variant||0,i,36,32,62)
    return el('button',{type:'button',class:'cafe-food',dataset:{id:i},onclick:()=>move('take',i)},icon,title)
  })
  const ops=['prep','heat','plate','serve']
  const actions=ops.map((op,i)=>el('button',{type:'button',class:'cafe-op',dataset:{op},onclick:()=>move(op)},
    [menu.prep,menu.cook,'装盘','上菜'][i]))
  const guide=el('div',{class:'resort-guide','aria-live':'polite'})
  const goal=el('small',{class:'resort-goal',hidden:true})
  const controls=el('div',{class:'resort-control cafe-control'},el('div',{class:'cafe-tickets'},orders),el('div',{class:'resort-instructions'},guide,goal),
    el('div',{class:'cafe-shelf'},ingredients),el('div',{class:'cafe-actions'},actions))
  container.append(hud.node,el('div',{class:'resort-layout'},stage,controls))
  const scene=kitchenView(canvas,ctx)
  const bot=ctx.bot?chef(ctx,()=>state,()=>lane):null
  ctx.setBot(bot)
  function render() {
    if (!state) return
    const s=state
    const o=s.lanes[lane]
    const left=recipe(o)
    const op=stepFor(o)
    const item=menu.foods[o.item]
    const msg=op==='take'?'拿'+left.map(id=>menu.foods[id]).join('或'):
      {prep:menu.prep+item,heat:menu.cook+item,wait:menu.cook+'中…',plate:'把'+item+'装盘',serve:'好了，快上菜！'}[op]
    update(guide,(lane?'乙':'甲')+' · '+msg+(s.streak>=2&&!s.solo?'　连单 ×'+s.streak:''))
    orders.forEach((b,i)=>{
      const t=s.lanes[i],name=menu.dishes[t.dish]
      b.setAttribute('aria-pressed',String(i===lane))
      update(b.firstChild,(i?'乙':'甲')+' · '+name)
      update(b.children[1],t.plate.map(id=>'✓'+menu.foods[id]).concat(recipe(t).map(id=>menu.foods[id])).join(' + '))
    })
    actions.forEach(b=>{b.disabled=op!==b.dataset.op || !!s.winner})
    ingredients.forEach((b,i)=>{
      b.disabled=op!=='take' || !!s.winner
      b.classList.toggle('wanted',!b.disabled && left.includes(i))
    })
    goal.hidden=!s.solo
    if(s.solo) {
      goal.classList.toggle('fulfilled',s.contributed>=PERSONAL)
      update(goal,'参与 '+s.contributed+'/'+PERSONAL+' 单')
    }
    hud.setLabel(s.income+' / '+TARGET+' 贝币')
    hud.setRoleScores(s.score)
    hud.setPlayers()
  }
  function process(s) {
    if (s?.t!=='cafe' || s.start!==ctx.room().startedAt) return
    if (state && state.seq!==s.seq && s.event) {
      changed=performance.now()
      const {op,i}=s.event
      const sound={serve:'chime',prep:'chop',heat:'sizzle',plate:'glass',take:'wood',burn:'wrong',wrong:'wrong',late:'wrong',ding:'ready'}
      ctx.audio.play(sound[op])
      if (op==='serve'||op==='prep'||op==='burn'||op==='ding') {
        const r=canvas.getBoundingClientRect()
        ctx.fx.burst(r.left+r.width*(i?.75:.25),r.top+r.height*.76,
          op==='serve'||op==='ding'?'#ffca56':op==='prep'?'#78d968':'#bd5e32',op==='serve'?18:7,op==='serve'||op==='ding'?'star':'chip')
        ctx.haptics.buzz(op==='serve'?[10,35,14]:8)
      }
    }
    state=s
    lastDraw=0
    scene.update()
    render()
    if (s.winner && !ended && ctx.isHost) {
      ended=true
      ctx.endRound(s.winner,'营业结束 · 共 '+s.income+' 贝币，完成 '+(s.score.host+s.score.guest)+' 单'+(s.solo?' · 你参与 '+s.contributed+'/'+PERSONAL+' 单':''))
    }
  }
  let second=-1
  const loop=createLoop((dt,t)=>{
    countdown.update()
    if (!state) return
    const now=ctx.now()
    if (!lastDraw || t-lastDraw>=(ctx.fx.reduced?160:32)) {
      scene.draw(state,now,lane,t-changed)
      lastDraw=t
    }
    if (ctx.live() && !state.winner && ctx.isHost && t-lastTick>90) {
      lastTick=t
      input.submit({start:state.start,op:'clock'})
      bot?.update(now)
    }
    if (second===Math.floor(now/200)) return
    second=Math.floor(now/200)
    const secs=Math.min(180,Math.max(0,Math.ceil((state.start+DURATION-now)/1000)))
    hud.setTurn(Math.floor(secs/60)+'分'+String(secs%60).padStart(2,'0')+'秒',secs>15)
    orders.forEach((b,i)=>{
      const o=state.lanes[i], left=secondsLeft(o,now)
      const warn=o.phase==='ready' && o.until
      update(b.lastChild,warn?'快装盘 '+Math.max(0,Math.ceil((o.until-now)/1000))+'s':left+'s')
      b.classList.toggle('urgent',!!warn || left<=6)
    })
  })
  loop.start()
  return {onState:process,onAction:input.receive,
    postcard:()=>({canvas,caption:menu.name+' · 完成 '+(state.score.host+state.score.guest)+' 单 · '+state.income+' 贝币'}),
    review:()=>receipt(state),
    destroy() {
      input.destroy()
      scene.destroy()
      ctx.setBot(null)
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      container.replaceChildren()
    }}
}
