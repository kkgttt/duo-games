import {el} from '../../core/ui.js'
import {fitBox, fitCanvas} from '../../core/gamekit.js'
import {createAtlas, sail, tide} from './atlas.js'
import {LEVELS, maskAt, litCells, sailingPath} from './logic.js'
import {paintIslands} from './islands.js'

const compass = {1: 'north', 2: 'east', 4: 'south', 8: 'west'}

function buildCell(i, onTurn) {
  const arms = [1, 2, 4, 8].map(bit => el('i', {class: 'bridge-arm arm-' + bit}))
  const track = el('span', {class: 'bridge-track'}, arms)
  const marker = el('span', {class: 'bridge-marker'})
  const port = el('span', {class: 'bridge-port'})
  const button = el('button', {
    class: 'bridge-cell',
    type: 'button',
    dataset: {cell: String(i)},
    onclick: () => onTurn(i)
  }, track, marker, port)
  return {button, track, marker, port, arms}
}

// 以灯塔为源点升起一束星光，仅存在于通关动画的最后约 200ms。
function lightBeacon(brush, origin, radius, progress) {
  if (progress < 0 || progress >= 1) return
  brush.save()
  brush.fillStyle = '#fff8be'
  brush.globalAlpha = 1 - progress * progress
  for (let i = -2; i <= 2; i++) {
    const x = origin.x + i * radius * 5 * progress
    const y = origin.y - (16 - Math.abs(i) * 4) * radius * progress
    const r = radius * (i % 2 ? 0.8 : 1.45)
    brush.beginPath()
    for (let j = 0; j < 8; j++) {
      const a = Math.PI * j / 4
      const d = j % 2 ? 0.28 * r : r
      brush.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
    }
    brush.closePath()
    brush.fill()
  }
  brush.restore()
}

