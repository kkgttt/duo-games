// TURN 中继配置。
//
// 两种来源（都通过 turn-config.js 这个独立脚本注入，页面加载时先于 app.js 执行）：
//   1) 静态凭证：window.__duoTurn = [{urls, username, credential}]
//   2) 短期凭证接口：window.__duoTurnEndpoint = 'https://…/turn'
//      接口返回 {iceServers: [{urls, username, credential}]}，例如 Cloudflare Worker 现场签发的凭证
//
// 两者都没配时返回空数组：仍然优先点对点直连，只是不做中继兜底。
//
// 重要：取凭证绝不能阻塞进房间。接口访问不到（被墙、被防火墙拦、服务器慢）时，
// 最多等 FETCH_TIMEOUT_MS 就放弃，本次只用直连；失败后 60 秒内不再重试，避免每次切换信令都卡一下。

const FETCH_TIMEOUT_MS = 6000
const RETRY_AFTER_MS = 60000
const RENEW_BEFORE_MS = 10 * 60 * 1000
// 凭证里看不出过期时间时（Cloudflare 签发的用户名是 64 位随机串，不带时间戳），
// 最多 40 分钟就重取一次，保证之后的连接协商用的是还没过期的凭证。
const RENEW_UNKNOWN_MS = 40 * 60 * 1000
// 续期失败后隔 5 分钟再试，别每分钟都去打接口
const RENEW_RETRY_MS = 5 * 60 * 1000

let cached = null
let pending = null
let failedAt = 0
let lastError = null
let expiryAt = Infinity
let fetchedAt = 0
let retryNotBefore = 0

function isTurn(url) {
  return /^(turn|turns):/i.test(String(url))
}

function staticServers() {
  return Array.isArray(window.__duoTurn) ? window.__duoTurn : []
}

/**
 * 凭证什么时候过期。Cloudflare 的临时凭证用户名形如 `1738035200:user`，
 * 前面那串就是过期时间戳；固定账号密码（自建 coturn）没有这串，视为永不过期。
 */
export function turnExpiryOf(servers) {
  const username = String(servers?.[0]?.username || '')
  const match = /^(\d{9,13}):/.exec(username)
  if (!match) return Infinity
  const value = Number(match[1])
  return value > 1e12 ? value : value * 1000
}

/** 接口响应里显式给的过期时间：expiresAt（毫秒或秒时间戳）或 ttl（秒）。没有就返回 null */
function expiryFromResponse(data) {
  const raw = data?.expiresAt ?? data?.expires_at
  if (raw !== undefined && raw !== null && Number.isFinite(Number(raw)) && Number(raw) > 0) {
    const value = Number(raw)
    return value > 1e12 ? value : value * 1000
  }
  if (typeof data?.ttl === 'number' && data.ttl > 0) return Date.now() + data.ttl * 1000
  return null
}

function noteServers(servers, expiresAt) {
  expiryAt = Number.isFinite(expiresAt) && expiresAt > 0 ? expiresAt : turnExpiryOf(servers)
  fetchedAt = Date.now()
  retryNotBefore = 0
}

/** 只保留 TURN 条目（trystero 自带默认 STUN）；顺便过滤浏览器会静默屏蔽的 53 端口 */
function normalize(servers) {
  return (Array.isArray(servers) ? servers : [])
    .map((server) => {
      if (!server || !server.urls) return null
      const urls = (Array.isArray(server.urls) ? server.urls : [server.urls]).filter(
        (url) => isTurn(url) && !/:53(\?|$)/.test(String(url))
      )
      if (!urls.length) return null
      return {
        urls,
        username: server.username,
        credential: server.credential,
        ...(server.credentialType ? {credentialType: server.credentialType} : {})
      }
    })
    .filter(Boolean)
}

/**
 * 凭证接口的防护请求头。值在 turn-config.js 里配（window.__duoTurnKey），没配就不带。
 * 注意：带自定义头会让浏览器先发 OPTIONS 预检，Worker 侧的
 * Access-Control-Allow-Headers 必须放行这个头，否则请求根本发不出去。
 */
function turnHeaders() {
  const key = window.__duoTurnKey
  return key ? {'X-Duo-Turn-Key': String(key)} : {}
}

