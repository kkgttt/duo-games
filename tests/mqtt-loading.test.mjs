import test from 'node:test'
import assert from 'node:assert/strict'

// 不启动网络。只替换本用例用到的浏览器接口，结束后恢复原有属性。
async function loader(t) {
  const scripts = new Set()
  const timers = new Set()
  const head = {
    appendChild(script) { script.parentNode = this; scripts.add(script) },
    removeChild(script) { script.parentNode = null; scripts.delete(script) }
  }
  const globals = {
    window: {}, location: new URL('https://example.test'), RTCPeerConnection: class {},
    document: {head, createElement: () => ({})}
  }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, {value, configurable: true})
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const net = await import('../js/core/net.js?' + encodeURIComponent(t.name))
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    assert.equal(ms, 5000)
    timers.add(fn)
    return fn
  })
  t.mock.method(globalThis, 'clearTimeout', fn => timers.delete(fn))
  return {...net, scripts, timers, script: () => [...scripts][0], expire: () => [...timers][0]()}
}

test('MQTT 并发只请求一次，5 秒超时清理，下一次可重试且旧回调无效', async t => {
  const {loadMqttApi, scripts, timers, script, expire} = await loader(t)
  const first = loadMqttApi()
  assert.equal(loadMqttApi(), first)
  assert.equal(scripts.size, 1)
  const node = script(), late = node.onerror
  expire()
  await assert.rejects(first, /超时/)
  assert.equal(node.onload, null)
  assert.equal(node.onerror, null)
  assert.equal(scripts.size + timers.size, 0)
  const next = loadMqttApi()
  late()
  assert.equal(loadMqttApi(), next)
  window.__duoMqtt = {joinRoom() {}}
  script().onload()
  assert.equal(await next, window.__duoMqtt)
  assert.equal(loadMqttApi(), next)
  assert.equal(scripts.size + timers.size, 0)
})

test('MQTT 时间片加载失败回退内置策略，显式指定 MQTT 保留超时提示', async t => {
  const {NetRoom, scripts, timers, script, expire} = await loader(t)
  t.mock.method(Date, 'now', () => 24000)
  // 省略房间号，内置策略会在打开任何网络连接前拒绝建房。
  const automatic = NetRoom.open({mode: 'guest'})
  script().onerror()
  await assert.rejects(automatic, /roomId/)
  const pinned = NetRoom.open({mode: 'guest', strategy: 'mqtt'})
  expire()
  await assert.rejects(pinned, /MQTT.*超时/)
  assert.equal(scripts.size + timers.size, 0)
})

test('MQTT 脚本没有导出有效 API 或被阻止插入时，清理计时器并允许重试', async t => {
  const {loadMqttApi, scripts, timers, script} = await loader(t)
  const invalid = loadMqttApi()
  script().onload()
  await assert.rejects(invalid, /joinRoom/)
  document.head.appendChild = () => { throw new Error('blocked') }
  await assert.rejects(loadMqttApi(), /加载失败/)
  assert.equal(scripts.size + timers.size, 0)
})
