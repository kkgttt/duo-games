// 告诉 index.html 的启动守卫：应用脚本已经开始执行（不要因为加载慢就判失败）
window.__duoStarted = true

import {parseRoute, navigate} from './core/router.js'
import {store, AVATARS} from './core/storage.js'
import {Session} from './core/room.js'
import {STRATEGY_LABEL, LOOPBACK_PREVIEW} from './core/net.js'
import {
  prefetchTurnConfig,
  getTurnStatus,
  getTurnExpiry,
  refreshTurnConfig,
  applyTurnServers
} from './core/turn.js'
import {runNetworkCheck, describeNetworkCheck} from './core/netcheck.js'
import {createChat} from './core/chat.js'
import {BOT_LEVELS} from './core/bot.js'
import {GAMES, GAME_LIST, isGameId, playableInMode} from './games/registry.js'
import {LEVELS as BRIDGE_LEVELS} from './games/starbridge/logic.js'
import {COURSES} from './games/rings/logic.js'
import {createCatalog} from './core/catalog.js'
import {el, clear, toast, modal, confirmDialog, copyText, icon} from './core/ui.js'
import {audio} from './core/audio.js'
import {fx} from './core/fx.js'
import {haptics} from './core/haptics.js'

const viewEl = document.getElementById('view')
const topbar = document.getElementById('topbar')
const connEl = document.getElementById('conn')

let session = null
let viewKey = ''
let gameKey = ''
let gameContainer = null
let renderQueued = false
let modalBusy = false
let entering = false
let loadingTimer = 0
let identity = null
let strategy = null
let netcheck = null
let netcheckRunning = false
let linkTurn = null
let chat = null
const lobbySelection = {mode: 'duo', category: '全部'}

/** 对局内的聊天面板（常驻短语 + 小表情） */
function mountChat() {
  destroyChat()
  if (!session) return
  chat = createChat({
    send: (name, data) => session.net.send(name, data),
    players: () => session.players(),
    selfId: session.selfId,
    audio
  })
  // 挂到 body 上，避免被对局容器的动画/滚动影响定位
  document.body.append(chat.node)
}

function destroyChat() {
  chat?.destroy()
  chat = null
}

/** 房主把取到的 TURN 凭证写进邀请链接，客人打开链接就自带凭证（不用自己访问凭证接口） */
function encodeTurnForLink(servers) {
  if (!Array.isArray(servers) || !servers.length) return null
  const expiresAt = getTurnExpiry()
  const compact = servers.map((server) => [
    server.urls,
    server.username || '',
    server.credential || '',
    Number.isFinite(expiresAt) ? expiresAt : 0
  ])
  return JSON.stringify(compact)
}

/** 客人从邀请链接里读出 TURN 凭证（仍然会按过期时间自己续期，不当成固定凭证） */
function applyTurnFromLink(raw) {
  try {
    const list = JSON.parse(raw)
    if (!Array.isArray(list) || !list.length) return
    const servers = list
      .filter((item) => Array.isArray(item) && item[0])
      .map(([urls, username, credential]) => ({urls, username, credential}))
    if (servers.length) applyTurnServers(servers, null, Number(list[0]?.[3]) || 0)
  } catch {
    /* 链接里的凭证格式不对就忽略，退回自己去取 */
  }
}

/* ---------------- 网络自检 ---------------- */

function turnStatusLine() {
  const turn = getTurnStatus()
  if (!turn.configured) {
    return el('div', {class: 'tiny muted'}, 'TURN 中继：未配置（直连打不通时没有兜底）')
  }
  if (turn.ready) return el('div', {class: 'tiny muted'}, 'TURN 中继：已就绪')
  const why = {timeout: '请求超时', error: '网络错误', empty: '接口没返回可用地址'}[turn.error] || '还在取'
  return el('div', {class: 'tiny'}, `TURN 中继：未取到凭证（${why}），直连打不通时无法兜底`)
}

async function runNetcheck() {
  if (netcheckRunning) return
  netcheckRunning = true
  netcheck = {running: true}
  scheduleRender()
  try {
    netcheck = await runNetworkCheck()
  } catch (error) {
    netcheck = {error: String(error?.message || error)}
  }
  netcheckRunning = false
  scheduleRender()
}

function netcheckPanel() {
  const state = netcheck
  const button = el(
    'button',
    {class: 'btn btn--sm btn--ghost', disabled: Boolean(state?.running), onclick: () => runNetcheck()},
    state?.running ? '检测中…' : '网络自检'
  )
  const head = el(
    'div',
    {class: 'row row--between'},
    el('span', {class: 'small dim'}, '联机连不上？先看这台设备卡在哪一步'),
    button
  )

  if (!state) return el('div', {class: 'card card--tight stack'}, head)
  if (state.running) {
    return el(
      'div',
      {class: 'card card--tight stack'},
      head,
      el('div', {class: 'row'}, el('div', {class: 'spinner'}), el('span', {class: 'small dim'}, '正在检测，大约 10–20 秒…'))
    )
  }
  if (state.error) {
    return el('div', {class: 'card card--tight stack'}, head, el('div', {class: 'hint hint--bad'}, '检测出错：' + state.error))
  }

  const lines = describeNetworkCheck(state)
  return el(
    'div',
    {class: 'card card--tight stack'},
    head,
    el('div', {class: 'stack'}, lines.map((line) => el('div', {class: 'small'}, line))),
    el('div', {class: 'invite__link'}, JSON.stringify(state)),
    el(
      'button',
      {
        class: 'btn btn--sm',
        onclick: async () => {
          const ok = await copyText(JSON.stringify(state))
          toast(ok ? '检测结果已复制，发给我就能定位' : '复制失败，请长按上面的文字复制', ok ? 'good' : 'bad')
        }
      },
      '复制结果'
    )
  )
}


