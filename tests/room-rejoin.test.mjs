import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.location = new URL('https://example.test')
globalThis.window = {addEventListener() {}}
globalThis.document = {getElementById: () => null}
const data = new Map([['duo-games:v1', JSON.stringify({sound: false, hostRooms: ['old~host']})]])
Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
  getItem: key => data.get(key) ?? null,
  setItem: (key, value) => data.set(key, value)
}})
const {Session} = await import('../js/core/room.js')
const {NetRoom} = await import('../js/core/net.js')
const {store} = await import('../js/core/storage.js')

function freshNetwork({mode, roomId}) {
  let state = null
  let notify = () => {}
  return {
    roomId, isHost: mode === 'host', selfId: mode, users: {},
    onEvent(fn) {
      notify = fn
      return () => { notify = () => {} }
    },
    on: () => () => {}, profile: {set: async () => {}}, gameState: {set: async () => {}},
    roomState: {
      get: () => state,
      async set(next) {
        const prev = state
        state = typeof next === 'function' ? next(prev) : next
        notify('room', state, {prev})
      }
    },
    leave: async () => {}
  }
}

function useFreshNetwork(t) {
  t.mock.method(NetRoom, 'open', async options => freshNetwork(options))
  t.mock.method(globalThis, 'fetch', async () => ({headers: new Headers()}))
}

test('房主刷新后恢复已结算比分、局数和先手，本局回到准备页', async t => {
  useFreshNetwork(t)
  const roomId = 'score~host'
  const host = await Session.host({roomId, game: 'gomoku'})
  try {
    await host.net.roomState.set(p => ({...p, round: 2, phase: 'playing', scores: {host: 1, guest: 0}, first: 'guest'}))
  } finally { await host.leave({keepRoom: true}) }
  const restored = await Session.host({roomId})
  try {
    assert.deepEqual(restored.state.scores, {host: 1, guest: 0})
    assert.equal(restored.state.round, 2)
    assert.equal(restored.state.first, 'guest')
    assert.equal(restored.state.phase, 'lobby')
    assert.equal(restored.state.guestId, null)
    assert.equal(restored.state.startedAt, 0)
  } finally { await restored.leave() }
  assert.equal(store.hostRoomProgress(roomId), null)
})

test('旧版房间可以恢复，合作关卡会保存，换游戏从第一局开始', async t => {
  useFreshNetwork(t)
  const roomId = 'old~host'
  assert.equal(store.isHostRoom(roomId), true)
  const legacy = await Session.host({roomId})
  try {
    assert.deepEqual(legacy.state.scores, {host: 0, guest: 0})
    await legacy.net.roomState.set(p => ({...p, game: 'starbridge', coopLevel: 2, round: 3}))
  } finally { await legacy.leave({keepRoom: true}) }
  const bridge = await Session.host({roomId})
  try {
    assert.equal(bridge.state.coopLevel, 2)
    assert.equal(bridge.state.game, 'starbridge')
  } finally { await bridge.leave({keepRoom: true}) }
  const switched = await Session.host({roomId, game: 'rings'})
  try {
    assert.equal(switched.state.round, 1)
    assert.equal(switched.state.coopLevel, 0)
  } finally { await switched.leave() }
})

test('只有等待房主的客人自动重试，切换信令时保留当前会话', async t => {
  useFreshNetwork(t)
  const host = await Session.host({roomId: 'retry~host'})
  const guest = await Session.join({roomId: 'retry~host'})
  try {
    host.joinedAt = guest.joinedAt = Date.now() - 20000
    assert.equal(host.needsJoinRetry, false)
    assert.equal(guest.needsJoinRetry, true)
    guest.switching = true
    assert.equal(guest.needsJoinRetry, false)
  } finally {
    await host.leave()
    await guest.leave()
  }
})

test('中继的一次握手失败允许继续连接，房主重新出现后恢复房间', async t => {
  useFreshNetwork(t)
  const guest = await Session.join({roomId: 'relay~host'})
  try {
    guest.onError({code: 'peer-connect-failed'})
    assert.equal(guest.error, null)
    guest.hostLeft = true
    guest.error = {code: 'peer-connect-failed'}
    guest.net.users.host = {roles: ['admin']}
    guest.onUserJoin({userId: 'host'})
    assert.equal(guest.hostLeft, false)
    assert.equal(guest.error, null)
    assert.equal(guest.needsJoinRetry, false)
  } finally { await guest.leave() }
})

test('退出时正在建立的信令连接会关闭', async () => {
  const net = new NetRoom({mode: 'guest'})
  net.room = {leave: async () => {}}
  let started, opened
  const creating = new Promise(resolve => { started = resolve })
  const newRoom = new Promise(resolve => { opened = resolve })
  net.createRoom = () => {
    started()
    return newRoom
  }
  const switching = net.switchStrategy('torrent')
  await creating
  await net.leave()
  let closed = false
  opened({leave: async () => { closed = true }})
  assert.equal(await switching, false)
  assert.equal(closed, true)
})
