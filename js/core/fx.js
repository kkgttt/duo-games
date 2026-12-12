import {store} from './storage.js'

const canvas = typeof document === 'undefined' ? null : document.getElementById('fx')
const ctx = canvas?.getContext('2d')
const system = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')
const palette = ['#ffd16a', '#ee7956', '#138577', '#80c3d9', '#fff5c7']
let particles = []
let raf = 0
let width = 0
let height = 0
let last = 0
let lag = 0
let throttleUntil = 0
let reduced = false

export function capacity(result, slow) {
  return (result ? 72 : 32) / (slow ? 2 : 1)
}

// 由出生时刻直接算位置，掉帧或高刷屏不会改变轨迹
export function sample(p, now) {
  const t = Math.max(0, now - p.born) / 1000
  return {
    x: p.x + p.vx * t,
    y: p.y + (p.vy + p.g * t / 2) * t,
    spin: p.rot + p.vr * t,
    age: t * 1000 / p.life
  }
}

function clear() {
  if (raf) cancelAnimationFrame(raf)
  last = lag = raf = 0
  particles.length = 0
  ctx?.clearRect(0, 0, width, height)
}

function syncMotion() {
  reduced = Boolean(store.get('reduceMotion') ?? system?.matches)
  if (typeof document !== 'undefined' && document.documentElement?.dataset) {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
  }
  if (reduced) clear()
}

function resize() {
  clear()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  width = window.innerWidth
  height = window.innerHeight
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function draw(p, now) {
  const {x, y, age, spin} = sample(p, now)
  const s = p.size
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(spin)
  ctx.fillStyle = ctx.strokeStyle = p.color
  ctx.globalAlpha = Math.min(1, (1 - age) * 2.3)
  ctx.beginPath()
  if (p.kind === 'ripple') {
    ctx.lineWidth = (1 - age) * 3
    ctx.globalAlpha *= 0.75
    ctx.arc(0, 0, s * (1 + age * 5), 0, Math.PI * 2)
    ctx.stroke()
  } else if (p.kind === 'star' || p.kind === 'spark') {
    if (p.kind === 'spark') ctx.scale(1.5, 0.38)
    for (let i = 0; i < 8; i++) {
      const r = s * (i % 2 ? 0.27 : 1) * (1 - age * 0.55)
      ctx.lineTo(Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r)
    }
    ctx.fill()
  } else if (p.kind === 'ink') {
    ctx.arc(0, 0, s * (1 - age) * 0.55, 0, Math.PI * 2)
    ctx.fill()
  } else {
    const h = p.kind === 'wood' ? s * 0.35 : s * Math.cos(spin)
    ctx.fillRect(-s * 0.75, -h / 2, s * 1.5, h)
  }
  ctx.restore()
}

function loop(now) {
  raf = 0
  lag = last && now - last > 29 ? lag + 1 : 0
  last = now
  if (lag >= 3) {
    throttleUntil = Math.max(throttleUntil, now + 5000)
    if (document.documentElement?.dataset) document.documentElement.dataset.quality = 'light'
  }
  ctx.clearRect(0, 0, width, height)
  particles = particles.filter(p => now < p.born + p.life)
  if (particles.length > capacity(particles[0]?.result, now < throttleUntil)) {
    particles.length = capacity(particles[0].result, true)
  }
  for (const p of particles) draw(p, now)
  if (particles.length) raf = requestAnimationFrame(loop)
  else clear()
}

function emit(x, y, color, count, kind, shower, result) {
  if (!ctx || reduced || document.hidden) return
  const born = performance.now()
  const n = Math.min(count, capacity(result, born < throttleUntil) - particles.length)
  for (let i = 0; i < n; i++) {
    const angle = i * 2 * Math.PI / n + Math.random() * 0.4
    const speed = kind === 'ripple' ? 0 : 60 + Math.random() * 145
    particles.push({
      born, result, color: color || palette[i % palette.length],
      kind: shower && i % 5 === 0 ? 'star' : kind,
      x: shower ? width * (0.2 + Math.random() * 0.6) : x,
      y: shower ? height * 0.34 + Math.random() * 30 : y,
      vx: shower ? (Math.random() - 0.5) * 410 : Math.cos(angle) * speed,
      vy: shower ? -185 - Math.random() * 365 : Math.sin(angle) * speed - 0.35 * speed,
      g: shower ? 920 : speed ? 340 : 0,
      size: (shower ? 5 : 3) + Math.random() * 4,
      rot: angle, vr: (Math.random() - 0.5) * 12,
      life: (shower ? 1250 : 335) + Math.random() * (shower ? 620 : 210)
    })
  }
  if (!raf && particles.length) raf = requestAnimationFrame(loop)
}

export const fx = {
  get reduced() { return reduced },
  clear,
  syncMotion,
  confetti(count = 72, result = false) {
    emit(0, 0, null, count, 'paper', true, result)
  },
  burst(x, y, color = '#ffbe55', count = 12, kind = 'star') {
    emit(x, y, color, count, kind, false, false)
  },
  shake(node) {
    if (!node || reduced) return
    node.classList.remove('is-shaking')
    void node.offsetWidth
    node.classList.add('is-shaking')
  },
  toScreen(canvasEl, x, y) {
    const rect = canvasEl.getBoundingClientRect()
    return {x: rect.left + x * (rect.width / canvasEl.width), y: rect.top + y * (rect.height / canvasEl.height)}
  }
}

syncMotion()
if (ctx) {
  if (window.navigator?.deviceMemory <= 2 || window.navigator?.hardwareConcurrency <= 2) {
    if (document.documentElement?.dataset) document.documentElement.dataset.quality = 'light'
    throttleUntil = Infinity
  }
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pagehide', clear)
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear() })
  if (system?.addEventListener) system.addEventListener('change', syncMotion)
  else system?.addListener?.(syncMotion)
}
