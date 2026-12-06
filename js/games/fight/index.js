import {createFight, setInput, setSkin, step, snapshotOf, parseSnapshot, noteFor, EMPTY_INPUT, STEP, STAGE} from './logic.js'
import {createFightView} from './view.js'
import {SKINS, DEFAULT_SKIN, isSkinId} from './skins.js'
import {createHud, createCountdown, createLoop, fitBox} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'
import {store} from '../../core/storage.js'

const KEYMAP = {
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  ArrowUp: 'jump',
  w: 'jump',
  W: 'jump',
  ' ': 'jump',
  j: 'punch',
  J: 'punch',
  k: 'kick',
  K: 'kick'
}

export function createInitial() {
  return {t: 'fight', winner: null}
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '大便超人对战舞台'})
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'fight-wrap'}, canvas))
  const tip = el('div', {class: 'tiny muted fight-tip'}, '走：← →　跳：W / 空格　便便拳：J　黄金旋风腿：K')
  container.append(hud.node, wrap, tip)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  const countdown = createCountdown(ctx, wrap)
  const view = createFightView(canvas)
  // 舞台按可用高度定宽：不然画布会比舞台高，把下面的提示、皮肤栏和操作区盖住
  const fit = fitBox(wrap.firstChild, {ratio: STAGE.h / STAGE.w})

  // 强制横屏：手机竖着拿时盖一层提示，并且不接受本地输入（模拟照常跑，不拖累对方）
  const touch = Boolean(window.matchMedia?.('(pointer: coarse)').matches) || 'ontouchstart' in window
  const rotate = el(
    'div',
    {class: 'rotate-hint', hidden: true},
    el('div', {class: 'rotate-hint__icon'}, '📱'),
    el('div', {class: 'rotate-hint__text'}, '请把手机横过来'),
    el('div', {class: 'tiny muted'}, '大便超人是横版格斗，横屏才玩得爽')
  )
  container.append(rotate)
  const isPortrait = () => window.innerHeight > window.innerWidth
  const blocked = () => touch && isPortrait()

  const input = {...EMPTY_INPUT}
  let inputDirty = false
  // 皮肤只是外观：自己选自己的，选好记在本地，下次进来还是它
  let mySkin = isSkinId(store.get('fightSkin')) ? store.get('fightSkin') : DEFAULT_SKIN

  function setKey(name, down) {
    if (input[name] === down) return
    input[name] = down
    inputDirty = true
  }

  const skinButtons = SKINS.map((skin) =>
    el(
      'button',
      {
        class: 'chip',
        type: 'button',
        'aria-pressed': String(skin.id === mySkin),
        onclick: () => pickSkin(skin.id)
      },
      skin.name
    )
  )
  const skinBar = el('div', {class: 'skin-bar'}, el('span', {class: 'tiny muted'}, '皮肤'), ...skinButtons)

  function pickSkin(id) {
    if (!isSkinId(id) || id === mySkin) return
    mySkin = id
    store.set('fightSkin', id)
    inputDirty = true
    if (ctx.isHost) setSkin(fight, myRole, id)
    for (const [index, skin] of SKINS.entries()) {
      skinButtons[index].setAttribute('aria-pressed', String(skin.id === id))
    }
    ctx.audio.play('click')
  }

  const hold = (label, hint, name) => {
    const button = el('button', {class: 'pad-btn'}, label, el('small', null, hint))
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
  container.append(
    skinBar,
    el(
      'div',
      {class: 'fight-controls'},
      el('div', {class: 'fight-controls__group'}, hold('←', '左', 'left'), hold('→', '右', 'right')),
      el(
        'div',
        {class: 'fight-controls__group'},
        hold('跳', 'W', 'jump'),
        hold('拳', 'J', 'punch'),
        hold('脚', 'K', 'kick')
      )
    )
  )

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

  // 房主：权威模拟；客人：只等快照（先用开局站位画着）
  const fight = createFight()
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
    hud.setLabel(room ? `第 ${room.round} 局 · 打空对方的血条` : '')
    hud.setScore(room?.scores.host ?? 0, room?.scores.guest ?? 0)
    hud.setTurn(myRole === 'host' ? '你是红方' : '你是蓝方', true)
  }

  function finish(winner, note) {
    if (ended) return
    ended = true
    const mine = winner === myRole
    showBanner(winner === 'draw' ? '平局' : winner === myRole ? 'K.O.！' : '被 K.O. 了', mine)
    ctx.audio.play('goal')
    ctx.haptics.buzz([30, 30, 60])
    if (ctx.isHost) {
      ctx.setState({t: 'fight', winner}).catch(() => {})
      ctx.endRound(winner, note)
    }
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event.startsWith('swing:')) ctx.audio.play('move')
      else if (event.startsWith('hit:')) {
        ctx.audio.play('hit')
        ctx.haptics.buzz(12)
      } else if (event.startsWith('jump:')) ctx.audio.play('rotate')
      else if (event.startsWith('land:')) ctx.audio.play('wall')
      else if (event.startsWith('over:')) finish(event.slice(5), noteFor(fight))
    }
  }

  const loop = createLoop((dt) => {
    countdown.update()
    const now = performance.now()
    if (ctx.isHost && !ended && ctx.live()) {
      setSkin(fight, myRole, mySkin)
      acc += dt / 1000
      let guard = 0
      while (acc >= STEP && guard++ < 5 && !ended) {
        acc -= STEP
        setInput(fight, myRole, blocked() ? EMPTY_INPUT : input)
        handleEvents(step(fight))
        if (++stepCount % 2 === 0) ctx.send('fightstate', snapshotOf(fight))
      }
    }
    if (!ctx.isHost && !ended && ctx.live() && (inputDirty || now - lastInputSent > 150)) {
      inputDirty = false
      lastInputSent = now
      ctx.send('fightin', {...(blocked() ? EMPTY_INPUT : input), skin: mySkin})
    }
    // 客人：自己刚换的皮肤先在本地生效，不等房主的快照回来
    if (!ctx.isHost && latest) latest.skins[myRole] = mySkin
    view.draw(ctx.isHost ? fight : latest || fight, dt)
    updateHud()
    rotate.hidden = !blocked()
  })
  loop.start()
  updateHud()

  return {
    onState(next) {
      if (!next || next.t !== 'fight') return
      updateHud()
    },

    onPhase() {
      updateHud()
    },

    onAction(name, data, from) {
      if (name === 'fightstate' && !ctx.isHost) {
        const parsed = parseSnapshot(data)
        if (!parsed) return
        const before = latest
        latest = parsed
        if (!before || before.fighters.host.hp !== parsed.fighters.host.hp || before.fighters.guest.hp !== parsed.fighters.guest.hp) {
          ctx.audio.play('hit')
          ctx.haptics.buzz(12)
        }
        if (parsed.winner && !ended) finish(parsed.winner, noteFor(parsed))
      } else if (name === 'fightin' && ctx.isHost) {
        if (ctx.roleOf(from) !== 'guest') return
        if (isSkinId(data?.skin)) setSkin(fight, 'guest', data.skin)
        setInput(fight, 'guest', data)
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      fit()
      clearTimeout(bannerTimer)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      container.replaceChildren()
    }
  }
}
