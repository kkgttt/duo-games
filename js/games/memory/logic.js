// 记忆翻牌纯逻辑（无 DOM / 网络依赖）
// 4×4 共 16 张牌、8 对。轮流翻两张：配对成功就得分并继续翻，没配上就换对方。
// 没配上的那一对会一直亮着，直到下一个人翻牌时才盖回去（不用计时器，两边都有时间记住）。

export const COLS = 4
export const ROWS = 4
export const PAIRS = 8

/** 牌面（自己的静态表情，不含用户内容） */
export const FACES = ['🍎', '🍊', '🍋', '🍇', '🍉', '🍓', '🍒', '🥝']

export const ROLES = ['host', 'guest']

function shuffle(list, rng) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

/**
 * 新开一局。first: 'host' | 'guest'（谁先翻）。
 * deck[i] 是第 i 张牌的图案编号（0..PAIRS-1），matched[i] / open 记录状态。
 */
export function createState({first = 'host', rng = Math.random} = {}) {
  const deck = []
  for (let value = 0; value < PAIRS; value++) deck.push(value, value)
  const size = COLS * ROWS
  return {
    t: 'memory',
    cols: COLS,
    rows: ROWS,
    deck: shuffle(deck, rng),
    matched: new Array(size).fill(false),
    open: [],
    turn: first === 'guest' ? 'guest' : 'host',
    first: first === 'guest' ? 'guest' : 'host',
    score: {host: 0, guest: 0},
    winner: null,
    moves: 0
  }
}

/** 现在能不能翻牌（轮到自己、牌还没翻开也没配对） */
export function canFlip(state, role, index) {
  if (!state || state.winner) return {ok: false, error: '这一局已经结束'}
  if (role !== state.turn) return {ok: false, error: '还没轮到你'}
  if (!Number.isInteger(index) || index < 0 || index >= state.deck.length) {
    return {ok: false, error: '这张牌不存在'}
  }
  if (state.matched[index]) return {ok: false, error: '这张牌已经配对了'}
  if (state.open.includes(index)) return {ok: false, error: '这张牌已经翻开了'}
  return {ok: true}
}

/**
 * 翻开第 index 张牌。不修改传入的 state，返回 {ok, state, event, error}。
 * event: 'flip'（翻了第一张）| 'match'（配对成功）| 'miss'（没配上，换人）| 'win'（牌翻完了）
 */
export function flip(state, role, index) {
  const check = canFlip(state, role, index)
  if (!check.ok) return check

  const next = {
    ...state,
    matched: [...state.matched],
    open: [...state.open],
    score: {...state.score},
    moves: state.moves + 1
  }
  // 上一对没配上的牌先盖回去
  if (next.open.length >= 2) next.open = []
  next.open.push(index)
  let event = 'flip'

  if (next.open.length === 2) {
    const [a, b] = next.open
    if (next.deck[a] === next.deck[b]) {
      next.matched[a] = true
      next.matched[b] = true
      next.open = []
      next.score[role] += 1
      event = 'match'
      if (next.matched.every(Boolean)) {
        const {host, guest} = next.score
        next.winner = host === guest ? 'draw' : host > guest ? 'host' : 'guest'
        event = 'win'
      }
    } else {
      next.turn = role === 'host' ? 'guest' : 'host'
      event = 'miss'
    }
  }

  return {ok: true, state: next, event}
}

/** 结算文案 */
export function noteFor(state) {
  if (!state || !state.winner) return ''
  const {host, guest} = state.score
  if (state.winner === 'draw') return `牌都翻完了，${host} : ${guest} 平分秋色`
  return `配对 ${host} : ${guest}`
}
