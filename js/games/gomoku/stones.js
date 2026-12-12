// 五子棋和黑白棋共用一套石子。分层画底沿，避免每帧给每颗棋子计算模糊阴影。
export function drawStone(ctx, x, y, radius, dark, alpha = 1) {
  ctx.save()
  ctx.globalAlpha = alpha
  function disc(offset, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y + offset * radius, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  disc(0.19, 'rgba(43,25,8,.18)')
  disc(0.1, dark ? '#0d1717' : '#aa906f')
  const surface = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.44, 0, x, y, radius)
  surface.addColorStop(0, dark ? '#61716e' : '#ffffff')
  surface.addColorStop(0.52, dark ? '#253631' : '#fff9e7')
  surface.addColorStop(1, dark ? '#0b171a' : '#d8c6ab')
  disc(0, surface)
  ctx.beginPath()
  ctx.arc(x, y, radius * 0.74, Math.PI * 1.12, Math.PI * 1.55)
  ctx.strokeStyle = dark ? 'rgba(255,255,255,.29)' : '#fff'
  ctx.lineWidth = Math.max(1, radius * 0.1)
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.restore()
}

export function dropScale(elapsed) {
  const t = Math.max(0, Math.min(1, elapsed / 205))
  return 1 + (1 - t) ** 2 * (2.55 * t - 0.65)
}
