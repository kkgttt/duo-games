import {TOWN_IDS} from '../games/registry.js'

const newGame = id => TOWN_IDS.includes(id)
const newTrip = trip => newGame(trip?.origin) || trip?.games?.some(newGame)

// 房间快照可能早于伙伴的能力声明抵达。4.0 会立即按 game 查表并渲染。
// 将新游戏的选择只放在扩展字段，旧版在协商期间始终能读到安全的牌桌。
// 正式降级和保存进度交给房主的 syncPeer。原来的 11 款不改变线上格式。
export function packTable(state) {
  if (!state) return state
  const extra = {}
  if (newGame(state.game)) extra.game = state.game
  if (newTrip(state.party)) extra.party = state.party
  if (newTrip(state.lastParty)) extra.lastParty = state.lastParty
  if (Object.values(state.votes || {}).some(newGame)) extra.votes = state.votes
  if (!Object.keys(extra).length) return state
  const base = {...state, townPick:extra}
  for (const key of Object.keys(extra)) base[key] = key === 'game' ? 'gomoku' : null
  return base
}

function unpack(state) {
  if (!state?.townPick) return state
  const {townPick, ...base} = state
  if (newGame(townPick.game)) base.game = townPick.game
  for (const key of ['votes','party','lastParty']) {
    if (townPick[key]) base[key] = townPick[key]
  }
  return base
}

export function tableChannel(wire) {
  return {
    get: () => unpack(wire.get()),
    set: value => wire.set(typeof value === 'function'
      ? raw => {
        const current = unpack(raw)
        const next = value(current)
        return next === current ? raw : packTable(next)
      } : packTable(value)),
    onChange: fn => wire.onChange((raw, meta) => fn(unpack(raw), {...meta, prev:unpack(meta?.prev)}))
  }
}
