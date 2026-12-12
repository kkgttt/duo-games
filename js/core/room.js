import {NetRoom, ACTION_NAMES, STRATEGIES, LOOPBACK_PREVIEW} from './net.js'
import {refreshTurnConfig, getTurnStatus, getTurnExpiry, maybeRenewTurn, applyTurnServers} from './turn.js'
import {BOT_LEVELS, BOT_PROFILE, createBotId, createBotStore} from './bot.js'
import {store} from './storage.js'
import {LEVELS as BRIDGE_LEVELS} from '../games/starbridge/logic.js'
import {GAMES, isGameId} from '../games/registry.js'
import {audio} from './audio.js'
import {fx} from './fx.js'
import {haptics} from './haptics.js'
import {el, toast, modal, confirmDialog} from './ui.js'

export const COUNTDOWN_MS = 3200

// 信令策略轮换的时间片长度：两端按同一时间片选同一种公共中继
const STRATEGY_SLOT_MS = 12000

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function randomCode(length = 5) {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

const ERROR_TEXT = {
  'room-full': '房间已满，无法加入。',
  banned: '你已被移出这个房间。',
  'relay-failed': '信令服务暂时连不上，请检查网络后重试。',
  'identity-failed': '无法创建本地身份，请确认浏览器允许使用本地存储后重试。',
  'plugin-failed': '房间初始化失败，请刷新页面重试。',
  'decrypt-failed': '与对方的握手失败，请确认邀请链接完整。',
  'handshake-failed': '与对方的握手失败，请重新打开邀请链接。',
  'peer-connect-failed': '无法与对方直接连通（两边网络互相打不通）。双方都换一下网络（比如手机热点）再试。',
  'peer-error': '与对方的连接出现异常。'
}

let sessionSeq = 0

/**
 * 房间会话：把网络层包装成「大厅 → 准备 → 开始 → 对局 → 结算」的业务流程。
 * 房主是唯一权威（只有房主能写 room / game 状态）。
 */
function preferences(game) {
  return ['drawguess', 'airhockey'].includes(game) ? 1 : 0
}

function target(game, variant) {
  return game === 'airhockey' && variant === 1 ? 1 : GAMES[game].matchTarget
}

function resultPhase(st) {
  return st?.phase === 'matchEnd' || st?.phase === 'roundEnd'
}

// 只保存结算后的进度及配置，聊天、猜词和画布不写入进度。
function resume(st) {
  const coopLevel = st.game === 'starbridge' && st.winner === 'team-win'
    ? ((st.coopLevel || 0) + 1) % (st.contentVersion === 2 ? BRIDGE_LEVELS.length : 3) : st.coopLevel || 0
  const cycle = resultPhase(st) && st.contentVersion === 2 && ['rings', 'memory'].includes(st.game)
  return {
    round: st.phase === 'matchEnd' ? 1 : st.round + (resultPhase(st) ? 1 : 0),
    scores: st.phase === 'matchEnd' ? {host: 0, guest: 0} : st.scores,
    recent: st.phase === 'matchEnd' ? st.scores : st.recent || null,
    first: st.first, coopLevel, variant: cycle ? ((st.variant || 0) + 1) % 3 : st.variant || 0
  }
}

export class Session {
  constructor(net, {pinnedStrategy = null} = {}) {
    this.id = ++sessionSeq
    this.net = net
    this.isHost = net.isHost
    this.selfId = net.selfId
    this.listeners = new Set()
    this.status = 'connecting'
    this.error = null
    this.latency = null
    this.skew = 0
    this.hostLeft = false
    this.pendingRematch = false
    this.gameInstance = null
    this.gameModule = null
    this.modules = new Map()
    this.lastRoom = null
    this.joinedAt = Date.now()
    this.countdownTimer = 0
    this.pinnedStrategy = pinnedStrategy
    this.switching = false
    this.strategyChanges = 0
    this.peerSince = 0
    this.lastPeerAt = 0
    this.viaRelay = null
    this.timeOffset = 0
    this.turnRetryDone = false
    this.bot = null // 人机（虚拟客人），只有房主会有
    this.botBrain = null // 当前对局模块提供的人机 AI

    this.offNet = net.onEvent((type, a, b) => this.handleNet(type, a, b))
    this.offs = ACTION_NAMES.map((name) => net.on(name, (data, context) => this.handleAction(name, data, context)))
    this.pingTimer = setInterval(() => this.pingOnce(), 3000)
    this.strategyTimer = setInterval(() => this.tickStrategy(), 3000)
    this.turnTimer = setInterval(() => this.tickTurn(), 60000)
    this.choosing = false
    this.starting = false
    if (!net.local) this.syncServerTime()
  }

  /** TURN 凭证该续期时提前续期，并把新凭证（含过期时间）发给对端 */
  async tickTurn() {
    if (LOOPBACK_PREVIEW || !this.otherId || this.bot) return
    try {
      const servers = await maybeRenewTurn(this.net.room)
      if (servers && servers.length) {
        const expiresAt = getTurnExpiry()
        this.net.send('turnshare', {
          servers: servers.map((server) => ({urls: server.urls, username: server.username, credential: server.credential})),
          expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0
        })
      }
    } catch {
      /* 续期失败就等下一轮 */
    }
  }

  /* ---------- 创建 / 加入 ---------- */

  static async practice(game, level = 'normal') {
    if (!GAMES[game]?.hasBot) throw new Error('这款游戏需要两人游玩')
    const {practiceRoom} = await import('./practice.js')
    const s = await Session.host({game, local: practiceRoom()})
    s.addBot({level})
    return s
  }

  static async host({game, roomId, identity, strategy, local}) {
    const savedGame = roomId && store.hostRoomGame(roomId)
    const savedProgress = roomId && store.hostRoomProgress(roomId)
    const net = local || await NetRoom.open({mode: 'host', baseCode: randomCode(), roomId, identity, strategy})
    const session = new Session(net, {pinnedStrategy: strategy})
    await session.publishProfile()
    const restored = net.roomState.get()
    const gameId = [game, savedGame, restored?.game].find(isGameId) || 'gomoku'
    let progress = (gameId === savedGame && savedProgress) ||
      (restored?.v === 1 && restored.game === gameId ? restored : null)
    const shelf = savedProgress?.shelf || {}
    if (progress?.finished || progress?.cleared || progress?.settled) {
      progress = resume({...progress, game: gameId, winner: progress.cleared ? 'team-win' : '',
        phase: progress.finished ? 'matchEnd' : 'roundEnd'})
    }
    progress = progress || shelf[gameId]
    if (roomId) await net.gameState.set(null)
    await net.roomState.set({
      v: 1, cabin: 3, ticket: Date.now(), shelf, recent: progress?.recent || null,
      phase: 'lobby',
      game: gameId,
      coopLevel: progress?.coopLevel || 0,
      variant: progress?.variant ?? preferences(gameId),
      contentVersion: 2,
      round: progress?.round || 1,
      scores: progress?.scores || {host: 0, guest: 0},
      hostId: net.selfId,
      guestId: null,
      first: progress?.first || 'host',
      startedAt: 0,
      countdownMs: COUNTDOWN_MS,
      winner: null,
      note: '',
      endedAt: 0,
      matchTarget: target(gameId, progress?.variant ?? preferences(gameId))
    })
    return session
  }

  static async join({roomId, identity, strategy}) {
    if (!roomId || !roomId.includes('~')) {
      throw new Error('邀请链接不完整（缺少房主标识），请让房主重新复制完整链接')
    }
    const net = await NetRoom.open({mode: 'guest', roomId, identity, strategy})
    const session = new Session(net, {pinnedStrategy: strategy})
    await session.publishProfile()
    return session
  }

  async publishProfile() {
    const name = (store.get('name') || '').trim() || '玩家'
    await this.net.profile.set({name, avatar: store.get('avatar') || '🦊', contentVersion: 2, cabin: 3, ready: false})
  }

  /* ---------- 派生数据 ---------- */

  get state() {
    return this.net.roomState.get()
  }

  get gameState() {
    return this.net.gameState.get()
  }

  get hostId() {
    if (this.isHost) return this.selfId
    const st = this.state
    if (st?.hostId) return st.hostId
    for (const [id, info] of Object.entries(this.net.users || {})) {
      if (info.roles?.includes('admin')) return id
    }
    return null
  }

  /** 对方的 userId（房主视角=客人，客人视角=房主）；房间里只有人机时就是人机 */
  get otherId() {
    const ids = new Set([this.selfId, ...Object.keys(this.net.users || {})])
    const hostId = this.hostId
    for (const id of ids) if (id !== this.selfId && id !== hostId) return id
    for (const id of ids) if (id !== this.selfId) return id
    return this.bot?.id || null
  }

  /** 房间里有没有真实的对端（不含人机） */
  hasRealPeer() {
    return Object.keys(this.net.users || {}).some((id) => id !== this.selfId)
  }

  players() {
    const profiles = this.net.profile.getAll() || {}
    const users = this.net.users || {}
    const hostId = this.hostId
    const ids = new Set([this.selfId, ...Object.keys(profiles), ...Object.keys(users)])
    const list = [...ids].map((id) => {
      const profile = profiles[id] || {}
      return {
        id,
        name: profile.name || '玩家',
        avatar: profile.avatar || '🙂',
        ready: Boolean(profile.ready),
        isHost: id === hostId,
        isSelf: id === this.selfId,
        online: id === this.selfId || Boolean(users[id])
      }
    })
    if (this.bot) {
      list.push({
        id: this.bot.id,
        name: BOT_PROFILE.name,
        avatar: BOT_PROFILE.avatar,
        ready: true,
        isHost: false,
        isSelf: false,
        online: true,
        isBot: true,
        level: this.bot.level
      })
    }
    return list
  }

  /* ---------- 人机（虚拟客人） ---------- */

  /** 房主添加人机：占客人座位、自动准备；真实朋友进来时会自动让位 */
  addBot({level = 'normal'} = {}) {
    if (!this.isHost || !GAMES[this.state?.game]?.hasBot) return false
    if (this.bot) return true
    if (this.hasRealPeer()) {
      toast('房间里已经有人了，不能再加人机')
      return false
    }
    const id = createBotId()
    this.bot = {id, level: BOT_LEVELS.some((item) => item.id === level) ? level : 'normal', store: createBotStore(id)}
    this.status = this.computeStatus()
    audio.play('join')
    this.emit()
    return true
  }

  removeBot({silent = false} = {}) {
    if (!this.bot) return false
    this.bot.store.clear()
    this.bot = null
    this.botBrain = null
    const st = this.state
    if (this.isHost && st && st.phase !== 'lobby') this.resetToLobby(silent ? '' : '人机已离开，本局结束')
    this.status = this.computeStatus()
    this.emit()
    return true
  }

  setBotLevel(level) {
    if (!this.bot || !BOT_LEVELS.some((item) => item.id === level)) return
    this.bot.level = level
    this.emit()
  }

  /** 人机发动作：走和真实对端一样的入口（游戏模块按 roleOf(from) 处理） */
  botSend(name, data) {
    if (!this.bot) return
    this.handleAction(name, data, {userId: this.bot.id})
  }

  /** 人机写自己的「用户状态」（球拍位置等） */
  botUserStateSet(namespace, value) {
    this.bot?.store.set(namespace, value)
  }

  /** 发动作；房间里只有人机时直接交给人机，不走网络 */
  async send(name, data, options) {
    const bot = this.bot
    if (bot) {
      const target = options?.target
      if (!target || target === bot.id) this.botBrain?.onAction?.(name, data)
      return true
    }
    return this.net.send(name, data, options)
  }

  /** 每个玩家只能写自己槽位的状态；有人机时把它那份也并进来（本地，不走网络） */
  makeUserState(namespace, initialValue, config) {
    const real = this.net.room.makeUserState(namespace, initialValue, config)
    const bot = this.bot
    if (!bot) return real
    const offs = []
    return {
      get: (id) => (id === bot.id ? bot.store.get(namespace) : real.get(id)),
      getAll: () => ({...real.getAll(), [bot.id]: bot.store.get(namespace)}),
      set: (value) => real.set(value),
      onChange: (fn) => {
        offs.push(real.onChange(fn))
        offs.push(bot.store.onChange((value, meta) => fn(value, meta)))
        return () => {
          for (const off of offs) off()
          offs.length = 0
        }
      },
      clear: () => real.clear()
    }
  }

  /** 以房主时钟为准的当前时间（客人用它对齐倒计时） */
  now() {
    return Date.now() + this.skew
  }

  isLive() {
    const st = this.state
    if (!st) return false
    if (st.phase === 'playing') return true
    if (st.phase === 'countdown') return this.now() >= st.startedAt
    return false
  }

  /* ---------- 订阅 ---------- */

  on(fn) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  emit() {
    for (const fn of [...this.listeners]) fn(this)
  }

  /* ---------- 网络事件 ---------- */

  handleNet(type, a, b) {
    switch (type) {
      case 'room':
        this.onRoomState(a)
        break
      case 'game':
        this.gameInstance?.onState?.(a, b?.prev ?? null)
        this.emit()
        break
      case 'profile':
        this.emit()
        break
      case 'userjoin':
        this.onUserJoin(a)
        break
      case 'userleave':
        this.onUserLeave(a)
        break
      case 'error':
        this.onError(a)
        break
    }
  }

  onRoomState(next) {
    const prev = this.lastRoom
    if (!next) {
      this.emit()
      return
    }
    this.lastRoom = next
    if (this.isHost && !this.net.local && next.v === 1 && isGameId(next.game)) {
      store.rememberHostRoom(this.net.roomId, next.game, next)
    }
    if (!this.isHost && next.phase === 'countdown' && next.countdownMs) {
      this.skew = next.startedAt - Date.now() - next.countdownMs
    }
    if (!this.isHost && prev && (prev.game !== next.game || prev.round !== next.round || prev.ticket !== next.ticket ||
        (next.phase === 'lobby' && prev.phase === 'matchEnd'))) {
      // 换游戏或新的一局：客人需要重新准备
      const mine = this.net.profile.get()
      if (mine?.ready && next.phase === 'lobby') this.net.profile.set((p) => ({...p, ready: false}))
    }
    if (prev && prev.phase !== next.phase) this.gameInstance?.onPhase?.(next.phase, next)
    this.status = this.computeStatus()
    this.emit()
  }

  computeStatus() {
    if (this.error) return 'error'
    if (!this.otherId) return 'searching'
    if (!this.state) return 'syncing'
    return 'connected'
  }

  /** 进入房间后过了多久（毫秒） */
  get elapsed() {
    return Date.now() - this.joinedAt
  }

  get needsJoinRetry() {
    return !this.isHost && !this.switching && !this.net.isNegotiating && !this.otherId && this.elapsed > 15000 && !this.strategyChanges
  }

  /** 房主把房间与对局状态再广播一次：给后加入、或第一次同步没赶上的客人 */
  async republish() {
    if (!this.isHost) return
    const st = this.state || this.lastRoom
    if (st) await this.net.roomState.set({...st})
    const game = this.net.gameState.get()
    if (game) await this.net.gameState.set({...game})
  }

  /** 看和某个对端的连接是直连还是走了 TURN 中继（用于连接条提示） */
  async detectRelay(peerId) {
    try {
      const info = this.net.peers?.[peerId]
      const pc = info?.connection
      if (!pc || typeof pc.getStats !== 'function') return
      const stats = await pc.getStats()
      let relay = false
      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && report.state === 'succeeded') {
          const local = stats.get(report.localCandidateId)
          if (local && local.candidateType === 'relay') relay = true
        }
      })
      if (this.viaRelay !== relay) {
        this.viaRelay = relay
        this.emit()
      }
    } catch {
      /* 拿不到统计信息就不显示 */
    }
  }

  /* ---------- 信令策略轮换 ---------- */

  /**
   * 当前时间片该用哪种信令策略。两端都按各自的时钟算同一个时间片，
   * 所以即使房主和客人不是同时进房间，也会在同一个时间片里用同一种中继。
   * 时钟用服务器时间校准过，避免两台设备系统时间差太多导致永远对不上。
   */
  strategySlot() {
    const slot = Math.floor((Date.now() + this.timeOffset) / STRATEGY_SLOT_MS)
    return STRATEGIES[((slot % STRATEGIES.length) + STRATEGIES.length) % STRATEGIES.length]
  }

  /** 用服务器时间校准本地时钟（只影响信令轮换的时间片计算） */
  async syncServerTime() {
    try {
      const res = await fetch(location.origin + location.pathname, {method: 'HEAD', cache: 'no-store'})
      const header = res.headers.get('date')
      if (!header) return
      const server = new Date(header).getTime()
      if (Number.isFinite(server)) this.timeOffset = server - Date.now()
    } catch {
      /* 拿不到就按本地时钟 */
    }
  }

  /** 还没连上对端时，每隔一个时间片换一种公共中继再试 */
  tickStrategy() {
    if (this.pinnedStrategy || this.switching || this.error || this.net.isNegotiating || this.bot) return
    const st = this.state
    if (st && !this.hostLeft && (st.phase === 'countdown' || st.phase === 'playing')) return

    const hasPeer = Boolean(this.otherId)
    if (hasPeer) {
      if (!this.peerSince) this.peerSince = Date.now()
      // 已连上但迟迟拿不到房间状态：主动向房主要一次
      if (!st) this.net.send('resync', {})
      // 刚有人连上/断开：给握手和状态同步留出时间，不要马上换策略
      if (Date.now() - this.lastPeerAt < 20000) return
      // 连上了却一直同步不到（对端可能已经换走）：超过 10 秒就换一种再试
      if (st || Date.now() - this.peerSince < 10000) return
    } else {
      this.peerSince = 0
    }

    const next = this.strategySlot()
    if (next !== this.net.strategy) this.switchStrategy(next)
  }

  async switchStrategy(next, options = {}) {
    if (this.switching) return
    if (next === this.net.strategy && !options.force) return
    this.switching = true
    // 切换前先把权威状态记下来：换到新房间后里面是空的，必须由房主重新写回去
    const roomBefore = this.state || this.lastRoom
    const gameBefore = this.net.gameState.get()
    try {
      const changed = await this.net.switchStrategy(next, options)
      if (!changed) return
      this.strategyChanges += 1
      this.peerSince = 0
      this.latency = null
      await this.publishProfile()
      if (this.isHost) {
        if (roomBefore) await this.net.roomState.set({...roomBefore})
        if (gameBefore) await this.net.gameState.set({...gameBefore})
      }
      this.status = this.computeStatus()
      this.emit()
    } catch (error) {
      console.warn('切换信令策略失败', error)
    } finally {
      this.switching = false
    }
  }

  onUserJoin(context) {
    const userId = context?.userId
    this.lastPeerAt = Date.now()
    if (this.isHost && this.bot && userId && userId !== this.selfId) {
      // 真人进来了：人机让位
      this.removeBot({silent: true})
      toast('真人加入了房间，人机已让位')
    }
    if (userId && userId !== this.selfId) {
      this.hostLeft = false
      this.resyncAsked = false
      if (this.error?.code === 'peer-connect-failed' || this.error?.code === 'relay-failed') this.error = null
      audio.play('join')
      // 连上之后看一下这条连接是直连还是走了 TURN 中继
      const peerId = context?.peerId
      if (peerId) setTimeout(() => this.detectRelay(peerId), 2500)
    }
    if (this.isHost) {
      const st = this.state
      if (st && (st.phase === 'countdown' || st.phase === 'playing')) {
        this.resetToLobby('对方重新加入了房间，本局已重置')
      } else if (st && st.guestId !== userId) {
        this.net.roomState.set((p) => ({...p, guestId: userId}))
      }
      // 对方刚连上：把房间和对局状态再发一遍，避免第一次同步没赶上
      this.republish().catch(() => {})
    }
    this.status = this.computeStatus()
    this.emit()
  }

  onUserLeave(context) {
    const userId = context?.userId
    if (!userId || userId === this.selfId) return
    this.lastPeerAt = Date.now()
    this.peerSince = 0
    this.viaRelay = null
    audio.play('leave')
    if (this.isHost) {
      const st = this.state
      if (st && st.phase !== 'lobby') this.resetToLobby('对方离开了房间，本局已结束')
      else {
        if (st) this.net.roomState.set(p => ({...p, votes: null, ticket: p.ticket + 1}))
        toast('对方离开了房间')
      }
    } else if (!this.hostId || userId === this.hostId) {
      this.hostLeft = true
    } else {
      toast('对方离开了房间')
    }
    this.status = this.computeStatus()
    this.emit()
  }

  onError(error) {
    const code = error?.code
    let text = ERROR_TEXT[code] || `连接出错：${error?.message || '未知错误'}`
    // 这些是单次连接尝试的失败，不影响已有连接：只提示，不拆房间
    if (code === 'peer-error' || code === 'handshake-failed' || code === 'decrypt-failed') {
      toast(text, 'bad')
      return
    }
    if (code === 'relay-failed' && (this.net.isNegotiating || this.otherId || this.bot)) return
    if (code === 'relay-failed' && !this.pinnedStrategy) {
      // 这一种公共中继全都连不上：不等时间片，立刻换下一种
      const index = STRATEGIES.indexOf(this.net.strategy)
      const next = STRATEGIES[(index + 1) % STRATEGIES.length]
      this.switchStrategy(next)
      return
    }
    const st = this.state
    const inRound = Boolean(st && (st.phase === 'countdown' || st.phase === 'playing'))
    if (code === 'peer-connect-failed') {
      // 对局进行中或已经连上对端：不要拆房间、不要整页报错，交给断开/重连逻辑处理
      if (inRound || this.otherId) {
        toast('与对方的连接不太稳定，正在尝试恢复…', 'bad')
        return
      }
      if (!LOOPBACK_PREVIEW && !this.turnRetryDone) {
        // 还没连上任何人：如果之前没取到 TURN 凭证，立刻重取一次，带着中继重新进房间
        this.turnRetryDone = true
        const turn = getTurnStatus()
        if (turn.configured && !turn.ready) {
          refreshTurnConfig()
            .then((servers) => {
              if (this.hasRealPeer()) return
              if (servers.length) {
                this.error = null
                this.switchStrategy(this.net.strategy, {force: true})
              } else {
                this.error = {code, text: `${text}（TURN 中继也没取到凭证，无法兜底）`}
                this.status = 'error'
                this.emit()
              }
            })
            .catch(() => {
              if (this.hasRealPeer()) return
              this.error = {code, text}
              this.status = 'error'
              this.emit()
            })
          return
        }
      }
      // 单个 ICE 候选失败时，其他已经发起的中继握手仍然可能成功。
      // 等待页提供重试，信令轮换继续寻找对方。
      if (!this.pinnedStrategy) {
        this.emit()
        return
      }
    }
    this.error = {code: code || 'unknown', text}
    this.status = 'error'
    this.emit()
  }

  handleAction(name, data, context) {
    const from = context?.userId
    if (name === 'tablepick') {
      if (this.isHost && from && from === this.otherId && Number.isSafeInteger(data?.ticket)) {
        this.choose(data.game, 'guest', data.ticket)
      }
      return
    }
    if (name === 'rematch') {
      this.onRematch(data, from)
      return
    }
    if (name === 'swapfirst') {
      this.onSwapFirst(data, from)
      return
    }
    if (name === 'emote' || name === 'chat') {
      for (const fn of [...this.listeners]) fn(this, {type: name, data, from})
      return
    }
    if (name === 'turnshare') {
      applyTurnServers(data?.servers, this.net.room, Number(data?.expiresAt) || 0)
      return
    }
    if (name === 'notice') {
      if (data?.text) toast(data.text)
      return
    }
    if (name === 'resync') {
      this.republish().catch(() => {})
      return
    }
    this.gameInstance?.onAction?.(name, data, from)
  }

  onRematch(data) {
    if (data?.type === 'req') {
      if (this.isHost) {
        this.pendingRematch = true
        audio.play('ready')
        this.emit()
      } else {
        toast('只有房主可以开始新的一局')
      }
    } else if (data?.type === 'res' && !this.isHost) {
      toast(data.ok ? '房主同意了，再来一局！' : '房主暂时不想再来一局', data.ok ? 'good' : '')
    }
  }

  /* ---------- 交换先后手：一人提出，双方同意 ---------- */

  /** 当前谁先手（默认房主） */
  get firstMover() {
    return this.state?.first === 'guest' ? 'guest' : 'host'
  }

  /** 这款游戏有先后手吗？现在能不能交换（只在准备阶段）？ */
  canSwapFirst() {
    const st = this.state
    return Boolean(st && st.phase === 'lobby' && GAMES[st.game]?.hasFirstMover)
  }

  /** 发起交换请求；对方同意后由房主统一执行 */
  requestSwapFirst() {
    if (!this.canSwapFirst()) return
    audio.play('click')
    if (this.bot) {
      // 人机不用问，直接同意
      setTimeout(() => this.applySwapFirst('人机同意了，已交换先后手'), 350)
      return
    }
    this.net.send('swapfirst', {type: 'req'})
    toast('已发送交换请求，等对方同意')
  }

  onSwapFirst(data) {
    if (data?.type === 'req') {
      confirmDialog('交换先后手', '对方想交换先后手，同意吗？', {okLabel: '同意', cancelLabel: '拒绝'}).then((ok) => {
        if (!ok) {
          this.net.send('swapfirst', {type: 'res', ok: false})
          return
        }
        // 房主这边直接执行；客人回一个同意，由房主执行
        if (this.isHost) this.applySwapFirst()
        this.net.send('swapfirst', {type: 'res', ok: true})
      })
    } else if (data?.type === 'res') {
      if (!data.ok) {
        toast('对方拒绝了交换先后手', 'bad')
        return
      }
      if (this.isHost) this.applySwapFirst()
      else toast('对方同意了，已交换先后手', 'good')
    }
  }

  applySwapFirst(message = '已交换先后手') {
    if (!this.isHost || !this.canSwapFirst()) return
    const next = this.firstMover === 'guest' ? 'host' : 'guest'
    this.net.roomState.set((p) => ({...p, first: next, ticket: p.ticket + 1, votes: null}))
    toast(message, 'good')
    audio.play('ready')
  }

  /* ---------- 房主操作 ---------- */

  async setReady(ready) {
    await this.net.profile.set((p) => ({...p, ready: Boolean(ready), readyFor: this.state?.ticket}))
    audio.play(ready ? 'ready' : 'click')
  }

  // 旧客户端没有版本标记。开始前取双方共同支持的内容，局中不因掉线改变地图。
  get contentVersion() {
    if (this.bot) return 2
    if (!this.isHost) return this.state?.contentVersion === 2 ? 2 : 1
    if (!this.otherId) return 2
    return this.net.profile.getAll?.()?.[this.otherId]?.contentVersion === 2 ? 2 : 1
  }

  get features() {
    if (this.bot) return 3
    if (!this.isHost) return this.state?.cabin === 3 ? 3 : 0
    return !this.otherId || this.net.profile.getAll?.()?.[this.otherId]?.cabin === 3 ? 3 : 0
  }

  // 用本轮票号隔离迟到的请求。换游戏时双方都能提议，房主独自等人时可直接选。
  async choose(game, role = 'host', ticket = this.state?.ticket) {
    const st = this.state
    if (!st || !this.features || this.choosing || ticket !== st.ticket ||
        (!resultPhase(st) && st.phase !== 'lobby') || (game !== null && !isGameId(game))) return
    if (!this.isHost) return this.net.send('tablepick', {game, ticket})
    if (role === 'guest' && (!this.hasRealPeer() || this.bot)) return
    if (this.net.local && game && !GAMES[game].hasBot) return
    const votes = {...st.votes, [role]: game}
    if (game && (!this.hasRealPeer() || this.bot || (votes.host === game && votes.guest === game))) {
      this.choosing = true
      try {
        if (game === st.game && resultPhase(st)) {
          await this.confirmRematch()
          if (this.otherId) await this.start(true)
        } else if (game !== st.game) {
          await this.changeGame(game)
        }
      } finally {
        this.choosing = false
      }
      return
    }
    await this.net.roomState.set(p => p.ticket === ticket ? {...p, votes} : p)
  }

  async setVariant(variant) {
    const st = this.state
    if (!this.isHost || st?.phase !== 'lobby' || this.contentVersion < 2 ||
        !GAMES[st.game].options?.[variant] || !Number.isInteger(variant) || variant === st.variant ||
        (!this.features && ['airhockey', 'drawguess'].includes(st.game))) return
    await this.net.roomState.set(p => ({...p, variant, matchTarget: target(p.game, variant), votes: null, ticket: p.ticket + 1}))
  }

  canStart() {
    const st = this.state
    if (!this.isHost || !st || st.phase !== 'lobby') return false
    const other = this.players().find((p) => !p.isSelf)
    return Boolean(other && other.online && other.ready && (!this.features || this.bot ||
      this.net.profile.getAll()?.[other.id]?.readyFor === st.ticket))
  }

  async start(agreed = false) {
    if (this.starting || !this.isHost || this.state?.phase !== 'lobby' || (!agreed && !this.canStart())) return false
    this.starting = true
    try {
      return await this.startRound()
    } finally {
      this.starting = false
    }
  }

  async startRound() {
    const st = this.state
    const mod = await this.loadGame(st.game)
    if (this.state?.ticket !== st.ticket || !this.otherId) return false
    const features = this.features
    const variant = this.contentVersion === 2 && (features || !['airhockey','drawguess'].includes(st.game))
      ? st.variant || 0 : 0
    // 上一局的对局模块可能还挂着（结算、准备阶段都没拆）：先拆掉，
    // 免得它收到新一局的状态（换游戏时字段对不上会直接报错）
    this.unmountGame()
    const startedAt = Date.now() + COUNTDOWN_MS
    await this.net.gameState.set(null)
    await this.net.roomState.set((p) => ({
      ...p,
      contentVersion: this.contentVersion,
      variant, features, matchTarget: target(st.game, variant), votes: null, ticket: p.ticket + 1,
      coopLevel: this.contentVersion === 2 ? p.coopLevel || 0 : (p.coopLevel || 0) % 3,
      phase: 'countdown',
      startedAt,
      countdownMs: COUNTDOWN_MS,
      winner: null,
      note: '',
      endedAt: 0,
      guestId: this.otherId
    }))
    await this.net.gameState.set(mod.createInitial(this.makeCtx()))
    clearTimeout(this.countdownTimer)
    this.countdownTimer = setTimeout(() => {
      const cur = this.state
      if (cur && cur.phase === 'countdown' && cur.startedAt === startedAt) {
        this.net.roomState.set((p) => ({...p, phase: 'playing'}))
      }
    }, COUNTDOWN_MS + 80)
    return true
  }

  /** 房主在准备阶段换游戏 */
  async changeGame(gameId) {
    if (!this.isHost || !isGameId(gameId)) return
    const st = this.state
    if (!st || (st.phase !== 'lobby' && !resultPhase(st)) || st.game === gameId) return
    if (this.bot && !GAMES[gameId].hasBot) {
      if (this.net.local) return
      this.removeBot({silent: true})
    }
    const shelf = {...st.shelf, [st.game]: resume(st)}
    const saved = shelf[gameId] || {round: 1, scores: {host: 0, guest: 0}, first: 'host',
      coopLevel: 0, variant: preferences(gameId), recent: null}
    await this.net.gameState.set(null)
    await this.net.roomState.set(p => ({
      ...p, ...saved, game: gameId, shelf, votes: null, ticket: p.ticket + 1,
      contentVersion: this.contentVersion, phase: 'lobby', winner: null, note: '',
      startedAt: 0, endedAt: 0, matchTarget: target(gameId, saved.variant)
    }))
    audio.play('click')
  }

  /** 房主结束本局（由游戏模块调用）。winner: 'host' | 'guest' | 'draw' */
  async endRound(winner, note = '') {
    if (!this.isHost) return
    const st = this.state
    if (!st || (st.phase !== 'playing' && st.phase !== 'countdown')) return
    if (GAMES[st.game]?.cooperative || (st.game === 'drawguess' && st.features === 3 && st.variant === 1)) {
      if (!['team-win', 'team-loss'].includes(winner)) return
      await this.net.roomState.set(p => ({...p, phase:'roundEnd', winner, note, endedAt:Date.now()}))
      return
    }
    const scores = {host: st.scores.host, guest: st.scores.guest}
    if (winner === 'host' || winner === 'guest') scores[winner] += 1
    const target = st.matchTarget || 2
    const phase = winner !== 'draw' && scores[winner] >= target ? 'matchEnd' : 'roundEnd'
    await this.net.roomState.set((p) => ({...p, phase, scores, winner, note, endedAt: Date.now()}))
  }

  async confirmRematch() {
    if (!this.isHost) return
    const st = this.state
    if (!st || !['roundEnd','matchEnd'].includes(st.phase)) return
    this.pendingRematch = false
    await this.net.gameState.set(null)
    await this.net.roomState.set(p => ({
      ...p, ...resume(p), votes: null, ticket: p.ticket + 1, phase: 'lobby', winner: null, note: ''
    }))
  }

  declineRematch() {
    this.pendingRematch = false
    this.net.send('rematch', {type: 'res', ok: false})
    this.emit()
  }

  async resetToLobby(message) {
    if (!this.isHost) return
    await this.net.gameState.set(null)
    await this.net.roomState.set((p) => ({...p, ...resume(p), votes: null, ticket: p.ticket + 1, phase: 'lobby', winner: null, note: '', startedAt: 0}))
    if (message) toast(message, 'bad')
  }

  /* ---------- 客人操作 ---------- */

  requestRematch() {
    audio.play('click')
    return this.net.send('rematch', {type: 'req'})
  }

  /* ---------- 对局模块 ---------- */

  async loadGame(gameId) {
    if (!this.modules.has(gameId)) {
      this.modules.set(gameId, GAMES[gameId].load())
    }
    return this.modules.get(gameId)
  }

  makeCtx() {
    const self = this
    return {
      session: this,
      isHost: this.isHost,
      role: this.isHost ? 'host' : 'guest',
      selfId: this.selfId,
      get hostId() {
        return self.hostId
      },
      get otherId() {
        return self.otherId
      },
      roleOf: (userId) => (userId && userId === self.hostId ? 'host' : 'guest'),
      state: () => self.net.gameState.get(),
      setState: (next) => {
        if (!self.isHost) return Promise.reject(new Error('只有房主可以写入权威状态'))
        return self.net.gameState.set(next)
      },
      send: (name, data, options) => self.send(name, data, options),
      /** 每个玩家只能写自己槽位的状态（棋盘快照、球拍位置等）；有人机时并入人机那份 */
      userState: (namespace, initialValue, config) => self.makeUserState(namespace, initialValue, config),
      /** 房间里有人机时给它用：id / 难度 / 发动作 / 写自己的用户状态 / 登记 AI */
      get bot() {
        return self.bot ? {id: self.bot.id, level: self.bot.level} : null
      },
      botSend: (name, data) => self.botSend(name, data),
      botUserState: (namespace, value) => self.botUserStateSet(namespace, value),
      setBot: (brain) => {
        self.botBrain = brain || null
      },
      endRound: (winner, note) => self.endRound(winner, note),
      live: () => self.isLive(),
      now: () => self.now(),
      room: () => self.state,
      audio,
      fx,
      haptics,
      el,
      toast,
      modal,
      confirmDialog
    }
  }

  async mountGame(container) {
    const st = this.state
    if (!st || this.gameInstance) return
    const mod = await this.loadGame(st.game)
    if (this.gameInstance) return
    this.gameModule = mod
    this.gameInstance = mod.mount(container, this.makeCtx())
    this.gameInstance.onState?.(this.net.gameState.get(), null)
    this.gameInstance.onPhase?.(st.phase, st)
  }

  unmountGame() {
    try {
      this.gameInstance?.destroy?.()
    } catch {
      /* 忽略 */
    }
    this.gameInstance = null
    this.botBrain = null
  }

  /* ---------- 杂项 ---------- */

  async pingOnce() {
    const id = this.otherId
    if (!id) {
      if (this.latency !== null) {
        this.latency = null
        this.emit()
      }
      return
    }
    if (this.bot && id === this.bot.id) {
      // 人机在本地，没有网络延迟
      if (this.latency !== 0) {
        this.latency = 0
        this.emit()
      }
      return
    }
    try {
      const ms = await this.net.ping(id)
      const next = Math.round(ms)
      if (next !== this.latency) {
        this.latency = next
        this.emit()
      }
    } catch {
      /* 忽略 */
    }
  }

  async leave({keepRoom = false} = {}) {
    clearInterval(this.pingTimer)
    clearInterval(this.strategyTimer)
    clearInterval(this.turnTimer)
    clearTimeout(this.countdownTimer)
    this.unmountGame()
    this.bot = null
    this.botBrain = null
    for (const off of this.offs) off()
    this.offNet?.()
    if (this.isHost && this.net.roomId && !keepRoom) store.forgetHostRoom(this.net.roomId)
    await this.net.leave()
  }
}
