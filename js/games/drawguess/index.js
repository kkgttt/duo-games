import {createState, startRound, applyGuess, applyTimeout, advance, winnerOf, albumResult} from './logic.js'
import {createWordPicker} from './words.js'
import {
  createWordLink,
  onState as linkOnState,
  onWord as linkOnWord,
  needsWord,
  hostShouldSendWord
} from './wordlink.js'
import {createInkLayer, PALETTE, SIZES, albumPrint, reviewAlbum} from './view.js'
import {createHud, createCountdown, createLoop} from '../../core/gamekit.js'
import {BRUSHES} from './history.js'
import {el} from '../../core/ui.js'

const nextWord = createWordPicker()

export function createInitial() {
  return createState()
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const modern = ctx.room()?.features === 3
  const harbor = modern && ctx.room()?.harbor === true
  let serial = 0, packet = 0
  const sessionId = ctx.room()?.startedAt
  const album = modern && ctx.room()?.variant === 1
  const pages = []
  function savePage() {
    if (!state?.result?.word || state.phase !== 'roundEnd') return
    pages[state.round-1] = {canvas: ink.print(), strokes: ink.snapshot(), word: state.result.word, correct: state.result.correct}
  }
  const wordBox = el('div', {class: 'word-box'})
  const canvas = el('canvas', {'aria-label': '画板'})
  const stamp = el('div', {class: 'draw-stamp', 'aria-live': 'polite'})
  const board = el('div', {class: 'draw-canvas-box'}, canvas, stamp)
  const ink = createInkLayer(canvas)

  let color = PALETTE[0]
  let size = SIZES[1]
  let brush = BRUSHES[0]

  const swatches = PALETTE.map((value) =>
    el('button', {
      class: 'swatch',
      style: {color: value},
      'aria-label': `颜色 ${value}`,
      'aria-pressed': String(value === color),
      onclick: () => {
        color = value
        ctx.audio.play('wood')
        for (const node of swatches) node.setAttribute('aria-pressed', String(node === swatches[PALETTE.indexOf(value)]))
      }
    })
  )
  const sizeDots = SIZES.map((value) =>
    el(
      'button',
      {
        class: 'size-dot',
        'aria-label': `笔刷 ${value}`,
        'aria-pressed': String(value === size),
        onclick: () => {
          size = value
          ctx.audio.play('wood')
          for (const node of sizeDots) node.setAttribute('aria-pressed', String(node === sizeDots[SIZES.indexOf(value)]))
        }
      },
      el('i', {style: {width: `${value + 2}px`, height: `${value + 2}px`}})
    )
  )
  function edit(op) {
    if (!canDraw() || drawing || !ink.edit(op)) return
    ctx.send('ink', {seq: ++packet, op, round: state.round, sessionId})
    ctx.audio.play('paper')
    refreshTools()
  }
  const undo = el('button', {type:'button', class:'btn btn--sm', onclick:()=>edit('undo')}, '撤销')
  const redo = el('button', {type:'button', class:'btn btn--sm', onclick:()=>edit('redo')}, '重做')
  const brushes = el('select', {
    class:'brush-menu', 'aria-label':'画笔材质',
    onchange: e => {
      brush = e.target.value
      ctx.audio.play('wood')
    }
  }, BRUSHES.map(name=>el('option',{value:name},name)))
  const widths = el('select', {
    class:'brush-menu', 'aria-label':'画笔粗细',
    onchange:e => {
      size = Number(e.target.value)
      ctx.audio.play('wood')
    }
  }, SIZES.map((value,i)=>el('option',{value,selected:size===value},['细','中','粗'][i])))
  function refreshTools() {
    if (!harbor) return
    undo.disabled = !ink.canUndo
    redo.disabled = !ink.canRedo
    clearBtn.disabled = !ink.strokeCount
  }
  const clearBtn = el(
    'button',
    {
      class: 'btn btn--sm',
      onclick: () => {
        if (!canDraw()) return
        if (harbor) return edit('wipe')
        drawing = false
        current = null
        pending = []
        ink.clear()
        ctx.audio.play('paper')
        ctx.send('inkclear', {round: state.round, sessionId})
      }
    },
    '清空'
  )
  const tools = harbor
    ? el('div', {class:'palette harbor-palette'},
      el('div',{class:'paint-box'},swatches),
      el('div',{class:'brush-tools'}, brushes, widths, undo, redo, clearBtn))
    : el('div',{class:'palette'},swatches,el('div',{class:'brush-tools'},sizeDots,clearBtn))
  refreshTools()

  const input = el('input', {
    class: 'input',
    maxLength: 20,
    placeholder: '输入你猜的词',
    onkeydown: (event) => {
      if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) submitGuess()
    }
  })
  const guessBar = el(
    'div',
    {class: 'guess-bar'},
    input,
    el('button', {class: 'btn btn--primary', onclick: () => submitGuess()}, '猜')
  )
  const log = el('div', {class: 'guess-log'})

  const wrap = el('div', {class: 'draw-wrap'}, wordBox, board, tools, guessBar, log)
  container.append(hud.node, wrap)
  const countdown = createCountdown(ctx, board)

  let state = null
  let link = createWordLink() // 答案只有房主和当前画手知道
  let wordAcked = false // 房主：画手是否确认收到词
  let lastReqAt = 0 // 画手：上次主动要词的时间（别刷屏）
  let advanceAt = 0
  let starting = false
  let ended = false

  const amDrawer = () => Boolean(state && state.drawer === ctx.role)
  const canDraw = () => amDrawer() && state.phase === 'drawing' && ctx.live()

  /* ---------- 显示 ---------- */

  function updateWordBox() {
    if (!state || state.phase === 'idle') return wordBox.replaceChildren(state?.round ? '交换画笔…' : '准备画具…')
    const reveal = state.phase === 'roundEnd' && state.result
    wordBox.classList.toggle('is-revealed', Boolean(reveal))
    if (reveal) {
      if (wordBox.dataset.revealedRound === String(state.round)) return
      wordBox.dataset.revealedRound = String(state.round)
      return wordBox.replaceChildren(
        el('span', null, state.result.word),
        el('small', null, state.result.correct ? '猜中了' : '时间到')
      )
    }
    if (amDrawer()) {
      if (link.word && link.round === state.round) {
        return wordBox.replaceChildren(el('span', null, link.word), el('small', null, '你来画'))
      }
      if (state.phase === 'drawing') {
        // 词还在路上：给个中间态，别让画手以为没题目
        return wordBox.replaceChildren(el('span', null, '正在获取题目…'), el('small', null, '你来画'))
      }
    }
    return wordBox.replaceChildren(
      el('span', null, state.masked || '＿'),
      el('small', null, `${state.category} · ${state.wordLen} 个字`)
    )
  }

  function updateHud() {
    hud.setPlayers()
    hud.setLabel(state ? `回合 ${Math.max(1, state.round)}/${state.totalRounds}` : '')
    if (album && state) {
      const hits = albumResult(state).hits
      hud.setLabel('画册 ' + Math.max(1, state.round) + '/2')
      hud.setScore(hits, hits)
    } else hud.setRoleScores(state?.points)
    if (!state || state.phase === 'idle') return hud.setTurn('准备中', false)
    if (state.phase === 'roundEnd') return hud.setTurn(album ? '共同猜中 ' + albumResult(state).hits + ' 幅' : '回合结束', false)
    hud.setTurn(amDrawer() ? '你来画' : '你来猜', true)
  }

  function updateRoles() {
    tools.hidden = !amDrawer()
    guessBar.hidden = amDrawer()
    updateWordBox()
    updateHud()
  }

  function appendLog(text, correct) {
    const node = el('div', {class: correct ? 'is-right' : ''}, text)
    log.append(node)
    while (log.children.length > 12) log.firstChild.remove()
    log.scrollTop = log.scrollHeight
  }

  /* ---------- 房主：回合管理 ---------- */

  /** 房主把词发给画手（客人）。动作可能丢、也可能比状态先到，所以确认前会周期性重发 */
  function sendWordToDrawer(requestedRound) {
    if (!ctx.isHost || !state || !link.word || !ctx.otherId) return
    if (link.round !== state.round) return
    if (!hostShouldSendWord(state, {drawerIsGuest: state.drawer === 'guest', acked: wordAcked, requestedRound})) return
    ctx.send('word', {word: link.word, round: link.round, sessionId}, {target: ctx.otherId})
  }

  async function hostStartRound() {
    if (starting) return
    starting = true
    try {
      const current = ctx.state()
      const round = current.round + 1
      // 先手决定第 1 回合谁画（准备阶段双方同意后可以交换）
      const first = ctx.room()?.first === 'guest' ? 'guest' : 'host'
      const order = first === 'guest' ? ['guest', 'host'] : ['host', 'guest']
      const drawer = order[(round - 1) % 2]
      const picked = nextWord()
      link = {word: picked.w, round}
      wordAcked = false
      await ctx.setState(
        startRound(current, {round, drawer, word: picked.w, category: picked.c, now: ctx.now()})
      )
      sendWordToDrawer()
    } finally {
      starting = false
    }
  }

  function hostJudge(text, role, round) {
    const current = ctx.state()
    if (!current || current.phase !== 'drawing' || !link.word) return
    if (role === current.drawer || link.round !== current.round || !ctx.live()) return
    const now = ctx.now()
    if (now >= current.endsAt) return hostTick()
    const result = applyGuess(current, {word: link.word, guess: text, now, round})
    if (!result.ok) return
    if (result.correct) {
      ctx.send('guessres', {text, correct: true, points: result.points, round: current.round, sessionId})
      appendLog(text, true)
      ctx.setState(result.state)
    } else {
      ctx.send('guessres', {text, correct: false, round: current.round, sessionId})
      appendLog(text, false)
      ctx.audio.play('wrong')
    }
  }

  function hostTick() {
    const current = ctx.state()
    if (!current || ended || starting || !ctx.live()) return
    if (current.phase === 'idle') {
      hostStartRound()
      return
    }
    if (current.phase === 'drawing' && ctx.now() >= current.endsAt) {
      const result = applyTimeout(current, {word: link.word})
      if (result.ok) ctx.setState(result.state)
      return
    }
    if (current.phase === 'roundEnd') {
      if (!advanceAt) {
        advanceAt = ctx.now() + 2600
      } else if (ctx.now() >= advanceAt) {
        advanceAt = 0
        const next = advance(current)
        if (next.done) {
          ended = true
          if (album) {
            const result = albumResult(current)
            ctx.endRound(result.winner, result.note)
            return
          }
          const winner = winnerOf(current)
          const note =
            winner === 'draw'
              ? '双方得分相同'
              : `得分 ${current.points.host} : ${current.points.guest}`
          ctx.endRound(winner, note)
        } else {
          ctx.setState(next.state)
        }
      }
    }
  }

  /* ---------- 猜词 ---------- */

  function submitGuess() {
    const text = input.value.trim()
    if (!text || !state || state.phase !== 'drawing' || !ctx.live() || amDrawer()) return
    input.value = ''
    if (ctx.isHost) hostJudge(text, ctx.role, state.round)
    else ctx.send('guess', {text, round: state.round, sessionId})
  }

  /* ---------- 画板输入 ---------- */

  let drawing = false
  let current = null
  let pending = []
  let lastSend = 0

  function pointOf(event) {
    const rect = canvas.getBoundingClientRect()
    const unit = v => Math.max(0, Math.min(1, v))
    return [unit((event.clientX - rect.left) / Math.max(1,rect.width)), unit((event.clientY - rect.top) / Math.max(1,rect.height))]
  }

  function flushInk(force = false) {
    if (!pending.length) return
    const now = performance.now()
    if (!force && now - lastSend < 50) return
    // 每包首点承接上一包末点，慢网络上也不会断笔。
    const offset = current.p.length - pending.length
    if (offset > 0) pending.unshift(current.p[offset - 1])
    const meta = harbor ? {brush:current.brush, serial:current.serial, offset:Math.max(0, offset-1), seq:++packet} : {}
    ctx.send('ink', {c: current.c, s: current.s, p: pending, aspect: current.aspect, round: state.round, sessionId, ...meta})
    pending = []
    lastSend = now
  }

  function onPointerDown(event) {
    if (!canDraw() || event.isPrimary === false || drawing) return
    canvas.setPointerCapture?.(event.pointerId)
    drawing = true
    const point = pointOf(event)
    current = {c: color, s: size, p: [point], id: event.pointerId}
    if (modern) current.aspect = canvas.width / Math.max(1, canvas.height)
    if (harbor) {
      current.brush = brush
      current.serial = ++serial
    }
    ink.add(current)
    refreshTools()
    pending = [point]
  }

  function onPointerMove(event) {
    if (!drawing || current?.id !== event.pointerId || !canDraw()) return
    const point = pointOf(event)
    ink.extend(current, point)
    pending.push(point)
    if (pending.length >= 96) flushInk(true)
  }

  function onPointerUp(event) {
    if (!drawing || current?.id !== event.pointerId) return
    drawing = false
    flushInk(true)
    current = null
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('pointerleave', onPointerUp)
  canvas.addEventListener('contextmenu', (event) => event.preventDefault())

  const onResize = () => ink.resize()
  window.addEventListener('resize', onResize)
  const boardObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null
  boardObserver?.observe(board)
  ink.resize()

  const loop = createLoop(() => {
    countdown.update()
    if (drawing) flushInk()
    if (state && state.phase === 'drawing') {
      const remain = Math.max(0, state.endsAt - ctx.now())
      hud.setTimer(`${Math.ceil(remain / 1000)}s`)
    } else {
      hud.setTimer('')
    }
  })
  loop.start()
  // 房主的回合推进用定时器，不依赖 rAF（后台标签页也能推进）
  const hostTimer = setInterval(() => {
    if (ctx.isHost) hostTick()
  }, 250)
  // 房主：画手确认收到词之前每 1.5 秒重发一次（动作可能丢，也可能比状态先到）
  const wordTimer = setInterval(() => {
    if (ctx.isHost) sendWordToDrawer()
  }, 1500)
  updateRoles()

  return {
    review() {
      if (!harbor || !album) return null
      savePage()
      return reviewAlbum(pages,ctx.fx.reduced)
    },
    postcard() {
      savePage()
      return albumPrint(pages, album ? '双人画册 · 猜中 ' + albumResult(state).hits + ' 幅' : '双人画室 · 轮流画猜')
    },
    onState(next, prev) {
      if (next?.t !== 'drawguess') return
      if (state?.phase === 'roundEnd' && next.phase !== 'roundEnd') savePage()
      state = next
      const newRound = !prev || prev.round !== next.round
      if (newRound || (prev.phase !== 'drawing' && next.phase === 'drawing')) {
        ink.clear()
        refreshTools()
        log.replaceChildren()
        stamp.classList.remove('is-visible')
        stamp.textContent = ''
        input.value = ''
        advanceAt = 0
      }
      if (newRound) wordAcked = false
      // 按回合号管理词：只有换回合或离开绘画阶段才丢词，动作先到也不会被清掉
      link = linkOnState(link, next)
      if (next.phase === 'roundEnd' && next.result && prev?.phase === 'drawing') {
        if (drawing && harbor) flushInk(true)
        drawing = false
        pending = []
        current = null
        input.blur()
        ctx.audio.play(next.result.correct ? 'correct' : 'wrong')
        if (next.result.correct) {
          stamp.textContent = album ? '默契 +1' : `猜中了 +${next.result.points}`
          stamp.classList.add('is-visible')
          const rect = stamp.getBoundingClientRect()
          ctx.fx.burst(rect.left + rect.width / 2, rect.top + rect.height / 2, '#db5943', 12, 'ink')
          ctx.haptics.buzz([20, 40, 20])
        }
      }
      // 画手缺词（动作丢了、或中途重连）就主动向房主要
      if (needsWord(link, next, {isHost: ctx.isHost, role: ctx.role})) {
        const now = performance.now()
        if (now - lastReqAt > 1200) {
          lastReqAt = now
          ctx.send('wordreq', {round: next.round, sessionId})
        }
      }
      updateRoles()
    },

    onPhase() {
      updateRoles()
    },

    onAction(name, data, from) {
      if (modern && data?.sessionId !== sessionId) return
      if (modern && ['ink','inkclear','guess','guessres'].includes(name) && data?.round !== state?.round) return
      if (name === 'ink') {
        if (harbor) {
          if (from !== ctx.otherId || !state || ctx.roleOf(from) !== state.drawer || state.phase === 'idle') return
          if (!data?.op && (!Array.isArray(data?.p) || !data.p.length || data.p.length > 97 ||
              !data.p.every(p => Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) ||
              !SIZES.includes(data.s) || !PALETTE.includes(data.c))) return
          ink.receive(data)
          return
        }
        if (ctx.roleOf(from) === state?.drawer && (!data?.round || data.round === state.round) && data?.p?.length) {
          if (!Array.isArray(data.p) || !data.p.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) return
          if (!PALETTE.includes(data.c) || !SIZES.includes(data.s)) return
          const aspect = modern && Number.isFinite(data.aspect) && data.aspect > 0 ? data.aspect : undefined
          ink.add({c: data.c, s: data.s, p: data.p, aspect})
        }
      } else if (name === 'inkclear' && !harbor) {
        if (ctx.roleOf(from) === state?.drawer && (!data?.round || data.round === state.round)) ink.clear()
      } else if (name === 'word') {
        if (from === ctx.hostId && data?.word && Number(data.round) >= (state?.round ?? 0)) {
          link = linkOnWord(link, data)
          // 确认收到（只有对上当前回合才确认，避免给上一回合的词背书）
          if (amDrawer() && state.phase === 'drawing' && state.round === link.round) {
            ctx.send('wordack', {round: link.round, sessionId})
          }
          updateWordBox()
        }
      } else if (name === 'wordack' && ctx.isHost) {
        if (from === ctx.otherId && Number(data?.round) === link.round) wordAcked = true
      } else if (name === 'wordreq' && ctx.isHost) {
        // 画手说没词：不管之前有没有确认过，立刻重发
        if (from === ctx.otherId) sendWordToDrawer(Number(data?.round))
      } else if (name === 'guess' && ctx.isHost) {
        if (from === ctx.otherId) hostJudge(String(data?.text || '').slice(0,20), ctx.roleOf(from), data?.round)
      } else if (name === 'guessres' && from === ctx.hostId) {
        appendLog(String(data?.text || ''), Boolean(data?.correct))
        if (!data?.correct) ctx.audio.play('wrong')
      }
    },

    destroy() {
      loop.destroy()
      clearInterval(hostTimer)
      clearInterval(wordTimer)
      countdown.destroy()
      hud.destroy()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerUp)
      window.removeEventListener('resize', onResize)
      boardObserver?.disconnect()
      container.replaceChildren()
    }
  }
}
