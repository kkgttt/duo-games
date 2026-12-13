const N = 1,
  E = 2,
  S = 4,
  W = 8
const DIRS = [
  [N, -1, 0, S],
  [E, 0, 1, W],
  [S, 1, 0, N],
  [W, 0, -1, E]
]

// 坐标按行编号 0..24。每个岔道由主路上一块三通桥片引出，岔道本身无需转动。
const charts = [
  ['浅湾初航', [10, 11, 6, 7, 8, 13, 14], W, E, [1, 1, 0, 1, 2, 0, 0]],
  ['月牙港', [20, 15, 16, 17, 12, 7, 8, 3, 4], S, E, [1, 2, 1, 0, 1, 1, 2, 0, 1]],
  ['双灯海峡', [5, 6, 11, 16, 17, 12, 13, 8, 9], W, E, [0, 2, 1, 1, 3, 1, 2, 1, 1]],
  ['雾中岔口', [0, 1, 6, 7, 12, 11, 16, 17, 18, 19],
    W, E, [1, 1, 2, 2, 1, 0, 1, 0, 1, 1], [[7, 8, 3]]],
  ['潮汐渡口', [24, 19, 14, 13, 8, 7, 6, 11, 10, 5],
    S, W, [1, 1, 1, 3, 2, 1, 1, 0, 2, 2], [[13, 18, 17], [6, 1]]],
  ['弦月回廊', [2, 7, 6, 5, 10, 15, 16, 17, 12, 13, 14, 9],
    N, E, [1, 3, 1, 1, 0, 2, 1, 1, 2, 0, 2, 2], [[17, 22, 23], [6, 1]]],
  ['鲸歌暗礁', [15, 16, 11, 6, 7, 12, 13, 18, 19, 14, 9, 4],
    W, N, [1, 2, 0, 1, 3, 1, 2, 2, 2, 1, 1, 1], [[6, 5], [7, 2, 3], [18, 23]]],
  ['星尘漩涡', [4, 9, 8, 7, 12, 13, 18, 17, 22, 21, 16, 11, 6, 5],
    E, W, [2, 1, 1, 3, 2, 1, 0, 1, 2, 3, 2, 1, 1, 1], [[7, 2, 1], [13, 14], [16, 15, 20]]],
  ['极夜归航', [20, 15, 16, 21, 22, 17, 12, 11, 6, 7, 8, 13, 14, 9, 4, 3],
    S, N, [1, 2, 2, 0, 1, 1, 2, 1, 3, 2, 1, 2, 1, 0, 1, 3], [[6, 1, 0], [17, 18, 23], [15, 10, 5], [7, 2]]]
]

function towards(from, to) {
  return {'-5': N, 1: E, 5: S, '-1': W}[to - from]
}

export function rotate(mask, times = 1) {
  for (let i = 0; i < (times + 4) % 4; i++) mask = ((mask << 1) & 15) | (mask >> 3)
  return mask
}

export const LEVELS = charts.map(([name, path, entry, exit, offsets, branches = []], level) => {
  const cells = Array(25).fill(null)
  path.forEach((cell, i) => {
    let goal =
      (i ? towards(cell, path[i - 1]) : entry) | (i + 1 < path.length ? towards(cell, path[i + 1]) : exit)
    for (const [junction, next] of branches) {
      if (cell === junction) goal |= towards(cell, next)
    }
    cells[cell] = {role: i % 2 ? 'guest' : 'host', mask: rotate(goal, -offsets[i]), goal}
  })
  for (const branch of branches) {
    for (let i = 1; i < branch.length; i++) {
      const cell = branch[i]
      const mask = towards(cell, branch[i - 1]) | (i + 1 < branch.length ? towards(cell, branch[i + 1]) : 0)
      const role = cells[branch[i - 1]].role === 'host' ? 'guest' : 'host'
      cells[cell] = {role, mask, goal: mask}
    }
  }
  return {
    name,
    chapter: ['浅湾', '月港', '深海'][Math.floor(level / 3)],
    cells,
    start: path[0],
    end: path[path.length - 1],
    entry,
    exit,
    budget: offsets.reduce((sum, n) => sum + n, 0) + 3
  }
})

export function createState(level = 0, roundId = 0) {
  level = Number.isInteger(level) && LEVELS[level] ? level : 0
  return {t: 'starbridge', roundId, level, turns: Array(25).fill(0), left: LEVELS[level].budget, result: null}
}

export function maskAt(state, i) {
  const cell = LEVELS[state.level].cells[i]
  return cell ? rotate(cell.mask, state.turns[i] % 4) : 0
}

export function litCells(state, route) {
  const map = LEVELS[state.level]
  const lit = new Set()
  if (!(maskAt(state, map.start) & map.entry)) return lit
  const queue = [map.start]
  lit.add(map.start)
  if (route) route[map.start] = {from: null, depth: 0}
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]
    for (const [bit, dr, dc, back] of DIRS) {
      const row = Math.floor(i / 5) + dr,
        col = (i % 5) + dc
      if (row < 0 || row > 4 || col < 0 || col > 4 || !(maskAt(state, i) & bit)) continue
      const next = row * 5 + col
      if (!lit.has(next) && maskAt(state, next) & back) {
        lit.add(next)
        if (route) route[next] = {from: i, depth: route[i].depth + 1}
        queue.push(next)
      }
    }
  }
  return lit
}

// 回溯 BFS 主航道，排除已经点亮但未通向灯塔的支路。
export function sailingPath(state, route) {
  if (state.result !== 'team-win') return []
  const path = []
  let i = LEVELS[state.level].end
  while (i != null) {
    path.unshift(i)
    i = route[i].from
  }
  return path
}

export function applyTurn(state, role, move) {
  if (!state || state.t !== 'starbridge' || state.result || !move || move.roundId !== state.roundId)
    return state
  const {i, version} = move
  const map = LEVELS[state.level]
  if (!Number.isInteger(i) || map.cells[i]?.role !== role || state.turns[i] !== version) return state
  const turns = state.turns.slice()
  turns[i]++
  const next = {...state, turns, left: state.left - 1}
  if (litCells(next).has(map.end) && maskAt(next, map.end) & map.exit) next.result = 'team-win'
  else if (!next.left) next.result = 'team-loss'
  return next
}

// 提示只是轻敲桥片，不改变棋盘和共享步数。双方各自核对冷却时间和桥片版本。
export function canNudge(state, role, move, now, last) {
  if (!state || !move || state.result || move.roundId !== state.roundId || !Number.isInteger(move.i)) return false
  const cell = LEVELS[state.level].cells[move.i]
  return Boolean(cell && cell.role !== role && state.turns[move.i] === move.version && now - last >= 2000)
}
