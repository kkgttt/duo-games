import {createSim, setPaddle, step, snapshotOf, clampPaddle, TABLE, WIN_SCORE, STEP} from './logic.js'
import {createHockeyView} from './view.js'
import {createHockeyBot} from './bot.js'
import {createHud, createCountdown, createLoop, burstAt, fitBox} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'

export function createInitial() {
  return {t: 'airhockey', score: {host: 0, guest: 0}, winner: null}
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '冰球台'})
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'hockey-wrap'}, canvas))
  container.append(hud.node, wrap)
  const countdown = createCountdown(ctx, wrap)
  const view = createHockeyView(canvas, {rotated: !ctx.isHost})
  // 球台按舞台实际宽高取小的一边，矮屏（横屏手机、桌面窗口）下不压住比分条
  const fit = fitBox(wrap.firstChild, {ratio: 1.7})

  const sim = createSim() // 房主：权威模拟；客人：只借用初始球拍位置
  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  // 房间里有人机时：它占客人座位，自己算球拍位置（房主这边照常从用户状态里读）
  const bot = ctx.bot ? createHockeyBot({ctx, sim, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  const paddleState = ctx.userState('paddle', null, {
    maxBytes: 256,
    validate: (next) => Boolean(next) && typeof next.x === 'number' && typeof next.y === 'number'
  })
  let peerPaddle = paddleState.get(ctx.otherId) || null
  const offPaddle = paddleState.onChange((value, meta) => {
    if (meta.userId === ctx.otherId && value) peerPaddle = value
  })

  let myPaddle = {...sim.paddles[myRole]}
  let latest = null // 客人：最近一次球状态快照 {x,y,vx,vy,p,at}
  let metrics = null
  let ended = false
  let acc = 0
  let stepCount = 0
  let lastScore = {host: 0, guest: 0}
  let bannerTimer = 0

  const banner = el('div', {class: 'banner', hidden: true})
  wrap.append(banner)

  function showBanner(text, good) {
    banner.textContent = text
    banner.className = `banner ${good ? 'banner--good' : 'banner--bad'}`
    banner.hidden = false
    banner.style.animation = 'none'
    void banner.offsetWidth
    banner.style.animation = ''
    clearTimeout(bannerTimer)
    bannerTimer = setTimeout(() => (banner.hidden = true), 1000)
  }

  function updateHud() {
    const room = ctx.room()
    const score = ctx.state()?.score || {host: 0, guest: 0}
    hud.setPlayers()
    hud.setLabel(room ? `第 ${room.round} 局 · 先得 ${WIN_SCORE} 分` : '')
    hud.setScore(score[myRole], score[theirRole])
    hud.setTurn(myRole === 'host' ? '你是蓝方' : '你是橙方', true)
  }

  function burstPuck(color) {
    if (!metrics) return
    const puck = render().puck
    const [vx, vy] = view.toView(puck.x, puck.y)
    const dpr = canvas.width / (canvas.getBoundingClientRect().width || 1)
    burstAt(ctx, canvas, (metrics.ox + vx * metrics.scale) * dpr, (metrics.oy + vy * metrics.scale) * dpr, color)
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event === 'hit') {
        ctx.audio.play('hit')
        ctx.haptics.buzz(8)
        burstPuck('#ffffff')
      } else if (event === 'wall') {
        ctx.audio.play('wall')
      } else if (event.startsWith('goal:')) {
        const scorer = event.slice(5)
        ctx.audio.play('goal')
        ctx.haptics.buzz([30, 30, 60])
        const mine = scorer === myRole
        showBanner(mine ? '进球！' : '丢球了', mine)
        burstPuck(mine ? '#45e3a0' : '#ff6b7a')
        const score = {host: sim.score.host, guest: sim.score.guest}
        const winner = score[scorer] >= WIN_SCORE ? scorer : null
        ctx.setState({t: 'airhockey', score, winner})
        if (winner) {
          ended = true
          ctx.endRound(winner, `${score.host} : ${score.guest}`)
        }
      }
    }
  }

  function render() {
    if (ctx.isHost) return {puck: sim.puck, paddles: sim.paddles}
    let puck = {x: TABLE.w / 2, y: TABLE.h / 2, vx: 0, vy: 0}
    if (latest) {
      if (latest.p) {
        puck = {x: latest.x, y: latest.y, vx: 0, vy: 0}
      } else {
        const t = Math.min(0.14, (performance.now() - latest.at) / 1000)
        puck = {
          x: Math.min(TABLE.w - TABLE.puckR, Math.max(TABLE.puckR, latest.x + latest.vx * t)),
          y: Math.min(TABLE.h - TABLE.puckR, Math.max(TABLE.puckR, latest.y + latest.vy * t)),
          vx: latest.vx,
          vy: latest.vy
        }
      }
    }
    return {
      puck,
      paddles: {
        [myRole]: myPaddle,
        [theirRole]: peerPaddle || sim.paddles[theirRole]
      }
    }
  }

  /* ---------- 输入 ---------- */

  let pressed = false

  function applyPointer(event) {
    if (!metrics || ended) return
    const [x, y] = view.toWorld(event, metrics)
    const next = clampPaddle(myRole, x, y)
    myPaddle = next
    if (ctx.isHost) setPaddle(sim, 'host', next.x, next.y)
    paddleState.set({x: next.x, y: next.y}).catch(() => {})
  }

  function onPointerDown(event) {
    pressed = true
    canvas.setPointerCapture?.(event.pointerId)
    applyPointer(event)
  }

  function onPointerMove(event) {
    if (event.pointerType === 'mouse' || pressed) applyPointer(event)
  }

  function onPointerUp() {
    pressed = false
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('contextmenu', (event) => event.preventDefault())

  const loop = createLoop((dt) => {
    countdown.update()
    if (ctx.isHost && !ended && ctx.live()) {
      acc += dt / 1000
      let guard = 0
      while (acc >= STEP && guard++ < 6 && !ended) {
        acc -= STEP
        if (peerPaddle) setPaddle(sim, 'guest', peerPaddle.x, peerPaddle.y)
        handleEvents(step(sim, STEP))
        if (++stepCount % 2 === 0) ctx.send('puck', snapshotOf(sim))
      }
    }
    if (bot) bot.update(dt / 1000)
    metrics = view.draw(render())
    updateHud()
  })
  loop.start()

  return {
    onState(next) {
      if (!next?.score) return
      const mine = next.score[myRole]
      const before = lastScore[myRole]
      if (!ctx.isHost && mine !== before) {
        const scored = mine > before
        ctx.audio.play('goal')
        ctx.haptics.buzz([30, 30, 60])
        showBanner(scored ? '进球！' : '丢球了', scored)
      }
      lastScore = {...next.score}
      updateHud()
    },

    onPhase() {
      updateHud()
    },

    onAction(name, data) {
      if (name === 'puck' && !ctx.isHost && data) {
        latest = {x: data.x, y: data.y, vx: data.vx, vy: data.vy, p: data.p, at: performance.now()}
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      fit()
      bot?.destroy()
      ctx.setBot?.(null)
      clearTimeout(bannerTimer)
      offPaddle?.()
      paddleState.clear().catch(() => {})
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      container.replaceChildren()
    }
  }
}
