import {createTank, setInput, step, snapshotOf, parseSnapshot, noteFor, EMPTY_INPUT, STEP, GRID} from './logic.js'
import {createTankView} from './view.js'
import {createTankBot} from './bot.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'

// 前进 / 倒车 / 左转 / 右转 / 开火
const KEYMAP = {
  ArrowUp: 'up',
  w: 'up',
  W: 'up',
  ArrowDown: 'down',
  s: 'down',
  S: 'down',
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  ' ': 'fire',
  j: 'fire',
  J: 'fire',
  k: 'fire',
  K: 'fire'
}

export function createInitial() {
  // 迷宫按种子生成：同一个种子两端生成出来的迷宫一模一样
  return {t: 'tank', seed: Math.floor(Math.random() * 1e9) + 1, winner: null}
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '坦克动荡迷宫'})
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'tank-wrap'}, canvas))
  const tip = el('div', {class: 'tiny muted tank-tip'}, 'W / ↑ 前进　S / ↓ 倒车　A D / ← → 转向　空格 / J 开炮（子弹撞墙会反弹，也会打到自己）')
  container.append(hud.node, wrap, tip)

  const countdown = createCountdown(ctx, wrap)
  const view = createTankView(canvas)
  const fit = fitBox(wrap.firstChild, {ratio: GRID.rows / GRID.cols})

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  // 房主：权威模拟；客人：只等快照（先用同一个种子生成的迷宫画着）
  const seed = Number(ctx.state()?.seed) || 1
  const fight = createTank(seed)
  // 房间里有人机时：它占客人座位，自己找路、开炮
  const bot = ctx.bot ? createTankBot({ctx, fight, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  const input = {...EMPTY_INPUT}
  let inputDirty = false
  let latest = null
  let ended = false
  let acc = 0
  let stepCount = 0
  let lastInputSent = 0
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
    bannerTimer = setTimeout(() => (banner.hidden = true), 1400)
  }

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局 · 击毁对方坦克` : '')
    hud.setScore(room?.scores.host ?? 0, room?.scores.guest ?? 0)
    hud.setTurn(myRole === 'host' ? '你是蓝方' : '你是橙方', true)
  }

  function finish(winner, note) {
    if (ended) return
    ended = true
    const mine = winner === myRole
    showBanner(winner === 'draw' ? '平局' : mine ? '击毁对方！' : '被击毁了', mine)
    ctx.audio.play(mine ? 'win' : 'lose')
    ctx.haptics.buzz([30, 30, 60])
    if (ctx.isHost) {
      ctx.setState({t: 'tank', seed: fight.seed, winner}).catch(() => {})
      ctx.endRound(winner, note)
    }
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event.startsWith('fire:')) ctx.audio.play('cast')
      else if (event === 'bounce') ctx.audio.play('wall')
      else if (event.startsWith('boom:')) {
        ctx.audio.play('goal')
        ctx.haptics.buzz(30)
      } else if (event.startsWith('over:')) finish(event.slice(5), noteFor(fight))
    }
  }

  /* ---------- 输入：键盘 + 屏幕按钮 ---------- */

  function setKey(name, down) {
    if (input[name] === down) return
    input[name] = down
    inputDirty = true
  }

  const hold = (label, hint, name, className = 'pad-btn') => {
    const button = el('button', {class: className}, label, hint ? el('small', null, hint) : null)
    const down = (event) => {
      event.preventDefault()
      button.setPointerCapture?.(event.pointerId)
      setKey(name, true)
    }
    const up = () => setKey(name, false)
    button.addEventListener('pointerdown', down)
    button.addEventListener('pointerup', up)
    button.addEventListener('pointercancel', up)
    button.addEventListener('contextmenu', (event) => event.preventDefault())
    return button
  }

  const dpad = el(
    'div',
    {class: 'dpad'},
    hold('↑', '前进', 'up', 'pad-btn dpad__up'),
    hold('←', '左转', 'left', 'pad-btn dpad__left'),
    hold('↓', '倒车', 'down', 'pad-btn dpad__down'),
    hold('→', '右转', 'right', 'pad-btn dpad__right')
  )
  const fire = hold('开炮', '空格', 'fire', 'pad-btn tank-fire')
  container.append(el('div', {class: 'tank-controls'}, dpad, fire))

  function onKeyDown(event) {
    const name = KEYMAP[event.key]
    if (!name) return
    event.preventDefault()
    setKey(name, true)
  }
  function onKeyUp(event) {
    const name = KEYMAP[event.key]
    if (!name) return
    setKey(name, false)
  }
  function releaseAll() {
    for (const name of Object.keys(input)) input[name] = false
    inputDirty = true
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', releaseAll)

  const loop = createLoop((dt) => {
    countdown.update()
    const now = performance.now()
    if (ctx.isHost && !ended && ctx.live()) {
      bot?.update(dt)
      acc += dt / 1000
      let guard = 0
      while (acc >= STEP && guard++ < 5 && !ended) {
        acc -= STEP
        setInput(fight, myRole, input)
        handleEvents(step(fight))
        if (++stepCount % 2 === 0) ctx.send('tankstate', snapshotOf(fight))
      }
    }
    if (!ctx.isHost && !ended && ctx.live() && (inputDirty || now - lastInputSent > 150)) {
      inputDirty = false
      lastInputSent = now
      ctx.send('tankin', {...input})
    }
    view.draw(ctx.isHost ? fight : latest || fight, dt)
    updateHud()
  })
  loop.start()
  updateHud()

  return {
    onState(next) {
      if (!next || next.t !== 'tank') return
      updateHud()
    },

    onPhase() {
      updateHud()
    },

    onAction(name, data, from) {
      if (name === 'tankstate' && !ctx.isHost) {
        const parsed = parseSnapshot(data)
        if (!parsed) return
        const before = latest
        latest = parsed
        if (before) {
          for (const role of ['host', 'guest']) {
            if (before.tanks[role].alive && !parsed.tanks[role].alive) {
              ctx.audio.play('goal')
              ctx.haptics.buzz(30)
            }
          }
        }
        if (parsed.winner && !ended) finish(parsed.winner, noteFor(parsed))
      } else if (name === 'tankin' && ctx.isHost) {
        if (ctx.roleOf(from) !== 'guest') return
        setInput(fight, 'guest', data)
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
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      container.replaceChildren()
    }
  }
}
