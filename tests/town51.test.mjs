import test from 'node:test'
import assert from 'node:assert/strict'
import {mountPad} from '../js/core/townkit.js'

// 模拟指针捕获。拇指跨过左键甚至滑出区域时，事件仍发给最初按下的右键。
test('横版滑动换向不丢第二指，短按只采样一次，转屏后旧指针失效', t => {
  class Element extends EventTarget {
    children = []
    dataset = {}
    style = {setProperty() {}}
    classList = {toggle() {}, add() {}, remove() {}}
    getBoundingClientRect() {return {left:10,right:130,top:100,bottom:160,width:120}}
    append(...items) {this.children.push(...items)}
    setAttribute() {}
    setPointerCapture() {}
    remove() {}
    send(type,pointerId,clientX,clientY=130) {
      this.dispatchEvent(Object.assign(new Event('pointer'+type),{pointerId,clientX,clientY}))
    }
  }
  globalThis.Node = Element
  globalThis.document = Object.assign(new EventTarget(),{
    createElement:()=>new Element(),createElementNS:()=>new Element(),createTextNode:String
  })
  globalThis.window = Object.assign(new EventTarget(),{innerWidth:844,innerHeight:390})
  const container = new Element()
  const pad = mountPad(container,{left:'左',right:'右',jump:'跳',action:'互动'})
  t.after(()=>pad.destroy())
  const [directions,,actions] = container.children[0].children
  const right = directions.children[1], jump = actions.children[0]
  right.send('down',1,100)
  jump.send('down',2,410)
  right.send('move',1,40)
  assert.deepEqual(pad.consume(),{left:true,right:false,jump:true,action:false})
  right.send('move',1,40,75)
  assert.deepEqual(pad.consume(),{left:false,right:false,jump:true,action:false})
  right.send('move',1,102)
  assert.deepEqual(pad.consume(),{left:false,right:true,jump:true,action:false})
  window.innerWidth=390
  window.innerHeight=844
  window.dispatchEvent(new Event('resize'))
  right.send('move',1,40)
  assert.ok(!Object.values(pad.consume()).some(Boolean))
  jump.send('down',3,410)
  jump.send('up',3,410)
  assert.equal(pad.consume().jump,true)
  assert.equal(pad.consume().jump,false)
})
