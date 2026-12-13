import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.location = new URL('https://example.test')
globalThis.window = {addEventListener() {}}
globalThis.document = {getElementById: () => null}
const {Session} = await import('../js/core/room.js')
const {pairedHands} = await import('../js/core/chat.js')
const {NetRoom, strategyAt} = await import('../js/core/net.js')
const {packTable,tableChannel} = await import('../js/core/townwire.js')
const {practiceRoom} = await import('../js/core/practice.js')
const {store} = await import('../js/core/storage.js')
const {GAME_LIST} = await import('../js/games/registry.js')
const {recoverParty} = await import('../js/core/harbor.js')
store.set('sound', false)

// 各端使用独立资料、监听器和会话，共享与正式房间相同的权威状态接口。
async function table(t, game = null) {
  const hub = practiceRoom()
  const roomId = 'test~host'
  const profiles = {host: {}, guest: {}}
  const listeners = {}
  const requests = []
  const users = {host: {guest: {}}, guest: {host: {}}}
  const wires = {guest: new Map(), host: new Map()}
  const sizes = []
  hub.roomState.onChange(st => sizes.push(Buffer.byteLength(JSON.stringify(packTable(st)))))
  t.mock.method(Session.prototype, 'syncServerTime', async () => {})
  t.mock.method(NetRoom, 'open', async ({mode}) => ({
    ...hub, roomId, local: false, selfId: mode, isHost: mode === 'host', users: users[mode],
    onEvent(fn) {
      listeners[mode] = fn
      const off = hub.onEvent(fn)
      return () => { delete listeners[mode]; off() }
    },
    profile: {
      get: () => profiles[mode],
      getAll: () => profiles,
      set: async value => {
        profiles[mode] = typeof value === 'function' ? value(profiles[mode]) : value
        for (const notify of Object.values(listeners)) notify('profile', profiles[mode])
      }
    },
    on(name, fn) {
      wires[mode].set(name, fn)
      return () => wires[mode].delete(name)
    },
    async send(name, data) {
      requests.push({name, data})
      wires[mode === 'host' ? 'guest' : 'host'].get(name)(data, {userId: mode})
      await new Promise(resolve => setImmediate(resolve))
    },
    leave: async () => {}
  }))
  const s = {host: await Session.host({roomId, empty: !game, game}), guest: await Session.join({roomId}), requests, sizes}
  t.after(async () => {
    await s.guest.leave()
    await s.host.leave()
  })
  s.reload = async () => {
    await s.host.leave({keepRoom: true})
    await hub.roomState.set(null)
    s.host = await Session.host({roomId})
  }
  s.drop = async () => {
    delete users.host.guest
    // 不展示 toast，模拟掉线触发的房主侧重置。
    await s.host.resetToLobby('')
  }
  s.reconnect = async () => {
    users.host.guest = {}
    await s.host.republish()
  }
  return s
}

async function review({host, guest}, first = 'starbridge', second = 'rings') {
  await guest.gather('join')
  await host.gather('join')
  await host.gather('pick', first)
  await guest.gather('pick', second)
  assert.equal(host.state.party.stage, 'review')
}

async function approve({host, guest}, action = 'confirm') {
  await host.gather(action)
  await guest.gather(action)
  assert.equal(host.state.party.stage, 'active')
  assert.equal(guest.state.phase, 'lobby')
}

async function play({host, guest}) {
  await guest.setReady(true)
  assert.equal(await host.start(), true)
  assert.equal(guest.state.phase, 'countdown')
  assert.equal(guest.state.harbor, true)
  assert.equal(guest.gameState.t, guest.state.game)
}

