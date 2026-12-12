import {portrait} from './portraits.js'
import {el} from './ui.js'

/** 按容器实际尺寸 + devicePixelRatio 设置画布，返回 CSS 像素尺寸与已缩放的 2D 上下文 */
export function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = Math.max(1, Math.round(rect.width))
  const h = Math.max(1, Math.round(rect.height))
  const pw = Math.round(w * dpr)
  const ph = Math.round(h * dpr)
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return {w, h, dpr, ctx}
}

/**
 * 让「用 padding-top 撑比例」的盒子不超过舞台的可用高度。
 * 宽屏矮屏（横屏手机、桌面浏览器窗口）下，CSS 里按 vh 算出来的尺寸会超出舞台高度，
 * 棋盘就会压住顶部比分条；这里按舞台实际宽高取小的一边定宽度（CSS 的 vh 写法保留作兜底）。
 *
 * ratio    高 / 宽
 * reserve  同一行里其它元素占掉的宽度（数字，或返回数字的函数）
 * min      最小边长，避免被压到没法点
 * box      用来量可用宽高的容器，默认是 wrap 的父元素
 * 返回 destroy 函数。
 */
export function fitBox(wrap, {ratio = 1, reserve = 0, min = 120, box = wrap.parentElement, onResize} = {}) {
  if (!box) return () => {}
  const apply = () => {
    const taken = typeof reserve === 'function' ? reserve() : reserve
    const w = box.clientWidth - taken
    const h = box.clientHeight
    if (w <= 0 || h <= 0) return
    const available = Math.min(w, h / ratio)
    wrap.style.width = Math.min(available, Math.max(min, Math.floor(available))) + 'px'
    if (onResize) onResize()
  }
  apply()
  window.addEventListener('resize', apply)
  let observer = null
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(apply)
    observer.observe(box)
  }
  return () => {
    window.removeEventListener('resize', apply)
    observer?.disconnect()
  }
}

/** rAF 循环；页面隐藏时自动暂停 */
export function createLoop(fn) {
  let raf = 0
  let last = 0
  let running = false
  const tick = (time) => {
    if (!running) return
    raf = requestAnimationFrame(tick)
    const dt = last ? Math.min(50, time - last) : 16
    last = time
    fn(dt, time)
  }
  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf)
      last = 0
    } else if (running) {
      raf = requestAnimationFrame(tick)
    }
  }
  document.addEventListener('visibilitychange', onVisibility)
  return {
    start() {
      if (running) return
      running = true
      last = 0
      raf = requestAnimationFrame(tick)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
    },
    destroy() {
      running = false
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }
}

/** 顶部信息条：自己 / 对手 / 中间状态 */
export function createHud(ctx) {
  const update = (node, value, pulse = false) => {
    if (node.textContent === String(value)) return
    node.textContent = String(value)
    if (pulse && !ctx.fx?.reduced) node.animate?.([
      {transform: 'scale(1)'}, {transform: 'scale(1.22)', color: '#d96839'}, {transform: 'scale(1)'}
    ], {duration: 260, easing: 'ease-out'})
  }
  function face(node, avatar) {
    if (node.firstChild && node.dataset.face === avatar) return
    node.dataset.face = avatar
    node.textContent = ''
    node.append(portrait(avatar))
  }
  const meAvatar = el('div', {class: 'avatar avatar--sm'})
  const meName = el('div', {class: 'hud__name'}, '我')
  const meScore = el('div', {class: 'hud__score'}, '0')
  const otherAvatar = el('div', {class: 'avatar avatar--sm avatar--guest'})
  const otherName = el('div', {class: 'hud__name'}, '对手')
  const otherScore = el('div', {class: 'hud__score'}, '0')
  const label = el('div', {class: 'hud__label'}, '')
  const pill = el('div', {class: 'turn-pill'}, '')
  const timer = el('div', {class: 'hud__timer'}, '')

  const node = el(
    'div',
    {class: 'hud'},
    el('div', {class: 'hud__side'}, meAvatar, meName, meScore),
    el('div', {class: 'hud__mid'}, label, pill, timer),
    el('div', {class: 'hud__side hud__side--right'}, otherScore, otherName, otherAvatar)
  )

  return {
    node,
    setPlayers() {
      const players = ctx.session.players()
      const me = players.find((p) => p.isSelf)
      const other = players.find((p) => !p.isSelf)
      if (me) {
        face(meAvatar, me.avatar)
        update(meName, me.name)
      }
      if (other) {
        face(otherAvatar, other.avatar)
        update(otherName, other.name)
      }
    },
    setScore(mine, theirs) {
      if (meScore.textContent !== String(mine) || otherScore.textContent !== String(theirs)) {
        node.setAttribute('data-leader', +mine > +theirs ? 'me' : +mine < +theirs ? 'other' : '')
      }
      update(meScore, mine, true)
      update(otherScore, theirs, true)
    },
    setRoleScores(scores) {
      const other = ctx.role === 'guest' ? 'host' : 'guest'
      this.setScore(scores?.[ctx.role] ?? 0, scores?.[other] ?? 0)
    },
    setLabel(text) {
      update(label, text)
    },
    setTurn(text, mine) {
      update(pill, text, mine)
      pill.classList.toggle('turn-pill--mine', Boolean(mine))
      node.setAttribute('data-thinking', !text ? '' : mine ? 'me' : 'other')
    },
    setTimer(text) {
      update(timer, text)
      if (timer.hidden !== !text) timer.hidden = !text
    },
    destroy() {
      node.remove()
    }
  }
}

/** 开局倒计时遮罩 */
export function createCountdown(ctx, container) {
  const num = el('div', {class: 'countdown'}, '')
  const label = el('div', {class: 'countdown__label'}, '准备…')
  const node = el('div', {class: 'overlay'}, num, label)
  container.append(node)
  let shown = ''

  function update() {
    const st = ctx.room()
    const waiting = st && st.phase === 'countdown' && !ctx.live()
    if (node.hidden !== !waiting) node.hidden = !waiting
    if (!waiting) {
      if (shown && ctx.live()) ctx.audio.play('start')
      shown = ''
      return
    }
    const remain = st.startedAt - ctx.now()
    const text = remain > 0 ? String(Math.min(3, Math.ceil(remain / 1000))) : '开始！'
    if (text === shown) return
    shown = text
    num.textContent = text
    num.style.animation = 'none'
    void num.offsetWidth
    num.style.animation = ''
    ctx.audio.play('tick')
  }

  // rAF 在后台标签页会被暂停，这里再加一个定时器兜底，保证倒计时结束后遮罩一定会消失
  const timer = setInterval(update, 250)

  return {
    update,
    destroy() {
      clearInterval(timer)
      node.remove()
    }
  }
}

/** 画布内某个位置爆开粒子 */
export function burstAt(ctx, canvas, x, y, color, count, kind) {
  const rect = canvas.getBoundingClientRect()
  ctx.fx.burst(rect.left + (x / canvas.width) * rect.width, rect.top + (y / canvas.height) * rect.height, color, count, kind)
}
