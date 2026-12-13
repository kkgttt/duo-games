// 本地偏好（昵称、头像、音效、震动、记住自己建过的房间）
const KEY = 'duo-games:v1'
const DEFAULTS = {
  name: '',
  avatar: '🦊',
  sound: true,
  surf: false,
  music: false,
  chime: false,
  fire: false,
  haptics: true,
  reduceMotion: null,
  hostRooms: []
}

let cache = null

function read() {
  if (cache) return cache
  try {
    cache = {...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}')}
  } catch {
    cache = {...DEFAULTS}
  }
  if (!Array.isArray(cache.hostRooms)) cache.hostRooms = []
  cache.hostRooms = cache.hostRooms.map((item) => (typeof item === 'string' ? {id: item, game: null} : item))
  return cache
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    /* 隐私模式下可能写不进去，忽略 */
  }
}

export const store = {
  get(key) {
    return read()[key]
  },
  set(key, value) {
    read()[key] = value
    save()
  },
  /** 保存已经结算的比分和关卡。重新连接时，本局回到准备页。 */
  rememberHostRoom(roomId, game, state) {
    const s = read()
    const previous = s.hostRooms.find((item) => item.id === roomId)
    const progress = state
      ? {round: state.round, scores: state.scores, first: state.first, coopLevel: state.coopLevel || 0, variant: state.variant || 0, checkpoint: state.checkpoint || 0, tideStats:state.tideStats || null,
          shelf: state.shelf || {}, recent: state.recent || null, settled: state.phase === 'roundEnd',
          ticket: state.ticket, empty: Boolean(state.empty), party: state.party || null, lastParty: state.lastParty || null,
          finished: state.phase === 'matchEnd', cleared: state.winner === 'team-win', contentVersion: state.contentVersion}
      : previous?.game === game ? previous.progress : undefined
    if (previous?.game === game && JSON.stringify(previous.progress) === JSON.stringify(progress)) return
    s.hostRooms = [{id: roomId, game, progress}, ...s.hostRooms.filter((item) => item.id !== roomId)].slice(0, 12)
    save()
  },
  isHostRoom(roomId) {
    return read().hostRooms.some((item) => item.id === roomId)
  },
  hostRoomGame(roomId) {
    return read().hostRooms.find((item) => item.id === roomId)?.game || null
  },
  hostRoomProgress(roomId) {
    return read().hostRooms.find((item) => item.id === roomId)?.progress || null
  },
  forgetHostRoom(roomId) {
    const s = read()
    s.hostRooms = s.hostRooms.filter((item) => item.id !== roomId)
    save()
  }
}

export const AVATARS = ['🦊', '🐼', '🐸', '🐯', '🐙', '🦄', '🐧', '🐨', '🦁', '🐰', '🤖', '👾']
