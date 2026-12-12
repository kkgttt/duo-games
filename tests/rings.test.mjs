import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createState,
  applyShot,
  recapRounds,
  roleAt,
  TARGETS,
  COURSES,
  courseFor,
  landing,
  scoreShot,
  powerAt,
  aimAt,
  MAX_ANGLE
} from '../js/games/rings/logic.js'
import {botShot} from '../js/games/rings/bot.js'
import {createInitial} from '../js/games/rings/index.js'
import {ringPose, targetIndex, FLIGHT_MS, REPLAY_MS} from '../js/games/rings/view.js'

test('只有新版房间启用新场地，旧房间和无效编号回到海湾码头', () => {
  const start = (contentVersion, variant) => createInitial({room: () => ({contentVersion, variant, startedAt: 34})})
  assert.equal(start(2, 1).variant, 1)
  assert.equal(start(2, 2).roundId, 34)
  for (const v of [-1, 3, undefined, '1', 1.5]) assert.equal(start(2, v).variant, 0)
  assert.equal(start(1, 2).variant, 0)
  assert.equal(start(undefined, 1).variant, 0)
  assert.equal(courseFor(undefined).targets, TARGETS)
  assert.deepEqual(COURSES.map(course => course.name), ['海湾码头', '青竹庭院', '落日沙丘'])
})

for (const [variant, {name, targets}] of COURSES.entries()) {
  test(name + '五组目标两人都能命中靶心，每次落地前保留本组靶纸', () => {
    assert.equal(targets.length, 5)
    let state = createState(7, variant)
    for (let seq = 0; seq < 10; seq++) {
      const role = roleAt(seq)
      const move = botShot(state, 'hard', () => 0.5)
      state = applyShot(state, role, move)
      const shot = state.shots[seq]
      assert.equal(shot.target, Math.floor(seq / 2))
      assert.equal(shot.points, 3)
      assert.equal(targetIndex(state, {shot}), shot.target)
      assert.equal(targetIndex(state, null), Math.min(4, Math.floor((seq + 1) / 2)))
      assert.equal(applyShot(state, role, move), state)
      if (seq % 2) assert.notEqual(shot.role, state.shots[seq - 1].role)
    }
    assert.equal(state.winner, 'draw')
    assert.deepEqual(state.score, {host: 15, guest: 15})
  })
}

test('投环沿抛物线飞行、在确认的落点回弹，减少动态时直接显示落点', () => {
  const shot = {x: 0.3, y: 0.8}
  const start = ringPose(shot, 0)
  const peak = ringPose(shot, FLIGHT_MS / 2)
  const impact = ringPose(shot, FLIGHT_MS)
  const bounce = ringPose(shot, FLIGHT_MS + 80)
  const end = ringPose(shot, REPLAY_MS)
  assert.deepEqual(start, {x: 0, y: 0, lift: 0, spin: 0})
  assert.equal(peak.x, shot.x / 2)
  assert.equal(peak.y, shot.y / 2)
  assert.ok(peak.lift > bounce.lift && bounce.lift > 0)
  assert.ok(impact.spin > peak.spin)
  for (const pose of [impact, bounce, end]) {
    assert.equal(pose.x, shot.x)
    assert.equal(pose.y, shot.y)
  }
  assert.equal(impact.lift, 0)
  assert.equal(end.lift, 0)
  assert.deepEqual(ringPose(shot, 0, true), {...shot, lift: 0, spin: 0})
})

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

test('五轮复盘的红蓝环跟随投手身份，与轮流先后手无关', () => {
  let state = createState(21,2)
  for (let seq=0;seq<10;seq++) {
    const role = roleAt(seq)
    state = applyShot(state,role,{roundId:21,seq,angle:0,power:seq/10})
  }
  const rows = recapRounds(state)
  assert.equal(rows.length,5)
  rows.forEach((row,i) => {
    assert.equal(row.target,COURSES[2].targets[i])
    for (const role of ['host','guest']) {
      const seq = roleAt(i*2)===role ? i*2 : i*2+1
      assert.equal(row[role],state.shots[seq])
    }
  })
})
