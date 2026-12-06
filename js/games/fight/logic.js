// 横版格斗「大便超人」纯逻辑（无 DOM / 网络依赖）
// 坐标系：舞台宽 100、高 56；x 向右，y 向上，地面在 y = STAGE.floor。
// 房主权威：房主跑模拟，客人只发输入、收快照。
// 招式照 4399 版「大便超人」（Doodieman）来：1–11 号招式 + 12 号终极大招，外加轻拳 / 重脚两种普通攻击。

export const STAGE = {w: 100, h: 56, floor: 8}
export const FIGHTER = {w: 9, h: 20, speed: 13, jump: 46, gravity: 90, maxHp: 100}
export const STEP = 1 / 60
export const ROUND_MS = 60000
export const HIT_STUN = 0.22
export const ROLES = ['host', 'guest']

/** 普通攻击与近身招式：前摇 / 判定 / 收招（秒），range 是从自己身体边缘算起的攻击距离 */
export const ATTACKS = {
  punch: {startup: 0.1, active: 0.08, recovery: 0.16, range: 10, damage: 6, push: 5, lift: 0},
  kick: {startup: 0.2, active: 0.1, recovery: 0.26, range: 13, damage: 11, push: 10, lift: 4},
  smash: {startup: 0.26, active: 0.12, recovery: 0.4, range: 12, damage: 14, push: 7, lift: 9}
}

/** 飞行物（k 是快照里用的编号） */
export const SHOTS = {
  lob: {k: 1, vx: 17, vy: 22, g: 60, r: 2.2, dmg: 8, push: 4, lift: 3, life: 3, bounces: 0},
  low: {k: 2, vx: 36, vy: 0, g: 0, r: 1.8, dmg: 7, push: 5, lift: 0, life: 1.6, bounces: 0},
  snipe: {k: 3, vx: 42, vy: 0, g: 0, r: 1.8, dmg: 9, push: 5, lift: 0, life: 1.5, bounces: 0},
  giant: {k: 4, vx: 15, vy: 0, g: 0, r: 4.2, dmg: 16, push: 14, lift: 6, life: 4, bounces: 0},
  mine: {k: 5, vx: 12, vy: 14, g: 70, r: 2, dmg: 12, push: 8, lift: 7, life: 2.4, bounces: 0, fuse: 1.3},
  pellet: {k: 6, vx: 40, vy: 0, g: 0, r: 1.3, dmg: 3, push: 2, lift: 0, life: 1.2, bounces: 0},
  bounce: {k: 7, vx: 20, vy: 16, g: 70, r: 2.2, dmg: 9, push: 5, lift: 3, life: 4, bounces: 2},
  spread: {k: 8, vx: 30, vy: 0, g: 0, r: 1.7, dmg: 6, push: 3, lift: 0, life: 1.4, bounces: 0},
  ultra: {k: 9, vx: 34, vy: 0, g: 0, r: 2, dmg: 5, push: 3, lift: 1, life: 1.6, bounces: 0}
}
export const SHOT_BY_K = Object.values(SHOTS).reduce((map, shot) => {
  map[shot.k] = shot
  return map
}, {})

/** 技能表：n 是按键编号（1–12），cd 是冷却秒数 */
export const SKILLS = [
  {n: 1, key: 'flip', name: '空翻屎', cd: 2.4, kind: 'lob'},
  {n: 2, key: 'lie', name: '躺屎', cd: 2.6, kind: 'lie'},
  {n: 3, key: 'snipe', name: '命中屎', cd: 1.6, kind: 'shot'},
  {n: 4, key: 'giant', name: '巨屎', cd: 4.5, kind: 'shot'},
  {n: 5, key: 'dash', name: '屁冲天撞', cd: 3.2, kind: 'dash'},
  {n: 6, key: 'smash', name: '上头干屎', cd: 3, kind: 'smash'},
  {n: 7, key: 'mine', name: '屎雷', cd: 4, kind: 'mine'},
  {n: 8, key: 'gun', name: '大便枪', cd: 3.4, kind: 'burst'},
  {n: 9, key: 'bounce', name: '弹力屎', cd: 2.8, kind: 'lob'},
  {n: 10, key: 'chain', name: '连环屎', cd: 3.6, kind: 'spread'},
  {n: 11, key: 'combo', name: '综合连击', cd: 3.8, kind: 'combo'},
  {n: 12, key: 'ultimate', name: '终极大招', cd: 16, kind: 'burst'}
]
export const SKILL_COUNT = SKILLS.length

