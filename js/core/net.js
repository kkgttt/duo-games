// 相对路径导入：不依赖 import map（微信内置浏览器等旧内核不支持）
import {roles} from '../../vendor/trystero/core/index.mjs'
import {joinRoom as joinNostr} from '../../vendor/trystero/nostr/index.mjs'
import {joinRoom as joinTorrent} from '../../vendor/trystero/torrent/index.mjs'
import {tableChannel} from './townwire.js'
import {resolveTurnConfig} from './turn.js'

// appId 必须有命名空间，避免在公共中继上与别人的房间撞名
export const APP_ID = `duo-games.${location.hostname || 'local'}`

// 信令策略：国内移动网络下公共 Nostr 中继经常连不上，所以准备了三套可以轮换的公共中继
export const LOOPBACK_PREVIEW = Boolean(globalThis.window?.__duoPreviewRelay &&
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))
export const STRATEGIES = globalThis.window?.__duoPreviewRelay ? ['nostr'] : ['nostr', 'torrent', 'mqtt']
export const STRATEGY_LABEL = {
  nostr: 'Nostr 中继',
  torrent: 'BitTorrent trackers',
  mqtt: 'MQTT 公共 broker'
}

const JOIN = {nostr: joinNostr, torrent: joinTorrent}

// 新进房的朋友直接加入房主所在的时间片，避免每次先等三秒再销毁第一条连接。
export function strategyAt(time) {
  const slot = Math.floor(time / 12000)
  return STRATEGIES[((slot % STRATEGIES.length) + STRATEGIES.length) % STRATEGIES.length]
}

// 自检与建房共用一次脚本加载。超时或失败后允许下个时间片重新尝试。
const MQTT_LOAD_MS = 5000
let mqttApiPromise = null

/** 按需加载 MQTT 策略脚本，返回 {joinRoom, defaultRelayUrls} */
export function loadMqttApi() {
  if (mqttApiPromise) return mqttApiPromise
  mqttApiPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    let done = false
    const finish = (error, api) => {
      if (done) return
      done = true
      clearTimeout(timer)
      script.onload = script.onerror = null
      if (script.parentNode) script.parentNode.removeChild(script)
      if (error) reject(error)
      else resolve(api)
    }
    const timer = setTimeout(() => finish(new Error('MQTT 策略脚本加载超时，请重试')), MQTT_LOAD_MS)
    script.onload = () => {
      const api = window.__duoMqtt
      if (api && typeof api.joinRoom === 'function') finish(null, api)
      else finish(new Error('MQTT 策略加载后没有找到 joinRoom'))
    }
    const fail = () => finish(new Error('MQTT 策略脚本加载失败'))
    script.onerror = fail
    try {
      script.src = './strategy-mqtt.js'
      document.head.appendChild(script)
    } catch {
      fail()
    }
  }).catch(error => {
    mqttApiPromise = null
    throw error
  })
  return mqttApiPromise
}

// 所有瞬时事件通道（1–32 字节）
export const ACTION_NAMES = [
  'tidein','tideout','beacondo','beaconcue','sportin','sportout',
  'cafeact','cafefx','lakeact','lakefx',
  'bridgeturn', // 一名桥手旋转自己的桥片
  'ringthrow', // 投环的本地角度和力度
  'move', // 五子棋：客人落子
  'undo', // 五子棋：悔棋请求/答复
  'ink', // 你画我猜：笔画
  'inkclear', // 你画我猜：清空画板
  'word', // 你画我猜：房主把答案发给画手
  'wordreq', // 你画我猜：画手没拿到答案，向房主要
  'wordack', // 你画我猜：画手确认收到答案
  'guess', // 你画我猜：猜词
  'guessres', // 你画我猜：猜词结果广播
  'garbage', // 方块对战：给对方塞垃圾行
  'topout', // 方块对战：自己顶出
  'puck', // 冰球：房主广播球状态
  'snakein', // 贪吃蛇：客人发方向
  'snakestate', // 贪吃蛇：房主广播整张地图快照
  'flip', // 记忆翻牌：翻一张牌
  'buzz', // 反应力抢答：拍一下
  'reversi', // 黑白棋：客人落子
  'dots', // 点格棋：客人连一条边
  'bridgehint', // 伙伴轻敲提示
  'tablepick', // 重赛或换游戏意向
  'gather', // 三局小聚选款、确认和继续
  'rematch', // 再来一局请求/答复
  'swapfirst', // 交换先后手：请求/答复
  'emote', // 小表情
  'chat', // 聊天文字
  'turnshare', // 房主把续期后的 TURN 凭证发给客人
  'notice', // 房主给客人的提示
  'resync' // 客人请求房主重发房间状态
]

