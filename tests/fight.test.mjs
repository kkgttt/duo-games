import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STAGE,
  FIGHTER,
  STEP,
  ROUND_MS,
  ATTACKS,
  EMPTY_INPUT,
  attackDuration,
  createFight,
  setInput,
  setSkin,
  useSkill,
  step,
  noteFor,
  snapshotOf,
  parseSnapshot,
  SKILLS,
  SHOTS
} from '../js/games/fight/logic.js'
import {SKINS, DEFAULT_SKIN, isSkinId, skinById} from '../js/games/fight/skins.js'
import {planBotInput} from '../js/games/fight/bot.js'

function press(fight, role, input) {
  assert.equal(setInput(fight, role, {...EMPTY_INPUT, ...input}), true)
}

function run(fight, seconds) {
  const events = []
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) events.push(...step(fight))
  return events
}

/** 把两人摆到相距 distance 的位置 */
function face(fight, distance = 10) {
  fight.fighters.host.x = 40
  fight.fighters.guest.x = 40 + distance
  return fight
}

test('开局：房主在左朝右、客人在右朝左，满血，60 秒', () => {
  const fight = createFight()
  const {host, guest} = fight.fighters
  assert.equal(host.x, 30)
  assert.equal(guest.x, 70)
  assert.equal(host.facing, 1)
  assert.equal(guest.facing, -1)
  assert.equal(host.hp, FIGHTER.maxHp)
  assert.equal(guest.hp, FIGHTER.maxHp)
  assert.equal(host.y, STAGE.floor)
  assert.equal(fight.time, ROUND_MS)
  assert.equal(fight.winner, null)
})

test('走路：按住就往那边走，松开停下，撞墙不出界', () => {
  const fight = createFight()
  press(fight, 'host', {right: true})
  run(fight, 0.5)
  assert.ok(fight.fighters.host.x > 30, '应该往右走了')
  assert.equal(fight.fighters.host.state, 'walk')

  press(fight, 'host', {})
  run(fight, 0.1)
  assert.equal(fight.fighters.host.state, 'idle')

  press(fight, 'host', {left: true})
  run(fight, 5)
  assert.equal(fight.fighters.host.x, FIGHTER.w / 2, '最左只能到墙边')
  press(fight, 'guest', {right: true})
  run(fight, 5)
  assert.equal(fight.fighters.guest.x, STAGE.w - FIGHTER.w / 2, '最右只能到墙边')
})

test('自动面向对手', () => {
  const fight = createFight()
  press(fight, 'host', {})
  press(fight, 'guest', {})
  run(fight, 0.1)
  assert.equal(fight.fighters.host.facing, 1)
  assert.equal(fight.fighters.guest.facing, -1)

  // 两人擦肩而过之后，各自转身
  fight.fighters.host.x = 80
  fight.fighters.guest.x = 20
  run(fight, 0.1)
  assert.equal(fight.fighters.host.facing, -1)
  assert.equal(fight.fighters.guest.facing, 1)
})

test('跳：离地、落地，空中不能出招', () => {
  const fight = createFight()
  press(fight, 'host', {jump: true})
  const events = run(fight, 0.2)
  assert.ok(events.includes('jump:host'))
  assert.ok(fight.fighters.host.y > STAGE.floor, '应该离地了')
  assert.equal(fight.fighters.host.state, 'jump')

  // 空中按拳不算
  press(fight, 'host', {jump: true, punch: true})
  const mid = run(fight, 0.05)
  assert.ok(!mid.includes('swing:host:punch'), '空中不能出招')

  press(fight, 'host', {})
  const down = run(fight, 2)
  assert.ok(down.includes('land:host'))
  assert.equal(fight.fighters.host.y, STAGE.floor)
  assert.equal(fight.fighters.host.vy, 0)
})

test('轻拳：前摇不判定，判定帧打中、扣血、击退、对手硬直', () => {
  const fight = face(createFight(), 10)
  press(fight, 'host', {punch: true})
  const startup = run(fight, ATTACKS.punch.startup - 0.02)
  assert.ok(startup.includes('swing:host:punch'))
  assert.ok(!startup.some((e) => e.startsWith('hit:')), '前摇期间不判定')
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp)

  const active = run(fight, 0.06)
  assert.ok(active.includes('hit:host:punch'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - ATTACKS.punch.damage)
  assert.equal(fight.fighters.guest.state, 'hit')

  const before = fight.fighters.guest.x
  run(fight, 0.3)
  assert.ok(fight.fighters.guest.x > before, '对手应该被打退')
  assert.equal(fight.fighters.host.state, 'idle', '收招结束后回到待机')
  assert.equal(fight.fighters.guest.state, 'idle', '硬直结束后恢复')
})

