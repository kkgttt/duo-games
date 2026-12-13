import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCafe,cook,cafeTick,cookAction,stepFor,recipe,TARGET,DURATION} from '../js/games/cafe/logic.js'
import {chef} from '../js/games/cafe/bot.js'
import {makeLake,fish,lakeTick,lakeAction,GOAL,LIMIT} from '../js/games/lake/logic.js'
import {angler} from '../js/games/lake/bot.js'

test('人机食堂和限时垂钓，三档伙伴独自游戏都不满足个人挑战',()=>{
  let rich=0, full=0
  for(const level of ['easy','normal','hard']) for(let n=0;n<36;n++) {
    const start=n*1234567
    let c=createCafe(start,n%3,true), l=makeLake(start,1,[7,17,21][n%3],true),now
    const ctx={bot:{level},live:()=>true,botSend(channel,m){
      if(channel==='cafeact')c=cook(c,'guest',m,now)
      if(channel==='lakeact')l=fish(l,'guest',m,now)
    }}
    const cookBot=chef(ctx,()=>c,()=>0),lakeBot=angler(ctx,()=>l)
    for(now=start;now<=start+DURATION;now+=100){
      c=cafeTick(c,now)
      l=lakeTick(l,now)
      cookBot.update(now)
      lakeBot.update(now)
    }
    if(c.income>=TARGET)rich++
    if(l.landed>=GOAL)full++
    assert.equal(c.contributed,0)
    assert.equal(c.winner,'team-loss')
    assert.equal(l.score.host,0)
    assert.equal(l.winner,'team-loss')
  }
  // 排除“人机没做事”的假阳性。
  assert.ok(rich>0 && full>0)
})

function serve(s,now,assist) {
  for(let i=0;i<16;i++) {
    const o=s.lanes[0],op=stepFor(o)
    if(op==='wait'){s=cafeTick(s,o.until); now=o.until;continue}
    const action=cookAction(s,0,op,recipe(o)[0])
    const role=assist===op||assist==='all'?'host':'guest'
    s=cook(s,role,action,now+=100)
    assert.equal(cook(s,role,action,now),s)
    if(op==='serve')return s
  }
  assert.fail('出餐未完成')
}

test('个人贡献按已送达的整单计数，跨工位接力、重复点击和连单奖励各计一次',()=>{
  for(const op of ['take','prep','heat','plate','serve','all']){
    const s=serve(createCafe(0,0,true),0,op)
    assert.equal(s.contributed,1)
    assert.equal(s.tips,0)
    assert.equal(cafeTick({...s,income:TARGET},DURATION).winner,'team-loss')
    const t=serve(s,6000,'all')
    assert.equal(t.contributed,2)
    assert.equal(t.tips,5)
    assert.equal(cafeTick(t,DURATION).winner,'team-loss')
    assert.equal(cafeTick({...t,income:TARGET},DURATION).winner,'team-win')
  }
})

test('错误、损耗和过期不会保留未完成的贡献，双人食堂依旧按团队收入结算',()=>{
  const s=createCafe(0,0,true)
  const bad=cook(s,'host',cookAction(s,0,'take',3),20)
  assert.equal(serve(bad,50).contributed,0)
  let burn=s
  for(const op of ['take','prep','heat'])burn=cook(burn,'host',cookAction(burn,0,op,0),100)
  assert.equal(serve(cafeTick(burn,10000),10000).contributed,0)
  assert.equal(serve(cafeTick(burn,32001),32001).contributed,0)
  assert.equal(cafeTick({...createCafe(0,1),income:TARGET},DURATION).winner,'team-win')
})

test('限时人机要求个人至少两条，合作大鱼算一条，团队目标保留',()=>{
  const s=makeLake(0,1,8,true)
  const near={...s,landed:GOAL-1,score:{host:1,guest:GOAL-2},giant:{phase:'fight',id:24,key:1,at:0,until:30000,
    tension:.15,progress:.99,held:{host:true,guest:true}}}
  const landed=lakeTick(near,200)
  assert.equal(landed.landed,GOAL)
  assert.equal(landed.score.host,2)
  assert.equal(lakeTick(landed,LIMIT).winner,'team-win')
  assert.equal(lakeTick({...landed,landed:GOAL-1},LIMIT).winner,'team-loss')
  assert.equal(lakeTick({...landed,score:near.score},LIMIT).winner,'team-loss')
  assert.equal(lakeTick({...makeLake(0,1,8),landed:GOAL},LIMIT).winner,'team-win')
})

test('人机自由垂钓收竿不要求玩家钓到两条',()=>{
  let s={...makeLake(0,0,8,true),landed:1}
  for(const role of ['host','guest'])s=fish(s,role,lakeAction(s,role,'finish'),100)
  assert.equal(s.winner,'team-win')
})
