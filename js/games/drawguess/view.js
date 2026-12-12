import {fitCanvas} from '../../core/gamekit.js'

export const PALETTE = ['#183e39', '#d84739', '#f2a91d', '#3da77b', '#298dc4', '#5b5ca9', '#c95f97']
export const SIZES = [4, 9, 16]

/**
 * 画板：保存笔画历史，尺寸变化时重画。
 * 坐标统一用 0–1 的归一化值，和画布实际像素无关。
 */
export function createInkLayer(canvas) {
  const strokes = []
  let w = 0
  let h = 0
  let ctx = null

  function resize() {
    const fitted = fitCanvas(canvas)
    w = fitted.w
    h = fitted.h
    ctx = fitted.ctx
    redraw()
  }

  function lineWidth(size) {
    return Math.max(1.5, (size * w) / 320)
  }

  // 三层干笔触。收包、手绘和转屏重绘走同一段代码，毛边随笔粗等比缩放。
  function segment(stroke, i) {
    const a = stroke.p[Math.max(i - 1, 0)]
    const b = stroke.p[i]
    const ratio = stroke.aspect || w/h
    const rw = Math.min(w, h*ratio)
    const rh = rw/ratio
    const width = lineWidth(stroke.s) * (rw/w)
    ctx.save()
    ctx.translate((w-rw)/2,(h-rh)/2)
    ctx.strokeStyle = stroke.c
    ctx.fillStyle = stroke.c
    ctx.lineCap = 'round'
    if (a[0] === b[0] && a[1] === b[1]) {
      ctx.beginPath()
      ctx.arc(a[0] * rw, a[1] * rh, width * 0.42, 0, Math.PI * 2)
      ctx.fill()
    } else {
      for (const [offset, thickness, opacity] of [[0, 0.84, 1], [0.45, 0.08, 0.57], [-0.52, 0.07, 0.31]]) {
        const dx = offset * width * 0.82
        const dy = offset * width * 0.74
        ctx.globalAlpha = opacity
        ctx.lineWidth = Math.max(0.45, thickness * width)
        ctx.beginPath()
        ctx.moveTo(a[0] * rw + dx, a[1] * rh + dy)
        ctx.lineTo(b[0] * rw + dx, b[1] * rh + dy)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  function drawStroke(stroke) {
    if (!ctx) return
    for (let i = 0; i < stroke.p.length; i++) segment(stroke, i)
  }

  function redraw() {
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    for (const stroke of strokes) drawStroke(stroke)
  }

  return {
    resize,
    redraw,
    /** 新增一笔（对方发来的整笔） */
    add(stroke) {
      strokes.push(stroke)
      drawStroke(stroke)
    },
    /** 追加一个点到自己正在画的那一笔 */
    extend(stroke, point) {
      stroke.p.push(point)
      if (ctx) segment(stroke, stroke.p.length - 1)
    },
    // 以原笔迹离屏重绘，猜手的软键盘和横竖屏都不会压扁画册。
    print() {
      const page = document.createElement('canvas')
      page.width = 400
      page.height = 442
      const saved = {w,h,ctx}
      w = page.width
      h = page.height
      ctx = page.getContext('2d')
      redraw()
      w = saved.w
      h = saved.h
      ctx = saved.ctx
      return page
    },
    clear() {
      strokes.length = 0
      redraw()
    },
    get strokeCount() {
      return strokes.length
    }
  }
}

// 拼图只取揭晓后的作品与题名，不会截入猜词输入框、聊天室或房间信息。
export function albumPrint(pages, caption) {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 640
  const c = canvas.getContext('2d')
  const table = c.createLinearGradient(0,0,960,640)
  table.addColorStop(0,'#20675b')
  table.addColorStop(1,'#0f3e3c')
  c.fillStyle = table
  c.fillRect(0,0,960,640)
  for (let i=0;i<1200;i++) {
    c.fillStyle = '#fdf0bd27'
    c.fillRect(i*0.618%1*960,i*0.447%1*640,i%3+1,1)
  }
  c.save()
  c.translate(480,320)
  c.textAlign = 'center'
  for (const [i,sign] of [-1,1].entries()) {
    const page = pages[i]
    c.save()
    c.translate(sign*226,0)
    c.rotate(0.028*sign)
    c.shadowColor = '#10282888'
    c.shadowBlur = 12
    c.shadowOffsetY = 7
    c.fillStyle = '#fff9e9'
    c.fillRect(-211,-262,422,524)
    c.shadowColor = 'transparent'
    c.strokeStyle = '#cabc9d'
    c.lineWidth = 1
    c.strokeRect(-201,-252,402,504)
    if (page) {
      c.drawImage(page.canvas,-200,-232)
      c.fillStyle = '#203e39'
      c.font = 'bold 30px serif'
      c.fillText(page.word,0,233,310)
      c.fillStyle = page.correct ? '#bd503b' : '#9c7954'
      c.font = 'bold 22px serif'
      c.fillText(page.correct ? '猜中' : '揭晓',155,233)
    }
    c.rotate(sign * 0.065)
    c.fillStyle = i ? '#fbc363d0' : '#f48666d6'
    c.fillRect(-70,-282,140,48)
    for(let j=-62;j<=64;j+=12) {
      c.fillStyle = '#fff7d368'
      c.fillRect(j,-282,4,48)
    }
    c.restore()
  }
  c.restore()
  return {canvas, caption}
}
