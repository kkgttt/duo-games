import {createState, tick, buzz, isGo, noteFor, WIN_SCORE, sampleBuzz, collectBuzz, judgeBuzz, GRACE_MS} from './logic.js'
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
  const {startedAt, features} = ctx.room()
  const fair = features === 3
  let lit = false
  let lampAt = null
  let lampFor = null
  let submitted = null
  let pending = null
  let timer = 0
  let committing = false

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局 · 先得 ${WIN_SCORE} 分` : '')
    hud.setScore(state?.score?.[myRole] ?? 0, state?.score?.[theirRole] ?? 0)
    const now = ctx.now()
    lit = isGo(state, now)
    view.update(state, now, myRole)
    // 本机第一次呈现灯色时起算。重复快照、后到的 go 包均不能重置秒表。
    if (!lit || document.hidden) lampAt = null
    else if (lampAt == null || lampFor !== state.goAt) {
      lampFor = state.goAt
      lampAt = performance.now()
      ctx.audio.play(state.kind === 'bomb' ? 'tick' : 'glass')
    }
    if (!state) return hud.setTurn('等待中', false)
    if (state.winner) {
      return hud.setTurn(state.winner === myRole ? '你赢了' : '你输了', state.winner === myRole)
    }
    const bomb = lit && state.kind === 'bomb'
    hud.setTurn(bomb ? '别拍！' : lit ? '拍！' : '等待…', lit && !bomb)
  }

  function settle() {
    const next = judgeBuzz(ctx.state(), pending, ctx.now(), performance.now())
    if (!next || committing || !ctx.live() || finished) return
    clearTimeout(timer)
    pending = null
    committing = true
    ctx.setState(next).catch(() => {}).finally(() => { committing = false })
  }

  async function hostBuzz(role, packet) {
    if (!ctx.live() || finished || committing) return
    if (fair) {
      const clock = performance.now()
      const submission = collectBuzz(ctx.state(), startedAt, pending, role, packet, ctx.now(), clock)
      if (pending === submission) return
      if (!pending) timer = setTimeout(settle, Math.ceil(submission.deadline - clock))
      pending = submission
      settle()
      return
    }
    const result = buzz(ctx.state(), role, ctx.now())
    if (!result.ok) return
    await ctx.setState(result.state)
  }

  function tap(event) {
    if (!state || finished || !ctx.live() || document.hidden) return
    const now = ctx.now()
    const elapsed = lampAt == null ? Math.min(-1, now - state.goAt) : performance.now() - lampAt
    if (fair && (submitted === state.round || (state.last && now - state.lastAt < GRACE_MS))) return
    submitted = state.round
    const packet = fair ? sampleBuzz(state, startedAt, elapsed) : {}
    view.flashTap(event)
    ctx.audio.play('click')
    if (ctx.isHost) hostBuzz(myRole, packet)
    else ctx.send('buzz', packet)
  }

  /** 这一步发生了什么（用来放音效） */
  function eventOf(prev, next) {
    if (!prev || prev.seq === next.seq) return ''
    if (next.winner) return 'over'
    if (next.phase === 'go') return ''
    if (next.last?.timeout || next.last?.tied) return 'timeout'
    if (next.last?.bomb) return 'bomb'
    if (next.last?.early) return 'early'
    return 'win'
  }

  const loop = createLoop(() => {
    countdown.update()
    if (ctx.isHost && !finished && ctx.live()) {
      if (pending) settle()
      else if (!committing) {
        const result = tick(ctx.state(), ctx.now())
        if (result.changed) ctx.setState(result.state).catch(() => {})
      }
    }
    bot?.update()
    if (lit !== isGo(state, ctx.now()) || (lit && lampAt == null)) updateHud()
  })
  loop.start()
  updateHud()

  return {
    onState(next, prev) {
      if (!next || next.t !== 'react') return
      state = next
      const event = eventOf(prev, next)
      if (event === 'early') {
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
        if (from === ctx.otherId) hostBuzz(ctx.roleOf(from), data)
      }
    },

    postcard() {
      return view.postcard(state, myRole)
    },

    destroy() {
      clearTimeout(timer)
      pending = null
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