export const EMPTY_INPUT = {left: false, right: false, jump: false, punch: false, kick: false, skill: 0}

const BUSY = {punch: 1, kick: 1, smash: 1, hit: 1, cast: 1, lie: 1, dash: 1, combo: 1}

export function attackDuration(name) {
  const atk = ATTACKS[name]
  return atk ? atk.startup + atk.active + atk.recovery : 0
}

function makeFighter(x, facing) {
  return {
    x,
    y: STAGE.floor,
    vx: 0, // 自己走的横向速度
    vy: 0,
    kb: 0, // 被打飞的横向速度，会自己衰减
    facing,
    hp: FIGHTER.maxHp,
    state: 'idle', // idle | walk | jump | punch | kick | smash | cast | lie | dash | combo | hit | ko
    attack: '',
    t: 0, // 当前状态还剩多久（秒）
    hit: false, // 这一招是否已经打中过
    cd: new Array(SKILL_COUNT + 1).fill(0), // 每个技能的剩余冷却
    burst: null, // 连发：{n, every, t, kind}
    combo: 0, // 综合连击已经打出第几段
    lastSkill: 0, // 最近放的是几号技能（给画面冒招式名用）
    input: {...EMPTY_INPUT},
    prev: {...EMPTY_INPUT}
  }
}

/** 新开一回合：房主在左、面朝右；客人在右、面朝左 */
export function createFight() {
  return {
    t: 'fight',
    fighters: {host: makeFighter(30, 1), guest: makeFighter(70, -1)},
    skins: {host: '', guest: ''}, // 各自选的皮肤 id（只是外观，不影响判定）
    shots: [],
    time: ROUND_MS,
    winner: null,
    reason: '',
    tick: 0
  }
}

/** 记下某个人的输入（按键是否按住；skill 是这一帧按下的技能编号，0 表示没按） */
export function setInput(fight, role, input) {
  const fighter = fight?.fighters?.[role]
  if (!fighter || !input) return false
  fighter.input = {
    left: Boolean(input.left),
    right: Boolean(input.right),
    jump: Boolean(input.jump),
    punch: Boolean(input.punch),
    kick: Boolean(input.kick),
    skill: Number(input.skill) || 0
  }
  return true
}

/** 记下某个人选的皮肤（不认识的 id 交给上层校验，这里只存字符串） */
export function setSkin(fight, role, id) {
  if (!fight?.skins || !fight.fighters?.[role]) return false
  fight.skins[role] = typeof id === 'string' ? id : ''
  return true
}

function startAttack(fighter, name, role, events) {
  fighter.state = name
  fighter.attack = name
  fighter.t = attackDuration(name)
  fighter.hit = false
  events.push('swing:' + role + ':' + name)
}

function spawn(fight, role, kind, yOffset = 0, vyOverride = null) {
  const fighter = fight.fighters[role]
  const spec = SHOTS[kind]
  fight.shots.push({
    k: spec.k,
    owner: role,
    x: fighter.x + fighter.facing * (FIGHTER.w * 0.6),
    y: fighter.y + FIGHTER.h * 0.55 + yOffset,
    vx: spec.vx * fighter.facing,
    vy: vyOverride == null ? spec.vy : vyOverride,
    g: spec.g,
    r: spec.r,
    life: spec.life,
    bounces: spec.bounces,
    fuse: spec.fuse || 0,
    stuck: false
  })
}

