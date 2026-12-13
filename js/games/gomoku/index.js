import {endingReview} from './ending.js'
import {tableScene} from './scenery.js'
import {createState, applyMove, canUndo, applyUndo, undoRequest, currentUndo, acceptsUndo, stoneOf, forbiddenReason, SIZE, EMPTY, BLACK} from './logic.js'
import {pressToPlay, keepsake} from './tabletop.js'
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
  const guide = el('div', {class: 'gomoku-guide'})
  const controls = el('div', {class: 'controls stone-tray'}, guide, undoBtn)
  container.append(hud.node, wrap, controls)

  const view = createBoardView(canvas, ctx.fx)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const releaseSizing = fitBox(board, {ratio: 1, onResize: () => view.draw()})
  // 房间里有人机时：它占客人座位，轮到自己会想一下再落子
  const bot = ctx.bot ? createGomokuBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)
  const backdrop = tableScene(wrap, 'maple')
  const countdown = createCountdown(ctx, wrap)
  let state = null
  let finished = false
  let pendingTimer = 0
  let request = null
  let responding = false
  // 刷新回房后仍可发起新请求，同局旧请求不能再次生效。
  let serial = Date.now()
  let replyTimer = 0
  let answered = 0
  let disposed = false
  const modern = ctx.room().features === 3
  const roundId = ctx.room().startedAt

  const myTurn = () => Boolean(state && !state.winner && ctx.live() && state.turn === ctx.role && !responding)

  function noteFor(next) {
    if (next.winner === 'draw') return '棋盘下满了，不分胜负'
    return stoneOf(next.winner, next.first) === BLACK ? '黑方五子连珠' : '白方五子连珠'
  }

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局` : '')
    hud.setRoleScores(room?.scores)
    undoBtn.disabled = Boolean(!state || !ctx.live() || request || responding || !canUndo(state, ctx.role).ok)
    if (!state) return hud.setTurn('等待中', false)
    const mine = stoneOf(ctx.role, state.first) === BLACK ? '黑' : '白'
    guide.textContent = '执' + mine + ' · ' + (state.moves ? '已落 ' + state.moves + ' 手' : '按住预览，松手落子')
    guide.dataset.stone = mine
    if (state.winner) {
      if (state.winner === 'draw') return hud.setTurn('平局', false)
      return hud.setTurn(state.winner === ctx.role ? '你赢了' : '你输了', state.winner === ctx.role)
    }
    hud.setTurn(myTurn() ? '轮到你' : '对方思考中', myTurn())
    const left = state?.undoLeft?.[ctx.role] ?? 0
    undoBtn.textContent = request ? '等待同意…' : `悔棋 · 余 ${left} 次`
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

  async function hostApplyUndo(req) {
    const current = ctx.state()
    if (!ctx.live() || disposed || !currentUndo(req, current, req.role, roundId)) return false
    const result = applyUndo(current, req.role)
    if (!result.ok) return false
    await ctx.setState(result.state)
    ctx.audio.play('wood')
    return true
  }

  async function onUndoRequest(data, from) {
    if (disposed || !state || !ctx.live() || responding || request || from !== ctx.otherId) return
    const role = ctx.roleOf(from)
    if (role === ctx.role) return
    const req = modern ? data : undoRequest(state, role, roundId, answered + 1)
    if (!currentUndo(req, state, role, roundId) || req.serial <= answered) return
    answered = req.serial
    responding = true
    pointer.reset()
    updateHud()
    const allow = await ctx.confirmDialog('悔棋请求', '对方想撤回上一手，同意吗？', {okLabel: '同意', cancelLabel: '拒绝'})
    if (disposed) return
    if (!ctx.live()) {
      responding = false
      updateHud()
      return
    }
    let ok = allow && currentUndo(req, ctx.state(), role, roundId)
    if (ok && ctx.isHost) ok = await hostApplyUndo(req)
    responding = false
    updateHud()
    if (!disposed) ctx.send('undo', {...req, type: 'res', ok: Boolean(ok)})
  }

  function clearRequest() {
    request = null
    clearTimeout(replyTimer)
  }

  function requestUndo() {
    if (!state || !ctx.live() || request || responding || pendingTimer) return
    const req = undoRequest(state, ctx.role, roundId, ++serial)
    if (!req) return
    request = req
    updateHud()
    const failed = () => {
      if (request !== req || disposed) return
      clearRequest()
      updateHud()
      toast('未收到悔棋答复，可以重试', 'bad')
    }
    replyTimer = setTimeout(failed, 30000)
    Promise.resolve(ctx.send('undo', req)).then(sent => {
      if (sent === false) failed()
    }, failed)
    if (!ctx.bot) toast('已发送悔棋请求，等对方同意')
    ctx.audio.play('click')
  }

  function onUndoResponse(data, from) {
    if (!request || disposed || !ctx.live() || from !== ctx.otherId) return
    const req = request
    const reply = modern ? data : {...req, type: 'res', ok: data.ok}
    if (!currentUndo(reply, state, ctx.role, roundId) || reply.serial !== req.serial) return
    clearRequest()
    if (acceptsUndo(req, reply, state, ctx.role, roundId)) {
      if (ctx.isHost) hostApplyUndo(req)
      if (!ctx.bot) toast('对方同意了悔棋', 'good')
    } else toast(data.text || '对方拒绝了悔棋', 'bad')
    updateHud()
  }

  function place([r, c]) {
    if (!myTurn() || pendingTimer) return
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

  const pointer = pressToPlay(canvas, view, {
    enabled: () => myTurn() && !pendingTimer,
    pick: view.cellFromEvent,
    center: cell => view.cellCenter(...cell),
    label: ([r, c]) => String.fromCharCode(65 + c) + (SIZE - r),
    submit: place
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
    review() {
      return endingReview(state)
    },

    postcard() {
      if (!state?.winner) return null
      const last = state.lastMove
      const detail = last ? ' · ' + String.fromCharCode(65 + last[1]) + (SIZE - last[0]) : ''
      return keepsake(canvas, view, noteFor(state) + ' · 第 ' + state.moves + ' 手' + detail)
    },

    onState(next, prev) {
      if (!next || next.t !== 'gomoku') return
      if (state?.moves !== next.moves) pointer.reset()
      if (request && !currentUndo(request, next, ctx.role, roundId)) clearRequest()
      state = next
      view.setState(next)
      clearTimeout(pendingTimer)
      pendingTimer = 0
      view.setPending(null)
      if (next.lastMove && prev?.moves + 1 === next.moves && !document.hidden) {
        view.animate(next.lastMove)
        ctx.audio.play('wood')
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
        if (data?.type === 'req') onUndoRequest(data, from)
        else if (data?.type === 'res') onUndoResponse(data, from)
      }
    },

    destroy() {
      disposed = true
      clearRequest()
      pointer.destroy()
      clearTimeout(pendingTimer)
      loop.destroy()
      countdown.destroy()
      backdrop.destroy()
      hud.destroy()
      releaseSizing()
      bot?.destroy()
      ctx.setBot?.(null)
      container.replaceChildren()
    }
  }
}
