import {el} from '../../core/ui.js'
import {COLS, ROWS} from './logic.js'
import {THEMES, paintCard, gildedBack} from './cards.js'

/**
 * 记忆翻牌绘制：4×4 的按钮网格（DOM，不是 Canvas——翻牌这种小格子用按钮更好点、也更好读屏）。
 * 只负责把状态画出来，翻牌请求交给 onFlip。
 */
export function createMemoryView(container, {onFlip}) {
  const size = COLS * ROWS
  const cards = []
  let previousVariant = -1
  const grid = el('div', {class: 'memory-grid'})
  for (let index = 0; index < size; index++) {
    const face = el('canvas', {class: 'memory-card__face', width: 240, height: 240, 'aria-hidden': 'true'})
    const back = el('canvas', {class: 'memory-card__back', width: 200, height: 200, 'aria-hidden': 'true'})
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
    cards.push({button, face, back, shown: null, matched: null})
    grid.append(button)
  }
  container.append(grid)

  function update(state) {
    if (!state) return
    const variant = state.variant === 1 || state.variant === 2 ? state.variant : 0
    const theme = THEMES[variant]
    if (variant !== previousVariant) {
      previousVariant = variant
      grid.style.setProperty('--card-back', theme.back)
      const stamp = gildedBack(variant)
      for (const card of cards) card.back.getContext('2d').drawImage(stamp, 0, 0)
    }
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
    postcard(state) {
      const theme = THEMES[previousVariant]
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 820
      const ctx = canvas.getContext('2d')
      const bg = ctx.createLinearGradient(0, 0, 820, 820)
      bg.addColorStop(0, theme.back)
      bg.addColorStop(1, '#122e34')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, 820, 820)
      ctx.strokeStyle = '#edc879'
      ctx.lineWidth = 3
      ctx.strokeRect(10, 10, 800, 800)
      const frame = new Path2D('M-66 -89 H66 Q89 -89 89 -66 V66 Q89 89 66 89 H-66 Q-89 89 -89 66 V-66 Q-89 -89 -66 -89')
      cards.forEach(({face}, i) => {
        ctx.save()
        ctx.translate(119 + 194 * (i % 4), 119 + 194 * Math.floor(i / 4))
        ctx.rotate(Math.sin(i * 8) / 42)
        ctx.fillStyle = '#fff6dc'
        ctx.shadowOffsetY = 7
        ctx.shadowColor = '#0003'
        ctx.fill(frame)
        ctx.shadowOffsetY = 0
        ctx.stroke(frame)
        ctx.drawImage(face, -78, -78, 156, 156)
        ctx.restore()
      })
      return {canvas, caption: theme.name + '收藏册 · 集齐 8 对 · 共翻 ' + state.moves + ' 张'}
    },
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
