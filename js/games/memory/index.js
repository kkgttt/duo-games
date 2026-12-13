import {tableScene} from '../gomoku/scenery.js'
import {createState, flip, canFlip, noteFor} from './logic.js'
import {createMemoryView} from './view.js'
import {THEMES} from './cards.js'
import {createMemoryBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'

export function createInitial(ctx) {
  // 准备阶段双方同意交换先后手后，房间状态里的 first 会变成 'guest'
  const first = ctx?.room?.()?.first === 'guest' ? 'guest' : 'host'
  const variant = ctx?.room?.()?.variant
  return createState({first, variant})
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'memory-wrap'}))
  const view = createMemoryView(wrap.firstChild, {onFlip: (index) => requestFlip(index)})
  const tip = el('div', {class: 'tiny muted memory-tip'}, '')
  container.append(hud.node, wrap, tip)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  const backdrop = tableScene(wrap, 'orchard')
  const countdown = createCountdown(ctx, wrap)
  // 牌面按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const fit = fitBox(wrap.firstChild, {ratio: 1})
  // 房间里有人机时：它占客人座位，轮到自己会想一下再翻
  const bot = ctx.bot ? createMemoryBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  let state = null
  let finished = false
  let pending = -1 // 客人：已经发出去、还没被房主确认的那一张
  let pendingTimer = 0

  const myTurn = () => Boolean(state && !state.winner && ctx.live() && state.turn === myRole)

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `${THEMES[state?.variant]?.name ?? THEMES[0].name} · 第${room.round}局` : '')
    hud.setScore(state?.score?.[myRole] ?? 0, state?.score?.[theirRole] ?? 0)
    if (!state) return hud.setTurn('等待中', false)
    if (state.winner) {
      tip.textContent = noteFor(state)
      if (state.winner === 'draw') return hud.setTurn('平局', false)
      return hud.setTurn(state.winner === myRole ? '你赢了' : '你输了', state.winner === myRole)
    }
    hud.setTurn(myTurn() ? '轮到你' : '对方翻牌中', myTurn())
    tip.textContent = myTurn()
      ? '已集齐 ' + (state.score.host + state.score.guest) + ' / 8 对 · 配对揭开插画，再翻一对'
      : '已集齐 ' + (state.score.host + state.score.guest) + ' / 8 对 · 等对方翻牌'
  }

  async function hostFlip(role, index) {
    const result = flip(ctx.state(), role, index)
    if (!result.ok) {
      if (role !== ctx.role && ctx.otherId) ctx.send('notice', {text: result.error}, {target: ctx.otherId})
      return
    }
    await ctx.setState(result.state)
  }

  function requestFlip(index) {
    if (!myTurn() || pending >= 0) return
    if (!canFlip(state, myRole, index).ok) return
    if (ctx.isHost) {
      hostFlip(myRole, index)
    } else {
      pending = index
      ctx.send('flip', {i: index})
      // 房主没采纳（比如刚好轮到对方）时别让界面一直卡着
      clearTimeout(pendingTimer)
      pendingTimer = setTimeout(() => {
        pending = -1
      }, 700)
    }
  }

  /** 这一步发生了什么（用来放音效） */
  function eventOf(prev, next) {
    if (!prev || prev.moves === next.moves) return ''
    if (next.winner) return 'win'
    if (next.open.length === 2) return 'miss'
    if (next.score[prev.turn] > prev.score[prev.turn]) return 'match'
    return 'flip'
  }

  const loop = createLoop(() => {
    countdown.update()
    bot?.update()
  })
  loop.start()
  updateHud()

  return {
    review() {
      return state?.winner ? view.review() : null
    },

    postcard() {
      return state?.winner ? view.postcard(state, myRole) : null
    },

    onState(next, prev) {
      if (!next || next.t !== 'memory') return
      state = next
      pending = -1
      clearTimeout(pendingTimer)
      backdrop.choose(['orchard', 'sea', 'sky'][next.variant] || 'orchard')
      view.update(next)
      const event = eventOf(prev, next)
      if (event === 'match' || event === 'win') {
        for (const rect of view.matchedRects(prev, next)) {
          ctx.fx.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, '#eba92e', 6, 'star')
        }
        ctx.audio.play('glass')
        ctx.haptics.buzz(14)
      } else if (event === 'miss') {
        ctx.audio.play('wrong')
      } else if (event === 'flip') {
        ctx.audio.play('paper')
      }
      if (next.winner && !finished) {
        finished = true
        if (ctx.isHost) ctx.endRound(next.winner, noteFor(next))
      }
      updateHud()
    },

    onPhase() {
      updateHud()
    },

    onAction(name, data, from) {
      if (name === 'flip' && ctx.isHost) {
        hostFlip(ctx.roleOf(from), Number(data?.i))
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      backdrop.destroy()
      hud.destroy()
      fit()
      bot?.destroy()
      ctx.setBot?.(null)
      clearTimeout(pendingTimer)
      view.destroy()
      container.replaceChildren()
    }
  }
}
