import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STAGE,
  FIGHTER,
  STEP,
  ROUND_MS,
  ATTACKS,
  GUARD,
  DODGE,
  EMPTY_INPUT,
  LOADOUT_SIZE,
  DEFAULT_LOADOUT,
  attackDuration,
  normalizeLoadout,
  createFight,
  setInput,
  setSkin,
  setLoadout,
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

/** 带上指定的技能（不带的技能放不出来） */
function armed(fight, role, skills) {
  assert.equal(setLoadout(fight, role, skills), true)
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
  assert.equal(host.shield, GUARD.max)
  assert.deepEqual(host.loadout, DEFAULT_LOADOUT)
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

/* ---------------- 带哪 3 个技能 ---------------- */

test('带技能：整理成 3 个不重复的编号，不够就按默认补齐', () => {
  assert.equal(LOADOUT_SIZE, 3)
  assert.deepEqual(normalizeLoadout([1, 2, 3]), [1, 2, 3])
  assert.deepEqual(normalizeLoadout([1, 1, 2]), [1, 2, 3], '重复的只算一次')
  assert.deepEqual(normalizeLoadout([1, 2, 3, 4]), [1, 2, 3], '多的丢掉')
  assert.deepEqual(normalizeLoadout([5, 99, 'x', 7]), [5, 7, 3], '不认识的丢掉')
  assert.deepEqual(normalizeLoadout(null), DEFAULT_LOADOUT)
  assert.deepEqual(normalizeLoadout([]), DEFAULT_LOADOUT)
  assert.deepEqual(DEFAULT_LOADOUT, [3, 6, 11])
})

test('带技能：没带的技能放不出来；按技能槽出招', () => {
  const fight = armed(face(createFight(), 24), 'host', [9, 6, 12])
  assert.deepEqual(fight.fighters.host.loadout, [9, 6, 12])
  assert.equal(setLoadout(fight, 'nobody', [1, 2, 3]), false)

  assert.equal(useSkill(fight, 'host', 4), false, '没带的巨屎放不出来')
  assert.equal(useSkill(fight, 'host', 9), true)

  // 第二个技能槽 = 上头干屎
  const other = armed(face(createFight(), 24), 'host', [9, 6, 12])
  press(other, 'host', {skill: 2})
  const events = run(other, 0.1)
  assert.ok(events.includes('skill:host:6'), '按第 2 个槽应该放出上头干屎')
  assert.ok(other.fighters.host.cd[6] > 0)

  // 槽位越界：什么都不放
  const third = armed(face(createFight(), 24), 'host', [9, 6, 12])
  press(third, 'host', {skill: 4})
  assert.ok(!run(third, 0.1).some((e) => e.startsWith('skill:')))
})

test('带技能：跟着快照带给对方', () => {
  const fight = face(createFight(), 24)
  armed(fight, 'host', [1, 2, 3])
  armed(fight, 'guest', [12, 8, 5])
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(fight))))
  assert.deepEqual(parsed.fighters.host.loadout, [1, 2, 3])
  assert.deepEqual(parsed.fighters.guest.loadout, [12, 8, 5])
})

/* ---------------- 招式 ---------------- */

test('命中屎：飞出去打中对手，扣血并进入冷却', () => {
  const fight = armed(face(createFight(), 24), 'host', [3, 4, 7])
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
  const fight = armed(face(createFight(), 24), 'host', [3, 4, 7])
  useSkill(fight, 'host', 4)
  run(fight, 2)
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - SHOTS.giant.dmg)
  assert.ok(SHOTS.giant.dmg > SHOTS.snipe.dmg)
})

