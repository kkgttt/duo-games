// 把远景和靶纸留在静态画层。近景的投环与阴影单独绘制。
import {RADII} from './logic.js'

const palettes = [
  {sky: '#efd8ae', far: '#91afa4', near: '#578778', ground: '#f1d8ad', ink: '#765c3d', rim: '#409087'},
  {sky: '#eee7bd', far: '#a8b693', near: '#678d74', ground: '#dee3b6', ink: '#536948', rim: '#5a9072'},
  {sky: '#e7a784', far: '#da8054', near: '#ad6246', ground: '#f1c490', ink: '#884b3b', rim: '#487e8d'}
]

function disc(ctx, x, y, radius, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, 2 * Math.PI)
  ctx.fill()
}

function polygon(ctx, points, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
}

function sail(ctx, x, y, size) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  polygon(ctx, [[-22, 0], [22, -2], [16, 4], [-13, 6]], '#544335')
  polygon(ctx, [[1, -34], [1, -5], [-18, -4]], '#fff3d2')
  polygon(ctx, [[3, -27], [17, -6], [3, -6]], '#bb573b')
  ctx.fillStyle = '#795342'
  ctx.fillRect(0, -36, 1.5, 36)
  ctx.restore()
}

function bamboo(ctx, size) {
  ctx.save()
  ctx.scale(size, size)
  for (const angle of [-0.34, -0.09]) {
    ctx.rotate(angle)
    for (let i = 0; i < 5; i++) {
      const y = i * 32
      ctx.fillStyle = '#356750'
      ctx.fillRect(-3, y, 6, 31)
      ctx.fillStyle = '#79915a'
      ctx.fillRect(-2, y, 1.7, 30)
      for (let j = 0; j < 3; j++) {
        ctx.save()
        ctx.translate(0, y)
        ctx.rotate(j * 0.44 - 0.12)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(22, -10, 34 + j * 6, 0)
        ctx.quadraticCurveTo(16, 4, 0, 0)
        ctx.fillStyle = ['#4b7651', '#66864e', '#315e46'][j]
        ctx.fill()
        ctx.restore()
      }
    }
  }
  ctx.restore()
}

function cactus(ctx, x, y, size) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.strokeStyle = '#405b49'
  ctx.lineCap = 'round'
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -47)
  ctx.moveTo(-14, -30)
  ctx.quadraticCurveTo(-15, -16, 0, -16)
  ctx.moveTo(16, -38)
  ctx.quadraticCurveTo(19, -23, 0, -23)
  ctx.stroke()
  disc(ctx, 1, -53, 3.8, '#d6503c')
  ctx.restore()
}

function landscape(ctx, width, height, variant, horizon, scale, palette) {
  const {sky, far, near, ground, ink} = palette
  const skyPaint = ctx.createLinearGradient(0, 0, 0, horizon)
  skyPaint.addColorStop(0, sky)
  skyPaint.addColorStop(1, '#fff0ca')
  ctx.fillStyle = skyPaint
  ctx.fillRect(0, 0, width, height)
  const size = Math.min(scale / 210, horizon / 72)
  disc(ctx, width * 0.68, horizon * 0.45, size * 22, variant === 2 ? '#fff1ba' : '#ef9967')

  // 色纸剪出的两重远山与近岸。靶面在最上层，装饰只留在场边。
  for (const [layer, color] of [far, near].entries()) {
    const base = horizon * (layer ? 0.86 : 0.68)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, horizon)
    ctx.lineTo(0, base)
    for (let i = 0; i < 5; i++) {
      const x = width * i / 5
      const height = horizon * (0.1 + 0.09 * Math.sin(2.4 * i + layer))
      ctx.bezierCurveTo(x + width * 0.08, base - height * 1.7, x + width * 0.1, base + height, x + width * 0.2, base)
    }
    ctx.lineTo(width, horizon)
    ctx.fill()
  }
  ctx.fillStyle = ground
  ctx.fillRect(0, horizon, width, height - horizon)
  if (variant === 0) {
    ctx.fillStyle = '#78ada8'
    ctx.fillRect(0, horizon * 0.77, width, horizon * 0.23)
    ctx.fillStyle = '#fff3cfaa'
    for (let i = 1; i <= 23; i++) {
      ctx.fillRect((i * 0.37 % 1) * width, horizon * (0.8 + i % 5 * 0.038), size * (7 + i % 6 * 3), size)
    }
    sail(ctx, width * 0.2, horizon * 0.92, size)
    sail(ctx, width * 0.83, horizon * 0.86, size * 0.59)
  } else if (variant === 1) {
    bamboo(ctx, size)
    ctx.save()
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
    bamboo(ctx, size * 0.72)
    ctx.restore()
  } else {
    cactus(ctx, width * 0.12, horizon + 9 * size, size)
    cactus(ctx, width * 0.88, horizon - 4 * size, size * 0.58)
  }

  ctx.lineWidth = 1.35
  ctx.strokeStyle = ink
  for (let i = 0; i < 3; i++) {
    const x = width * 0.38 + size * 17 * i
    const y = horizon * (i === 1 ? 0.23 : 0.34)
    ctx.beginPath()
    ctx.moveTo(x - size * 6, y)
    ctx.quadraticCurveTo(x, y, x, y + 4 * size)
    ctx.quadraticCurveTo(x, y, x + 6 * size, y - 1)
    ctx.stroke()
  }
  ctx.save()
  ctx.globalAlpha = 0.15
  ctx.strokeStyle = ink
  for (let i = 1; i < 18; i++) {
    const y = horizon + i * (height - horizon) / 18
    ctx.beginPath()
    if (variant === 0) {
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.moveTo(width * (i % 3 + 1) / 4, y)
      ctx.lineTo(width * (i % 3 + 1) / 4, y + (height - horizon) / 18)
    } else {
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(width * 0.3, y - 22, width * 0.7, y + 25, width, y - 3)
    }
    ctx.stroke()
  }
  ctx.fillStyle = ink
  for (let i = 0; i < 520; i++) {
    ctx.fillRect((0.618034 * i % 1) * width, (0.319904 * i % 1) * height, i % 4 ? 1 : 2.5, 0.9)
  }
  ctx.restore()
}

