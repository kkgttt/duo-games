// 画手拿词的「小状态机」（纯逻辑，可单测，不碰 DOM / 网络）。
//
// 背景：答案不能进共享状态，只能用一次性动作发给画手；而动作和状态走不同通道、**不保证顺序**。
// 旧实现一收到新回合的状态就把词清空，于是「动作先到、状态后到」时词会丢——画手看到的是掩码。
// 这里按回合号管理词：只有换回合或离开绘画阶段才丢词，并支持画手主动要词、房主重发直到确认。

/** 初始：还没有词 */
export function createWordLink() {
  return {word: null, round: 0}
}

/** 共享状态更新时调用：只有换回合或离开绘画阶段才丢词 */
export function onState(link, state) {
  if (!state) return link
  if (state.phase !== 'drawing') return {word: null, round: 0}
  if (link.round && link.round !== state.round) return {word: null, round: 0}
  return link
}

/** 收到房主发来的词：收下并记住它属于第几回合 */
export function onWord(link, {word, round} = {}) {
  if (!word) return link
  return {word, round: Number(round) || link.round || 0}
}

/** 画手（客人）现在是不是缺词，需要主动向房主要 */
export function needsWord(link, state, {isHost, role}) {
  if (isHost) return false
  if (!state || state.phase !== 'drawing') return false
  if (state.drawer !== role) return false
  return !link.word || link.round !== state.round
}

/** 房主现在还要不要继续发词（画手是客人、还在画、还没收到确认） */
export function hostShouldSendWord(state, {drawerIsGuest, acked, requestedRound}) {
  if (!state || state.phase !== 'drawing') return false
  if (!drawerIsGuest || state.drawer !== 'guest') return false
  // 只允许本轮画手补领，过期的补发请求也不能发出下轮题目。
  if (requestedRound !== undefined) return requestedRound === state.round
  return !acked
}
