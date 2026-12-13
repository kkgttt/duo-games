import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createJelly, deck, stepJelly, jellyTimeout} from '../js/games/jelly/logic.js'
import {jellyBot} from '../js/games/jelly/bot.js'
import {mask, validInput} from '../js/games/jelly/common.js'
import {snapshot, restore, acceptFrame, predict, interpolate} from '../js/games/jelly/sync.js'
import {COURTS, FLOOR, NET, R, createVolley, stepVolley, forecast} from '../js/games/volley/logic.js'
import {volleyBot} from '../js/games/volley/bot.js'

function run(s, step, n, keys = [0,0]) {
  for (let i=0;i<n && !s.winner;i++) step(s,keys)
  return s
}
function challenge() {
  const s=createJelly()
  s.players[0].x=419
  s.players[1].x=529
  return s
}
test('软糖碰撞与抓投分开采样，松手投出，双方都可挣脱',()=>{
  const a=challenge()
  stepJelly(a,[10,0])
  run(a,stepJelly,2)
  assert.equal(a.event[1],'hit')
  assert.ok(a.players[1].vx>600)
  const b=run(challenge(),stepJelly,10,[10,0])
  assert.equal(b.grab,0)
  stepJelly(b,[0,0])
  assert.equal(b.grab,-1)
  assert.equal(b.event[1],'throw')
  for(const role of [0,1]) {
    const held=role ? [0,9] : [10,0]
    const c=run(challenge(),stepJelly,11,held)
    assert.equal(c.grab,role)
    stepJelly(c,role ? [4,9] : [10,8])
    assert.equal(c.grab,-1)
    assert.equal(c.event[1],'break')
  }
})

test('双方同帧冲撞时反向弹开，不因处理顺序偏向任何一方',()=>{
  const s=run(challenge(),stepJelly,3,[10,9])
  assert.equal(s.grab,-1)
  assert.equal(s.players[0].vx,-s.players[1].vx)
  assert.ok(s.players[0].vx<0)
})

test('软糖四地图有不同物理机制，共用三次出界胜负规则',()=>{
  const deckAt=(v,tick)=>deck({...createJelly(v),tick})
  assert.notEqual(deckAt(0,60).floor(100),deckAt(0,60).floor(800))
  assert.ok(deckAt(1,55).belt>0)
  assert.ok(deckAt(2,4200).edge>deckAt(2,0).edge)
  const spring=createJelly(3)
  Object.assign(spring.players[0],{x:155,y:335,grounded:false,vy:160})
  stepJelly(spring,[0,0])
  assert.ok(spring.players[0].vy < -600)
  for(let i=0;i<4;i++){
    const s=run(createJelly(i),stepJelly,900,[1,0])
    assert.equal(s.winner,'guest')
    assert.deepEqual(s.score,{host:0,guest:3})
    const t=s.tick
    stepJelly(s,[2,0])
    assert.equal(s.tick,t)
  }
})

test('同时落水不计分，90 秒同分结算，超时不会覆盖胜者',()=>{
  const s=createJelly()
  for(const p of s.players) Object.assign(p,{grounded:false,y:438,vy:300})
  stepJelly(s,[0,0])
  assert.equal(s.event[1],'tie')
  assert.deepEqual(s.score,{host:0,guest:0})
  s.tick=5399
  stepJelly(s,[0,0])
  assert.equal(s.winner,'draw')
  const b=createJelly()
  b.score.guest=2
  assert.equal(jellyTimeout(b),'guest')
  b.score.host=3
  assert.equal(jellyTimeout(b),'guest')
})

test('排球每分轮转发球，三种玩法在五分或十一分结算',()=>{
  for(let i=0;i<COURTS.length;i++) {
    const s=createVolley(i,2)
    assert.equal(s.server,1)
    run(s,stepVolley,130)
    assert.equal(s.score.guest,1)
    assert.equal(s.server,0)
    run(s,stepVolley,4200)
    assert.equal(s.winner,'guest')
    assert.equal(s.score.guest,i===1?11:5)
  }
})

