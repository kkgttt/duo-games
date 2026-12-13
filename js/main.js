// 告诉 index.html 的启动守卫：应用脚本已经开始执行（不要因为加载慢就判失败）
window.__duoStarted = true

import {parseRoute, navigate} from './core/router.js'
import {store, AVATARS} from './core/storage.js'
import {Session} from './core/room.js'
import {STRATEGY_LABEL} from './core/net.js'
import {
  getTurnStatus,
  applyTurnServers
} from './core/turn.js'
import {runNetworkCheck, describeNetworkCheck} from './core/netcheck.js'
import {createChat} from './core/chat.js'
import {tableView, awardView} from './core/table.js'
import {trial} from './core/trial.js'
import {createPostcard} from './core/postcard.js'
import {portrait, animalName} from './core/portraits.js'
import {GAMES, isGameId, playableInMode} from './games/registry.js'
import {LEVELS as BRIDGE_LEVELS} from './games/starbridge/logic.js'
import {createCatalog, boxArt, seaWindow} from './core/catalog.js'
import {played, unlockBadge} from './core/keepsakes.js'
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
let moments = Object.create(null)
let replay = null
let chat = null
const lobbySelection = {mode: 'duo', category: '全部'}

/** 对局内的聊天面板（常驻短语 + 小表情） */
function mountChat() {
  destroyChat()
  if (!session || session.bot) return
  chat = createChat({
    send: (name, data) => session.net.send(name, data),
    players: () => session.players(),
    selfId: session.selfId,
    audio
  })
  // 挂到 body 上，避免被对局容器的动画/滚动影响定位
  document.body.classList.add('with-guest')
  document.body.append(chat.node)
}

