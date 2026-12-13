import {
  createGame,
  ROWS,
  move,
  rotate,
  softDrop,
  hardDrop,
  tick,
  addGarbage,
  serialize,
  parseSnapshot,
  gravityMs
} from './logic.js'
import {boardGestures} from './gesture.js'
import {renderBoard, renderPiece, comparisonCard} from './view.js'
import {createBlocksBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {el, toast} from '../../core/ui.js'

export function createInitial() {
  return {t: 'blockbattle', winner: null}
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const mainCanvas = el('canvas', {'aria-label': '你的棋盘，轻点旋转，横拖移列，下拖加速'})
  const miniCanvas = el('canvas', {'aria-label': '对手棋盘'})
  const nextCanvas = el('canvas')
  const nextBox = el('div', {class: 'next-piece'}, nextCanvas)

  const linesBox = el('b', null, '0')
  const garbageBox = el('b', null, '0')
  const warning = el('div', {class: 'mini-box blocks__attack', role: 'status'}, '待抵消', garbageBox)
  const mainWrap = el('div', {class: 'blocks__main'}, mainCanvas)
  const side = el(
    'div',
    {class: 'blocks__side'},
    el('div', {class: 'mini-box'}, '对手', el('div', {class: 'mini-board'}, miniCanvas)),
    el('div', {class: 'mini-box'}, '下一个', nextBox),
    el('div', {class: 'mini-box'}, '消行', linesBox),
    warning
  )
  const stage = el('div', {class: 'stage'}, el('div', {class: 'blocks'}, mainWrap, side))

  const pad = (label, hint, handler, extra = '') =>
    el('button', {class: `pad-btn ${extra}`, onclick: handler}, label, el('small', null, hint))
  const controls = el(
    'div',
    {class: 'controls'},
    pad('←', '左移', () => act(() => move(state, -1), 'move')),
    pad('→', '右移', () => act(() => move(state, 1), 'move')),
    pad('⟳', '旋转', () => act(() => rotate(state), 'rotate')),
    pad('↓', '加速', () => act(() => softDrop(state).moved, 'move')),
    pad('⤓', '落底', () => act(() => hardDrop(state), 'drop'), 'pad-btn--wide')
  )

  container.append(hud.node, stage, controls)
  const countdown = createCountdown(ctx, stage)

  // 主棋盘按舞台实际宽高取小的一边（矮屏不压住比分条）；
  // 右侧信息栏比舞台还高时，把「对手」小窗收窄一点让整栏放得下。
  // 注意：.blocks 的高度是内容撑出来的，量可用高度要用外层的 .stage。
  const miniBoard = side.querySelector('.mini-board')
  const fitSide = () => {
    const room = stage.clientHeight
    if (!room || !miniBoard) return
    side.style.width = ''
    side.classList.toggle('is-compact', room < 368 && stage.clientWidth > 300)
    if (side.classList.contains('is-compact')) return
    const full = side.offsetHeight
    if (full <= room) return
    const boardH = miniBoard.offsetHeight
    const boardW = miniBoard.offsetWidth
    if (!boardH || !boardW) return
    const rest = full - boardH
    const nextBoardW = Math.max(48, (room - rest) * (boardW / boardH))
    side.style.width = Math.floor(nextBoardW + (side.offsetWidth - boardW)) + 'px'
  }
  let redrawMain = true
  let redrawSide = true
  const fit = fitBox(mainWrap, {
    ratio: 2,
    box: stage,
    onResize: () => {
      redrawMain = true
      redrawSide = true
    },
    reserve: () => {
      fitSide()
      return side.offsetWidth + 12
    }
  })

  const state = createGame((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0)
  // 房间里有人机时：它占客人座位，自己维护一份棋盘，消行 / 顶出走和真实客人一样的入口
  const bot = ctx.bot ? createBlocksBot({ctx, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)
  const boardState = ctx.userState('board', null, {
    maxBytes: 4096,
    validate: (next) => typeof next === 'string' && next.length <= 4096
  })
  let peer = null
  let ended = false
  let acc = 0
  let lastSnapshot = 0
  let lastBoard = ''
  let comboTimer = 0
  let comboText = ''

  const offPeer = boardState.onChange((value, meta) => {
    if (meta.userId === ctx.otherId) {
      peer = parseSnapshot(value)
      redrawSide = true
    }
  })
  peer = parseSnapshot(boardState.get(ctx.otherId))

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局` : '')
    hud.setRoleScores(room?.scores)
    const danger = state.garbage > 0
    const hint = danger ? '消行抵消攻击' : comboText || (state.lines ? '消行攻击对手' : '点转 · 拖移')
    hud.setTurn(state.over ? '方块到顶' : hint, !danger && !state.over)
    warning.classList.toggle('is-active', danger)
    if (linesBox.textContent !== String(state.lines)) linesBox.textContent = String(state.lines)
    const count = danger ? '+' + state.garbage + ' 行' : '0'
    if (garbageBox.textContent !== count) garbageBox.textContent = count
  }

  function finish(winnerRole, note) {
    if (ended) return
    ended = true
    if (ctx.isHost) {
      ctx.setState({t: 'blockbattle', winner: winnerRole}).catch(() => {})
      ctx.endRound(winnerRole, note)
    } else if (winnerRole === 'host') {
      ctx.send('topout', {})
      toast('你的方块顶到了顶', 'bad')
    }
  }

  const arc = el('span', {class: 'blocks-beam', 'aria-hidden': 'true'})
  stage.append(arc)
  let flight = null

  function sendArc(incoming, row) {
    if (ctx.fx?.reduced || !arc.animate || ended) return
    const frame = stage.getBoundingClientRect()
    const main = mainCanvas.getBoundingClientRect()
    const small = miniCanvas.getBoundingClientRect()
    const me = [main.left + main.width / 2 - frame.left,
      main.top + main.height * (row + 0.5) / ROWS - frame.top]
    const them = [small.left + small.width / 2 - frame.left, small.top + small.height / 2 - frame.top]
    const [a, b] = incoming ? [them, me] : [me, them]
    arc.style.color = incoming ? '#ff9878' : '#5ef7f7'
    const pose = (x, y, scale) => 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')'
    flight?.cancel()
    flight = arc.animate([
      {transform: pose(a[0], a[1], 0.4), opacity: 0.95},
      {transform: pose(a[0] + (b[0] - a[0]) * 0.75, (a[1] + b[1]) / 2, 1.2), opacity: 1},
      {transform: pose(b[0], b[1], 2), opacity: 0}
    ], {duration: 315, easing: 'ease-in-out'})
  }

  function afterLock(result) {
    gestures.clear()
    ctx.audio.play(result.cleared ? 'clear' : 'wood')
    ctx.haptics.buzz(result.cleared ? 18 : 6)
    if (!ctx.fx?.reduced) {
      mainCanvas.animate?.([
        {transform: 'translateY(0)'}, {transform: 'translateY(2px)'}, {transform: 'translateY(0)'}
      ], {duration: 135, easing: 'ease-out'})
    }
    clearTimeout(comboTimer)
    comboText = ''
    if (result.cleared) {
      comboText = state.combo > 1 ? state.combo + ' 连消！' : '消掉 ' + result.cleared + ' 行'
      if (result.sent > 0) {
        ctx.send('garbage', {lines: result.sent})
        sendArc(false, result.rows[0])
      }
      comboTimer = setTimeout(() => {
        comboText = ''
        updateHud()
      }, 1200)
      if (ctx.fx && !ctx.fx.reduced) {
        const rect = mainCanvas.getBoundingClientRect()
        for (const row of result.rows) {
          const y = rect.top + (row + 0.5) * rect.height / ROWS
          ctx.fx.burst(rect.left + rect.width * 0.32, y, '#87f5ff', 4, 'spark')
          ctx.fx.burst(rect.left + rect.width * 0.68, y, '#ffafec', 4, 'spark')
        }
      }
    }
    updateHud()
    if (result.over) {
      lastBoard = serialize(state)
      boardState.set(lastBoard).catch(() => { lastBoard = '' })
      finish(ctx.isHost ? 'guest' : 'host', '方块到顶')
    }
  }

  function act(fn, sound) {
    if (ended || state.over || !ctx.live()) return
    const result = fn()
    if (!result) return
    redrawMain = true
    if (result.locked) {
      acc = 0
      afterLock(result)
    } else {
      ctx.audio.play(sound)
    }
  }

  function advance(steps, step) {
    let changed = false
    const limit = Math.min(ROWS, Math.abs(steps))
    for (let n = 0; n < limit && step(); n++) changed = true
    return changed
  }
  const gestures = boardGestures(mainCanvas, () => ctx.live() && !ended && !state.over, {
    move: dx => act(() => advance(dx, () => move(state, Math.sign(dx))), 'move'),
    lower: dy => act(() => advance(dy, () => softDrop(state).moved), 'move'),
    rotate: () => act(() => rotate(state), 'rotate')
  })

  function onKey(event) {
    if (event.isComposing || event.target?.closest?.('input,textarea,[contenteditable]')) return
    const map = {
      ArrowLeft: () => act(() => move(state, -1), 'move'),
      ArrowRight: () => act(() => move(state, 1), 'move'),
      ArrowUp: () => act(() => rotate(state), 'rotate'),
      ArrowDown: () => act(() => softDrop(state).moved, 'move'),
      ' ': () => act(() => hardDrop(state), 'drop')
    }
    const handler = map[event.key]
    if (!handler) return
    event.preventDefault()
    handler()
  }
  window.addEventListener('keydown', onKey)

  const loop = createLoop((dt) => {
    countdown.update()
    if (!ended) bot?.update(dt)
    if (!ended && !state.over && ctx.live()) {
      acc += dt
      const interval = gravityMs(state.level)
      while (acc >= interval && !state.over) {
        acc -= interval
        const result = tick(state)
        redrawMain = true
        if (result.locked) afterLock(result)
      }
    }
    if (redrawMain) {
      redrawMain = false
      renderBoard(mainCanvas, state)
      renderPiece(nextCanvas, state.next)
    }
    if (redrawSide) {
      redrawSide = false
      renderBoard(miniCanvas, peer, {ghost: false})
    }

    const now = performance.now()
    if (now - lastSnapshot > 110) {
      lastSnapshot = now
      const snapshot = serialize(state)
      if (lastBoard !== snapshot) {
        lastBoard = snapshot
        boardState.set(snapshot).catch(() => { lastBoard = '' })
      }
    }
  })
  loop.start()

  return {
    postcard() {
      if (!peer) return {canvas: mainCanvas, caption: '午夜霓虹街 · 消除 ' + state.lines + ' 行'}
      return comparisonCard(state, peer, ctx.state()?.winner === ctx.role)
    },
    onState(next) {
      if (next?.t === 'blockbattle' && next.winner) ended = true
      updateHud()
    },
    onPhase() {
      updateHud()
    },
    onAction(name, data, from) {
      if (name === 'garbage') {
        const lines = Number(data?.lines) || 0
        if (lines <= 0 || ended || state.over) return
        addGarbage(state, lines)
        redrawMain = true
        sendArc(true, ROWS - 1)
        ctx.audio.play('garbage')
        ctx.haptics.buzz([20, 30, 20])
        updateHud()
        if (!ctx.fx?.reduced) ctx.fx?.shake?.(warning)
      } else if (name === 'topout' && ctx.isHost) {
        if (from === ctx.otherId) finish('host', '对手的方块顶到了顶')
      }
    },
    destroy() {
      clearTimeout(comboTimer)
      flight?.cancel()
      gestures.destroy()
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      fit()
      bot?.destroy()
      ctx.setBot?.(null)
      offPeer?.()
      boardState.clear().catch(() => {})
      window.removeEventListener('keydown', onKey)
      container.replaceChildren()
    }
  }
}
