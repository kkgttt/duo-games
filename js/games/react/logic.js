// 反应力抢答纯逻辑（无 DOM / 网络依赖）
// 每一轮先等一段随机时间，然后「亮灯」——亮出来的可能是绿灯，也可能是炸弹：
//   - 绿灯：第一个拍的人得 1 分
//   - 炸弹：第一个拍的人扣 1 分（可以扣成负数），所以看到炸弹要忍住
// 灯还没亮就拍算抢跑，扣 1 分（最低 0 分）并重新开始这一轮的等待。
// 亮灯后一直没人拍，这一轮作废、自动进入下一轮。
// 先得 WIN_SCORE 分的人赢下这一局。房主时钟安排亮灯，3.0 由玩家本机计反应时间。

export const WIN_SCORE = 5
export const MIN_WAIT_MS = 1200
export const MAX_WAIT_MS = 3500
/** 刚分出胜负的一小段时间里，后到的拍子直接忽略（不然慢半拍的人会被当成抢跑） */
export const GRACE_MS = 600
/** 亮灯后这么久都没人拍，这一轮作废、自动进入下一轮 */
export const AUTO_NEXT_MS = 2500
/** 这一轮亮出来的是炸弹的概率 */
export const BOMB_CHANCE = 0.3

export function waitMs(rng = Math.random) {
  return MIN_WAIT_MS + Math.floor(rng() * (MAX_WAIT_MS - MIN_WAIT_MS))
}

/** 这一轮亮什么：'go' 绿灯 | 'bomb' 炸弹 */
export function pickKind(rng = Math.random) {
  return rng() < BOMB_CHANCE ? 'bomb' : 'go'
}

/** 新开一局。now 用房主时钟 */
export function createState({now = 0, rng = Math.random, kind = null} = {}) {
  return {
    t: 'react',
    phase: 'wait', // 'wait' 等待 | 'go' 亮灯 | 'over' 结束
    kind: kind === 'go' || kind === 'bomb' ? kind : pickKind(rng), // 这一轮亮什么
    goAt: now + waitMs(rng),
    round: 1,
    score: {host: 0, guest: 0},
    winner: null,
    last: null, // 上一轮结果 {role, early, bomb, timeout, ms}
    lastAt: 0,
    seq: 0
  }
}

/**
 * 现在是不是「亮着灯」的时刻。
 * 按时间算而不是只看 phase：客人拍下的瞬间房主可能还没来得及把状态广播成 'go'。
 */
export function isGo(state, now) {
  if (!state || state.winner || state.phase === 'over') return false
  return state.phase === 'go' || (state.phase === 'wait' && now >= state.goAt)
}

/**
 * 房主：推进时间。返回 {state, changed}
 * - 等待时间到了就亮灯
 * - 亮灯后 AUTO_NEXT_MS 没人拍：这一轮作废，进入下一轮
 */
export function tick(state, now, rng = Math.random) {
  if (!state || state.winner || state.phase === 'over') return {state, changed: false}
  if (state.phase === 'wait') {
    if (now < state.goAt) return {state, changed: false}
    return {state: {...state, phase: 'go', seq: state.seq + 1}, changed: true}
  }
  if (state.phase === 'go' && now >= state.goAt + AUTO_NEXT_MS) {
    return {
      state: {
        ...state,
        phase: 'wait',
        round: state.round + 1,
        kind: pickKind(rng),
        goAt: now + waitMs(rng),
        last: {role: null, timeout: true, ms: AUTO_NEXT_MS},
        lastAt: now,
        seq: state.seq + 1
      },
      changed: true
    }
  }
  return {state, changed: false}
}

