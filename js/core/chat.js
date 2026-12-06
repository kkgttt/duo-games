import {el, clear} from './ui.js'

// 常驻短语：来自国内游戏里真实在用的快捷消息（催促 / 鼓励 / 调侃 / 闲聊）
export const PHRASES = [
  {group: '催一下', items: ['快点啊', '快点吧，我等到花儿都谢了', '轮到你了']},
  {group: '鼓励', items: ['稳住，我们能赢', '干得漂亮', '加油', '别急，慢慢来']},
  {group: '调侃', items: ['就这？', '打得不错', '抱歉', '技不如人，甘拜下风', '？', '不要以为你赢了']},
  {group: '闲聊', items: ['哈哈哈', '你好呀', '再来一局', '手下留情']}
]

export const EMOTES = [
  {id: 'pat', emoji: '🫳', label: '摸头'},
  {id: 'cry', emoji: '😭', label: '哭泣'},
  {id: 'laugh', emoji: '😆', label: '大笑'},
  {id: 'angry', emoji: '😤', label: '生气'},
  {id: 'thumb', emoji: '👍', label: '点赞'},
  {id: 'wow', emoji: '😮', label: '惊讶'},
  {id: 'sleepy', emoji: '😴', label: '困了'},
  {id: 'cool', emoji: '😎', label: '得意'},
  {id: 'shy', emoji: '😳', label: '害羞'},
  {id: 'cheer', emoji: '💪', label: '加油'},
  {id: 'question', emoji: '❓', label: '疑问'},
  {id: 'bye', emoji: '👋', label: '拜拜'}
]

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
        el('span', {class: 'chat__emote-emoji'}, item.emoji),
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
  const button = el('button', {class: 'chat__fab', title: '聊天', onclick: () => toggle()}, '💬', badge)
  const bubble = el('div', {class: 'chat__bubble', hidden: true})
  const emoteBubble = el('div', {class: 'chat__emote-bubble', hidden: true})
  const node = el('div', {class: 'chat'}, bubble, emoteBubble, button, panel)

  let open = false
  let unread = 0
  let bubbleTimer = 0
  let emoteTimer = 0

  function toggle(next) {
    open = next === undefined ? !open : Boolean(next)
    panel.hidden = !open
    if (open) {
      unread = 0
      badge.hidden = true
      log.scrollTop = log.scrollHeight
      input.focus()
    }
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
      el('span', {class: 'chat__avatar'}, player.avatar),
      el(
        'span',
        {class: `chat__text ${isEmote ? 'chat__text--emote' : ''}`},
        isEmote ? content : content
      )
    )
    log.append(row)
    while (log.children.length > MAX_ROWS) log.firstChild.remove()
    log.scrollTop = log.scrollHeight
  }

  function showBubble(text) {
    bubble.textContent = text
    bubble.hidden = false
    bubble.style.animation = 'none'
    void bubble.offsetWidth
    bubble.style.animation = ''
    clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => (bubble.hidden = true), 2600)
  }

  function showEmote(item) {
    emoteBubble.textContent = `${item.emoji} ${item.label}`
    emoteBubble.hidden = false
    emoteBubble.style.animation = 'none'
    void emoteBubble.offsetWidth
    emoteBubble.style.animation = ''
    clearTimeout(emoteTimer)
    emoteTimer = setTimeout(() => (emoteBubble.hidden = true), 1800)
  }

  function receive(userId, content, isEmote) {
    appendRow(userId, content, isEmote)
    if (isEmote) showEmote(EMOTES.find((item) => content.startsWith(item.emoji)) || {emoji: content, label: ''})
    if (!open && userId !== ctx.selfId) {
      unread += 1
      badge.textContent = String(unread)
      badge.hidden = false
      const player = playerOf(userId)
      showBubble(`${player.avatar} ${content}`)
    }
  }

  function sendText(preset) {
    const text = String(preset ?? input.value).trim().slice(0, MAX_TEXT)
    if (!text) return
    if (preset === undefined) input.value = ''
    ctx.send('chat', {text})
    receive(ctx.selfId, text, false)
    ctx.audio?.play('click')
  }

  function sendEmote(id) {
    const item = EMOTES.find((entry) => entry.id === id)
    if (!item) return
    ctx.send('emote', {id})
    receive(ctx.selfId, `${item.emoji} ${item.label}`, true)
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
        if (item) receive(from, `${item.emoji} ${item.label}`, true)
      }
    },
    destroy() {
      clearTimeout(bubbleTimer)
      clearTimeout(emoteTimer)
      clear(node)
      node.remove()
    }
  }
}
