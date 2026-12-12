import {createState, tick, buzz, isGo, noteFor, WIN_SCORE} from './logic.js'
import {createReactView} from './view.js'
import {createReactBot} from './bot.js'
import {createHud, createCountdown, createLoop} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'

export function createInitial(ctx) {
  // 倒计时结束才进入随机等待，第一轮信号不能藏在倒计时里。
  return createState({now: Math.max(ctx?.room?.()?.startedAt || 0, ctx?.now?.() ?? Date.now())})
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'react-wrap'}))
  const view = createReactView(wrap.firstChild, {onTap: tap, fx: ctx.fx})
  const tip = el('div', {class: 'tiny muted react-tip'}, '绿灯抢拍 +1，拍中炸弹 −1，抢跑有分才扣。')
  container.append(hud.node, wrap, tip)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  const countdown = createCountdown(ctx, wrap)
  // 房间里有人机时：它占客人座位，每一轮定好时间自己拍
  const bot = ctx.bot ? createReactBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  let state = null
  let finished = false
  let lit = false

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局 · 先得 ${WIN_SCORE} 分` : '')
    hud.setScore(state?.score?.[myRole] ?? 0, state?.score?.[theirRole] ?? 0)
    const now = ctx.now()
    lit = isGo(state, now)
    view.update(state, now, myRole)
    if (!state) return hud.setTurn('等待中', false)
    if (state.winner) {
      return hud.setTurn(state.winner === myRole ? '你赢了' : '你输了', state.winner === myRole)
    }
    const bomb = lit && state.kind === 'bomb'
    hud.setTurn(bomb ? '别拍！' : lit ? '拍！' : '等待…', lit && !bomb)
  }

  async function hostBuzz(role) {
    if (!ctx.live() || finished) return
    const result = buzz(ctx.state(), role, ctx.now())
    if (!result.ok) return
    await ctx.setState(result.state)
  }

  function tap(event) {
    if (!state || finished || !ctx.live()) return
    view.flashTap(event)
    ctx.audio.play('click')
    if (ctx.isHost) hostBuzz(myRole)
    else ctx.send('buzz', {})
  }

  /** 这一步发生了什么（用来放音效） */
  function eventOf(prev, next) {
    if (!prev || prev.seq === next.seq) return ''
    if (next.winner) return 'over'
    if (next.phase === 'go') return 'go'
    if (next.last?.timeout) return 'timeout'
    if (next.last?.bomb) return 'bomb'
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
    if (lit !== isGo(state, ctx.now())) updateHud()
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
