import {tableScene} from '../gomoku/scenery.js'
import {pressToPlay, keepsake} from '../gomoku/tabletop.js'
import {createState, applyMove, counts, noteFor, legalMoves, flipsFor, stoneOf} from './logic.js'
import {createReversiView} from './view.js'
import {createReversiBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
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
  const meter = el('div', {class: 'forest-balance', 'aria-hidden': 'true'}, el('span'))
  container.append(hud.node, wrap, meter, tip)

  const view = createReversiView(canvas, ctx.fx, () => ctx.audio.play('move'))
  view.setRole(ctx.role)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const releaseSizing = fitBox(board, {ratio: 1, onResize: () => view.draw()})
  // 房间里有人机时：它占客人座位，轮到自己会想一下再落子
  const bot = ctx.bot ? createReversiBot({ctx, level: ctx.bot.level}) : null
  if (typeof ctx.setBot === 'function') ctx.setBot(bot)
  const backdrop = tableScene(wrap, 'fern')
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
    hud.setLabel(`黑 ${counted.black} · 白 ${counted.white}`)
    const total = counted.black + counted.white
    meter.firstChild.style.width = (total ? counted.black * 100 / total : 50) + '%'
    hud.setRoleScores(room?.scores)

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
    const legal = legalMoves(state, state.turn).length
    const color = state.first === ctx.role ? '黑' : '白'
    tip.textContent = mine
      ? `你执${color} · ${legal} 个落点，按住预览翻子`
      : `你执${color} · 对方有 ${legal} 个落点`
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

  function place([r, c]) {
    if (!myTurn() || pendingCell) return
    if (!flipsFor(state.board, r, c, stoneOf(ctx.role, state.first)).length) return toast('轻点金色圆圈，夹住对方的棋子')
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

  const pointer = pressToPlay(canvas, view, {
    enabled: () => myTurn() && !pendingCell,
    pick: view.cellFromEvent,
    center: cell => view.cellCenter(...cell),
    label: ([r, c]) => {
      const n = flipsFor(state.board, r, c, stoneOf(ctx.role, state.first)).length
      return n ? '翻 ' + n + ' 子' : '不可落'
    },
    submit: place
  })

  const loop = createLoop(() => {
    countdown.update()
    if (bot) bot.update()
    if (view.isAnimating()) view.draw()
  })
  loop.start()

  updateHud()
  view.draw()

  return {
    postcard() {
      if (!state?.winner) return null
      const {black, white} = counts(state.board)
      return keepsake(canvas, view, `黑子 ${black} · 白子 ${white} · 共 ${state.moves} 手`)
    },

    onState(next, prev) {
      if (!next || next.t !== 'reversi') return
      if (state?.moves !== next.moves) pointer.reset()
      state = next
      view.setState(next)
      pendingCell = null
      clearTimeout(pendingTimer)
      view.setPending(null)
      if (next.lastMove && prev?.moves + 1 === next.moves && !document.hidden) {
        view.animate(next.lastMove, next.flipped)
        ctx.audio.play('glass')
        ctx.haptics.buzz(10)
        const [x, y] = view.cellCenter(...next.lastMove)
        const rect = canvas.getBoundingClientRect()
        ctx.fx.burst(rect.left + x, rect.top + y, '#efc76c', 5, 'ripple')
        if (!next.winner && prev.turn === next.turn) {
          toast(next.turn === ctx.role ? '对方无子可下，你继续' : '本回合无子可下，对方继续')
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
      if (name === 'reversi' && ctx.isHost) {
        const role = ctx.roleOf(from)
        commitMove(role, Number(data && data.r), Number(data && data.c))
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      backdrop.destroy()
      hud.destroy()
      releaseSizing()
      if (bot) bot.destroy()
      if (typeof ctx.setBot === 'function') ctx.setBot(null)
      clearTimeout(pendingTimer)
      pointer.destroy()
      container.replaceChildren()
    }
  }
}
