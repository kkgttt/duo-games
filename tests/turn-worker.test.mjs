import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../server/turn-worker.js'

const endpoint = 'https://turn.duo-games.xyz/turn'
const oldSite = 'https://vzw4wcndjtwuu.space.mcode.cn'
const newSite = 'https://duo-games.xyz'
const preview = 'https://preview.kkgttt-duo-games.pages.dev'

function ask(origin, method = 'OPTIONS', env = {}) {
  const headers = origin === undefined ? {} : {origin}
  return worker.fetch(new Request(endpoint, {method, headers}), env)
}

test('新站、原站和固定试玩地址可发送 TURN 预检，允许来源不会被缓存混用', async () => {
  for (const origin of [newSite, oldSite, preview]) {
    const res = await ask(origin)
    assert.equal(res.status, 204)
    assert.equal(res.headers.get('access-control-allow-origin'), origin)
    assert.match(res.headers.get('access-control-allow-headers'), /x-duo-turn-key/)
    assert.equal(res.headers.get('vary'), 'Origin')
  }
})

test('其他网页不能使用 TURN，固定试玩网址可由现有 Worker 配置指定', async () => {
  const configured = 'https://preview.another-project.pages.dev'
  const env = {DUO_PREVIEW_ORIGIN: configured}
  assert.equal((await ask(configured, 'OPTIONS', env)).headers.get('access-control-allow-origin'), configured)
  for (const origin of [preview, 'https://duo-games.xyz.example', 'null']) {
    const res = await ask(origin, 'GET', env)
    assert.equal(res.status, 403)
    assert.equal(res.headers.has('access-control-allow-origin'), false)
  }
})

test('增加域名后仍检查原请求头，支持没有 Origin 的现有客户端', async () => {
  const env = {DUO_TURN_KEY: 'fixture-key'}
  for (const origin of [newSite, oldSite, preview, undefined]) {
    const rejected = await ask(origin, 'GET', env)
    assert.equal(rejected.status, 403)
    assert.equal(rejected.headers.get('access-control-allow-origin'), origin ?? null)
  }
  const noOrigin = await ask(undefined)
  assert.equal(noOrigin.status, 204)
  assert.equal(noOrigin.headers.has('access-control-allow-origin'), false)
})
