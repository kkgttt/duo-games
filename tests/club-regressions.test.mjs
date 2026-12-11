import test from 'node:test'
import assert from 'node:assert/strict'
import {GAMES, playableInMode} from '../js/games/registry.js'
import {createHud, fitBox} from '../js/core/gamekit.js'

test('切换模式后按当前选择判断能否练习', () => {
  assert.equal(playableInMode(GAMES.drawguess, 'duo'), true)
  assert.equal(playableInMode(GAMES.drawguess, 'solo'), false)
  assert.equal(playableInMode(GAMES.drawguess, 'duo'), true)
  assert.equal(playableInMode(GAMES.gomoku, 'solo'), true)
})

test('信息条按本人的角色映射分数', () => {
  class Element {
    constructor() {
      this.children = []
      this.classList = {toggle() {}}
    }
    append(child) {
      this.children.push(child)
    }
    setAttribute() {}
  }
  globalThis.Node = Element
  globalThis.document = {createElement: () => new Element(), createTextNode: () => new Element()}
  try {
    for (const role of ['host', 'guest']) {
      const hud = createHud({role})
      hud.setRoleScores({host: 1, guest: 0})
      assert.equal(hud.node.children[0].children[2].textContent, role === 'host' ? '1' : '0')
      assert.equal(hud.node.children[2].children[0].textContent, role === 'host' ? '0' : '1')
    }
  } finally {
    delete globalThis.Node
    delete globalThis.document
  }
})

test('棋盘持续跟随两次转屏，到卸载才解除监听', () => {
  globalThis.window = new EventTarget()
  const stage = {clientWidth: 360, clientHeight: 420}
  const board = {style: {}, parentElement: stage}
  const sizes = []
  try {
    const stop = fitBox(board, {onResize: () => sizes.push(board.style.width)})
    stage.clientHeight = 205
    window.dispatchEvent(new Event('resize'))
    stage.clientHeight = 420
    window.dispatchEvent(new Event('resize'))
    stop()
    window.dispatchEvent(new Event('resize'))
    assert.deepEqual(sizes, ['360px', '205px', '360px'])
  } finally {
    delete globalThis.window
  }
})