function destroyChat() {
  document.body.classList.remove('with-guest')
  chat?.destroy()
  chat = null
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
  viewEl.firstElementChild?.dispose?.()
  if (viewKey !== key) {
    audio.scene(key==='game' ? session?.state?.game : '')
    if (key !== 'result') replay = null
    viewEl.scrollTop = 0
    viewEl.dataset.screen = key
    if (key !== 'result') souvenir = null
    fx.clear()
    clearTimeout(resultTimer)
    resultTimer = 0
    if (renderResult.skip) viewEl.removeEventListener('click', renderResult.skip)
    renderResult.skip = null
    viewEl.classList.remove('finishing')
  }
  if (viewKey === 'room' && key !== 'room') destroyChat()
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
  if (!session) return entering ? undefined : renderLobby()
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

let expectedGame = null
function waitingCard() {
  const game = GAMES[expectedGame]
  const heading = el('h1',{class:'page__title'}, game?.name || '朋友的游戏桌')
  const status = el('div', {class:'join-progress', role:'status'},'正在寻找房主…')
  const profile = el('button',{class:'btn waiting-face',onclick:editPlayer},portrait(store.get('avatar')),store.get('name') || '设置昵称和头像')
  const retry = el('button',{class:'btn btn--primary', hidden:true, onclick:retryJoin},'重试')
  const details = el('details',{class:'club-diagnostics'},el('summary',null,'连接诊断'),
    el('div',{class:'route-text'}),turnStatusLine(),netcheckPanel())
  return el('div',{class:'page wait-page'},
    game ? el('div',{class:'wait-illustration'},el('img',{src:boxArt(game.id),alt:''})) : seaWindow(),
    heading, status, el('div',{class:'trial-box'},
      el('strong',null,game ? '先试一手' : '先试一手 · 星桥搭档'), el('p',null,(game || GAMES.starbridge).demo), trial(game?.id || 'starbridge')),
    profile, retry, el('button',{class:'btn btn--ghost',onclick:()=>session ? hardLeave() : location.replace(location.pathname)},'回大厅'), details)
}

async function editPlayer() {
  if (!(await profileDialog(false))) return
  if (session) await session.net.profile.set(p => ({...p,name:store.get('name'),avatar:store.get('avatar')}))
  const card = viewEl.querySelector('.waiting-face')
  if (card) clear(card).append(portrait(store.get('avatar')), store.get('name'))
  scheduleRender()
}

function renderWaiting() {
  const elapsed = session.elapsed
  const hasPeer = Boolean(session.otherId)
  let title = '正在寻找房主…'
  if (session.hostLeft && !hasPeer) title = '房主暂时离线，正在等朋友回来…'
  else if (hasPeer) {
    title = '已连上朋友，正在摆好游戏桌…'
    if (elapsed > 4000 && !session.resyncAsked) {
      session.resyncAsked = true
      session.net.send('resync', {})
    }
  } else if (session.net.isNegotiating) title = '找到房主，正在建立连接…'
  else if (elapsed > 20000) title = '仍在寻找房主，请确认对方还在房间。'
  else if (elapsed > 6000) title = '正在尝试其他线路，试玩不会影响连接。'
  setView('waiting', waitingCard)
  const status = viewEl.querySelector('.join-progress')
  status.textContent = title
  const retry = viewEl.querySelector('.btn--primary')
  if (retry) {
    retry.hidden = !(elapsed > 15000 || session.hostLeft)
    retry.disabled = session.switching || session.net.isNegotiating || hasPeer
  }
  viewEl.querySelector('.route-text').textContent = '当前线路 · ' + (STRATEGY_LABEL[session.net.strategy] || session.net.strategy)
  if (renderWaiting.diagnostic !== netcheck) {
    renderWaiting.diagnostic = netcheck
    viewEl.querySelector('.club-diagnostics').lastChild.replaceWith(netcheckPanel())
  }
  // 重建后的会话继承本次重试标记，完成同步后才重新获得一次自动重试。
  if (!entering && session.needsJoinRetry && session.net.roomId) retryJoin()
}

async function retryJoin() {
  const current = session
  if (!current || current.isHost || entering || current.net.isNegotiating || current.switching || current.otherId) return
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
  await enterRoom({mode, roomId, game, reconnect:true})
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
  const choosing = st?.party && ['offer','pick','review'].includes(st.party.stage)
  const title = choosing ? '三局小聚' : st?.empty ? '海边的游戏桌' : game ? game.name : '朋友的游戏桌'
  const party = st?.party
  const progress = !party ? '' : party.stage === 'done' ? '小聚结束 · '+party.results.length+' 局'
    : party.stage === 'break' ? '第 '+party.results.length+' 局完成'
    : party.stage === 'active' ? (party.results.length+1)+' / 3' : '选游戏'
  const sub = choosing ? (party.stage === 'offer' ? '等待确认' : '选游戏') : party ? '三局小聚 · '+progress : st?.empty ? '一起挑一盒' : game?.chapters ? '第 '+(st.coopLevel+1)+' 站 · '+game.chapters[st.coopLevel] :
    game?.id==='starbridge' ? '星图 ' + ((st.coopLevel || 0) % levelCount(st) + 1) + ' / ' + levelCount(st) : st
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
  const message = session && !session.bot && session.error?.text
  connEl.hidden = !message
  if (!message) return
  connEl.dataset.state = 'bad'
  if (!connEl.firstChild) connEl.append(el('span', {class: 'conn__dot'}), el('span'))
  if (connEl.lastChild.textContent !== message) connEl.lastChild.textContent = message
}

/* ---------------- 大厅 ---------------- */

function lobbyView() {
  return createCatalog({
    selection: lobbySelection,
    profile: {name: store.get('name'), avatar: store.get('avatar')},
    editProfile: async () => { if (await profileDialog(false)) renderLobby() },
    invite: () => startHost(null,{empty:true}),
    play: (id, mode) => startHost(id, {bot: mode === 'solo'}),
    diagnostics: netcheckPanel
  })
}

function renderLobby() {
  topbar.hidden = true
  connEl.hidden = true
  if (viewKey === 'lobby') {
    const profile = viewEl.querySelector('.profile-button')
    clear(profile.firstChild).append(portrait(store.get('avatar')))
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
    picker.append(el('button', {type: 'button', dataset:{face}, 'aria-label': '头像 ' + animalName(face), 'aria-pressed': String(avatar === face), onclick: () => {
      avatar = face
      for (const b of picker.children) b.setAttribute('aria-pressed', String(b.dataset.face === face))
    }}, portrait(face)))
  }
  const sound = el('input', {type: 'checkbox', checked: store.get('sound')})
  const buzz = el('input', {type: 'checkbox', checked: store.get('haptics')})
  const surf = el('input', {type: 'checkbox', checked: store.get('surf')})
  const ambient = ['chime','fire','music'].map(key=>el('input',{type:'checkbox',checked:!!store.get(key)}))
  const motion = el('select', {'aria-label': '减少动态效果'},
    el('option', {value: 'auto'}, '跟随系统'), el('option', {value: 'yes'}, '开启'), el('option', {value: 'no'}, '关闭'))
  motion.value = store.get('reduceMotion') == null ? 'auto' : store.get('reduceMotion') ? 'yes' : 'no'
  const leftHand = el('input',{type:'checkbox',checked:!!store.get('leftHand')})
  const padOpacity = el('input',{type:'range',min:'45',max:'100',step:'5',value:Math.round((store.get('padOpacity')||.9)*100)})
  const preferences = el('div', {class: 'preferences'},
    el('label',null,'左手操作',leftHand),el('label',null,'按键透明度',padOpacity),
    el('label', null, '音效', sound), el('label', null, '震动', buzz), el('label',null,'海浪环境音',surf),
    el('label',null,'风铃',ambient[0]),el('label',null,'壁炉',ambient[1]),el('label',null,'轻音乐',ambient[2]),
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
      store.set('leftHand',leftHand.checked)
      store.set('padOpacity',Number(padOpacity.value)/100)
      store.set('reduceMotion', motion.value === 'auto' ? null : motion.value === 'yes')
      store.set('surf',surf.checked)
      ;['chime','fire','music'].forEach((key,i)=>store.set(key,ambient[i].checked))
      audio.syncSurf()
      fx.syncMotion()
    }
    return true
  } finally {
    modalBusy = false
  }
}

