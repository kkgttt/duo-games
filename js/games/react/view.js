import {el} from '../../core/ui.js'

/**
 * 反应力抢答绘制：一个大按钮当「拍」的按钮。
 * 灯的颜色按房主时钟算（ctx.now()），所以两端会在同一瞬间变绿 / 变炸弹，不靠状态广播的延迟。
 * 有人拍到炸弹时，在按钮上炸一下（碎片 + 闪光，只用 transform / opacity 做动画）。
 */
export function createReactView(container, {onTap}) {
  const label = el('div', {class: 'react-pad__label'}, '别动…')
  const sub = el('div', {class: 'react-pad__sub'}, '灯变绿再拍')

  // 爆炸特效：12 片碎片 + 一圈闪光，平时不可见
  const boom = el('div', {class: 'react-boom'})
  for (let i = 0; i < 12; i++) {
    const shard = el('span', {class: 'react-boom__shard'})
    shard.style.setProperty('--a', String(Math.round((i / 12) * 360)))
    shard.style.setProperty('--d', String(70 + (i % 3) * 26))
    boom.append(shard)
  }
  boom.append(el('div', {class: 'react-boom__flash'}))

  const pad = el('button', {class: 'react-pad', type: 'button', onclick: onTap}, label, sub, boom)
  const last = el('div', {class: 'react-pad__last'}, '')
  const box = el('div', {class: 'react-box'}, pad, last)
  container.append(box)

  let lastSeq = -1
  let shownLabel = ''
  let shownSub = ''
  let flashTimer = 0
  let boomTimer = 0

  function setText(node, text, current) {
    if (current === text) return text
    node.textContent = text
    return text
  }

  /** 炸一下：加上类名触发 CSS 动画，播完摘掉 */
  function explode() {
    boom.classList.remove('is-active')
    void boom.offsetWidth // 让动画能重新播放
    boom.classList.add('is-active')
    pad.classList.add('is-shaking')
    clearTimeout(boomTimer)
    boomTimer = setTimeout(() => {
      boom.classList.remove('is-active')
      pad.classList.remove('is-shaking')
    }, 820)
  }

  function update(state, now, myRole) {
    if (!state) return
    const over = state.phase === 'over' || Boolean(state.winner)
    const lit = !over && (state.phase === 'go' || (state.phase === 'wait' && now >= state.goAt))
    const bomb = lit && state.kind === 'bomb'
    pad.classList.toggle('is-go', lit && !bomb)
    pad.classList.toggle('is-bomb', bomb)
    pad.classList.toggle('is-over', over)
    shownLabel = setText(label, over ? '结束' : bomb ? '炸弹！' : lit ? '现在！' : '别动…', shownLabel)
    shownSub = setText(sub, over ? '' : bomb ? '别拍！' : lit ? '拍！' : '灯变绿再拍', shownSub)

    if (state.seq !== lastSeq) {
      lastSeq = state.seq
      const result = state.last
      if (result) {
        if (result.timeout) {
          last.textContent = '都没拍，下一题'
        } else {
          const who = result.role === myRole ? '你' : '对方'
          if (result.bomb) {
            last.textContent = `${who}拍到炸弹，扣 1 分`
            explode()
          } else if (result.early) {
            last.textContent = `${who}抢跑了，扣 1 分`
          } else {
            last.textContent = `${who}抢到了 · ${result.ms}ms`
          }
        }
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
      clearTimeout(boomTimer)
      box.remove()
    }
  }
}