export function createBridgeView(container, ctx, onTurn, hints = false) {
  const atlas = createAtlas(ctx.room()?.contentVersion === 2 ? LEVELS.length : 3)
  const title = el('strong', null)
  const steps = el('strong', {class: 'bridge-steps', 'aria-live': 'polite'})
  const mine = ctx.role === 'host' ? '太阳' : '月亮'
  const bar = el('div', {class: 'bridge-info'}, title, el('span', {class: 'bridge-player '+ctx.role}, mine + '桥手'), steps,atlas.open)
  const board = el('div', {class: 'bridge-board', role: 'group', 'aria-label': '星桥海图'})
  const sky = el('canvas', {class: 'island-sky', 'aria-hidden': 'true'})
  const meteor = el('span', {class: 'shooting-star', 'aria-hidden': 'true'})
  const sea = el('canvas',{class:'island-sky','aria-hidden':'true'})
  const stage = el('div', {class: 'stage bridge-stage'}, sky, sea, meteor, board, atlas.root)
  const hint = el('div', {class: 'table-note'}, '点自己的桥片旋转，让航线从入口连到灯塔。')
  const tiles = Array.from({length: 25}, (_, i) => buildCell(i, onTurn))
  const flow = el('canvas', {class: 'bridge-flow', 'aria-hidden': 'true'})
  board.append(...tiles.map(tile => tile.button), flow)
  container.append(bar, stage, hint)

  let layout
  let centers
  let pulse
  let lit = new Set()
  let water
  let lastWave = -Infinity
  let currentMap
  let messageUntil = 0
  let marked
  let prompt = ''
  function backdrop() {
    if (!currentMap || !centers) return
    const {ctx: brush, w, h} = fitCanvas(sky)
    water = fitCanvas(sea)
    water.top = board.offsetTop
    const area = {x:board.offsetLeft, y:board.offsetTop, w:board.offsetWidth}
    paintIslands(brush, w, h, LEVELS.indexOf(currentMap), area, centers)
  }
  const stopSizing = fitBox(board, {
    onResize() {
      board.style.height = board.style.width
      layout = fitCanvas(flow)
      centers = tiles.map(({button}) => ({
        x: button.offsetLeft + button.offsetWidth / 2,
        y: button.offsetTop + button.offsetHeight / 2
      }))
      backdrop()
    }
  })

  function setChart(map) {
    currentMap = map
    atlas.at(LEVELS.indexOf(map))
    pulse = null
    layout?.ctx.clearRect(0, 0, layout.w, layout.h)
    lit.clear()
    stage.dataset.chapter = map.chapter
    title.textContent = map.name.startsWith(map.chapter) ? map.name : map.chapter + ' · ' + map.name
    prompt = hints ? '点自己的桥片旋转，轻敲伙伴的桥片提示对方。' : '点自己的桥片旋转，让航线从入口连到灯塔。'
    hint.textContent = prompt
    backdrop()
    tiles.forEach(({button, track, marker, port, arms}, i) => {
      const cell = map.cells[i]
      button.className = 'bridge-cell ' + (cell ? cell.role : 'sea')
      button.disabled = !cell || (!hints && cell.role !== ctx.role)
      track.hidden = !cell
      if (!cell) {
        port.textContent = ''
        delete button.dataset.port
        delete button.dataset.edge
        button.setAttribute('aria-label', '海面')
        marker.textContent = ''
        return
      }
      button.classList.toggle('is-partner', cell.role !== ctx.role)
      marker.setAttribute('aria-hidden', 'true')
      const direction = i === map.start ? map.entry : i === map.end ? map.exit : 0
      button.dataset.port = i === map.start ? 'entry' : i === map.end ? 'lighthouse' : ''
      button.dataset.edge = compass[direction] || ''
      port.textContent = i === map.start ? '入口' : i === map.end ? '灯塔' : ''
      arms.forEach((arm, bit) => { arm.hidden = !(cell.mask & (1 << bit)) })
    })
  }

  function display(state, moved) {
    const map = LEVELS[state.level]
    if (map !== currentMap) setChart(map)
    const route = []
    const nextLit = litCells(state, route)
    const won = state.result === 'team-win'
    const animate = moved && !ctx.fx.reduced
    const wave = [...nextLit].filter(i => won || !lit.has(i))
    const depth = wave.length ? route[wave[0]].depth : 0
    const gap = Math.min(70, 240 / Math.max(1, wave.length))
    if (animate && wave.length) {
      const beaconAt = won ? 95 + (route[map.end].depth - depth + 1) * gap : null
      if (won) board.style.setProperty('--beacon-delay', beaconAt + 'ms')
      pulse = {wave, route, depth, gap, at: performance.now(), beaconAt, beacon: map.end,
        path:sailingPath(state,route),tone:-1,flashed:false}
    } else if (moved) {
      pulse = null
      layout?.ctx.clearRect(0, 0, layout.w, layout.h)
    }
    board.classList.toggle('has-won', won)
    board.classList.toggle('is-still', Boolean(ctx.fx.reduced))
    steps.textContent = '余 ' + state.left + ' 步'
    steps.classList.toggle('is-low', state.left <= 3 && !won)
    if (state.result) {
      atlas.root.hidden = true
      marked?.classList.remove('is-nudged')
      messageUntil = 0
    }
    if (won) hint.textContent = '航线接通，灯塔亮了！'
    if (state.result === 'team-loss') hint.textContent = '步数用完了，再试一次吧。'
    tiles.forEach(({button, track, port}, i) => {
      const cell = map.cells[i]
      if (!cell) return
      button.disabled = (!hints && cell.role !== ctx.role) || Boolean(state.result)
      const label = cell.role === 'host' ? '太阳' : '月亮'
      const mask = maskAt(state, i)
      const directions = ['上', '右', '下', '左'].filter((_, d) => mask & (1 << d)).join('、')
      button.setAttribute('aria-label',
        (hints && cell.role !== ctx.role ? '提示队友，' : '') + port.textContent + label + '桥片，第' + (Math.floor(i / 5) + 1) + '行第' + ((i % 5) + 1) + '列，连接' + directions)
      const delay = animate && nextLit.has(i) && !lit.has(i) ? 95 + (route[i].depth - depth) * gap : 0
      button.style.setProperty('--light-delay', delay + 'ms')
      button.classList.toggle('is-lit', nextLit.has(i))
      track.style.transform = 'rotate(' + state.turns[i] * 90 + 'deg)'
    })
    lit = nextLit
  }

  // 岔路并行传播。起点和终点始终取自布局后的格心，旋转屏幕后立即生效。
  function update() {
    if (messageUntil && performance.now() >= messageUntil) {
      marked?.classList.remove('is-nudged')
      hint.textContent = prompt
      messageUntil = 0
    }
    const now = performance.now()
    if (water && !ctx.fx.reduced && document.documentElement.dataset.quality !== 'light' && now-lastWave > 50) {
      water.ctx.clearRect(0,0,water.w,water.h)
      tide(water.ctx,water.w,water.h,water.top,now)
      lastWave = now
    }
    if (!pulse || !layout) return
    const {ctx: brush, w, h} = layout
    brush.clearRect(0, 0, w, h)
    const age = performance.now() - pulse.at
    if (age > (pulse.path.length ? 1320 : 535) || ctx.fx.reduced) {
      pulse = null
      return
    }
    const radius = Math.max(2.8, w * 0.012)
    for (const index of pulse.wave) {
      const edge = pulse.route[index]
      const to = centers[index]
      const from = centers[edge.from] || to
      const elapsed = age - 95 - (edge.depth - pulse.depth) * pulse.gap
      if (elapsed < 0) continue
      const t = Math.min(1, elapsed / pulse.gap)
      if (elapsed > pulse.gap + 120) continue
      const x = from.x + (to.x - from.x) * t
      const y = from.y + (to.y - from.y) * t
      brush.globalAlpha = Math.min(1, (pulse.gap + 120 - elapsed) / 120)
      brush.strokeStyle = '#ffe171'
      brush.lineWidth = radius
      brush.beginPath()
      brush.moveTo(from.x, from.y)
      brush.lineTo(x, y)
      brush.stroke()
      brush.fillStyle = '#fffdd4'
      brush.beginPath()
      brush.arc(x, y, radius, 0, 2 * Math.PI)
      brush.fill()
    }
    brush.globalAlpha = 1
    const arriving = pulse.path.length > 0
    const tone = Math.min(arriving ? 6 : Math.min(2,pulse.wave.length-1),Math.floor((age-90)/(arriving ? 144 : 80)))
    if (tone > pulse.tone) {
      pulse.tone = tone
      ctx.audio.play('bridge'+tone)
    }
    if (arriving && age >= 110) sail(brush,centers,pulse.path,age,w)
    if (arriving && age >= 1010) {
      const to = centers[pulse.beacon]
      if (!pulse.flashed) {
        const bounds = flow.getBoundingClientRect()
        ctx.fx.burst(bounds.left + to.x, bounds.top + to.y, '#ffdd80', 13, 'star')
        pulse.flashed = true
      }
      lightBeacon(brush, to, radius, (age - 1010) / 265)
    }
  }

  return {
    stage, display, update, destroy: stopSizing,
    nudge(i, sent) {
      marked?.classList.remove('is-nudged')
      marked = tiles[i].button
      marked.classList.add('is-nudged')
      hint.textContent = sent ? '已轻敲伙伴的桥片，没有消耗步数。' : '伙伴轻敲了这块桥片，试试转动它吧。'
      ctx.audio.play('glass')
      ctx.haptics.buzz(10)
      messageUntil = performance.now() + 1900
    },
    cooldown() {
      hint.textContent = '两秒可以轻敲一次，等一等伙伴吧。'
      messageUntil = performance.now() + 800
    }
  }
}
