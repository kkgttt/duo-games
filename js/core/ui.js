// 轻量 DOM 工具：el()、toast、modal、复制

export function el(tag, props, ...children) {
  const node = document.createElement(tag)
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue
      if (key === 'class') node.className = value
      else if (key === 'dataset') Object.assign(node.dataset, value)
      else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value)
      else if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), value)
      } else if (key === 'html') node.innerHTML = value
      else if (key in node && key !== 'list') node[key] = value
      else node.setAttribute(key, value === true ? '' : value)
    }
  }
  append(node, children)
  return node
}

function append(node, children) {
  for (const child of children) {
    if (child == null || child === false) continue
    if (Array.isArray(child)) append(node, child)
    else node.append(child instanceof Node ? child : document.createTextNode(String(child)))
  }
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild)
  return node
}

const toastLayer = () => document.getElementById('toasts')

export function toast(message, type = '', ms = 2200) {
  const layer = toastLayer()
  if (!layer) return
  const node = el('div', {class: `toast ${type ? `toast--${type}` : ''}`}, message)
  layer.append(node)
  while (layer.children.length > 3) layer.firstChild.remove()
  setTimeout(() => {
    node.classList.add('is-out')
    setTimeout(() => node.remove(), 260)
  }, ms)
}

/**
 * 弹窗。actions: [{label, value, kind}]
 * 返回被点击按钮的 value；点击遮罩或取消返回 null
 */
export function modal({title, body, actions = [], dismissable = true, onOpen}) {
  const layer = document.getElementById('modal')
  return new Promise((resolve) => {
    const close = (value) => {
      if (box.parentNode === layer) {
        layer.hidden = true
        clear(layer)
        layer.onclick = null
      }
      document.removeEventListener('keydown', onKey)
      resolve(value)
    }
    const onKey = (event) => {
      if (event.key === 'Escape' && dismissable) close(null)
    }
    const buttons = actions.map((action) =>
      el(
        'button',
        {
          class: `btn ${action.kind === 'primary' ? 'btn--primary' : action.kind === 'danger' ? 'btn--danger' : ''}`,
          onclick: () => close(action.value ?? null)
        },
        action.label
      )
    )
    const box = el(
      'div',
      {class: 'modal', role: 'dialog', 'aria-modal': 'true'},
      title ? el('div', {class: 'modal__title'}, title) : null,
      body ? el('div', {class: 'modal__body'}, body) : null,
      buttons.length ? el('div', {class: 'modal__actions'}, buttons) : null
    )
    clear(layer)
    layer.append(box)
    layer.hidden = false
    layer.onclick = (event) => {
      if (event.target === layer && dismissable) close(null)
    }
    document.addEventListener('keydown', onKey)
    onOpen?.(() => close(null))
  })
}

export function confirmDialog(title, body, {okLabel = '确定', cancelLabel = '取消', danger = false, onOpen} = {}) {
  return modal({
    title,
    body,
    onOpen,
    actions: [
      {label: cancelLabel, value: false},
      {label: okLabel, value: true, kind: danger ? 'danger' : 'primary'}
    ]
  }).then((value) => value === true)
}

export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 退回到 execCommand */
  }
  try {
    const area = el('textarea', {value: text, style: {position: 'fixed', opacity: '0'}})
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

/** 简易图标（内联 SVG） */
export function icon(name) {
  const paths = {
    back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    mute: '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    copy: '<rect x="8" y="8" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15V6.5A2.5 2.5 0 017.5 4H14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    leave: '<path d="M10 5H6.5A2.5 2.5 0 004 7.5v9A2.5 2.5 0 006.5 19H10M14 16l4-4-4-4M18 12H9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = paths[name] || ''
  return svg
}
