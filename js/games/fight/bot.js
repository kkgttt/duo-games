// 大便超人的人机：纯逻辑的「这一步怎么打」+ 一个按节奏出招的薄外壳
import {EMPTY_INPUT, ATTACKS, FIGHTER, STAGE} from './logic.js'

// 按「适合什么距离」给技能分个类；人机只会用自己带的 3 个
const RANGED = [3, 9, 4, 10, 8, 12, 1, 7, 2] // 远程：命中屎、弹力屎、巨屎、连环屎、大便枪、终极大招…
const CLOSE = [11, 6, 5] // 近身：综合连击、上头干屎、屁冲天撞

/** 对手这一下会不会打到我（用来决定要不要格挡 / 闪避） */
function incomingThreat(fight, role, me, other) {
  const gap = Math.abs(other.x - me.x)
  const facingMe = (me.x - other.x) * other.facing > 0
  // 近身出招：前摇里就来得及反应
  if (facingMe && (other.state === 'punch' || other.state === 'kick' || other.state === 'smash' || other.state === 'combo')) {
    const range = ATTACKS[other.state]?.range ?? 11
    if (gap < range + FIGHTER.w / 2 + 3) return true
  }
  if (other.state === 'dash' && gap < 24) return true
  // 飞行物：正朝我飞过来，而且已经不远了
  for (const shot of fight.shots || []) {
    if (shot.owner === role) continue
    const toward = (me.x - shot.x) * shot.vx > 0
    if (!toward) continue
    if (Math.abs(me.x - shot.x) > 18) continue
    if (shot.y < me.y - 2 || shot.y > me.y + FIGHTER.h + 2) continue
    return true
  }
  return false
}

/**
 * 人机这一步的输入。level: 'normal' | 'hard'
 * - 有东西要打过来：按概率举盾，偶尔闪避
 * - 太远就靠近，贴身了偶尔退一步
 * - 远距离挑一个冷却好的远程技能；近距离以拳脚为主，偶尔放近身技能（都只用自己带的 3 个）
 */
export function planBotInput(fight, role, level = 'normal', rng = Math.random) {
  const plan = {...EMPTY_INPUT}
  const me = fight?.fighters?.[role]
  const other = fight?.fighters?.[role === 'host' ? 'guest' : 'host']
  if (!me || !other || fight.winner || me.state === 'ko' || other.state === 'ko') return plan
  const free = me.state === 'idle' || me.state === 'walk' || me.state === 'jump'
  if (!free) return plan

  const gap = Math.abs(other.x - me.x)
  const toward = other.x > me.x ? 'right' : 'left'
  const away = other.x > me.x ? 'left' : 'right'

  if (incomingThreat(fight, role, me, other)) {
    const guardChance = level === 'hard' ? 0.6 : 0.3
    const roll = rng()
    if (roll < guardChance) {
      plan.guard = true
      return plan
    }
    if (roll < guardChance + (level === 'hard' ? 0.25 : 0.1) && me.dodgeCd <= 0 && me.y <= STAGE.floor + 0.001) {
      plan.dodge = true
      plan[away] = true
      return plan
    }
  }

  if (gap > 14) plan[toward] = true
  else if (gap < 6 && rng() < 0.4) plan[away] = true

  const ready = (list) => list.filter((n) => me.cd[n] <= 0 && me.loadout.includes(n))
  const slotOf = (n) => me.loadout.indexOf(n) + 1
  if (gap > 16) {
    const ranged = ready(RANGED)
    if (ranged.length && rng() < (level === 'hard' ? 0.55 : 0.3)) {
      plan.skill = slotOf(ranged[Math.floor(rng() * ranged.length)])
    }
  } else {
    const roll = rng()
    if (roll < 0.45) plan.punch = true
    else if (roll < 0.65) plan.kick = true
    else if (roll < 0.9) {
      const close = ready(CLOSE)
      if (close.length) plan.skill = slotOf(close[Math.floor(rng() * close.length)])
    }
  }
  if (rng() < 0.08) plan.jump = true
  return plan
}

/**
 * 人机外壳：每隔一小段时间想一次，按「转 → 平移 → 落底」的顺序把招式打出去。
 * 举盾要按住，所以会连着举两拍。动作走和真实客人一样的入口（fightin）。
 */
export function createFightBot({ctx, fight, level = 'normal'}) {
  const thinkMs = level === 'hard' ? 130 : 300
  let nextThink = 0
  let release = false
  let guardLeft = 0

  return {
    update() {
      if (!ctx.live() || fight.winner) return
      const now = performance.now()
      if (now < nextThink) return
      nextThink = now + thinkMs
      const plan = planBotInput(fight, 'guest', level)
      if (guardLeft > 0) {
        // 盾还举着：这一拍继续举，别的不按
        guardLeft -= 1
        plan.punch = false
        plan.kick = false
        plan.skill = 0
        plan.dodge = false
        plan.guard = true
      } else if (plan.guard) {
        guardLeft = 1
      } else if (release) {
        // 上一拍按下了攻击键，这一拍先松开（出招看的是按下的那一刻）
        plan.punch = false
        plan.kick = false
        plan.skill = 0
        release = false
      } else if (plan.punch || plan.kick || plan.skill) {
        release = true
      }
      ctx.botSend('fightin', plan)
    },

    onAction() {},

    destroy() {}
  }
}
