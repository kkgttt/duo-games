import {el} from '../../core/ui.js'

/**
 * 反应力抢答绘制：一个大按钮当「拍」的按钮。
 * 灯的颜色按房主时钟算（ctx.now()），所以两端会在同一瞬间变绿，不靠状态广播的延迟。
 */
export function createReactView(container, {onTap}) {
  const label = el('div', {class: 'react-pad__label'}, '别动…')
  const sub = el('div', {class: 'react-pad__sub'}, '灯变绿再拍')
  const pad = el('button', {class: 'react-pad', type: 'button', onclick: onTap}, label, sub)
  const last = el('div', {class: 'react-pad__last'}, '')
  const box = el('div', {class: 'react-box'}, pad, last)
  container.append(box)

  let lastSeq = -1
  let shownLabel = ''
  let shownSub = ''
  let flashTimer = 0

  function setText(node, text, current) {
    if (current === text) return text
    node.textContent = text
    return text
  }

  function update(state, now, myRole) {
    if (!state) return
    const over = state.phase === 'over' || Boolean(state.winner)
    const go = !over && (state.phase === 'go' || (state.phase === 'wait' && now >= state.goAt))
    pad.classList.toggle('is-go', go)
    pad.classList.toggle('is-over', over)
    shownLabel = setText(label, over ? '结束' : go ? '现在！' : '别动…', shownLabel)
    shownSub = setText(sub, over ? '' : go ? '拍！' : '灯变绿再拍', shownSub)

    if (state.seq !== lastSeq) {
      lastSeq = state.seq
      if (state.last) {
        const mine = state.last.role === myRole
        const who = mine ? '你' : '对方'
        last.textContent = state.last.early
          ? `${who}抢跑了，扣 1 分`
          : `${who}抢到了 · ${state.last.ms}ms`
      }
    }
  }

  /** 自己拍下去时闪一下（不等房主确认，点了就有反馈） */
  function flashTap() {
    pad.classList.add('is-tapped')
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => pad.classList.remove('is-tapped'), 160)
  }

  return {
    update,
    flashTap,
    destroy() {
      clearTimeout(flashTimer)
      box.remove()
    }
  }
}
