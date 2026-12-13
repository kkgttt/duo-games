import {COLS} from './logic.js'

// 轻点旋转、横拖移列、下拖软降。硬降仅由明确按键触发，避开滑动误锁。
export function dragStep(start, x, y, cell) {
  const dx = x - start.x
  const dy = y - start.y
  const unit = Math.max(12, Math.min(32, cell))
  const across = Math.abs(dx) >= Math.abs(dy)
  const steps = Math.trunc((across ? dx : Math.max(0, dy)) / unit) || 0
  return {
    x: across ? start.x + steps * unit : x,
    y: across ? y : start.y + steps * unit,
    horizontal: across ? steps : 0,
    down: across ? 0 : steps
  }
}

export function boardGestures(canvas, enabled, actions) {
  let touch = null
  const clear = () => { touch = null }

  function track(e) {
    if (!touch || touch.id !== e.pointerId || !enabled()) return
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 8) touch.dragged = true
    if (!touch.dragged) return
    const next = dragStep(touch, e.clientX, e.clientY, touch.cell)
    if (!next.horizontal && !next.down) return
    if (next.horizontal) actions.move(next.horizontal)
    if (next.down) actions.lower(next.down)
    touch.x = next.x
    touch.y = next.y
  }

  const handlers = {
    pointerdown(event) {
      if (!enabled() || touch || event.isPrimary === false || event.button !== 0) return
      touch = {id: event.pointerId, x: event.clientX, y: event.clientY, cell: canvas.clientWidth / COLS}
      canvas.setPointerCapture?.(event.pointerId)
    },
    pointermove: track,
    pointerup(event) {
      if (!touch || touch.id !== event.pointerId) return
      track(event)
      if (!touch.dragged && enabled()) actions.rotate()
      clear()
    },
    pointercancel(event) { if (touch?.id === event.pointerId) clear() },
    lostpointercapture(event) { if (touch?.id === event.pointerId) clear() },
    contextmenu(event) { event.preventDefault() }
  }
  for (const [name, fn] of Object.entries(handlers)) canvas.addEventListener(name, fn)
  document.addEventListener('visibilitychange', clear)
  window.addEventListener('resize', clear)
  return {
    clear,
    destroy() {
      clear()
      window.removeEventListener('resize', clear)
      document.removeEventListener('visibilitychange', clear)
      for (const [name, fn] of Object.entries(handlers)) canvas.removeEventListener(name, fn)
    }
  }
}
