import {
  createGame,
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
import {renderBoard, renderPiece} from './view.js'
import {createBlocksBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {el, toast} from '../../core/ui.js'

export function createInitial() {
  return {t: 'blockbattle', winner: null}
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const mainCanvas = el('canvas', {'aria-label': '你的棋盘'})
  const miniCanvas = el('canvas', {'aria-label': '对手棋盘'})
  const nextCanvas = el('canvas')
  const nextBox = el('div', {class: 'next-piece'}, nextCanvas)

  const linesBox = el('b', null, '0')
  const garbageBox = el('b', null, '0')
  const mainWrap = el('div', {class: 'blocks__main'}, mainCanvas)
  const side = el(
    'div',
    {class: 'blocks__side'},
    el('div', {class: 'mini-box'}, '对手', el('div', {class: 'mini-board'}, miniCanvas)),
    el('div', {class: 'mini-box'}, '下一个', nextBox),
    el('div', {class: 'mini-box'}, '消行', linesBox),
    el('div', {class: 'mini-box'}, '待处理垃圾', garbageBox)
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
    const full = side.offsetHeight
    if (full <= room) return
    const boardH = miniBoard.offsetHeight
    const boardW = miniBoard.offsetWidth
    if (!boardH || !boardW) return
    const rest = full - boardH
    const nextBoardW = Math.max(48, (room - rest) * (boardW / boardH))
    side.style.width = Math.floor(nextBoardW + (side.offsetWidth - boardW)) + 'px'
  }
  const fit = fitBox(mainWrap, {
    ratio: 2,
    box: stage,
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

  const offPeer = boardState.onChange((value, meta) => {
    if (meta.userId === ctx.otherId) peer = parseSnapshot(value)
  })
  peer = parseSnapshot(boardState.get(ctx.otherId))

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局` : '')
    hud.setScore(room?.scores.host ?? 0, room?.scores.guest ?? 0)
    hud.setTurn(state.over ? '你输了' : '消行攻击对手', !state.over)
    linesBox.textContent = String(state.lines)
    garbageBox.textContent = String(state.garbage)
  }

  function finish(winnerRole, note) {
    if (ended) return
    ended = true
    if (ctx.isHost) {
      ctx.setState({t: 'blockbattle', winner: winnerRole}).catch(() => {})
      ctx.endRound(winnerRole, note)
    } else if (winnerRole === 'guest') {
      ctx.send('topout', {})
      toast('你的方块顶到了顶', 'bad')
    }
  }

  function afterLock(result) {
    if (result.cleared) {
      ctx.audio.play('clear')
      ctx.haptics.buzz(18)
      if (result.sent > 0) ctx.send('garbage', {lines: result.sent})
    }
    if (result.over) finish('guest', '你的方块顶到了顶')
  }

  function act(fn, sound) {
    if (ended || state.over || !ctx.live()) return
    const before = state.cur ? `${state.cur.x},${state.cur.y},${state.cur.rot}` : ''
    const result = fn()
    if (result && typeof result === 'object' && 'cleared' in result) {
      ctx.audio.play('drop')
      afterLock(result)
    } else if (result) {
      ctx.audio.play(sound)
    } else {
      void before
    }
    updateHud()
  }

  function onKey(event) {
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
    bot?.update(dt)
    if (!ended && !state.over && ctx.live()) {
      acc += dt
      const interval = gravityMs(state.level)
      while (acc >= interval && !state.over) {
        acc -= interval
        const result = tick(state)
        if (result.cleared || result.over) afterLock(result)
      }
    }
    renderBoard(mainCanvas, state)
    renderPiece(nextCanvas, state.next)
    renderBoard(miniCanvas, peer, {ghost: false})
    updateHud()

    const now = performance.now()
    if (now - lastSnapshot > 110) {
      lastSnapshot = now
      boardState.set(serialize(state)).catch(() => {})
    }
  })
  loop.start()

  return {
    onState() {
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
        ctx.audio.play('garbage')
        ctx.haptics.buzz([20, 30, 20])
        toast(`收到 ${lines} 行垃圾`, 'bad')
      } else if (name === 'topout' && ctx.isHost) {
        if (from === ctx.otherId) finish('host', '对手的方块顶到了顶')
      }
    },
    destroy() {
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
