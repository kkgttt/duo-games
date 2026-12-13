import test from 'node:test'
import assert from 'node:assert/strict'
import {step,coast,createJourney,padBits,receive,snapshot,validInput} from '../js/games/tide/logic.js'
import {otterKeys} from '../js/games/tide/bot.js'
import {advice,checkCode,decipher,initial,newClues,sequenceSize,validCode} from '../js/games/beacon/logic.js'

function travel(level,zone,partner=true) {
  const s=createJourney(level,zone)
  const passed=[]
  for(let n=0;n<3000&&!s.win;n++) {
    const p=s.people[0]
    const mask=!s.lit[0]?10:s.open===42 ? (p.x>460&&p.x<490?6:2) : 0
    const events=step(s,[mask,partner?otterKeys(s):0])
    if(events.some(e=>e[0]==='checkpoint')) passed.push(s.zone)
  }
  return {s,passed}
}

test('潮汐六章的所有检查点可重新出发，水獭能独立完成潜水、推箱和跨越缺口',()=>{
  for(let level=0;level<6;level++) {
    for(let zone=0;zone<3;zone++) {
      const {s,passed}=travel(level,zone)
      assert.ok(s.win,'关卡 '+(level+1)+' 起点 '+zone)
      assert.deepEqual(passed,[1,2].filter(v=>v>zone))
      assert.deepEqual(step(s,[0,0]),[])
      assert.ok(s.shells<=1)
    }
  }
})
test('潮汐的双人机关不能由一个角色代替双方',()=>{
  for(let level=0;level<6;level++) {
    const {s}=travel(level,0,false)
    assert.equal(s.win,false)
    assert.equal(s.lit[1],false)
    assert.equal(s.open,0)
    const idle=createJourney(level,0)
    for(let i=0;i<450;i++) step(idle,[0,otterKeys(idle)])
    assert.equal(idle.lit[0],false)
    assert.equal(idle.open,0)
  }
})
test('潮汐落水可以由搭档救援，不重置已开启机关；无人救援则自行回岸',()=>{
  const s=createJourney(2,1)
  s.people[1].fall=45
  s.lit[0]=true
  const events=step(s,[8,0])
  assert.ok(events.some(e=>e[0]==='save'))
  assert.equal(s.people[1].fall,0)
  assert.equal(s.saves,1)
  assert.equal(s.lit[0],true)
  s.people[0].fall=5
  for(let i=0;i<5;i++) step(s,[0,0])
  assert.equal(s.people[0].x,55)
  assert.equal(s.zone,1)
})
test('六关各有一枚贝壳，重复进入拾取范围不重复计数',()=>{
  for(let level=0;level<6;level++){
    const s=createJourney(level,1)
    const c=coast(level,1)
    for(let j=0;j<2;j++) {
      Object.assign(s.people[0],{x:c.shellX,y:c.shell+30,vy:0})
      step(s,[0,0])
    }
    assert.equal(s.shells,1)
  }
})
test('潮汐拒绝上一局、上一检查点、重复及越权的输入，快照保持单调',()=>{
  const keys=padBits({left:false,right:true,jump:true,action:true})
  assert.equal(keys,14)
  const packet={r:531,z:1,n:24,k:keys}
  assert.equal(validInput(packet,531,1,23),true)
  for(const patch of [{r:530},{z:0},{n:23},{k:-1},{k:16},{k:1.7},{n:Infinity}]) {
    assert.equal(validInput({...packet,...patch},531,1,23),false)
  }
  const source=createJourney(3,1),target=createJourney(3,1)
  for(let i=0;i<60;i++) step(source,[10,10])
  const frame=snapshot(source,531,24)
  assert.ok(JSON.stringify(frame).length<=400)
  assert.ok(receive(target,frame,531))
  assert.deepEqual(snapshot(target,531,24),frame)
  assert.ok(!receive(target,frame,531))
  assert.ok(!receive(target,{...frame,n:100,p:[]},531))
  assert.ok(!receive(target,{...frame,n:101,z:0},531))
  assert.ok(!receive(target,{...frame,n:102,r:530},531))
})
test('灯塔密语六种变换符合谜面，特殊章节不能只照抄伙伴线索',()=>{
  const expected=[[0,1,2],[1,2,3],[2,3,0],[2,3,0],[1,3,1],[1,0,3,2]]
  for(let level=0;level<6;level++) {
    const code=[0,1,2,3].slice(0,sequenceSize(level))
    assert.deepEqual(decipher(level,code),expected[level])
    assert.equal(advice(level,3,code).includes('解作'),true)
    assert.equal(advice(level,2,Array(code.length).fill(null)).includes('请伙伴'),true)
    assert.equal(advice(level,3,Array(code.length).fill(null)).includes('还缺'),true)
  }
})
test('灯塔两边持有不同线索，全部章节随机生成后均可双人解锁，共享状态不含原始密码',()=>{
  for(let i=0;i<600;i++){
    const level=i%6
    const book=newClues(level,i<6?()=>0:Math.random)
    assert.notDeepEqual(book[0],book[1])
    let s=initial(level,777)
    const a={r:777,n:1,code:decipher(level,book[1])}
    const b={r:777,n:1,code:decipher(level,book[0])}
    s=checkCode(s,book,0,a)
    assert.deepEqual(s.solved,[true,false])
    assert.equal(s.winner,null)
    assert.equal(checkCode(s,book,0,a),s)
    s=checkCode(s,book,1,b)
    assert.equal(s.winner,'team-win')
    assert.ok(!('code' in s) && !('clue' in s) && !('book' in s))
    assert.equal(checkCode(s,book,1,{...b,n:2}),s)
  }
})
test('灯塔错误尝试只计一次，过期或非法输入不会进入本局',()=>{
  const s=initial(0,42),book=newClues(0,()=>0)
  const a={r:42,n:1,code:[0,0,0],hint:6}
  assert.ok(!validCode(Array(3),3))
  const t=checkCode(s,book,0,a)
  assert.equal(t.mistakes[0],1)
  assert.equal(t.hints[0],3)
  assert.equal(checkCode(t,book,0,a),t)
  for(const bad of [{r:41},{code:[0,0]},{code:[0,0,5]},{code:null},{code:['1',0,1]},{n:-1}]) {
    assert.equal(checkCode(s,book,1,{...a,...bad}),s)
  }
  assert.equal(checkCode(s,book,2,a),s)
})
