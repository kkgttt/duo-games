import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.location = new URL('https://example.test')
globalThis.window = {addEventListener() {}}
globalThis.document = {getElementById: () => null}
const {Session} = await import('../js/core/room.js')
const {NetRoom} = await import('../js/core/net.js')
const {practiceRoom} = await import('../js/core/practice.js')
const {store} = await import('../js/core/storage.js')
store.set('sound', false)

// 两个真实 Session，共用内存中的房间频道，各自保有独立的个人资料和动作接收器。
// 只替代网络传输，票号、准备、开局、结算和进度都走正式代码。
async function pair(t, game = 'gomoku') {
  const roomId = 'cabin~host'
  const hub = practiceRoom()
  const slots = {host: hub.profile, guest: practiceRoom().profile}
  const inbox = {host: new Map(), guest: new Map()}
  const packets = []
  t.mock.method(Session.prototype, 'syncServerTime', async () => {})
  t.mock.method(NetRoom, 'open', async ({mode}) => {
    const peer = mode === 'host' ? 'guest' : 'host'
    return {
      ...hub, local: false, roomId, selfId: mode, isHost: mode === 'host', users: {[peer]: {}},
      profile: {...slots[mode], getAll: () => ({host: slots.host.get(), guest: slots.guest.get()})},
      on(name, fn) {
        inbox[mode].set(name, fn)
        return () => inbox[mode].delete(name)
      },
      async send(name, data) {
        packets.push({from: mode, name, data})
        inbox[peer].get(name)?.(data, {userId: mode})
        // 远端的动作订阅不会返回处理请求的 Promise，让已排队的状态写入完成。
        await new Promise(resolve => setImmediate(resolve))
        return true
      },
      async leave() {}
    }
  })
  let host = await Session.host({roomId, game})
  t.after(() => host.leave())
  const guest = await Session.join({roomId})
  t.after(() => guest.leave())
  await host.republish()
  async function reloadHost() {
    await host.leave({keepRoom: true})
    // 刷新后没有旧的内存房间快照，必须从持久化进度恢复。
    await hub.roomState.set(null)
    host = await Session.host({roomId})
    return host
  }
  return {host, guest, packets, reloadHost}
}

async function openRound(host, guest) {
  await guest.setReady(true)
  assert.equal(await host.start(), true)
  assert.equal(guest.state.phase, 'countdown')
}

test('双端公布新版能力，准备绑定本次选择，开局锁定快赛规则', async t => {
  const {host, guest} = await pair(t, 'airhockey')
  assert.equal(host.state.cabin, 3)
  assert.equal(host.state.matchTarget, 1)
  await host.setVariant(0)
  assert.equal(guest.state.matchTarget, 2)
  await host.setVariant(1)
  assert.equal(guest.state.matchTarget, 1)
  for (const s of [host, guest]) {
    assert.equal(s.net.profile.get().cabin, 3)
    assert.equal(s.features, 3)
    assert.equal(s.contentVersion, 2)
  }
  assert.equal(await host.start(), false)
  await openRound(host, guest)
  assert.equal(guest.state.features, 3)
  assert.equal(guest.state.variant, 1)
  assert.equal(guest.state.matchTarget, 1)
  await guest.net.profile.set({ready: false})
  await host.setVariant(0)
  assert.equal(host.state.features, 3)
  assert.equal(host.state.variant, 1)
  await host.endRound('guest')
  assert.equal(guest.state.phase, 'matchEnd')
  assert.deepEqual(guest.state.scores, {host: 0, guest: 1})
})

test('2.0 客人能开经典冰球和猜词对战，保留第二版场地，不能启用新版合作规则', async t => {
  const {host, guest} = await pair(t, 'airhockey')
  assert.equal(host.state.variant, 1)
  await guest.net.profile.set({ready: true, contentVersion: 2})
  assert.equal(host.features, 0)
  assert.equal(host.canStart(), true)
  assert.equal(await host.start(), true)
  assert.equal(host.state.features, 0)
  assert.equal(host.state.variant, 0)
  assert.equal(host.state.matchTarget, 2)
  await host.endRound('host')
  assert.equal(host.state.phase, 'roundEnd')
  await host.choose('airhockey')
  assert.equal(host.state.phase, 'roundEnd')
  await host.confirmRematch()
  await host.changeGame('drawguess')
  await openRound(host, guest)
  assert.equal(host.state.variant, 0)
  await host.endRound('guest')
  assert.deepEqual(host.state.scores, {host: 0, guest: 1})
  await host.changeGame('rings')
  await host.setVariant(2)
  await openRound(host, guest)
  assert.equal(host.gameState.variant, 2)
  assert.equal(host.state.features, 0)
})

test('新版客人遇到旧房主，保留原先的重赛请求，不发新版选票', async t => {
  const {host, guest, packets} = await pair(t)
  await host.net.roomState.set(({cabin, ticket, ...legacy}) => ({...legacy, phase: 'roundEnd'}))
  assert.equal(guest.features, 0)
  await guest.choose('rings')
  assert.equal(packets.length, 0)
  await guest.requestRematch()
  assert.deepEqual(packets, [{from: 'guest', name: 'rematch', data: {type: 'req'}}])
  assert.equal(host.pendingRematch, true)
})

