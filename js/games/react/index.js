import {createState, tick, buzz, isGo, noteFor, WIN_SCORE} from './logic.js'
import {createReactView} from './view.js'
import {createReactBot} from './bot.js'
import {createHud, createCountdown, createLoop} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'

export function createInitial(ctx) {
  return createState({now: ctx?.now?.() ?? Date.now()})
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'react-wrap'}))
  const view = createReactView(wrap.firstChild, {onTap: () => tap()})
  const tip = el('div', {class: 'tiny muted react-tip'}, '灯变绿再拍，得 1 分；亮出炸弹别拍，拍到扣 1 分；提前拍算抢跑扣 1 分；一直没人拍会自动下一题')
  container.append(hud.node, wrap, tip)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  const countdown = createCountdown(ctx, wrap)
  // 房间里有人机时：它占客人座位，每一轮定好时间自己拍
  const bot = ctx.bot ? createReactBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  let state = null
  let finished = false

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局 · 先得 ${WIN_SCORE} 分` : '')
    hud.setScore(state?.score?.[myRole] ?? 0, state?.score?.[theirRole] ?? 0)
    if (!state) return hud.setTurn('等待中', false)
    if (state.winner) {
      return hud.setTurn(state.winner === myRole ? '你赢了' : '你输了', state.winner === myRole)
    }
    const go = isGo(state, ctx.now())
    const bomb = go && state.kind === 'bomb'
    hud.setTurn(bomb ? '别拍！' : go ? '拍！' : '等待…', go && !bomb)
  }

  async function hostBuzz(role) {
    const result = buzz(ctx.state(), role, ctx.now())
    if (!result.ok) return
    await ctx.setState(result.state)
  }

  function tap() {
    if (!state || finished || !ctx.live()) return
    view.flashTap()
    ctx.audio.play('click')
    if (ctx.isHost) hostBuzz(myRole)
    else ctx.send('buzz', {})
  }

  /** 这一步发生了什么（用来放音效） */
  function eventOf(prev, next) {
    if (!prev || prev.seq === next.seq) return ''
    if (next.winner) return 'over'
    if (next.last?.timeout) return 'timeout'
    if (next.last?.bomb) return 'bomb'
    if (next.phase === 'go') return 'go'
    if (next.last?.early) return 'early'
    return 'win'
  }

  const loop = createLoop(() => {
    countdown.update()
    if (ctx.isHost && !finished && ctx.live()) {
      const current = ctx.state()
      const result = tick(current, ctx.now())
      if (result.changed) ctx.setState(result.state).catch(() => {})
    }
    bot?.update()
    view.update(state, ctx.now(), myRole)
    updateHud()
  })
  loop.start()
  updateHud()

  return {
    onState(next, prev) {
      if (!next || next.t !== 'react') return
      state = next
      const event = eventOf(prev, next)
      if (event === 'go') {
        ctx.audio.play('start')
      } else if (event === 'early') {
        ctx.audio.play('wrong')
        ctx.haptics.buzz([20, 30, 20])
      } else if (event === 'bomb') {
        ctx.audio.play('goal')
        ctx.haptics.buzz([50, 40, 80])
      } else if (event === 'timeout') {
        ctx.audio.play('wall')
      } else if (event === 'win') {
        ctx.audio.play('correct')
        ctx.haptics.buzz(14)
      }
      if (next.winner && !finished) {
        finished = true
        ctx.audio.play('goal')
        ctx.haptics.buzz([30, 30, 60])
        if (ctx.isHost) ctx.endRound(next.winner, noteFor(next))
      }
      updateHud()
    },

    onPhase() {
      updateHud()
    },

    onAction(name, data, from) {
      if (name === 'buzz' && ctx.isHost) {
        hostBuzz(ctx.roleOf(from))
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      bot?.destroy()
      ctx.setBot?.(null)
      view.destroy()
      container.replaceChildren()
    }
  }
}