test('空桌不可准备、调先后手或添加人机，双方同意五子棋后解锁原有流程', async t => {
  const s = await table(t)
  const {host, guest} = s
  assert.equal(host.harbor, true)
  assert.equal(guest.harbor, true)
  assert.equal(host.state.empty, true)
  assert.equal(host.canSwapFirst(), false)
  assert.equal(host.addBot(), false)
  await guest.setReady(true)
  assert.equal(guest.net.profile.get().ready, false)
  assert.equal(await host.start(true), false)
  await guest.choose('gomoku')
  assert.ok(host.state.empty)
  assert.equal(host.state.votes.guest, 'gomoku')
  await host.choose('gomoku')
  assert.equal(host.state.empty, false)
  assert.equal(host.canSwapFirst(), true)
  assert.equal(host.state.votes, null)
  await play(s)
})

test('空桌等待时可直接挑选游戏，刷新不把空桌误开成五子棋', async t => {
  const s = await table(t)
  await s.drop()
  await s.reload()
  assert.equal(s.host.harbor, false)
  assert.ok(s.host.state.empty)
  await s.host.choose('rings')
  assert.equal(s.host.state.empty, false)
  assert.equal(s.host.state.game, 'rings')
  assert.equal(s.host.state.shelf.gomoku, undefined)
  await s.reconnect()
  await play(s)
})

test('空桌提议不同款、撤回和乱序到达，双方都同意才确定', async t => {
  const {host, guest, requests} = await table(t)
  await guest.choose('airhockey')
  await host.choose('memory')
  assert.ok(host.state.empty)
  await guest.choose(null)
  assert.equal(host.state.votes.guest, null)
  await guest.net.send('tablepick', requests[0].data)
  assert.equal(host.state.votes.guest, null)
  await guest.choose('memory')
  assert.equal(host.state.game, 'memory')
  await guest.net.send('tablepick', requests[0].data)
  assert.equal(host.state.votes, null)
})

test('三局小聚独立计分，记录团队、平局与胜负，回原桌继续上场比分', async t => {
  const s = await table(t, 'gomoku')
  const {host, guest} = s
  await play(s)
  await host.endRound('host')
  await host.confirmRematch()
  const saved = host.state
  // 本例第三局需要竞技胜负，固定抽到抢答，避免随机抽到仅支持合作的游戏。
  const draw = t.mock.method(Math, 'random', () => 0.999)
  await review(s, 'starbridge', 'gomoku')
  draw.mock.restore()
  await approve(s)
  assert.equal(host.state.game, 'starbridge')
  await play(s)
  await host.endRound('host')
  assert.equal(host.state.party.results.length, 0)
  await Promise.all([host.endRound('team-win', '点亮灯塔'), host.endRound('team-win')])
  assert.equal(guest.state.party.stage, 'break')
  assert.equal(guest.state.party.results.length, 1)
  assert.equal(guest.state.party.results[0].note, '点亮灯塔')
  await approve(s, 'next')
  assert.equal(host.state.game, 'gomoku')
  assert.deepEqual(guest.state.scores, {host: 0, guest: 0})
  await play(s)
  await host.endRound('draw')
  await approve(s, 'next')
  assert.equal(guest.state.game, host.state.party.games[2])
  if (host.state.game === 'drawguess') await host.setVariant(0)
  await play(s)
  await host.endRound('guest')
  const {party} = guest.state
  assert.equal(party.stage, 'done')
  assert.deepEqual(party.results.map(x => x.winner), ['team-win','draw','guest'])
  assert.deepEqual(party.results.map(x => x.game), party.games)
  assert.equal(new Set(party.games).size, 3)
  await guest.gather('close')
  assert.equal(host.state.phase, 'lobby')
  assert.equal(host.state.party, null)
  assert.deepEqual(guest.state.lastParty.results, party.results)
  for (const key of ['round','first','game','scores','variant','coopLevel']) assert.deepEqual(host.state[key], saved[key])
  await play(s)
})

