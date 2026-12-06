import {createTank, setInput, step, snapshotOf, parseSnapshot, noteFor, EMPTY_INPUT, STEP, GRID} from './logic.js'
import {createTankView} from './view.js'
import {createTankBot} from './bot.js'
import {createHud, createCountdown, createLoop} from '../../core/gamekit.js'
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
  const stageBox = el('div', {class: 'tank-wrap'}, canvas)
  const leftCol = el('div', {class: 'tank-side'})
  const rightCol = el('div', {class: 'tank-side'})
  const row = el('div', {class: 'tank-row'}, leftCol, stageBox, rightCol)
  const controlsRow = el('div', {class: 'tank-controls'})
  const wrap = el('div', {class: 'stage'}, row)
  const tip = el('div', {class: 'tiny muted tank-tip'}, 'W / ↑ 前进　S / ↓ 倒车　A D / ← → 转向　空格 / J 开炮；触屏用摇杆 + 开炮键（子弹撞墙会反弹，也会打到自己）')
  container.append(hud.node, wrap, controlsRow, tip)

  const countdown = createCountdown(ctx, wrap)
  const view = createTankView(canvas)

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

  /* ---------- 布局：横屏矮屏时摇杆在左、开炮在右；其余情况排在舞台下面 ---------- */

  const ratio = GRID.rows / GRID.cols
  const isWide = () => window.innerWidth > window.innerHeight && window.innerHeight <= 560
  let wideMode = null
  function applyMode() {
    const wide = isWide()
    if (wide === wideMode) return
    wideMode = wide
    row.classList.toggle('is-wide', wide)
    container.classList.toggle('is-wide', wide)
    if (wide) {
      leftCol.append(stick)
      rightCol.append(fire)
      controlsRow.hidden = true
    } else {
      controlsRow.hidden = false
      controlsRow.append(stick, fire)
    }
  }
  function fit() {
    applyMode()
    const wide = wideMode
    const sideW = wide ? leftCol.offsetWidth + rightCol.offsetWidth + 16 : 0
    const w = wrap.clientWidth - sideW
    const h = wrap.clientHeight
    if (w <= 0 || h <= 0) return
    stageBox.style.width = Math.max(180, Math.floor(Math.min(w, h / ratio))) + 'px'
  }

  // 强制横屏：手机竖着拿时盖一层提示，并且不接受本地输入（模拟照常跑，不拖累对方）
  const touch = Boolean(window.matchMedia?.('(pointer: coarse)').matches) || 'ontouchstart' in window
  const rotate = el(
    'div',
    {class: 'rotate-hint', hidden: true},
    el('div', {class: 'rotate-hint__icon'}, '📱'),
    el('div', {class: 'rotate-hint__text'}, '请把手机横过来'),
    el('div', {class: 'tiny muted'}, '坦克动荡是横屏游戏，横过来才玩得爽')
  )
  container.append(rotate)
  const isPortrait = () => window.innerHeight > window.innerWidth
  const blocked = () => touch && isPortrait()

  /* ---------- 输入：键盘 + 摇杆 + 开炮键 ---------- */

  function setKey(name, down) {
    if (input[name] === down) return
    input[name] = down
    inputDirty = true
  }

  const stickKnob = el('div', {class: 'tank-stick__knob'})
  const stick = el('div', {class: 'tank-stick'}, stickKnob, el('span', {class: 'tank-stick__hint'}, '摇杆'))
  let stickId = null

  // 摇杆：往上推前进、往下拉倒车、往左右打方向；松手回中
  function setStick(dx, dy) {
    const reach = stick.clientWidth * 0.3 || 30
    stickKnob.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`
    setKey('up', dy < -0.35)
    setKey('down', dy > 0.35)
    setKey('left', dx < -0.35)
    setKey('right', dx > 0.35)
  }
  function moveStick(event) {
    const rect = stick.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const reach = rect.width / 2 - stickKnob.offsetWidth / 2 || 30
    const dx = Math.max(-1, Math.min(1, (event.clientX - cx) / reach))
    const dy = Math.max(-1, Math.min(1, (event.clientY - cy) / reach))
    setStick(dx, dy)
  }
  const onStickDown = (event) => {
    event.preventDefault()
    stickId = event.pointerId
    stick.classList.add('is-active')
    moveStick(event)
    try {
      stick.setPointerCapture?.(event.pointerId)
    } catch {
      /* 捕获失败不影响拖动：指针在别处松开时由 window 上的监听收尾 */
    }
  }
  const onStickMove = (event) => {
    if (event.pointerId !== stickId) return
    moveStick(event)
  }
  const onStickUp = (event) => {
    if (event.pointerId !== stickId) return
    stickId = null
    stick.classList.remove('is-active')
    setStick(0, 0)
  }
  stick.addEventListener('pointerdown', onStickDown)
  stick.addEventListener('pointermove', onStickMove)
  stick.addEventListener('pointerup', onStickUp)
  stick.addEventListener('pointercancel', onStickUp)
  stick.addEventListener('contextmenu', (event) => event.preventDefault())
  // 指针在摇杆外面松开（没捕获成功、或手指滑出屏幕）也要收尾
  const onWindowUp = (event) => {
    if (stickId !== null && event.pointerId === stickId) onStickUp(event)
  }
  window.addEventListener('pointerup', onWindowUp)
  window.addEventListener('pointercancel', onWindowUp)

  // 开炮键：按住连发
  const fire = el('button', {class: 'pad-btn tank-fire'}, '开炮', el('small', null, '空格'))
  const onFireDown = (event) => {
    event.preventDefault()
    fire.setPointerCapture?.(event.pointerId)
    setKey('fire', true)
  }
  const onFireUp = () => setKey('fire', false)
  fire.addEventListener('pointerdown', onFireDown)
  fire.addEventListener('pointerup', onFireUp)
  fire.addEventListener('pointercancel', onFireUp)
  fire.addEventListener('contextmenu', (event) => event.preventDefault())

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
    // 正在拖摇杆时不清它：有些环境在拖动途中会触发一次 blur，摇杆要等 pointerup / pointercancel 才收
    if (stickId === null) {
      stick.classList.remove('is-active')
      stickKnob.style.transform = ''
    }
    inputDirty = true
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', releaseAll)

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

  fit()
  window.addEventListener('resize', fit)
  let observer = null
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(fit)
    observer.observe(wrap)
  }

  const loop = createLoop((dt) => {
    countdown.update()
    const now = performance.now()
    const frame = blocked() ? {...EMPTY_INPUT} : input
    if (ctx.isHost && !ended && ctx.live()) {
      bot?.update(dt)
      acc += dt / 1000
      let guard = 0
      while (acc >= STEP && guard++ < 5 && !ended) {
        acc -= STEP
        setInput(fight, myRole, frame)
        handleEvents(step(fight))
        if (++stepCount % 2 === 0) ctx.send('tankstate', snapshotOf(fight))
      }
    }
    if (!ctx.isHost && !ended && ctx.live() && (inputDirty || now - lastInputSent > 150)) {
      inputDirty = false
      lastInputSent = now
      ctx.send('tankin', {...frame})
    }
    view.draw(ctx.isHost ? fight : latest || fight, dt)
    updateHud()
    rotate.hidden = !blocked()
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
      window.removeEventListener('resize', fit)
      observer?.disconnect()
      container.classList.remove('is-wide')
      bot?.destroy()
      ctx.setBot?.(null)
      clearTimeout(bannerTimer)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      stick.removeEventListener('pointerdown', onStickDown)
      stick.removeEventListener('pointermove', onStickMove)
      stick.removeEventListener('pointerup', onStickUp)
      stick.removeEventListener('pointercancel', onStickUp)
      window.removeEventListener('pointerup', onWindowUp)
      window.removeEventListener('pointercancel', onWindowUp)
      fire.removeEventListener('pointerdown', onFireDown)
      fire.removeEventListener('pointerup', onFireUp)
      fire.removeEventListener('pointercancel', onFireUp)
      container.replaceChildren()
    }
  }
}