/* ---------------- 视图切换 ---------------- */

function setView(key, build, {force = false} = {}) {
  if (!force && viewKey === key) return
  if (viewKey !== key) {
    fx.clear()
    clearTimeout(resultTimer)
    resultTimer = 0
    viewEl.classList.remove('finishing')
  }
  if (viewKey === 'game' && key !== 'game') {
    destroyChat()
    session?.unmountGame()
    gameContainer = null
    gameKey = ''
  }
  viewKey = key
  viewEl.classList.toggle('view--full', key === 'game')
  viewEl.classList.toggle('view--club', key === 'lobby')
  document.body.classList.toggle('in-game', key === 'game')
  clear(viewEl).append(build())
  // 告诉 index.html 里的启动守卫：应用已经跑起来了，不要再显示降级页
  window.__duoBooted = true
}

let renderTimer = 0

function scheduleRender() {
  if (renderQueued) return
  renderQueued = true
  const run = () => {
    if (!renderQueued) return
    renderQueued = false
    clearTimeout(renderTimer)
    renderTimer = 0
    render()
  }
  requestAnimationFrame(run)
  // rAF 在后台标签页、被遮挡的视图里可能一直不触发：加一个定时器兜底，
  // 否则 renderQueued 会永远卡在 true，切回前台后界面就再也不刷新了
  clearTimeout(renderTimer)
  renderTimer = setTimeout(run, 120)
}

function render() {
  updateTopbar()
  updateConn()
  if (!session) return renderLobby()
  const st = session.state
  const inRound = Boolean(st && !session.hostLeft && (st.phase === 'countdown' || st.phase === 'playing'))
  keepAwake(inRound)
  if (session.error) return renderFatal(session.error.text)
  if (session.isHost && !st) return renderLoading('正在恢复房间…')
  if (!session.isHost && session.hostLeft && !session.otherId) return renderWaiting()
  if (!st) return renderWaiting()
  if (inRound) return renderGame(st)
  if (st.phase === 'roundEnd' || st.phase === 'matchEnd') return renderResult(st)
  return renderRoom(st)
}

/* ---------------- 还没拿到房间状态：说清楚卡在哪，并给重试 ---------------- */

function renderWaiting() {
  const elapsed = session.elapsed
  const hasPeer = Boolean(session.otherId)
  let title = '正在加入房间…'
  let detail = ''
  let showRetry = false

  if (session.hostLeft && !hasPeer) {
    title = '房主暂时离线'
    detail = '可以留在这里等房主回房，也可以用原邀请重新连接。'
    showRetry = true
  } else if (hasPeer) {
    title = '已连上房主，正在同步房间信息…'
    if (elapsed > 4000 && !session.resyncAsked) {
      session.resyncAsked = true
      session.net.send('resync', {})
    }
    if (elapsed > 12000) {
      detail = '房主没有把房间信息发过来。可以让房主刷新一下页面，或者点下面的按钮重试。'
      showRetry = true
    }
  } else if (session.net.isNegotiating) {
    title = '找到房主，正在建立连接…'
    detail = '正在确认直连或中继线路，请保持页面打开。'
    showRetry = elapsed > 24000
  } else if (elapsed > 20000) {
    title = '仍在寻找房主…'
    detail =
      '正在自动切换连接线路。请确认房主还在房间里，或用原邀请重试。'
    showRetry = true
  } else if (elapsed > 6000) {
    title = '还在找房主…'
    detail = '房主页面开着的话，稍等几秒就能连上。'
  }

  const signature = JSON.stringify([session.id, title, detail, showRetry, netcheck, getTurnStatus().ready])
  const routeText = '当前线路 · ' + (STRATEGY_LABEL[session.net.strategy] || session.net.strategy)
  if (viewKey === 'waiting' && renderWaiting.key === signature) {
    const route = viewEl.querySelector('.route-text')
    if (route.textContent !== routeText) route.textContent = routeText
  } else {
    renderWaiting.key = signature
    setView(
      'waiting',
    () =>
      el(
        'div',
        {class: 'page'},
        el(
          'div',
          {class: 'card stack'},
          el('div', {class: 'empty'}, showRetry ? null : el('div', {class: 'spinner'}), el('div', null, title)),
          detail ? el('div', {class: 'hint'}, detail) : null,
          el(
            'div',
            {class: 'tiny muted route-text'}, routeText
          ),
          turnStatusLine(),
          showRetry ? el('button', {class: 'btn btn--primary btn--block', onclick: () => retryJoin()}, '重试') : null,
          showRetry ? el('button', {class: 'btn btn--ghost btn--block', onclick: () => hardLeave()}, '回大厅') : null,
          netcheckPanel()
        )
      ),
    {force: true}
  )

  }
  // 15 秒还没找到房主：自动重连一次（每个房间只自动重试一次，避免无限重连）
  const roomId = session.net.roomId
  if (!entering && session.needsJoinRetry && roomId && !autoRetried.has(roomId)) {
    autoRetried.add(roomId)
    retryJoin()
  }
}