test('同房修改玩法清除换游戏意向及旧准备，迟到的旧准备不能开局', async t => {
  const {host, guest} = await pair(t, 'drawguess')
  await guest.choose('rings')
  await guest.setReady(true)
  const old = guest.net.profile.get()
  assert.equal(old.readyFor, host.state.ticket)
  assert.equal(host.canStart(), false) // 换游票仍待处理，旧准备不能触发开局
  assert.equal(host.state.votes.guest, 'rings')
  await guest.setVariant(0)
  await host.setVariant(5)
  await host.setVariant(1)
  assert.equal(host.state.ticket, old.readyFor)
  assert.equal(host.canStart(), false) // 换游票仍待处理，旧准备不能触发开局
  await host.setVariant(0)
  assert.equal(guest.state.variant, 0)
  assert.equal(guest.state.votes, null)
  assert.equal(guest.net.profile.get().ready, false)
  assert.notEqual(guest.state.ticket, old.readyFor)
  await guest.net.profile.set(old)
  assert.equal(host.canStart(), false)
  assert.equal(await host.start(), false)
  await openRound(host, guest)
  assert.equal(host.state.variant, 0)
})

test('双方同意才自动重赛，重复投票只占一个席位，撤销后不触发开局', async t => {
  const {host, guest, packets} = await pair(t)
  await openRound(host, guest)
  await host.endRound('guest')
  const ticket = host.state.ticket
  await guest.choose('gomoku')
  await guest.choose('gomoku')
  assert.deepEqual(packets[0], {from: 'guest', name: 'tablepick', data: {game: 'gomoku', ticket}})
  assert.deepEqual(host.state.votes, {guest: 'gomoku'})
  await guest.choose(null)
  await host.choose('gomoku')
  assert.equal(host.state.phase, 'roundEnd')
  assert.equal(host.state.round, 1)
  await guest.choose('gomoku')
  assert.equal(guest.state.phase, 'countdown')
  assert.equal(guest.state.round, 2)
  assert.deepEqual(guest.state.scores, {host: 0, guest: 1})
  assert.equal(guest.state.votes, null)
  assert.notEqual(guest.state.ticket, ticket)
  await host.endRound('host')
  await host.choose('gomoku')
  await guest.net.send('tablepick', packets[0].data)
  assert.equal(guest.state.phase, 'roundEnd')
  assert.deepEqual(guest.state.votes, {host: 'gomoku'})
  await guest.choose('gomoku')
  assert.equal(guest.state.round, 3)
  assert.equal(guest.state.phase, 'countdown')
})

test('只接受当前客人、本次票号和已注册游戏的意向，不能用缺票请求代替同意', async t => {
  const {host, guest} = await pair(t)
  await openRound(host, guest)
  await host.endRound('draw')
  const {ticket, game} = host.state
  await host.choose(game)
  host.handleAction('tablepick', {ticket, game}, {userId: 'old-guest'})
  for (const data of [null, {game}, {game, ticket: null}, {game, ticket: String(ticket)},
    {game, ticket: ticket - 1}, {game, ticket: ticket + 1}, {ticket, game: 'unknown'}, {ticket}]) {
    await guest.net.send('tablepick', data)
  }
  assert.equal(host.state.phase, 'roundEnd')
  assert.deepEqual(host.state.votes, {host: game})
  await Promise.all([guest.choose(game), guest.choose(game)])
  assert.equal(host.state.phase, 'countdown')
  assert.equal(host.state.round, 2)
  assert.equal(host.state.votes, null)
})

test('双方可以提议换游戏，意见不同先等候，换回时恢复各自的比分、关卡和先手', async t => {
  const {host, guest} = await pair(t)
  const roomId = host.net.roomId
  await host.net.roomState.set(st => ({...st, first: 'guest'}))
  await openRound(host, guest)
  await guest.choose('starbridge')
  assert.equal(host.state.votes, null)
  await host.endRound('host')
  await host.choose('rings')
  await guest.choose('starbridge')
  assert.deepEqual(host.state.votes, {host: 'rings', guest: 'starbridge'})
  assert.equal(host.state.game, 'gomoku')
  await host.choose('starbridge')
  assert.equal(guest.state.phase, 'lobby')
  assert.equal(guest.state.game, 'starbridge')
  assert.equal(guest.state.votes, null)
  assert.equal(guest.gameState, null)
  assert.equal(host.canStart(), false)
  assert.deepEqual(guest.state.scores, {host: 0, guest: 0})
  assert.equal(guest.firstMover, 'host')
  await openRound(host, guest)
  await host.endRound('team-win')
  await host.choose('gomoku')
  await guest.choose('gomoku')
  assert.equal(guest.state.game, 'gomoku')
  assert.equal(guest.firstMover, 'guest')
  assert.deepEqual(guest.state.scores, {host: 1, guest: 0})
  assert.equal(guest.state.round, 2)
  await guest.choose('starbridge')
  await host.choose('starbridge')
  assert.equal(guest.state.coopLevel, 1)
  await openRound(host, guest)
  assert.equal(guest.gameState.level, 1)
  await host.endRound('team-loss')
  await guest.choose('starbridge')
  await host.choose('starbridge')
  assert.equal(guest.gameState.level, 1)
  assert.equal(guest.state.phase, 'countdown')
  assert.equal(host.net.roomId, roomId)
  assert.equal(guest.net.roomId, roomId)
})

