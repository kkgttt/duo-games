import {createCatalog} from '../js/core/catalog.js'
import {GAMES} from '../js/games/registry.js'

const fixture = document.getElementById('fixture')
const results = document.getElementById('results')
let failures = 0
function equal(actual, expected) {
  if (String(actual) !== String(expected)) throw Error(String(actual) + '，预期 ' + String(expected))
}
async function check(name, run) {
  const row = document.createElement('li')
  try {
    await run()
    row.textContent = '通过 · ' + name
  } catch (error) {
    failures++
    row.textContent = '失败 · ' + name + ' · ' + error.message
  } finally {
    results.append(row)
    fixture.replaceChildren()
  }
}
function context(role) {
  const room = {phase: 'lobby', round: 2, first: 'host', scores: {host: 1, guest: 0}}
  return {
    role,
    isHost: role === 'host',
    room: () => room,
    live: () => false,
    now: Date.now,
    bot: null,
    setBot() {},
    session: {
      players: () => [
        {isSelf: true, name: '本人', avatar: '我'},
        {isSelf: false, name: '对方', avatar: '友'}
      ]
    },
    userState: () => ({
      get: () => null,
      onChange: () => () => {},
      clear: async () => {},
      set: async () => {}
    }),
    state: () => null,
    send: async () => {},
    audio: {play() {}},
    haptics: {buzz() {}},
    fx: {burst() {}}
  }
}
await check('切换大厅模式后，卡片的点击行为与显示状态一致', () => {
  const calls = []
  fixture.append(
    createCatalog({
      selection: {mode: 'duo', category: '全部'},
      profile: {avatar: '猫'},
      editProfile() {},
      play: (id, mode) => calls.push(id + '/' + mode),
      diagnostics: () => null
    })
  )
  const card = () => fixture.querySelector('[data-game=drawguess]')
  fixture.querySelector('[data-value=solo]').click()
  equal(card().disabled, true)
  card().click()
  equal(calls.length, 0)
  fixture.querySelector('[data-value=duo]').click()
  card().click()
  equal(calls, ['drawguess/duo'])
})

await check('五子棋、黑白棋、方块与猜词的比分分别对齐本人和对手', async () => {
  for (const id of ['gomoku', 'reversi', 'blockbattle', 'drawguess']) {
    const mod = await GAMES[id].load()
    for (const role of ['host', 'guest']) {
      const ctx = context(role),
        game = mod.mount(fixture, ctx)
      try {
        const state = mod.createInitial(ctx)
        if (id === 'drawguess') state.points = {host: 1, guest: 0}
        game.onState?.(state, null)
        game.onPhase?.()
        equal(
          [...fixture.querySelectorAll('.hud__score')].map(n => n.textContent),
          role === 'host' ? ['1', '0'] : ['0', '1']
        )
        equal(fixture.querySelector('.hud__name').textContent, '本人')
      } finally {
        game.destroy()
      }
    }
  }
})

await check('三种棋盘经历两次连续改尺寸后均恢复，卸载后不再响应', async () => {
  for (const id of ['gomoku', 'reversi', 'dots']) {
    fixture.style.setProperty('--size', '300px')
    const mod = await GAMES[id].load(),
      game = mod.mount(fixture, context('guest'))
    const board = fixture.querySelector('.stage > div')
    try {
      const seen = [board.style.width]
      for (const width of [200, 280]) {
        fixture.style.setProperty('--size', width + 'px')
        window.dispatchEvent(new Event('resize'))
        seen.push(board.style.width)
      }
      equal(seen, ['300px', '200px', '280px'])
    } finally {
      game.destroy()
    }
    fixture.style.setProperty('--size', '250px')
    window.dispatchEvent(new Event('resize'))
    equal(board.style.width, '280px')
  }
})
document.body.dataset.result = failures ? 'fail' : 'pass'
