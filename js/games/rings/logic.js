// 以出手线中点为原点，坐标与屏幕像素、网络延迟无关。
export const TARGETS = [
  {name: '苔绿湾', x: -0.09, y: 0.53},
  {name: '珊瑚滩', x: 0.27, y: 0.66},
  {name: '蓝石码头', x: -0.31, y: 0.73},
  {name: '落日角', x: 0.16, y: 0.84},
  {name: '远帆岛', x: -0.04, y: 0.94}
]
export const MAX_ANGLE = 0.64
export const RADII = [0.065, 0.135, 0.215]

export function createState(roundId = 0) {
  return {t: 'rings', roundId, seq: 0, score: {host: 0, guest: 0}, shots: [], winner: null}
}

export function roleAt(seq) {
  const first = Math.floor(seq / 2) % 2 === 0 ? 'host' : 'guest'
  return seq % 2 === 0 ? first : first === 'host' ? 'guest' : 'host'
}

export function aimAt(ms) {
  return MAX_ANGLE * Math.sin(ms / 620)
}
export function powerAt(ms) {
  return Math.max(0, Math.min(1, ms / 1150))
}

export function landing(angle, power) {
  const distance = 0.12 + 0.94 * power
  return {x: Math.sin(angle) * distance, y: Math.cos(angle) * distance}
}

export function scoreShot(target, point) {
  const distance = Math.hypot(target.x - point.x, target.y - point.y)
  const zone = RADII.findIndex(radius => distance <= radius)
  return zone < 0 ? 0 : 3 - zone
}

export function applyShot(state, role, move) {
  if (
    !state ||
    state.t !== 'rings' ||
    state.winner ||
    !move ||
    move.roundId !== state.roundId ||
    move.seq !== state.seq ||
    roleAt(state.seq) !== role
  )
    return state
  const {angle, power} = move
  if (
    !Number.isFinite(angle) ||
    Math.abs(angle) > MAX_ANGLE ||
    !Number.isFinite(power) ||
    power < 0 ||
    power > 1
  )
    return state
  const target = Math.floor(state.seq / 2)
  const point = landing(angle, power)
  const points = scoreShot(TARGETS[target], point)
  const score = {...state.score, [role]: state.score[role] + points}
  const seq = state.seq + 1
  const winner =
    seq === TARGETS.length * 2
      ? score.host === score.guest
        ? 'draw'
        : score.host > score.guest
          ? 'host'
          : 'guest'
      : null
  return {...state, seq, score, shots: [...state.shots, {role, target, ...point, points}], winner}
}