/** 放技能。成功返回 true；冷却中、硬直中、站着放不了（比如躺屎）返回 false */
export function useSkill(fight, role, n) {
  const fighter = fight?.fighters?.[role]
  const skill = SKILLS[n - 1]
  if (!fighter || !skill || fight.winner) return false
  if (fighter.state === 'ko' || BUSY[fighter.state] || fighter.cd[n] > 0) return false
  const grounded = fighter.y <= STAGE.floor + 0.001
  if ((skill.kind === 'lie' || skill.kind === 'smash' || skill.kind === 'dash') && !grounded) return false
  if (skill.kind === 'lob' && skill.key === 'flip' && !grounded) return false

  fighter.cd[n] = skill.cd
  fighter.lastSkill = n
  const events = []
  switch (skill.kind) {
    case 'lob':
      if (skill.key === 'flip') fighter.vy = FIGHTER.jump * 0.75
      spawn(fight, role, skill.key === 'flip' ? 'lob' : 'bounce')
      fighter.state = 'cast'
      fighter.t = 0.22
      break
    case 'lie':
      spawn(fight, role, 'low', -FIGHTER.h * 0.5)
      fighter.state = 'lie'
      fighter.t = 0.45
      break
    case 'shot':
      spawn(fight, role, skill.key)
      fighter.state = 'cast'
      fighter.t = 0.22
      break
    case 'spread':
      for (const lift of [7, 0, -7]) spawn(fight, role, 'spread', 0, lift)
      fighter.state = 'cast'
      fighter.t = 0.26
      break
    case 'mine':
      spawn(fight, role, 'mine')
      fighter.state = 'cast'
      fighter.t = 0.22
      break
    case 'burst':
      fighter.burst = skill.key === 'gun' ? {n: 5, every: 0.09, t: 0, kind: 'pellet'} : {n: 9, every: 0.13, t: 0, kind: 'ultra'}
      fighter.state = 'cast'
      fighter.t = 0.3
      break
    case 'dash':
      fighter.state = 'dash'
      fighter.t = 0.32
      fighter.hit = false
      break
    case 'smash':
      startAttack(fighter, 'smash', role, events)
      break
    case 'combo':
      fighter.state = 'combo'
      fighter.t = 0.9
      fighter.combo = 0
      fighter.hit = false
      break
    default:
      return false
  }
  return true
}

function hurt(target, fromX, dmg, push, lift, role, tag, events) {
  target.hp = Math.max(0, target.hp - dmg)
  target.attack = ''
  target.burst = null
  target.state = target.hp <= 0 ? 'ko' : 'hit'
  target.t = HIT_STUN
  target.kb = push * (target.x >= fromX ? 1 : -1)
  if (lift) target.vy = Math.max(target.vy, lift)
  events.push('hit:' + role + ':' + tag)
}

/**
 * 推进一帧。返回事件数组：
 *   'jump:角色' | 'land:角色' | 'swing:角色:招式' | 'skill:角色:编号' | 'hit:角色:招式' | 'boom' | 'over:胜者'
 */
