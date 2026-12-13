import {glyph, portrait} from './portraits.js'
import {el, clear} from './ui.js'
import {fx} from './fx.js'

// 常用短句收进单独的抽屉，聊天记录不跟随游戏状态刷新。
export const PHRASES = [
  {group: '打招呼', items: ['你好呀', '等我一下', '手下留情']},
  {group: '鼓励', items: ['干得漂亮', '稳住，我们能赢', '别急，慢慢来']},
  {group: '提醒', items: ['轮到你了', '看这里', '我来试试']},
  {group: '再玩一会', items: ['哈哈哈', '再来一局', '换个游戏吧']}
]

export const EMOTES = [
  {id: 'pat', label: '击掌'}, {id: 'cheer', label: '加油'}, {id: 'thumb', label: '点赞'},
  {id: 'laugh', label: '哈哈'}, {id: 'wow', label: '精彩'}, {id: 'cry', label: '可惜'}
]

function sticker(id) {
  const shape = {pat: 'pat', cheer: 'cheer', thumb: 'like'}[id]
  const face = {laugh: '🐯', wow: '🐸', cry: '🐧'}[id]
  return el('span', {class: 'sticker'}, shape ? glyph(shape) : portrait(face, id === 'cry' ? 'thinking' : 'happy'))
}

const MAX_TEXT = 60
const MAX_ROWS = 40
const HIGH_FIVE_MS = 1600
const hudSelector = '.hud__side--right'

// 双方都用本地时钟配对。消费一次后清空两边，连点自己的手掌不能触发第二次合击。
export function pairedHands() {
  let last = null
  return (side, now) => {
    const pair = last && side !== last.side && now >= last.at && now - last.at <= HIGH_FIVE_MS
    last = pair || !side ? null : {side, at: now}
    return Boolean(side && pair)
  }
}

