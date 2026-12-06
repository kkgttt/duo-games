import test from 'node:test'
import assert from 'node:assert/strict'

// turn.js 依赖 window 和 fetch，这里用最小的桩替身
function setup({turn = [], endpoint = '', fetchImpl} = {}) {
  globalThis.window = {__duoTurn: turn, __duoTurnEndpoint: endpoint}
  globalThis.fetch = fetchImpl
}

async function loadTurn() {
  // 每个用例都要拿到全新的模块实例（模块内部有缓存）
  return import(`../js/core/turn.js?t=${Math.random()}`)
}

test('静态凭证：只保留 TURN 地址，并过滤 53 端口', async () => {
  setup({
    turn: [
      {urls: ['stun:stun.cloudflare.com:3478']},
      {
        urls: ['turn:a.example:3478?transport=udp', 'turns:a.example:5349?transport=tcp', 'turn:a.example:53?transport=udp'],
        username: 'u',
        credential: 'p'
      }
    ]
  })
  const {resolveTurnConfig} = await loadTurn()
  const result = await resolveTurnConfig()
  assert.equal(result.length, 1)
  assert.deepEqual(result[0].urls, ['turn:a.example:3478?transport=udp', 'turns:a.example:5349?transport=tcp'])
  assert.equal(result[0].username, 'u')
  assert.equal(result[0].credential, 'p')
})

test('没配置 TURN 时返回空数组（只用直连）', async () => {
  setup()
  const {resolveTurnConfig} = await loadTurn()
  assert.deepEqual(await resolveTurnConfig(), [])
})

test('取凭证时带上 turn-config.js 里配的防护请求头；没配就不带', async () => {
  let seenWithKey = null
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async (url, options) => {
      seenWithKey = options?.headers || null
      return {ok: true, json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username: 'u', credential: 'p'}]})}
    }
  })
  window.__duoTurnKey = 'test-key'
  const {resolveTurnConfig} = await loadTurn()
  await resolveTurnConfig()
  assert.equal(seenWithKey?.['X-Duo-Turn-Key'], 'test-key')

  let seenWithout = null
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async (url, options) => {
      seenWithout = options?.headers || null
      return {ok: true, json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username: 'u', credential: 'p'}]})}
    }
  })
  const second = await loadTurn()
  await second.resolveTurnConfig()
  assert.equal(seenWithout?.['X-Duo-Turn-Key'], undefined, '没配密钥时不应该带这个头')
})

test('凭证接口返回 iceServers 时正常解析', async () => {
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username: 'u', credential: 'p'}]})
    })
  })
  const {resolveTurnConfig} = await loadTurn()
  const result = await resolveTurnConfig()
  assert.equal(result.length, 1)
  assert.equal(result[0].urls[0], 'turn:t.example:3478')
})

test('凭证接口请求失败时不阻塞：返回空数组', async () => {
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      throw new Error('network down')
    }
  })
  const {resolveTurnConfig} = await loadTurn()
  assert.deepEqual(await resolveTurnConfig(), [])
})

test('凭证接口一直不响应时最多等 6 秒就放弃，不会卡住进房间', async () => {
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: (url, options) =>
      new Promise((_, reject) => {
        options.signal.addEventListener('abort', () => reject(new Error('aborted')))
      })
  })
  const {resolveTurnConfig} = await loadTurn()
  const started = Date.now()
  const result = await resolveTurnConfig()
  const elapsed = Date.now() - started
  assert.deepEqual(result, [])
  assert.ok(elapsed >= 5000, `应该等到超时（实际 ${elapsed}ms）`)
  assert.ok(elapsed < 9000, `不应该卡太久（实际 ${elapsed}ms）`)
})

test('取凭证失败后 60 秒内不再重试，避免每次切换信令都卡一下', async () => {
  let calls = 0
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      calls += 1
      throw new Error('network down')
    }
  })
  const {resolveTurnConfig} = await loadTurn()
  assert.deepEqual(await resolveTurnConfig(), [])
  assert.deepEqual(await resolveTurnConfig(), [])
  assert.equal(calls, 1, '第二次不应该再请求')
})

/* ---------------- 凭证过期时间与自动续期 ---------------- */