const autoRetried = new Set()

async function retryJoin() {
  const current = session
  if (!current || current.isHost || entering) return
  const roomId = current.net.roomId
  const mode = current.isHost ? 'host' : 'guest'
  const game = current.isHost ? store.hostRoomGame(roomId) : null
  session = null
  gameKey = ''
  gameContainer = null
  viewKey = ''
  destroyChat()
  renderLoading('正在重新连接…')
  await current.leave({keepRoom: true})
  await enterRoom({mode, roomId, game})
}

/* 对局中尽量保持屏幕常亮（部分手机支持） */
let wakeLock = null

async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen')
    } else if (!on && wakeLock) {
      await wakeLock.release()
      wakeLock = null
    }
  } catch {
    wakeLock = null
  }
}

/* ---------------- 顶栏：可以拖走 ---------------- */

const TOPBAR_POS = 'topbarPos'

/**
 * 顶栏挡住视线时，按住它（按钮以外的区域）就能拖到任意位置；位置记在本地。
 * 双击顶栏归位。拖过之后它会变成悬浮的一条，不再占页面的高度。
 */
function setupTopbarDrag() {
  let drag = null

  const apply = (x, y) => {
    const w = topbar.offsetWidth
    const h = topbar.offsetHeight
    const left = Math.max(0, Math.min(window.innerWidth - w, x))
    const top = Math.max(0, Math.min(window.innerHeight - h, y))
    topbar.style.left = Math.round(left) + 'px'
    topbar.style.top = Math.round(top) + 'px'
  }

  const float = () => {
    if (topbar.classList.contains('is-floating')) return
    const rect = topbar.getBoundingClientRect()
    topbar.classList.add('is-floating')
    apply(rect.left, rect.top)
  }

  const reset = () => {
    topbar.classList.remove('is-floating')
    topbar.style.left = ''
    topbar.style.top = ''
    store.set(TOPBAR_POS, null)
  }

  topbar.addEventListener('pointerdown', (event) => {
    if (document.body.classList.contains('in-game') || event.target.closest('button')) return
    if (event.button != null && event.button !== 0) return
    const rect = topbar.getBoundingClientRect()
    drag = {id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top}
    topbar.setPointerCapture?.(event.pointerId)
    topbar.classList.add('is-dragging')
    event.preventDefault()
  })

  topbar.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return
    float()
    apply(event.clientX - drag.dx, event.clientY - drag.dy)
  })

  const end = (event) => {
    if (!drag || (event.pointerId != null && event.pointerId !== drag.id)) return
    drag = null
    topbar.classList.remove('is-dragging')
    if (topbar.classList.contains('is-floating')) {
      store.set(TOPBAR_POS, {x: parseFloat(topbar.style.left) || 0, y: parseFloat(topbar.style.top) || 0})
    }
  }
  topbar.addEventListener('pointerup', end)
  topbar.addEventListener('pointercancel', end)
  topbar.addEventListener('lostpointercapture', end)

  // 页面被切走 / 关闭前也存一次，免得拖到一半没保存
  const saveNow = () => {
    if (!topbar.classList.contains('is-floating')) return
    store.set(TOPBAR_POS, {x: parseFloat(topbar.style.left) || 0, y: parseFloat(topbar.style.top) || 0})
  }
  window.addEventListener('pagehide', saveNow)
  document.addEventListener('visibilitychange', () => document.hidden && saveNow())

  topbar.addEventListener('dblclick', (event) => {
    if (event.target.closest('button')) return
    reset()
  })

  window.addEventListener('resize', () => {
    if (!topbar.classList.contains('is-floating')) return
    apply(parseFloat(topbar.style.left) || 0, parseFloat(topbar.style.top) || 0)
  })

  // 上次拖到哪，这次还在哪
  const saved = store.get(TOPBAR_POS)
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    topbar.classList.add('is-floating')
    topbar.style.left = Math.round(saved.x) + 'px'
    topbar.style.top = Math.round(saved.y) + 'px'
  }
}

setupTopbarDrag()

/* ---------------- 顶栏 / 连接条 ---------------- */

function levelCount(st) {
  const v = st.phase === 'lobby' ? session.contentVersion : st.contentVersion
  return v === 2 ? BRIDGE_LEVELS.length : 3
}