export function step(fight, dt = STEP) {
  const events = []
  if (!fight || fight.winner) return events
  const {host, guest} = fight.fighters

  for (const role of ROLES) {
    const fighter = fight.fighters[role]
    for (let i = 1; i <= SKILL_COUNT; i++) {
      if (fighter.cd[i] > 0) fighter.cd[i] = Math.max(0, fighter.cd[i] - dt)
    }
    const other = fight.fighters[role === 'host' ? 'guest' : 'host']
    const input = fighter.input
    const grounded = fighter.y <= STAGE.floor + 0.001

    if (BUSY[fighter.state] && fighter.state !== 'dash' && fighter.state !== 'combo') {
      fighter.t -= dt
      if (fighter.t <= 0) {
        fighter.state = 'idle'
        fighter.attack = ''
        fighter.t = 0
      }
    }
    if (fighter.state === 'dash') {
      fighter.t -= dt
      if (fighter.t <= 0) fighter.state = 'idle'
    }
    if (fighter.state === 'combo') {
      fighter.t -= dt
      if (fighter.t <= 0) {
        fighter.state = 'idle'
        fighter.combo = 0
      }
    }
    const busy = Boolean(BUSY[fighter.state])

    if (busy) {
      fighter.vx = fighter.state === 'dash' ? fighter.facing * 42 : 0
    } else {
      // 自动面向对手：触屏上不用自己转身
      if (Math.abs(other.x - fighter.x) > 0.5) fighter.facing = other.x > fighter.x ? 1 : -1
      // 技能：按下数字键的那一帧触发
      if (input.skill) {
        if (useSkill(fight, role, input.skill)) events.push('skill:' + role + ':' + input.skill)
      } else if (grounded) {
        // 普通攻击：按下的瞬间触发（拳优先于脚），只能站在地上出
        if (input.punch && !fighter.prev.punch) startAttack(fighter, 'punch', role, events)
        else if (input.kick && !fighter.prev.kick) startAttack(fighter, 'kick', role, events)
      }
      const free = fighter.state === 'idle' || fighter.state === 'walk' || fighter.state === 'jump'
      if (free) {
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
        fighter.vx = dir * FIGHTER.speed
        if (grounded && input.jump && !fighter.prev.jump) {
          fighter.vy = FIGHTER.jump
          events.push('jump:' + role)
        }
        if (!grounded || fighter.vy > 0) fighter.state = 'jump'
        else fighter.state = dir !== 0 ? 'walk' : 'idle'
      } else if (fighter.state !== 'dash') {
        fighter.vx = 0
      }
    }
    fighter.prev = {...input}

    // 连发：按节奏一颗一颗吐
    if (fighter.burst) {
      const burst = fighter.burst
      burst.t -= dt
      if (burst.t <= 0) {
        spawn(fight, role, burst.kind)
        burst.n -= 1
        burst.t = burst.every
        if (burst.n <= 0) fighter.burst = null
      }
    }
  }

  for (const role of ROLES) {
    const fighter = fight.fighters[role]
    fighter.x += (fighter.vx + fighter.kb) * dt
    fighter.kb *= 0.86
    if (Math.abs(fighter.kb) < 0.2) fighter.kb = 0
    if (fighter.y > STAGE.floor || fighter.vy > 0) {
      fighter.vy -= FIGHTER.gravity * dt
      fighter.y += fighter.vy * dt
      if (fighter.y <= STAGE.floor) {
        fighter.y = STAGE.floor
        fighter.vy = 0
        events.push('land:' + role)
      }
    }
    const half = FIGHTER.w / 2
    fighter.x = Math.min(STAGE.w - half, Math.max(half, fighter.x))
  }

  // 两人都站在地上时不能穿过对方（贴身就互相顶住）；跳起来可以从上面越过去换边
  const half = FIGHTER.w / 2
  const grounded = (fighter) => fighter.y <= STAGE.floor + 0.001
  if (grounded(host) && grounded(guest)) {
    const dx = guest.x - host.x
    if (Math.abs(dx) < FIGHTER.w) {
      const push = (FIGHTER.w - Math.abs(dx)) / 2
      const sign = dx >= 0 ? 1 : -1
      host.x -= sign * push
      guest.x += sign * push
      host.x = Math.min(STAGE.w - half, Math.max(half, host.x))
      guest.x = Math.min(STAGE.w - half, Math.max(half, guest.x))
    }
  }

  // 近身判定：先算谁打中谁，再一起结算——两人同时打中对方时不会偏向先算的那一方
  const hits = []
  for (const role of ROLES) {
    const fighter = fight.fighters[role]
    const other = fight.fighters[role === 'host' ? 'guest' : 'host']
    if (other.state === 'ko') continue
    if (fighter.state === 'punch' || fighter.state === 'kick' || fighter.state === 'smash') {
      const atk = ATTACKS[fighter.state]
      const elapsed = attackDuration(fighter.state) - fighter.t
      if (fighter.hit || elapsed < atk.startup || elapsed > atk.startup + atk.active) continue
      const ahead = (other.x - fighter.x) * fighter.facing
      const dy = Math.abs(other.y - fighter.y)
      if (ahead <= 0 || ahead > atk.range + FIGHTER.w / 2 || dy > FIGHTER.h * 0.8) continue
      fighter.hit = true
      hits.push({role, other, dmg: atk.damage, push: atk.push, lift: atk.lift, fromX: fighter.x, tag: fighter.state})
    } else if (fighter.state === 'combo') {
      // 综合连击：三段，每段一个判定窗口
      const elapsed = 0.9 - fighter.t
      const window = Math.min(2, Math.floor(elapsed / 0.26))
      if (window < fighter.combo || elapsed % 0.26 > 0.12) continue
      const ahead = (other.x - fighter.x) * fighter.facing
      const dy = Math.abs(other.y - fighter.y)
      if (ahead <= 0 || ahead > 11 + FIGHTER.w / 2 || dy > FIGHTER.h * 0.8) continue
      fighter.combo = window + 1
      const last = window === 2
      hits.push({role, other, dmg: last ? 8 : 5, push: last ? 9 : 3, lift: last ? 8 : 0, fromX: fighter.x, tag: 'combo'})
    } else if (fighter.state === 'dash' && !fighter.hit) {
      const dx = Math.abs(other.x - fighter.x)
      const dy = Math.abs(other.y - fighter.y)
      // 贴身穿不过去（两人会被顶在 FIGHTER.w 的间距上），所以「撞到」按刚好贴身算
      if (dx < FIGHTER.w + 1 && dy < FIGHTER.h * 0.7) {
        fighter.hit = true
        hits.push({role, other, dmg: 12, push: 12, lift: 6, fromX: fighter.x - fighter.facing, tag: 'dash'})
      }
    }
  }
  for (const hit of hits) {
    hurt(hit.other, hit.fromX, hit.dmg, hit.push, hit.lift, hit.role, hit.tag, events)
  }

  // 飞行物
  for (const shot of fight.shots) {
    shot.life -= dt
    if (shot.k === SHOTS.mine.k) {
      if (!shot.stuck) {
        shot.x += shot.vx * dt
        shot.y += shot.vy * dt
        shot.vy -= shot.g * dt
        if (shot.y <= STAGE.floor + shot.r) {
          shot.y = STAGE.floor + shot.r
          shot.stuck = true
          shot.vx = 0
          shot.vy = 0
          shot.g = 0
        }
      }
      shot.fuse -= dt
    } else {
      shot.x += shot.vx * dt
      shot.y += shot.vy * dt
      shot.vy -= shot.g * dt
      if (shot.y <= STAGE.floor + shot.r) {
        if (shot.bounces > 0) {
          shot.y = STAGE.floor + shot.r
          shot.vy = Math.abs(shot.vy) * 0.62
          shot.bounces -= 1
        } else if (shot.g > 0) {
          shot.life = 0
        } else {
          shot.y = STAGE.floor + shot.r
        }
      }
      if (shot.x < shot.r || shot.x > STAGE.w - shot.r) {
        if (shot.bounces > 0) {
          shot.vx = -shot.vx
          shot.x = Math.min(STAGE.w - shot.r, Math.max(shot.r, shot.x))
          shot.bounces -= 1
        } else {
          shot.life = 0
        }
      }
    }
    if (shot.life <= 0) continue

    const target = fight.fighters[shot.owner === 'host' ? 'guest' : 'host']
    if (target.state === 'ko') continue
    const spec = SHOT_BY_K[shot.k]
    const touching =
      Math.abs(target.x - shot.x) < FIGHTER.w / 2 + shot.r && shot.y > target.y - 1 && shot.y < target.y + FIGHTER.h + 1
    if (shot.k === SHOTS.mine.k) {
      // 地雷：踩到或者引信烧完就炸，范围伤害
      const near = Math.abs(target.x - shot.x) < 9 && Math.abs(target.y - shot.y) < FIGHTER.h
      if (touching || shot.fuse <= 0) {
        shot.life = 0
        events.push('boom')
        if (near) hurt(target, shot.x, spec.dmg, spec.push, spec.lift, shot.owner, 'mine', events)
      }
    } else if (touching) {
      shot.life = 0
      hurt(target, shot.x - Math.sign(shot.vx), spec.dmg, spec.push, spec.lift, shot.owner, 'shot', events)
    }
  }
  fight.shots = fight.shots.filter((shot) => shot.life > 0)

  if (host.hp <= 0 || guest.hp <= 0) {
    for (const role of ROLES) {
      if (fight.fighters[role].hp <= 0) fight.fighters[role].state = 'ko'
    }
    fight.winner = host.hp <= 0 && guest.hp <= 0 ? 'draw' : host.hp <= 0 ? 'guest' : 'host'
    fight.reason = 'ko'
    events.push('over:' + fight.winner)
    return events
  }

  fight.tick += 1
  fight.time -= dt * 1000
  if (fight.time <= 0) {
    fight.time = 0
    fight.reason = 'time'
    fight.winner = host.hp === guest.hp ? 'draw' : host.hp > guest.hp ? 'host' : 'guest'
    events.push('over:' + fight.winner)
  }
  return events
}