test('三局按座位顺序挑不同的游戏，重掷清票，重复及过期指令不能越阶段', async t => {
  const s = await table(t)
  const {host, guest, requests} = s
  await guest.gather('join')
  await guest.gather('join')
  assert.equal(host.state.party.stage, 'offer')
  await guest.gather('cancel')
  assert.equal(host.state.party, null)
  await guest.net.send('gather', requests[0].data)
  assert.equal(host.state.party, null)
  await Promise.all([host.gather('join'), guest.gather('join')])
  assert.equal(host.state.party.stage, 'pick')
  await guest.gather('pick', 'rings')
  await host.gather('pick', 'unknown')
  assert.deepEqual(guest.state.party.games, [])
  await host.gather('pick', 'gomoku')
  await host.gather('pick', 'reversi')
  await guest.gather('pick', 'gomoku')
  await guest.gather('pick', ['rings'])
  assert.deepEqual(host.state.party.games, ['gomoku'])
  await guest.gather('pick', 'memory')
  const old = host.state.party.games[2]
  await guest.gather('confirm')
  const stale = requests[requests.length - 1].data
  await host.gather('roll')
  assert.notEqual(guest.state.party.games[2], old)
  assert.equal(new Set(guest.state.party.games).size, 3)
  assert.deepEqual(guest.state.party.votes, {})
  await host.gather('confirm')
  await guest.net.send('gather', stale)
  await guest.net.send('gather', {action: 'confirm'})
  host.handleAction('gather', {action: 'confirm', ticket: host.state.ticket}, {userId: 'stranger'})
  assert.equal(guest.state.party.stage, 'review')
  await host.gather('cancel')
  await approve(s)
  await play(s)
  await guest.gather('end')
  assert.equal(host.state.party.stage, 'active')
})

test('小聚途中禁止普通换游及重赛，提前结束保留已完成的一局与原空桌', async t => {
  const s = await table(t)
  const {host, guest} = s
  await review(s)
  await host.choose('gomoku')
  await host.changeGame('gomoku')
  assert.equal(host.state.party.stage, 'review')
  await approve(s)
  await play(s)
  await host.endRound('team-loss')
  await host.confirmRematch()
  await guest.choose('starbridge')
  await host.choose('starbridge')
  assert.equal(guest.state.phase, 'roundEnd')
  await approve(s, 'next')
  await guest.gather('end')
  assert.equal(host.state.party.stage, 'done')
  assert.equal(guest.state.party.results.length, 1)
  await host.gather('close')
  assert.equal(host.state.empty, true)
  assert.equal(host.state.lastParty.results[0].winner, 'team-loss')
  await s.reload()
  assert.equal(s.host.state.lastParty.results[0].winner, 'team-loss')
})

test('刷新和客人掉线均不重复推进小聚，清票后从当前未完成游戏重开', async t => {
  const s = await table(t)
  await review(s)
  await s.guest.gather('confirm')
  await s.reload()
  assert.deepEqual(s.host.state.party.votes, {})
  await approve(s)
  await play(s)
  await s.host.endRound('team-win')
  await s.guest.gather('next')
  await s.reload()
  assert.equal(s.host.state.phase, 'lobby')
  assert.equal(s.host.state.party.stage, 'break')
  assert.deepEqual(s.host.state.party.votes, {})
  await approve(s, 'next')
  await play(s)
  await s.drop()
  assert.equal(s.host.state.party.stage, 'active')
  assert.equal(s.host.state.game, 'rings')
  assert.equal(s.host.state.party.results.length, 1)
  await s.reload()
  assert.equal(s.host.state.game, 'rings')
  await s.reconnect()
  await play(s)
  await s.host.endRound('draw')
  assert.equal(s.guest.state.party.results.length, 2)
})

