import test from 'node:test'
import assert from 'node:assert/strict'
import {store} from '../js/core/storage.js'

const scenes = ['surf', 'fire', 'music', 'chime']

// 记录到达音频输出端的声源。每次导入独立上下文，测试结束后都走一次真实页面退出路径。
async function setup(t) {
  let ctx
  const queued = []
  const active = new Set()
  const param = () => ({
    setValueAtTime(value) { this.value = value },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {}
  })
  const node = () => ({
    frequency: param(), gain: param(), Q: param(),
    connect(to) { return to },
    disconnect() { active.delete(this) },
    start() {
      queued.push(this.frequency.value)
      active.add(this)
    },
    stop() {}
  })
  class AudioContext {
    constructor() {
      ctx = this
      this.state = 'running'
      this.currentTime = 0
      this.sampleRate = 8000
    }
    createBuffer(_, n) { return {getChannelData: () => new Float32Array(n)} }
    createGain() { return node() }
    createOscillator() { return node() }
    createBufferSource() { return node() }
    createBiquadFilter() { return node() }
    async suspend() { this.state = 'suspended' }
    async resume() { this.state = 'running' }
  }

  globalThis.window = new EventTarget()
  globalThis.document = new EventTarget()
  window.webkitAudioContext = AudioContext
  const old = store.get
  const settings = {sound: true}
  store.get = key => settings[key]
  t.after(() => {
    window.dispatchEvent(new Event('pagehide'))
    store.get = old
    delete globalThis.window
    delete globalThis.document
  })
  const {audio} = await import('../js/core/audio.js?' + encodeURIComponent(t.name))
  return {audio, queued, active, settings, context: () => ctx}
}

test('星桥七次接通的基音逐级升高，关音效不创建新的音源', async t => {
  const {audio, queued, settings} = await setup(t)
  audio.unlock()
  let last = 0
  for (let i = 0; i < 7; i++) {
    queued.length = 0
    audio.play('bridge' + i)
    assert.ok(queued[0] > last)
    last = queued[0]
  }
  queued.length = 0
  settings.sound = false
  audio.play('bridge0')
  assert.deepEqual(queued, [])
})

test('11 款游戏使用独立的胜负乐句，保留无游戏参数的结算音', async t => {
  const {audio, queued} = await setup(t)
  const songs = new Set()
  const ids = ['gomoku', 'reversi', 'dots', 'react', 'memory', 'snake', 'blockbattle', 'starbridge', 'rings', 'airhockey', 'drawguess']
  for (const id of [...ids, undefined]) {
    for (const name of ['win', 'lose']) {
      queued.length = 0
      audio.play(name, id)
      assert.ok(queued.length >= 3)
      songs.add(queued.join(','))
    }
  }
  assert.equal(songs.size, 24)
})

test('环境声与音效独立，切后台清理且前后台切换不叠播，iOS 中断后可恢复', async t => {
  const {audio, active, settings, context} = await setup(t)
  settings.sound = false
  audio.syncSurf()
  assert.equal(context(), undefined)
  audio.unlock()
  assert.equal(active.size, 0)
  for (const key of scenes) {
    settings[key] = true
    audio.syncSurf()
    assert.ok(active.size > 0)
    settings[key] = false
    audio.syncSurf()
    assert.equal(active.size, 0)
  }

  for (const key of scenes) settings[key] = true
  audio.syncSurf()
  const total = active.size
  audio.syncSurf()
  assert.equal(active.size, total)
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(active.size, 0)
  assert.equal(context().state, 'suspended')
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(active.size, total)
  context().state = 'interrupted'
  document.dispatchEvent(new Event('touchend'))
  assert.equal(context().state, 'running')
  window.dispatchEvent(new Event('pagehide'))
  assert.equal(active.size, 0)
  window.dispatchEvent(new Event('pageshow'))
  assert.equal(active.size, total)
})
