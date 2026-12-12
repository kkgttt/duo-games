import {glyph, portrait} from './portraits.js'
import {el, clear} from './ui.js'

// 常驻短语：来自国内游戏里真实在用的快捷消息（催促 / 鼓励 / 调侃 / 闲聊）
export const PHRASES = [
  {group: '催一下', items: ['快点啊', '快点吧，我等到花儿都谢了', '轮到你了']},
  {group: '鼓励', items: ['稳住，我们能赢', '干得漂亮', '加油', '别急，慢慢来']},
  {group: '调侃', items: ['就这？', '打得不错', '抱歉', '技不如人，甘拜下风', '？', '不要以为你赢了']},
  {group: '闲聊', items: ['哈哈哈', '你好呀', '再来一局', '手下留情']}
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

/**
 * 对局内的聊天面板：右下角一个悬浮按钮，点开是消息列表 + 常驻短语 + 小表情 + 输入框。
 * 面板关着的时候，对方发来的消息会在顶部冒个气泡并累计未读数。
 *
 * ctx: {send(name, data), players(), selfId, audio}
 */
export function createChat(ctx) {
  const log = el('div', {class: 'chat__log'})
  const input = el('input', {
    class: 'input chat__input',
    maxLength: MAX_TEXT,
    placeholder: '说点什么…',
    onkeydown: (event) => {
      if (event.key === 'Enter') sendText()
    }
  })
  const sendBtn = el('button', {class: 'btn btn--primary btn--sm', onclick: () => sendText()}, '发送')

  const phrases = el(
    'div',
    {class: 'chat__phrases'},
    PHRASES.map((group) =>
      el(
        'div',
        {class: 'chat__group'},
        el('div', {class: 'chat__group-title'}, group.group),
        el(
          'div',
          {class: 'chat__chips'},
          group.items.map((text) => el('button', {class: 'chip', onclick: () => sendText(text)}, text))
        )
      )
    )
  )

  const emotes = el(
    'div',
    {class: 'chat__emotes'},
    EMOTES.map((item) =>
      el(
        'button',
        {class: 'chat__emote', onclick: () => sendEmote(item.id)},
        el('span', {class: 'chat__emote-emoji'}, sticker(item.id)),
        el('span', {class: 'chat__emote-label'}, item.label)
      )
    )
  )

  const panel = el(
    'div',
    {class: 'chat__panel', hidden: true},
    el(
      'div',
      {class: 'chat__head'},
      el('span', {class: 'chat__title'}, '聊天'),
      el('button', {class: 'icon-btn', title: '关闭', onclick: () => toggle(false)}, '✕')
    ),
    log,
    phrases,
    emotes,
    el('div', {class: 'chat__bar'}, input, sendBtn)
  )

  const badge = el('span', {class: 'chat__badge', hidden: true}, '0')
  const button = el('button', {class: 'chat__fab', title: '聊天', onclick: () => toggle()}, glyph('chat'), badge)
  const bubble = el('div', {class: 'chat__bubble', hidden: true})
  const node = el('div', {class: 'chat'}, bubble, button, panel)

  const viewport = window.visualViewport
  const fit = () => {
    if (!viewport) return
    panel.style.maxHeight = Math.max(135, viewport.height - 64) + 'px'
    panel.style.bottom = Math.max(8, window.innerHeight - viewport.height - viewport.offsetTop + 8) + 'px'
  }
  viewport?.addEventListener('resize', fit)
  viewport?.addEventListener('scroll', fit)
  fit()
  let open = false
  let unread = 0
  let bubbleTimer = 0

  function toggle(next) {
    open = next === undefined ? !open : Boolean(next)
    panel.hidden = !open
    if (open) {
      unread = 0
      badge.hidden = true
      log.scrollTop = log.scrollHeight
      if (window.innerWidth > 720) input.focus()
    }
  }

  /** 小屏上发完就收起面板，别让它盖住棋盘 */
  function autoClose() {
    if (open && window.innerWidth <= 720) toggle(false)
  }

  function playerOf(userId) {
    const players = ctx.players?.() || []
    return players.find((player) => player.id === userId) || {name: '对方', avatar: '🙂'}
  }

  function appendRow(userId, content, isEmote) {
    const player = playerOf(userId)
    const mine = userId === ctx.selfId
    const row = el(
      'div',
      {class: `chat__row ${mine ? 'chat__row--mine' : ''}`},
      el('span', {class: 'chat__avatar'}, portrait(player.avatar)),
      el('span', {class: `chat__text ${isEmote ? 'chat__text--emote' : ''}`}, content),
      // 自己发的消息给个「已发送」标记，确认确实发出去了
      mine ? el('i', {class: 'chat__sent', title: '已发送'}, '✓') : null
    )
    log.append(row)
    while (log.children.length > MAX_ROWS) log.firstChild.remove()
    log.scrollTop = log.scrollHeight
  }

  /** 顶部气泡：文字和表情都用它（表情只是字号大一点），不再弹屏幕中央的大气泡挡棋盘 */
  function showBubble(text, {ms = 2600, emote = false} = {}) {
    bubble.textContent = ''
    bubble.append(text)
    bubble.className = emote ? 'chat__bubble chat__bubble--emote' : 'chat__bubble'
    bubble.hidden = false
    bubble.style.animation = 'none'
    void bubble.offsetWidth
    bubble.style.animation = ''
    clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => (bubble.hidden = true), ms)
  }

  function receive(userId, content, isEmote) {
    appendRow(userId, content, isEmote)
    if (open) return // 面板开着：记录里已经能看到
    const mine = userId === ctx.selfId
    const who = mine ? '我' : playerOf(userId).name
    if (!mine) {
      unread += 1
      badge.textContent = String(unread)
      badge.hidden = false
    }
    if (isEmote) {
      const item = EMOTES.find(e => e.label === content)
      bubble.dataset.side = mine ? 'me' : 'other'
      showBubble(el('span', {class: 'sticker-message'}, sticker(item.id), content), {ms: 1400, emote: true})
    } else if (mine) {
      // 自己发的也给个气泡：不然面板一关就不知道发没发出去
      showBubble(`我：${content}`, {ms: 1500})
    } else {
      showBubble(`${who} ${content}`)
    }
  }

  function sendText(preset) {
    const text = String(preset ?? input.value).trim().slice(0, MAX_TEXT)
    if (!text) return
    if (preset === undefined) input.value = ''
    ctx.send('chat', {text})
    autoClose()
    receive(ctx.selfId, text, false)
    ctx.audio?.play('click')
  }

  function sendEmote(id) {
    const item = EMOTES.find((entry) => entry.id === id)
    if (!item) return
    ctx.send('emote', {id})
    autoClose()
    receive(ctx.selfId, item.label, true)
    ctx.audio?.play('ready')
  }

  return {
    node,
    toggle,
    /** 收到对端消息时由外部调用 */
    onIncoming(type, data, from) {
      if (type === 'chat') {
        const text = String(data?.text || '').trim().slice(0, MAX_TEXT)
        if (text) receive(from, text, false)
      } else if (type === 'emote') {
        const item = EMOTES.find((entry) => entry.id === data?.id)
        if (item) receive(from, item.label, true)
      }
    },
    destroy() {
      clearTimeout(bubbleTimer)
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
      clear(node)
      node.remove()
    }
  }
}
