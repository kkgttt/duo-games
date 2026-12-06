// 反应力抢答纯逻辑（无 DOM / 网络依赖）
// 每一轮先等一段随机时间，然后「亮灯」；亮灯后第一个拍的人得分。
// 灯还没亮就拍算抢跑，扣 1 分（最低 0 分）并重新开始这一轮的等待。
// 先得 WIN_SCORE 分的人赢下这一局。时间一律用房主时钟（毫秒）。

export const WIN_SCORE = 5
export const MIN_WAIT_MS = 1200
export const MAX_WAIT_MS = 3500
/** 刚分出胜负的一小段时间里，后到的拍子直接忽略（不然慢半拍的人会被当成抢跑） */
export const GRACE_MS = 600

export function waitMs(rng = Math.random) {
  return MIN_WAIT_MS + Math.floor(rng() * (MAX_WAIT_MS - MIN_WAIT_MS))
}

/** 新开一局。now 用房主时钟 */
export function createState({now = 0, rng = Math.random} = {}) {
  return {
    t: 'react',
    phase: 'wait', // 'wait' 等待 | 'go' 亮灯 | 'over' 结束
    goAt: now + waitMs(rng),
    round: 1,
    score: {host: 0, guest: 0},
    winner: null,
    last: null, // 上一轮结果 {role, early, ms}
    lastAt: 0,
    seq: 0
  }
}

/**
 * 现在是不是「可以拍」的时刻。
 * 按时间算而不是只看 phase：客人拍下的瞬间房主可能还没来得及把状态广播成 'go'。
 */
export function isGo(state, now) {
  if (!state || state.winner || state.phase === 'over') return false
  return state.phase === 'go' || (state.phase === 'wait' && now >= state.goAt)
}

/** 房主：等待时间到了就亮灯。返回 {state, changed} */
export function tick(state, now) {
  if (!state || state.phase !== 'wait' || state.winner || now < state.goAt) {
    return {state, changed: false}
  }
  return {state: {...state, phase: 'go', seq: state.seq + 1}, changed: true}
}

/**
 * 有人拍了一下。返回 {ok, state, event, error}。
 * event: 'early'（抢跑，扣分重等）| 'win'（抢到这一轮）| 'over'（拿下这一局）
 */
export function buzz(state, role, now, rng = Math.random) {
  if (!state || state.winner || state.phase === 'over') {
    return {ok: false, error: '这一局已经结束'}
  }
  if (state.last && now - state.lastAt < GRACE_MS) {
    return {ok: false, error: '慢了一步'}
  }

  const next = {...state, score: {...state.score}, seq: state.seq + 1, lastAt: now}
  if (!isGo(state, now)) {
    next.score[role] = Math.max(0, next.score[role] - 1)
    next.last = {role, early: true, ms: Math.round(now - state.goAt)}
    next.phase = 'wait'
    next.goAt = now + waitMs(rng)
    return {ok: true, state: next, event: 'early'}
  }

  next.score[role] += 1
  next.last = {role, early: false, ms: Math.max(0, Math.round(now - state.goAt))}
  if (next.score[role] >= WIN_SCORE) {
    next.phase = 'over'
    next.winner = role
    return {ok: true, state: next, event: 'over'}
  }
  next.phase = 'wait'
  next.round += 1
  next.goAt = now + waitMs(rng)
  return {ok: true, state: next, event: 'win'}
}

/** 结算文案 */
export function noteFor(state) {
  if (!state || !state.winner) return ''
  return `抢答 ${state.score.host} : ${state.score.guest}`
}
