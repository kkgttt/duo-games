import test from 'node:test'
import assert from 'node:assert/strict'
import {capacity, sample} from '../js/core/fx.js'

test('30、60、120 Hz 下纸屑在同一时间的位置与旋转一致', () => {
  const p = {born: 0, x: 7, y: 200, vx: 120, vy: -150, g: 200, rot: 1, vr: 4, life: 1000}
  for (const rate of [30, 60, 120]) {
    let at
    for (let frame = 0; frame <= rate / 2; frame++) at = sample(p, frame * 1000 / rate)
    assert.deepEqual(at, {x: 67, y: 150, spin: 3, age: 0.5})
    assert.equal(sample(p, 1000).age, 1)
  }
})

test('粒子总量上限、慢帧降级、后台与减少动态效果清理', async t => {
  const events = {}
  let next = null
  let count = 0
  const ctx = new Proxy({save() { count++ }}, {get: (obj, key) => obj[key] ?? (() => {})})
  const mock = {
    window: {innerWidth: 390, innerHeight: 844, addEventListener() {}},
    document: {getElementById: () => ({getContext: () => ctx}), addEventListener: (k, v) => { events[k] = v }},
    requestAnimationFrame(fn) { next = fn; return 1 },
    cancelAnimationFrame() { next = null }
  }
  for (const [key, value] of Object.entries(mock)) {
    globalThis[key] = value
    t.after(() => { delete globalThis[key] })
  }
  const {fx} = await import('../js/core/fx.js?integration')
  const {store} = await import('../js/core/storage.js')
  function frame(time) {
    count = 0
    const tick = next
    next = null
    tick(time)
    return count
  }
  for (const kind of ['ripple','paper','star','spark','wood','ink']) fx.burst(0, 0, 'red', 3, kind)
  fx.confetti(90)
  const now = performance.now()
  assert.equal(frame(now), 32)
  fx.clear()
  assert.equal(next, null)
  fx.confetti(120, true)
  assert.equal(frame(now + 5), 72)
  frame(now + 40)
  frame(now + 75)
  assert.equal(frame(now + 110), 36)
  assert.equal(capacity(false, true), 16)
  assert.equal(frame(now + 2500), 0)
  assert.equal(next, null)
  fx.burst(12, 4)
  document.hidden = true
  events.visibilitychange()
  assert.equal(next, null)
  document.hidden = false
  store.set('reduceMotion', true)
  fx.syncMotion()
  fx.confetti()
  assert.equal(next, null)
})
