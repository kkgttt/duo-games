// 点格棋纯逻辑（无 DOM / 网络依赖，可直接用 node --test 测试）
// 棋盘是 DOTS × DOTS 个点，相邻两点之间有一条边；
// 把一个格子的四条边都连满，这个格子就归最后连上那条边的人，并继续自己的回合。
export const DOTS = 6
export const BOXES = DOTS - 1
export const EMPTY = 0
export const BLACK = 1
export const WHITE = 2

/**
 * 新开一局。first: 'host' | 'guest'（谁先手，先手执黑）。
 * h / v 是边：0 = 还没连，1 = 黑方连的，2 = 白方连的（>= 1 即已连）。
 * boxes 是格子：0 = 还没占，1 = 归黑方，2 = 归白方。
 */
export function createState({first = 'host', dots = DOTS} = {}) {
  const size = dots > 1 ? dots : DOTS
  const boxes = size - 1
  return {
    t: 'dots',
    dots: size,
    h: new Array(size * boxes).fill(EMPTY),
    v: new Array(boxes * size).fill(EMPTY),
    boxes: new Array(boxes * boxes).fill(EMPTY),
    turn: first === 'guest' ? 'guest' : 'host',
    first: first === 'guest' ? 'guest' : 'host',
    lastEdge: null, // {type, r, c} | null
    winner: null, // 'host' | 'guest' | 'draw' | null
    moves: 0
  }
}

/** 先手执黑 */
export function stoneOf(role, first = 'host') {
  return role === first ? BLACK : WHITE
}

/** 某个颜色属于哪一方 */
export function roleOfStone(state, stone) {
  const first = state && state.first === 'guest' ? 'guest' : 'host'
  if (stone === BLACK) return first
  return first === 'host' ? 'guest' : 'host'
}

/** 另一方 */
export function otherRole(role) {
  return role === 'host' ? 'guest' : 'host'
}

/** 边在数组里的下标：横向 h(r,c) = r*(dots-1)+c，纵向 v(r,c) = r*dots+c */
export function edgeIndex(state, type, r, c) {
  const dots = state.dots
  return type === 'h' ? r * (dots - 1) + c : r * dots + c
}

/** 边的唯一标识（存日志、比较用） */
export function edgeKey(type, r, c) {
  return type + ':' + r + ':' + c
}

/** 这条边在棋盘上吗 */
export function inBounds(state, type, r, c) {
  if (!state) return false
  const dots = state.dots
  if (type === 'h') return r >= 0 && r < dots && c >= 0 && c < dots - 1
  if (type === 'v') return r >= 0 && r < dots - 1 && c >= 0 && c < dots
  return false
}

/** 这条边已经连过了吗 */
export function isEdgeSet(state, type, r, c) {
  if (!inBounds(state, type, r, c)) return false
  return state[type][edgeIndex(state, type, r, c)] !== EMPTY
}

/** 格子 (br,bc) 在 boxes 数组里的下标 */
export function boxIndex(state, br, bc) {
  const boxes = state.dots - 1
  return br * boxes + bc
}

/** 格子 (br,bc) 的四条边 */
export function boxEdges(state, br, bc) {
  return [
    {type: 'h', r: br, c: bc},
    {type: 'h', r: br + 1, c: bc},
    {type: 'v', r: br, c: bc},
    {type: 'v', r: br, c: bc + 1}
  ]
}

/** 格子 (br,bc) 已经连了几条边 */
export function boxSides(state, br, bc) {
  const edges = boxEdges(state, br, bc)
  let n = 0
  for (let i = 0; i < edges.length; i++) {
    if (isEdgeSet(state, edges[i].type, edges[i].r, edges[i].c)) n++
  }
  return n
}

