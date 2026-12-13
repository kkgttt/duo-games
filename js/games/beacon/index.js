import {el} from '../../core/ui.js'
import {createLoop, createCountdown} from '../../core/gamekit.js'
import {CHAPTERS, initial, newClues, sequenceSize, validCode, checkCode, advice} from './logic.js'
import {tokenArt, engraving} from './view.js'

export function createInitial(ctx) {
  const room=ctx.room()
  return initial(room.coopLevel||0,room.startedAt)
}

export function mount(container,ctx) {
  const room=ctx.room(),level=room.coopLevel||0,r=room.startedAt
  const me=ctx.isHost?0:1
  const chapter=CHAPTERS[level],slots=sequenceSize(level)
  const book=ctx.isHost?newClues(level):null
  const entry=[],heard=Array(slots).fill(null),incoming=Array(slots).fill(0),sent=Array(slots).fill(false)
  let clue=book?.[0]||null, publicState=createInitial(ctx), seq=0, request=0
  let closed=false, unlocked=false, tier=0, pending=0,lastSync=-2000
  const canvas=el('canvas',{width:960,height:420,'aria-label':chapter.title+' · 双向信号锁'})
  const painter=engraving(canvas,level,me,ctx)
  const art=el('div',{class:'bc-art'},canvas)
  const num=el('span',{class:'bc-chapter'},'第 '+(level+1)+' 章')
  const desc=el('strong',null,chapter.recipe)
  const guide=el('button',{type:'button',class:'bc-guide',onclick:hint},'提示')
  const header=el('div',{class:'bc-head'},num,desc,guide)
  const clueRow=el('div',{class:'bc-clue'})
  const inbox=el('div',{class:'bc-inbox'})
  const status=el('div',{class:'bc-note',role:'status'})
  const input=el('div',{class:'bc-entry','aria-label':'我的组合'})
  const keys=el('div',{class:'bc-keys'})
  const erase=el('button',{type:'button',onclick:back,class:'bc-undo'},'退一格')
  const submit=el('button',{type:'button',class:'bc-submit',onclick:submitAnswer},'确认解锁')
  const controls=el('div',{class:'bc-controls'},erase,input,submit)
  const consoleBox=el('div',{class:'bc-console'},
    el('div',{class:'bc-paper'},el('strong',null,'发给伙伴'),clueRow),
    el('div',{class:'bc-paper bc-paper--sea'},el('strong',null,'伙伴来信'),inbox),
    status,keys,controls)
  const emblem=el('div',{class:'bc-route'},CHAPTERS.map((item,i)=>{
    const mark=el('canvas',{width:60,height:60,'aria-label':item.title})
    tokenArt(mark,i,i%4,i!==level)
    return el('span',{class:i===level?'current':i<level?'passed':''},mark)
  }))
  const story=el('div',{class:'bc-story'},el('strong',null,me?'航船领航员':'灯塔守望员'),
    el('span',null,me?'把船上的线索送给灯塔，等候回信。':'把塔上的线索发给小船，等候回信。'))
  const stage=el('div',{class:'stage bc-stage'},el('div',{class:'bc-panel'},emblem,header,art,consoleBox,story))
  container.append(stage)
  const countdown=createCountdown(ctx,stage)
  function flash(text,kind='') {
    status.textContent=text
    status.dataset.kind=kind
  }
  function icon(v,bright=false) {
    const token=el('canvas',{width:60,height:60,'aria-hidden':'true'})
    tokenArt(token,level,v,bright)
    return token
  }
  function button(v,fn,label) {
    return el('button',{type:'button',class:'bc-key',dataset:{v:String(v)},'aria-label':label+' '+chapter.names[v],onclick:fn},
      icon(v),el('span',null,chapter.names[v]))
  }
  function drawClue() {
    clueRow.textContent=''
    if(clue) {
      clue.forEach((v,i)=>clueRow.append(button(v,()=>signal(i),'发第 '+(i+1)+' 枚')))
      flash('互点金色信号发送线索，根据来信按下方按键。')
    } else flash('正在与灯塔核对航线…')
  }
  function drawInbox() {
    inbox.textContent=''
    heard.forEach(v=>inbox.append(el('span',{class:'bc-receipt'},icon(v,true),v==null?'·':chapter.names[v])))
  }
  function update() {
    const done=publicState.solved[me]
    const locked=!unlocked||done||!!pending
    erase.disabled=locked||!entry.length
    submit.disabled=locked||entry.length!==slots
    submit.textContent=done?'已解开':pending?'核对中':'确认解锁'
    for(const key of keys.children) key.disabled=locked||entry.length===slots
    input.textContent=''
    for(let i=0;i<slots;i++) input.append(el('span',null,entry[i]==null?'○':chapter.names[entry[i]]))
    painter.draw(performance.now(),entry,publicState.solved,true)
  }
  function type(v) {
    if(!ctx.live() || entry.length>=slots || pending || publicState.solved[me]) return
    entry.push(v)
    ctx.audio.play('glass')
    ctx.haptics.buzz(6)
    if(entry.length===slots) flash('组合已填好，确认后核对。')
    update()
  }
  function back() {
    if(!entry.length||pending||publicState.solved[me]) return
    entry.pop()
    ctx.audio.play('wood')
    update()
  }
  function hint() {
    if(!ctx.live() || closed) return
    tier=Math.min(3,tier+1)
    guide.textContent='提示 '+tier
    ctx.modal({title:'航海手记 · 提示 '+tier+'/3',body:el('p',null,advice(level,tier,heard)),actions:[{label:'知道了'}]})
  }
  function signal(i) {
    if(!ctx.live()||!clue||closed) return
    const v=clue[i]
    ctx.send('beaconcue',{kind:'signal',r,i,v,n:++request})
    const b=clueRow.children[i]
    b.classList.add('sent')
    sent[i]=true
    painter.signal(me,v)
    ctx.audio.play('glass')
    flash(sent.every(Boolean)?'信号已发齐，按上方规则解读蓝色来信。':'已发「'+chapter.names[v]+'」 · 还要发送 '+sent.filter(x=>!x).length+' 枚')
  }
  function receipt(i,v) {
    heard[i]=v
    painter.signal(1-me,v)
    drawInbox()
    if(!ctx.fx.reduced) inbox.children[i].animate?.([{transform:'scale(.8)'},{transform:'scale(1.12)'},{transform:'scale(1)'}],{duration:230})
    ctx.audio.play('chime')
    flash((publicState.solved[me]?'你已解开，别忘记给伙伴发信号。':heard.every(x=>x!=null)?'来信齐了，按上方规则换算。':'来信第 '+(i+1)+' 枚「'+chapter.names[v]+'」。'),'ok')
  }
  function sync(next) {
    if(closed || next?.t!=='beacon' || next.r!==r || next.level!==level || !Array.isArray(next.seq)) return
    const was=publicState
    if(next.seq.some((v,i)=>v<was.seq[i])) return
    publicState=next
    if(next.seq[me]>was.seq[me]) {
      pending=0
      if(next.solved[me]) {
        ctx.audio.play('chime')
        ctx.haptics.buzz(18)
        flash('你已解开！仍可给伙伴发信号。','ok')
      } else {
        entry.length=0
        ctx.audio.play('wood')
        flash('信号没有对上，检查来信的顺序，或点提示。','miss')
      }
    }
    if(next.winner && !was.winner) {
      flash('所有信号对上了，一起点亮了灯塔！','ok')
      ctx.fx.confetti(20)
    } else if(next.solved[1-me]&&!was.solved[1-me]) flash('伙伴已解开，轮到你了。','ok')
    if(next.solved[1-me] && !was.solved[1-me]) ctx.audio.play('glass')
    update()
  }
  // 房主只发布解题进度，不把任何一方的答案写入共享状态。
  let authority=publicState
  function verify(i,data) {
    if(!ctx.isHost||!ctx.live()||closed) return
    const next=checkCode(authority,book,i,data)
    if(next===authority) return
    authority=next
    sync(next)
    ctx.setState(next).then(()=>{
      if(next.winner && !closed && ctx.room()?.startedAt===r) {
        ctx.endRound('team-win',chapter.title+' · 双方解锁 · 校正 '+(next.mistakes[0]+next.mistakes[1])+' 次')
      }
    }).catch(()=>{})
  }
  function submitAnswer() {
    if(!ctx.live() || pending || entry.length!==slots || publicState.solved[me] || closed) return
    const packet={r,n:++seq,code:entry.slice(),hint:tier}
    if(ctx.isHost) verify(me,packet)
    else {
      pending=performance.now()
      update()
      ctx.send('beacondo',packet)
    }
  }
  for(let v=0;v<4;v++) keys.append(button(v,()=>type(v),'填入'))
  drawInbox()
  drawClue()
  update()
  const loop=createLoop((_,now)=>{
    countdown.update()
    if(unlocked!==ctx.live()) {
      unlocked=ctx.live()
      update()
    }
    if(!clue && !ctx.isHost && now-lastSync>1100) {
      lastSync=now
      ctx.send('beaconcue',{kind:'ask',r})
    }
    if(pending&&now-pending>5300) {
      pending=0
      flash('等待核对超时，可以重新确认。')
      update()
    }
    if(!ctx.fx.reduced) painter.draw(now,entry,publicState.solved)
  })
  loop.start()
  return {
    onState:sync,
    onAction(name,d,from) {
      if(!d || d.r!==r || closed || from!==ctx.otherId) return
      if(name==='beacondo' && ctx.isHost) verify(1,d)
      if(name!=='beaconcue') return
      if(ctx.isHost && d.kind==='ask') ctx.send('beaconcue',{kind:'reply',r,values:book[1]})
      if(!ctx.isHost && !clue && d.kind==='reply' && validCode(d.values,slots)) {
        clue=d.values.slice()
        drawClue()
        update()
      }
      if(d.kind==='signal' && Number.isSafeInteger(d.n)&&Number.isInteger(d.i)&&d.i>=0&&d.i<slots && d.n>incoming[d.i] &&
         Number.isInteger(d.v)&&d.v>=0&&d.v<4) {
        incoming[d.i]=d.n
        receipt(d.i,d.v)
      }
    },
    review() {
      const codeText=digits=>digits.map(n=>chapter.names[n]).join(' · ')
      return el('div',{class:'bc-journal'},
        el('strong',null,chapter.title+' · '+(me?'小船端':'灯塔端')),
        el('p',null,chapter.detail),el('b',null,'我发出的线索'),el('p',null,clue?codeText(clue):'未收到线索'),
        el('b',null,'我解开的信号'),el('p',null,codeText(entry)),
        el('small',null,'双方合计核对 '+(2+publicState.mistakes[0]+publicState.mistakes[1])+' 次'))
    },
    postcard() {
      painter.draw(1,entry,publicState.solved,true)
      return {canvas,caption:chapter.title+' · 一座塔，一艘船 · 航线已连通'}
    },
    destroy() {
      closed=true
      painter.destroy()
      loop.destroy()
      countdown.destroy()
      container.replaceChildren()
    }
  }
}
