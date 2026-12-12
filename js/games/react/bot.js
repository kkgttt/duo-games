// 反应力抢答人机：纯逻辑的「什么时候拍」+ 一个按时间触发的薄外壳

import {sampleBuzz} from './logic.js'

/** 各难度的反应时间（毫秒）、抢跑概率、看到炸弹还拍错的概率 */
export const BOT_REACTION = {
  normal: {min: 330, max: 620, early: 0.12, bomb: 0.2},
  hard: {min: 210, max: 320, early: 0.05, bomb: 0.06}
}

/**
 * 人机这一轮什么时候拍。
 * 返回 {delay, early}：delay 是从 now 算起还要等多少毫秒；early 表示这次是抢跑。
 */
export function planBuzz(state, now, level = 'normal', rng = Math.random) {
  const config = BOT_REACTION[level] || BOT_REACTION.normal
  const reaction = config.min + Math.floor(rng() * (config.max - config.min))
  if (rng() < config.early) {
    const ahead = 120 + Math.floor(rng() * 380)
    return {delay: Math.max(0, state.goAt - ahead - now), early: true}
  }
  return {delay: Math.max(0, state.goAt + reaction - now), early: false}
}

/** 亮出来的是炸弹时，人机这一次会不会还是拍下去（拍到会扣分） */
export function pressesBomb(level = 'normal', rng = Math.random) {
  const config = BOT_REACTION[level] || BOT_REACTION.normal
  return rng() < config.bomb
}

/** 人机外壳：每一轮等待开始时定好时间，到点就拍（走和真实客人一样的动作入口） */
export function createReactBot({ctx, level = 'normal'}) {
  let timer = 0
  let plannedFor = null

  return {
    update() {
      const state = ctx.state()
      if (!state || state.winner || state.phase !== 'wait' || !ctx.live()) return
      if (state.goAt === plannedFor?.goAt && state.round === plannedFor?.round) return
      plannedFor = state
      clearTimeout(timer)
      const plan = planBuzz(state, ctx.now(), level)
      timer = setTimeout(() => {
        const current = ctx.state()
        if (!current || current.winner || current.goAt !== state.goAt || current.round !== state.round || !ctx.live()) return
        // 亮的是炸弹：大概率忍住不拍（抢跑是另一回事，照拍）
        if (current.kind === 'bomb' && !plan.early && !pressesBomb(level)) return
        const elapsed = Math.round(ctx.now() - current.goAt)
        ctx.botSend('buzz', ctx.room?.()?.features === 3
          ? sampleBuzz(current, ctx.room().startedAt, elapsed)
          : {})
      }, plan.delay)
    },

    onAction() {},

    destroy() {
      clearTimeout(timer)
    }
  }
}