test('3.0 客人加入空桌回退五子棋，维持原有 cabin 和内容版本', async t => {
  const {host, guest} = await table(t)
  await guest.net.profile.set({name: '朋友', cabin: 3, contentVersion: 2, ready: false})
  assert.equal(host.state.game, 'gomoku')
  assert.equal(host.state.empty, false)
  assert.equal(host.harbor, false)
  assert.equal(host.features, 3)
  await host.gather('join')
  assert.equal(guest.state.party, null)
  await guest.setReady(true)
  assert.ok(await host.start())
  assert.equal(guest.state.harbor, false)
  assert.equal(guest.state.features, 3)
  assert.equal(guest.state.contentVersion, 2)
})

test('等待同步个人资料时保留空桌，旧客户端重连时保留已结算的小聚摘要', async t => {
  const s = await table(t)
  const {host, guest} = s
  await guest.net.profile.set({name: '', ready: false})
  assert.ok(host.state.empty)
  await guest.publishProfile()
  await review(s)
  await approve(s)
  await play(s)
  await host.endRound('team-win')
  await s.drop()
  await guest.net.profile.set({name: '旧版客人', contentVersion: 2, ready: true})
  await s.reconnect()
  assert.equal(host.state.empty, false)
  assert.equal(host.state.game, 'gomoku')
  assert.equal(host.state.party, null)
  assert.equal(host.state.lastParty.results[0].game, 'starbridge')
})

test('拒绝损坏的小聚存档，单人练习不能发起小聚', async t => {
  const bot = await Session.practice('rings')
  t.after(() => bot.leave())
  await bot.gather('join')
  assert.equal(bot.state.party, null)
  for (const corrupt of [null, {}, {stage: 'done', origin: null, id: 1, games: ['x'], results: []},
    {stage: 'active', origin: null, id: 2, games: ['rings','rings','dots'], results: []}]) {
    assert.equal(recoverParty(corrupt), null)
  }
})

test('17 款进度与本次、上次小聚均有三局时，房间状态仍小于 8192 字节', async t => {
  const s = await table(t, 'gomoku')
  const {host} = s
  const saved = {first: 'guest', coopLevel: 8, scores: {host: 1, guest: 1}, recent: {host: 2, guest: 1}, round: 23, variant: 1}
  const shelf = {}
  for (const g of GAME_LIST) shelf[g.id] = {...saved,coopLevel:g.chapters ? 5 : 8,variant:g.options ? 1 : 0}
  await host.net.roomState.set(p => ({...p, hostId: 'a'.repeat(128), guestId: 'b'.repeat(128), shelf}))
  for (let k = 0; k < 2; k++) {
    await review(s)
    for (let j = 0; j < 3; j++) {
      await approve(s, j === 0 ? 'confirm' : 'next')
      if (host.state.game === 'drawguess') await host.setVariant(0)
      await play(s)
      const game=GAME_LIST.find(g=>g.id===host.state.game)
      await host.endRound(game.cooperative ? 'team-win' : 'draw', '星'.repeat(72))
      assert.equal(host.state.party.results.length,j+1)
    }
    await host.gather('close')
  }
  assert.ok(Math.max(...s.sizes) < 8192)
})

test('首选线路与十二秒时间片同源，显式指定的信令优先', async t => {
  t.mock.method(Date, 'now', () => 12000)
  for (const ms of [-1, 0, 11999, 12000, 24000, 36000]) {
    assert.ok(['nostr','torrent','mqtt'].includes(strategyAt(ms)))
  }
  assert.equal(strategyAt(0), strategyAt(36000))
  assert.notEqual(strategyAt(11999), strategyAt(12000))
  t.mock.method(NetRoom.prototype, 'createRoom', async () => ({}))
  t.mock.method(NetRoom.prototype, 'attach', () => {})
  t.mock.method(NetRoom.prototype, 'settle', async () => {})
  assert.equal((await NetRoom.open({mode: 'guest', strategy: 'nostr'})).strategy, 'nostr')
  assert.equal((await NetRoom.open({mode: 'guest'})).strategy, strategyAt(Date.now()))
})

