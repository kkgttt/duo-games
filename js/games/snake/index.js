import {createSim, turn, step, snapshotOf, parseSnapshot, DIRS, OPPOSITE, ROUND_MS} from './logic.js'
import {createSnakeView} from './view.js'
import {createSnakeBot} from './bot.js'
import {createHud, createCountdown, createLoop, burstAt, fitBox} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'

const KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right'
}

export function createInitial() {
  return {t: 'snake', winner: null}
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '贪吃蛇对战棋盘'})
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'snake-wrap'}, canvas))
  const pad = (label, hint, dir, extra = '') =>
    el('button', {class: `pad-btn ${extra}`, onclick: () => steer(dir)}, label, el('small', null, hint))
  // 十字键：上单独一行，左下右一行，比四个键排成一条更好按
  const controls = el(
    'div',
    {class: 'dpad'},
    pad('↑', '上', 'up', 'dpad__up'),
    pad('←', '左', 'left', 'dpad__left'),
    pad('↓', '下', 'down', 'dpad__down'),
    pad('→', '右', 'right', 'dpad__right')
  )
  container.append(hud.node, wrap, controls)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  const countdown = createCountdown(ctx, wrap)
  const view = createSnakeView(canvas)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const fit = fitBox(wrap.firstChild, {ratio: 1})

  // 房主：权威模拟；客人：只等快照（先用初始布局画着）
  const sim = createSim()
  // 房间里有人机时：它占客人座位，每一步之前想一次方向
  const bot = ctx.bot ? createSnakeBot({ctx, sim, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  let latest = null
  let metrics = null
  let ended = false
  let acc = 0
  let myDir = sim.snakes[myRole].dir
  let bannerTimer = 0

  const banner = el('div', {class: 'banner', hidden: true})
  wrap.append(banner)

  function showBanner(text, good) {
    banner.textContent = text
    banner.className = `banner ${good ? 'banner--good' : 'banner--bad'}`
    banner.hidden = false
    banner.style.animation = 'none'
    void banner.offsetWidth
    banner.style.animation = ''
    clearTimeout(bannerTimer)
    bannerTimer = setTimeout(() => (banner.hidden = true), 1000)
  }

  function updateHud(shown) {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局 · 吃食物变长，别撞` : '')
    hud.setScore(shown.snakes[myRole].cells.length, shown.snakes[theirRole].cells.length)
    hud.setTurn(myRole === 'host' ? '你是蓝方' : '你是橙方', true)
    const left = Math.max(0, ROUND_MS - shown.elapsed)
    hud.setTimer(left > 0 ? `${Math.ceil(left / 1000)}s` : '')
  }

  function burstAtCell(cell, color) {
    if (!metrics || !cell) return
    const dpr = canvas.width / (canvas.getBoundingClientRect().width || 1)
    burstAt(
      ctx,
      canvas,
      (metrics.ox + (cell[0] + 0.5) * metrics.cell) * dpr,
      (metrics.oy + (cell[1] + 0.5) * metrics.cell) * dpr,
      color
    )
  }

  function noteFor(winner) {
    const a = sim.snakes.host.cells.length
    const b = sim.snakes.guest.cells.length
    if (sim.reason === 'time') return `时间到，比长度 ${a} : ${b}`
    if (winner === 'draw') return `两条蛇同时撞死（${a} : ${b}）`
    return `长度 ${a} : ${b}`
  }

  function finish(winner) {
    if (ended) return
    ended = true
    const mine = winner === myRole
    showBanner(winner === 'draw' ? '同归于尽' : mine ? '对手撞了！' : '你撞了', mine)
    ctx.setState({t: 'snake', winner}).catch(() => {})
    ctx.endRound(winner, noteFor(winner))
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event.startsWith('eat:')) {
        const role = event.slice(4)
        ctx.audio.play('hit')
        ctx.haptics.buzz(8)
        burstAtCell(sim.snakes[role].cells[0], role === myRole ? '#45e3a0' : '#ffcb5c')
      } else if (event.startsWith('die:')) {
        ctx.audio.play('goal')
        ctx.haptics.buzz([30, 30, 60])
      } else if (event.startsWith('over:')) {
        finish(event.slice(5))
      }
    }
  }

  /* ---------- 输入：按钮 / 键盘 / 滑动 ---------- */

  function steer(dir) {
    if (ended || !ctx.live() || !DIRS[dir]) return
    if (dir === myDir || dir === OPPOSITE[myDir]) return
    if (ctx.isHost) {
      if (!turn(sim, myRole, dir)) return
      myDir = dir
      ctx.audio.play('move')
    } else {
      myDir = dir
      ctx.audio.play('move')
      ctx.send('snakein', {dir})
    }
  }

  function onKey(event) {
    const dir = KEYS[event.key]
    if (!dir) return
    event.preventDefault()
    steer(dir)
  }
  window.addEventListener('keydown', onKey)

  let swipe = null
  function onPointerDown(event) {
    swipe = {x: event.clientX, y: event.clientY}
    canvas.setPointerCapture?.(event.pointerId)
  }
  function onPointerMove(event) {
    if (!swipe) return
    const dx = event.clientX - swipe.x
    const dy = event.clientY - swipe.y
    if (Math.hypot(dx, dy) < 22) return
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
    swipe = {x: event.clientX, y: event.clientY}
  }
  function onPointerUp() {
    swipe = null
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('contextmenu', (event) => event.preventDefault())

  const loop = createLoop((dt) => {
    countdown.update()
    if (ctx.isHost && !ended && ctx.live()) {
      acc += dt
      let guard = 0
      while (acc >= sim.tickMs && guard++ < 4 && !ended) {
        acc -= sim.tickMs
        bot?.update()
        handleEvents(step(sim))
        ctx.send('snakestate', snapshotOf(sim))
      }
    }
    const shown = ctx.isHost ? sim : latest || sim
    metrics = view.draw(shown)
    updateHud(shown)
  })
  loop.start()

  return {
    onState() {
      updateHud(ctx.isHost ? sim : latest || sim)
    },

    onPhase() {
      updateHud(ctx.isHost ? sim : latest || sim)
    },

    onAction(name, data, from) {
      if (name === 'snakestate' && !ctx.isHost) {
        const parsed = parseSnapshot(data)
        if (!parsed) return
        latest = parsed
        if (parsed.over && !ended) {
          ended = true
          const mine = parsed.over === myRole
          ctx.audio.play('goal')
          ctx.haptics.buzz([30, 30, 60])
          showBanner(parsed.over === 'draw' ? '同归于尽' : mine ? '对手撞了！' : '你撞了', mine)
        }
      } else if (name === 'snakein' && ctx.isHost) {
        if (ctx.roleOf(from) === 'guest') turn(sim, 'guest', data?.dir)
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      fit()
      bot?.destroy()
      ctx.setBot?.(null)
      clearTimeout(bannerTimer)
      window.removeEventListener('keydown', onKey)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      container.replaceChildren()
    }
  }
}
