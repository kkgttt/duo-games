import {el} from '../../core/ui.js'
import {createCountdown, createHud, createLoop} from '../../core/gamekit.js'
import {createTurnInput} from '../../core/turn-input.js'
import {createState, roleAt, aimAt, powerAt, applyShot, courseFor} from './logic.js'
import {botShot} from './bot.js'
import {createLane, targetIndex, FLIGHT_MS, REPLAY_MS, ringPrint, reviewRings} from './view.js'

export function createInitial(ctx) {
  const room = ctx.room()
  return createState(room.startedAt, room.contentVersion === 2 ? room.variant : 0)
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const input = createTurnInput(ctx, 'ringthrow', applyShot)
  const background = el('canvas', {'aria-hidden': 'true'})
  const canvas = el('canvas', {'aria-label': '投环场地'})
  const stage = el('div', {class: 'stage ring-stage'}, background, canvas)
  const text = el('span', null, '按住瞄准，松手投环')
  const fill = el('i', null)
  const pad = el(
    'button',
    {class: 'ring-pad', type: 'button', disabled: true},
    el('span', {class: 'ring-charge'}, fill),
    text
  )
  const note = el('div', {class: 'ring-note', 'aria-live': 'polite'}, '从外圈到靶心依次得 1、2、3 分。')
  container.append(hud.node, stage, el('div', {class: 'ring-controls'}, note, pad))
  const countdown = createCountdown(ctx, stage)
  const lane = createLane(canvas, background)
  let state = null,
    hold = null,
    start = performance.now(),
    feedback = null,
    ended = false,
    sentAt = 0
  function myTurn() {
    return state && !state.winner && ctx.live() && roleAt(state.seq) === ctx.role
  }
  function angle() {
    return aimAt(performance.now() - start)
  }
  function begin(pointer) {
    if (!myTurn() || hold || feedback || sentAt) return
    hold = {pointer, angle: angle(), at: performance.now(), seq: state.seq}
    ctx.audio.play('click')
  }
  function release(pointer) {
    if (!hold || hold.pointer !== pointer) return
    const attempt = hold
    hold = null
    if (!myTurn() || attempt.seq !== state.seq) return
    sentAt = performance.now()
    pad.disabled = true
    input.submit({
      roundId: state.roundId,
      seq: attempt.seq,
      angle: attempt.angle,
      power: powerAt(performance.now() - attempt.at)
    })
  }
  pad.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return
    e.preventDefault()
    pad.setPointerCapture?.(e.pointerId)
    begin(e.pointerId)
  })
  pad.addEventListener('pointerup', e => release(e.pointerId))
  const cancel = () => {
    hold = null
  }
  pad.addEventListener('pointercancel', cancel)
  pad.addEventListener('lostpointercapture', cancel)
  pad.addEventListener('keydown', e => {
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) begin('key')
    }
  })
  pad.addEventListener('keyup', e => {
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault()
      release('key')
    }
  })
  window.addEventListener('blur', cancel)
  document.addEventListener('visibilitychange', cancel)
  const bot = ctx.bot
    ? {
        update() {
          if (
            !state ||
            !ctx.live() ||
            state.winner ||
            roleAt(state.seq) !== 'guest' ||
            feedback ||
            sentAt ||
            performance.now() - start < 1050
          )
            return
          sentAt = performance.now()
          ctx.botSend('ringthrow', botShot(state, ctx.bot.level))
        }
      }
    : null
  ctx.setBot(bot)
  function updateHud() {
    const {targets} = courseFor(state.variant)
    const target = targetIndex(state, feedback)
    hud.setLabel(target + 1 + '/' + targets.length + ' · ' + targets[target].name)
    if (feedback) {
      hud.setTurn(feedback.landed ? '落点确认' : '飞行中', false)
    } else {
      const mine = roleAt(state.seq) === ctx.role
      hud.setTurn(state.winner ? '本局结束' : mine ? '你来投' : '对方投环', mine && !state.winner)
    }
  }

  function land() {
    const {shot} = feedback
    feedback.landed = true
    note.textContent = (shot.role === ctx.role ? '你' : '对方') +
      (shot.points ? '套中，得 ' + shot.points + ' 分' : '未套中，得 0 分')
    hud.setRoleScores(state.score)
    updateHud()
    ctx.audio.play(shot.points === 3 ? 'glass' : shot.points ? 'correct' : 'wood')
    ctx.haptics.buzz(shot.points === 3 ? [12,25,16] : 12)
    if (!ctx.fx.reduced) lane.impact(shot, ctx.fx)
  }

  const loop = createLoop(() => {
    countdown.update()
    const now = performance.now()
    if (sentAt && now - sentAt > 1400) sentAt = 0
    const age = feedback ? now - feedback.at : 0
    if (feedback && !feedback.landed && (age >= FLIGHT_MS || ctx.fx.reduced)) land()
    if (feedback && age >= REPLAY_MS) {
      feedback = null
      updateHud()
    }
    const power = hold ? powerAt(now - hold.at) : null
    const mine = myTurn()
    const disabled = !mine || Boolean(feedback) || Boolean(sentAt)
    if (pad.disabled !== disabled) pad.disabled = disabled
    const label = feedback || sentAt ? '投环中' : !mine ? '等候出手' : hold ? '松手投环' : '按住蓄力'
    if (text.textContent !== label) text.textContent = label
    const transform = 'scaleX(' + (power || 0) + ')'
    if (fill.style.transform !== transform) fill.style.transform = transform
    lane.draw(state, hold ? hold.angle : angle(), power, mine, feedback, age, ctx.fx.reduced)
    bot?.update()
    if (state?.winner && !feedback && !ended) {
      ended = true
      if (ctx.isHost)
        ctx.endRound(
          state.winner,
          '五组投环结束 · 房主 ' + state.score.host + ' 分，客人 ' + state.score.guest + ' 分'
        )
    }
  })
  loop.start()
  return {
    onState(next) {
      if (next?.t !== 'rings') return
      if (!state || state.seq !== next.seq) {
        hold = null
        start = performance.now()
        sentAt = 0
        if (state && next.roundId === state.roundId && next.seq === state.seq + 1) {
          const shot = next.shots[next.seq - 1]
          feedback = {shot, at: start, landed: false}
          pad.disabled = true
          note.textContent = shot.role === ctx.role ? '你投出了木环' : '对方投出了木环'
          ctx.audio.play('cast')
        } else {
          feedback = null
        }
      }
      state = next
      hud.setPlayers()
      if (!feedback || feedback.landed) hud.setRoleScores(next.score)
      updateHud()
    },
    postcard: () => ringPrint(state,ctx.role),
    review: () => reviewRings(state,ctx.role),
    onAction: input.receive,
    destroy() {
      input.destroy()
      loop.destroy()
      lane.destroy()
      countdown.destroy()
      hud.destroy()
      ctx.setBot(null)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
      container.replaceChildren()
    }
  }
}
