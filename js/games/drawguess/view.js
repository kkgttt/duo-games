import {fitCanvas} from '../../core/gamekit.js'

export const PALETTE = ['#1b1f3b', '#ff5d6c', '#ffc24b', '#3ddc97', '#22d3ee', '#6c7bff', '#b57bff']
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

  function drawStroke(stroke) {
    if (!ctx || !stroke.p.length) return
    ctx.save()
    ctx.strokeStyle = stroke.c
    ctx.fillStyle = stroke.c
    ctx.lineWidth = lineWidth(stroke.s)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (stroke.p.length === 1) {
      ctx.beginPath()
      ctx.arc(stroke.p[0][0] * w, stroke.p[0][1] * h, lineWidth(stroke.s) / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.beginPath()
      ctx.moveTo(stroke.p[0][0] * w, stroke.p[0][1] * h)
      for (let i = 1; i < stroke.p.length; i++) ctx.lineTo(stroke.p[i][0] * w, stroke.p[i][1] * h)
      ctx.stroke()
    }
    ctx.restore()
  }

  function drawTail(stroke) {
    if (!ctx || stroke.p.length < 2) return
    const a = stroke.p[stroke.p.length - 2]
    const b = stroke.p[stroke.p.length - 1]
    ctx.save()
    ctx.strokeStyle = stroke.c
    ctx.lineWidth = lineWidth(stroke.s)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(a[0] * w, a[1] * h)
    ctx.lineTo(b[0] * w, b[1] * h)
    ctx.stroke()
    ctx.restore()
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
      drawTail(stroke)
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
