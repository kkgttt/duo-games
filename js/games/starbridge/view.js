import {el} from '../../core/ui.js'
import {fitBox} from '../../core/gamekit.js'
import {LEVELS, maskAt, litCells} from './logic.js'

export function createBridgeView(container, role, onTurn) {
  const title = el('strong', null)
  const steps = el('strong', {class: 'bridge-steps'})
  const mine = role === 'host' ? '☀ 太阳' : '☾ 月亮'
  const bar = el('div', {class: 'bridge-info'}, title, el('span', null, mine + '桥手'), steps)
  const board = el('div', {class: 'bridge-board', role: 'group', 'aria-label': '星桥海图'})
  const stage = el('div', {class: 'stage bridge-stage'}, board)
  const hint = el('div', {class: 'table-note'}, '点自己的桥片旋转，让航线从入口连到灯塔。')

  container.append(bar, stage, hint)
  const stopSizing = fitBox(board, {
    onResize: () => {
      board.style.height = board.style.width
    }
  })

  const buttons = []
  for (let i = 0; i < 25; i++) {
    const pipes = [1, 2, 4, 8].map(bit => el('i', {class: 'bridge-arm arm-' + bit}))
    const marker = el('span', {class: 'bridge-marker'})
    const port = el('span', {class: 'bridge-port'})
    const b = el(
      'button',
      {
        class: 'bridge-cell',
        type: 'button',
        dataset: {cell: String(i)},
        onclick: () => {
          onTurn(i)
        }
      },
      pipes,
      marker,
      port
    )
    board.append(b)
    buttons.push({b, pipes, marker, port})
  }
  function display(state) {
    const map = LEVELS[state.level]
    const lit = litCells(state)
    title.textContent = state.level + 1 + ' / 3 · ' + map.name
    steps.textContent = '余 ' + state.left + ' 步'
    buttons.forEach(({b, pipes, marker, port}, i) => {
      const cell = map.cells[i]
      b.className = 'bridge-cell ' + (cell ? cell.role + (lit.has(i) ? ' is-lit' : '') : 'sea')
      b.disabled = !cell || cell.role !== role || Boolean(state.result)
      const label = cell?.role === 'host' ? '太阳' : '月亮'
      const mask = maskAt(state, i)
      const directions = ['上', '右', '下', '左'].filter((_, d) => mask & (1 << d)).join('、')
      b.setAttribute(
        'aria-label',
        cell
          ? label + '桥片，第' + (Math.floor(i / 5) + 1) + '行第' + ((i % 5) + 1) + '列，连接' + directions
          : '海面'
      )
      marker.textContent = cell
        ? cell.role === 'host'
          ? '☀'
          : '☾'
        : [1, 4, 10, 18, 22].includes(i)
          ? '✦'
          : ''
      const direction = i === map.start ? map.entry : i === map.end ? map.exit : 0
      b.dataset.port = i === map.start ? 'entry' : i === map.end ? 'lighthouse' : ''
      b.dataset.edge = {1: 'north', 2: 'east', 4: 'south', 8: 'west'}[direction] || ''
      port.textContent = i === map.start ? '入口' : i === map.end ? '灯塔' : ''
      for (let d = 0; d < 4; d++) pipes[d].hidden = !(mask & (1 << d))
    })
  }
  return {stage, display, destroy: stopSizing}
}
