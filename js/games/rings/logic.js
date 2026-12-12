// 以出手线中点为原点，坐标与屏幕像素、网络延迟无关。
export const TARGETS = [
  {name: '苔绿湾', x: -0.09, y: 0.53},
  {name: '珊瑚滩', x: 0.27, y: 0.66},
  {name: '蓝石码头', x: -0.31, y: 0.73},
  {name: '落日角', x: 0.16, y: 0.84},
  {name: '远帆岛', x: -0.04, y: 0.94}
]

export const COURSES = [
  {name: '海湾码头', targets: TARGETS},
  {
    name: '青竹庭院',
    targets: [
      {name: '石阶', x: 0.17, y: 0.47},
      {name: '竹影', x: -0.27, y: 0.58},
      {name: '小池', x: 0.04, y: 0.76},
      {name: '廊下', x: 0.39, y: 0.68},
      {name: '望月亭', x: -0.33, y: 0.89}
    ]
  },
  {
    name: '落日沙丘',
    targets: [
      {name: '风纹', x: -0.19, y: 0.42},
      {name: '驼铃', x: 0.3, y: 0.51},
      {name: '绿洲', x: -0.39, y: 0.65},
      {name: '赤岩', x: -0.16, y: 0.81},
      {name: '落日峰', x: 0.43, y: 0.88}
    ]
  }
]

export function courseFor(variant) {
  return Number.isInteger(variant) && COURSES[variant] ? COURSES[variant] : COURSES[0]
}

export const MAX_ANGLE = 0.64
export const RADII = [0.065, 0.135, 0.215]

export function createState(roundId = 0, variant = 0) {
  if (!Number.isInteger(variant) || !COURSES[variant]) variant = 0
  return {t: 'rings', roundId, variant, seq: 0, score: {host: 0, guest: 0}, shots: [], winner: null}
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
  const {targets} = courseFor(state.variant)
  const point = landing(angle, power)
  const points = scoreShot(targets[target], point)
  const score = {...state.score, [role]: state.score[role] + points}
  const seq = state.seq + 1
  const winner =
    seq === targets.length * 2
      ? score.host === score.guest
        ? 'draw'
        : score.host > score.guest
          ? 'host'
          : 'guest'
      : null
  return {...state, seq, score, shots: [...state.shots, {role, target, ...point, points}], winner}
}

// 双方轮流先投，复盘按目标编号聚合，而非按奇偶顺序区分玩家。
export function recapRounds(state) {
  return courseFor(state.variant).targets.map((target,i) => ({
    target,
    host: state.shots.find(s => s.target === i && s.role === 'host'),
    guest: state.shots.find(s => s.target === i && s.role === 'guest')
  }))
}
