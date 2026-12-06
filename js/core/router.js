// 极简路由：只用 query 参数，避免静态站 404
//   ?room=<房间号>   加入/回到房间
//   ?game=<游戏 id>  直接建房
//   ?identity=none   本地双开自测用（临时身份，同一浏览器的两个标签会被当成两个人）
//
// 微信内置浏览器里 history.replaceState 有可能触发页面重载，所以：
//   1) 改地址一律 try/catch，失败就算了（邀请链接是另外算出来的，不依赖当前地址）
//   2) 同时把房间号记到 sessionStorage，刷新后即使地址没变也能回到房间

const ROOM_KEY = 'duo-room'

function rememberRoom(roomId) {
  try {
    if (roomId) sessionStorage.setItem(ROOM_KEY, roomId)
    else sessionStorage.removeItem(ROOM_KEY)
  } catch {
    /* 隐私模式下可能不可用 */
  }
}

function recallRoom() {
  try {
    return sessionStorage.getItem(ROOM_KEY)
  } catch {
    return null
  }
}

export function parseRoute(search = location.search) {
  const q = new URLSearchParams(search)
  const explicitRoom = q.get('room')
  const game = q.get('game') || null
  return {
    // 地址里明确带 ?game= 时是「新建房间」，不能被上次残留的房间号带偏
    room: explicitRoom || (game ? null : recallRoom()),
    game,
    identity: q.get('identity') || null,
    // ?strategy=nostr|torrent|mqtt 可以固定信令策略（排查问题时用）
    strategy: q.get('strategy') || null,
    // 房主在邀请链接里附带的 TURN 凭证（客人不用自己联网取）
    turn: q.get('turn') || null
  }
}

export function buildUrl(params = {}) {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) q.set(key, value)
  }
  const qs = q.toString()
  return location.pathname + (qs ? `?${qs}` : '')
}

export function navigate(params, {replace = false} = {}) {
  const url = buildUrl(params)
  try {
    history[replace ? 'replaceState' : 'pushState']({}, '', url)
  } catch {
    /* 旧内核可能拒绝，忽略 */
  }
  rememberRoom(params.room || null)
  window.dispatchEvent(new PopStateEvent('popstate'))
}
