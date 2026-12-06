// 横版格斗「大便超人」纯逻辑（无 DOM / 网络依赖）
// 坐标系：舞台宽 100、高 56；x 向右，y 向上，地面在 y = STAGE.floor。
// 房主权威：房主跑模拟，客人只发输入、收快照。
// P1 只做核心可玩：移动 / 跳 / 轻拳 / 重脚 / 血条 / 回合。

export const STAGE = {w: 100, h: 56, floor: 8}
export const FIGHTER = {w: 9, h: 20, speed: 13, jump: 46, gravity: 90, maxHp: 100}
export const STEP = 1 / 60
export const ROUND_MS = 60000
export const HIT_STUN = 0.22
export const ROLES = ['host', 'guest']

/** 出招表：前摇 / 判定 / 收招（秒），range 是从自己身体边缘算起的攻击距离 */
export const ATTACKS = {
  punch: {startup: 0.1, active: 0.08, recovery: 0.16, range: 10, damage: 6, push: 5, lift: 0},
  kick: {startup: 0.2, active: 0.1, recovery: 0.26, range: 13, damage: 11, push: 10, lift: 4}
}

export const EMPTY_INPUT = {left: false, right: false, jump: false, punch: false, kick: false}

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
    state: 'idle', // idle | walk | jump | punch | kick | hit | ko
    attack: '',
    t: 0, // 当前状态还剩多久（秒）
    hit: false, // 这一招是否已经打中过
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
    time: ROUND_MS,
    winner: null,
    reason: '',
    tick: 0
  }
}

/** 记下某个人选的皮肤（不认识的 id 交给上层校验，这里只存字符串） */
export function setSkin(fight, role, id) {
  if (!fight?.skins || !fight.fighters?.[role]) return false
  fight.skins[role] = typeof id === 'string' ? id : ''
  return true
}

/** 记下某个人的输入（按键是否按住） */
export function setInput(fight, role, input) {
  const fighter = fight?.fighters?.[role]
  if (!fighter || !input) return false
  fighter.input = {
    left: Boolean(input.left),
    right: Boolean(input.right),
    jump: Boolean(input.jump),
    punch: Boolean(input.punch),
    kick: Boolean(input.kick)
  }
  return true
}

function startAttack(fighter, name, role, events) {
  fighter.state = name
  fighter.attack = name
  fighter.t = attackDuration(name)
  fighter.hit = false
  events.push('swing:' + role + ':' + name)
}

/**
 * 推进一帧。返回事件数组：
 *   'jump:角色' | 'land:角色' | 'swing:角色:招式' | 'hit:角色:招式' | 'over:胜者'
 */
export function step(fight, dt = STEP) {
  const events = []
  if (!fight || fight.winner) return events
  const {host, guest} = fight.fighters

  for (const role of ROLES) {
    const fighter = fight.fighters[role]
    const other = fight.fighters[role === 'host' ? 'guest' : 'host']
    const input = fighter.input
    const grounded = fighter.y <= STAGE.floor + 0.001

    if (fighter.state === 'punch' || fighter.state === 'kick' || fighter.state === 'hit') {
      fighter.t -= dt
      if (fighter.t <= 0) {
        fighter.state = 'idle'
        fighter.attack = ''
        fighter.t = 0
      }
    }
    const busy = fighter.state === 'punch' || fighter.state === 'kick' || fighter.state === 'hit'

    if (busy) {
      fighter.vx = 0
    } else {
      // 自动面向对手：触屏上不用自己转身
      if (Math.abs(other.x - fighter.x) > 0.5) fighter.facing = other.x > fighter.x ? 1 : -1
      // 出招：按下的瞬间触发（拳优先于脚），只能站在地上出
      if (grounded) {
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
      } else {
        fighter.vx = 0
      }
    }
    fighter.prev = {...input}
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

  // 判定：前摇结束后的判定帧里，对手在前方攻击距离内就打中。
  // 先把这一帧谁打中谁都算出来，再一起结算——这样两人同时打中对方时不会偏向先算的那一方。
  const hits = []
  for (const role of ROLES) {
    const fighter = fight.fighters[role]
    if (fighter.state !== 'punch' && fighter.state !== 'kick') continue
    const atk = ATTACKS[fighter.state]
    const elapsed = attackDuration(fighter.state) - fighter.t
    if (fighter.hit || elapsed < atk.startup || elapsed > atk.startup + atk.active) continue
    const other = fight.fighters[role === 'host' ? 'guest' : 'host']
    if (other.state === 'ko') continue
    const ahead = (other.x - fighter.x) * fighter.facing
    const dy = Math.abs(other.y - fighter.y)
    if (ahead <= 0 || ahead > atk.range + FIGHTER.w / 2 || dy > FIGHTER.h * 0.8) continue
    hits.push({role, other, atk, name: fighter.state})
  }

  const downed = []
  for (const {role, other, atk, name} of hits) {
    fight.fighters[role].hit = true
    other.hp = Math.max(0, other.hp - atk.damage)
    other.attack = ''
    other.state = 'hit'
    other.t = HIT_STUN
    other.kb = atk.push * fight.fighters[role].facing
    if (atk.lift) other.vy = Math.max(other.vy, atk.lift)
    events.push('hit:' + role + ':' + name)
    if (other.hp <= 0) downed.push(role)
  }

  if (downed.length) {
    for (const role of ROLES) {
      if (fight.fighters[role].hp <= 0) fight.fighters[role].state = 'ko'
    }
    fight.winner = downed.length === 2 ? 'draw' : downed[0]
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

function pack(fighter) {
  return [
    Math.round(fighter.x * 10) / 10,
    Math.round(fighter.y * 10) / 10,
    fighter.facing,
    fighter.hp,
    fighter.state,
    Math.round(fighter.t * 1000),
    fighter.hit ? 1 : 0
  ]
}

/** 房主发给客人的状态快照（两个角色各压成一个数组） */
export function snapshotOf(fight) {
  return {
    n: fight.tick,
    ms: Math.round(fight.time),
    o: fight.winner,
    r: fight.reason,
    k: [fight.skins.host, fight.skins.guest],
    h: pack(fight.fighters.host),
    g: pack(fight.fighters.guest)
  }
}

/** 把快照还原成和模拟器一样的结构（客人只画不改） */
export function parseSnapshot(data) {
  if (!data || !Array.isArray(data.h) || !Array.isArray(data.g)) return null
  const fighter = (p) => ({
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
    input: {...EMPTY_INPUT},
    prev: {...EMPTY_INPUT}
  })
  return {
    t: 'fight',
    fighters: {host: fighter(data.h), guest: fighter(data.g)},
    skins: {host: String(data.k?.[0] || ''), guest: String(data.k?.[1] || '')},
    time: Number(data.ms) || 0,
    winner: data.o || null,
    reason: data.r || '',
    tick: Number(data.n) || 0
  }
}
