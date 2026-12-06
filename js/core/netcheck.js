// 网络自检：在一台设备上把「能不能找到人 / 能不能直连 / TURN 能不能用」三件事各测一遍，
// 结果直接显示在页面上，方便定位联机到底卡在哪一步。
import {defaultRelayUrls as nostrUrls} from '../../vendor/trystero/nostr/index.mjs'
import {defaultRelayUrls as torrentUrls} from '../../vendor/trystero/torrent/index.mjs'
import {defaultIceServers} from '../../vendor/trystero/core/peer.mjs'
import {loadMqttApi} from './net.js'
import {resolveTurnConfig, hasTurnConfig, getLastTurnError} from './turn.js'

const PROBE_TIMEOUT = 4000
const ICE_WAIT = 5000

/** 能不能连上这个中继（只测 WebSocket 能否建立，不发业务消息） */
function probeSocket(url) {
  return new Promise((resolve) => {
    let settled = false
    let socket = null
    const finish = (ok) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        socket?.close()
      } catch {
        /* 忽略 */
      }
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), PROBE_TIMEOUT)
    try {
      socket = new WebSocket(url)
    } catch {
      finish(false)
      return
    }
    socket.onopen = () => finish(true)
    socket.onerror = () => finish(false)
    socket.onclose = () => finish(false)
  })
}

async function checkRelaySet(urls) {
  const list = Array.isArray(urls) ? urls : urls ? [...urls] : []
  const results = await Promise.all(list.map(async (url) => ({url, ok: await probeSocket(url)})))
  return {
    total: results.length,
    ok: results.filter((item) => item.ok).length,
    failed: results.filter((item) => !item.ok).map((item) => item.url)
  }
}

/** 收集 ICE 候选，看有没有拿到指定类型的候选 */
async function collectCandidates(iceServers, policy) {
  if (typeof RTCPeerConnection !== 'function') return {supported: false}
  const seen = {host: false, srflx: false, relay: false}
  let pc
  try {
    pc = new RTCPeerConnection(iceServers ? {iceServers, iceTransportPolicy: policy} : {iceTransportPolicy: policy})
  } catch {
    return {supported: false}
  }
  pc.onicecandidate = (event) => {
    const type = event.candidate?.type
    if (type && type in seen) seen[type] = true
  }
  try {
    pc.createDataChannel('probe')
    await pc.setLocalDescription(await pc.createOffer())
  } catch {
    try {
      pc.close()
    } catch {
      /* 忽略 */
    }
    return {supported: true, ...seen}
  }
  await new Promise((resolve) => setTimeout(resolve, ICE_WAIT))
  try {
    pc.close()
  } catch {
    /* 忽略 */
  }
  return {supported: true, ...seen}
}

export async function runNetworkCheck() {
  const result = {
    ua: navigator.userAgent,
    at: new Date().toISOString(),
    relays: {},
    stun: null,
    turn: {configured: false, fetched: false, relayCandidate: false}
  }
  // 1) 三套公共中继各能连上几个
  result.relays.nostr = await checkRelaySet(nostrUrls)
  result.relays.torrent = await checkRelaySet(torrentUrls)
  try {
    const api = await Promise.race([
      loadMqttApi(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('加载超时')), 8000))
    ])
    result.relays.mqtt = await checkRelaySet(api.defaultRelayUrls)
  } catch {
    result.relays.mqtt = {total: 0, ok: 0, failed: [], skipped: true}
  }

  // 2) 用默认 STUN 探测：拿到 srflx 候选说明有机会点对点直连
  result.stun = await collectCandidates(defaultIceServers, 'all')

  // 3) TURN：取凭证 + 强制只用中继，看能不能拿到 relay 候选
  result.turn = {configured: hasTurnConfig(), fetched: false, relayCandidate: false, reason: null}
  const turn = await resolveTurnConfig()
  if (turn.length) {
    result.turn.fetched = true
    const relayOnly = await collectCandidates(turn, 'relay')
    result.turn.relayCandidate = Boolean(relayOnly.relay)
  } else {
    result.turn.reason = getLastTurnError()
  }
  result.webrtc = typeof RTCPeerConnection === 'function'

  return result
}

/** 把结果整理成几句人话 */
export function describeNetworkCheck(result) {
  if (!result || result.error) return []
  const lines = []
  if (result.webrtc === false) {
    lines.push('这个浏览器不支持 WebRTC：无论怎么配都连不上，请换用 Chrome / Edge / Safari')
  }
  const label = {nostr: 'Nostr 中继', torrent: 'BitTorrent trackers', mqtt: 'MQTT broker'}
  for (const key of ['nostr', 'torrent', 'mqtt']) {
    const item = result.relays?.[key]
    if (!item) continue
    if (item.skipped) lines.push(`${label[key]}：未检测（脚本加载超时）`)
    else lines.push(`${label[key]}：${item.ok}/${item.total} 个可连`)
  }
  const stun = result.stun
  if (stun && !stun.supported) lines.push('STUN 探测：当前浏览器不支持 WebRTC')
  else if (stun) lines.push(`STUN 探测：${stun.srflx ? '成功（有机会点对点直连）' : '没拿到公网候选（多半要靠中继）'}`)
  const turn = result.turn
  if (!turn.configured) lines.push('TURN 中继：未配置')
  else if (!turn.fetched) {
    const why = {timeout: '请求超时', error: '网络错误', empty: '接口没返回可用的 TURN 地址'}[turn.reason] || turn.reason || '原因未知'
    lines.push(`TURN 中继：已配置，但取不到凭证（${why}）`)
  } else lines.push(`TURN 中继：${turn.relayCandidate ? '可用' : '取到了凭证，但拿不到中继候选（可能连不上 TURN 服务器）'}`)
  return lines
}
