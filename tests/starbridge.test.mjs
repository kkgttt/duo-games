import test from 'node:test'
import assert from 'node:assert/strict'
import {createState, LEVELS, applyTurn, canNudge, litCells, maskAt} from '../js/games/starbridge/logic.js'
import {nextBridgeMove} from '../js/games/starbridge/bot.js'
import {createInitial} from '../js/games/starbridge/index.js'

test('新版房间保留深海进度，旧房间限制在首章', () => {
  const start = (contentVersion, coopLevel) => createInitial({room: () => ({contentVersion, coopLevel, startedAt: 92})})
  assert.equal(start(2, 8).level, 8)
  assert.equal(start(2, 8).roundId, 92)
  assert.equal(start(undefined, 2).level, 2)
  assert.equal(start(1, 8).level, 0)
  assert.equal(start(2, 9).level, 0)
})

test('九座灯塔分属三个篇章，后两章引入岔道', () => {
  assert.deepEqual(LEVELS.map(map => map.chapter), ['浅湾', '浅湾', '浅湾', '月港', '月港', '月港', '深海', '深海', '深海'])
  assert.equal(new Set(LEVELS.map(map => map.name)).size, 9)
  for (const map of LEVELS.slice(3)) {
    const junctions = map.cells.filter(cell => cell && [7, 11, 13, 14].includes(cell.goal))
    assert.ok(junctions.length > 0)
    assert.equal(map.cells.length, 25)
  }
})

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
    const route = []
    const lit = litCells(state, route)
    assert.ok(lit.has(map.end))
    assert.deepEqual(route[map.start], {from: null, depth: 0})
    for (const cell of lit) {
      if (cell === map.start) continue
      const {from, depth} = route[cell]
      assert.ok(lit.has(from))
      assert.equal(route[from].depth + 1, depth)
      assert.ok([1, 5].includes(Math.abs(from - cell)))
    }
    assert.ok(maskAt(state, map.end) & map.exit)
  })
  test(map.name + '任一方单独旋转都无法通关', () => {
    for (const role of ['host', 'guest']) {
      const state = createState(level)
      // 新图每端由不同的桥手掌管，若另一方管辖的端口朝向不对，必然无解。
      if (map.cells[map.start].role !== role && !(maskAt(state, map.start) & map.entry)) continue
      if (map.cells[map.end].role !== role && !(maskAt(state, map.end) & map.exit)) continue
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

test('只能轻敲伙伴的桥片，不扣步、不允许过期或两秒内连续提示', () => {
  const state = createState(0,300)
  const move = {roundId:300, i:11, version:0}
  const before = JSON.stringify(state)
  assert.ok(canNudge(state,'host',move,2000,0))
  assert.equal(JSON.stringify(state),before)
  assert.equal(canNudge(state,'host',move,3999,2000),false)
  assert.ok(canNudge(state,'host',move,4000,2000))
  assert.equal(canNudge(state,'guest',move,4000,2000),false)
  for (const changed of [{roundId:299},{i:2},{i:26},{version:1}]) {
    assert.equal(canNudge(state,'host',{...move,...changed},4000,2000),false)
  }
  assert.equal(canNudge({...state,result:'team-win'},'host',move,4000,2000),false)
})