/**
 * 对 trystero 房间的薄封装。
 * - 房主：roles({selfAsAdmin: true})，房间号自动变成 `基础码~房主userId`
 * - 客人：roles()，自动验证房主身份
 * - makeState 在 roles() 下默认只有 admin 能写 → 房主权威
 * - 支持在同一个房间里切换信令策略（switchStrategy），事件订阅保持不变
 */
export class NetRoom {
  constructor(params) {
    this.params = params
    this.mode = params.mode
    this.isHost = params.mode === 'host'
    this.strategy = STRATEGIES.includes(params.strategy) ? params.strategy : 'nostr'
    this.self = null
    this.room = null
    this.closed = false
    this.handshakeUntil = 0
    this.attempt = 0
    this.actions = {}
    this.handlers = new Map(ACTION_NAMES.map((name) => [name, new Set()]))
    this.listeners = new Set()
  }

  /** 绑定一个新的 trystero 房间（首次进入或切换策略时都会调用） */
  attach(room) {
    this.room = room
    this.profile = room.makeUserState('profile', {name: '', avatar: '🙂', ready: false})
    this.roomState = tableChannel(room.makeState('room', null, {maxBytes: 8192}))
    this.gameState = room.makeState('game', null, {maxBytes: 60000})

    this.actions = {}
    for (const name of ACTION_NAMES) {
      const action = room.makeAction(name)
      this.actions[name] = action
      action.onMessage((data, context) => {
        for (const fn of [...this.handlers.get(name)]) fn(data, context)
      })
    }

    room.onUserJoin((context) => this.emit('userjoin', context))
    room.onUserLeave((context) => this.emit('userleave', context))
    room.onError((error) => this.emit('error', error))
    this.profile.onChange((value, context) => this.emit('profile', value, context))
    this.roomState.onChange((value, context) => this.emit('room', value, context))
    this.gameState.onChange((value, context) => this.emit('game', value, context))
  }

