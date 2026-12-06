// 本地偏好（昵称、头像、音效、震动、记住自己建过的房间）
const KEY = 'duo-games:v1'
const DEFAULTS = {
  name: '',
  avatar: '🦊',
  sound: true,
  haptics: true,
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
  /** 记住自己是哪些房间的房主（连同当时选的游戏），刷新后能以房主身份回到房间 */
  rememberHostRoom(roomId, game) {
    const s = read()
    s.hostRooms = [{id: roomId, game}, ...s.hostRooms.filter((item) => item.id !== roomId)].slice(0, 12)
    save()
  },
  isHostRoom(roomId) {
    return read().hostRooms.some((item) => item.id === roomId)
  },
  hostRoomGame(roomId) {
    return read().hostRooms.find((item) => item.id === roomId)?.game || null
  },
  forgetHostRoom(roomId) {
    const s = read()
    s.hostRooms = s.hostRooms.filter((item) => item.id !== roomId)
    save()
  }
}

export const AVATARS = ['🦊', '🐼', '🐸', '🐯', '🐙', '🦄', '🐧', '🐨', '🦁', '🐰', '🤖', '👾']
