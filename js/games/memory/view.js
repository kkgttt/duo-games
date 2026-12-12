import {el} from '../../core/ui.js'
import {COLS, ROWS} from './logic.js'
import {THEMES, paintCard} from './cards.js'

/**
 * 记忆翻牌绘制：4×4 的按钮网格（DOM，不是 Canvas——翻牌这种小格子用按钮更好点、也更好读屏）。
 * 只负责把状态画出来，翻牌请求交给 onFlip。
 */
export function createMemoryView(container, {onFlip}) {
  const size = COLS * ROWS
  const cards = []
  const grid = el('div', {class: 'memory-grid'})
  for (let index = 0; index < size; index++) {
    const face = el('canvas', {class: 'memory-card__face', width: 240, height: 240, 'aria-hidden': 'true'})
    const back = el('span', {class: 'memory-card__back', 'aria-hidden': 'true'}, '✦')
    const inner = el('span', {class: 'memory-card__inner'}, back, face)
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
    const variant = state.variant === 1 || state.variant === 2 ? state.variant : 0
    const theme = THEMES[variant]
    grid.style.setProperty('--card-back', theme.back)
    for (let index = 0; index < size; index++) {
      const card = cards[index]
      const matched = Boolean(state.matched[index])
      const shown = matched || state.open.includes(index)
      // 错配状态在第一次翻开后才出现，第一张已亮的牌也要一起轻摆。
      card.button.classList.toggle('is-miss', !matched && shown && state.open.length === 2)
      const face = theme.faces[state.deck[index]]
      if (card.shown === shown && card.matched === matched && (!shown || card.painted === face)) continue
      card.shown = shown
      card.matched = matched
      if (shown && card.painted !== face) {
        paintCard(card.face, variant, state.deck[index])
        card.painted = face
      }
      const label = shown ? face + (matched ? '，已配对' : '') : '背面'
      card.button.setAttribute('aria-label', `第 ${index + 1} 张牌，${label}`)
      card.button.classList.toggle('is-open', shown)
      card.button.classList.toggle('is-matched', matched)
      card.button.disabled = matched
    }
  }

  return {
    update,
    matchedRects(prev, next) {
      return cards
        .filter((card, index) => next.matched[index] && !prev.matched[index])
        .map(({button}) => button.getBoundingClientRect())
    },
    destroy() {
      grid.remove()
    }
  }
}