function updateTopbar() {
  if (!session) {
    topbar.hidden = true
    return
  }
  topbar.hidden = false
  const st = session.state
  topbar.title = st?.phase === 'lobby' ? '按住可以拖动，双击归位' : ''
  const game = st ? GAMES[st.game] : null
  const title = game ? game.name : '房间'
  const sub = st && game?.cooperative ? '星图 ' + ((st.coopLevel || 0) % levelCount(st) + 1) + ' / ' + levelCount(st) : st
    ? st.phase === 'lobby'
      ? `第 ${st.round} 局 · 准备中`
      : `第 ${st.round} 局 · 比分 ${st.scores.host} : ${st.scores.guest}`
    : '连接中'
  const soundOn = store.get('sound')
  const signature = JSON.stringify([session.id, title, sub, soundOn])
  if (updateTopbar.key === signature && topbar.firstChild) return
  updateTopbar.key = signature
  clear(topbar).append(
    el('button', {class: 'icon-btn', title: '离开房间', onclick: () => askLeave()}, icon('leave')),
    el('div', {class: 'topbar__title'}, title, el('span', {class: 'topbar__sub'}, sub)),
    el(
      'button',
      {
        class: 'icon-btn',
        title: soundOn ? '关闭音效' : '开启音效',
        onclick: () => {
          audio.unlock()
          store.set('sound', !soundOn)
          audio.play('click')
          updateTopbar()
        }
      },
      icon(soundOn ? 'sound' : 'mute')
    )
  )
}

function updateConn() {
  if (!session) {
    connEl.hidden = true
    return
  }
  connEl.hidden = Boolean(session.bot)
  let state = 'warn'
  let text = '正在连接…'
  if (session.error) {
    state = 'bad'
    text = session.error.text
  } else if (session.hostLeft) {
    state = 'bad'
    text = '房主暂时离线，等待重新连接'
  } else if (session.status === 'syncing') {
    text = '已连上房主，正在同步…'
  } else if (session.otherId) {
    state = 'ok'
    const base = session.latency != null ? `已连接 · ${session.latency}ms` : '已连接'
    text = session.viaRelay ? `${base} · 经中继` : base
  } else if (session.isHost) {
    text = '等待朋友加入…'
  } else {
    text = '正在寻找房主…'
  }
  if (connEl.dataset.state !== state) connEl.dataset.state = state
  if (!connEl.firstChild) connEl.append(el('span', {class: 'conn__dot'}), el('span'))
  if (connEl.lastChild.textContent !== text) connEl.lastChild.textContent = text
}

/* ---------------- 大厅 ---------------- */

function lobbyView() {
  return createCatalog({
    selection: lobbySelection,
    profile: {name: store.get('name'), avatar: store.get('avatar')},
    editProfile: async () => { if (await profileDialog(false)) renderLobby() },
    play: (id, mode) => startHost(id, {bot: mode === 'solo'}),
    diagnostics: netcheckPanel
  })
}

function renderLobby() {
  topbar.hidden = true
  connEl.hidden = true
  if (viewKey === 'lobby') {
    const profile = viewEl.querySelector('.profile-button')
    profile.firstChild.textContent = store.get('avatar')
    profile.lastChild.textContent = store.get('name') || '个人资料'
    const details = viewEl.querySelector('.club-diagnostics')
    details.lastChild.replaceWith(netcheckPanel())
    return
  }
  setView('lobby', lobbyView)
}

async function profileDialog(firstVisit) {
  if (modalBusy) return false
  modalBusy = true
  let avatar = store.get('avatar')
  const input = el('input', {class: 'input', maxLength: 12, value: store.get('name') || '',
    placeholder: '输入昵称', autocomplete: 'nickname', 'aria-label': '昵称'})
  const picker = el('div', {class: 'avatar-picker'})
  for (const face of AVATARS) {
    picker.append(el('button', {type: 'button', 'aria-label': '头像 ' + face, 'aria-pressed': String(avatar === face), onclick: () => {
      avatar = face
      for (const b of picker.children) b.setAttribute('aria-pressed', String(b.textContent === face))
    }}, face))
  }
  const sound = el('input', {type: 'checkbox', checked: store.get('sound')})
  const buzz = el('input', {type: 'checkbox', checked: store.get('haptics')})
  const motion = el('select', {'aria-label': '减少动态效果'},
    el('option', {value: 'auto'}, '跟随系统'), el('option', {value: 'yes'}, '开启'), el('option', {value: 'no'}, '关闭'))
  motion.value = store.get('reduceMotion') == null ? 'auto' : store.get('reduceMotion') ? 'yes' : 'no'
  const preferences = el('div', {class: 'preferences'},
    el('label', null, '音效', sound), el('label', null, '震动', buzz),
    el('label', null, '减少动态效果', motion))
  try {
    const answer = modal({
      title: firstVisit ? '上桌前，怎么称呼你？' : '个人资料',
      body: el('div', {class: 'stack'}, input, picker, firstVisit ? null : preferences),
      actions: [{label: '取消', value: false}, {label: firstVisit ? '进入房间' : '保存', value: true, kind: 'primary'}]
    })
    if (firstVisit) input.focus()
    if (!await answer) return false
    store.set('name', input.value.trim() || '玩家')
    store.set('avatar', avatar)
    if (!firstVisit) {
      store.set('sound', sound.checked)
      store.set('haptics', buzz.checked)
      store.set('reduceMotion', motion.value === 'auto' ? null : motion.value === 'yes')
      fx.syncMotion()
    }
    return true
  } finally {
    modalBusy = false
  }
}

async function startHost(gameId, {bot = false} = {}) {
  if (entering || !playableInMode(GAMES[gameId], bot ? 'solo' : 'duo')) return
  audio.unlock()
  if (!(store.get('name') || '').trim() && !await profileDialog(true)) return
  audio.play('click')
  await enterRoom({mode: 'host', game: gameId, bot})
}

/* ---------------- 房间（准备阶段） ---------------- */

