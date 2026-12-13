import {createCountdown,createLoop,createHud} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'
import {store} from '../../core/storage.js'
import {createTurnInput} from '../../core/turn-input.js'
import {lakeAction,fish,makeLake,project,recordCatch,LIMIT,GOAL,PERSONAL,WATER,FISH} from './logic.js'
import {lakeView,fishBook} from './view.js'
import {angler} from './bot.js'

export function createInitial(ctx) {
  const room=ctx.room()
  return makeLake(room.startedAt,room.party?1:room.variant,new Date(room.startedAt).getHours(),!!ctx.bot)
}
const update=(node,text)=>{if(node.textContent!==text) node.textContent=text}
function meter(name,cls) {
  const progress=el('i')
  const label=el('small',null,'0%')
  const node=el('div',{class:'lake-meter '+cls},name,el('div',null,progress),label)
  return {node,draw(amount) {
    const n=Math.max(0,Math.min(100,Math.round((amount||0)*100)))
    const transform='scaleX('+n/100+')'
    if (progress.style.transform!==transform) progress.style.transform=transform
    update(label,n+'%')
    node.classList.toggle('warning',cls==='tension' && n>=70)
  }}
}
export function mount(container,ctx) {
  let state=null,last=null,at=0,ended=false,serial=0,lastTick=0,lastDraw=0,holding=null
  const hud=createHud(ctx)
  const input=createTurnInput(ctx,'lakeact',(s,role,m)=>fish(s,role,m,ctx.now()))
  const canvas=el('canvas',{'aria-label':'月光湖畔 · 房主坐在左边，伙伴坐在右边'})
  const stage=el('div',{class:'stage resort-stage'},canvas)
  const countdown=createCountdown(ctx,stage)
  const who=ctx.role, other=ctx.isHost?'guest':'host'
  const line=()=>state?.giant||state?.[who]
  const held=m=>m?.phase==='fight' && m.held[who]
  const grip=el('button',{type:'button',class:'lake-grip'},'抛竿')
  const tension=meter('张力','tension'), progress=meter('收线','progress')
  const guide=el('div',{class:'resort-guide','aria-live':'polite'},'有鱼时按住收线，张力过高就松开')
  const offer=el('button',{type:'button',class:'lake-finish',hidden:true,onclick:()=>{
    if (state && !state.variant && ctx.live()) move('finish',!state.vote[who])
  }},'收竿')
  const atlas=el('button',{type:'button',class:'lake-atlas',onclick:()=>{
    release()
    const book=store.get('lakeFish') || {}
    ctx.audio.play('paper')
    ctx.modal({title:'鱼类图鉴 · '+Object.keys(book).length+' / 27',body:el('div',{class:'lake-book-scroll'},
      el('p',null,'记录自己的鱼获和合作大鱼。按房主所在时区，6 时晴日、16 时暮色、20 时星夜。图鉴开启期间垂钓继续。'),
      fishBook(book)),actions:[{label:'回到湖畔'}]})
  }},'鱼类图鉴')
  const tools=el('div',{class:'lake-tools'},atlas,offer)
  const goal=el('small',{class:'resort-goal',hidden:true})
  const controls=el('div',{class:'resort-control lake-control'},el('div',{class:'resort-instructions'},guide,goal),tension.node,progress.node,grip,tools)
  container.append(hud.node,el('div',{class:'resort-layout'},stage,controls))
  const scene=lakeView(canvas,ctx)
  const bot=ctx.bot?angler(ctx,()=>state):null
  ctx.setBot(bot)
  function move(op,b=true) {
    if (!state || state.winner || !ctx.live()) return
    input.submit(lakeAction(state,who,op,b,++serial))
  }
  function press(pointer) {
    const f=line()
    if (!ctx.live() || !f || holding!==null) return
    if (f.phase==='idle' && !state.calling) {
      move('cast')
    } else if (f.phase==='fight'||f.phase==='bite') {
      holding=pointer
      grip.classList.add('pull')
      move('hold')
      ctx.audio.play('reel')
    }
  }
  function release() {
    if (holding===null) return
    holding=null
    grip.classList.remove('pull')
    move('hold',false)
  }
  function releasePointer(e) { if (holding===e.pointerId) release() }
  grip.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0) return
    e.preventDefault()
    grip.setPointerCapture?.(e.pointerId)
    press(e.pointerId)
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture']) grip.addEventListener(name,releasePointer)
  grip.addEventListener('contextmenu',e=>e.preventDefault())
  function keyboard(e) {
    if (e.code!=='Space' && !(e.key==='Enter' && e.target===grip)) return
    if (e.type==='keyup') {
      if (holding==='key') release()
    } else if (!e.repeat && (e.target===grip || e.target===document.body || e.target===canvas)) {
      e.preventDefault()
      press('key')
    }
  }
  window.addEventListener('keydown',keyboard)
  window.addEventListener('keyup',keyboard)
  window.addEventListener('blur',release)
  document.addEventListener('visibilitychange',release)
  function process(next) {
    if (next?.t!=='lake' || next.start!==ctx.room().startedAt) return
    const old=state
    state=next
    lastDraw=0
    if (old && old.seq<state.seq) for(const event of state.events) if(event.seq>old.seq) {
      const mine=event.role===who||event.role==='giant'
      if (last?.what!=='land' || event.what==='land' || performance.now()-at>2400) {
        last=event
        at=performance.now()
      }
      ctx.audio.play(({cast:'splash',bite:'chime',giant:'start',land:'correct',escape:'splash'})[event.what])
      if (mine && ['bite','giant','land'].includes(event.what)) ctx.haptics.buzz([16,31,18])
      if (event.what==='land' && mine) {
        store.set('lakeFish',recordCatch(store.get('lakeFish'),event))
      }
      if (event.what==='land'||event.what==='cast') {
        const a=canvas.getBoundingClientRect()
        ctx.fx.burst(a.left+a.width*(event.role==='host'?.36:event.role==='guest'?.64:.5),a.top+a.height*.735,
          event.what==='land'?'#ffe686':'#aceaff',14,event.what==='land'?'star':'ripple')
      }
    }
    if (holding!==null && line().phase!=='fight' && line().phase!=='bite') {
      holding=null
      grip.classList.remove('pull')
    }
    offer.hidden=!!state.variant
    update(offer,state.vote[who]?'取消收竿':state.vote[other]?'同意收竿':ctx.bot?'结束垂钓':'提议收竿')
    goal.hidden=!state.solo
    if(state.solo) {
      goal.classList.toggle('fulfilled',state.score.host>=PERSONAL)
      update(goal,'我钓 '+state.score.host+'/'+PERSONAL+' 条')
    }
    scene.update()
    hud.setPlayers()
    hud.setRoleScores(state.score)
    if(next.winner && !ended && ctx.isHost) {
      ended=true
      ctx.endRound(next.winner,'共同钓起 '+next.landed+' 条'+(next.solo?' · 你钓 '+next.score.host+'/'+PERSONAL+' 条':'')+(next.record?' · 最大 '+FISH[next.record.id].name+' '+next.record.len+' cm':''))
    }
  }
  function guidance(f,t) {
    if (state.winner) return ['今日鱼篓已收好','垂钓结束']
    if (f.phase==='idle') {
      if (state.calling) return ['大鱼将至，等伙伴收线后一起来','等伙伴收线']
      if (last?.what==='escape' && t-at<2450) return ['鱼溜走了，再试一次吧','重新抛竿']
      return ['有鱼时按住收线，张力高了就松手','轻点抛竿']
    }
    if(f.phase==='cast') return ['看好浮漂，等鱼儿咬钩…','等鱼咬钩']
    if(f.phase==='bite') return ['浮漂沉了，快按住！','按住提竿']
    if (f.tension>.72) return ['鱼线要断了，先松开缓一缓','松手降张力']
    if (state.giant) return ['合作大鱼 · '+FISH[f.id].name,held(f)?f.held[other]?'稳住，一起收线':'等伙伴一起拉':'按住一起收线']
    return ['张力变红时松手，回落后再按住',held(f)?'正在收线…':'按住收线']
  }
  const loop=createLoop((dt,t)=>{
    countdown.update()
    if (!state) return
    const now=ctx.now()
    if (ctx.live() && ctx.isHost && !state.winner && t-lastTick>=72) {
      lastTick=t
      input.submit({op:'clock',start:state.start})
      bot?.update(now)
    }
    if (lastDraw && t-lastDraw<(document.documentElement.dataset.quality==='light'?50:30)) return
    lastDraw=t
    const f=project(line(),now)
    const secs=Math.min(180,Math.max(0,Math.ceil((state.start+LIMIT-now)/1000)))
    hud.setLabel(WATER[state.water]+(state.variant?' · '+secs+'s':' · 自由'))
    hud.setTurn(state.variant?state.landed+'/'+GOAL+' 条':'共 '+state.landed+' 条',!!state.giant || f.phase==='bite')
    tension.draw(f.tension)
    progress.draw(f.progress)
    const [tip,label]=guidance(f,t)
    update(guide,tip)
    update(grip,label)
    grip.classList.toggle('alert',f.phase==='bite'||f.tension>.72)
    grip.classList.toggle('waiting',f.phase==='cast'||(state.calling&&f.phase==='idle'))
    scene.draw(state,now,last,t-at)
  })
  loop.start()
  return {onAction:input.receive,onState:process,
    postcard:()=>({canvas,caption:WATER[state.water]+'湖畔 · 鱼获 '+state.landed+' 条'+(state.record?' · '+FISH[state.record.id].name+' '+state.record.len+' cm':'')}),
    review:()=>fishBook(state.bag.map((count,id)=>count?{count,max:state.longest[id]}:null)),
    destroy() {
      input.destroy()
      loop.destroy()
      countdown.destroy()
      scene.destroy()
      hud.destroy()
      ctx.setBot(null)
      window.removeEventListener('keydown',keyboard)
      window.removeEventListener('keyup',keyboard)
      window.removeEventListener('blur',release)
      document.removeEventListener('visibilitychange',release)
      container.replaceChildren()
    }}
}