test('整场结束后换走再回来，保留上场比分和下一张场地，新一场从零开始', async t => {
  const {host, guest} = await pair(t, 'rings')
  await host.setVariant(1)
  await openRound(host, guest)
  await host.endRound('guest')
  assert.equal(guest.state.phase, 'matchEnd')
  await host.choose('memory')
  await guest.choose('memory')
  await host.setVariant(1)
  await guest.choose('rings')
  await host.choose('rings')
  assert.deepEqual(guest.state.scores, {host: 0, guest: 0})
  assert.deepEqual(guest.state.recent, {host: 0, guest: 1})
  assert.equal(guest.state.round, 1)
  assert.equal(guest.state.variant, 2)
  await openRound(host, guest)
  assert.equal(guest.gameState.variant, 2)
})

test('画册只认共同结果，重赛不会给任何一方累加胜局或推进星桥', async t => {
  const {host, guest} = await pair(t, 'drawguess')
  await openRound(host, guest)
  assert.equal(guest.state.variant, 1)
  await host.endRound('guest')
  assert.equal(guest.state.phase, 'countdown')
  await host.endRound('team-win')
  assert.equal(guest.state.winner, 'team-win')
  await host.choose('drawguess')
  await guest.choose('drawguess')
  assert.equal(host.state.phase, 'countdown')
  assert.equal(host.state.variant, 1)
  assert.equal(host.state.round, 2)
  assert.equal(host.state.coopLevel, 0)
  assert.deepEqual(host.state.scores, {host: 0, guest: 0})
})

test('开局加载期间改变选项，过期的加载结果不能启动上一套玩法', async t => {
  const {host, guest} = await pair(t, 'rings')
  await guest.setReady(true)
  const load = host.loadGame.bind(host)
  let resume
  const gate = new Promise(resolve => { resume = resolve })
  t.mock.method(host, 'loadGame', async id => {
    await gate
    return load(id)
  })
  const pending = host.start()
  assert.equal(await host.start(), false)
  await host.setVariant(2)
  resume()
  assert.equal(await pending, false)
  assert.equal(host.state.phase, 'lobby')
  assert.equal(host.gameState, null)
  await openRound(host, guest)
  assert.equal(guest.gameState.variant, 2)
})

test('本地练习不创建公网房间，单击即可重赛，切换时只允许支持人机的游戏', async t => {
  const open = t.mock.method(NetRoom, 'open', async () => { throw new Error('练习不能请求联机') })
  const s = await Session.practice('starbridge')
  t.after(() => s.leave())
  assert.equal(s.features, 3)
  assert.equal(await s.start(), true)
  await s.endRound('team-win')
  await s.choose('starbridge')
  assert.equal(s.state.phase, 'countdown')
  assert.equal(s.gameState.level, 1)
  await s.endRound('team-loss')
  await s.choose('drawguess')
  assert.equal(s.state.game, 'starbridge')
  await s.choose('rings')
  assert.equal(s.state.game, 'rings')
  assert.equal(s.canStart(), true)
  await assert.rejects(Session.practice('drawguess'))
  assert.equal(open.mock.callCount(), 0)
})

test('平局结算后刷新推进局号和轮换场地，准备页再次刷新不会多推进一次', async t => {
  const {host, guest, reloadHost} = await pair(t, 'rings')
  await host.setVariant(2)
  await openRound(host, guest)
  await host.endRound('draw')
  assert.equal(host.state.phase, 'roundEnd')
  for (let i = 0; i < 2; i++) {
    const restored = await reloadHost()
    assert.equal(restored.state.phase, 'lobby')
    assert.equal(restored.state.game, 'rings')
    assert.equal(restored.state.round, 2)
    assert.equal(restored.state.variant, 0)
    assert.deepEqual(restored.state.scores, {host: 0, guest: 0})
  }
})

test('切回已完赛项目后刷新保留上一场比分，同时保留其他项目的合作进度', async t => {
  const {host, guest, reloadHost} = await pair(t, 'airhockey')
  await openRound(host, guest)
  await host.endRound('host')
  await host.choose('starbridge')
  await guest.choose('starbridge')
  await openRound(host, guest)
  await host.endRound('team-win')
  await host.choose('airhockey')
  await guest.choose('airhockey')
  const restored = await reloadHost()
  assert.equal(restored.state.game, 'airhockey')
  assert.equal(restored.state.matchTarget, 1)
  assert.deepEqual(restored.state.recent, {host: 1, guest: 0})
  assert.deepEqual(restored.state.scores, {host: 0, guest: 0})
  await guest.choose('starbridge')
  await restored.choose('starbridge')
  assert.equal(restored.state.coopLevel, 1)
  assert.equal(restored.state.round, 2)
})