test('重脚：伤害更高、够得更远', () => {
  const far = face(createFight(), 16)
  press(far, 'host', {punch: true})
  assert.ok(!run(far, 0.4).some((e) => e.startsWith('hit:')), '这个距离轻拳够不着')

  const fight = face(createFight(), 16)
  press(fight, 'host', {kick: true})
  const events = run(fight, 0.4)
  assert.ok(events.includes('hit:host:kick'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - ATTACKS.kick.damage)
  assert.ok(ATTACKS.kick.damage > ATTACKS.punch.damage)
  assert.ok(ATTACKS.kick.range > ATTACKS.punch.range)
})

test('按住不放不会连发：出招看的是按下的那一刻', () => {
  const fight = face(createFight(), 10)
  press(fight, 'host', {punch: true})
  const events = run(fight, 1)
  assert.equal(events.filter((e) => e === 'swing:host:punch').length, 1)
})

test('硬直中不能出招', () => {
  const fight = face(createFight(), 10)
  press(fight, 'host', {punch: true})
  run(fight, ATTACKS.punch.startup + 0.03)
  assert.equal(fight.fighters.guest.state, 'hit')
  press(fight, 'guest', {punch: true})
  const events = run(fight, 0.05)
  assert.ok(!events.includes('swing:guest:punch'), '硬直中按拳无效')
})

test('打空血量：攻击方获胜，之后不再推进', () => {
  const fight = face(createFight(), 10)
  fight.fighters.guest.hp = ATTACKS.punch.damage
  press(fight, 'host', {punch: true})
  const events = run(fight, 0.4)
  assert.ok(events.includes('over:host'))
  assert.equal(fight.winner, 'host')
  assert.equal(fight.reason, 'ko')
  assert.equal(fight.fighters.guest.state, 'ko')
  assert.equal(fight.fighters.guest.hp, 0)
  assert.match(noteFor(fight), /剩余血量/)
  assert.deepEqual(step(fight), [], '结束后不再产生事件')
})

test('两人同一帧互相打空：平局（不会偏向先算的那一方）', () => {
  const fight = face(createFight(), 10)
  fight.fighters.host.hp = 5
  fight.fighters.guest.hp = 5
  press(fight, 'host', {punch: true})
  press(fight, 'guest', {punch: true})
  const events = run(fight, 0.3)
  assert.ok(events.includes('hit:host:punch'))
  assert.ok(events.includes('hit:guest:punch'))
  assert.equal(fight.winner, 'draw')
  assert.equal(fight.reason, 'ko')
  assert.equal(noteFor(fight), '两人同时倒地')
})

test('时间到：血多的人赢，一样多算平局', () => {
  const more = createFight()
  more.time = 10
  more.fighters.host.hp = 40
  more.fighters.guest.hp = 60
  assert.ok(run(more, 0.1).includes('over:guest'))
  assert.equal(more.reason, 'time')
  assert.equal(more.time, 0)
  assert.match(noteFor(more), /时间到/)

  const even = createFight()
  even.time = 10
  run(even, 0.1)
  assert.equal(even.winner, 'draw')
})

test('两人站在地上时不能穿过对方；跳起来可以从上面越过去', () => {
  const fight = createFight()
  press(fight, 'host', {right: true})
  press(fight, 'guest', {left: true})
  run(fight, 3)
  const gap = fight.fighters.guest.x - fight.fighters.host.x
  assert.ok(gap >= FIGHTER.w - 0.01, `两人应该顶在一起，实际间距 ${gap}`)
  assert.ok(fight.fighters.host.x > 30 && fight.fighters.guest.x < 70, '两人都应该往前走了一段')

  press(fight, 'guest', {left: true, jump: true})
  run(fight, 0.1)
  press(fight, 'guest', {left: true})
  run(fight, 1.6)
  assert.ok(fight.fighters.guest.x < fight.fighters.host.x, '跳起来应该能越过对方换边')
  assert.equal(fight.fighters.guest.y, STAGE.floor, '最后还是落回地面')
})

test('出招时长 = 前摇 + 判定 + 收招', () => {
  assert.equal(attackDuration('punch'), ATTACKS.punch.startup + ATTACKS.punch.active + ATTACKS.punch.recovery)
  assert.equal(attackDuration('kick'), ATTACKS.kick.startup + ATTACKS.kick.active + ATTACKS.kick.recovery)
  assert.equal(attackDuration('没有这个招式'), 0)
})

test('setInput：不存在的人或空输入直接忽略', () => {
  const fight = createFight()
  assert.equal(setInput(fight, 'nobody', {left: true}), false)
  assert.equal(setInput(fight, 'host', null), false)
  assert.equal(setInput(null, 'host', {left: true}), false)
})

test('皮肤：只是外观，跟着快照带给对方，不影响战斗', () => {
  const fight = createFight()
  assert.deepEqual(fight.skins, {host: '', guest: ''})
  assert.equal(setSkin(fight, 'host', 'round'), true)
  assert.equal(setSkin(fight, 'guest', 'gold'), true)
  assert.equal(setSkin(fight, 'nobody', 'poop'), false)
  assert.equal(setSkin(null, 'host', 'poop'), false)
  assert.equal(setSkin(fight, 'host', 123), true)
  assert.equal(fight.skins.host, '', '不是字符串就清空')

  setSkin(fight, 'host', 'round')
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(fight))))
  assert.deepEqual(parsed.skins, {host: 'round', guest: 'gold'})
  assert.equal(parsed.fighters.host.hp, fight.fighters.host.hp, '皮肤不影响血量')

  // 同一份输入、同一套皮肤，结果不变
  const play = (skin) => {
    const f = face(createFight(), 30)
    setSkin(f, 'host', skin)
    for (let i = 0; i < 120; i++) {
      press(f, 'host', {right: i % 60 < 30, punch: i % 45 === 0})
      press(f, 'guest', {left: i % 80 < 40})
      step(f)
    }
    return JSON.stringify({h: snapshotOf(f).h, g: snapshotOf(f).g})
  }
  assert.equal(play('poop'), play('gold'))
})

