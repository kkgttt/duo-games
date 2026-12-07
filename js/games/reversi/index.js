import {createState, applyMove, counts, noteFor, SIZE, EMPTY} from './logic.js'
import {createReversiView} from './view.js'
import {createReversiBot} from './bot.js'
import {createHud, createCountdown, createLoop, burstAt, fitBox} from '../../core/gamekit.js'
import {el, toast} from '../../core/ui.js'

export function createInitial(ctx) {
  // 准备阶段双方同意交换先后手后，房间状态里的 first 会变成 'guest'
  const room = ctx && typeof ctx.room === 'function' ? ctx.room() : null
  const first = room && room.first === 'guest' ? 'guest' : 'host'
  return createState({first})
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '黑白棋棋盘'})
  const wrap = el('div', {class: 'stage stage--board'}, el('div', {class: 'reversi-wrap'}, canvas))
  const board = wrap.firstChild
  const tip = el('div', {class: 'tiny muted reversi-tip'}, '')
  container.append(hud.node, wrap, tip)

  const view = createReversiView(canvas)
  view.setRole(ctx.role)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const fit = fitBox(board, {ratio: 1})
  // 房间里有人机时：它占客人座位，轮到自己会想一下再落子
  const bot = ctx.bot ? createReversiBot({ctx, level: ctx.bot.level}) : null
  if (typeof ctx.setBot === 'function') ctx.setBot(bot)
  const countdown = createCountdown(ctx, wrap)

  let state = null
  let finished = false
  let pendingCell = null // 客人：已经发出去、还没被房主确认的那一手
  let pendingTimer = 0

  const myTurn = () => Boolean(state && !state.winner && ctx.live() && state.turn === ctx.role)

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    const counted = state ? counts(state.board) : {black: 0, white: 0}
    const round = room && room.round ? room.round : 1
    hud.setLabel(`第 ${round} 局 · 黑 ${counted.black} : 白 ${counted.white}`)
    const scores = room && room.scores ? room.scores : null
    hud.setScore(scores ? scores.host : 0, scores ? scores.guest : 0)

    if (!state) {
      hud.setTurn('等待中', false)
      tip.textContent = '黑先手：落子要夹住对方的棋子，把夹住的子翻成自己的颜色'
      return
    }
    if (state.winner) {
      if (state.winner === 'draw') hud.setTurn('平局', false)
      else hud.setTurn(state.winner === ctx.role ? '你赢了' : '你输了', state.winner === ctx.role)
      tip.textContent = noteFor(state)
      return
    }
    const mine = myTurn()
    const waiting = ctx.bot && state.turn === 'guest' ? '人机思考中' : '对方思考中'
    hud.setTurn(mine ? '轮到你' : waiting, mine)
    tip.textContent = mine
      ? '点空位落子：至少一个方向夹住对方棋子就能下，被夹住的子会翻成你的颜色'
      : '等对方落子…'
  }

  /** 房主权威：落子只有房主能写进权威状态 */
  async function commitMove(role, r, c) {
    const result = applyMove(ctx.state(), role, r, c)
    if (!result.ok) {
      if (role !== ctx.role && ctx.otherId) {
        ctx.send('notice', {text: result.error}, {target: ctx.otherId})
      }
      return false
    }
    await ctx.setState(result.state)
    return true
  }

  function onPointerDown(event) {
    if (!myTurn()) return
    if (pendingCell) return // 上一手还没被房主确认
    const cell = view.cellFromEvent(event)
    if (!cell) return
    const r = cell[0]
    const c = cell[1]
    if (state.board[r * SIZE + c] !== EMPTY) return
    if (ctx.isHost) {
      commitMove(ctx.role, r, c)
      return
    }
    // 客人：先本地画一个待确认的子，等房主确认
    pendingCell = [r, c]
    view.setPending(pendingCell)
    ctx.audio.play('click')
    ctx.send('reversi', {r, c}).then((ok) => {
      if (ok !== false) return
      pendingCell = null
      view.setPending(null)
      toast('这一手没能发出去', 'bad')
    })
    // 房主没采纳（比如那边刚好轮到自己）时别让界面一直卡着
    clearTimeout(pendingTimer)
    pendingTimer = setTimeout(() => {
      pendingCell = null
      view.setPending(null)
    }, 1600)
  }

  function onPointerMove(event) {
    if (event.pointerType === 'touch') return
    view.setHover(myTurn() && !pendingCell ? view.cellFromEvent(event) : null)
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
    if (bot) bot.update()
    if (view.isAnimating()) view.draw()
  })
  loop.start()

  updateHud()
  view.draw()

  return {
    onState(next, prev) {
      if (!next || next.t !== 'reversi') return
      state = next
      view.setState(next)
      pendingCell = null
      clearTimeout(pendingTimer)
      view.setPending(null)
      if (!prev || prev.moves !== next.moves) {
        if (next.lastMove) {
          view.animate(next.lastMove, next.flipped)
          ctx.audio.play('place')
          ctx.haptics.buzz(10)
          const spot = view.cellCenter(next.lastMove[0], next.lastMove[1])
          const dpr = canvas.width / (canvas.getBoundingClientRect().width || 1)
          burstAt(ctx, canvas, spot[0] * dpr, spot[1] * dpr, '#45e3a0')
        }
        // 轮次没变 = 对方没子可下，被跳过了
        if (prev && prev.turn === next.turn) toast('对方没子可下，你继续下')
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
      if (name === 'reversi' && ctx.isHost) {
        const role = ctx.roleOf(from)
        commitMove(role, Number(data && data.r), Number(data && data.c))
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      fit()
      if (bot) bot.destroy()
      if (typeof ctx.setBot === 'function') ctx.setBot(null)
      clearTimeout(pendingTimer)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('resize', onResize)
      container.replaceChildren()
    }
  }
}
