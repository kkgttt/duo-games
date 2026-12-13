import test from 'node:test'
import assert from 'node:assert/strict'
import {createBook, BRUSHES} from '../js/games/drawguess/history.js'
import {touchPaddle, TABLE, createSim, step, setPaddle} from '../js/games/airhockey/logic.js'
import {landingPose, FLIGHT_MS, REPLAY_MS} from '../js/games/rings/view.js'
import {LEVELS, createState, litCells, sailingPath, applyTurn} from '../js/games/starbridge/logic.js'
import {nextBridgeMove} from '../js/games/starbridge/bot.js'

const pen = {serial:1,brush:BRUSHES[0],c:'#183e39',s:4,aspect:1,offset:0,p:[[0,0],[.1,.1]]}

test('画册多次分包只撤销一笔，重复指令无效，重做还原笔刷', () => {
  const book = createBook()
  const pull = msg => book.receive(msg,()=>{})
  assert.ok(pull({...pen,seq:1}))
  assert.ok(pull({...pen,seq:2,offset:1,p:[[.1,.1],[.5,.6]]}))
  assert.equal(book.visible[0].p.length,3)
  assert.equal(book.visible.length,1)
  assert.ok(pull({op:'undo',seq:3}))
  assert.equal(book.visible.length,0)
  assert.equal(pull({...pen,seq:1}),false)
  assert.ok(pull({op:'redo',seq:4}))
  assert.equal(book.visible[0].p.length,3)
  assert.equal(book.visible[0].brush,BRUSHES[0])
  assert.equal(pull({op:'undo',seq:4}),false)
})

test('误清画板也可以撤销，新增笔画丢弃先前的重做分支', () => {
  const book = createBook()
  for (const brush of BRUSHES) book.begin({...pen,brush})
  assert.equal(book.visible.length,3)
  assert.ok(book.edit('wipe'))
  assert.equal(book.visible.length,0)
  assert.ok(book.edit('undo'))
  assert.equal(book.visible.length,3)
  assert.ok(book.edit('redo'))
  assert.ok(book.edit('undo'))
  book.begin(pen)
  assert.equal(book.canRedo,false)
  book.reset()
  assert.equal(book.visible.length,0)
  assert.equal(book.canUndo,false)
})

test('拒绝非法笔刷、续写已完成笔画或越过偏移', () => {
  const book = createBook()
  const pull = msg=>book.receive(msg,()=>{})
  assert.equal(pull({...pen,brush:'未知',seq:1}),false)
  assert.ok(pull({...pen,seq:1}))
  assert.equal(pull({...pen,seq:2,offset:4}),false)
  assert.ok(pull({...pen,serial:2,seq:2}))
  assert.equal(pull({...pen,seq:3}),false)
  assert.equal(book.visible.length,2)
})

test('触摸时球拍避开指尖，守门和中线仍可达，两个视角对称', () => {
  assert.equal(touchPaddle('host',50,170,2).y,TABLE.h-TABLE.paddleR)
  assert.equal(touchPaddle('guest',50,0,2).y,TABLE.paddleR)
  assert.equal(touchPaddle('guest',50,85,2).y,85-TABLE.paddleR)
  const a=touchPaddle('host',50,120,3)
  const b=touchPaddle('guest',50,50,3)
  assert.equal(a.y,110)
  assert.equal(a.y+b.y,170)
})

test('横跨冰球的高速滑动命中一次，速度上限有效且不传送冰球', () => {
  const sim = createSim()
  sim.pause = 0
  sim.puck = {x:50,y:113,vx:0,vy:0}
  sim.paddles.host = {x:12,y:113,vx:0,vy:0}
  setPaddle(sim,'host',85,113)
  assert.deepEqual(step(sim),['hit'])
  assert.ok(sim.puck.vx>0 && sim.puck.vx<=TABLE.maxSpeed)
  assert.ok(sim.puck.x<54)
  assert.equal(step(sim).includes('hit'),false)
})

test('球拍与球心重合时可以分离，异常坐标不改变球拍位置', () => {
  const sim = createSim()
  sim.pause=0
  sim.puck = {x:50,y:148,vx:0,vy:0}
  setPaddle(sim,'host',NaN,0)
  assert.equal(sim.paddles.host.x,50)
  assert.ok(step(sim).includes('hit'))
  assert.ok(sim.puck.y < 148)
})

test('木环靶心减速与落地滚动保留投手原始落点和同步时刻', () => {
  for (const points of [0,1,2,3]) {
    const shot = {x:.3,y:.7,points}
    const middle = landingPose(shot,FLIGHT_MS/2,false)
    if (points===3) assert.ok(middle.x > .15)
    for (const time of [FLIGHT_MS,REPLAY_MS]) {
      const {x,y,lift} = landingPose(shot,time,false)
      assert.deepEqual([x,y,lift],[shot.x,shot.y,0])
    }
    const rebound=landingPose(shot,FLIGHT_MS+80,false)
    assert.notEqual(rebound.x,shot.x)
    assert.ok(rebound.lift>0)
    assert.equal(landingPose(shot,100,true).x,shot.x)
  }
})

test('九张海图通关后，小船从入口驶向灯塔，不绕入岔路', () => {
  for (const [level,map] of LEVELS.entries()) {
    let game = createState(level,1)
    assert.deepEqual(sailingPath(game,[]),[])
    while (!game.result) {
      const move = nextBridgeMove(game,'host') || nextBridgeMove(game,'guest')
      assert.ok(move)
      const next = applyTurn(game,map.cells[move.i].role,move)
      assert.notEqual(next,game)
      game = next
    }
    const route=[]
    litCells(game,route)
    const path=sailingPath(game,route)
    assert.equal(path[0],map.start)
    assert.equal(path[path.length-1],map.end)
    assert.equal(path.length,route[map.end].depth+1)
    path.forEach((i,j)=>assert.equal(route[i].depth,j))
  }
})
