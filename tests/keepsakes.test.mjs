import test from 'node:test'
import assert from 'node:assert/strict'
import {albumDB, LIMIT, gamesOf, played, toggleFavorite} from '../js/core/keepsakes.js'
import {store} from '../js/core/storage.js'
import {inviteMatrix} from '../js/core/invite-code.js'

test('最近玩过只记一次，收藏开关互不影响，无效游戏不会进入收藏', t => {
  const values = new Map()
  t.mock.method(store, 'get', key => values.get(key))
  t.mock.method(store, 'set', (key, value) => values.set(key, value))
  for (const id of ['memory', 'react', 'memory', 'unavailable']) played(id)
  assert.equal(toggleFavorite('react'), true)
  assert.equal(toggleFavorite('unavailable'), false)
  assert.deepEqual(gamesOf('favorites'), ['react'])
  assert.equal(toggleFavorite('react'), false)
  assert.deepEqual(gamesOf('favorites'), [])
  assert.deepEqual(gamesOf('played'), ['memory', 'react'])
})

// Node 不提供 IndexedDB，这里模拟请求回调，与浏览器里的原生事务测试分开。
function albumFixture(t, quota = Infinity) {
  const rows = []
  const requests = []
  function request(result) {
    const pending = {result}
    queueMicrotask(() => pending.onsuccess())
    return pending
  }
  const db = {
    transaction(name, mode) {
      requests.push([name, mode])
      const tx = {
        abort() { queueMicrotask(() => tx.onabort()) },
        objectStore: () => ({
          count: () => request(rows.length),
          add(entry) {
            if (rows.length >= quota) {
              tx.error = new DOMException('配额不足', 'QuotaExceededError')
              tx.abort()
            } else {
              rows.push(entry)
              queueMicrotask(() => tx.oncomplete())
            }
          },
          getAll() {
            const reply = request(rows.map(row => ({...row})))
            queueMicrotask(() => tx.oncomplete())
            return reply
          }
        })
      }
      return tx
    },
    close() {}
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  Object.defineProperty(globalThis, 'indexedDB', {configurable: true, value: {open: () => request(db)}})
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'indexedDB', before)
    else delete globalThis.indexedDB
  })
  return {rows, requests}
}

test('收藏只写入图像、标题、时间与编号，30 张后提示整理并保留已有记录', async t => {
  const {requests, rows} = albumFixture(t)
  const blob = new Blob(['synthetic'], {type: 'image/png'})
  const synthetic = {title: '纪念照', blob, chat: 'synthetic', token: 'only-in-test', url: 'https://unit.invalid/', room: 'test'}
  assert.equal(LIMIT, 30)
  for (let i = 0; i < LIMIT; i++) await albumDB('add', {...synthetic, at: i, id: 'card-' + i})
  await assert.rejects(albumDB('add', {...synthetic, at: 30, id: 'excess'}), /相册已满/)
  assert.ok(requests.every(([name, mode]) => name === 'photos' && mode === 'readwrite'))
  assert.equal(rows.length, 30)
  // WebKit 隐私窗口可读写字节缓冲区，旧版记录仍然可能直接储存 Blob。
  assert.ok(rows.every(row => row.blob instanceof ArrayBuffer))
  rows[0].blob = blob
  const records = await albumDB('list')
  assert.equal(records[0].id, 'card-29')
  assert.equal(records.at(-1).id, 'card-0')
  assert.equal(records[0].blob.type, 'image/png')
  assert.equal(await records.at(-1).blob.text(), 'synthetic')
  assert.equal(await records[0].blob.text(), 'synthetic')
  for (const row of records) assert.deepEqual(Object.keys(row).sort(), ['at', 'blob', 'id', 'title'])
})

test('浏览器没有开放 IndexedDB 时明确拒绝读写', async t => {
  albumFixture(t)
  Object.defineProperty(globalThis, 'indexedDB', {get() { throw new DOMException('禁用存储', 'SecurityError') }})
  for (const op of ['list', 'add']) await assert.rejects(albumDB(op, {blob: new Blob(['disabled'])}), {name:'SecurityError'})
})

test('存储配额不足时写入失败，不产生空记录', async t => {
  const {rows} = albumFixture(t, 0)
  await assert.rejects(albumDB('add', {id: 'quota', blob: new Blob(['test'])}), {name: 'QuotaExceededError'})
  assert.deepEqual(rows, [])
})

