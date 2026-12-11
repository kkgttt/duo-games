import {el} from '../../core/ui.js'
import {createCountdown, createHud, createLoop} from '../../core/gamekit.js'
import {createTurnInput} from '../../core/turn-input.js'
import {createState, roleAt, aimAt, powerAt, applyShot, TARGETS} from './logic.js'
import {botShot} from './bot.js'
import {drawLane} from './view.js'

export function createInitial(ctx) {
  return createState(ctx.room().startedAt)
}

export function mount(container, ctx) {
  const hud = createHud(ctx)
  const input = createTurnInput(ctx, 'ringthrow', applyShot)
  const canvas = el('canvas', {'aria-label': '投环场地'})
  const stage = el('div', {class: 'stage ring-stage'}, canvas)
  const text = el('span', null, '按住瞄准，松手投环')
  const fill = el('i', null)
  const pad = el(
    'button',
    {class: 'ring-pad', type: 'button'},
    el('span', {class: 'ring-charge'}, fill),
    text
  )
  const note = el('div', {class: 'ring-note', 'aria-live': 'polite'}, '从外圈到靶心依次得 1、2、3 分。')
  container.append(hud.node, stage, el('div', {class: 'ring-controls'}, note, pad))
  const countdown = createCountdown(ctx, stage)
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
  const loop = createLoop(() => {
    countdown.update()
    if (sentAt && performance.now() - sentAt > 1400) sentAt = 0
    if (feedback && performance.now() - feedback.at > 680) feedback = null
    const power = hold ? powerAt(performance.now() - hold.at) : null
    const mine = myTurn()
    pad.disabled = !mine || Boolean(feedback) || Boolean(sentAt)
    text.textContent = feedback ? '落点确认' : !mine ? '对方投环中' : hold ? '松手投环' : '按住蓄力'
    fill.style.transform = 'scaleX(' + (power || 0) + ')'
    drawLane(canvas, state, hold ? hold.angle : angle(), power, mine, feedback)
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
    onState(next, prev) {
      if (next?.t !== 'rings') return
      if (!state || state.seq !== next.seq) {
        hold = null
        start = performance.now()
        sentAt = 0
        if (next.seq && (!prev || next.seq !== prev.seq)) {
          const shot = next.shots[next.seq - 1]
          feedback = {shot, at: start}
          pad.disabled = true
          note.textContent =
            (shot.role === ctx.role ? '你' : '对方') +
            (shot.points ? '套中，得 ' + shot.points + ' 分' : '未套中，得 0 分')
          ctx.audio.play(shot.points ? 'correct' : 'wall')
          ctx.haptics.buzz(12)
        }
      }
      state = next
      const target = Math.min(4, Math.floor(next.seq / 2))
      hud.setPlayers()
      hud.setRoleScores(next.score)
      hud.setLabel(target + 1 + '/5 · ' + TARGETS[target].name)
      hud.setTurn(
        next.winner ? '本局结束' : roleAt(next.seq) === ctx.role ? '你来投' : '对方投环',
        roleAt(next.seq) === ctx.role
      )
    },
    onAction: input.receive,
    destroy() {
      input.destroy()
      loop.destroy()
      countdown.destroy()
      hud.destroy()
      ctx.setBot(null)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
      container.replaceChildren()
    }
  }
}
