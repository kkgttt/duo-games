import {el} from '../../core/ui.js'
import {WIN_SCORE, isGo} from './logic.js'

/** 灯按房主时钟点亮，用图形和文案区分三种信号。 */
export function createReactView(container, {onTap, fx}) {
  const lamp = el('span', {class: 'react-pad__lamp', 'aria-hidden': 'true'}, '•••')
  const label = el('span', {class: 'react-pad__label'}, '别动…')
  const sub = el('span', {class: 'react-pad__sub'}, '灯变绿再拍')
  const boom = el('span', {class: 'react-boom', 'aria-hidden': 'true'})
  for (let i = 0; i < 12; i++) {
    const shard = el('span', {class: 'react-boom__shard'})
    shard.style.setProperty('--a', (i * 30) + 'deg')
    shard.style.setProperty('--d', String(88 + (i % 3) * 32))
    boom.append(shard)
  }
  boom.append(el('span', {class: 'react-boom__flash'}))

  // 以按下为准，避免长按到亮灯才松开也算抢到。保留键盘和读屏点击。
  const pad = el('button', {
    class: 'react-pad', type: 'button',
    onpointerdown: event => {
      if (event.isPrimary && event.button === 0) onTap(event)
    },
    onclick: event => {
      if (!event.detail || !window.PointerEvent) onTap(event)
    }
  }, lamp, label, sub, boom)
  const last = el('div', {class: 'react-pad__last', role: 'status'}, '按下就计时，无需松手')
  const mine = el('output', null, '---')
  const theirs = el('output', null, '---')
  const meter = el('div', {class: 'react-meter'},
    el('span', null, '我', mine, 'ms'),
    el('span', {class: 'react-bulbs', 'aria-hidden': 'true'}, el('i'), el('i'), el('i')),
    el('span', null, '对方', theirs, 'ms'))
  // 左右两排机械计分珠不参与亮灯，颜色与按钮区分。
  const rail = side => el('div', {class: 'react-pins ' + side, 'aria-hidden': 'true'},
    Array.from({length: WIN_SCORE}, () => el('i')))
  const left = rail('mine')
  const right = rail('theirs')
  const box = el('div', {class: 'react-box'}, meter, pad, last, left, right)
  container.append(box)

  let lastAt = null
  let flashTimer = 0
  let boomTimer = 0

  function explode() {
    boom.classList.add('is-active')
    fx?.shake?.(pad)
    clearTimeout(boomTimer)
    boomTimer = setTimeout(() => boom.classList.remove('is-active'), 700)
  }

  function update(state, now, myRole) {
    if (!state) return
    const over = state.phase === 'over' || Boolean(state.winner)
    const peer = myRole === 'host' ? 'guest' : 'host'
    const lit = isGo(state, now)
    for (let i = 0; i < WIN_SCORE; i++) {
      left.children[i].classList.toggle('filled', i < state.score[myRole])
      right.children[i].classList.toggle('filled', i < state.score[peer])
    }
    const bomb = lit && state.kind === 'bomb'
    meter.dataset.signal = over ? 'over' : bomb ? 'stop' : lit ? 'go' : 'wait'
    box.dataset.signal = meter.dataset.signal
    pad.classList.toggle('is-go', lit && !bomb)
    pad.classList.toggle('is-bomb', bomb)
    pad.classList.toggle('is-over', over)
    lamp.textContent = over ? '★' : bomb ? '×' : lit ? '✓' : '•••'
    label.textContent = over ? '结束' : bomb ? '炸弹！' : lit ? '现在！' : '别动…'
    sub.textContent = over ? '本局结束' : bomb ? '别拍！' : lit ? '拍！' : '灯变绿再拍'

    // 下一轮亮灯也会更新 seq，上一轮的碎片与提示只播一次。
    if (state.lastAt === lastAt) return
    const animate = lastAt !== null && !fx?.reduced
    lastAt = state.lastAt
    const result = state.last
    if (!result) return
    const who = result.role === myRole ? '你' : '对方'
    last.classList.toggle('is-fault', Boolean(result.bomb || result.early))
    const times = result.times || (result.role ? {[result.role]: result.ms} : {})
    mine.textContent = times[myRole] ?? '---'
    theirs.textContent = times[peer] ?? '---'
    for (const [display, role] of [[mine, myRole], [theirs, peer]]) {
      display.classList.toggle('best-time', role === result.role && !result.bomb && !result.early && !result.tied)
      if (animate && times[role] != null) {
        display.animate?.([{transform: 'translateY(-4px)'}, {transform: 'translateY(0)'}], {duration: 135})
      }
    }
    if (result.tied) {
      last.classList.remove('is-fault')
      last.textContent = '同时按下 · 本轮平手'
    } else if (result.timeout) {
      last.textContent = '都没拍，下一题'
    } else if (result.bomb) {
      last.textContent = who + '拍到炸弹 −1 · ' + result.ms + ' ms'
      if (animate) explode()
    } else if (result.early) {
      last.textContent = who + '抢跑' + (result.deducted ? ' −1' : '') + ' · 早了 ' + Math.abs(result.ms) + ' ms'
      if (animate) fx?.shake?.(last)
    } else {
      const diff = times.host != null && times.guest != null ? Math.abs(times.host - times.guest) : null
      last.textContent = who + '抢到了 +1 · ' + (diff == null ? result.ms : '快了 ' + diff) + ' ms'
    }
  }

  function flashTap(event) {
    if (fx?.reduced) return
    const rect = pad.getBoundingClientRect()
    const pointer = event.type === 'pointerdown' || event.detail
    fx?.burst(pointer ? event.clientX : rect.left + rect.width / 2,
      pointer ? event.clientY : rect.top + rect.height / 2, '#fff9df', 1, 'ripple')
    pad.classList.add('is-tapped')
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => pad.classList.remove('is-tapped'), 120)
  }

  return {
    update,
    flashTap,
    postcard(state, myRole) {
      const canvas = el('canvas', {width: 760, height: 440})
      const g = canvas.getContext('2d')
      g.fillStyle = '#193c46'
      g.fillRect(0, 0, 760, 440)
      for (let i = 0; i < 44; i++) {
        g.fillStyle = i % 2 ? '#f29865' : '#ffeeb8'
        g.beginPath()
        g.arc(19 + i % 22 * 34, i < 22 ? 20 : 420, 6, 0, Math.PI * 2)
        g.fill()
      }
      const other = myRole === 'host' ? 'guest' : 'host'
      g.textAlign = 'center'
      for (const [role, x, ms] of [[myRole, 205, mine.textContent], [other, 555, theirs.textContent]]) {
        g.fillStyle = '#0d252b'
        g.fillRect(x - 155, 68, 310, 300)
        g.font = 'bold 35px sans-serif'
        g.fillStyle = '#fff1ca'
        g.fillText(role === myRole ? '我' : '对方', x, 135)
        g.fillStyle = role === state?.winner ? '#7cf3bb' : '#fdb475'
        g.font = 'bold 110px monospace'
        g.fillText(state?.score?.[role] ?? 0, x, 253)
        g.font = 'bold 34px monospace'
        g.fillText(ms === '---' ? '未按下' : ms + ' ms', x, 325)
      }
      return {canvas, caption: '最后一拍 · ' + last.textContent}
    },
    destroy() {
      clearTimeout(flashTimer)
      clearTimeout(boomTimer)
      box.remove()
    }
  }
}