test('载入游戏的间隙不接受新小聚，不能让尚未确认的清单跟随普通局开局', async t => {
  const {host, guest} = await table(t, 'gomoku')
  const game = await host.loadGame('gomoku')
  let done
  t.mock.method(host, 'loadGame', () => new Promise(resolve => { done = resolve }))
  await guest.setReady(true)
  const starting = host.start()
  await guest.gather('join')
  await host.gather('join')
  await guest.choose('rings')
  done(game)
  assert.equal(await starting, true)
  assert.equal(host.state.party, null)
  assert.equal(host.state.votes, null)
  assert.equal(host.state.phase, 'countdown')
})

test('空桌已连接时双方可聊天、传表情，其他身份不接收，状态不保留聊天', async t => {
  const {host, guest} = await table(t)
  const seen = []
  for (const seat of [host, guest]) {
    seat.listeners.add((_, event) => { if (event) seen.push(event) })
  }
  const before = host.state
  await guest.net.send('chat', {text: '换我试试'})
  await host.net.send('emote', {id: 'pat'})
  host.handleAction('chat', {text: '路人'}, {userId: 'stranger'})
  assert.deepEqual(seen, [
    {type: 'chat', data: {text: '换我试试'}, from: 'guest'},
    {type: 'emote', data: {id: 'pat'}, from: 'host'}
  ])
  assert.deepEqual(host.state, before)
})

test('双方 1.6 秒内击掌只触发一次，同侧连按、过期或切入后台后不配对', () => {
  const pair = pairedHands()
  assert.equal(pair('me', 0), false)
  assert.equal(pair('me', 10), false)
  assert.equal(pair('other', 1610), true)
  assert.equal(pair('other', 1611), false)
  assert.equal(pair('me', 3212), false)
  assert.equal(pair(null, 3213), false)
  assert.equal(pair('other', 3214), false)
  assert.equal(pair('me', 3214), true)
})

test('17 款注册完整，15 款本地练习，冒险与密语各有六个章节', async () => {
  assert.equal(GAME_LIST.length,17)
  assert.deepEqual(GAME_LIST.filter(item=>!item.hasBot).map(item=>item.id).sort(),['beacon','drawguess'])
  for (const game of GAME_LIST.filter(g=>g.town)) {
    assert.ok(game.desc && game.theme && game.duration && game.scene)
    const mod = await game.load()
    assert.equal(typeof mod.mount,'function')
    assert.equal(typeof mod.createInitial,'function')
    if(game.chapters) assert.equal(new Set(game.chapters).size,6)
  }
})

test('4.0 客人加入新版游戏回到普通桌，不能用旧票切到新游戏', async t=>{
  const {host,guest}=await table(t,'tide')
  assert.equal(host.town,true)
  const before=host.state.ticket
  await guest.net.profile.set({name:'4.0',cabin:3,harbor:true,contentVersion:2})
  assert.equal(host.state.game,'gomoku')
  assert.equal(guest.town,false)
  await guest.choose('lake')
  await host.choose('lake')
  await host.choose('jelly','guest',before)
  assert.equal(host.state.game,'gomoku')
  assert.ok(!host.state.votes)
  await guest.gather('join')
  await host.gather('join')
  await host.gather('pick','beacon')
  assert.equal(host.state.party.games.length,0)
})

test('旧版小聚的第三款从共同游戏抽取，重掷始终排除另外两款',async ()=>{
  const {selectParty}=await import('../js/core/harbor.js')
  const party={stage:'review',games:['gomoku','dots','react'],votes:{host:true}}
  for (let i=0;i<60;i++){
    const p=selectParty({town:false,party},'host','roll',null,()=>i/60)
    assert.equal(new Set(p.games).size,3)
    assert.notEqual(p.games[2],'react')
    assert.ok(!GAME_LIST.find(g=>g.id===p.games[2]).town)
    assert.deepEqual(p.votes,{})
  }
})

