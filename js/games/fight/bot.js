// 大便超人的人机：纯逻辑的「这一步怎么打」+ 一个按节奏出招的薄外壳
import {EMPTY_INPUT} from './logic.js'

const RANGED = [3, 9, 4, 10, 8, 12] // 远程技能：命中屎、弹力屎、巨屎、连环屎、大便枪、终极大招
const CLOSE = [11, 6, 5] // 近身技能：综合连击、上头干屎、屁冲天撞

/**
 * 人机这一步的输入。level: 'normal' | 'hard'
 * - 太远就靠近，贴身了偶尔退一步
 * - 远距离挑一个冷却好的远程技能；近距离以拳脚为主，偶尔放近身技能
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
  if (gap > 14) plan[toward] = true
  else if (gap < 6 && rng() < 0.4) plan[away] = true

  const ready = (list) => list.filter((n) => me.cd[n] <= 0)
  if (gap > 16) {
    const ranged = ready(RANGED)
    if (ranged.length && rng() < (level === 'hard' ? 0.55 : 0.3)) {
      plan.skill = ranged[Math.floor(rng() * ranged.length)]
    }
  } else {
    const roll = rng()
    if (roll < 0.45) plan.punch = true
    else if (roll < 0.65) plan.kick = true
    else if (roll < 0.9) {
      const close = ready(CLOSE)
      if (close.length) plan.skill = close[Math.floor(rng() * close.length)]
    }
  }
  if (rng() < 0.08) plan.jump = true
  return plan
}

/**
 * 人机外壳：每隔一小段时间想一次，按「转 → 平移 → 落底」的顺序把招式打出去。
 * 动作走和真实客人一样的入口（fightin）。
 */
export function createFightBot({ctx, fight, level = 'normal'}) {
  const thinkMs = level === 'hard' ? 130 : 300
  let nextThink = 0
  let release = false

  return {
    update() {
      if (!ctx.live() || fight.winner) return
      const now = performance.now()
      if (now < nextThink) return
      nextThink = now + thinkMs
      const plan = planBotInput(fight, 'guest', level)
      if (release) {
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