/** 结算文案 */
export function noteFor(fight) {
  if (!fight || !fight.winner) return ''
  const {host, guest} = fight.fighters
  if (fight.reason === 'time') return `时间到，剩余血量 ${host.hp} : ${guest.hp}`
  if (fight.winner === 'draw') return '两人同时倒地'
  return `剩余血量 ${host.hp} : ${guest.hp}`
}

const r1 = (value) => Math.round(value * 10) / 10

function pack(fighter) {
  return [
    r1(fighter.x),
    r1(fighter.y),
    fighter.facing,
    fighter.hp,
    fighter.state,
    Math.round(fighter.t * 1000),
    fighter.hit ? 1 : 0,
    fighter.lastSkill || 0
  ]
}

/** 房主发给客人的状态快照（角色、飞行物、冷却都压成数组） */
export function snapshotOf(fight) {
  return {
    n: fight.tick,
    ms: Math.round(fight.time),
    o: fight.winner,
    r: fight.reason,
    k: [fight.skins.host, fight.skins.guest],
    h: pack(fight.fighters.host),
    g: pack(fight.fighters.guest),
    p: fight.shots.map((shot) => [shot.k, r1(shot.x), r1(shot.y), r1(shot.vx), r1(shot.vy), shot.owner === 'host' ? 0 : 1, shot.stuck ? 1 : 0]),
    c: [fight.fighters.host.cd.map(r1), fight.fighters.guest.cd.map(r1)]
  }
}

