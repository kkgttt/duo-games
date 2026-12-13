import test from 'node:test'
import assert from 'node:assert/strict'
import {createJourney,coast,step,snapshot,receive} from '../js/games/tide/logic.js'
import {createVolley,stepVolley} from '../js/games/volley/logic.js'
import {createJelly,stepJelly,charge} from '../js/games/jelly/logic.js'
import {snapshot as matchFrame,restore} from '../js/games/jelly/sync.js'

test('潮汐六章在拾贝与救援后越过检查点，回房首帧与两端统计一致',()=>{
  for(let level=0;level<6;level++) {
    const s=createJourney(level,1,{shells:0,saves:1})
    const spot=coast(level,1)
    Object.assign(s.people[0],{x:spot.shellX,y:spot.shell+33,ground:false})
    s.people[1].fall=10
    step(s,[8,0])
    assert.equal(s.shells,1)
    assert.equal(s.saves,2)
    s.fade=1
    assert.deepEqual(step(s,[0,0]),[['checkpoint']])
    assert.equal(s.zone,2)
    const resumed=createJourney(s.level,s.zone,{shells:s.shells,saves:s.saves})
    const guest=createJourney(s.level,s.zone)
    step(resumed,[0,0])
    assert.ok(receive(guest,snapshot(resumed,970,1),970))
    for(const model of [s,resumed,guest]){
      assert.equal(model.shells,1)
      assert.equal(model.saves,2)
      assert.ok(model.found)
    }
  }
})

test('旧存档和新章节不重复带入上一关统计，不能预领第二段贝壳',()=>{
  const stats={shells:1,saves:2}
  for(const s of [createJourney(4,2),createJourney(1,0,stats),createJourney(1,3,stats),
    createJourney(2,2,{shells:9,saves:-6}),createJourney(-3,2,stats)]) {
    assert.deepEqual([s.shells,s.saves],[0,0])
  }
  assert.equal(createJourney(5,1,stats).shells,0)
})

test('排球连续三场按房间席位交替首发，局内每分仍轮换，兼容旧局号',()=>{
  assert.equal(createVolley(0,2).server,1)
  for(const variant of [0,1,2]) {
    for(const [idx,first] of ['host','guest','host'].entries()){
      const s=createVolley(variant,1,first)
      const peer=createVolley(variant,1)
      assert.equal(s.server,idx%2)
      assert.ok(restore(peer,matchFrame(s)))
      assert.equal(peer.server,s.server)
      assert.equal(peer.ball.x,peer.players[s.server].x)
      for(let i=0;i<600 && !s.pause;i++) stepVolley(s,[0,0])
      assert.ok(s.pause)
      assert.equal(s.server,1-idx%2)
    }
  }
})

test('软糖抓投蓄力分阶段增强，满蓄后自动投出，双方都可使用',()=>{
  assert.deepEqual([0,4,16,28,39].map(charge),[0,0,.5,1,1])
  for(const i of [0,1]) {
    const forces=[4,16,28,39].map(age=>{
      const s=createJelly()
      s.grab=i
      s.carry=age-1
      const keys=[0,0]
      if(age===39) keys[i]=8
      stepJelly(s,keys)
      assert.equal(s.grab,-1)
      assert.equal(s.event[1],'throw')
      return Math.abs(s.players[1-i].vx)
    })
    assert.ok(forces[0]<forces[1] && forces[1]<forces[2])
    assert.equal(forces[2],forces[3])
  }
})

test('软糖落地方向反转四步内完成制动，冰面仍保留滑行惯性',()=>{
  for(const variant of [0,1,2,3]){
    const s=createJelly(variant)
    s.players[0].vx=347
    for(let k=0;k<4;k++) stepJelly(s,[1,0])
    assert.equal(s.players[0].vx<0,variant!==2)
  }
})
