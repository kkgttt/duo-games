import {el} from '../../core/ui.js'
import {FACES, COLS, ROWS} from './logic.js'

/**
 * 记忆翻牌绘制：4×4 的按钮网格（DOM，不是 Canvas——翻牌这种小格子用按钮更好点、也更好读屏）。
 * 只负责把状态画出来，翻牌请求交给 onFlip。
 */
export function createMemoryView(container, {onFlip}) {
  const size = COLS * ROWS
  const cards = []
  const grid = el('div', {class: 'memory-grid'})
  for (let index = 0; index < size; index++) {
    const face = el('span', {class: 'memory-card__face'}, '')
    const inner = el('span', {class: 'memory-card__inner'}, face)
    const button = el(
      'button',
      {
        class: 'memory-card',
        type: 'button',
        'aria-label': `第 ${index + 1} 张牌`,
        onclick: () => onFlip(index)
      },
      inner
    )
    cards.push({button, face, shown: null, matched: null})
    grid.append(button)
  }
  container.append(grid)

  function update(state) {
    if (!state) return
    for (let index = 0; index < size; index++) {
      const card = cards[index]
      const matched = Boolean(state.matched[index])
      const shown = matched || state.open.includes(index)
      if (card.shown === shown && card.matched === matched) continue
      card.shown = shown
      card.matched = matched
      // 牌面是自带的静态表情，用文本节点渲染
      card.face.textContent = shown ? FACES[state.deck[index]] : ''
      card.button.classList.toggle('is-open', shown)
      card.button.classList.toggle('is-matched', matched)
      card.button.disabled = matched
    }
  }

  return {
    update,
    destroy() {
      grid.remove()
    }
  }
}
