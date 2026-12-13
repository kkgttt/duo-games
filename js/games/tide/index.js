import {createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {mountPad} from '../../core/townkit.js'
import {el} from '../../core/ui.js'
import {createJourney, step, snapshot, receive, validInput, hint, padBits, DT, NAMES} from './logic.js'
import {tideBot} from './bot.js'
import {makePainter, journeyMap, companionLog, routes} from './view.js'

export function createInitial(ctx) {
  const room=ctx.room()
  const s=createJourney(room.coopLevel,room.checkpoint,room.tideStats)
  return {t:'tide',level:s.level,frame:snapshot(s,room.startedAt,0)}
}

function copy(s) {
  return {...s,lit:s.lit.slice(),people:s.people.map(p=>({...p}))}
}

export function mount(container,ctx) {
  const room=ctx.room(),r=room.startedAt
  const me=ctx.isHost?0:1
  const s=createJourney(room.coopLevel,room.checkpoint,room.tideStats)
  const label=el('strong',null,NAMES[s.level])
  const role=el('span',{class:'tide-side'},me?'水獭 · 蓝':'狐狸 · 橙')
  const route=el('span',{class:'tide-route'})
  const status=el('div',{class:'tide-status',role:'status'},label,role,route)
  const text=el('div',{class:'tide-hint'})
  const canvas=el('canvas',{'aria-label':'森林海岸 · 两人点亮橙蓝机关，一同前往右岸'})
  const world=el('div',{class:'tide-film'},canvas)
  const stage=el('div',{class:'stage tide-stage'},world)
  const map=el('canvas',{class:'tide-map',width:720,height:218,'aria-label':'本关三段航线'})
  const roles=el('canvas',{class:'tide-team',width:720,height:168,'aria-label':'双方任务进度'})
  container.append(status,map,stage,roles,text)
  const pad=mountPad(container,{left:'左',right:'右',jump:'跳',action:me?'互动':'攀爬'})
  const painter=makePainter(canvas,ctx)
  const countdown=createCountdown(ctx,stage)
  const bot=ctx.bot?tideBot(ctx):null
  if(bot) ctx.setBot(bot)
  const resize=fitBox(world,{ratio:.5,onResize:()=>painter.resize()})
  let ended=false,closed=false,acc=0,seq=0,ack=-1,peerKeys=0,lastSent=-1,lastAt=-2000
  const shots=[]
  let taps=0,remoteTaps=0,chartsAt=-1000
  let peerAt=0,receivedAt=0,painted=copy(s),latest=copy(s),sentX=-1,previousHint='',previousTitle='',lastStep=-999
  function ui(model) {
    const msg=hint(model,me)
    if(msg!==previousHint) {
      previousHint=msg
      text.textContent=msg
    }
    const title=(model.zone+1)+' / 3 · 贝壳 '+model.shells+'/1'
    if(previousTitle!==title) {
      route.textContent=title
      previousTitle=title
    }
    if(sentX!==Math.round(model.people[me].x)) {
      sentX=Math.round(model.people[me].x)
      status.dataset.x=String(sentX)
    }
    if(status.dataset.zone!==String(model.zone)) status.dataset.zone=String(model.zone)
    if(status.dataset.lit!==String(+model.lit[me])) status.dataset.lit=String(+model.lit[me])
  }
  function effect(id,i) {
    painter.impact(s,id,i)
    if(id==='checkpoint') {
      ctx.audio.play('chime')
      ctx.haptics.buzz(16)
      return
    }
    if(id==='jump'||id==='land') {
      if(me===i) ctx.audio.play(id==='jump'?'bounce':'step')
      return
    }
    if(id==='bridge'||id==='meet'||id==='win') {
      ctx.audio.play('chime')
      return
    }
    const q=s.people[i]
    if(!q) return
    const splash=id==='splash'
    ctx.audio.play(splash?'splash':'glass')
    if(i===me) ctx.haptics.buzz(12)
    const box=canvas.getBoundingClientRect()
    ctx.fx.burst(box.left+box.width*q.x/960,box.top+box.height*(splash?421:Math.min(421,q.y-27))/480,
      splash?'#8afaff':'#ffdb77',splash?8:12,splash?'ripple':'star')
  }
  function consume(d) {
    if(ctx.isHost || ended || closed) return
    const prev=copy(s)
    if(!receive(s,d,r)) return
    if(s.zone!==prev.zone) {
      effect('checkpoint')
      painted=copy(s)
    }
    for(let i=0;i<2;i++) {
      if(s.zone===prev.zone && s.people[i].ground && !prev.people[i].ground && !prev.people[i].fall) effect('land',i)
      if(s.lit[i]&&!prev.lit[i]) effect('lit',i)
      if(s.people[i].fall&&!prev.people[i].fall) effect('splash',i)
    }
    if(s.open&&!prev.open) effect('bridge')
    if(s.shells>prev.shells) effect('shell',1)
    if(s.fade&&!prev.fade) effect('meet')
    latest=copy(s)
    receivedAt=performance.now()
    if(s.win) {
      ended=true
      painted=copy(s)
      painter.draw(s,performance.now(),me,true)
      ui(s)
    }
  }
  function anchor() {
    const frame=snapshot(s,r,ack)
    if(!s.win) ctx.checkpoint?.(s.zone,s.shells,s.saves)
    const final=s.win
    ctx.setState({t:'tide',level:s.level,frame,winner:final?'team-win':null}).then(()=>{
      if(final && !closed && ctx.room()?.startedAt===r) ctx.endRound('team-win',NAMES[s.level]+' · 贝壳 '+s.shells+'/1 · 救援 '+s.saves+' 次')
    }).catch(()=>{})
  }
  function guestDraw(dt,now,k) {
    if(k!==lastSent || (k && now-lastAt>100) || now-lastAt>480) {
      ctx.send('tidein',{r,z:s.zone,k,n:++seq})
      lastSent=k
      lastAt=now
    }
    const dtp=Math.min(.064,dt*.001)
    const host=s.people[0],a=painted.people[0],b=painted.people[1]
    const predict=Math.min(.078,Math.max(0,(now-receivedAt)*.001))
    const smooth=1-Math.exp(-dtp*23)
    const xp=host.x+host.vx*predict,yp=host.y+host.vy*predict
    const snap=Math.abs(xp-a.x)>82||Math.abs(yp-a.y)>100||s.fade||s.win
    // 客人先在本机走一步，再把预测结果拉回房主权威坐标。机关与结算只读快照。
    if(now-receivedAt<=180) {
      acc+=dt*.001
      while(acc>=DT) {
        step(latest,[0,k])
        acc-=DT
      }
    }
    painted=copy(s)
    const q=painted.people[1],p=latest.people[1]
    painted.people[0].x=snap?host.x:a.x+(xp-a.x)*smooth
    painted.people[0].y=snap?host.y:a.y+(yp-a.y)*smooth
    if(!s.win&&!s.fade&&Math.abs(q.x-p.x)<63&&Math.abs(q.y-p.y)<83&&!q.fall) {
      q.x=b.x+(p.x-b.x)*smooth
      q.y=b.y+(p.y-b.y)*smooth
      q.face=p.face
      q.vx=p.vx
    }
    return painted
  }
  const loop=createLoop((dt,now)=>{
    countdown.update()
    let show=s
    const k=padBits(pad.consume?.()||pad.keys)
    if(ctx.live()&&!ended) {
      if(ctx.isHost) {
        taps|=k
        acc+=dt*.001
        while(acc>=DT&&!ended) {
          acc-=DT
          if(bot) bot.update(s)
          else if(now-peerAt>500) peerKeys=0
          const ev=step(s,[k|taps,peerKeys|remoteTaps])
          taps=remoteTaps=0
          for(const [id,i] of ev) {
            effect(id,i)
            if(id==='win') ended=true
            if(id==='win'||id==='checkpoint') anchor()
          }
          if(!bot && (ev.length || s.tick%4===0)) ctx.send('tideout',snapshot(s,r,ack))
        }
      } else show=guestDraw(dt,now,k)
      const q=show.people[me]
      if(q.ground && Math.abs(q.vx)>60 && now-lastStep>315) {
        ctx.audio.play('step')
        lastStep=now
      }
    }
    ui(show)
    painter.draw(show,now,me,ended)
    if(show.fade && show.fade<22 && !shots[show.zone]) {
      painter.draw(show,now,me,true)
      const card=el('canvas',{width:560,height:280,'aria-label':routes[s.level][show.zone]})
      card.getContext('2d').drawImage(canvas,0,0,560,280)
      shots[show.zone]=card
    }
    if(now-chartsAt>100) {
      chartsAt=now
      const time=ctx.fx.reduced?0:now
      if(map.clientWidth) journeyMap(map,show,time)
      if(roles.clientWidth) companionLog(roles,show,me,time)
    }
  })
  ui(s)
  loop.start()
  return {
    onState(next) {
      if(next?.t==='tide') consume(next.frame)
    },
    onAction(name,d,from) {
      if(from!==ctx.otherId || closed || ended) return
      if(name==='tideout') consume(d)
      if(name==='tidein'&&ctx.isHost&&ctx.live()&&validInput(d,r,s.zone,ack)) {
        ack=d.n
        peerKeys=d.k
        remoteTaps|=d.k
        peerAt=performance.now()
      }
    },
    review() {
      return el('div',{class:'tide-journal'},el('strong',null,NAMES[s.level]+' · 隐藏贝壳 '+s.shells+'/1 · 救援 '+s.saves+' 次'),
        routes[s.level].map((name,i)=>el('div',null,el('b',null,'0'+(i+1)+'　'+name),shots[i]||el('small',null,'已在上次旅途中通过'))))
    },
    postcard() {
      painter.draw(s,performance.now(),me,true)
      return {canvas,caption:NAMES[s.level]+' · 贝壳 '+s.shells+'/1 · 救援 '+s.saves+' 次'}
    },
    destroy() {
      closed=true
      pad.destroy()
      loop.destroy()
      countdown.destroy()
      resize()
      painter.destroy()
      bot?.destroy()
      ctx.setBot?.(null)
      container.replaceChildren()
    }
  }
}
