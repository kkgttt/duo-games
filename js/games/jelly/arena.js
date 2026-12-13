import {createCountdown,createHud,createLoop,fitBox} from '../../core/gamekit.js'
import {mountPad} from '../../core/townkit.js'
import {el} from '../../core/ui.js'
import {mask,validInput,DT} from './common.js'
import {seasideFrame} from './scenery.js'
import {snapshot,restore,acceptFrame,predict,interpolate} from './sync.js'

const sounds = {
  dash:'cast', jump:'step', land:'step', spring:'bounce', grab:'bounce', throw:'spike',
  break:'glass', hit:'bounce', bump:'bounce', spike:'spike', perfect:'spike', serve:'hit',
  net:'wall',wall:'wall',star:'glass',point:'correct',tie:'splash'
}

export function arena(container, ctx, rules) {
  const room = ctx.room()
  const r = room.round, at = room.startedAt, my = ctx.isHost ? 0 : 1
  const sim = rules.create(room.variant || 0,r,room.first)
  const volley = sim.t === 'volley'
  const hud = createHud(ctx)
  const canvas = el('canvas', {width:960,height:480,'aria-label':volley ? '沙滩排球场' : '软糖擂台'})
  // 保留 2∶1 画面比例，避免属性高度在竖屏时把球场拉长。
  canvas.style.height='auto'
  const stage = el('div',{class:'stage sport-stage'},canvas)
  container.append(hud.node,stage)
  const countdown = createCountdown(ctx,stage)
  const pad = mountPad(container,{left:'左',right:'右',jump:'跳',action:volley?'扣球':'抓投'})
  const fit = fitBox(canvas,{ratio:.5,min:60,onResize:seasideFrame(stage,canvas,sim,rules.names[sim.variant])})
  const bot = ctx.bot ? rules.bot(ctx) : null
  if (bot) ctx.setBot(bot)
  const view = rules.view(canvas,ctx,sim)
  let ended = false, released = false, input = 0, pulse = 0, last = -1, seen = -1
  let prevKeys = -1, sequence = 0, sent = 0, ack = 0, lastPacketAt = 0, serial=0
  let acc = 0, secs = -1, score = null, previous = null, prevBall = null
  let paintMs=0
  let resultFrame = null, announcement = '', until = 0

  function elapsed() { return Math.max(0,ctx.now()-at) }
  function seconds() { return Math.max(0,90-Math.floor(elapsed()/1000)) }
  function update() {
    hud.setPlayers()
    hud.setRoleScores(score)
    hud.setTurn(volley ? my ? '右场' : '左场' : my ? '粉糖' : '蓝糖',true)
    hud.setLabel(volley ? '先得 '+sim.target+' 分' : '先得 3 分')
  }
  update()
  function notify(text,ms) {
    announcement = text
    until = performance.now()+ms
  }
  function event(e) {
    if (!Array.isArray(e) || e.length!==4 || !Number.isSafeInteger(e[0]) ||
        e[0]<=serial || typeof e[1]!=='string' || !Object.prototype.hasOwnProperty.call(sounds,e[1]) ||
        !Number.isFinite(e[2]) || !Number.isFinite(e[3])) return
    serial = e[0]
    const [,kind,x,y]=e
    const strong = ['perfect','spike','throw','hit','break','point'].includes(kind)
    if (kind!=='point') ctx.audio.play(sounds[kind])
    if (strong) ctx.haptics.buzz(kind==='point'?28:10)
    if (kind==='point' && !volley) ctx.audio.play('splash')
    if (kind==='perfect') notify('完美扣球！',630)
    if (kind==='break') notify('挣脱！',480)
    if (kind==='tie') notify('一起出界 · 重新就位',900)
    if (kind==='star') notify(['','流星加速','急速下坠','浮云慢球'][sim.claim] || '星星球',700)
    if (!ctx.fx.reduced) {
      view.impact(kind,x,y)
      const rect = canvas.getBoundingClientRect()
      ctx.fx.burst(rect.left+x*rect.width/960,rect.top+y*rect.height/480,
        strong ? '#ffdc63' : '#fff3d4', strong ? 12 : 4, strong ? 'star' : 'spark')
    }
  }
  function broadcast(frame) {
    if (!ctx.bot) ctx.send('sportout',{r,at,frame,when:ctx.now()})
  }
  function publish() {
    const frame = snapshot(sim)
    const winner=sim.winner
    if (winner) {
      ended=true
      resultFrame=frame
    }
    broadcast(frame)
    const next={t:sim.t,r,at,winner,score:{...sim.score},final:winner?frame:null}
    ctx.setState(next).then(()=>{
      if (!winner || released || ctx.room()?.startedAt!==at) return
      const line = (!volley && !seconds()?'时间到 · ':'') + sim.score.host+' : '+sim.score.guest
      return ctx.endRound(winner,line)
    }).catch(()=>{ if (!released) ctx.toast('连接中断，请回到原房间') })
  }

  function draw(dt) {
    const freeze=ended || sim.pause
    const players=sim.players.map((p,i) => ctx.isHost || freeze ? p : interpolate(previous?.[i],p,dt,i===my))
    previous=players
    const ball=sim.ball && (ctx.isHost || freeze ? sim.ball : interpolate(prevBall,sim.ball,dt,false))
    prevBall=ball
    let text = performance.now() < until ? announcement : ''
    if (!text && !ended && !sim.pause && ctx.live()) {
      if (sim.grab===1-my) text='快按跳挣脱！'
      else if (sim.grab===my) text=sim.carry>=28?'蓄满 · 松开投出！':'蓄力中 · 松开投出'
      else if (volley && sim.ready>0) text=sim.server===my?'我方发球':'准备接球'
      else if (elapsed()<3200) text=volley?'移动接球 · 跳起扣球':'点按冲撞 · 按住抓投'
    }
    view.draw({...sim,players,ball},text,dt)
  }

  const loop = createLoop(dt=>{
    countdown.update()
    if (!volley && !ended) {
      const now = seconds()
      if (now!==secs) {
        secs=now
        hud.setTimer(now+'s')
        hud.node.classList.toggle('arcade-final', now<=10)
      }
    }
    if (ctx.live() && !ended) {
      if (ctx.isHost && secs===0) {
        rules.timeout(sim)
        publish()
      }
      const local=mask(acc+dt>=DT*1000 ? pad.consume?.() || pad.keys : pad.keys)
      const clock=performance.now()
      if (acc+dt>=DT*1000 && !ctx.isHost && (prevKeys!==local || local && clock-sent>105)) {
        ctx.send('sportin',{r,at,n:++sequence,keys:local})
        sent=clock
        prevKeys=local
      }
      acc += dt
      while (acc>=DT*1000 && !ended) {
        acc -= DT*1000
        if (bot) bot.update(sim)
        if (ctx.isHost) {
          const before=sim.pause
          const remote=clock-ack>500 ? 0 : input
          rules.step(sim,[local,remote|pulse])
          pulse=0
          event(sim.event)
          if ((!before && sim.pause) || sim.winner) publish()
          else if (sim.tick%3===0 && !ctx.bot) broadcast(snapshot(sim))
        } else if (seen>=0 && !sim.pause && !sim.winner && clock-lastPacketAt<140) {
          rules.step(sim,[sim.players[0].held,local])
        }
      }
    }
    paintMs += dt
    const budget = 1000 / (document.documentElement.dataset.quality==='light' ? 30 : 60)
    if (paintMs+.25>=budget || !previous || ended) {
      draw(paintMs)
      paintMs = ended ? 0 : Math.max(0,paintMs-budget)%budget
    }
  })
  loop.start()

  return {
    onAction(name,data,from) {
      if (ended || released || from!==ctx.otherId || !ctx.live()) return
      if (name==='sportin' && ctx.isHost && validInput(data,r,at,last)) {
        last=data.n
        ack=performance.now()
        pulse |= data.keys & ~input & 12
        input=data.keys
      }
      if (name==='sportout' && !ctx.isHost && acceptFrame(data,r,at,seen) && restore(sim,data.frame)) {
        lastPacketAt=performance.now()
        seen=sim.tick
        sim.winner=null
        sim.score={...(score || {host:0,guest:0})}
        event(data.frame.e)
        if (Number.isFinite(data.when)) predict(sim,rules.step,[sim.players[0].held,mask(pad.keys)],ctx.now()-data.when)
      }
    },
    onState(next) {
      if (next?.t!==sim.t || next.r!==r || next.at!==at || !next.score) return
      if (score && (score.host!==next.score.host || score.guest!==next.score.guest)) {
        const own=next.score[ctx.role]>score[ctx.role]
        notify(own?'我方得分！':'对方得分',920)
        ctx.audio.play(own?'correct':'drop')
      }
      score={...next.score}
      if (next.winner) {
        resultFrame=next.final || resultFrame
        if (restore(sim,resultFrame)) event(resultFrame.e)
        sim.winner=next.winner
        ended=true
        draw(0)
      }
      update()
    },
    onPhase() { update() },
    postcard() {
      return {canvas,caption:rules.names[sim.variant]+' · 我 '+(score?.[ctx.role] || 0)+' : '+(score?.[my?'host':'guest'] || 0)+' 对方'}
    },
    destroy() {
      released=true
      loop.destroy()
      fit()
      countdown.destroy()
      pad.destroy()
      hud.destroy()
      bot?.destroy()
      if (bot) ctx.setBot(null)
      view.destroy()
      container.replaceChildren()
    }
  }
}