test('皮肤表：默认皮肤存在，不认识的 id 退回默认，每款都有名字和画法', () => {
  assert.equal(DEFAULT_SKIN, 'doodie')
  assert.equal(isSkinId('doodie'), true)
  assert.equal(isSkinId('round'), true)
  assert.equal(isSkinId('没有这个'), false)
  assert.equal(isSkinId(undefined), false)
  assert.equal(skinById('没有这个').id, DEFAULT_SKIN)
  for (const skin of SKINS) {
    assert.ok(skin.id, '要有 id')
    assert.ok(skin.name, '要有名字')
    assert.equal(typeof skin.draw, 'function', '要有画法')
  }
  assert.equal(new Set(SKINS.map((skin) => skin.id)).size, SKINS.length, 'id 不能重复')
})

test('技能表：12 个招式，编号 1–12，名字和冷却齐全', () => {
  assert.equal(SKILLS.length, 12)
  assert.deepEqual(
    SKILLS.map((skill) => skill.n),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  )
  assert.equal(SKILLS[0].name, '空翻屎')
  assert.equal(SKILLS[11].name, '终极大招')
  for (const skill of SKILLS) {
    assert.ok(skill.name && skill.cd > 0 && skill.kind, `${skill.n} 号技能信息不全`)
  }
})

test('命中屎：飞出去打中对手，扣血并进入冷却', () => {
  const fight = face(createFight(), 24)
  assert.equal(useSkill(fight, 'host', 3), true)
  assert.ok(fight.fighters.host.cd[3] > 0)
  assert.equal(useSkill(fight, 'host', 3), false, '冷却中不能再放')
  assert.equal(fight.shots.length, 1)
  const events = run(fight, 1)
  assert.ok(events.includes('hit:host:shot'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - SHOTS.snipe.dmg)
  assert.equal(fight.shots.length, 0, '打中后消失')
})

test('巨屎：伤害比命中屎高', () => {
  const fight = face(createFight(), 24)
  useSkill(fight, 'host', 4)
  run(fight, 2)
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - SHOTS.giant.dmg)
  assert.ok(SHOTS.giant.dmg > SHOTS.snipe.dmg)
})

