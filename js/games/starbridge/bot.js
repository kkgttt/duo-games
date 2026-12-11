import {LEVELS, maskAt} from './logic.js'

export function nextBridgeMove(state, role = 'guest') {
  if (!state || state.result) return null
  const i = LEVELS[state.level].cells.findIndex(
    (cell, i) => cell && cell.role === role && maskAt(state, i) !== cell.goal
  )
  return i < 0 ? null : {roundId: state.roundId, i, version: state.turns[i]}
}