export function createChat(ctx) {
  let open = false, destroyed = false, unread = 0, bubbleTimer = 0, duetTimer = 0
  let source = null
  const pair = pairedHands()
  const greetings = new Map()
  const viewport = window.visualViewport
  const log = el('div', {class: 'chat__log', role: 'log', 'aria-label': '聊天记录'})
  const input = el('input', {
    class: 'input chat__input', maxLength: MAX_TEXT, placeholder: '说点什么…',
    'aria-label': '聊天内容', autocomplete: 'off', enterkeyhint: 'send',
    onkeydown: event => {
      if (event.key !== 'Escape') event.stopPropagation()
      if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault()
        sendText()
      }
    }
  })
  const sendBtn = el('button', {type: 'button', class: 'btn btn--primary btn--sm chat__send',
    onclick: () => sendText()}, '发送')
  const phrases = el('div', {class: 'chat__phrases', hidden: true},
    PHRASES.map(group => el('div', {class: 'chat__chips'},
      group.items.map(text => el('button', {class: 'chip', type: 'button', onclick: () => sendText(text)}, text)))))
  const presetBtn = el('button', {class: 'chat__presets', type: 'button', 'aria-expanded': 'false',
    onclick: () => setPresets(phrases.hidden)}, '短句')
  const action = (item, fast) => el('button', {
    class: fast ? 'chat__quick-action' : 'chat__emote', type: 'button',
    title: item.label, 'aria-label': item.label, onclick: () => sendEmote(item)
  }, sticker(item.id), el('span', {class: 'chat__emote-label'}, item.label))
  const emotes = el('div', {class: 'chat__emotes'}, EMOTES.map(item => action(item, false)))
  const panel = el('section', {class: 'chat__panel', hidden: true, 'aria-label': '桌边聊天'},
    el('div', {class: 'chat__head'},
      el('strong', {class: 'chat__title'}, '桌边聊天'), presetBtn,
      el('button', {class: 'chat__close', title: '关闭', 'aria-label': '关闭聊天',
        type: 'button', onclick: () => toggle(false)}, '×')),
    log, phrases, emotes, el('div', {class: 'chat__bar'}, input, sendBtn))
  const badge = el('span', {class: 'chat__badge', hidden: true}, '0')
  const button = el('button', {class: 'chat__fab', type: 'button', title: '聊天', 'aria-label': '聊天',
    'aria-expanded': 'false', onclick: () => toggle()}, glyph('chat'), badge)
  const bubble = el('div', {class: 'chat__bubble', role: 'status', hidden: true})
  const tray = el('div', {class: 'chat__quick', role: 'group', 'aria-label': '快捷互动', hidden: true},
    EMOTES.slice(0, 3).map(item => action(item, true)))
  const duet = el('div', {class: 'chat__duet', role: 'status', hidden: true},
    el('span', {class: 'chat__hands'}, glyph('pat'), glyph('pat')), el('strong', null, '默契击掌！'))
  const node = el('div', {class: 'chat table-talk'}, bubble, button, panel, tray, duet)

  function fit() {
    if (!open) return
    const height = viewport?.height || window.innerHeight
    const offset = window.innerHeight - height - (viewport?.offsetTop || 0)
    panel.style.maxHeight = Math.max(112, Math.min(304, height - 60)) + 'px'
    panel.style.bottom = 'calc(' + Math.max(8, offset + 8) + 'px + var(--safe-b,0px))'
    panel.classList.toggle('chat__panel--small', height < 300)
    if (document.activeElement === input) log.scrollTop = log.scrollHeight
  }

  function setPresets(show) {
    phrases.hidden = !show
    log.hidden = show
    emotes.hidden = show
    presetBtn.textContent = show ? '消息' : '短句'
    presetBtn.setAttribute('aria-expanded', String(show))
    if (!show && open) {
      log.scrollTop = log.scrollHeight
      unread = 0
      badge.hidden = true
    }
  }

  function hideQuick() {
    tray.hidden = true
    source?.setAttribute('aria-expanded', 'false')
    source = null
  }

  function toggle(next) {
    hideQuick()
    open = next === undefined ? !open : Boolean(next)
    button.setAttribute('aria-expanded', String(open))
    if (!open) input.blur()
    panel.hidden = !open
    setPresets(false)
    if (open) {
      bubble.hidden = true
      fit()
      if (window.innerWidth > 720 && window.innerHeight > 480) input.focus()
    }
  }

  function quick(trigger) {
    if (destroyed) return
    if (!tray.hidden) return hideQuick()
    toggle(false)
    duet.hidden = bubble.hidden = true
    source = trigger?.currentTarget || (trigger?.nodeType === 1 ? trigger : null)
    source?.setAttribute('aria-expanded', 'true')
    tray.hidden = false
    if (source && document.activeElement === source) tray.firstChild.focus()
  }

  function outside(event) {
    if (node.contains(event.target) || event.target.closest?.(hudSelector)) return
    // 点回桌面直接透传这一次操作。
    if (open) toggle(false)
    if (!tray.hidden && !source?.contains(event.target)) hideQuick()
  }

  function tapAvatar(event) {
    const side = event.target.closest?.(hudSelector)
    if (side) quick(side)
  }

  function onKey(event) {
    if (event.key === 'Escape' && (open || !tray.hidden)) {
      const back = source || button
      toggle(false)
      back.focus()
    } else if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.(hudSelector)) {
      event.preventDefault()
      quick(event.target)
    }
  }

  function describeAvatar() {
    const partner = document.querySelector(hudSelector)
    if (!partner) return
    partner.setAttribute('role', 'button')
    partner.tabIndex = 0
    partner.title = '和伙伴互动'
    partner.setAttribute('aria-label', '和伙伴互动')
    partner.setAttribute('aria-expanded', 'false')
  }

  function playerOf(id) {
    return ctx.players?.().find(p => p.id === id) || {name: '伙伴', avatar: '🦊'}
  }

  function showBubble(content, side, ms) {
    if (document.hidden || !tray.hidden || !duet.hidden) return
    clear(bubble).append(content)
    bubble.dataset.side = side
    bubble.hidden = false
    clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => { bubble.hidden = true }, ms)
  }

  function celebrate() {
    if (document.hidden) return
    bubble.hidden = true
    hideQuick()
    duet.hidden = false
    ctx.audio?.play('glass')
    if (!fx.reduced) {
      const r = duet.firstChild.getBoundingClientRect()
      fx.burst(r.left + r.width / 2, r.top + r.height / 2, '#ffe09b', 9, 'star')
    }
    clearTimeout(duetTimer)
    duetTimer = setTimeout(() => { duet.hidden = true }, 1260)
  }

  function greet(who, side, id) {
    if (fx.reduced || document.hidden) return
    const seat = who.isHost ? ':first-child' : ':last-child'
    const hud = side === 'me' ? '.hud__side:first-child' : hudSelector
    const face = document.querySelector('.seats .seat' + seat + ' .portrait, ' + hud + ' .avatar')
    if (!face?.animate) return
    const dip = id === 'cry' ? 'translateY(3px) rotate(-11deg)' : 'translateY(-5px) rotate(8deg)'
    greetings.get(side)?.cancel()
    const wave = face.animate([{transform: 'none'}, {transform: dip}, {transform: 'none'}],
      {duration: 240, easing: 'ease-out'})
    greetings.set(side, wave)
    wave.onfinish = () => { if (greetings.get(side) === wave) greetings.delete(side) }
  }

  function receive(id, text, item) {
    const who = playerOf(id)
    const mine = id === ctx.selfId
    const side = mine ? 'me' : 'other'
    const payload = () => item
      ? el('span', {class: 'sticker-message'}, sticker(item.id), text) : text
    const sent = mine ? el('i', {class: 'chat__sent', title: '发送中'}, '…') : null
    log.append(el('div', {class: 'chat__row' + (mine ? ' chat__row--mine' : '')},
      el('span', {class: 'chat__avatar', title: who.name}, portrait(who.avatar)),
      el('span', {class: 'chat__text'}, payload()), sent))
    while (log.children.length > MAX_ROWS) log.firstChild.remove()
    log.scrollTop = log.scrollHeight
    if (item) greet(who, side, item.id)
    const paired = item?.id === 'pat' && pair(side, performance.now())
    if (paired) celebrate()
    if (!mine && (!open || log.hidden)) {
      badge.textContent = String(Math.min(99, ++unread))
      badge.hidden = false
    }
    if (!open && !paired) {
      const message = item ? payload() : (mine ? '我 · ' : who.name + ' · ') + text
      showBubble(message, side, item ? 1500 : 2500)
    }
    return sent
  }

  async function deliver(text, item) {
    hideQuick()
    if (open && (window.innerWidth <= 720 || window.innerHeight <= 480)) toggle(false)
    if (open) setPresets(false)
    const sent = receive(ctx.selfId, text, item)
    ctx.audio?.play(item ? 'ready' : 'click')
    let ok = false
    try {
      ok = await (item ? ctx.send('emote', {id: item.id}) : ctx.send('chat', {text})) !== false
    } catch { /* 重连期间发送失败 */ }
    if (destroyed) return
    sent.textContent = ok ? '✓' : '!'
    sent.title = ok ? '已发送' : '发送失败'
    if (!ok) {
      if (item?.id === 'pat') pair(null, 0)
      showBubble('发送失败，请重试', 'me', 1800)
    }
  }

  function sendText(preset) {
    const text = (preset ?? input.value).trim().slice(0, MAX_TEXT)
    if (!text) return
    if (!preset) input.value = ''
    deliver(text)
  }

  function sendEmote(item) {
    deliver(item.label, item)
  }

  function visibility() {
    if (!document.hidden && !destroyed) return
    for (const wave of greetings.values()) wave.cancel()
    greetings.clear()
    pair(null, 0)
    hideQuick()
    duet.hidden = bubble.hidden = true
    clearTimeout(bubbleTimer)
    clearTimeout(duetTimer)
  }

  input.addEventListener('focus', () => {
    setPresets(false)
    panel.classList.add('chat__panel--typing')
    fit()
  })
  input.addEventListener('blur', () => panel.classList.remove('chat__panel--typing'))
  viewport?.addEventListener('resize', fit)
  viewport?.addEventListener('scroll', fit)
  window.addEventListener('resize', fit)
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('click', tapAvatar)
  document.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', visibility)
  describeAvatar()

  return {
    node, toggle, quick,
    onIncoming(type, data, from) {
      if (destroyed || from === ctx.selfId) return
      if (type === 'chat') {
        const text = typeof data?.text === 'string' ? data.text.trim().slice(0, MAX_TEXT) : ''
        if (text) receive(from, text)
      } else if (type === 'emote') {
        const item = EMOTES.find(entry => entry.id === data?.id)
        if (item) receive(from, item.label, item)
      }
    },
    destroy() {
      destroyed = true
      toggle(false)
      visibility()
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
      window.removeEventListener('resize', fit)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('click', tapAvatar)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', visibility)
      clear(node)
      node.remove()
    }
  }
}