test('小聚锁定三分钟钓鱼，普通场的自由垂钓偏好保持',async t=>{
  const s=await table(t,'lake')
  await review(s,'lake','beacon')
  await approve(s)
  assert.equal(s.host.state.variant,1)
  await s.host.setVariant(0)
  assert.equal(s.guest.state.variant,1)
  await play(s)
  await s.host.endRound('team-win')
  await approve(s,'next')
  assert.equal(s.host.state.game,'beacon')
  await s.host.gather('end')
  await s.host.gather('close')
  assert.equal(s.guest.state.game,'lake')
  assert.equal(s.guest.state.variant,0)
})

test('潮汐跳过、倒退、客人及迟到的检查点无效，重新进房续关且通关后清零',async t=>{
  const s=await table(t,'tide')
  await play(s)
  const live=()=>s.host.net.roomState.set(p=>({...p,phase:'playing'}))
  await live()
  const before=s.host.makeCtx()
  await s.guest.makeCtx().checkpoint(1)
  await before.checkpoint(2)
  assert.equal(s.host.state.checkpoint,0)
  await before.checkpoint(1)
  await before.checkpoint(0)
  assert.equal(s.guest.state.checkpoint,1)
  await s.reload()
  assert.equal(s.host.state.checkpoint,1)
  await play(s)
  await live()
  await before.checkpoint(2)
  assert.equal(s.guest.state.checkpoint,1)
  await s.host.makeCtx().checkpoint(2)
  assert.equal(s.guest.state.checkpoint,2)
  await s.host.endRound('team-win')
  await s.host.confirmRematch()
  assert.equal(s.guest.state.coopLevel,1)
  assert.equal(s.guest.state.checkpoint,0)
})

test('灯塔连续六次合作过关，按章轮换并回到最初的群星航线',async t=>{
  const s=await table(t,'beacon')
  for (let i=0;i<6;i++) {
    await play(s)
    assert.equal(s.guest.state.coopLevel,i)
    await s.host.endRound('team-win')
    await s.host.confirmRematch()
  }
  assert.equal(s.host.state.coopLevel,0)
})

test('旧版先收到快照也能显示已知游戏，新版保留小镇提议、局号和小聚记录', async () => {
  const raw = practiceRoom().roomState
  const room = tableChannel(raw)
  let current, prev
  const off = room.onChange((value, meta) => { current=value; prev=meta.prev })
  const party = {origin:'tide', games:['cafe','volley','rings'], stage:'break'}
  const state = {game:'tide', ticket:100, votes:{guest:'lake'}, party, lastParty:party}
  await room.set(state)
  assert.equal(raw.get().game,'gomoku')
  for (const key of ['party','lastParty','votes']) assert.equal(raw.get()[key],null)
  assert.equal(prev,null)
  assert.deepEqual(room.get(),state)
  await room.set(p => ({...p, ticket:p.ticket+1,game:'jelly'}))
  assert.deepEqual(current,{...state, ticket:101,game:'jelly'})
  assert.deepEqual(prev,state)
  const legacy = {game:'rings',ticket:102, votes:{host:'starbridge'}}
  await room.set(legacy)
  assert.deepEqual(raw.get(),legacy)
  assert.deepEqual(room.get(),legacy)
  await room.set(null)
  assert.equal(room.get(),null)
  off()
})

test('双方各提一款时不能启动旧游戏，可保留原桌并拒绝过期票',async t=>{
  const s=await table(t,'gomoku')
  const {host,guest}=s
  await guest.setReady(true)
  assert.equal(host.canStart(),true)
  await guest.choose('tide')
  const ticket=host.state.ticket
  await host.choose('volley')
  assert.deepEqual(guest.state.votes,{guest:'tide',host:'volley'})
  assert.equal(host.canStart(),false)
  assert.equal(await host.start(true),false)
  assert.equal(host.canSwapFirst(),false)
  await guest.choose('gomoku')
  assert.equal(host.state.votes,null)
  assert.ok(host.state.ticket>ticket)
  assert.equal(host.canStart(),false)
  await host.choose('tide','guest',ticket)
  assert.equal(host.state.votes,null)
  await play(s)
})