/**
 * 有人拍了一下。返回 {ok, state, event, error}。
 * event: 'early'（抢跑，扣分重等）| 'win'（抢到绿灯）| 'bomb'（拍到炸弹，扣分）| 'over'（拿下这一局）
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
    const deducted = next.score[role] > 0
    if (deducted) next.score[role]--
    next.last = {role, early: true, deducted, ms: Math.round(now - state.goAt)}
    next.phase = 'wait'
    next.kind = pickKind(rng)
    next.goAt = now + waitMs(rng)
    return {ok: true, state: next, event: 'early'}
  }

  const ms = Math.max(0, Math.round(now - state.goAt))
  if (state.kind === 'bomb') {
    // 拍到炸弹：扣 1 分（可以扣成负数），这一轮结束
    next.score[role] -= 1
    next.last = {role, early: false, bomb: true, ms}
    next.phase = 'wait'
    next.round += 1
    next.kind = pickKind(rng)
    next.goAt = now + waitMs(rng)
    return {ok: true, state: next, event: 'bomb'}
  }

  next.score[role] += 1
  next.last = {role, early: false, ms}
  if (next.score[role] >= WIN_SCORE) {
    next.phase = 'over'
    next.winner = role
    return {ok: true, state: next, event: 'over'}
  }
  next.phase = 'wait'
  next.round += 1
  next.kind = pickKind(rng)
  next.goAt = now + waitMs(rng)
  return {ok: true, state: next, event: 'win'}
}

/** 结算文案 */
export function noteFor(state) {
  if (!state || !state.winner) return ''
  return `抢答 ${state.score.host} : ${state.score.guest}`
}

// 两台设备只比较“按下减亮灯”的本地耗时，不比较彼此的系统时钟。
// 窗口在房主收到首个有效成绩时开启，角色由连接身份决定。
export const JUDGE_MS = 250

export function sampleBuzz(state, startedAt, elapsed) {
  return {startedAt, round: state.round, signal: state.goAt, ms: Math.round(elapsed)}
}

export function collectBuzz(state, startedAt, pending, role, packet, now, clock) {
  if (!state || state.winner || state.phase === 'over' || !packet || !['host', 'guest'].includes(role) ||
      packet.startedAt !== startedAt || packet.round !== state.round || packet.signal !== state.goAt ||
      !Number.isInteger(packet.ms) || packet.ms < -MAX_WAIT_MS || packet.ms >= AUTO_NEXT_MS ||
      (state.last && now - state.lastAt < GRACE_MS)) return pending
  if (pending && (clock > pending.deadline || pending.times[role] != null)) return pending
  if (!pending && now >= state.goAt + AUTO_NEXT_MS) return null
  if (packet.ms >= 0 && now < state.goAt) return pending
  return {
    round: state.round,
    signal: state.goAt,
    deadline: pending ? pending.deadline : clock + JUDGE_MS,
    times: {...pending?.times, [role]: packet.ms}
  }
}

export function judgeBuzz(state, pending, now, clock, rng = Math.random) {
  if (!pending || !state || state.winner || pending.round !== state.round || pending.signal !== state.goAt) return null
  const {host, guest} = pending.times
  const both = host != null && guest != null
  if (!both && clock < pending.deadline) return null
  const tied = both && host === guest
  const role = guest == null || (host != null && host < guest) ? 'host' : 'guest'
  const ms = pending.times[role]
  const early = ms < 0
  const bomb = !early && state.kind === 'bomb'
  const score = {...state.score}
  const deducted = !tied && (bomb || (early && score[role] > 0))
  if (deducted) score[role]--
  else if (!tied && !early) score[role]++
  const winner = !tied && score[role] >= WIN_SCORE ? role : null
  return {
    ...state,
    score, winner,
    last: {role: tied ? null : role, times: pending.times, ms, tied, early, bomb, deducted},
    lastAt: now,
    seq: state.seq + 1,
    round: winner ? state.round : state.round + 1,
    phase: winner ? 'over' : 'wait',
    kind: winner ? state.kind : pickKind(rng),
    goAt: winner ? state.goAt : now + waitMs(rng)
  }
}
