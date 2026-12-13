import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MENUS,TARGET,createCafe,cook,cookAction,cafeTick,recipe,stepFor} from '../js/games/cafe/logic.js'
import {nextDish} from '../js/games/cafe/bot.js'
import {GOAL,makeLake,lakeTick,lakeAction,project,fish,FISH,recordCatch,phaseAt} from '../js/games/lake/logic.js'

test('三间厨房十八道菜能出餐，厨师可跨工位互相接力',()=>{
  const dishes=new Set()
  for (let v=0;v<3;v++) {
    let s=createCafe(100,v)
    let n=100
    for (let dish=0;dish<6;dish++) {
      const i=dish%2
      const name=MENUS[v].dishes[s.lanes[i].dish]
      dishes.add(name)
      for (let guard=0;guard<12;guard++) {
        const lane=s.lanes[i], op=stepFor(lane)
        if(op==='wait') {
          n+=1800
          s=cafeTick(s,n)
          continue
        }
        const m=cookAction(s,i,op,recipe(lane)[0])
        s=cook(s,op==='serve'?'guest':'host',m,n+=160)
        if(op==='serve') break
      }
    }
    assert.equal(s.score.guest,6)
    assert.equal(s.streak,6)
    assert.deepEqual(s.served,[1,1,1,1,1,1])
  }
  assert.equal(dishes.size,18)
})

test('工单版本防重，不同订单同时操作，错拿与可疑动作不会增加收入',()=>{
  const s=createCafe(0,0)
  const a=cookAction(s,0,'take',0), b=cookAction(s,1,'take',2)
  assert.equal(cook(s,'host',a,-1),s)
  const next=cook(s,'host',a,20)
  assert.equal(cook(next,'guest',a,30),next)
  assert.equal(cook(next,'guest',{...a,start:999},30),next)
  const both=cook(next,'guest',b,30)
  assert.deepEqual(both.lanes.map(l=>l.item),[0,2])
  assert.equal(cook(both,'guest',cookAction(both,1,'serve'),45),both)
  const wrong=cook(s,'guest',cookAction(s,0,'take',3),10)
  assert.equal(wrong.wrong,1)
  assert.equal(wrong.income,0)
  assert.equal(wrong.lanes[0].item,-1)
})

test('烧焦、超时、三分钟截单和房主判分',()=>{
  let s=createCafe(0,0)
  for(const op of ['take','prep','heat']) s=cook(s,'host',cookAction(s,0,op,0),0)
  assert.equal(stepFor(s.lanes[0]),'wait')
  assert.equal(cafeTick(s,1799),s)
  assert.equal(stepFor(cafeTick(s,1800).lanes[0]),'plate')
  assert.equal(cafeTick(s,10000).burns,1)
  assert.equal(cafeTick(s,32000).lost,2)
  assert.equal(cook(s,'guest',{start:0,op:'clock'},180000),s)
  const done=cook(s,'guest',cookAction(s,0,'plate'),180000)
  assert.equal(done.winner,'team-loss')
  assert.equal(cafeTick({...s,income:TARGET},180000).winner,'team-win')
  assert.equal(cafeTick(done,190000),done)
})

test('人机自动照看另一份订单，工作台切换后即刻补位',()=>{
  let s=createCafe(0,1)
  assert.equal(nextDish(s,0).i,1)
  assert.equal(nextDish(s,1).i,0)
  for(let n=1;n<30000;n+=1700) {
    s=cafeTick(s,n)
    const action=nextDish(s,0)
    if (action) s=cook(s,'guest',action,n)
  }
  assert.ok(s.score.guest>=1)
  assert.equal(s.lanes[0].rev,0)
})