const farFuture = () => String(Math.floor(Date.now() / 1000) + 3600) + ':user'
const aboutToExpire = () => String(Math.floor(Date.now() / 1000) + 120) + ':user'

function fakeRoom() {
  const configs = []
  return {
    configs,
    getPeers: () => ({
      peer: {
        connection: {
          getConfiguration: () => ({iceServers: [{urls: 'stun:stun.example:3478'}]}),
          setConfiguration: (config) => configs.push(config)
        }
      }
    })
  }
}

test('过期时间：Cloudflare 临时凭证的用户名前缀是秒级时间戳，固定账号视为永不过期', async () => {
  setup()
  const {turnExpiryOf} = await loadTurn()
  assert.equal(turnExpiryOf([{username: '1738035200:user'}]), 1738035200000)
  assert.equal(turnExpiryOf([{username: '1738035200000:user'}]), 1738035200000)
  assert.equal(turnExpiryOf([{username: 'fixed-user'}]), Infinity)
  assert.equal(turnExpiryOf([]), Infinity)
})

test('凭证还没到期时不续期，也不请求接口', async () => {
  let calls = 0
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      calls += 1
      return {ok: true, json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username: farFuture(), credential: 'p'}]})}
    }
  })
  const {resolveTurnConfig, maybeRenewTurn, getTurnExpiry} = await loadTurn()
  await resolveTurnConfig()
  assert.equal(await maybeRenewTurn(fakeRoom()), null)
  assert.equal(calls, 1, '只有首次取凭证那一次请求')
  assert.ok(getTurnExpiry() > Date.now())
})

test('凭证快过期时提前续期，并把新凭证应用到已有连接上', async () => {
  let calls = 0
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      calls += 1
      const username = calls === 1 ? aboutToExpire() : farFuture()
      return {ok: true, json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username, credential: 'p' + calls}]})}
    }
  })
  const {resolveTurnConfig, maybeRenewTurn, getTurnExpiry} = await loadTurn()
  await resolveTurnConfig()
  const room = fakeRoom()
  const renewed = await maybeRenewTurn(room)
  assert.equal(calls, 2, '应该重新请求一次接口')
  assert.equal(renewed.length, 1)
  assert.equal(renewed[0].credential, 'p2')
  assert.equal(room.configs.length, 1, '新凭证应该写进已有连接的配置')
  assert.ok(room.configs[0].iceServers.some((s) => s.credential === 'p2'))
  assert.ok(getTurnExpiry() > Date.now() + 10 * 60 * 1000, '过期时间应该跟着更新')
  assert.equal(await maybeRenewTurn(room), null, '新凭证还早，不会连续续期')
})

test('续期失败时保留旧凭证：之后重连仍然有中继可用', async () => {
  let calls = 0
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      calls += 1
      if (calls === 1) {
        return {ok: true, json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username: aboutToExpire(), credential: 'old'}]})}
      }
      throw new Error('network down')
    }
  })
  const {resolveTurnConfig, maybeRenewTurn, refreshTurnConfig} = await loadTurn()
  await resolveTurnConfig()
  assert.equal(await maybeRenewTurn(fakeRoom()), null, '续期失败返回 null')
  // 旧凭证必须还在：强制刷新会因为 60 秒冷却直接返回空，但缓存本身不能被清掉
  const again = await resolveTurnConfig()
  assert.equal(again.length, 1)
  assert.equal(again[0].credential, 'old')
  assert.equal((await refreshTurnConfig()).length, 0, '接口确实访问不到')
})

test('邀请链接/对端给的凭证会被采用，并参与续期判断', async () => {
  setup({endpoint: 'https://worker.example/turn', fetchImpl: async () => { throw new Error('should not fetch') }})
  const {applyTurnServers, getTurnExpiry, getTurnStatus, maybeRenewTurn} = await loadTurn()
  const room = fakeRoom()
  const applied = applyTurnServers(
    [{urls: ['stun:stun.example:3478'], username: 'x'}, {urls: ['turn:t.example:3478'], username: aboutToExpire(), credential: 'p'}],
    room
  )
  assert.equal(applied, 1)
  assert.ok(getTurnStatus().ready)
  assert.ok(getTurnExpiry() < Date.now() + 10 * 60 * 1000, '快过期的凭证会触发续期判断')
  // 续期会请求接口（这里桩直接抛错），旧凭证仍然保留
  assert.equal(await maybeRenewTurn(room), null)
  assert.equal(getTurnStatus().ready, true)
})

