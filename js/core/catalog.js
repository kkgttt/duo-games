import {el, clear} from './ui.js'
import {GAME_LIST, GAMES, playableInMode} from '../games/registry.js'

export const CATEGORIES = ['全部', '棋盘策略', '动作技巧', '聚会益智', '合作解谜']

function cover(game, featured = false) {
  const photo = el('img', {
    src: './art/' + (featured && game.coverWide ? game.coverWide : game.id) + '.webp',
    alt: '',
    decoding: 'async',
    loading: featured ? 'eager' : 'lazy'
  })
  return el('div', {class: featured ? 'feature-art' : 'cover-art'}, photo)
}

export function createCatalog({selection, profile, editProfile, play, diagnostics}) {
  const game = GAMES.starbridge || GAMES.gomoku
  const profileButton = el(
    'button',
    {class: 'profile-button', type: 'button', onclick: editProfile, title: '个人资料'},
    el('span', {class: 'profile-face'}, profile.avatar),
    el('span', null, profile.name || '个人资料')
  )
  const header = el(
    'header',
    {class: 'club-header'},
    el(
      'div',
      {class: 'club-brand'},
      el('span', {class: 'brand-die', 'aria-hidden': 'true'}),
      el('h1', null, '双人桌游馆')
    ),
    profileButton
  )
  const feature = el(
    'section',
    {class: 'club-feature', 'aria-label': '本桌推荐'},
    el(
      'div',
      {class: 'feature-copy'},
      el('span', {class: 'feature-kicker'}, '本桌推荐 · ' + game.category),
      el('h2', null, game.name),
      el('p', null, game.desc),
      el(
        'button',
        {class: 'feature-play', type: 'button', onclick: () => play(game.id, selection.mode)},
        '上桌开玩',
        el('span', {'aria-hidden': 'true'}, '↗')
      )
    ),
    cover(game, true)
  )
  const grid = el('div', {class: 'shelf-grid'})
  const count = el('span', {class: 'shelf-count', 'aria-live': 'polite'})
  const modes = el('div', {class: 'shelf-modes', role: 'group', 'aria-label': '游玩模式'})
  const filters = el('div', {class: 'shelf-filters', role: 'group', 'aria-label': '游戏分类'})

  function showShelf() {
    for (const b of [...modes.children, ...filters.children]) {
      b.setAttribute('aria-pressed', String(b.dataset.value === selection[b.dataset.key]))
    }
    const games = GAME_LIST.filter(
      item => selection.category === '全部' || item.category === selection.category
    )
    count.textContent = games.length + ' 款'
    clear(grid)
    for (const item of games) {
      const available = playableInMode(item, selection.mode)
      const card = el(
        'button',
        {
          class: 'shelf-card game-card',
          type: 'button',
          disabled: !available,
          dataset: {game: item.id},
          'aria-disabled': String(!available),
          onclick: () => {
            if (playableInMode(item, selection.mode)) play(item.id, selection.mode)
          }
        },
        cover(item),
        el(
          'div',
          {class: 'shelf-card-body'},
          el('span', {class: 'shelf-kind'}, available ? item.category : '仅双人'),
          el('h3', null, item.name),
          el('p', null, item.desc),
          el('span', {class: 'card-arrow', 'aria-hidden': 'true'}, '↗')
        )
      )
      grid.append(card)
    }
  }
  function option(parent, key, value, title) {
    parent.append(
      el(
        'button',
        {
          type: 'button',
          dataset: {key, value},
          onclick: () => {
            selection[key] = value
            showShelf()
          }
        },
        title
      )
    )
  }
  option(modes, 'mode', 'duo', '和朋友玩')
  option(modes, 'mode', 'solo', '单人练习')
  for (const category of CATEGORIES.filter(c => c === '全部' || GAME_LIST.some(g => g.category === c))) {
    option(filters, 'category', category, category)
  }
  showShelf()
  const shelf = el(
    'section',
    {class: 'shelf'},
    el('div', {class: 'shelf-heading'}, el('h2', null, '游戏架', count), modes),
    filters,
    grid
  )
  const details = el('details', {class: 'club-diagnostics'}, el('summary', null, '连接诊断'), diagnostics())
  return el('div', {class: 'club'}, header, feature, shelf, details)
}
