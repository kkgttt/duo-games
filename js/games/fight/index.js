import {createFight, setInput, setSkin, setLoadout, step, snapshotOf, parseSnapshot, noteFor, normalizeLoadout, EMPTY_INPUT, STEP, STAGE, SKILLS} from './logic.js'
import {createFightView} from './view.js'
import {createFightBot} from './bot.js'
import {SKINS, DEFAULT_SKIN, isSkinId} from './skins.js'
import {readLoadout, sameLoadout} from './loadout.js'
import {createHud, createCountdown, createLoop} from '../../core/gamekit.js'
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
  K: 'kick',
  l: 'guard',
  L: 'guard',
  u: 'dodge',
  U: 'dodge'
}

// 数字键放技能：1、2、3 是自己带的第 1、2、3 个技能
const SKILL_KEYS = {'1': 1, '2': 2, '3': 3}

export function createInitial() {
  return {t: 'fight', winner: null}
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '大便超人对战舞台'})
  const stageBox = el('div', {class: 'fight-wrap'}, canvas)
  const leftCol = el('div', {class: 'fight-left'})
  const rightCol = el('div', {class: 'fight-right'})
  const row = el('div', {class: 'fight-row'}, leftCol, stageBox, rightCol)
  const wrap = el('div', {class: 'stage'}, row)
  const tip = el('div', {class: 'tiny muted fight-tip'}, '走：← →　跳：W / 空格　拳：J　脚：K　防：按住 L　闪：U　技能：1 2 3')
  container.append(hud.node, wrap, tip)

  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  const countdown = createCountdown(ctx, wrap)
  const view = createFightView(canvas)

  // 舞台按可用空间定宽：
  // - 横屏矮屏（手机横过来）：移动键和皮肤挪到舞台左边、拳脚和技能挪到右边，舞台把高度用满
  // - 其余情况：技能栏在舞台右边，移动键、皮肤、拳脚排在舞台下面
  const ratio = STAGE.h / STAGE.w
  const isWide = () => window.innerWidth > window.innerHeight && window.innerHeight <= 560
  let wideMode = null
  function applyMode() {
    const wide = isWide()
    if (wide === wideMode) return
    wideMode = wide
    row.classList.toggle('is-wide', wide)
    container.classList.toggle('is-wide', wide)
    if (wide) {
      leftCol.append(moveGroup, skinBar)
      rightCol.append(skillPanel, actionGroup)
    } else {
      rightCol.append(skillPanel)
      container.append(skinBar, controlsRow)
    }
  }
  function fit() {
    applyMode()
    const wide = wideMode
    const sideW = wide ? leftCol.offsetWidth + rightCol.offsetWidth + 16 : rightCol.offsetWidth + 8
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
    el('div', {class: 'tiny muted'}, '大便超人是横版格斗，横屏才玩得爽')
  )
  container.append(rotate)
  const isPortrait = () => window.innerHeight > window.innerWidth
  const blocked = () => touch && isPortrait()

  const input = {...EMPTY_INPUT}
  let inputDirty = false
  let pendingSkill = 0
  // 皮肤只是外观：自己选自己的，选好记在本地，下次进来还是它
  let mySkin = isSkinId(store.get('fightSkin')) ? store.get('fightSkin') : DEFAULT_SKIN
  // 带哪 3 个技能：准备阶段就挑好了，房间状态里有就以它为准
  const roomLoadout = ctx.room()?.loadout || {}
  const myLoadout = normalizeLoadout(roomLoadout[myRole]?.length ? roomLoadout[myRole] : readLoadout(store))

  function setKey(name, down) {
    if (input[name] === down) return
    input[name] = down
    inputDirty = true
  }

  function pressSkill(slot) {
    if (!myLoadout[slot - 1]) return
    pendingSkill = slot
    inputDirty = true
    ctx.audio.play('click')
  }

  // 技能栏：只放自己带的那 3 个，按 1 / 2 / 3 或点按钮
  const skillPanel = el('div', {class: 'skill-panel'})
  rightCol.append(skillPanel)
  const skillButtons = myLoadout.map((n, index) => {
    const skill = SKILLS[n - 1]
    const name = el('span', {class: 'skill-btn__name'}, skill.name)
    const button = el(
      'button',
      {
        class: `skill-btn ${index === 0 ? 'is-first' : ''}`,
        type: 'button',
        title: `${index + 1} ${skill.name}`,
        onclick: () => pressSkill(index + 1)
      },
      el('span', {class: 'skill-btn__n'}, String(index + 1)),
      name
    )
    skillPanel.append(button)
    return {button, name, n, shown: skill.name}
  })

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
  // 移动键、皮肤、拳脚、防闪：横屏矮屏时在舞台两侧（applyMode 会挪位置），其余情况排在舞台下面
  const moveGroup = el('div', {class: 'fight-controls__group'}, hold('←', '左', 'left'), hold('→', '右', 'right'))
  const actionGroup = el(
    'div',
    {class: 'fight-controls__group'},
    hold('跳', 'W', 'jump'),
    hold('拳', 'J', 'punch'),
    hold('脚', 'K', 'kick'),
    hold('防', 'L', 'guard'),
    hold('闪', 'U', 'dodge')
  )
  const controlsRow = el('div', {class: 'fight-controls'}, moveGroup, actionGroup)
  container.append(skinBar, controlsRow)

  fit()
  window.addEventListener('resize', fit)
  let observer = null
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(fit)
    observer.observe(wrap)
  }

  function onKeyDown(event) {
    const skill = SKILL_KEYS[event.key]
    if (skill) {
      event.preventDefault()
      if (!event.repeat) pressSkill(skill)
      return
    }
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
  if (ctx.isHost) {
    setLoadout(fight, myRole, myLoadout)
    setLoadout(fight, theirRole, roomLoadout[theirRole])
  }
  // 房间里有人机时：它占客人座位，自己走近、出招
  const bot = ctx.bot ? createFightBot({ctx, fight, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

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

  /** 技能栏上的冷却：转好了显示招式名，冷却中显示剩余秒数 */
  function updateSkillButtons(shown) {
    const cd = shown.fighters[myRole].cd || []
    for (const item of skillButtons) {
      const left = Number(cd[item.n]) || 0
      const text = left > 0 ? left.toFixed(1) : SKILLS[item.n - 1].name
      if (item.shown !== text) {
        item.shown = text
        item.name.textContent = text
        item.button.classList.toggle('is-cooling', left > 0)
      }
    }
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
      else if (event.startsWith('skill:')) ctx.audio.play('cast')
      else if (event.startsWith('hit:')) {
        ctx.audio.play('hit')
        ctx.haptics.buzz(12)
      } else if (event.startsWith('block:')) {
        ctx.audio.play('block')
        ctx.haptics.buzz(8)
      } else if (event.startsWith('parry:')) {
        ctx.audio.play('parry')
        ctx.haptics.buzz(20)
      } else if (event.startsWith('break:')) {
        ctx.audio.play('wrong')
        ctx.haptics.buzz(30)
      } else if (event.startsWith('evade:')) ctx.audio.play('dodge')
      else if (event.startsWith('dodge:')) ctx.audio.play('dodge')
      else if (event.startsWith('guard:')) ctx.audio.play('wall')
      else if (event === 'boom') {
        ctx.audio.play('goal')
        ctx.haptics.buzz(20)
      } else if (event.startsWith('jump:')) ctx.audio.play('rotate')
      else if (event.startsWith('land:')) ctx.audio.play('wall')
      else if (event.startsWith('over:')) finish(event.slice(5), noteFor(fight))
    }
  }

  const loop = createLoop((dt) => {
    countdown.update()
    const now = performance.now()
    const frame = blocked() ? {...EMPTY_INPUT} : {...input, skill: pendingSkill}
    if (ctx.isHost && !ended && ctx.live()) {
      setSkin(fight, myRole, mySkin)
      bot?.update(dt)
      acc += dt / 1000
      let guard = 0
      while (acc >= STEP && guard++ < 5 && !ended) {
        acc -= STEP
        setInput(fight, myRole, frame)
        const before = fight.tick
        handleEvents(step(fight))
        // 这一步真的推进了，按键才算用掉；顿帧或别的空转时留到下一帧，别把按下的技能弄丢
        if (fight.tick !== before) {
          pendingSkill = 0
          frame.skill = 0
        }
        if (++stepCount % 2 === 0) ctx.send('fightstate', snapshotOf(fight))
      }
    }
    if (!ctx.isHost && !ended && ctx.live() && (inputDirty || now - lastInputSent > 150)) {
      inputDirty = false
      lastInputSent = now
      pendingSkill = 0
      ctx.send('fightin', {...frame, skin: mySkin, loadout: myLoadout})
    }
    // 客人：自己刚换的皮肤先在本地生效，不等房主的快照回来
    if (!ctx.isHost && latest) {
      latest.skins[myRole] = mySkin
      latest.fighters[myRole].loadout = myLoadout
    }
    const shown = ctx.isHost ? fight : latest || fight
    view.draw(shown, dt)
    updateSkillButtons(shown)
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
        if (Array.isArray(data?.loadout)) {
          const next = normalizeLoadout(data.loadout)
          if (!sameLoadout(next, fight.fighters.guest.loadout)) setLoadout(fight, 'guest', next)
        }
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
      container.replaceChildren()
    }
  }
}
