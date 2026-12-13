import {GAMES,GAME_LIST, isGameId} from '../games/registry.js'

// 只同步三个游戏编号、投票和结算摘要。画面及纪念图留在各自的浏览器。
const all = GAME_LIST.map(g => g.id)
const stages = ['pick', 'review', 'active', 'break', 'done']
const winners = ['host', 'guest', 'draw', 'team-win', 'team-loss']

export function playable(st) {
  return st && !st.empty && (!st.party || st.party.stage === 'active')
}

function result(game, winner, variant, round, coopLevel, note) {
  return {
    game, winner, variant, round, coopLevel,
    note: typeof note === 'string' ? Array.from(note).slice(0, 72).join('') : ''
  }
}

// 重连时不带回确认票。未获同意的邀请直接取消，双方可以重新发起。
export function recoverParty(party) {
  if (!party || !Number.isSafeInteger(party.id) || !stages.includes(party.stage)) return null
  const {origin, id, games, stage, results} = party
  if (origin !== null && !isGameId(origin)) return null
  if (!Array.isArray(games) || !Array.isArray(results) ||
      games.length > 3 || !games.every(g => typeof g === 'string' && isGameId(g)) ||
      new Set(games).size !== games.length || results.length > games.length) return null
  if (stage === 'pick' ? games.length > 1 : games.length !== 3) return null
  if (stage === 'done' ? !results.length : results.length === 3) return null
  if ((stage === 'pick' || stage === 'review') && results.length) return null
  if (stage === 'break' && !results.length) return null
  if (!results.every((item, i) => item?.game === games[i] && winners.includes(item.winner) &&
      [item.variant, item.round, item.coopLevel].every(Number.isSafeInteger))) return null
  return {
    origin, id, games, stage, votes: {},
    ...(Array.isArray(party.faces) && party.faces.length === 2 &&
        party.faces.every(x => Number.isInteger(x) && x >= 0 && x < 12) ? {faces:party.faces.slice()} : {}),
    results: results.map(r => result(r.game, r.winner, r.variant, r.round, r.coopLevel, r.note))
  }
}

// 第三款排除已选的两款，重掷时也排除上次的结果。仅在房主端抽一次。
function draw(games, rng, town) {
  const candidates = all.filter(id => !games.includes(id) && (town || !GAMES[id].town))
  return [...games.slice(0, 2), candidates[Math.floor(rng() * candidates.length)]]
}

// 非法操作原样返回；第一张确认票只改变 votes，让同时抵达的第二张票依然有效。
export function selectParty(st, role, action, game, rng = Math.random) {
  const p = st.party
  if (!p) {
    if (st.phase !== 'lobby' || action !== 'join') return p
    return {
      stage: 'offer', id: Math.max(Date.now(), st.ticket), origin: st.empty ? null : st.game,
      games: [], results: [], votes: {[role]: true}
    }
  }
  if (action === 'close') return p.stage === 'done' ? null : p
  if (action === 'end' && p.stage !== 'done') {
    return p.results.length ? {...p, stage: 'done', votes: {}} : null
  }
  if (action === 'cancel' && p.votes[role]) {
    return p.stage === 'offer' ? null : {...p, votes: {}}
  }
  if (p.stage === 'pick' && action === 'pick') {
    if (role !== (p.games.length ? 'guest' : 'host') || typeof game !== 'string' ||
        !isGameId(game) || (!st.town && GAMES[game].town) || p.games.includes(game)) return p
    const games = [...p.games, game]
    return games.length === 1 ? {...p, games} : {...p, stage: 'review', games: draw(games, rng, st.town)}
  }
  if (p.stage === 'review' && action === 'roll') {
    return {...p, games: draw(p.games, rng, st.town), votes: {}}
  }
  const required = {offer: 'join', review: 'confirm', break: 'next'}[p.stage]
  if (!required || required !== action || p.votes[role]) return p
  const votes = {...p.votes, [role]: true}
  if (!votes.host || !votes.guest) return {...p, votes}
  return {...p, stage: p.stage === 'offer' ? 'pick' : 'active', votes: {}}
}

export function settleParty(st, winner, note) {
  const p = st.party
  if (p?.stage !== 'active' || p.games[p.results.length] !== st.game) return p
  const summary = result(st.game, winner, st.variant || 0, st.round, st.coopLevel || 0, note)
  const results = [...p.results, summary]
  return {...p, results, stage: results.length === 3 ? 'done' : 'break', votes: {}}
}