test('小聚开局锁定两枚头像，改资料、断线、提前结束不改变纪念照',async t=>{
  const s=await table(t,'gomoku')
  const {host,guest}=s
  await guest.net.profile.set(p=>({...p,avatar:'🐼'}))
  await review(s)
  await approve(s)
  const faces=host.state.party.faces
  assert.equal(faces[1],1)
  await play(s)
  await host.endRound('team-win')
  await guest.net.profile.set(p=>({...p,avatar:'🐙'}))
  await s.drop()
  await s.reconnect()
  assert.deepEqual(guest.state.party.faces,faces)
  await host.gather('end')
  await guest.gather('close')
  assert.deepEqual(host.state.lastParty.faces,faces)
  assert.equal(recoverParty({...host.state.lastParty,faces:[-1,12]}).faces,undefined)
})

test('潮汐检查点随换游戏和重载保存贝壳与救援，下一章清空',async t=>{
  const s=await table(t,'tide')
  await play(s)
  await s.host.net.roomState.set(p=>({...p,phase:'playing'}))
  const ctx=s.host.makeCtx()
  await ctx.checkpoint(1,1,2)
  assert.deepEqual(s.guest.state.tideStats,{shells:0,saves:2})
  await ctx.checkpoint(2,1,3)
  await s.drop()
  await s.host.changeGame('rings')
  await s.host.changeGame('tide')
  await s.reload()
  await s.reconnect()
  assert.equal(s.guest.state.checkpoint,2)
  assert.deepEqual(s.guest.state.tideStats,{shells:1,saves:3})
  await play(s)
  await s.host.endRound('team-win')
  await s.host.confirmRematch()
  assert.equal(s.guest.state.tideStats,null)
})

test('排球结算后轮换首发，房主刷新和中断不引发重复轮换',async t=>{
  const s=await table(t,'volley')
  for (const expected of ['host','guest','host']) {
    await play(s)
    assert.equal(s.guest.state.first,expected)
    await s.host.endRound('guest')
    await s.host.confirmRematch()
    await s.reload()
    await s.reconnect()
  }
  assert.equal(s.guest.state.first,'guest')
  await play(s)
  await s.drop()
  assert.equal(s.host.state.first,'guest')
})

test('交换先后手只接受当前对端本次应答，拦截无请求、过期、重复与错游戏',async t=>{
  const {host}=await table(t,'gomoku')
  let req
  host.net.send=async (name,data)=>{req=data}
  const approve=(data,from='guest')=>host.handleAction('swapfirst',{...data,type:'res',ok:true},{userId:from})
  approve({})
  host.requestSwapFirst()
  const original=req
  host.requestSwapFirst()
  assert.equal(req,original)
  approve(req,'stranger')
  approve({...req,game:'dots'})
  approve({...req,nonce:'1234567890'})
  approve({...req,ticket:req.ticket-1})
  assert.equal(host.firstMover,'host')
  approve(req)
  approve(req)
  assert.equal(host.firstMover,'guest')
  host.requestSwapFirst()
  const before=req
  await host.changeGame('reversi')
  host.requestSwapFirst()
  approve(before)
  assert.equal(host.firstMover,'host')
  approve(req)
  assert.equal(host.firstMover,'guest')
})

test('人机同意交换的定时器不能跨游戏生效',async t=>{
  const h=await Session.practice('gomoku')
  t.after(()=>h.leave())
  h.requestSwapFirst()
  await h.changeGame('reversi')
  await new Promise(r=>setTimeout(r,385))
  assert.equal(h.firstMover,'host')
  assert.equal(h.pendingSwap,null)
})
