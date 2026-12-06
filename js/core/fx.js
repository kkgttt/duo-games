// 视觉特效：彩带、粒子、屏幕抖动（画在独立的全屏 canvas 上）
const canvas = document.getElementById('fx')
const ctx = canvas ? canvas.getContext('2d') : null
let particles = []
let raf = 0
let width = 0
let height = 0

function resize() {
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  width = window.innerWidth
  height = window.innerHeight
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

if (canvas) {
  resize()
  window.addEventListener('resize', resize)
}

const COLORS = ['#7b88ff', '#2fdcff', '#ff7bb0', '#ffcb5c', '#45e3a0', '#ffffff']

/** 圆角小药丸（用 arcTo 手画，旧内核也能跑） */
function roundRect(x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.fill()
}

function loop() {
  raf = 0
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  for (const p of particles) {
    p.x += p.vx
    p.y += p.vy
    p.vy += p.g
    p.vx *= 0.99
    p.life -= 1
    p.rot += p.vr
    if (p.life <= 0) continue
    ctx.save()
    ctx.globalAlpha = Math.min(1, p.life / 24)
    ctx.translate(p.x, p.y)
    ctx.rotate(p.rot)
    ctx.fillStyle = p.color
    if (p.shape === 'pill') roundRect(-p.size / 2, -p.size / 4, p.size, p.size / 2, p.size / 4)
    else {
      ctx.beginPath()
      ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  particles = particles.filter((p) => p.life > 0)
  if (particles.length) raf = requestAnimationFrame(loop)
  else ctx.clearRect(0, 0, width, height)
}

function ensureLoop() {
  if (!raf) raf = requestAnimationFrame(loop)
}

export const fx = {
  /** 胜利彩带 */
  confetti(count = 90) {
    if (!ctx) return
    for (let i = 0; i < count; i++) {
      particles.push({
        x: width * (0.2 + Math.random() * 0.6),
        y: height * 0.28 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 13,
        vy: -6 - Math.random() * 9,
        g: 0.28,
        size: 7 + Math.random() * 7,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        life: 70 + Math.random() * 50,
        color: COLORS[(Math.random() * COLORS.length) | 0],
        shape: Math.random() > 0.35 ? 'pill' : 'dot'
      })
    }
    ensureLoop()
  },

  /** 在屏幕坐标 (x, y) 处爆开一小簇粒子 */
  burst(x, y, color = '#22d3ee', count = 14) {
    if (!ctx) return
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4
      const speed = 2 + Math.random() * 4
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        g: 0.12,
        size: 4 + Math.random() * 4,
        rot: 0,
        vr: 0,
        life: 24 + Math.random() * 16,
        color,
        shape: 'dot'
      })
    }
    ensureLoop()
  },

  /** 让某个元素抖一下 */
  shake(node) {
    if (!node) return
    node.classList.remove('is-shaking')
    void node.offsetWidth
    node.classList.add('is-shaking')
  },

  /** 把画布内坐标换算成屏幕坐标（用于 burst） */
  toScreen(canvasEl, x, y) {
    const rect = canvasEl.getBoundingClientRect()
    return {x: rect.left + x * (rect.width / canvasEl.width), y: rect.top + y * (rect.height / canvasEl.height)}
  }
}
