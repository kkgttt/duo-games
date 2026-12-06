// 反应力抢答人机：纯逻辑的「什么时候拍」+ 一个按时间触发的薄外壳

/** 各难度的反应时间（毫秒）与抢跑概率 */
export const BOT_REACTION = {
  normal: {min: 330, max: 620, early: 0.12},
  hard: {min: 210, max: 320, early: 0.05}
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

/** 人机外壳：每一轮等待开始时定好时间，到点就拍（走和真实客人一样的动作入口） */
export function createReactBot({ctx, level = 'normal'}) {
  let timer = 0
  let plannedFor = null

  return {
    update() {
      const state = ctx.state()
      if (!state || state.winner || state.phase !== 'wait' || !ctx.live()) return
      if (state.goAt === plannedFor) return
      plannedFor = state.goAt
      clearTimeout(timer)
      const plan = planBuzz(state, ctx.now(), level)
      timer = setTimeout(() => {
        const current = ctx.state()
        if (!current || current.winner || current.goAt !== plannedFor || !ctx.live()) return
        ctx.botSend('buzz', {})
      }, plan.delay)
    },

    onAction() {},

    destroy() {
      clearTimeout(timer)
    }
  }
}