/** 这条边挨着的格子（最多两个） */
export function adjacentBoxes(state, type, r, c) {
  const list = []
  const boxes = state.dots - 1
  if (type === 'h') {
    if (r - 1 >= 0) list.push([r - 1, c])
    if (r <= boxes - 1) list.push([r, c])
  } else if (type === 'v') {
    if (c - 1 >= 0) list.push([r, c - 1])
    if (c <= boxes - 1) list.push([r, c])
  }
  return list
}

/** 连这条边会补全哪几个格子 */
export function completedBoxes(state, type, r, c) {
  if (!inBounds(state, type, r, c)) return []
  if (isEdgeSet(state, type, r, c)) return []
  const out = []
  const around = adjacentBoxes(state, type, r, c)
  for (let i = 0; i < around.length; i++) {
    // 已经有三条边的格子，连上这条就凑满四条
    if (boxSides(state, around[i][0], around[i][1]) === 3) out.push([around[i][0], around[i][1]])
  }
  return out
}

/** 连这条边会补全几个格子 */
export function boxesCompleted(state, type, r, c) {
  return completedBoxes(state, type, r, c).length
}

/**
 * 连这条边会让对方白捡几个格子（把某个格子补到第三面的格子数）。
 * 连出去等于送对手一格，所以这是「别送第三面」的判断依据。
 */
export function boxesOpened(state, type, r, c) {
  if (!inBounds(state, type, r, c)) return 0
  if (isEdgeSet(state, type, r, c)) return 0
  let n = 0
  const around = adjacentBoxes(state, type, r, c)
  for (let i = 0; i < around.length; i++) {
    if (boxSides(state, around[i][0], around[i][1]) === 2) n++
  }
  return n
}

/** 棋盘上一共有多少条边 */
export function totalEdges(state) {
  const dots = state.dots
  return 2 * dots * (dots - 1)
}

/** 双方各占了多少格 */
export function score(state) {
  const out = {host: 0, guest: 0}
  if (!state || !state.boxes) return out
  for (let i = 0; i < state.boxes.length; i++) {
    const owner = state.boxes[i]
    if (owner === EMPTY) continue
    out[roleOfStone(state, owner)] += 1
  }
  return out
}

/** 边连完之后按格子数判胜负 */
export function settleWinner(state) {
  const s = score(state)
  if (s.host === s.guest) return 'draw'
  return s.host > s.guest ? 'host' : 'guest'
}

/**
 * 连一条边。返回 {ok, state, error}；失败时 state 是原对象。
 * role: 'host' | 'guest'
 */
export function applyMove(state, role, type, r, c) {
  if (!state) return {ok: false, state, error: '棋局状态不对'}
  if (state.winner) return {ok: false, state, error: '这一局已经结束了'}
  if (state.turn !== role) return {ok: false, state, error: '还没轮到你'}
  if (type !== 'h' && type !== 'v') return {ok: false, state, error: '这条边不存在'}
  if (!inBounds(state, type, r, c)) return {ok: false, state, error: '这条边在棋盘外'}
  if (isEdgeSet(state, type, r, c)) return {ok: false, state, error: '这条边已经连过了'}

  const stone = stoneOf(role, state.first)
  const h = state.h.slice()
  const v = state.v.slice()
  const boxes = state.boxes.slice()
  if (type === 'h') h[edgeIndex(state, 'h', r, c)] = stone
  else v[edgeIndex(state, 'v', r, c)] = stone

  // 补满的格子归自己
  const got = completedBoxes(state, type, r, c)
  for (let i = 0; i < got.length; i++) {
    boxes[boxIndex(state, got[i][0], got[i][1])] = stone
  }

  const moves = state.moves + 1
  const next = {
    ...state,
    h,
    v,
    boxes,
    // 补到了格子就继续自己的回合，没补到就换人
    turn: got.length ? role : otherRole(role),
    lastEdge: {type, r, c},
    moves,
    winner: null
  }
  if (moves >= totalEdges(state)) next.winner = settleWinner(next)
  return {ok: true, state: next}
}
