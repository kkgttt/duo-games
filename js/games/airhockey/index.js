import {createSim, setPaddle, step, snapshotOf, scorerOf, clampPaddle, touchPaddle, TABLE, matchRules, matchResult, STEP} from './logic.js'
import {createHockeyView} from './view.js'
import {createHockeyBot} from './bot.js'
import {createHud, createCountdown, createLoop} from '../../core/gamekit.js'
import {el} from '../../core/ui.js'

export function createInitial() {
  return {t: 'airhockey', score: {host: 0, guest: 0}, winner: null}
}

export function mount(container, ctx) {
  const rules = matchRules(ctx.room())
  const hud = createHud(ctx)
  const canvas = el('canvas', {'aria-label': '冰球台'})
  const wrap = el('div', {class: 'stage'}, el('div', {class: 'hockey-wrap'}, canvas))
  container.append(hud.node, wrap)
  const countdown = createCountdown(ctx, wrap)
  const view = createHockeyView(canvas, {rotated: !ctx.isHost, fx: ctx.fx})
  // 横屏将本方球门转到左侧，指针、冰球和粒子共用同一坐标变换。
  function fitRink() {
    const {clientWidth: w, clientHeight: h} = wrap
    if (!w || !h) return
    const width = w > h ? TABLE.h : TABLE.w
    const height = w > h ? TABLE.w : TABLE.h
    const scale = Math.min(w / width, h / height)
    wrap.firstChild.style.width = Math.floor(width * scale) + 'px'
    wrap.firstChild.style.height = Math.floor(height * scale) + 'px'
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fitRink) : null
  observer?.observe(wrap)
  window.addEventListener('resize', fitRink)
  fitRink()

  const sim = createSim() // 房主：权威模拟；客人：只借用初始球拍位置
  const myRole = ctx.role
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  // 房间里有人机时：它占客人座位，自己算球拍位置（房主这边照常从用户状态里读）
  const bot = ctx.bot ? createHockeyBot({ctx, sim, level: ctx.bot.level}) : null
  ctx.setBot?.(bot)

  const paddleState = ctx.userState('paddle', null, {
    maxBytes: 256,
    validate: (next) => Boolean(next) && Number.isFinite(next.x) && Number.isFinite(next.y)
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
  let lastScore = null
  let finalPuck = null
  let impact = null
  let impactAt = -Infinity
  let bannerTimer = 0
  let remaining = -1

  const banner = el('div', {class: 'banner', role: 'status', hidden: true})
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

  function updateHud(score = ctx.state()?.score || {host: 0, guest: 0}) {
    const room = ctx.room()
    hud.setPlayers()
    hud.setLabel(rules.deadline ? '先得 3 分' : room ? `第 ${room.round} 局 · 先得 ${rules.target} 分` : '')
    hud.setScore(score[myRole], score[theirRole])
    hud.setTurn(myRole === 'host' ? '蓝方' : '橙方', true)
  }

  function burst(x, y, color, count, kind) {
    if (!metrics || !ctx.fx || ctx.fx.reduced) return
    const rect = canvas.getBoundingClientRect()
    const [vx, vy] = view.toView(x, y, metrics.horizontal)
    ctx.fx.burst(rect.left + metrics.ox + vx * metrics.scale, rect.top + metrics.oy + vy * metrics.scale, color, count, kind)
  }

  function playImpact(type, x, y) {
    const now = performance.now()
    if (now - impactAt < 65 || ended) return
    impactAt = now
    if (ctx.isHost) impact = [type, Math.round(x), Math.round(y)]
    ctx.audio.play(type === 'wall' ? 'glass' : type)
    if (type === 'hit') ctx.haptics.buzz(9)
    view.ripple(x,y)
    burst(x, y, type === 'hit' ? '#ea7831' : '#388e9b', type === 'hit' ? 7 : 4, 'spark')
  }

  function publishScore(now, atBuzzer = false) {
    const score = {...sim.score}
    const winner = matchResult(rules, score, now)
    if (winner) ended = true
    const next = {t: 'airhockey', score, winner}
    // 4.0 双方在实际进球点触发光效。旧版只在决胜球附落点，不改变原协议。
    if (!atBuzzer && (ctx.room().harbor || (winner && ctx.room().features === 3))) next.landing = sim.landing
    ctx.setState(next).then(() => {
      if (winner) ctx.endRound(winner, (atBuzzer ? '时间到 · ' : '') + score.host + ' : ' + score.guest)
    })
  }

  function handleEvents(events) {
    for (const event of events) {
      if (event === 'hit' || event === 'wall') {
        playImpact(event, sim.puck.x, sim.puck.y)
      } else if (event.startsWith('goal:')) {
        impact = null
        publishScore(ctx.now())
      }
    }
  }

  function render() {
    if (ctx.isHost) return {puck: finalPuck || sim.puck, paddles: sim.paddles}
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
      puck: finalPuck || puck,
      paddles: {
        [myRole]: myPaddle,
        [theirRole]: peerPaddle || sim.paddles[theirRole]
      }
    }
  }

  /* ---------- 输入 ---------- */

  let pressed = false

  function applyPointer(event) {
    if (!metrics || !metrics.scale || ended) return
    const [x, y] = view.toWorld(event, metrics)
    const next = event.pointerType === 'touch'
      ? touchPaddle(myRole,x,y,metrics.scale) : clampPaddle(myRole, x, y)
    myPaddle = next
    if (ctx.isHost) setPaddle(sim, 'host', next.x, next.y)
    paddleState.set({x: next.x, y: next.y}).catch(() => {})
  }

  function onPointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || ended) return
    pressed = true
    // 整片冰场都可触控，圆角和球门边缘的落指也能沿画布坐标拖动。
    wrap.setPointerCapture?.(event.pointerId)
    applyPointer(event)
  }

  function onPointerMove(event) {
    if (event.isPrimary && (event.pointerType === 'mouse' || pressed)) applyPointer(event)
  }

  function onPointerUp(event) {
    if (!event.isPrimary) return
    pressed = false
  }

  wrap.addEventListener('pointerdown', onPointerDown)
  wrap.addEventListener('pointermove', onPointerMove)
  wrap.addEventListener('pointerup', onPointerUp)
  wrap.addEventListener('pointercancel', onPointerUp)
  wrap.addEventListener('lostpointercapture', onPointerUp)
  wrap.addEventListener('contextmenu', (event) => event.preventDefault())

  const loop = createLoop((dt) => {
    countdown.update()
    if (rules.deadline && !ended) {
      const now = ctx.now()
      const seconds = Math.max(0, Math.min(90, Math.ceil((rules.deadline - now) / 1000)))
      if (seconds !== remaining) {
        remaining = seconds
        hud.setTimer(seconds + 's')
        hud.node.classList.toggle('arcade-final', seconds <= 10)
      }
      // 先检查房主时钟，切后台再回来不会补算截止后的进球。
      if (!seconds && ctx.isHost && ctx.live()) publishScore(now, true)
    }
    if (ctx.isHost && !ended && ctx.live()) {
      acc += dt / 1000
      let guard = 0
      while (acc >= STEP && guard++ < 6 && !ended) {
        acc -= STEP
        if (peerPaddle) setPaddle(sim, 'guest', peerPaddle.x, peerPaddle.y)
        handleEvents(step(sim, STEP))
        // 偶发的碰撞点搭载在原有快照上，保持原来的发送频率。
        if (++stepCount % 2 === 0) {
          const snapshot = snapshotOf(sim)
          if (impact) snapshot.impact = impact
          ctx.send('puck', snapshot)
          impact = null
        }
      }
    }
    if (bot && !ended) bot.update(dt / 1000)
    metrics = view.draw(render(), pressed)
  })
  loop.start()

  return {
    onState(next) {
      if (next?.t !== 'airhockey' || !next.score) return
      const scorer = scorerOf(lastScore, next.score)
      if (scorer) {
        const mine = scorer === myRole
        ctx.audio.play('goal')
        ctx.haptics.buzz([30, 30, 60])
        showBanner(mine ? '进球！' : '丢球了', mine)
        const [x, y] = view.goal(scorer,next.landing)
        burst(x, y, mine ? '#279661' : '#db5739', 14, 'star')
      }
      if (next.winner) {
        ended = true
        if (Number.isFinite(next.landing?.x) && Number.isFinite(next.landing?.y)) {
          finalPuck = {...next.landing, vx: 0, vy: 0}
          metrics = view.draw(render())
        }
      }
      lastScore = {...next.score}
      updateHud(lastScore)
    },

    postcard() {
      let frame = canvas
      if (canvas.width < canvas.height) {
        frame = el('canvas', {width: canvas.height, height: canvas.width})
        const g = frame.getContext('2d')
        g.transform(0, 1, -1, 0, frame.width, 0)
        g.drawImage(canvas, 0, 0)
      }
      return {canvas: frame, caption: (rules.deadline ? '极光快赛' : '经典七分') + ' · 我 ' +
        (lastScore?.[myRole] ?? 0) + ' : ' + (lastScore?.[theirRole] ?? 0) + ' 对方'}
    },

    onPhase() {
      updateHud()
    },

    onAction(name, data) {
      if (name === 'puck' && !ctx.isHost && data) {
        if (Array.isArray(data.impact)) {
          const [type, x, y] = data.impact
          if ((type === 'wall' || type === 'hit') && Number.isFinite(x) && Number.isFinite(y)) playImpact(type, x, y)
        }
        latest = {x: data.x, y: data.y, vx: data.vx, vy: data.vy, p: data.p, at: performance.now()}
      }
    },

    destroy() {
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      observer?.disconnect()
      window.removeEventListener('resize', fitRink)
      bot?.destroy()
      ctx.setBot?.(null)
      clearTimeout(bannerTimer)
      offPaddle?.()
      paddleState.clear().catch(() => {})
      wrap.removeEventListener('pointerdown', onPointerDown)
      wrap.removeEventListener('pointermove', onPointerMove)
      wrap.removeEventListener('pointerup', onPointerUp)
      wrap.removeEventListener('pointercancel', onPointerUp)
      wrap.removeEventListener('lostpointercapture', onPointerUp)
      container.replaceChildren()
    }
  }
}