/** 把快照还原成和模拟器一样的结构（客人只画不改） */
export function parseSnapshot(data) {
  if (!data || !Array.isArray(data.h) || !Array.isArray(data.g)) return null
  const fighter = (p, cd) => ({
    x: Number(p[0]) || 0,
    y: Number(p[1]) || 0,
    vx: 0,
    vy: 0,
    kb: 0,
    facing: p[2] === -1 ? -1 : 1,
    hp: Number(p[3]) || 0,
    state: String(p[4] || 'idle'),
    attack: '',
    t: (Number(p[5]) || 0) / 1000,
    hit: p[6] === 1,
    lastSkill: Number(p[7]) || 0,
    cd: Array.isArray(cd) ? cd.map((value) => Number(value) || 0) : new Array(SKILL_COUNT + 1).fill(0),
    burst: null,
    combo: 0,
    input: {...EMPTY_INPUT},
    prev: {...EMPTY_INPUT}
  })
  const shots = Array.isArray(data.p)
    ? data.p
        .filter((p) => Array.isArray(p) && SHOT_BY_K[p[0]])
        .map((p) => {
          const spec = SHOT_BY_K[p[0]]
          return {
            k: spec.k,
            owner: p[5] === 1 ? 'guest' : 'host',
            x: Number(p[1]) || 0,
            y: Number(p[2]) || 0,
            vx: Number(p[3]) || 0,
            vy: Number(p[4]) || 0,
            g: spec.g,
            r: spec.r,
            life: 1,
            bounces: 0,
            fuse: spec.fuse || 0,
            stuck: p[6] === 1
          }
        })
    : []
  return {
    t: 'fight',
    fighters: {host: fighter(data.h, data.c?.[0]), guest: fighter(data.g, data.c?.[1])},
    skins: {host: String(data.k?.[0] || ''), guest: String(data.k?.[1] || '')},
    shots,
    time: Number(data.ms) || 0,
    winner: data.o || null,
    reason: data.r || '',
    tick: Number(data.n) || 0
  }
}