function drawTarget(ctx, x, y, scale, palette) {
  const outer = RADII[2] * scale
  disc(ctx, x, y + 4, outer + 1, '#79533466')
  disc(ctx, x, y + 2, outer + 1, '#665239')
  const colors = ['#d35b35', '#f6c664', palette.rim]
  for (let i = 2; i >= 0; i--) {
    disc(ctx, x, y, RADII[i] * scale, colors[i])
    ctx.strokeStyle = '#443e30'
    ctx.lineWidth = i === 2 ? 2 : 1
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, Math.max(0, RADII[i] * scale - 2), 0, Math.PI * 2)
    ctx.strokeStyle = '#fff1c3'
    ctx.stroke()
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#ffedca'
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12)
    ctx.fillRect(-0.85, outer - 4, 1.7, i % 3 ? -2 : -4.5)
  }
  ctx.restore()
  disc(ctx, x, y, scale * 0.029, '#713b25')
  ctx.fillStyle = '#a4532e'
  ctx.fillRect(x - 0.018 * scale, y - scale * 0.064, scale * 0.036, scale * 0.064)
  ctx.fillStyle = '#ffe2a1'
  ctx.fillRect(x - 0.012 * scale, y - scale * 0.06, scale * 0.007, scale * 0.06)
  disc(ctx, x, y - scale * 0.065, scale * 0.022, '#75412a')
  disc(ctx, x, y - scale * 0.068, scale * 0.016, '#ffce78')
}

export function drawCourse(ctx, layout, variant, target) {
  const {w, h, scale, ox, oy} = layout
  if (!Number.isInteger(variant) || !palettes[variant]) variant = 0
  const palette = palettes[variant]
  const horizon = Math.max(h * 0.18, oy - scale * 1.06)
  landscape(ctx, w, h, variant, horizon, scale, palette)
  ctx.save()
  ctx.strokeStyle = palette.ink
  ctx.globalAlpha = 0.32
  ctx.lineWidth = 1.25
  ctx.setLineDash([4, 5])
  for (const radius of [0.31, 0.54, 0.77, 1]) {
    ctx.beginPath()
    ctx.arc(ox, oy, scale * radius, -Math.PI / 2 - 0.68, -Math.PI / 2 + 0.68)
    ctx.stroke()
  }
  ctx.restore()
  drawTarget(ctx, ox + target.x * scale, oy - target.y * scale, scale, palette)
  ctx.fillStyle = palette.ink
  ctx.fillRect(ox - scale * 0.27, oy + scale * 0.072, scale * 0.54, 2)
  for (const sign of [-1, 1]) {
    disc(ctx, ox + sign * scale * 0.27, oy + scale * 0.072 + 1, 3, palette.ink)
  }
}
