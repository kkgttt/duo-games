import {createState, startRound, applyGuess, applyTimeout, advance, winnerOf} from './logic.js'
import {pickWord} from './words.js'
import {createInkLayer, PALETTE, SIZES} from './view.js'
import {createHud, createCountdown, createLoop} from '../../core/gamekit.js'
import {el, toast} from '../../core/ui.js'

export function createInitial() {
  return createState()
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const wordBox = el('div', {class: 'word-box'})
  const canvas = el('canvas', {'aria-label': '画板'})
  const board = el('div', {class: 'draw-canvas-box'}, canvas)
  const ink = createInkLayer(canvas)

  let color = PALETTE[0]
  let size = SIZES[1]

  const swatches = PALETTE.map((value) =>
    el('button', {
      class: 'swatch',
      style: {background: value},
      'aria-label': `颜色 ${value}`,
      'aria-pressed': String(value === color),
      onclick: () => {
        color = value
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
          for (const node of sizeDots) node.setAttribute('aria-pressed', String(node === sizeDots[SIZES.indexOf(value)]))
        }
      },
      el('i', {style: {width: `${value + 2}px`, height: `${value + 2}px`}})
    )
  )
  const clearBtn = el(
    'button',
    {
      class: 'btn btn--sm',
      onclick: () => {
        ink.clear()
        ctx.send('inkclear', {})
      }
    },
    '清空'
  )
  const tools = el('div', {class: 'palette'}, swatches, sizeDots, clearBtn)

  const input = el('input', {
    class: 'input',
    maxLength: 20,
    placeholder: '输入你猜的词',
    onkeydown: (event) => {
      if (event.key === 'Enter') submitGuess()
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
  let word = null // 只有房主和当前画手知道
  let used = []
  let advanceAt = 0
  let starting = false
  let ended = false

  const amDrawer = () => Boolean(state && state.drawer === ctx.role)
  const canDraw = () => amDrawer() && state.phase === 'drawing' && ctx.live()

  /* ---------- 显示 ---------- */

  function updateWordBox() {
    if (!state) return wordBox.replaceChildren('准备中…')
    if (state.phase === 'roundEnd' && state.result) {
      return wordBox.replaceChildren(
        el('span', null, state.result.word),
        el('small', null, state.result.correct ? '猜中了' : '时间到')
      )
    }
    if (amDrawer() && word) {
      return wordBox.replaceChildren(el('span', null, word), el('small', null, '你来画'))
    }
    return wordBox.replaceChildren(
      el('span', null, state.masked || '＿'),
      el('small', null, `${state.category} · ${state.wordLen} 个字`)
    )
  }

  function updateHud() {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(state ? `回合 ${Math.max(1, state.round)}/${state.totalRounds}` : '')
    hud.setScore(state?.points.host ?? 0, state?.points.guest ?? 0)
    if (!state) return hud.setTurn('准备中', false)
    if (state.phase === 'roundEnd') return hud.setTurn('回合结束', false)
    hud.setTurn(amDrawer() ? '你来画' : '你来猜', true)
    void room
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

  async function hostStartRound() {
    if (starting) return
    starting = true
    try {
      const current = ctx.state()
      const round = current.round + 1
      const drawer = round % 2 === 1 ? 'host' : 'guest'
      const picked = pickWord(used)
      used = [...used, picked.w]
      word = picked.w
      await ctx.setState(
        startRound(current, {round, drawer, word: picked.w, category: picked.c, now: ctx.now()})
      )
      ink.clear()
      ctx.send('inkclear', {})
      if (drawer === 'guest' && ctx.otherId) ctx.send('word', {word: picked.w}, {target: ctx.otherId})
    } finally {
      starting = false
    }
  }

  function hostJudge(text, role) {
    const current = ctx.state()
    if (!current || current.phase !== 'drawing' || !word) return
    if (role === current.drawer) return
    const result = applyGuess(current, {word, guess: text, now: ctx.now()})
    if (!result.ok) return
    if (result.correct) {
      ctx.send('guessres', {text, correct: true, points: result.points})
      appendLog(text, true)
      ctx.setState(result.state)
    } else {
      ctx.send('guessres', {text, correct: false})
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
      const result = applyTimeout(current, {word})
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
    if (ctx.isHost) hostJudge(text, ctx.role)
    else ctx.send('guess', {text})
  }

  /* ---------- 画板输入 ---------- */

  let drawing = false
  let current = null
  let pending = []
  let lastSend = 0

  function pointOf(event) {
    const rect = canvas.getBoundingClientRect()
    return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height]
  }

  function flushInk(force = false) {
    if (!pending.length) return
    const now = performance.now()
    if (!force && now - lastSend < 50) return
    ctx.send('ink', {c: current.c, s: current.s, p: pending})
    pending = []
    lastSend = now
  }

  function onPointerDown(event) {
    if (!canDraw()) return
    canvas.setPointerCapture?.(event.pointerId)
    drawing = true
    const point = pointOf(event)
    current = {c: color, s: size, p: [point]}
    ink.add(current)
    pending = [point]
  }

  function onPointerMove(event) {
    if (!drawing || !current) return
    const point = pointOf(event)
    ink.extend(current, point)
    pending.push(point)
  }

  function onPointerUp() {
    if (!drawing) return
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
  updateRoles()

  return {
    onState(next, prev) {
      if (!next) return
      state = next
      const newRound = !prev || prev.round !== next.round
      if (newRound || (prev.phase !== 'drawing' && next.phase === 'drawing')) {
        ink.clear()
        advanceAt = 0
        if (!ctx.isHost) word = null
      }
      if (next.phase === 'roundEnd' && next.result) {
        word = next.result.word
        ctx.audio.play(next.result.correct ? 'correct' : 'wrong')
        if (next.result.correct) {
          ctx.fx.confetti(40)
          ctx.haptics.buzz([20, 40, 20])
        }
      }
      updateRoles()
    },

    onPhase() {
      updateRoles()
    },

    onAction(name, data, from) {
      if (name === 'ink') {
        if (data?.p?.length) ink.add({c: data.c, s: data.s, p: data.p})
      } else if (name === 'inkclear') {
        ink.clear()
      } else if (name === 'word') {
        if (from === ctx.hostId && data?.word) {
          word = data.word
          updateWordBox()
        }
      } else if (name === 'guess' && ctx.isHost) {
        hostJudge(String(data?.text || ''), ctx.roleOf(from))
      } else if (name === 'guessres') {
        appendLog(String(data?.text || ''), Boolean(data?.correct))
        if (!data?.correct) ctx.audio.play('wrong')
      }
    },

    destroy() {
      loop.destroy()
      clearInterval(hostTimer)
      countdown.destroy()
      hud.destroy()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerUp)
      window.removeEventListener('resize', onResize)
      container.replaceChildren()
    }
  }
}
