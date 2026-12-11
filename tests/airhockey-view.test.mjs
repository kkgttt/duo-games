import test from 'node:test'
import assert from 'node:assert/strict'
import {createHockeyView} from '../js/games/airhockey/view.js'
import {TABLE} from '../js/games/airhockey/logic.js'

test('进球特效在两端使用各自的球台坐标', () => {
  assert.deepEqual(createHockeyView(null).toView(20, 8), [20, 8])
  assert.deepEqual(createHockeyView(null, {rotated: true}).toView(20, 8), [TABLE.w - 20, TABLE.h - 8])
})
