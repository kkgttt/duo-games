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
    const width = lineWidth(stroke.s)
    ctx.save()
    ctx.strokeStyle = stroke.c
    ctx.fillStyle = stroke.c
    ctx.lineCap = 'round'
    if (a[0] === b[0] && a[1] === b[1]) {
      ctx.beginPath()
      ctx.arc(a[0] * w, a[1] * h, width * 0.42, 0, Math.PI * 2)
      ctx.fill()
    } else {
      for (const [offset, thickness, opacity] of [[0, 0.84, 1], [0.45, 0.08, 0.57], [-0.52, 0.07, 0.31]]) {
        const dx = offset * width * 0.82
        const dy = offset * width * 0.74
        ctx.globalAlpha = opacity
        ctx.lineWidth = Math.max(0.45, thickness * width)
        ctx.beginPath()
        ctx.moveTo(a[0] * w + dx, a[1] * h + dy)
        ctx.lineTo(b[0] * w + dx, b[1] * h + dy)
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
    clear() {
      strokes.length = 0
      redraw()
    },
    get strokeCount() {
      return strokes.length
    }
  }
}
