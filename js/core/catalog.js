import {el} from './ui.js'
import {GAME_LIST, GAMES, playableInMode} from '../games/registry.js'

export const CATEGORIES = ['全部', '棋盘策略', '动作技巧', '聚会益智', '合作解谜']

function cover(game, featured = false) {
  const photo = el('img', {
    src: './art/' + (featured && game.coverWide ? game.coverWide : game.id) + '.webp',
    alt: '',
    decoding: 'async',
    loading: featured ? 'eager' : 'lazy'
  })
  if (!featured) return el('div', {class: 'cover-art'}, photo)
  // 灯室在原画的 (910, 48)，光束和水纹跟随画面等比裁切。
  const svg = (tag, attrs, ...children) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value)
    n.append(...children)
    return n
  }
  const scene = svg('svg', {viewBox: '0 0 1060 530', preserveAspectRatio: 'xMaxYMin slice', 'aria-hidden': 'true'},
    svg('defs', {}, svg('linearGradient', {id: 'beam'},
      svg('stop', {offset: '0', 'stop-color': '#ffd977', 'stop-opacity': 0}),
      svg('stop', {offset: '1', 'stop-color': '#fff8cb', 'stop-opacity': 0.86}))),
    svg('path', {class: 'lamp-ray', d: 'M908 45 L310 0 L310 164 L908 54Z', fill: 'url(#beam)'}),
    svg('circle', {class: 'lamp-core', cx: 910, cy: 48, r: 11, fill: '#fffad2'}),
    ...[[368,22],[686,123],[1032,48],[475,52],[986,28],[199,16],[739,80]].map(([x,y],i) =>
      svg('path', {class: 'night-star', d: 'M'+x+' '+y+'m0 -10l2 8 8 2-8 2-2 8-2-8-8-2 8-2z', fill: '#fff8cc', style: 'animation-delay:-'+(i*0.61)+'s'})),
    ...[0,1,2].map(i => svg('path', {class: 'wavelet', d: 'M882 293h41m-27 10h46m-74 11h35m-16 6h37', stroke:'#ffe49f',
      'stroke-width': 3, 'stroke-linecap':'round', style:'animation-delay:-'+i*0.8+'s', transform:'translate(0 '+(i*36)+')'})))
  return el('div', {class: 'feature-art'}, photo, scene)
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

  const cards = new Map()
  const mark = el('span', {class: 'filter-mark', 'aria-hidden': 'true'})
  function showShelf() {
    const animate = document.documentElement.dataset.motion !== 'reduced'
    const current = filters.querySelector('[aria-pressed="true"]')
    const old = new Map([...grid.children].map(c => [c, c.getBoundingClientRect()]))
    for (const b of [...modes.children, ...filters.children]) {
      b.setAttribute('aria-pressed', String(b.dataset.value === selection[b.dataset.key]))
    }
    const games = GAME_LIST.filter(
      item => selection.category === '全部' || item.category === selection.category
    )
    count.textContent = games.length + ' 款'
    const next = [...filters.children].find(b => b.dataset.value === selection.category)
    const from = current?.getBoundingClientRect()
    next.append(mark)
    if (animate && from && next !== current) {
      const to = next.getBoundingClientRect()
      mark.animate?.([{transform: 'translateX(' + (from.left - to.left + (from.width-to.width)/2) + 'px) scaleX(' + (from.width/to.width) + ')'}, {transform:'none'}], {duration:230,easing:'ease-out'})
    }
    for (const card of [...grid.children]) {
      if (!games.includes(GAMES[card.dataset.game])) card.remove()
    }
    for (const [i, item] of games.entries()) {
      const available = playableInMode(item, selection.mode)
      let card = cards.get(item.id)
      if (!card) card = el(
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
      cards.set(item.id, card)
      card.disabled = !available
      card.setAttribute('aria-disabled', String(!available))
      card.querySelector('.shelf-kind').textContent = available ? item.category : '仅双人'
      if (grid.children[i] !== card) grid.insertBefore(card, grid.children[i] || null)
    }
    if (!animate) return
    for (const [i, card] of [...grid.children].entries()) {
      const before = old.get(card)
      const after = card.getBoundingClientRect()
      const dx = before ? before.left - after.left : 0
      const dy = before ? before.top - after.top : 12
      if (before && !dx && !dy) continue
      card.animate?.([
        {opacity: before ? 1 : 0, transform: 'translate('+dx+'px,'+dy+'px) rotate('+(before ? 0 : -1.4)+'deg)'},
        {opacity: 1, transform:'none'}
      ], {duration:260, delay:before ? 0 : Math.min(i,6)*32, fill:'backwards', easing:'cubic-bezier(.2,.75,.3,1)'})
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