async function startHost(gameId, {bot = false, empty = false} = {}) {
  if (entering || (!empty && !playableInMode(GAMES[gameId],bot ? 'solo' : 'duo'))) return
  audio.unlock()
  audio.play('click')
  await enterRoom({mode: 'host', game: gameId, bot, empty})
}

/* ---------------- 房间（准备阶段） ---------------- */

function inviteUrl() {
  const url = new URL(location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('room', session.net.roomId)
  if (session.state?.game && !session.state.empty) url.searchParams.set('game', session.state.game)
  return url.toString()
}

function renderRoom(st) {
  const players = session.players()
  const stale = !session.otherId && Date.now() - session.joinedAt > 20000
  if (!chat && !session.bot && session.otherId) mountChat()
  if (chat && (session.bot || !session.otherId)) destroyChat()
  const signature = JSON.stringify([session.id,players,st.empty,st.party,session.harbor,st.game,st.round,st.scores,st.ticket,st.votes,st.variant,
    st.first,st.coopLevel,st.checkpoint,session.tableRev,session.town,session.contentVersion,session.features,session.bot?.level,stale])
  if (viewKey === 'room' && renderRoom.key === signature) {
    const invite = viewEl.querySelector('.invite__link')
    if (invite && invite.textContent !== inviteUrl()) invite.textContent = inviteUrl()
    return
  }
  const previous = viewKey === 'room' ? renderRoom.players || [] : []
  renderRoom.key = signature
  renderRoom.players = players
  setView('room', () => tableView(session,st,previous,inviteUrl,editPlayer,stale,moments,event=>chat?.quick(event.currentTarget)),{force:true})
}

/* ---------------- 对局 ---------------- */

function renderGame(st) {
  const key = `${session.id}:${st.game}:${st.round}:${st.startedAt}`
  if (gameKey !== key || !gameContainer?.isConnected) {
    destroyChat()
    session.unmountGame()
    fx.clear()
    gameKey = key
    played(st.game)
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

let souvenir = null
let resultTimer = 0
function renderResult(st) {
  const key = keyOf(st)
  const voteKey = JSON.stringify([st.votes,st.party])
  if (viewKey === 'result' && renderResult.key === key && renderResult.votes === voteKey) return
  if (viewKey === 'game' && !fx.reduced && !document.hidden && renderResult.held !== key) {
    if (resultTimer) return
    viewEl.classList.add('finishing')
    const skip = () => {
      clearTimeout(resultTimer)
      resultTimer = 0
      viewEl.removeEventListener('click',skip)
      renderResult.held = key
      scheduleRender()
    }
    renderResult.skip = skip
    viewEl.addEventListener('click',skip)
    resultTimer = setTimeout(skip, st.game === 'starbridge' && st.winner === 'team-win' ? 1300 : st.game === 'rings' ? 250 : 440)
    return
  }
  const initial = renderResult.key !== key || !souvenir
  renderResult.key = key
  renderResult.votes = voteKey
  if (initial) {
    souvenir = createPostcard(session.gameInstance,gameContainer,st)
    unlockBadge(souvenir.dataset.badge)
    try { replay = session.gameInstance?.review?.() || null } catch { replay = null }
    if (st.party?.results.length) {
      const id = st.party.id
      if (!moments[id]) moments = {[id]:[]}
      moments[id][st.party.results.length-1] = souvenir
      if (st.party.results.length === 3) unlockBadge('小聚留影')
    }
  }
  setView('result', () => awardView(session,st,souvenir,askLeave,moments,replay,initial), {force:true})
  if (!initial) return
  const won = st.winner === 'team-win' || st.winner === (session.isHost ? 'host' : 'guest')
  if (won) {
    fx.confetti(72,true)
    haptics.buzz([30,40,60])
  }
  audio.play(won ? 'win' : st.winner === 'draw' ? 'glass' : 'lose',st.game)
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

async function enterRoom({mode, game, roomId, bot = false, empty = false, reconnect = false}) {
  if (entering) return
  entering = true
  if (bot) renderLoading('正在摆好游戏桌…')
  else if (mode === 'guest') setView('waiting',waitingCard)
  else {
    expectedGame = game
    setView('opening',waitingCard,{force:true})
    viewEl.querySelector('.join-progress').textContent = '正在摆好桌子，邀请马上就好…'
  }
  clearTimeout(loadingTimer)
  loadingTimer = setTimeout(() => {
    const status = viewEl.querySelector('.join-progress')
    if (entering && mode === 'host' && status) status.textContent = '正在连接，先试一手吧。'
  }, 8000)
  try {
    const next =
      bot ? await Session.practice(game,store.get('botLevel') || 'normal') : mode === 'host'
        ? await Session.host({game, roomId, identity, strategy, empty})
        : await Session.join({roomId, identity, strategy})
    session = next
    if (next.net.profile.get()?.name !== store.get('name') || next.net.profile.get()?.avatar !== store.get('avatar')) await next.publishProfile()
    gameKey = ''
    if (!reconnect) moments = Object.create(null)
    else next.retried = !(next.otherId && next.state)
    session.on((_, event) => {
      if (event?.type === 'chat' || event?.type === 'emote') chat?.onIncoming(event.type, event.data, event.from)
      scheduleRender()
    })
    // 地址换成房间链接：刷新可以回到房间，朋友打开也能直接进来
    navigate(bot ? {} : {room: next.net.roomId, identity, strategy}, {replace: true})
    render()
    watchSession(next)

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
    if (!s.state || s.hostLeft || (!s.otherId && Date.now() - s.joinedAt > 20000)) scheduleRender()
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
  if (!(store.get('name') || '').trim()) {
    const avatar = AVATARS[Math.floor(Math.random()*AVATARS.length)]
    store.set('avatar',avatar)
    store.set('name',animalName(avatar)+String(10+Math.floor(Math.random()*90)))
  }
  const route = parseRoute()
  identity = route.identity
  strategy = route.strategy
  if (route.turn) applyTurnFromLink(route.turn)
  expectedGame = isGameId(route.game) ? route.game : null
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
