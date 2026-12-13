import {makePicture, pictureTile, titles, perfectAlbum} from './picture.js'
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
  let picture
  const tiles = el('canvas', {class: 'memory-puzzle', width: 800, height: 800, 'aria-hidden': 'true'})
  const puzzle = tiles.getContext('2d')
  container.append(tiles)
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
      picture = makePicture(variant)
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
      if (matched !== card.matched) {
        const area = pictureTile(index, tiles.width)
        if (matched) puzzle.drawImage(picture, ...area, ...area)
        else puzzle.clearRect(...area)
      }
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
    review() {
      const result = el('canvas', {width: 800, height: 800, 'aria-label': titles[previousVariant]})
      result.getContext('2d').drawImage(picture, 0, 0)
      return el('figure', {class: 'memory-complete'}, result, el('figcaption', null, titles[previousVariant]))
    },
    postcard(state, role) {
      return {
        canvas: picture,
        caption: titles[previousVariant] + ' · 集齐 8 对 · 共翻 ' + state.moves + ' 张',
        badge: perfectAlbum(state, role) ? '完美翻牌' : ''
      }
    },
    matchedRects(prev, next) {
      return cards
        .filter((card, index) => next.matched[index] && !prev.matched[index])
        .map(({button}) => button.getBoundingClientRect())
    },
    destroy() {
      tiles.remove()
      grid.remove()
    }
  }
}