// 固定版本 10-L、掩码 0 的独立读取器。通过校验多项式的 18 个根检验每个纠错块。
function decodeInvite(grid) {
  assert.equal(grid.length, 57)
  assert.ok(grid.every(row => row.length === 57 && row.every(v => v === 0 || v === 1)))
  // 解码前验证三个定位框及其白边、交替时序线、双份格式与版本信息。
  for (const [x, y] of [[3, 3], [53, 3], [3, 53]]) {
    for (let i = Math.max(0, y - 4); i <= Math.min(56, y + 4); i++) {
      for (let j = Math.max(0, x - 4); j <= Math.min(56, x + 4); j++) {
        const radius = Math.max(Math.abs(i - y), Math.abs(j - x))
        assert.equal(grid[i][j], Number([0, 1, 3].includes(radius)))
      }
    }
  }
  for (let i = 8; i < 49; i++) {
    assert.equal(grid[6][i], 1 - i % 2)
    assert.equal(grid[i][6], 1 - i % 2)
  }
  const format = grid[8].slice(49).reverse().join('') + grid.slice(50).map(row => row[8]).join('')
  assert.equal(parseInt([...format].reverse().join(''), 2), 0x77c4)
  const formatCopy = [0, 1, 2, 3, 4, 5, 7, 8].map(y => grid[y][8]).join('') +
    [7, 5, 4, 3, 2, 1, 0].map(x => grid[8][x]).join('')
  assert.equal(formatCopy, format)
  assert.equal(grid[49][8], 1)
  for (let row = 0; row < 6; row++) {
    for (let col = 46; col < 49; col++) assert.equal(grid[row][col], grid[col][row])
  }
  const version = grid.slice(0, 6).flatMap(row => row.slice(46, 49)).reverse().join('')
  assert.equal(parseInt(version, 2), 0x0a4d3)
  const aligned = (n, mid) => Math.abs(n - mid) <= 2
  function reserved(x, y) {
    if (x === 6 || y === 6 || (x < 9 && y < 9)) return true
    if ((x < 9 && y >= 49) || (x >= 49 && y < 9)) return true
    if ((x < 6 && y >= 46) || (x >= 46 && y < 6)) return true
    return [[28, 6], [6, 28], [28, 28], [50, 28], [28, 50], [50, 50]]
      .some(([a, b]) => aligned(x, a) && aligned(y, b))
  }
  const bits = []
  const cols = Array.from({length:57}, (_, i) => 56 - i).filter(x => x !== 6)
  for (let pair = 0; pair < 28; pair++) {
    for (let i = 0; i < 57; i++) {
      const y = pair % 2 ? i : 56 - i
      for (const x of cols.slice(2 * pair, 2 * pair + 2)) {
        if (!reserved(x, y)) bits.push(grid[y][x] ^ (1 - (x + y) % 2))
      }
    }
  }
  assert.equal(bits.length, 346 * 8)
  const words = bits.join('').match(/.{8}/g).map(word => parseInt(word, 2))
  const blocks = [0, 1, 2, 3].map(n => {
    const block = words.slice(0, 272).filter((_, i) => i % 4 === n)
    if (n >= 2) block.push(words[270 + n])
    block.push(...words.slice(274).filter((_, i) => i % 4 === n))
    return block
  })

  const exp = [], log = []
  for (let i = 0, value = 1; i < 255; i++) {
    exp.push(value)
    log[value] = i
    value *= 2
    if (value >= 256) value ^= 285
  }
  for (const block of blocks) {
    for (let power = 0; power < 18; power++) {
      let r = 0
      for (const code of block) r = (r ? exp[(log[r] + power) % 255] : 0) ^ code
      assert.equal(r, 0, '纠错块校验失败')
    }
  }
  const data = blocks.flatMap(block => block.slice(0, -18))
  assert.equal(data[0] >> 4, 4)
  const length = (data[0] & 15) * 4096 + 16 * data[1] + (data[2] >> 4)
  const payload = data.slice(2, length + 2).map((value, i) => (value & 15) * 16 + (data[i + 3] >> 4))
  return String.fromCharCode(...payload)
}

test('空桌、指定游戏、带转义参数及最大长度的二维码可原样读回', () => {
  const base = 'https://invite.invalid/?room=synthetic'
  for (const text of [base, base + '&game=gomoku', base + '&note=' + encodeURIComponent('灯塔'), base.padEnd(271, 'x')]) {
    assert.equal(decodeInvite(inviteMatrix(text)), text)
  }
  const damaged = inviteMatrix(base)
  damaged[56][56] ^= 1
  assert.throws(() => decodeInvite(damaged), /纠错块校验失败/)
})

test('链接过长或含未经转义的字符，明确提示复制邀请链接', () => {
  for (const text of ['a'.repeat(272), '海边小屋', 'a\nb']) {
    assert.throws(() => inviteMatrix(text), /复制邀请链接/)
  }
})
