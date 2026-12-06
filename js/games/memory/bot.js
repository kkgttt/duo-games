// 记忆翻牌人机：纯逻辑的「下一张翻哪」+ 一个「想一下再翻」的薄外壳
import {COLS, ROWS} from './logic.js'

/**
 * 人机这一步翻哪张牌。
 * memory: Map(牌位 → 图案编号)，只装人机自己看到过、且还没配对的牌。
 * 策略：
 *   1. 刚翻开一张、而且记得它的另一半在哪 → 直接翻那一张
 *   2. 记得有一对没配上的牌 → 先翻其中一张
 *   3. 否则翻一张没见过的（实在没有就随便翻一张没配对的）
 * 返回牌位；不该它翻时返回 null。
 */
export function chooseFlip(state, role, memory, rng = Math.random) {
  if (!state || state.winner || state.turn !== role) return null
  const size = COLS * ROWS
  const free = (index) => !state.matched[index] && !state.open.includes(index)

  const known = []
  for (const [index, value] of memory) {
    if (free(index)) known.push({index, value})
  }

  if (state.open.length === 1) {
    const openIndex = state.open[0]
    const value = memory.has(openIndex) ? memory.get(openIndex) : state.deck[openIndex]
    const partner = known.find((item) => item.value === value && item.index !== openIndex)
    if (partner) return partner.index
  }

  const byValue = new Map()
  for (const item of known) {
    const list = byValue.get(item.value) || []
    list.push(item.index)
    byValue.set(item.value, list)
  }
  for (const [, list] of byValue) {
    if (list.length >= 2) return list[0]
  }

  const unknown = []
  const fallback = []
  for (let index = 0; index < size; index++) {
    if (!free(index)) continue
    if (memory.has(index)) fallback.push(index)
    else unknown.push(index)
  }
  const pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]
  if (unknown.length) return pick(unknown)
  if (fallback.length) return pick(fallback)
  return null
}

/**
 * 人机外壳：每帧把亮着的牌记进 memory；轮到自己时想一下再翻。
 * 普通档每轮开始有一半概率忘掉两三张牌（所以会被对手抢分），困难档记得牢。
 */
export function createMemoryBot({ctx, level = 'normal'}) {
  const memory = new Map()
  let timer = 0
  let lastKey = ''

  function sync() {
    const state = ctx.state()
    if (!state) return null
    for (const index of state.open) memory.set(index, state.deck[index])
    for (const index of [...memory.keys()]) {
      if (state.matched[index]) memory.delete(index)
    }
    return state
  }

  function forgetSome() {
    const keys = [...memory.keys()]
    if (!keys.length) return
    const count = 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < count; i++) {
      memory.delete(keys[Math.floor(Math.random() * keys.length)])
    }
  }

  return {
    update() {
      const state = sync()
      if (!state || state.winner || !ctx.live() || state.turn !== 'guest') return
      const key = `${state.moves}:${state.open.join(',')}`
      if (key === lastKey) return
      lastKey = key
      if (level !== 'hard' && state.open.length === 0 && Math.random() < 0.5) forgetSome()
      clearTimeout(timer)
      timer = setTimeout(
        () => {
          const current = sync()
          if (!current || current.winner || current.turn !== 'guest' || !ctx.live()) return
          const index = chooseFlip(current, 'guest', memory)
          if (index != null) ctx.botSend('flip', {i: index})
        },
        level === 'hard' ? 520 + Math.random() * 300 : 850 + Math.random() * 500
      )
    },

    onAction() {},

    destroy() {
      clearTimeout(timer)
      memory.clear()
    }
  }
}
