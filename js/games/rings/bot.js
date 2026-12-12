import {MAX_ANGLE, courseFor} from './logic.js'

export function botShot(state, level = 'normal', random = Math.random) {
  const target = courseFor(state.variant).targets[Math.floor(state.seq / 2)]
  const spread = level === 'hard' ? 0.12 : 0.26
  const noise = () => (random() * 2 - 1) * spread
  return {
    roundId: state.roundId,
    seq: state.seq,
    angle: Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, Math.atan2(target.x, target.y) + noise())),
    power: Math.max(0, Math.min(1, (Math.hypot(target.x, target.y) - 0.12) / 0.94 + noise()))
  }
}