test('屎雷：落地后引信烧完爆炸，炸到附近的对手', () => {
  const fight = face(createFight(), 14)
  useSkill(fight, 'host', 7)
  const events = run(fight, 2.2)
  assert.ok(events.includes('boom'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - SHOTS.mine.dmg)
})

test('屁冲天撞：冲过去撞到对手', () => {
  const fight = face(createFight(), 20)
  useSkill(fight, 'host', 5)
  const events = run(fight, 0.6)
  assert.ok(events.includes('hit:host:dash'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - 12)
})

test('上头干屎：近身重击，伤害比轻拳高', () => {
  const fight = face(createFight(), 10)
  useSkill(fight, 'host', 6)
  const events = run(fight, 0.8)
  assert.ok(events.includes('hit:host:smash'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - ATTACKS.smash.damage)
  assert.ok(ATTACKS.smash.damage > ATTACKS.punch.damage)
})

test('综合连击：三段都打中', () => {
  const fight = face(createFight(), 9)
  useSkill(fight, 'host', 11)
  const events = run(fight, 1)
  assert.equal(events.filter((event) => event === 'hit:host:combo').length, 3)
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - 5 - 5 - 8)
})

test('大便枪 / 终极大招：连发', () => {
  const gun = face(createFight(), 24)
  useSkill(gun, 'host', 8)
  assert.equal(gun.fighters.host.burst.n, 5)
  run(gun, 0.8)
  assert.ok(gun.fighters.guest.hp < FIGHTER.maxHp)

  const ultra = face(createFight(), 24)
  useSkill(ultra, 'host', 12)
  assert.equal(ultra.fighters.host.burst.n, 9)
  run(ultra, 1.8)
  assert.ok(ultra.fighters.guest.hp < FIGHTER.maxHp)
})

test('躺屎 / 上头干屎 / 屁冲天撞不能在空中放；冷却好了能再放', () => {
  const fight = createFight()
  press(fight, 'host', {jump: true})
  run(fight, 0.15)
  assert.equal(useSkill(fight, 'host', 2), false)
  assert.equal(useSkill(fight, 'host', 6), false)
  assert.equal(useSkill(fight, 'host', 5), false)
  press(fight, 'host', {})
  run(fight, 1.5)
  assert.equal(useSkill(fight, 'host', 2), true)
  run(fight, SKILLS[1].cd + 0.2)
  assert.equal(useSkill(fight, 'host', 2), true, '冷却结束后可以再放')
  assert.equal(useSkill(fight, 'nobody', 2), false)
  assert.equal(useSkill(fight, 'host', 99), false)
})

test('快照带上飞行物、冷却和最近放的技能', () => {
  const fight = face(createFight(), 24)
  useSkill(fight, 'host', 3)
  run(fight, 0.1)
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(fight))))
  assert.equal(parsed.shots.length, 1)
  assert.equal(parsed.shots[0].k, SHOTS.snipe.k)
  assert.equal(parsed.shots[0].owner, 'host')
  assert.ok(parsed.fighters.host.cd[3] > 0)
  assert.equal(parsed.fighters.host.lastSkill, 3)
})

test('人机：远处会靠近并放远程技能；近处出拳脚；硬直中不操作', () => {
  const far = planBotInput(createFight(), 'guest', 'hard', () => 0)
  assert.equal(far.left, true, '对手在左边，应该往左走')
  assert.ok(far.skill >= 1 && far.skill <= 12, '远距离应该放远程技能')

  const close = face(createFight(), 10)
  const attack = planBotInput(close, 'guest', 'hard', () => 0)
  assert.equal(attack.punch, true)

  const busy = face(createFight(), 10)
  busy.fighters.guest.state = 'hit'
  busy.fighters.guest.t = 0.2
  assert.deepEqual(planBotInput(busy, 'guest', 'hard', () => 0), {...EMPTY_INPUT})

  const over = createFight()
  over.winner = 'host'
  assert.deepEqual(planBotInput(over, 'guest', 'hard', () => 0), {...EMPTY_INPUT})
})

test('快照：打包再还原后和模拟器里的内容一致', () => {
  const fight = face(createFight(), 10)
  press(fight, 'host', {punch: true})
  run(fight, 0.2)
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(fight))))
  assert.ok(parsed)
  for (const role of ['host', 'guest']) {
    const a = fight.fighters[role]
    const b = parsed.fighters[role]
    assert.ok(Math.abs(a.x - b.x) < 0.06, `${role} 的 x 应该一致`)
    assert.ok(Math.abs(a.y - b.y) < 0.06, `${role} 的 y 应该一致`)
    assert.equal(a.facing, b.facing)
    assert.equal(a.hp, b.hp)
    assert.equal(a.state, b.state)
    assert.equal(a.hit, b.hit)
  }
  assert.equal(parsed.time, Math.round(fight.time))
  assert.equal(parsed.winner, fight.winner)
  assert.equal(parsed.reason, fight.reason)

  assert.equal(parseSnapshot(null), null)
  assert.equal(parseSnapshot({}), null)
  assert.equal(parseSnapshot({h: [1], g: 'x'}), null)
})

test('同一份输入得到同一场战斗（确定性）', () => {
  const play = () => {
    const fight = face(createFight(), 30)
    for (let i = 0; i < 240; i++) {
      press(fight, 'host', {right: i % 60 < 30, punch: i % 45 === 0, kick: i % 70 === 10})
      press(fight, 'guest', {left: i % 80 < 40, jump: i % 50 === 5, punch: i % 55 === 20})
      step(fight)
    }
    return JSON.stringify(snapshotOf(fight))
  }
  assert.equal(play(), play())
})
