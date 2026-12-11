// 本地预览用同源信令撮合两个浏览器。对局数据仍走 WebRTC。
import {createRequire} from 'node:module'

export function attachPreviewRelay(server) {
  let WebSocketServer
  try {
    const require = createRequire(new URL('../../.cache/package.json', import.meta.url))
    WebSocketServer = require('ws').WebSocketServer
  } catch {
    return false
  }
  const relay = new WebSocketServer({noServer: true, maxPayload: 128 * 1024})
  const clients = new Map()
  const recent = []
  function matches(filter, event) {
    if (filter.kinds && !filter.kinds.includes(event.kind)) return false
    if (filter.since && event.created_at < filter.since) return false
    const topics = filter['#x']
    return !topics || event.tags.some(tag => tag[0] === 'x' && topics.includes(tag[1]))
  }
  function send(socket, message) {
    if (socket.readyState === 1) socket.send(JSON.stringify(message))
  }
  server.on('upgrade', (req, socket, head) => {
    let origin
    try {
      origin = new URL(req.headers.origin).host
    } catch {
      socket.destroy()
      return
    }
    if (req.url !== '/__preview/signal' || origin !== req.headers.host) {
      socket.destroy()
      return
    }
    relay.handleUpgrade(req, socket, head, client => relay.emit('connection', client))
  })
  relay.on('connection', client => {
    const subscriptions = new Map()
    clients.set(client, subscriptions)
    client.on('error', () => client.terminate())
    client.on('close', () => clients.delete(client))
    client.on('message', raw => {
      try {
        const [type, id, filter] = JSON.parse(String(raw))
        if (type === 'REQ' && filter && typeof id === 'string') {
          subscriptions.set(id, filter)
          for (const event of recent) if (matches(filter, event)) send(client, ['EVENT', id, event])
          send(client, ['EOSE', id])
        } else if (type === 'CLOSE') {
          subscriptions.delete(id)
        } else if (type === 'EVENT' && id && Array.isArray(id.tags)) {
          const event = id
          recent.push(event)
          while (recent.length > 256 || recent[0].created_at < Date.now() / 1000 - 45) {
            recent.shift()
            if (!recent.length) break
          }
          for (const [peer, subs] of clients)
            for (const [key, query] of subs) {
              if (matches(query, event)) send(peer, ['EVENT', key, event])
            }
          send(client, ['OK', event.id, true, ''])
        }
      } catch {
        /* 无效的信令消息不参与撮合 */
      }
    })
  })
  server.on('close', () => relay.close())
  return true
}