async function fetchTurn(endpoint) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : 0
  try {
    const res = await fetch(endpoint, {
      cache: 'no-store',
      headers: turnHeaders(),
      ...(controller ? {signal: controller.signal} : {})
    })
    if (!res.ok) {
      lastError = `http-${res.status}`
      return null
    }
    const data = await res.json()
    const servers = Array.isArray(data) ? data : data?.iceServers
    const list = normalize(servers)
    if (!list.length) {
      lastError = 'empty'
      return null
    }
    lastError = null
    return {list, expiresAt: expiryFromResponse(data)}
  } catch (error) {
    lastError = error?.name === 'AbortError' ? 'timeout' : 'error'
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function endpoints() {
  const list = []
  if (window.__duoTurnEndpoint) list.push(window.__duoTurnEndpoint)
  if (Array.isArray(window.__duoTurnEndpoints)) list.push(...window.__duoTurnEndpoints)
  return [...new Set(list.filter(Boolean))]
}

export async function resolveTurnConfig({force = false} = {}) {
  if (force) {
    cached = null
    failedAt = 0
    pending = null
    lastError = null
  }
  if (cached) return cached

  const statics = staticServers()
  if (statics.length) {
    cached = normalize(statics)
    noteServers(cached)
    return cached
  }

  const list = endpoints()
  if (!list.length) {
    cached = []
    return cached
  }

  if (!pending) {
    if (failedAt && Date.now() - failedAt < RETRY_AFTER_MS) return []
    pending = (async () => {
      for (const endpoint of list) {
        const result = await fetchTurn(endpoint)
        if (result) return result
      }
      return null
    })()
      .then((result) => {
        if (result) {
          cached = result.list
          noteServers(result.list, result.expiresAt)
        } else {
          failedAt = Date.now()
        }
        return result
      })
      .finally(() => {
        pending = null
      })
  }
  const fetched = await pending
  return fetched?.list || []
}

/** 丢掉缓存重新取一次（直连失败、正需要中继时用） */
export function refreshTurnConfig() {
  return resolveTurnConfig({force: true})
}

/** 清空缓存（配置来源变了，比如从邀请链接里拿到了凭证） */
export function resetTurnCache() {
  cached = null
  pending = null
  failedAt = 0
  lastError = null
  expiryAt = Infinity
  fetchedAt = 0
  retryNotBefore = 0
}

/** 把一组 TURN 凭证应用到当前房间已有的连接上（不影响已建立的连接，之后的重新协商会用新凭证） */
export function applyTurnToRoom(room, servers) {
  const list = servers || cached
  if (!room || !Array.isArray(list) || !list.length) return 0
  const key = (server) => (Array.isArray(server.urls) ? server.urls.join('|') : String(server.urls))
  let applied = 0
  for (const info of Object.values(room.getPeers?.() || {})) {
    const pc = info?.connection
    if (!pc || typeof pc.setConfiguration !== 'function') continue
    try {
      const config = typeof pc.getConfiguration === 'function' ? pc.getConfiguration() : {}
      const existing = Array.isArray(config.iceServers) ? config.iceServers : []
      const seen = new Set(existing.map(key))
      const merged = [...existing, ...list.filter((server) => !seen.has(key(server)))]
      pc.setConfiguration({...config, iceServers: merged})
      applied += 1
    } catch {
      /* 个别浏览器不支持就算了 */
    }
  }
  return applied
}

/** 采用对端（或邀请链接）给的一组凭证，并应用到当前连接。expiresAt 是对方告诉我们的过期时间（可省略） */
export function applyTurnServers(servers, room, expiresAt) {
  const list = normalize(servers)
  if (!list.length) return 0
  cached = list
  noteServers(list, Number(expiresAt) || 0)
  return applyTurnToRoom(room, list)
}

/**
 * 现在该不该续期。now 传毫秒时间戳（测试用），默认当前时间。
 * - 固定凭证（turn-config.js 里的静态账号密码）：不续期
 * - 知道过期时间：距离过期不足 10 分钟就续
 * - 不知道过期时间（凭证里没有时间戳）：取到后满 40 分钟就续
 */
export function turnRenewDue(now = Date.now()) {
  if (!Array.isArray(cached) || !cached.length) return false
  if (staticServers().length) return false
  if (!endpoints().length) return false
  if (now < retryNotBefore) return false
  if (Number.isFinite(expiryAt)) return now >= expiryAt - RENEW_BEFORE_MS
  return fetchedAt > 0 && now - fetchedAt >= RENEW_UNKNOWN_MS
}

/** 凭证该续期时提前续期；返回新的凭证（不需要或没成功时返回 null） */
export async function maybeRenewTurn(room) {
  if (!turnRenewDue()) return null
  const before = cached
  const servers = await refreshTurnConfig()
  if (!servers.length) {
    // 续期失败（接口访问不到等）时保留旧凭证：旧凭证在过期前还能用，
    // 清掉的话下次重连就没有中继可用了。隔几分钟再试，别每分钟都打接口。
    cached = before
    retryNotBefore = Date.now() + RENEW_RETRY_MS
    return null
  }
  applyTurnToRoom(room, servers)
  return servers
}

/** 当前凭证的过期时间（毫秒时间戳；固定凭证为 Infinity） */
export function getTurnExpiry() {
  return expiryAt
}

/** 当前 TURN 状态，给界面显示用 */
export function getTurnStatus() {
  return {
    configured: hasTurnConfig(),
    ready: Array.isArray(cached) && cached.length > 0,
    error: lastError
  }
}

/** 应用启动时先在后台取一次，等真正进房间时通常已经有了 */
export function prefetchTurnConfig() {
  resolveTurnConfig().catch(() => {})
}

/** 当前是否配置了 TURN */
export function hasTurnConfig() {
  return Boolean((Array.isArray(window.__duoTurn) && window.__duoTurn.length) || window.__duoTurnEndpoint)
}

/** 最近一次取凭证失败的原因：timeout / http-xxx / error / empty / null */
export function getLastTurnError() {
  return lastError
}
