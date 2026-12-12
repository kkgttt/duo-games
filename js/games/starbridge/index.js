import {createBridgeView} from './view.js'
import {createCountdown, createLoop} from '../../core/gamekit.js'
import {createTurnInput} from '../../core/turn-input.js'
import {createState, LEVELS, applyTurn, canNudge} from './logic.js'
import {bridgePrint} from './islands.js'
import {nextBridgeMove} from './bot.js'

export function createInitial(ctx) {
  const room = ctx.room()
  const level = room.coopLevel || 0
  return createState(room.contentVersion === 2 || level < 3 ? level : 0, room.startedAt)
}

export function mount(container, ctx) {
  let state = null
  let finished = false
  let lastBot = 0
  let sent = -Infinity
  let received = -Infinity
  const hints = ctx.room().features === 3 && !ctx.bot
  const input = createTurnInput(ctx, 'bridgeturn', applyTurn)
  const view = createBridgeView(container, ctx, i => {
    if (!state || !ctx.live() || state.result) return
    const move = {roundId: state.roundId, i, version: state.turns[i]}
    if (LEVELS[state.level].cells[i]?.role === ctx.role) return input.submit(move)
    if (!hints) return
    const now = performance.now()
    if (!canNudge(state, ctx.role, move, now, sent)) {
      if (now - sent < 2000) view.cooldown()
      return
    }
    sent = now
    ctx.send('bridgehint', move)
    view.nudge(i, true)
  }, hints)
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
    view.update()
    bot?.update()
  })
  loop.start()
  return {
    onState(next) {
      if (next?.t !== 'starbridge') return
      const moved = state && next.roundId === state.roundId && next.left < state.left
      state = next
      view.display(next, moved)
      if (moved) {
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
    postcard: () => bridgePrint(state),
    onAction(name, data, from) {
      if (name !== 'bridgehint') return input.receive(name, data, from)
      if (!hints || !ctx.live() || !from || from !== ctx.otherId) return
      const now = performance.now()
      if (!canNudge(state, ctx.role === 'host' ? 'guest' : 'host', data, now, received)) return
      received = now
      view.nudge(data.i, false)
    },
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
