// 练习只在内存中交换状态。不分配房号、不创建 WebRTC 或连接信令。
export function practiceRoom() {
  const selfId = 'practice'
  const listeners = new Set()
  const users = new Map()
  function channel(initial, event) {
    let value = initial
    const subs = new Set()
    const state = {
      get: () => value,
      getAll: () => ({[selfId]: value}),
      onChange(fn) {
        subs.add(fn)
        return () => subs.delete(fn)
      },
      async set(next) {
        const meta = {userId: selfId, prev: value}
        value = typeof next === 'function' ? next(value) : next
        for (const fn of subs) fn(value, meta)
        if (event) for (const fn of listeners) fn(event, value, meta)
      },
      clear: () => state.set(initial)
    }
    return state
  }
  return {
    local: true, isHost: true, selfId, users: {}, roomId: null,
    profile: channel({}, 'profile'),
    gameState: channel(null, 'game'),
    roomState: channel(null, 'room'),
    room: {
      makeUserState(name, initial) {
        if (!users.has(name)) users.set(name, channel(initial))
        return users.get(name)
      }
    },
    onEvent(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    on: () => () => {},
    send: async () => false,
    async leave() {
      listeners.clear()
      users.clear()
    }
  }
}