test('排球过网球、拦网、顶线弹碰与落点预测都在合法范围',()=>{
  function sim(x,y,vx,vy){
    const s=createVolley()
    s.ready=0
    Object.assign(s.ball,{x,y,vx,vy})
    stepVolley(s,[0,0])
    return s
  }
  assert.ok(sim(451,NET+9,360,0).ball.vx<0)
  assert.ok(sim(444,NET-40,360,0).ball.vx>0)
  assert.ok(sim(479,NET-R-1,45,300).ball.vy<0)
  const wall=sim(R+3,95,-388,5)
  assert.ok(wall.ball.vx>0)
  for(const vx of [-2500,-1000,80,1500,3000]){
    const x=forecast({x:57,y:FLOOR-6*R,vx,vy:-520})
    assert.ok(x>=R && x<=960-R)
  }
})

test('排球起跳准确击球触发完美扣杀，原地接触正常托球',()=>{
  const s=createVolley()
  s.ready=0
  Object.assign(s.players[0],{y:198,swing:15,grounded:false})
  Object.assign(s.ball,{x:194,y:100,vy:45})
  stepVolley(s,[0,0])
  assert.equal(s.event[1],'perfect')
  assert.ok(s.ball.vx>800)
  const b=createVolley()
  b.ready=0
  Object.assign(b.ball,{x:192,y:252,vy:300})
  stepVolley(b,[0,0])
  assert.equal(b.event[1],'hit')
  assert.ok(b.ball.vy<0)
})
test('星夜道具快、坠、慢三种球路各触发一次',()=>{
  for(let i=1;i<=3;i++){
    const s=createVolley(2)
    s.rally=1
    s.ready=0
    s.power=i
    Object.assign(s.ball,{x:470,y:112,vx:333})
    stepVolley(s,[0,0])
    assert.equal(s.power,0)
    assert.equal(s.claim,i)
    if(i===1)assert.ok(s.ball.vx>410)
    if(i===2)assert.ok(s.ball.vy>200)
    if(i===3)assert.ok(s.ball.vx<245)
    const n=s.serial
    stepVolley(s,[0,0])
    assert.equal(s.serial,n)
  }
})
test('对战输入和快照按局号、时间和序号去重，无效包不能改动权威状态',()=>{
  const keys=mask({left:true,jump:true,action:true})
  assert.equal(keys,13)
  const frame=snapshot(createJelly())
  const packet={r:1,at:100,n:5,keys,frame}
  assert.ok(validInput(packet,1,100,4))
  for(const patch of [{r:2},{at:90},{n:4},{keys:17},{keys:1.5}]) assert.ok(!validInput({...packet,...patch},1,100,4))
  assert.ok(acceptFrame(packet,1,100,-1))
  assert.ok(!acceptFrame(packet,1,100,0))
  assert.ok(!acceptFrame(packet,1,101,-1))
  const s=createJelly()
  const old=JSON.stringify(s)
  assert.ok(!restore(s,{...frame,p:[[NaN],[3]]}))
  assert.ok(!restore(s,{...frame,grab:3}))
  assert.equal(JSON.stringify(s),old)
})

test('两种对战快照可恢复，预测最多七步，位置校准不过冲',()=>{
  for(const [create,step] of [[createVolley,stepVolley],[createJelly,stepJelly]]){
    const s=run(create(1),step,61,[0,4])
    const frame=JSON.parse(JSON.stringify(snapshot(s)))
    assert.ok(JSON.stringify(frame).length<512)
    const copy=create(1)
    assert.ok(restore(copy,frame))
    assert.equal(s.tick,copy.tick)
    assert.ok(Math.abs(s.players[1].y-copy.players[1].y)<.51)
    predict(copy,step,[2,0],4200)
    assert.equal(copy.tick,s.tick+7)
    const pos=interpolate({x:0,y:10},{x:70,y:20},16,true)
    assert.ok(pos.x>0 && pos.x<70 && pos.y>10 && pos.y<20)
  }
})
test('人机各档能在所有场地完成比赛，不生成越界按键',()=>{
  for(const [create,step,bot,maps] of [[createJelly,stepJelly,jellyBot,4],[createVolley,stepVolley,volleyBot,3]]){
    for(let v=0;v<maps;v++)for(const level of ['easy','normal','hard']){
      const s=create(v)
      while(!s.winner && s.tick<12000) {
        const k=bot(s,level)
        assert.ok(Number.isInteger(k) && k>=0 && k<16)
        step(s,[0,k])
      }
      assert.ok(s.winner)
    }
  }
})
