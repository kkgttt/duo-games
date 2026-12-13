import {createSim, turn, step, snapshotOf, parseSnapshot, acceptSnapshot, ROLES, DIRS, OPPOSITE, ROUND_MS} from './logic.js'
import {createSnakeView} from './view.js'
import {createSnakeBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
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
  return {t: 'snake', winner: null, initial: snapshotOf(createSim())}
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
  const view = createSnakeView(canvas, ctx.fx)
  // 棋盘按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const fit = fitBox(wrap.firstChild, {ratio: 1})

  // 房主：权威模拟；客人：只等快照（先用初始布局画着）
  const initial = parseSnapshot(ctx.state()?.initial)
  const sim = initial || createSim()
  // 初始广播抵达前不展示临时随机果子，避免客人看到位置跳变。
  if (!initial) sim.foods = []
  // 房间里有人机时：它占客人座位，每一步之前想一次方向
  const bot = ctx.bot ? createSnakeBot({ctx, sim, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  let latest = null
  let ended = false
  let acc = 0
  let myDir = sim.snakes[myRole].dir
  let bannerTimer = 0

  const banner = el('div', {class: 'banner', role: 'status', hidden: true})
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
    hud.setPlayers()
    hud.setLabel('滑动转向')
    hud.setScore(shown.snakes[myRole].cells.length, shown.snakes[theirRole].cells.length)
    const arrows = {left: '←', right: '→', up: '↑', down: '↓'}
    hud.setTurn((myRole === 'host' ? '我方蓝 ' : '我方橙 ') + arrows[shown.snakes[myRole].dir], false)
    const left = Math.max(0, ROUND_MS - shown.elapsed)
    hud.setTimer(left > 0 ? `${Math.ceil(left / 1000)}s` : '')
  }

  function noteFor(winner) {
    const a = sim.snakes.host.cells.length
    const b = sim.snakes.guest.cells.length
    if (sim.reason === 'time') return `时间到，比长度 ${a} : ${b}`
    if (winner === 'draw') return `两条蛇同时撞死（${a} : ${b}）`
    return `长度 ${a} : ${b}`
  }

  const scores = {host: 0, guest: 0}

  function present(shown) {
    updateHud(shown)
    for (const role of ROLES) {
      const snake = shown.snakes[role]
      if (snake.score <= scores[role]) continue
      scores[role] = snake.score
      ctx.audio.play('glass')
      if (role === myRole) ctx.haptics.buzz(8)
    }
    const winner = shown.over
    if (!winner || ended) return
    ended = true
    const mine = winner === myRole
    ctx.audio.play('goal')
    ctx.haptics.buzz([30, 30, 60])
    const crash = winner === 'draw' ? '同时撞了' : mine ? '对手撞了！' : '你撞了'
    showBanner(shown.reason === 'time' ? '时间到，比长度' : crash, mine)
    if (ctx.isHost) {
      ctx.setState({t: 'snake', winner, final: snapshotOf(sim)}).catch(() => {})
      ctx.endRound(winner, noteFor(winner))
    }
  }

  function receive(data) {
    const parsed = acceptSnapshot(latest || sim, data)
    if (!parsed) return
    latest = parsed
    myDir = latest.snakes[myRole].dir
    present(latest)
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
    if (event.isComposing || event.target?.closest?.('input,textarea,[contenteditable]')) return
    const dir = KEYS[event.key]
    if (!dir) return
    event.preventDefault()
    steer(dir)
  }
  window.addEventListener('keydown', onKey)

  let swipe = null
  function onPointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || !ctx.live()) return
    swipe = {id: event.pointerId, x: event.clientX, y: event.clientY}
    canvas.setPointerCapture?.(event.pointerId)
  }
  function onPointerMove(event) {
    if (!swipe || swipe.id !== event.pointerId) return
    const dx = event.clientX - swipe.x
    const dy = event.clientY - swipe.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
    swipe = {id: event.pointerId, x: event.clientX, y: event.clientY}
  }
  function cancelSwipe() {
    swipe = null
  }
  window.addEventListener('resize', cancelSwipe)
  document.addEventListener('visibilitychange', cancelSwipe)
  canvas.addEventListener('lostpointercapture', cancelSwipe)
  function onPointerUp(event) {
    if (swipe?.id !== event.pointerId) return
    if (event.type === 'pointerup') onPointerMove(event)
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
        step(sim)
        ctx.send('snakestate', snapshotOf(sim))
        present(sim)
      }
    }
    const shown = ctx.isHost ? sim : latest || sim
    view.draw(shown)
  })
  loop.start()

  return {
    postcard() {
      const current = latest || sim
      return {canvas, caption: '糖果花园 · 蓝方 ' + current.snakes.host.cells.length + ' : ' + current.snakes.guest.cells.length + ' 橙方'}
    },

    onState(next) {
      if (next?.t !== 'snake') return
      if (!ctx.isHost && next.final) return receive(next.final)
      if (!latest && !sim.tick && !ended && next.initial) Object.assign(sim, parseSnapshot(next.initial))
      updateHud(latest || sim)
    },

    onPhase() {
      updateHud(ctx.isHost ? sim : latest || sim)
    },

    onAction(name, data, from) {
      if (name === 'snakestate' && !ctx.isHost) {
        receive(data)
      } else if (name === 'snakein' && ctx.isHost) {
        if (ctx.live() && ctx.roleOf(from) === 'guest') turn(sim, 'guest', data?.dir)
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
      window.removeEventListener('resize', cancelSwipe)
      document.removeEventListener('visibilitychange', cancelSwipe)
      canvas.removeEventListener('lostpointercapture', cancelSwipe)
      window.removeEventListener('keydown', onKey)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      container.replaceChildren()
    }
  }
}
