import {createState, applyMove, score, EMPTY} from './logic.js'
import {createDotsView} from './view.js'
import {createDotsBot} from './bot.js'
import {createHud, createCountdown, createLoop, burstAt, fitBox} from '../../core/gamekit.js'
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
      '黑方（先手）'
    ),
    el(
      'span',
      {class: 'dots-legend__item'},
      el('i', {class: 'dots-legend__dot dots-legend__dot--white'}),
      '白方（后手）'
    )
  )
  const tip = el('div', {class: 'tiny muted dots-tip'}, '')
  container.append(hud.node, wrap, legend, tip)

  const view = createDotsView(canvas)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const fit = fitBox(board, {ratio: 1})
  // 房间里有人机时：它占客人座位，轮到自己会想一下再连
  const bot = ctx.bot ? createDotsBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)
  const countdown = createCountdown(ctx, wrap)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  let state = null
  let finished = false
  let pending = null // 客人：已经发出去、还没被房主确认的那条边
  let pendingTimer = 0

  const myTurn = () => Boolean(state && !state.winner && ctx.live() && state.turn === myRole)

  function noteFor(next) {
    const s = score(next)
    const blackRole = next.first === 'guest' ? 'guest' : 'host'
    const whiteRole = blackRole === 'host' ? 'guest' : 'host'
    return `黑方 ${s[blackRole]} : ${s[whiteRole]} 白方`
  }

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    const s = score(state)
    const blackRole = state && state.first === 'guest' ? 'guest' : 'host'
    const whiteRole = blackRole === 'host' ? 'guest' : 'host'
    hud.setScore(s[myRole], s[theirRole])
    hud.setLabel(room ? `第 ${room.round} 局 · 黑 ${s[blackRole]} : ${s[whiteRole]} 白` : '')
    if (!state) return hud.setTurn('等待中', false)
    if (state.winner) {
      if (state.winner === 'draw') return hud.setTurn('平局', false)
      return hud.setTurn(state.winner === myRole ? '你赢了' : '你输了', state.winner === myRole)
    }
    hud.setTurn(myTurn() ? '轮到你' : '对方思考中', myTurn())
    tip.textContent = myTurn()
      ? '连一条边；连满一个格子就归你，还能再连一条'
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

  function onPointerDown(event) {
    if (!myTurn()) return
    const edge = view.edgeFromEvent(event)
    if (!edge) return
    requestEdge(edge.type, edge.r, edge.c)
  }

  function onPointerMove(event) {
    if (event.pointerType === 'touch') return
    view.setHover(myTurn() ? view.edgeFromEvent(event) : null)
  }

  function onPointerLeave() {
    view.setHover(null)
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('contextmenu', (event) => event.preventDefault())
  const onResize = () => {
    fit()
    view.draw()
  }
  window.addEventListener('resize', onResize)

  const loop = createLoop(() => {
    countdown.update()
    bot?.update()
    if (view.isAnimating()) view.draw()
  })
  loop.start()

  updateHud()
  view.draw()

  return {
    onState(next, prev) {
      if (!next || next.t !== 'dots') return
      state = next
      pending = null
      clearTimeout(pendingTimer)
      view.setPending(null)
      view.setState(next)
      if (!prev || prev.moves !== next.moves) {
        if (next.lastEdge) {
          const completed = []
          if (prev) {
            const boxes = next.dots - 1
            for (let i = 0; i < next.boxes.length; i++) {
              if (next.boxes[i] !== EMPTY && prev.boxes[i] === EMPTY) {
                completed.push([Math.floor(i / boxes), i % boxes])
              }
            }
          }
          view.animate(next.lastEdge, completed)
          ctx.audio.play('place')
          ctx.haptics.buzz(10)
          const [x, y] = view.edgeCenter(next.lastEdge.type, next.lastEdge.r, next.lastEdge.c)
          const dpr = canvas.width / (canvas.getBoundingClientRect().width || 1)
          burstAt(ctx, canvas, x * dpr, y * dpr, '#2fdcff')
        }
      }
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
      hud.destroy()
      fit()
      bot?.destroy()
      ctx.setBot?.(null)
      clearTimeout(pendingTimer)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('resize', onResize)
      container.replaceChildren()
    }
  }
}
