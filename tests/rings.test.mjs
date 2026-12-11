import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createState,
  applyShot,
  roleAt,
  TARGETS,
  landing,
  scoreShot,
  powerAt,
  aimAt,
  MAX_ANGLE
} from '../js/games/rings/logic.js'
import {botShot} from '../js/games/rings/bot.js'

test('五组目标各给双方一次，十投同分即平局', () => {
  let s = createState(3)
  const roles = TARGETS.map(() => [])
  for (let i = 0; i < 10; i++) {
    const role = roleAt(s.seq)
    roles[Math.floor(i / 2)].push(role)
    s = applyShot(
      s,
      role,
      botShot(s, 'normal', () => 0.5)
    )
  }
  assert.equal(s.winner, 'draw')
  assert.deepEqual(s.score, {host: 15, guest: 15})
  assert.ok(roles.every(pair => new Set(pair).size === 2))
  assert.equal(applyShot(s, 'host', {}), s)
})
test('重复投、过期局号、错误玩家和无效采样忽略', () => {
  const s = createState(20),
    shot = botShot(s, 'hard', () => 0.5)
  assert.equal(applyShot(s, 'guest', shot), s)
  for (const invalid of [{roundId: 19}, {seq: 1}, {power: 2}, {angle: NaN}, {angle: MAX_ANGLE + 0.01}]) {
    assert.equal(applyShot(s, 'host', {...shot, ...invalid}), s)
  }
  const n = applyShot(s, 'host', shot)
  assert.equal(applyShot(n, 'host', shot), n)
})
test('角度与力度由出手端采样，计分与网络到达时刻无关', () => {
  const s = createState(),
    shot = {roundId: 0, seq: 0, angle: aimAt(100), power: powerAt(700)}
  assert.deepEqual(applyShot(s, 'host', shot), applyShot(s, 'host', {...shot, arrived: 90000}))
  assert.equal(powerAt(-4), 0)
  assert.equal(powerAt(9000), 1)
  assert.equal(scoreShot(TARGETS[0], TARGETS[0]), 3)
  assert.equal(scoreShot(TARGETS[0], landing(0.64, 1)), 0)
})
test('胜方按五组累计分判定', () => {
  let s = createState(11)
  while (!s.winner) {
    const role = roleAt(s.seq),
      move = botShot(s, 'normal', () => 0.5)
    if (role === 'guest') move.power = 0
    s = applyShot(s, role, move)
  }
  assert.equal(s.winner, 'host')
})