test('屎雷：落地后引信烧完爆炸，炸到附近的对手', () => {
  const fight = armed(face(createFight(), 14), 'host', [3, 4, 7])
  useSkill(fight, 'host', 7)
  const events = run(fight, 2.2)
  assert.ok(events.includes('boom'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - SHOTS.mine.dmg)
})

test('屁冲天撞：冲过去撞到对手', () => {
  const fight = armed(face(createFight(), 20), 'host', [5, 6, 11])
  useSkill(fight, 'host', 5)
  const events = run(fight, 0.6)
  assert.ok(events.includes('hit:host:dash'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - 12)
})

test('上头干屎：近身重击，伤害比轻拳高', () => {
  const fight = armed(face(createFight(), 10), 'host', [5, 6, 11])
  useSkill(fight, 'host', 6)
  const events = run(fight, 0.8)
  assert.ok(events.includes('hit:host:smash'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - ATTACKS.smash.damage)
  assert.ok(ATTACKS.smash.damage > ATTACKS.punch.damage)
})

test('综合连击：三段都打中', () => {
  const fight = armed(face(createFight(), 9), 'host', [5, 6, 11])
  useSkill(fight, 'host', 11)
  const events = run(fight, 1)
  assert.equal(events.filter((event) => event === 'hit:host:combo').length, 3)
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - 5 - 5 - 8)
})

test('大便枪 / 终极大招：连发', () => {
  const gun = armed(face(createFight(), 24), 'host', [8, 12, 3])
  useSkill(gun, 'host', 8)
  assert.equal(gun.fighters.host.burst.n, 5)
  run(gun, 0.8)
  assert.ok(gun.fighters.guest.hp < FIGHTER.maxHp)

  const ultra = armed(face(createFight(), 24), 'host', [8, 12, 3])
  useSkill(ultra, 'host', 12)
  assert.equal(ultra.fighters.host.burst.n, 9)
  run(ultra, 1.8)
  assert.ok(ultra.fighters.guest.hp < FIGHTER.maxHp)
})

test('躺屎 / 上头干屎 / 屁冲天撞不能在空中放；冷却好了能再放', () => {
  const fight = armed(createFight(), 'host', [2, 6, 5])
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
  assert.equal(parsed.shots[0].id, fight.shots[0].id)
  assert.ok(parsed.fighters.host.cd[3] > 0)
  assert.equal(parsed.fighters.host.lastSkill, 3)
})

/* ---------------- 格挡 ---------------- */

test('格挡：举盾时挡住正面攻击，只掉一点血、不硬直，但磨护盾', () => {
  const fight = face(createFight(), 10)
  press(fight, 'guest', {guard: true})
  run(fight, 0.3)
  assert.equal(fight.fighters.guest.state, 'guard')

  press(fight, 'host', {punch: true})
  const events = run(fight, 0.3)
  assert.ok(events.includes('block:host'))
  assert.ok(!events.some((e) => e.startsWith('hit:')), '挡住就不算命中')
  const chip = Math.max(1, Math.round(ATTACKS.punch.damage * (1 - GUARD.reduce)))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp - chip)
  assert.equal(fight.fighters.guest.state, 'guard', '挡住之后盾还举着')
  assert.equal(fight.fighters.guest.shield, GUARD.max - ATTACKS.punch.damage)
})

test('格挡：举盾时不能走、不能出招', () => {
  const fight = face(createFight(), 30)
  const before = fight.fighters.guest.x
  press(fight, 'guest', {guard: true, right: true, punch: true})
  const events = run(fight, 0.2)
  assert.equal(fight.fighters.guest.state, 'guard')
  assert.equal(fight.fighters.guest.x, before, '举盾时走不动')
  assert.ok(!events.includes('swing:guest:punch'), '举盾时不能出拳')
})

test('格挡：护盾磨光就破防，硬直更久', () => {
  const fight = face(createFight(), 10)
  fight.fighters.guest.shield = 4
  press(fight, 'guest', {guard: true})
  run(fight, 0.3)
  press(fight, 'host', {punch: true})
  const events = run(fight, 0.3)
  assert.ok(events.includes('block:host'))
  assert.ok(events.includes('break:host'))
  assert.equal(fight.fighters.guest.state, 'hit')
  assert.equal(fight.fighters.guest.shield, 0)
  assert.ok(fight.fighters.guest.t > 0 && fight.fighters.guest.t <= GUARD.breakStun)
})

test('格挡：不举盾时护盾慢慢回满', () => {
  const fight = createFight()
  fight.fighters.host.shield = 40
  press(fight, 'host', {})
  run(fight, 1)
  assert.ok(fight.fighters.host.shield > 40)
  run(fight, 5)
  assert.equal(fight.fighters.host.shield, GUARD.max)
})

test('完美格挡：近身招式被反震，出招的人自己硬直', () => {
  const fight = face(createFight(), 10)
  press(fight, 'host', {punch: true})
  press(fight, 'guest', {guard: true})
  const events = run(fight, 0.3)
  assert.ok(events.includes('parry:host'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp, '完美格挡不掉血')
  assert.equal(fight.fighters.host.state, 'hit', '出招的人被反震')
  assert.equal(fight.fighters.guest.shield, GUARD.max, '完美格挡不磨护盾')
})

test('完美格挡：飞行物原路弹回去，反过来打对手', () => {
  const fight = armed(face(createFight(), 24), 'host', [3, 6, 11])
  assert.equal(useSkill(fight, 'host', 3), true)
  press(fight, 'host', {})
  press(fight, 'guest', {})
  run(fight, 0.15)
  press(fight, 'guest', {guard: true})
  const events = run(fight, 0.4)
  assert.ok(events.includes('parry:host'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp)
  assert.equal(fight.shots[0].owner, 'guest', '飞行物换主人了')
  assert.ok(fight.shots[0].vx < 0, '掉头往回飞')

  const more = run(fight, 0.4)
  assert.ok(more.includes('hit:guest:shot'), '弹回去的屎应该打中房主')
  assert.equal(fight.fighters.host.hp, FIGHTER.maxHp - SHOTS.snipe.dmg)
})

/* ---------------- 闪避 ---------------- */

test('闪避：无敌帧内近身招式打不到', () => {
  const fight = face(createFight(), 10)
  press(fight, 'host', {punch: true})
  press(fight, 'guest', {dodge: true, left: true})
  const events = run(fight, 0.3)
  assert.ok(events.includes('dodge:guest'))
  assert.ok(events.includes('evade:host'))
  assert.ok(!events.some((e) => e.startsWith('hit:')), '闪掉了')
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp)
})

test('闪避：先滑一小段，无敌只有一小会儿，冷却中不能连用', () => {
  const fight = face(createFight(), 40)
  const before = fight.fighters.guest.x
  press(fight, 'guest', {dodge: true})
  const events = run(fight, 0.05)
  assert.ok(events.includes('dodge:guest'))
  assert.equal(fight.fighters.guest.state, 'dodge')
  assert.ok(fight.fighters.guest.invuln > 0)
  assert.ok(fight.fighters.guest.x > before, '没按方向就往后滑')

  run(fight, 0.35)
  assert.equal(fight.fighters.guest.invuln, 0, '无敌帧结束')
  assert.ok(fight.fighters.guest.dodgeCd > 0, '还在冷却')
  press(fight, 'guest', {})
  run(fight, 0.02)
  press(fight, 'guest', {dodge: true})
  assert.ok(!run(fight, 0.1).includes('dodge:guest'), '冷却中不能连闪')

  run(fight, DODGE.cd)
  press(fight, 'guest', {})
  run(fight, 0.02)
  press(fight, 'guest', {dodge: true})
  assert.ok(run(fight, 0.05).includes('dodge:guest'), '冷却好了可以再闪')
})

test('闪避：飞行物在无敌帧里直接穿过去，不消失', () => {
  const fight = armed(face(createFight(), 24), 'host', [3, 6, 11])
  useSkill(fight, 'host', 3)
  press(fight, 'host', {})
  press(fight, 'guest', {})
  run(fight, 0.2)
  press(fight, 'guest', {dodge: true, left: true})
  const events = run(fight, 0.25)
  assert.ok(events.includes('evade:host'))
  assert.equal(fight.fighters.guest.hp, FIGHTER.maxHp)
  assert.equal(fight.shots.length, 1, '屎还在飞')
})

/* ---------------- 顿帧 ---------------- */

test('顿帧：重击命中后整个画面停一下再继续', () => {
  const fight = face(createFight(), 10)
  press(fight, 'host', {kick: true})
  run(fight, 0.25)
  assert.ok(fight.freeze > 0, '命中重击后进入顿帧')
  const tick = fight.tick
  assert.deepEqual(step(fight), [], '顿帧期间什么都不发生')
  assert.equal(fight.tick, tick, '顿帧期间不推进')
  run(fight, 0.2)
  assert.ok(fight.tick > tick, '顿帧结束后继续')
})

test('顿帧：格挡和闪避不触发顿帧', () => {
  const blocked = face(createFight(), 10)
  press(blocked, 'guest', {guard: true})
  run(blocked, 0.3)
  press(blocked, 'host', {punch: true})
  run(blocked, 0.3)
  assert.equal(blocked.freeze, 0)

  const evaded = face(createFight(), 10)
  press(evaded, 'host', {punch: true})
  press(evaded, 'guest', {dodge: true, left: true})
  run(evaded, 0.3)
  assert.equal(evaded.freeze, 0)
})

/* ---------------- 人机 ---------------- */

test('人机：远处会靠近并放远程技能；近处出拳脚；硬直中不操作', () => {
  const far = planBotInput(createFight(), 'guest', 'hard', () => 0)
  assert.equal(far.left, true, '对手在左边，应该往左走')
  assert.ok(far.skill >= 1 && far.skill <= LOADOUT_SIZE, '远距离应该放远程技能（按技能槽）')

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

test('人机：只会用自己带的 3 个技能', () => {
  const fight = createFight()
  setLoadout(fight, 'guest', [1, 2, 7])
  for (let i = 0; i < 40; i++) {
    const plan = planBotInput(fight, 'guest', 'hard', () => (i % 7) / 7)
    if (!plan.skill) continue
    const n = fight.fighters.guest.loadout[plan.skill - 1]
    assert.ok([1, 2, 7].includes(n), `不该放 ${n} 号技能`)
  }
})

test('人机：对手出招时举盾；roll 落在闪避区间时闪避', () => {
  const threatened = face(createFight(), 10)
  threatened.fighters.host.state = 'punch'
  threatened.fighters.host.t = 0.2
  const guard = planBotInput(threatened, 'guest', 'hard', () => 0)
  assert.equal(guard.guard, true)
  assert.equal(guard.punch, false)

  const dodge = planBotInput(threatened, 'guest', 'hard', () => 0.7)
  assert.equal(dodge.dodge, true)
  assert.equal(dodge.right, true, '对手在左边，往右闪')

  // 没有威胁时不会白白举盾
  const calm = planBotInput(createFight(), 'guest', 'hard', () => 0)
  assert.equal(calm.guard, false)
  assert.equal(calm.dodge, false)
})

test('人机：飞行物飞过来时会防', () => {
  const fight = armed(face(createFight(), 24), 'host', [3, 6, 11])
  useSkill(fight, 'host', 3)
  press(fight, 'host', {})
  press(fight, 'guest', {})
  run(fight, 0.15)
  const plan = planBotInput(fight, 'guest', 'hard', () => 0)
  assert.equal(plan.guard, true)
})

/* ---------------- 快照 ---------------- */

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
    assert.equal(a.shield, Math.round(b.shield))
  }
  assert.equal(parsed.time, Math.round(fight.time))
  assert.equal(parsed.winner, fight.winner)
  assert.equal(parsed.reason, fight.reason)

  assert.equal(parseSnapshot(null), null)
  assert.equal(parseSnapshot({}), null)
  assert.equal(parseSnapshot({h: [1], g: 'x'}), null)
})

test('快照：格挡 / 闪避的效果编号和护盾也带过去', () => {
  const fight = face(createFight(), 10)
  press(fight, 'guest', {guard: true})
  run(fight, 0.3)
  press(fight, 'host', {punch: true})
  run(fight, 0.3)
  const parsed = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(fight))))
  assert.equal(parsed.fighters.guest.fxKind, 'block')
  assert.equal(parsed.fighters.guest.fx, fight.fighters.guest.fx)
  assert.equal(parsed.fighters.guest.shield, Math.round(fight.fighters.guest.shield))

  const dodge = face(createFight(), 10)
  press(dodge, 'guest', {dodge: true})
  run(dodge, 0.05)
  const parsedDodge = parseSnapshot(JSON.parse(JSON.stringify(snapshotOf(dodge))))
  assert.equal(parsedDodge.fighters.guest.state, 'dodge')
  assert.ok(parsedDodge.fighters.guest.invuln > 0)
})

test('同一份输入得到同一场战斗（确定性）', () => {
  const play = () => {
    const fight = face(createFight(), 30)
    for (let i = 0; i < 240; i++) {
      press(fight, 'host', {right: i % 60 < 30, punch: i % 45 === 0, kick: i % 70 === 10, guard: i % 90 > 70})
      press(fight, 'guest', {left: i % 80 < 40, jump: i % 50 === 5, punch: i % 55 === 20, dodge: i % 65 === 3})
      step(fight)
    }
    return JSON.stringify(snapshotOf(fight))
  }
  assert.equal(play(), play())
})