test('分时鱼群和合作鱼图鉴共 27 种，日间、黄昏、星夜边界正确',()=>{
  assert.deepEqual([5,6,15,16,19,20].map(phaseAt),[2,0,0,1,1,2])
  const ids=new Set()
  for(const h of [7,17,22]) for(let n=10;n<300;n++) {
    const s=makeLake(n,0,h)
    const t=fish(s,'host',lakeAction(s,'host','cast'),n)
    ids.add(t.host.id)
    assert.equal(Math.floor(t.host.id/8),phaseAt(h))
  }
  assert.equal(ids.size,24)
  assert.equal(new Set(FISH.map(f=>f.name)).size,27)
  assert.equal(FISH.filter(f=>f.rare).length,3)
  const event={id:0,what:'land',len:43}
  const book=recordCatch(recordCatch(null,event),{...event,len:20})
  assert.deepEqual(book[0],{count:2,max:43})
})
function cast(s,r='host',now=0) {
  return fish(s,r,lakeAction(s,r,'cast'),now)
}
function hold(s,r,now,value=true) {
  return fish(s,r,lakeAction(s,r,'hold',value),now)
}
test('提竿前抢按无效，迟到、重复、过期、错局信号都无法重复钓鱼',()=>{
  const s=cast(makeLake(0,0,7))
  const t=s.host.bite
  assert.equal(hold(s,'host',t-1),s)
  const m=lakeAction(s,'host','hold')
  const hooked=fish(s,'host',m,t)
  assert.equal(hooked.host.phase,'fight')
  assert.equal(fish(hooked,'host',m,t+1),hooked)
  assert.equal(fish(hooked,'host',{...m,serial:m.serial+1,start:5},t+1),hooked)
  const late=fish(s,'host',m,s.host.until)
  assert.equal(late.host.phase,'idle')
  assert.equal(late.escapes,1)
  assert.equal(fish(late,'host',m,s.host.until+5),late)
  assert.equal(lakeTick(hooked,t+7200).escapes,1)
})
test('可变拉力按绝对时间积分，不依赖 30/60/120 Hz 渲染频率',()=>{
  const s=cast(makeLake(0,0,7))
  const t=s.host.bite
  const line=hold(s,'host',t).host
  const p=project(line,t+3000)
  for(const hz of [30,60,120]) {
    let f=line
    for(let n=0;n<=hz*3;n++)f=project(f,t+n*1000/hz)
    assert.ok(Math.abs(f.tension-p.tension)<1e-9)
    assert.ok(Math.abs(f.progress-p.progress)<1e-9)
  }
})
test('每四条触发合作访客，单人收线无进度，共同节奏成功，三种大鱼轮换',()=>{
  let s=makeLake(0,0,7), now=0
  for(let round=0;round<3;round++) {
    for(let i=0;i<4;i++) {
      s=cast(s,'host',now)
      const t=s.host.bite
      s=hold(s,'host',t)
      s=hold(s,'host',t+2700,false)
      s=hold(s,'host',t+4500)
      now=t+7400
      s=lakeTick(s,now)
      assert.equal(s.landed,round*5+i+1)
    }
    assert.equal(s.giant.id,24+round)
    s=hold(s,'host',now)
    now+=1600
    assert.equal(project(s.giant,now).progress,0)
    s=hold(s,'guest',now)
    for(let i=0;i<2;i++) {
      s=hold(s,'host',now+2800,false)
      s=hold(s,'host',now+4900)
      now+=4900
    }
    now+=3000
    s=lakeTick(s,now)
    assert.equal(s.giant,null)
    assert.equal(s.score.guest,round+1)
    assert.equal(s.bag[24+round],1)
    assert.equal(s.landed,(round+1)*5)
  }
  assert.ok(JSON.stringify(s).length<2400)
})
test('自由垂钓收竿须互相确认，限时模式按共同鱼获结算',()=>{
  const s=makeLake(0,0,23)
  const offer=fish(s,'guest',lakeAction(s,'guest','finish'),1000)
  assert.equal(offer.winner,null)
  const no=fish(offer,'guest',lakeAction(offer,'guest','finish',false),1100)
  assert.equal(no.vote.guest,false)
  const yes=fish(offer,'host',lakeAction(offer,'host','finish'),1200)
  assert.equal(yes.winner,'team-loss')
  const challenge=makeLake(0,1,18)
  assert.equal(fish(challenge,'guest',lakeAction(challenge,'guest','finish'),1000),challenge)
  assert.equal(lakeTick(challenge,180000).winner,'team-loss')
  assert.equal(lakeTick({...challenge,landed:GOAL},180000).winner,'team-win')
})
