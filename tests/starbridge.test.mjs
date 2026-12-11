import test from 'node:test'
import assert from 'node:assert/strict'
import {createState, LEVELS, applyTurn, litCells, maskAt} from '../js/games/starbridge/logic.js'
import {nextBridgeMove} from '../js/games/starbridge/bot.js'

for (const [level, map] of LEVELS.entries()) {
  test(map.name + '可以由两位桥手在预算内接通', () => {
    let state = createState(level, 99)
    const roles = new Set()
    let count = 0
    while (!state.result && count++ < 25) {
      const role = nextBridgeMove(state, 'host') ? 'host' : 'guest'
      const move = nextBridgeMove(state, role)
      assert.ok(move)
      roles.add(role)
      state = applyTurn(state, role, move)
    }
    assert.equal(state.result, 'team-win')
    assert.equal(roles.size, 2)
    assert.ok(state.left >= 0)
    assert.ok(litCells(state).has(map.end))
    assert.ok(maskAt(state, map.end) & map.exit)
  })
  test(map.name + '任一方单独旋转都无法通关', () => {
    for (const role of ['host', 'guest']) {
      const state = createState(level)
      const rotatable = map.cells.map((c, i) => (c?.role === role ? i : -1)).filter(i => i >= 0)
      function canLight(n) {
        if (n === rotatable.length)
          return litCells(state).has(map.end) && Boolean(maskAt(state, map.end) & map.exit)
        for (let r = 0; r < 4; r++) {
          state.turns[rotatable[n]] = r
          if (canLight(n + 1)) return true
        }
        return false
      }
      assert.equal(canLight(0), false)
    }
  })
}
test('错角色、错局和重复动作均不会扣步，两人同时转不同桥片均有效', () => {
  const s = createState(0, 7)
  const a = nextBridgeMove(s, 'host'),
    b = nextBridgeMove(s)
  assert.equal(applyTurn(s, 'guest', a), s)
  assert.equal(applyTurn(s, 'host', {...a, roundId: 6}), s)
  const n = applyTurn(s, 'host', a)
  assert.equal(applyTurn(n, 'host', a), n)
  assert.equal(applyTurn(n, 'guest', b).left, s.left - 2)
})
test('共享步数耗尽后原图可重试', () => {
  let s = createState(0, 5)
  const i = LEVELS[0].start
  while (!s.result) s = applyTurn(s, 'host', {roundId: 5, i, version: s.turns[i]})
  assert.equal(s.result, 'team-loss')
  assert.equal(s.left, 0)
  assert.equal(applyTurn(s, 'host', {roundId: 5, i, version: s.turns[i]}), s)
  assert.deepEqual(createState(s.level, 6).turns, Array(25).fill(0))
})