  async createRoom() {
    if (typeof RTCPeerConnection !== 'function') {
      throw new Error('当前浏览器不支持 WebRTC（点对点联机），无法联机。请换用 Chrome / Edge / Safari 等浏览器。')
    }
    const {mode, identity} = this.params
    const config = {
      appId: APP_ID,
      maxUsers: 2,
      // 多连几个公共中继：单个中继经常连不上
      relayConfig: {redundancy: 8, warnOnRelayFailure: false}
    }
    // 收到远端描述后，给 ICE 与数据通道留出一个完整的握手窗口。
    // 创建本地候选连接并不代表已有对端，不能因此停止寻找房主。
    const owner = this
    const attempt = ++this.attempt
    this.handshakeUntil = 0
    if (typeof RTCPeerConnection === 'function') {
      config.rtcPolyfill = function RoomPeer(options) {
        const pc = new RTCPeerConnection(options)
        const observe = () => {
          if (!pc.remoteDescription || pc.signalingState === 'closed') return
          pc.removeEventListener('signalingstatechange', observe)
          if (owner.attempt === attempt && !owner.isNegotiating) owner.handshakeUntil = Date.now() + 16000
        }
        pc.addEventListener('signalingstatechange', observe)
        return pc
      }
    }
    if (window.__duoPreviewRelay) {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      config.relayConfig.urls = [protocol + '//' + location.host + '/__preview/signal']
    }
    if (identity) config.identity = identity
    // 按需加载 MQTT 与独立获取中继凭证并行进行。自动选线时脚本失败先回到内置线路。
    const mqtt = this.strategy === 'mqtt' ? loadMqttApi().catch(error => ({error})) : null
    // TURN 中继：直连打不通时自动改走中继（没配置就跳过）
    if (LOOPBACK_PREVIEW) {
      config.rtcConfig = {iceServers: []}
    } else {
      const turn = await resolveTurnConfig()
      if (turn.length) config.turnConfig = turn
    }
    const api = await mqtt
    if (api?.error) {
      if (this.params.strategy === 'mqtt') throw api.error
      this.strategy = 'nostr'
    }
    const join = api?.joinRoom || JOIN[this.strategy]
    const roomId = this.self?.roomId || this.params.roomId || this.params.baseCode
    return mode === 'host'
      ? join({...config, use: [roles({selfAsAdmin: true})]}, roomId)
      : join({...config, use: [roles()]}, roomId)
  }

  get isNegotiating() {
    return Date.now() < this.handshakeUntil
  }

  async settle() {
    // 固定版 trystero 的 getSelf 已经等待 room.ready。共用一个截止时间，
    // 防止网络异常时串行等待两次，再及时释放成功路径中的定时器。
    let timer
    try {
      this.self = await Promise.race([
        this.room.getSelf(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('建立房间连接超时')), 8000)
        })
      ])
    } catch (error) {
      this.emit('error', {code: 'identity-failed', message: String(error?.message || error)})
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  static async open(params) {
    const net = new NetRoom(params)
    // 真正发起连接时才选当前时间片，提前构造对象不会影响它的初始线路。
    if (!STRATEGIES.includes(params.strategy)) net.strategy = strategyAt(Date.now())
    try {
      net.attach(await net.createRoom())
      await net.settle()
      return net
    } catch (error) {
      await net.leave()
      throw error
    }
  }

  /** 换一种信令策略重新进入同一个房间；返回是否真的换了 */
  async switchStrategy(strategy, {force = false} = {}) {
    if (this.closed || !STRATEGIES.includes(strategy) || (strategy === this.strategy && !force)) return false
    try {
      await this.room?.leave()
    } catch {
      // 旧传输可能已经离线，仍需继续建立新连接。
    }
    if (this.closed) return false
    this.strategy = strategy
    const room = await this.createRoom()
    if (this.closed) {
      await room.leave()
      return false
    }
    this.attach(room)
    await this.settle()
    if (this.closed) return false
    this.emit('reopened', strategy)
    return true
  }

  get selfId() {
    return this.self?.userId || null
  }

  get roomId() {
    return this.self?.roomId || null
  }

  get users() {
    return this.room.getUsers()
  }

  get peers() {
    return this.room.getPeers()
  }

  emit(type, ...args) {
    for (const fn of [...this.listeners]) fn(type, ...args)
  }

  onEvent(fn) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** 监听某个事件通道；返回取消函数 */
  on(name, fn) {
    const set = this.handlers.get(name)
    if (!set) throw new Error(`unknown action: ${name}`)
    set.add(fn)
    return () => set.delete(fn)
  }

  /** 发送事件；失败（对方不在线等）时返回 false，不抛错 */
  async send(name, data, options) {
    const action = this.actions[name]
    if (!action) throw new Error(`unknown action: ${name}`)
    try {
      await action.send(data, options)
      return true
    } catch {
      return false
    }
  }

  async ping(id) {
    return this.room.ping(id)
  }

  async leave() {
    this.closed = true
    try {
      await this.room?.leave()
    } catch {
      /* 忽略 */
    }
  }
}