test('接口给了 expiresAt 时按它判断续期，不看用户名', async () => {
  let calls = 0
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      calls += 1
      // Cloudflare 实际签发的用户名是随机串，不带时间戳
      return {
        ok: true,
        json: async () => ({
          iceServers: [{urls: ['turn:t.example:3478'], username: 'g094ed' + 'x'.repeat(58), credential: 'p'}],
          expiresAt: Date.now() + 60 * 60 * 1000
        })
      }
    }
  })
  const {resolveTurnConfig, turnRenewDue, getTurnExpiry, maybeRenewTurn} = await loadTurn()
  await resolveTurnConfig()
  const now = Date.now()
  assert.ok(getTurnExpiry() > now, '过期时间来自接口的 expiresAt')
  assert.equal(turnRenewDue(now), false)
  assert.equal(turnRenewDue(now + 51 * 60 * 1000), true, '距离过期不足 10 分钟就该续期')
  assert.equal(await maybeRenewTurn(fakeRoom()), null, '现在还不需要续期')
  assert.equal(calls, 1)
})

test('凭证里看不出过期时间时，取到满 40 分钟才续期', async () => {
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username: 'g094ed' + 'x'.repeat(58), credential: 'p'}]})
    })
  })
  const {resolveTurnConfig, turnRenewDue, getTurnExpiry} = await loadTurn()
  await resolveTurnConfig()
  assert.equal(getTurnExpiry(), Infinity, '没有时间戳、接口也没给过期时间')
  const now = Date.now()
  assert.equal(turnRenewDue(now), false)
  assert.equal(turnRenewDue(now + 39 * 60 * 1000), false)
  assert.equal(turnRenewDue(now + 41 * 60 * 1000), true)
})

test('turn-config.js 里的固定凭证不参与续期（即使同时配了接口）', async () => {
  let calls = 0
  setup({
    turn: [{urls: ['turn:t.example:3478'], username: 'u', credential: 'p'}],
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      calls += 1
      throw new Error('should not fetch')
    }
  })
  const {resolveTurnConfig, turnRenewDue, maybeRenewTurn} = await loadTurn()
  assert.equal((await resolveTurnConfig()).length, 1)
  assert.equal(turnRenewDue(Date.now() + 10 * 3600 * 1000), false)
  assert.equal(await maybeRenewTurn(fakeRoom()), null)
  assert.equal(calls, 0, '固定凭证不应该去请求接口')
})

test('续期失败后隔 5 分钟再试，不会每分钟都打接口', async () => {
  let calls = 0
  setup({
    endpoint: 'https://worker.example/turn',
    fetchImpl: async () => {
      calls += 1
      if (calls === 1) {
        return {ok: true, json: async () => ({iceServers: [{urls: ['turn:t.example:3478'], username: aboutToExpire(), credential: 'old'}]})}
      }
      throw new Error('network down')
    }
  })
  const {resolveTurnConfig, maybeRenewTurn, turnRenewDue} = await loadTurn()
  await resolveTurnConfig()
  assert.equal(calls, 1)
  assert.equal(await maybeRenewTurn(fakeRoom()), null, '这次续期失败')
  assert.equal(calls, 2)
  assert.equal(turnRenewDue(Date.now()), false, '刚失败过，5 分钟内不再试')
  assert.equal(await maybeRenewTurn(fakeRoom()), null)
  assert.equal(calls, 2, '5 分钟内不应该再请求')
})

test('对端/邀请链接给的凭证带上过期时间时，按它判断续期', async () => {
  setup({endpoint: 'https://worker.example/turn', fetchImpl: async () => { throw new Error('should not fetch') }})
  const {applyTurnServers, turnRenewDue, getTurnExpiry} = await loadTurn()
  const expiresAt = Date.now() + 30 * 60 * 1000
  applyTurnServers([{urls: ['turn:t.example:3478'], username: 'opaque-user', credential: 'p'}], fakeRoom(), expiresAt)
  assert.equal(getTurnExpiry(), expiresAt)
  assert.equal(turnRenewDue(Date.now()), false)
  assert.equal(turnRenewDue(expiresAt - 9 * 60 * 1000), true)
})
