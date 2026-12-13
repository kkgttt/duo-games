import {tableScene} from '../gomoku/scenery.js'
import {pressToPlay, keepsake} from '../gomoku/tabletop.js'
import {createState, applyMove, score, completedBoxes} from './logic.js'
import {createDotsView} from './view.js'
import {createDotsBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {el, toast} from '../../core/ui.js'

export function createInitial(ctx) {
  // 准备阶段双方同意交换先后手后，房间状态里的 first 会变成 'guest'
  const first = ctx?.room?.()?.first === 'guest' ? 'guest' : 'host'
  return createState({first})
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '点格棋棋盘'})
  const wrap = el('div', {class: 'stage stage--board'}, el('div', {class: 'dots-wrap'}, canvas))
  const board = wrap.firstChild
  const legend = el(
    'div',
    {class: 'dots-legend'},
    el(
      'span',
      {class: 'dots-legend__item'},
      el('i', {class: 'dots-legend__dot dots-legend__dot--black'}),
      '绿圈（先手）'
    ),
    el(
      'span',
      {class: 'dots-legend__item'},
      el('i', {class: 'dots-legend__dot dots-legend__dot--white'}),
      '橙叉（后手）'
    )
  )
  const tip = el('div', {class: 'tiny muted dots-tip'}, '')
  container.append(hud.node, wrap, legend, tip)

  const view = createDotsView(canvas, ctx.fx)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const releaseSizing = fitBox(board, {ratio: 1, onResize: () => view.draw()})
  // 房间里有人机时：它占客人座位，轮到自己会想一下再连
  const bot = ctx.bot ? createDotsBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)
  const backdrop = tableScene(wrap, 'ledger')
  const countdown = createCountdown(ctx, wrap)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  let state = null
  let finished = false
  let combo = 0
  let bestCombo = 0
  let pending = null // 客人：已经发出去、还没被房主确认的那条边
  let pendingTimer = 0

  const myTurn = () => Boolean(state && !state.winner && ctx.live() && state.turn === myRole)

  function noteFor(next) {
    const s = score(next)
    const blackRole = next.first === 'guest' ? 'guest' : 'host'
    const whiteRole = blackRole === 'host' ? 'guest' : 'host'
    return `绿圈 ${s[blackRole]} : ${s[whiteRole]} 橙叉`
  }

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    const s = score(state)
    const blackRole = state && state.first === 'guest' ? 'guest' : 'host'
    hud.setScore(s[myRole], s[theirRole])
    hud.setLabel(room ? `你执${blackRole === myRole ? '绿圈' : '橙叉'}` : '')
    if (!state) return hud.setTurn('等待中', false)
    if (state.winner) {
      tip.textContent = noteFor(state)
      if (state.winner === 'draw') return hud.setTurn('平局', false)
      return hud.setTurn(state.winner === myRole ? '你赢了' : '你输了', state.winner === myRole)
    }
    const turn = myTurn() ? '轮到你' : '对方思考中'
    const gain = combo > 1 ? `${combo}连击` : '得分'
    hud.setTurn(combo ? `${myTurn() ? '你' : '对方'}${gain} · 继续` : turn, myTurn())
    tip.classList.toggle('streak', combo > 1)
    tip.textContent = combo > 1 ? ('连收 ' + combo + ' 格 · ' + (myTurn() ? '再连一笔' : '对方继续')) : myTurn()
      ? '按住选边，松手连线，围成格子再连一次'
      : '等对方连边…'
  }

  /** 房主落子：改权威状态 */
  async function commitMove(role, type, r, c) {
    const result = applyMove(ctx.state(), role, type, r, c)
    if (!result.ok) {
      if (role !== ctx.role && ctx.otherId) ctx.send('notice', {text: result.error}, {target: ctx.otherId})
      return
    }
    await ctx.setState(result.state)
  }

  /** 自己点了一条边 */
  function requestEdge(type, r, c) {
    if (!myTurn() || pending) return
    const current = ctx.state()
    if (!current) return
    const check = applyMove(current, myRole, type, r, c)
    if (!check.ok) {
      toast(check.error)
      return
    }
    if (ctx.isHost) {
      commitMove(myRole, type, r, c)
      return
    }
    // 客人：先本地画一条待确认的边，等房主确认
    pending = {type, r, c}
    view.setPending(pending)
    ctx.send('dots', {type, r, c})
    ctx.audio.play('click')
    // 房主没采纳（比如刚好轮到对方）时别让界面一直卡着
    clearTimeout(pendingTimer)
    pendingTimer = setTimeout(() => {
      pending = null
      view.setPending(null)
    }, 900)
  }

  const pointer = pressToPlay(canvas, view, {
    enabled: () => myTurn() && !pending,
    pick: view.edgeFromEvent,
    center: edge => view.edgeCenter(edge.type, edge.r, edge.c),
    label: edge => edge.type === 'h' ? '横线' : '竖线',
    submit: edge => requestEdge(edge.type, edge.r, edge.c)
  })

  const loop = createLoop(() => {
    countdown.update()
    bot?.update()
    if (view.isAnimating()) view.draw()
  })
  loop.start()

  updateHud()
  view.draw()

  return {
    postcard() {
      if (!state?.winner) return null
      return keepsake(canvas, view, noteFor(state) + (bestCombo > 1 ? ' · 最高 ' + bestCombo + ' 连击' : ''))
    },

    onState(next, prev) {
      if (!next || next.t !== 'dots') return
      if (state?.moves !== next.moves) pointer.reset()
      state = next
      pending = null
      clearTimeout(pendingTimer)
      view.setState(next)
      view.setPending(null)
      if (next.lastEdge && prev?.moves + 1 === next.moves) {
        const {type, r, c} = next.lastEdge
        const completed = completedBoxes(prev, type, r, c)
        combo = completed.length ? combo + completed.length : 0
        bestCombo = Math.max(bestCombo, combo)
        if (!document.hidden) {
          view.animate(next.lastEdge, completed)
          ctx.audio.play(combo ? 'correct' : 'paper')
          ctx.haptics.buzz(combo ? 16 : 9)
          const [x, y] = view.edgeCenter(type, r, c)
          const rect = canvas.getBoundingClientRect()
          ctx.fx.burst(rect.left + x, rect.top + y, combo ? '#edac22' : '#315e4d', combo ? 9 : 4, combo ? 'star' : 'ink')
        }
      } else if (prev?.moves !== next.moves) combo = 0
      if (next.winner && !finished) {
        finished = true
        if (ctx.isHost) ctx.endRound(next.winner, noteFor(next))
      }
      updateHud()
      view.draw()
    },

    onPhase() {
      updateHud()
    },

    onAction(name, data, from) {
      if (name === 'dots' && ctx.isHost) {
        const role = ctx.roleOf(from)
        const payload = data || {}
        commitMove(role, payload.type, Number(payload.r), Number(payload.c))
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      backdrop.destroy()
      hud.destroy()
      releaseSizing()
      bot?.destroy()
      ctx.setBot?.(null)
      clearTimeout(pendingTimer)
      pointer.destroy()
      container.replaceChildren()
    }
  }
}
