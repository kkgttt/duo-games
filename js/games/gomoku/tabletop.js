// 三种桌面棋共用按住预览、滑动校准、松手提交。触屏显示手指上方的放大镜。
export function pressToPlay(canvas, view, {enabled, pick, center, submit, label}) {
  const stage = canvas.parentElement.parentElement
  const lens = document.createElement('canvas')
  lens.className = 'board-lens'
  lens.setAttribute('aria-hidden', 'true')
  lens.width = lens.height = 184
  lens.hidden = true
  stage.append(lens)
  let pressed = null

  function show(event) {
    const hit = enabled() && pick(event) || null
    view.setHover(hit)
    lens.hidden = !hit || pressed === null || event.pointerType === 'mouse'
    if (lens.hidden) return hit
    const [cx, cy] = center(hit)
    const area = stage.getBoundingClientRect()
    const rect = canvas.getBoundingClientRect()
    const factor = canvas.width / rect.width
    const span = Math.min(rect.width, Math.max(50, (view.cell || 36) * 2.6))
    const brush = lens.getContext('2d')
    brush.fillStyle = '#be8244'
    brush.fillRect(0, 0, 184, 184)
    brush.drawImage(canvas, (cx - span / 2) * factor, (cy - span / 2) * factor, span * factor, span * factor, 0, 0, 184, 184)
    brush.beginPath()
    brush.arc(92, 92, 36, 0, Math.PI * 2)
    brush.strokeStyle = '#fffcda'
    brush.lineWidth = 3
    brush.stroke()
    if (label) {
      brush.fillStyle = '#143f38'
      brush.fillRect(0, 135, 184, 49)
      brush.textAlign = 'center'
      brush.fillStyle = '#fff4c6'
      brush.font = 'bold 26px sans-serif'
      brush.fillText(label(hit), 92, 164, 104)
    }
    const x = rect.left - area.left + cx
    const y = rect.top - area.top + cy
    // 顶部两行的手势向侧边避让，避免把放大镜放到手掌下方。
    const nearTop = y < 114
    const side = nearTop ? (x < area.width / 2 ? 93 : -93) : 0
    lens.style.left = Math.max(2, Math.min(area.width - 94, x - 46 + side)) + 'px'
    lens.style.top = Math.max(2, Math.min(area.height - 94, nearTop ? y - 59 : y - 130)) + 'px'
    return hit
  }

  function reset() {
    const id = pressed
    pressed = null
    if (id !== null && canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id)
    lens.hidden = true
    view.setHover(null)
  }
  const handlers = {
    pointerdown(event) {
      if (event.isPrimary === false || event.button !== 0 || pressed !== null || !enabled()) return
      pressed = event.pointerId
      canvas.setPointerCapture?.(pressed)
      show(event)
    },
    pointermove(event) {
      if (event.pointerId === pressed || (pressed === null && event.pointerType === 'mouse')) show(event)
    },
    pointerup(event) {
      if (event.pointerId !== pressed) return
      const hit = enabled() && pick(event)
      reset()
      if (hit) submit(hit)
    },
    pointercancel(event) {
      if (event.pointerId === pressed) reset()
    },
    lostpointercapture(event) {
      if (event.pointerId === pressed) reset()
    },
    pointerleave() {
      if (pressed === null) view.setHover(null)
    },
    contextmenu(event) {
      event.preventDefault()
    }
  }
  for (const [type, fn] of Object.entries(handlers)) canvas.addEventListener(type, fn)
  window.addEventListener('resize', reset)
  document.addEventListener('visibilitychange', reset)
  return {
    reset,
    destroy() {
      reset()
      for (const [type, fn] of Object.entries(handlers)) canvas.removeEventListener(type, fn)
      window.removeEventListener('resize', reset)
      document.removeEventListener('visibilitychange', reset)
      lens.remove()
    }
  }
}

// 只截取棋盘。跳到动画最后一帧，避免截到只翻了一半的棋子或尚未画完的连线。
export function keepsake(canvas, view, caption) {
  view.draw(Infinity)
  const copy = document.createElement('canvas')
  copy.width = canvas.width
  copy.height = canvas.height
  copy.getContext('2d').drawImage(canvas, 0, 0)
  return {canvas: copy, caption}
}

// 静态底板在转屏时重绘，平时只合成棋子和提示，避免木纹与绒布反复计算。
export function boardSurface(canvas) {
  const backing = document.createElement('canvas')
  let key
  return (ctx, w, h, paint) => {
    const next = [canvas.width, canvas.height, w, h].join(',')
    if (key !== next) {
      backing.width = canvas.width
      backing.height = canvas.height
      const brush = backing.getContext('2d')
      brush.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
      paint(brush)
      key = next
    }
    ctx.drawImage(backing, 0, 0, w, h)
  }
}
