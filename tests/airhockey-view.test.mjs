import test from 'node:test'
import assert from 'node:assert/strict'
import {createHockeyView} from '../js/games/airhockey/view.js'
import {TABLE} from '../js/games/airhockey/logic.js'

test('进球特效在两端使用各自的球台坐标', () => {
  assert.deepEqual(createHockeyView(null).toView(20, 8), [20, 8])
  assert.deepEqual(createHockeyView(null, {rotated: true}).toView(20, 8), [TABLE.w - 20, TABLE.h - 8])
})

test('进球粒子位于球门而非重置后的中场，得分方的球门在上方', () => {
  for (const rotated of [true, false]) {
    const view = createHockeyView(null, {rotated})
    const mine = rotated ? 'guest' : 'host'
    const other = rotated ? 'host' : 'guest'
    assert.deepEqual(view.toView(...view.goal(mine)), [TABLE.w / 2, 2])
    assert.deepEqual(view.toView(...view.goal(other)), [TABLE.w / 2, TABLE.h - 2])
  }
})

test('横屏本方守左，连续转屏后双方球拍、指针和球门坐标都可逆', () => {
  const canvas = {getBoundingClientRect: () => ({left: 12, top: 72})}
  for (const rotated of [false, true]) {
    const view = createHockeyView(canvas, {rotated})
    const mine = rotated ? 'guest' : 'host'
    assert.deepEqual(view.toView(...view.goal(mine), true), [TABLE.h - 2, TABLE.w / 2])
    for (const horizontal of [false, true, false]) {
      const metrics = {scale: 2.5, ox: 1, oy: 3, horizontal}
      for (const [x, y] of [[12, 18], [50, 85], [78, 130], [50, 168]]) {
        const [px, py] = view.toView(x, y, horizontal)
        const event = {clientX: 13 + 2.5 * px, clientY: 75 + 2.5 * py}
        assert.deepEqual(view.toWorld(event, metrics), [x, y])
      }
    }
  }
})
