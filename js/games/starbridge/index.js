import {createBridgeView} from './view.js'
import {createCountdown, createLoop} from '../../core/gamekit.js'
import {createTurnInput} from '../../core/turn-input.js'
import {createState, LEVELS, applyTurn} from './logic.js'
import {nextBridgeMove} from './bot.js'

export function createInitial(ctx) {
  const room = ctx.room()
  return createState(room.coopLevel || 0, room.startedAt)
}

export function mount(container, ctx) {
  let state = null
  let finished = false
  let lastBot = 0
  const input = createTurnInput(ctx, 'bridgeturn', applyTurn)
  const view = createBridgeView(container, ctx.role, i => {
    if (!state || !ctx.live() || state.result) return
    input.submit({roundId: state.roundId, i, version: state.turns[i]})
  })
  const countdown = createCountdown(ctx, view.stage)
  const bot = ctx.bot
    ? {
        update() {
          if (!ctx.live() || !state || performance.now() - lastBot < (ctx.bot?.level === 'hard' ? 580 : 1050))
            return
          const move = nextBridgeMove(state)
          if (move) {
            lastBot = performance.now()
            ctx.botSend('bridgeturn', move)
          }
        }
      }
    : null
  ctx.setBot(bot)
  const loop = createLoop(() => {
    countdown.update()
    bot?.update()
  })
  loop.start()
  return {
    onState(next, prev) {
      if (next?.t !== 'starbridge') return
      state = next
      view.display(next)
      if (prev?.t === next.t && next.left < prev.left) {
        ctx.audio.play('place')
        ctx.haptics.buzz(9)
      }
      if (next.result && !finished) {
        finished = true
        if (ctx.isHost)
          ctx.endRound(
            next.result,
            LEVELS[next.level].name +
              ' · ' +
              (next.result === 'team-win'
                ? '灯塔点亮，还剩 ' + next.left + ' 步'
                : '步数用尽，队友可以一起重试')
          )
      }
    },
    onAction: input.receive,
    destroy() {
      input.destroy()
      loop.destroy()
      countdown.destroy()
      view.destroy()
      ctx.setBot(null)
      container.replaceChildren()
    }
  }
}
