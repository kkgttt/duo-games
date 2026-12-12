// 你画我猜纯逻辑（无 DOM / 网络依赖）
export const DEFAULT_ROUNDS = 2 // 两人各画一次
export const ROUND_MS = 60000

export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[，。！？、,.!?~～:：;；'"“”‘’()（）]/g, '')
}

export function isCorrect(word, guess) {
  const target = normalize(word)
  return target.length > 0 && target === normalize(guess)
}

/** 把答案变成掩码：只保留长度信息 */
export function maskWord(word) {
  return [...String(word)].map((ch) => (/\s/.test(ch) ? ' ' : '＿')).join('')
}

/** 剩余时间越多分越高：40–100 */
export function pointsFor(remainingMs, totalMs) {
  const ratio = Math.max(0, Math.min(1, remainingMs / Math.max(1, totalMs)))
  return Math.round(40 + 60 * ratio)
}

export function createState({totalRounds = DEFAULT_ROUNDS, durationMs = ROUND_MS} = {}) {
  return {
    t: 'drawguess',
    round: 0,
    totalRounds,
    drawer: 'host',
    phase: 'idle', // idle | drawing | roundEnd
    endsAt: 0,
    durationMs,
    masked: '',
    wordLen: 0,
    category: '',
    result: null,
    points: {host: 0, guest: 0}
  }
}

/** 开始一个回合。注意：答案本身不会进入共享状态。 */
export function startRound(state, {round, drawer, word, category, now, durationMs}) {
  return {
    ...state,
    round,
    drawer,
    phase: 'drawing',
    durationMs: durationMs ?? state.durationMs,
    endsAt: now + (durationMs ?? state.durationMs),
    masked: maskWord(word),
    wordLen: [...String(word)].length,
    category: category || '',
    result: null
  }
}

export function guesserOf(state) {
  return state.drawer === 'host' ? 'guest' : 'host'
}

/** 判定一次猜词。返回 {ok, correct, points, state?} */
export function applyGuess(state, {word, guess, now, round = state.round}) {
  if (!Number.isFinite(now) || now >= state.endsAt || round !== state.round || state.phase !== 'drawing') return {ok: false, correct: false, points: 0}
  if (!isCorrect(word, guess)) return {ok: true, correct: false, points: 0}
  const guesser = guesserOf(state)
  const points = pointsFor(state.endsAt - now, state.durationMs)
  return {
    ok: true,
    correct: true,
    points,
    guesser,
    state: {
      ...state,
      phase: 'roundEnd',
      result: {correct: true, guesser, points, word, reason: 'correct'},
      points: {...state.points, [guesser]: state.points[guesser] + points}
    }
  }
}

export function applyTimeout(state, {word}) {
  if (state.phase !== 'drawing') return {ok: false, state}
  return {
    ok: true,
    state: {
      ...state,
      phase: 'roundEnd',
      result: {correct: false, guesser: null, points: 0, word, reason: 'timeout'}
    }
  }
}

/** 回合结束后推进；全部回合结束返回 done=true */
export function advance(state) {
  if (state.round >= state.totalRounds) return {done: true, state}
  return {done: false, state: {...state, phase: 'idle', result: null}}
}

export function winnerOf(state) {
  if (state.points.host === state.points.guest) return 'draw'
  return state.points.host > state.points.guest ? 'host' : 'guest'
}

export function albumResult(state) {
  const hits = Number(state.points.host > 0) + Number(state.points.guest > 0)
  return {
    hits,
    winner: hits ? 'team-win' : 'team-loss',
    note: hits === 2 ? '两幅都猜中了！' : hits ? '猜中一幅，画册完成！' : '两幅作品已收好，再挑战一次吧。'
  }
}
