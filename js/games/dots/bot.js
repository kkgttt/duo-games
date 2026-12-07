// 点格棋人机：纯逻辑的选边 + 一个「想一下再连」的薄外壳
import {BLACK, edgeIndex, isEdgeSet, boxesCompleted, boxesOpened, adjacentBoxes, boxSides, boxEdges} from './logic.js'

/** 棋盘上所有边的顺序（横边在前，纵边在后，按行排） */
function allEdges(state) {
  const list = []
  const dots = state.dots
  for (let r = 0; r < dots; r++) {
    for (let c = 0; c < dots - 1; c++) list.push({type: 'h', r, c})
  }
  for (let r = 0; r < dots - 1; r++) {
    for (let c = 0; c < dots; c++) list.push({type: 'v', r, c})
  }
  return list
}

function cloneState(state) {
  return {...state, h: state.h.slice(), v: state.v.slice(), boxes: state.boxes.slice()}
}

/** 在副本上连一条边（模拟用，只关心连没连） */
function setEdge(state, type, r, c) {
  if (type === 'h') state.h[edgeIndex(state, 'h', r, c)] = BLACK
  else state.v[edgeIndex(state, 'v', r, c)] = BLACK
}

/** 格子还没连的那条边 */
function missingEdge(state, br, bc) {
  const edges = boxEdges(state, br, bc)
  for (let i = 0; i < edges.length; i++) {
    if (!isEdgeSet(state, edges[i].type, edges[i].r, edges[i].c)) return edges[i]
  }
  return null
}

/**
 * 连上这条边之后，对手能连吃几格（沿着链子往下数）。
 * 做法：先把这条边连上，然后模拟对手把能拿的格子一个一个连走，
 * 看这条链一共能带走多少格。链子越长，送出去越多。
 */
export function chainCost(state, type, r, c) {
  const sim = cloneState(state)
  setEdge(sim, type, r, c)
  const boxes = sim.dots - 1
  const gained = {}
  let guard = 0
  let moved = true
  while (moved && guard++ < 200) {
    moved = false
    for (let br = 0; br < boxes && !moved; br++) {
      for (let bc = 0; bc < boxes && !moved; bc++) {
        if (boxSides(sim, br, bc) !== 3) continue
        const key = br + ':' + bc
        if (gained[key]) continue
        const missing = missingEdge(sim, br, bc)
        if (!missing) continue
        // 对手连上这条边：这个格子归对手
        setEdge(sim, missing.type, missing.r, missing.c)
        gained[key] = true
        // 顺便补满的隔壁格子也归对手
        const around = adjacentBoxes(sim, missing.type, missing.r, missing.c)
        for (let i = 0; i < around.length; i++) {
          if (boxSides(sim, around[i][0], around[i][1]) === 4) {
            gained[around[i][0] + ':' + around[i][1]] = true
          }
        }
        moved = true
      }
    }
  }
  let n = 0
  for (const key in gained) {
    if (gained[key]) n += 1
  }
  return n
}

/**
 * 人机这一步连哪条边。level: 'normal' | 'hard'
 * - 有能补满的格子就补（白捡的不能放过）
 * - 没有能补的边时，先避免送出「第三面」（让对方白捡一格）
 * - hard 会沿着链子数一数，选对手吃得最少的那条；normal 只看眼前，随机挑
 */
export function chooseMove(state, role, level = 'normal', rng = Math.random) {
  if (!state || state.winner || state.turn !== role) return null
  const edges = allEdges(state)
  const free = []
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]
    if (!isEdgeSet(state, e.type, e.r, e.c)) free.push(e)
  }
  if (!free.length) return null

  // ① 能补满格子就补，补得多的优先
  const takes = []
  for (let i = 0; i < free.length; i++) {
    const e = free[i]
    const gain = boxesCompleted(state, e.type, e.r, e.c)
    if (gain > 0) takes.push({edge: e, gain})
  }
  if (takes.length) {
    let best = takes[0].gain
    for (let i = 1; i < takes.length; i++) if (takes[i].gain > best) best = takes[i].gain
    const tied = takes.filter((item) => item.gain === best)
    // 同一档里挑不会顺手送出第三面的那条
    const safe = tied.filter((item) => boxesOpened(state, item.edge.type, item.edge.r, item.edge.c) === 0)
    const pool = safe.length ? safe : tied
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))].edge
  }

  // ② 没有能补的边：别送第三面
  const scored = []
  for (let i = 0; i < free.length; i++) {
    const e = free[i]
    scored.push({
      edge: e,
      opened: boxesOpened(state, e.type, e.r, e.c),
      chain: level === 'hard' ? chainCost(state, e.type, e.r, e.c) : 0
    })
  }

  if (level === 'hard') {
    // hard：沿着链子数长度，送出去越少越好
    scored.sort((a, b) => a.chain - b.chain || a.opened - b.opened)
    return scored[0].edge
  }

  // normal：只看眼前送出去几格，然后随机挑
  let min = scored[0].opened
  for (let i = 1; i < scored.length; i++) if (scored[i].opened < min) min = scored[i].opened
  const pool = scored.filter((item) => item.opened === min)
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))].edge
}

/**
 * 人机外壳：轮到自己（客人座位）时想一下再连。
 * 动作走 ctx.botSend，和真实客人同一个入口。
 */
export function createDotsBot({ctx, level = 'normal'}) {
  let seenMoves = -1
  let timer = 0

  return {
    update() {
      const state = ctx.state()
      if (!state || state.winner || !ctx.live() || state.turn !== 'guest') {
        seenMoves = state ? state.moves : -1
        return
      }
      if (state.moves === seenMoves) return
      seenMoves = state.moves
      const delay = level === 'hard' ? 380 + Math.random() * 260 : 700 + Math.random() * 480
      clearTimeout(timer)
      timer = setTimeout(() => {
        const current = ctx.state()
        if (!current || current.winner || current.turn !== 'guest' || current.moves !== seenMoves) return
        const move = chooseMove(current, 'guest', level)
        if (move) ctx.botSend('dots', {type: move.type, r: move.r, c: move.c})
      }, delay)
    },

    onAction() {},

    destroy() {
      clearTimeout(timer)
    }
  }
}