function inviteUrl() {
  const url = new URL(location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('room', session.net.roomId)
  const turn = encodeTurnForLink(linkTurn)
  if (turn) url.searchParams.set('turn', turn)
  return url.toString()
}

function renderRoom(st) {
  const players = session.players()
  const host = players.find((p) => p.isHost) || null
  const guest = players.find((p) => !p.isHost && p.online) || null
  const me = players.find((p) => p.isSelf)
  const game = GAMES[st.game]
  const stale = !guest && Date.now() - session.joinedAt > 20000
  const signature = JSON.stringify([session.id, players, st.game, st.round, st.scores, session.firstMover,
    st.variant, st.coopLevel, session.contentVersion, session.bot?.level, stale])
  if (viewKey === 'room' && renderRoom.key === signature) {
    const invite = viewEl.querySelector('.invite__link')
    if (invite && invite.textContent !== inviteUrl()) invite.textContent = inviteUrl()
    return
  }
  const previous = viewKey === 'room' ? renderRoom.players || [] : []
  renderRoom.key = signature
  renderRoom.players = players
  // 这款游戏有先后手的话，座位上标出谁先手
  const hasFirst = Boolean(game.hasFirstMover)
  const first = session.firstMover
  const orderText = (player) => {
    if (!hasFirst || !player) return ''
    const role = player.isHost ? 'host' : 'guest'
    return first === role ? ' · 先手' : ' · 后手'
  }

  const seat = (player, role, emptyText) => {
    if (!player) {
      return el(
        'div',
        {class: 'seat seat--empty'},
        el('div', {class: 'avatar avatar--lg avatar--empty'}, '…'),
        el('div', {class: 'seat__role'}, role),
        el('div', {class: 'seat__state'}, emptyText)
      )
    }
    const last = previous.find(p => p.id === player.id && p.online)
    const animation = (!last ? ' arriving' : '') + (player.ready && !last?.ready ? ' stamped' : '')
    return el(
      'div',
      {class: `seat ${player.ready || player.isHost ? 'seat--ready' : ''}${animation}`},
      el('div', {class: `avatar avatar--lg ${player.isHost ? '' : 'avatar--guest'}`}, player.avatar),
      el('div', {class: 'seat__name'}, player.name + (player.isSelf ? '（你）' : '')),
      el('div', {class: 'seat__role'}, role + orderText(player)),
      el(
        'div',
        {class: 'seat__state'},
        (player.isHost ? '已入座' : player.ready ? '已准备' : '未准备')
      )
    )
  }

  const link = inviteUrl()
  const actions = []
  if (session.isHost) {
    actions.push(
      el(
        'button',
        {
          class: 'btn btn--primary btn--lg btn--block',
          disabled: !session.canStart(),
          onclick: () => session.start()
        },
        guest ? (guest.ready ? '开始游戏' : '等对方准备…') : '等待朋友加入…'
      )
    )
    // 人机：没人时加一个占客人座位；真人进来会自动让位
    const bot = session.bot
    if (!bot && !session.hasRealPeer()) {
      const supported = Boolean(GAMES[st.game].hasBot)
      actions.push(
        el(
          'button',
          {
            class: 'btn btn--block',
            disabled: !supported,
            onclick: () => session.addBot({level: store.get('botLevel') || 'normal'})
          },
          supported ? '🤖 添加人机' : '🤖 这款游戏暂无人机'
        )
      )
    }
    if (bot) {
      actions.push(
        el(
          'div',
          {class: 'bot-bar'},
          el('span', {class: 'tiny muted'}, '人机难度'),
          BOT_LEVELS.map((item) =>
            el(
              'button',
              {
                class: 'chip',
                'aria-pressed': String(item.id === bot.level),
                onclick: () => {
                  store.set('botLevel', item.id)
                  session.setBotLevel(item.id)
                }
              },
              item.label
            )
          ),
          el('button', {class: 'btn btn--sm', onclick: () => session.removeBot()}, '移除人机')
        )
      )
    }
  } else {
    const ready = Boolean(me?.ready)
    actions.push(
      el(
        'button',
        {
          class: `btn btn--lg btn--block ${ready ? '' : 'btn--primary'}`,
          onclick: () => session.setReady(!ready)
        },
        ready ? '取消准备' : '我准备好了'
      )
    )
  }

  // 交换先后手：一人提出，双方同意（只有有先后手的游戏、准备阶段才显示）
  if (session.canSwapFirst()) {
    actions.push(
      el('button', {class: 'btn btn--block', onclick: () => session.requestSwapFirst()}, '⇄ 交换先后手')
    )
  }

  const switcher = session.isHost
    ? el(
        'div',
        {class: 'card card--tight stack'},
        el('div', {class: 'card__title'}, '换一个游戏'),
        el(
          'div',
          {class: 'game-switch'},
          GAME_LIST.map((item) =>
            el(
              'button',
              {
                class: 'chip',
                'aria-pressed': String(item.id === st.game),
                onclick: () => item.id !== st.game && session.changeGame(item.id)
              },
              item.name
            )
          )
        )
      )
    : null

  const staleHint = stale
    ? el(
        'div',
        {class: 'hint hint--warn'},
        session.isHost
          ? '还没有人进来。确认朋友打开的是上面这条完整链接；如果他一直进不来，可能是双方网络无法直连，让其中一方换一下网络（比如手机热点）再试。'
          : '一直没有连上房主。房间可能已经失效，或者双方网络无法直连；可以让房主重新发一次链接，或换一下网络再试。'
      )
    : null

  const inviteCard = el(
    'div',
    {class: 'card invite-ticket'},
    el(
      'div',
      {class: 'invite'},
      el('div', {class: 'invite__link'}, link),
      el(
        'button',
        {
          class: 'btn btn--warm btn--block',
          onclick: async () => {
            const ok = await copyText(inviteUrl())
            toast(ok ? '链接已复制，去发给朋友吧' : '复制失败，请长按链接手动复制', ok ? 'good' : 'bad')
            if (ok) audio.play('ready')
          }
        },
        icon('copy'),
        '复制邀请链接'
      ),
      !guest ? el('p', {class: 'tiny muted'}, '发给朋友，打开即可入座。请保持页面在前台。') : null
    )
  )
  const variants = st.game === 'rings' ? COURSES.map(item => item.name)
    : st.game === 'memory' ? ['水果', '海岸', '星空'] : null
  const variant = session.contentVersion === 2 ? st.variant || 0 : 0
  const chooser = variants && el('div', {class: 'variant-picker'},
    el('span', null, st.game === 'rings' ? '场地' : '牌面'),
    session.isHost && session.contentVersion === 2
      ? variants.map((name, i) => el('button', {class: 'chip', 'aria-pressed': String(i === variant),
        onclick: () => session.setVariant(i)}, name))
      : el('strong', null, variants[variant] + (session.contentVersion < 2 ? ' · 兼容模式' : '')))
  const seatCard = el(
    'div',
    {class: 'card stack table-ticket'},
    el(
      'div',
      {class: 'seats'},
      seat(host, '房主', '—'),
      el('div', {class: 'vs'}, game.cooperative ? '＆' : 'VS'),
      seat(guest, '客人', session.isHost ? '等待加入…' : '房主还没进来')
    ),
    chooser,
    el('div', {class: 'stack'}, actions),
    staleHint,
    game.cooperative ? el('p', {class:'small muted'}, BRIDGE_LEVELS[(st.coopLevel || 0) % levelCount(st)].chapter + ' · 星图 ' + ((st.coopLevel || 0) % levelCount(st) + 1) + ' / ' + levelCount(st)) : el(
      'div',
      {class: 'score'},
      el('div', null, el('div', {class: 'score__num'}, st.scores.host), el('div', {class: 'score__label'}, '房主胜')),
      el('div', {class: 'score__sep'}, ':'),
      el('div', null, el('div', {class: 'score__num'}, st.scores.guest), el('div', {class: 'score__label'}, '客人胜'))
    )
  )

  setView(
    'room',
    () =>
      el(
        'div',
        {class: 'page room-page'},
        el('div', {class: 'room-cover'},
          el('img', {src: './art/' + game.id + '.webp', alt: ''}),
          el('div', null, el('h1', {class: 'page__title'}, game.name),
            el('p', {class: 'page__desc'}, game.desc))),
        ...(!guest && session.isHost ? [inviteCard, seatCard] : [seatCard, inviteCard]),
        switcher
      ),
    {force: true}
  )
}

/* ---------------- 对局 ---------------- */

function renderGame(st) {
  const key = `${session.id}:${st.game}:${st.round}:${st.startedAt}`
  if (gameKey !== key || !gameContainer?.isConnected) {
    destroyChat()
    session.unmountGame()
    fx.clear()
    gameKey = key
    gameContainer = el('div', {class: 'game', dataset: {game: st.game}})
    setView('game', () => gameContainer)
    if (!gameContainer.isConnected) {
      // 视图 key 没变但容器被换过：确保新容器一定挂到页面上
      viewEl.classList.add('view--full')
      clear(viewEl).append(gameContainer)
    }
    session
      .mountGame(gameContainer)
      .then(() => {
        if (session && gameContainer?.isConnected) mountChat()
      })
      .catch((error) => {
        console.error(error)
        toast('游戏加载失败：' + (error?.message || error), 'bad')
      })
  }
}

/* ---------------- 结算 ---------------- */

let resultTimer = 0
function renderResult(st) {
  const key = keyOf(st)
  if (viewKey === 'result' && renderResult.key === key) return
  if (viewKey === 'game' && !fx.reduced && !document.hidden && renderResult.held !== key) {
    if (resultTimer) return
    viewEl.classList.add('finishing')
    resultTimer = setTimeout(() => {
      resultTimer = 0
      renderResult.held = key
      scheduleRender()
    }, st.game === 'starbridge' ? 600 : st.game === 'rings' ? 260 : 440)
    return
  }
  renderResult.key = key
  const count = levelCount(st)
  const celebrate = st.winner === 'team-win' || st.winner === (session.isHost ? 'host' : 'guest')
  if (celebrate) requestAnimationFrame(() => {
    if (viewKey === 'result' && renderResult.key === key) fx.confetti(72, true)
  })
  if (GAMES[st.game]?.cooperative) {
    const success = st.winner === 'team-win'
    const level = st.coopLevel || 0
    const done = success && level === count - 1
    if (renderResult.celebrated !== keyOf(st)) {
      renderResult.celebrated = keyOf(st)
      audio.play(success ? 'win' : 'lose')
    }
    const again = done ? '从第一关再玩' : success ? '前往下一张星图' : '重试这张星图'
    setView('result', () => el('div', {class:'page award-page'},
      el('div', {class:'card result team-result'},
        el('div', {class:'team-emblem', 'aria-hidden':'true'}, success ? '✷' : '☾'),
        el('div', {class:'result__title'}, done ? (count === 9 ? '九座灯塔全部点亮！' : '三座灯塔全部点亮！') : success ? '一起点亮了灯塔！' : '星桥还差一点'),
        el('p', {class:'result__desc'}, st.note),
        el('p', {class:'small muted'}, BRIDGE_LEVELS[level].chapter + ' · 星图 ' + (level + 1) + ' / ' + count)),
      el('button', {class:'btn btn--primary', onclick:() => session.isHost ? session.confirmRematch() : session.requestRematch()}, session.isHost ? again : '请房主继续'),
      el('button', {class:'btn btn--ghost', onclick:askLeave}, '回大厅')),{force:true})
    return
  }
  const myRole = session.isHost ? 'host' : 'guest'
  const winner = st.winner
  const iWon = winner === myRole
  const isDraw = winner === 'draw'
  const matchEnd = st.phase === 'matchEnd'
  const players = session.players()
  const host = players.find((p) => p.isHost)
  const guest = players.find((p) => !p.isHost)

  if (iWon && renderResult.celebrated !== keyOf(st)) {
    renderResult.celebrated = keyOf(st)
    audio.play('win')
    haptics.buzz([30, 40, 60])
  } else if (!iWon && !isDraw && renderResult.celebrated !== keyOf(st)) {
    renderResult.celebrated = keyOf(st)
    audio.play('lose')
  }

  const actions = session.isHost
    ? [
        el(
          'button',
          {class: 'btn btn--primary btn--lg btn--block', onclick: () => session.confirmRematch()},
          matchEnd ? '再来一场' : '再来一局'
        ),
        el('button', {class: 'btn btn--ghost btn--block', onclick: () => askLeave()}, '回大厅')
      ]
    : [
        el(
          'button',
          {class: 'btn btn--primary btn--lg btn--block', onclick: () => session.requestRematch()},
          '请房主再来一局'
        ),
        el('button', {class: 'btn btn--ghost btn--block', onclick: () => askLeave()}, '回大厅')
      ]

  setView(
    'result',
    () =>
      el(
        'div',
        {class: 'page award-page'},
        el(
          'div',
          {class: 'card result'},
          el('div', {class: `result__badge ${isDraw ? 'result__badge--draw' : iWon ? '' : 'result__badge--lose'}`}, isDraw ? '◆' : iWon ? '★' : '✦'),
          el('div', {class: 'result__title'}, isDraw ? '平局' : iWon ? (matchEnd ? '你赢下了这场！' : '这一局你赢了！') : matchEnd ? '这场输了' : '这一局输了'),
          st.note ? el('div', {class: 'result__desc'}, st.note) : null,
          el(
            'div',
            {class: 'score'},
            el(
              'div',
              null,
              el('div', {class: 'score__num'}, st.scores.host),
              el('div', {class: 'score__label'}, host?.name || '房主')
            ),
            el('div', {class: 'score__sep'}, ':'),
            el(
              'div',
              null,
              el('div', {class: 'score__num'}, st.scores.guest),
              el('div', {class: 'score__label'}, guest?.name || '客人')
            )
          ),
          el('p', {class: 'tiny muted'}, matchEnd ? `先赢 ${st.matchTarget} 局者胜` : `先赢 ${st.matchTarget} 局者胜 · 当前第 ${st.round} 局`)
        ),
        el('div', {class: 'stack'}, actions)
      ),
    {force: true}
  )
}

function keyOf(st) {
  return `${session?.id}:${st.round}:${st.endedAt}`
}

/* ---------------- 其它视图 ---------------- */

function renderLoading(text, {stuck = false} = {}) {
  setView(
    'loading',
    () =>
      el(
        'div',
        {class: 'page'},
        el(
          'div',
          {class: 'card stack'},
          el('div', {class: 'empty'}, el('div', {class: 'spinner'}), el('div', null, text)),
          stuck
            ? el(
                'div',
                {class: 'hint'},
                '正在和房间服务建立连接。十几秒还没反应的话，多半是这台设备的网络限制，刷新或换一下网络再试。'
              )
            : null,
          stuck
            ? el('button', {class: 'btn btn--ghost btn--block', onclick: () => location.reload()}, '刷新重试')
            : null
        )
      ),
    {force: true}
  )
}

function renderFatal(text) {
  setView(
    'fatal',
    () =>
      el(
        'div',
        {class: 'page'},
        el(
          'div',
          {class: 'card stack'},
          el('div', {class: 'card__title'}, '连接出了问题'),
          el('div', {class: 'hint hint--bad'}, text),
          el(
            'div',
            {class: 'stack'},
            el('button', {class: 'btn btn--primary btn--block', onclick: () => location.reload()}, '重试'),
            el('button', {class: 'btn btn--ghost btn--block', onclick: () => hardLeave()}, '回大厅')
          )
        )
      ),
    {force: true}
  )
}

/* ---------------- 房间进出 ---------------- */

async function enterRoom({mode, game, roomId, bot = false}) {
  if (entering) return
  entering = true
  renderLoading(mode === 'host' ? '正在创建房间…' : '正在加入房间…')
  clearTimeout(loadingTimer)
  loadingTimer = setTimeout(() => {
    if (entering) renderLoading('还在连接…', {stuck: true})
  }, 8000)
  try {
    const next =
      mode === 'host'
        ? await Session.host({game, roomId, identity, strategy})
        : await Session.join({roomId, identity, strategy})
    session = next
    // 单人练习：进来就带上人机
    if (mode === 'host' && bot) next.addBot({level: store.get('botLevel') || 'normal'})
    renderResult.celebrated = null
    gameKey = ''
    linkTurn = null
    session.on((_, event) => {
      if (event?.type === 'chat' || event?.type === 'emote') chat?.onIncoming(event.type, event.data, event.from)
      scheduleRender()
    })
    // 地址换成房间链接：刷新可以回到房间，朋友打开也能直接进来
    navigate({room: next.net.roomId, identity, strategy}, {replace: true})
    render()
    watchSession(next)
    if (next.isHost && !LOOPBACK_PREVIEW) {
      // 房主：重新取一次 TURN 凭证（不受之前失败缓存影响），取到后放进邀请链接
      refreshTurnConfig()
        .then((servers) => {
          linkTurn = servers
          scheduleRender()
        })
        .catch(() => {})
    }
  } catch (error) {
    console.error(error)
    session = null
    renderFatal(`无法进入房间：${error?.message || error}`)
  } finally {
    clearTimeout(loadingTimer)
    entering = false
  }
}

function watchSession(s) {
  // 房主收到「再来一局」请求
  const check = () => {
    if (session !== s) return
    if (s.pendingRematch && !modalBusy && (s.state?.phase === 'roundEnd' || s.state?.phase === 'matchEnd')) {
      modalBusy = true
      confirmDialog('对方想再来一局', '要开始新的一局吗？', {okLabel: '同意', cancelLabel: '暂不'}).then((ok) => {
        modalBusy = false
        if (ok) s.confirmRematch()
        else s.declineRematch()
      })
    }
  }
  s.on(check)
  check()
  // 房间状态还没到时定期重画，让「还在找房主 / 已连上未同步 / 可以重试」这些阶段提示能更新
  const timer = setInterval(() => {
    if (session !== s) {
      clearInterval(timer)
      return
    }
    if (!s.state || (!s.otherId && Date.now() - s.joinedAt > 20000)) scheduleRender()
  }, 3000)
}

async function askLeave() {
  if (!session) return
  const inGame = session.state?.phase === 'playing' || session.state?.phase === 'countdown'
  const ok = await confirmDialog(
    '离开房间？',
    inGame ? '现在离开会让这一局直接结束。' : '离开后需要重新创建或加入房间。',
    {okLabel: '离开', cancelLabel: '再待会儿', danger: true}
  )
  if (ok) await hardLeave()
}

async function hardLeave() {
  const current = session
  session = null
  gameKey = ''
  gameContainer = null
  viewKey = ''
  destroyChat()
  if (current) await current.leave()
  navigate({}, {replace: true})
  renderLobby()
}

/* ---------------- 启动 ---------------- */

async function boot() {
  const route = parseRoute()
  identity = route.identity
  strategy = route.strategy
  if (route.turn) applyTurnFromLink(route.turn)
  if (route.room) {
    // identity=none 是本地双开自测用的临时身份：即使本机建过这个房间，也一律当客人
    const mode = identity === 'none' ? 'guest' : store.isHostRoom(route.room) ? 'host' : 'guest'
    // 房主刷新时带上这个房间当时选的游戏，避免状态还没同步回来时把游戏重置掉
    await enterRoom({mode, roomId: route.room, game: mode === 'host' ? store.hostRoomGame(route.room) : null})
  } else if (isGameId(route.game)) {
    await enterRoom({mode: 'host', game: route.game})
  } else {
    renderLobby()
  }
}

window.addEventListener('popstate', () => {
  const route = parseRoute()
  if (session && route.room === session.net.roomId) return
  if (session) {
    const current = session
    session = null
    gameKey = ''
    gameContainer = null
    viewKey = ''
    destroyChat()
    current.leave()
  }
  boot()
})

window.addEventListener('beforeunload', (event) => {
  if (!session) return
  const phase = session.state?.phase
  if (phase === 'playing' || phase === 'countdown') {
    event.preventDefault()
    event.returnValue = ''
  }
})

document.addEventListener('pointerdown', () => audio.unlock(), {once: true})

// 后台先取一次 TURN 凭证，进房间时就不会被它拖住
if (!LOOPBACK_PREVIEW) prefetchTurnConfig()

document.addEventListener('visibilitychange', () => {
  if (!session) return
  const phase = session.state?.phase
  const inRound = phase === 'playing' || phase === 'countdown'
  if (document.hidden || !inRound) return
  // 回到前台：重新申请屏幕常亮（切后台时会被系统释放）
  keepAwake(true)
  toast('已回到前台，游戏继续')
})

boot()
