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
