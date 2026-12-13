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
  ctx.beginPath()
  ctx.ellipse(x + 0.12 * radius, y + 0.23 * radius, radius * 1.02, radius * 0.97, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(37,26,15,.23)'
  ctx.fill()
  disc(0.19, 'rgba(43,25,8,.18)')
  disc(0.1, dark ? '#0d1717' : '#aa906f')
  const surface = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.44, 0, x, y, radius)
  surface.addColorStop(0, dark ? '#61716e' : '#ffffff')
  surface.addColorStop(0.47, dark ? '#223431' : '#fcf4dd')
  surface.addColorStop(0.78, dark ? '#0c191a' : '#e6d5b6')
  surface.addColorStop(1, dark ? '#294441' : '#c7ae8b')
  disc(0, surface)
  ctx.beginPath()
  ctx.arc(x, y, radius * 0.74, Math.PI * 1.12, Math.PI * 1.55)
  ctx.strokeStyle = dark ? 'rgba(255,255,255,.29)' : '#fff'
  ctx.lineWidth = Math.max(1, radius * 0.1)
  ctx.lineCap = 'round'
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(x - 0.29 * radius, y - 0.46 * radius, radius * 0.2, radius * 0.08, -0.55, 0, Math.PI * 2)
  ctx.fillStyle = dark ? '#effffb67' : '#ffffffd9'
  ctx.fill()
  ctx.beginPath()
  // 高处窗格映在抛光棋子上
  ctx.save()
  ctx.translate(x - radius * 0.29, y - radius * 0.34)
  ctx.rotate(-0.32)
  ctx.fillStyle = dark ? '#f5ffff55' : '#ffffffbf'
  for (const u of [0, 0.18]) for (const v of [0, 0.16]) {
    ctx.fillRect(u * radius, v * radius, 0.115 * radius, 0.1 * radius)
  }
  ctx.restore()
  ctx.arc(x, y, radius * 0.90, 0.29, 1.47)
  ctx.strokeStyle = dark ? '#9cbbb34f' : '#fff6da8c'
  ctx.lineWidth = radius * 0.055
  ctx.stroke()
  ctx.restore()
}

export function dropScale(elapsed) {
  const t = Math.max(0, Math.min(1, elapsed / 205))
  return 1 + (1 - t) ** 2 * (2.55 * t - 0.65)
}
