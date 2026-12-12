import {createState, applyMove, canUndo, applyUndo, stoneOf, forbiddenReason, SIZE, EMPTY, BLACK} from './logic.js'
import {createBoardView} from './view.js'
import {createGomokuBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {el, toast} from '../../core/ui.js'

export function createInitial(ctx) {
  // 准备阶段双方同意交换先后手后，房间状态里的 first 会变成 'guest'
  const first = ctx?.room?.()?.first === 'guest' ? 'guest' : 'host'
  return createState({first})
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '五子棋棋盘'})
  const wrap = el('div', {class: 'stage stage--board'}, el('div', {class: 'gomoku-wrap'}, canvas))
  const board = wrap.firstChild
  const undoBtn = el('button', {class: 'btn btn--sm', onclick: () => requestUndo()}, '悔棋')
  const controls = el('div', {class: 'controls'}, undoBtn)
  container.append(hud.node, wrap, controls)

  const view = createBoardView(canvas, ctx.fx)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const releaseSizing = fitBox(board, {ratio: 1, onResize: () => view.draw()})
  // 房间里有人机时：它占客人座位，轮到自己会想一下再落子
  const bot = ctx.bot ? createGomokuBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)
  const countdown = createCountdown(ctx, wrap)
  let state = null
  let finished = false
  let pendingTimer = 0

  const myTurn = () => Boolean(state && !state.winner && ctx.live() && state.turn === ctx.role)

  function noteFor(next) {
    if (next.winner === 'draw') return '棋盘下满了，不分胜负'
    return stoneOf(next.winner, next.first) === BLACK ? '黑方五子连珠' : '白方五子连珠'
  }

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局` : '')
    hud.setRoleScores(room?.scores)
    if (!state) return hud.setTurn('等待中', false)
    if (state.winner) {
      if (state.winner === 'draw') return hud.setTurn('平局', false)
      return hud.setTurn(state.winner === ctx.role ? '你赢了' : '你输了', state.winner === ctx.role)
    }
    hud.setTurn(myTurn() ? '轮到你' : '对方思考中', myTurn())
    const left = state?.undoLeft?.[ctx.role] ?? 0
    undoBtn.textContent = `悔棋（剩 ${left} 次）`
    undoBtn.disabled = !state || Boolean(state.winner) || left <= 0
  }

  async function commitMove(role, r, c) {
    const result = applyMove(ctx.state(), role, r, c)
    if (!result.ok) {
      if (role !== ctx.role && ctx.otherId) ctx.send('notice', {text: result.error}, {target: ctx.otherId})
      else toast(result.error, 'bad')
      return
    }
    await ctx.setState(result.state)
  }

  async function hostApplyUndo(role) {
    const result = applyUndo(ctx.state(), role)
    if (!result.ok) {
      ctx.send('undo', {type: 'res', ok: false, role, text: result.error})
      return false
    }
    await ctx.setState(result.state)
    ctx.audio.play('place')
    return true
  }

  /** 收到对方的悔棋请求：弹窗问自己同不同意 */
  async function onUndoRequest(from) {
    if (!state || state.winner || !ctx.live()) return
    const role = ctx.roleOf(from)
    if (role === ctx.role) return
    const left = state.undoLeft?.[role] ?? 0
    if (left <= 0) {
      ctx.send('undo', {type: 'res', ok: false, role, text: '对方本局悔棋次数已用完'})
      return
    }
    const ok = await ctx.confirmDialog('悔棋请求', '对方想撤回上一手，同意吗？', {okLabel: '同意', cancelLabel: '拒绝'})
    if (!ok) {
      ctx.send('undo', {type: 'res', ok: false, role})
      return
    }
    if (ctx.isHost) await hostApplyUndo(role)
    ctx.send('undo', {type: 'res', ok: true, role})
  }

  function requestUndo() {
    if (!state || !ctx.live()) return
    const check = canUndo(state, ctx.role)
    if (!check.ok) {
      toast(check.error)
      return
    }
    ctx.send('undo', {type: 'req'})
    toast('已发送悔棋请求，等对方同意')
    ctx.audio.play('click')
  }

  function onPointerDown(event) {
    if (!myTurn() || pendingTimer) return
    const cell = view.cellFromEvent(event)
    if (!cell) return
    const [r, c] = cell
    if (state.board[r * SIZE + c] !== EMPTY) return
    if (ctx.isHost) {
      commitMove(ctx.role, r, c)
    } else {
      const reason = forbiddenReason(state.board, r, c, stoneOf(ctx.role, state.first))
      if (reason) return toast(reason, 'bad')
      view.setPending([r, c])
      pendingTimer = setTimeout(() => {
        pendingTimer = 0
        view.setPending(null)
      }, 900)
      ctx.send('move', {r, c})
    }
  }

  function onPointerMove(event) {
    if (event.pointerType === 'touch') return
    view.setHover(myTurn() ? view.cellFromEvent(event) : null)
  }

  function onPointerLeave() {
    view.setHover(null)
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('contextmenu', (event) => event.preventDefault())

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
      if (!next || next.t !== 'gomoku') return
      state = next
      view.setState(next)
      clearTimeout(pendingTimer)
      pendingTimer = 0
      view.setPending(null)
      if (next.lastMove && prev?.moves + 1 === next.moves && !document.hidden) {
        view.animate(next.lastMove)
        ctx.audio.play('place')
        ctx.haptics.buzz(10)
        const [x, y] = view.cellCenter(...next.lastMove)
        const rect = canvas.getBoundingClientRect()
        ctx.fx.burst(rect.left + x, rect.top + y, '#ad6732', 5, 'wood')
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
      if (name === 'move' && ctx.isHost) {
        const role = ctx.roleOf(from)
        commitMove(role, data.r, data.c)
      } else if (name === 'undo') {
        if (data?.type === 'req') {
          onUndoRequest(from)
        } else if (data?.type === 'res') {
          if (data.ok && ctx.isHost) {
            // 客人同意了：由房主执行
            hostApplyUndo(data.role)
          } else if (!data.ok) {
            toast(data.text || '对方拒绝了悔棋', 'bad')
          } else {
            toast('对方同意了悔棋', 'good')
          }
        }
      }
    },

    destroy() {
      clearTimeout(pendingTimer)
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      releaseSizing()
      bot?.destroy()
      ctx.setBot?.(null)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      container.replaceChildren()
    }
  }
}
