import {el} from '../../core/ui.js'
import {fitBox, fitCanvas} from '../../core/gamekit.js'
import {LEVELS, maskAt, litCells} from './logic.js'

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

export function createBridgeView(container, ctx, onTurn) {
  const title = el('strong', null)
  const steps = el('strong', {class: 'bridge-steps', 'aria-live': 'polite'})
  const mine = ctx.role === 'host' ? '☀ 太阳' : '☾ 月亮'
  const bar = el('div', {class: 'bridge-info'}, title, el('span', null, mine + '桥手'), steps)
  const board = el('div', {class: 'bridge-board', role: 'group', 'aria-label': '星桥海图'})
  const stage = el('div', {class: 'stage bridge-stage'}, board)
  const hint = el('div', {class: 'table-note'}, '点自己的桥片旋转，让航线从入口连到灯塔。')
  const tiles = Array.from({length: 25}, (_, i) => buildCell(i, onTurn))
  const flow = el('canvas', {class: 'bridge-flow', 'aria-hidden': 'true'})
  board.append(...tiles.map(tile => tile.button), flow)
  container.append(bar, stage, hint)

  let layout
  let centers
  let pulse
  let lit = new Set()
  let currentMap
  const stopSizing = fitBox(board, {
    onResize() {
      board.style.height = board.style.width
      layout = fitCanvas(flow)
      centers = tiles.map(({button}) => ({
        x: button.offsetLeft + button.offsetWidth / 2,
        y: button.offsetTop + button.offsetHeight / 2
      }))
    }
  })

  function setChart(map) {
    currentMap = map
    pulse = null
    layout?.ctx.clearRect(0, 0, layout.w, layout.h)
    lit.clear()
    stage.dataset.chapter = map.chapter
    title.textContent = map.name.startsWith(map.chapter) ? map.name : map.chapter + ' · ' + map.name
    hint.textContent = map.chapter === '浅湾'
      ? '点自己的桥片旋转，让航线从入口连到灯塔。'
      : '留意三岔口，连到灯塔就能过关。'
    tiles.forEach(({button, track, marker, port, arms}, i) => {
      const cell = map.cells[i]
      button.className = 'bridge-cell ' + (cell ? cell.role : 'sea')
      button.disabled = cell?.role !== ctx.role
      track.hidden = !cell
      if (!cell) {
        port.textContent = ''
        delete button.dataset.port
        delete button.dataset.edge
        button.setAttribute('aria-label', '海面')
        marker.textContent = i % 4 === 1 ? '✦' : ''
        return
      }
      marker.textContent = cell.role === 'host' ? '☀' : '☾'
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
      pulse = {wave, route, depth, gap, at: performance.now(), beaconAt, beacon: map.end, flashed: false}
    } else if (moved) {
      pulse = null
      layout?.ctx.clearRect(0, 0, layout.w, layout.h)
    }
    board.classList.toggle('has-won', won)
    board.classList.toggle('is-still', Boolean(ctx.fx.reduced))
    steps.textContent = '余 ' + state.left + ' 步'
    steps.classList.toggle('is-low', state.left <= 3 && !won)
    if (won) hint.textContent = '航线接通，灯塔亮了！'
    if (state.result === 'team-loss') hint.textContent = '步数用完了，再试一次吧。'
    tiles.forEach(({button, track, port}, i) => {
      const cell = map.cells[i]
      if (!cell) return
      button.disabled = cell.role !== ctx.role || Boolean(state.result)
      const label = cell.role === 'host' ? '太阳' : '月亮'
      const mask = maskAt(state, i)
      const directions = ['上', '右', '下', '左'].filter((_, d) => mask & (1 << d)).join('、')
      button.setAttribute('aria-label',
        port.textContent + label + '桥片，第' + (Math.floor(i / 5) + 1) + '行第' + ((i % 5) + 1) + '列，连接' + directions)
      const delay = animate && nextLit.has(i) && !lit.has(i) ? 95 + (route[i].depth - depth) * gap : 0
      button.style.setProperty('--light-delay', delay + 'ms')
      button.classList.toggle('is-lit', nextLit.has(i))
      track.style.transform = 'rotate(' + state.turns[i] * 90 + 'deg)'
    })
    lit = nextLit
  }

  // 岔路并行传播。起点和终点始终取自布局后的格心，旋转屏幕后立即生效。
  function update() {
    if (!pulse || !layout) return
    const {ctx: brush, w, h} = layout
    brush.clearRect(0, 0, w, h)
    const age = performance.now() - pulse.at
    if (age > 535 || ctx.fx.reduced) {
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
    if (pulse.beaconAt !== null && age >= pulse.beaconAt) {
      const to = centers[pulse.beacon]
      if (!pulse.flashed) {
        const bounds = flow.getBoundingClientRect()
        ctx.fx.burst(bounds.left + to.x, bounds.top + to.y, '#ffdd80', 13, 'star')
        pulse.flashed = true
      }
      lightBeacon(brush, to, radius, (age - pulse.beaconAt) / 200)
    }
  }

  return {stage, display, update, destroy: stopSizing}
}
