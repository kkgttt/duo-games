import {createBook} from './history.js'
import {el} from '../../core/ui.js'
import {fitCanvas} from '../../core/gamekit.js'

export const PALETTE = ['#183e39', '#d84739', '#f2a91d', '#3da77b', '#298dc4', '#5b5ca9', '#c95f97']
export const SIZES = [4, 9, 16]

// 共有的归一化绘制器。固定相同笔迹的纹理，双方和回放使用同一组坐标。
function segment(ctx, w, h, stroke, i) {
  const a = stroke.p[Math.max(i - 1, 0)]
  const b = stroke.p[i]
  const ratio = stroke.aspect || w/h
  const rw = Math.min(w, h*ratio)
  const rh = rw/ratio
  const width = Math.max(1.2, stroke.s * rw / 320)
  const x = b[0]*rw, y = b[1]*rh
  ctx.save()
  ctx.translate((w-rw)/2,(h-rh)/2)
  ctx.strokeStyle = stroke.c
  ctx.fillStyle = stroke.c
  ctx.lineCap = 'round'
  const touch = a[0] === b[0] && a[1] === b[1]
  function mark(thickness, opacity, shift, tilt) {
    ctx.globalAlpha = opacity
    const dx = width * shift
    const dy = width * tilt
    ctx.lineWidth = Math.max(.45, width * thickness)
    ctx.beginPath()
    if (touch) {
      ctx.arc(x+dx,y+dy,ctx.lineWidth/2,0,Math.PI*2)
      ctx.fill()
    } else {
      ctx.moveTo(a[0]*rw+dx,a[1]*rh+dy)
      ctx.lineTo(x+dx,y+dy)
      ctx.stroke()
    }
  }
  if (stroke.brush === '水彩') {
    mark(1.94,.07,0,0)
    mark(1.54,.13,.02,.01)
    mark(1.29,.25,-.02,0)
    mark(.84,.13,.16,-.22)
  } else if (stroke.brush === '铅笔') {
    mark(.26,.85,0,0)
    mark(.07,.53,.13,.08)
    mark(.06,.31,-.13,-.1)
  } else {
    mark(.83,.94,0,0)
    mark(.09,.52,.32,.36)
    mark(.08,.39,-.33,-.38)
    if (stroke.brush === '蜡笔') {
      ctx.globalAlpha = .25
      ctx.fillStyle = '#fff1be'
      const n = Math.min(10, Math.ceil(width * .7))
      for (let j = 0; j < n; j++) {
        const u = (i * 13 + j * 7) % 29 / 29
        const v = (i * 5 + j * 17) % 27 / 27
        ctx.fillRect(x+(u-.5)*width*.7,y+(v-.5)*width*.65,width*.08,width*.07)
      }
    }
  }
  ctx.restore()
}

export function createInkLayer(canvas) {
  const book = createBook()
  const strokes = book.visible
  let w = 0
  let h = 0
  let ctx

  function resize() {
    const fitted = fitCanvas(canvas)
    w = fitted.w
    h = fitted.h
    ctx = fitted.ctx
    redraw()
  }

  function drawStroke(stroke, start = 0) {
    if (!ctx) return
    for (let i = start; i < stroke.p.length; i++) segment(ctx,w,h,stroke,i)
  }

  function redraw() {
    if (!ctx) return
    ctx.clearRect(0,0,w,h)
    for (const stroke of strokes) drawStroke(stroke)
  }

  return {
    resize, redraw,
    get canUndo() { return book.canUndo },
    get canRedo() { return book.canRedo },
    edit(op) {
      if (!book.edit(op)) return false
      redraw()
      return true
    },
    receive(data) {
      return book.receive(data, (stroke, first) => stroke ? drawStroke(stroke, first) : redraw())
    },
    add(stroke) {
      book.begin(stroke)
      drawStroke(stroke)
    },
    extend(stroke, point) {
      stroke.p.push(point)
      if (ctx) segment(ctx,w,h,stroke,stroke.p.length-1)
    },
    snapshot() {
      return strokes.slice()
    },
    print() {
      const page = document.createElement('canvas')
      page.width = 400
      page.height = 442
      const paper = page.getContext('2d')
      for (const stroke of strokes) {
        for (let i = 0; i < stroke.p.length; i++) segment(paper,page.width,page.height,stroke,i)
      }
      return page
    },
    clear() {
      book.reset()
      redraw()
    },
    get strokeCount() {
      return strokes.length
    }
  }
}

// 只回放结算后保留的有效笔画，撤销内容和未揭晓的题目都不进入回放。
export function reviewAlbum(pages, reduced) {
  const works = pages.filter(Boolean)
  if (!works.length) return null
  const canvas = el('canvas', {width: 400, height: 442, 'aria-label':'画作回放'})
  const c = canvas.getContext('2d')
  const tabs = el('div', {class:'voyage-tabs'})
  const play = el('button', {type:'button', class:'btn'}, '回放画作')
  const view = el('section', {class:'voyage-review gallery-playback'},tabs,canvas,play)
  let generation = 0, index = 0
  function choose(i) {
    play.onclick = start
    generation++
    index = i
    for (let j = 0; j < tabs.children.length; j++) tabs.children[j].setAttribute('aria-pressed', String(i === j))
    c.clearRect(0,0,400,442)
    c.drawImage(works[i].canvas,0,0)
    play.disabled = !works[i].strokes.length
    play.textContent = play.disabled ? '没有留下笔迹' : reduced ? '逐笔查看' : '回放画作'
  }
  works.forEach((page,i)=>tabs.append(el('button', {type:'button',onclick:()=>choose(i)},page.word)))
  choose(0)
  function start() {
    if (play.dataset.active === String(generation)) return choose(index)
    const token = ++generation
    play.dataset.active = String(token)
    const {strokes} = works[index]
    const total = strokes.reduce((sum,stroke)=>sum+stroke.p.length,0)
    const duration = Math.min(9000,Math.max(1000,total*9))
    let done = 0, stroke = 0, point = 0
    let at = performance.now()
    c.clearRect(0,0,400,442)
    function step(t) {
      if (generation !== token || !view.isConnected) return
      const until = reduced ? done+strokes[stroke].p.length : Math.min(total,Math.ceil((t-at)/duration*total))
      while (done < until && stroke < strokes.length) {
        const line = strokes[stroke]
        segment(c,400,442,line,point++)
        done++
        if (point === line.p.length) {
          point = 0
          stroke++
        }
      }
      if (done === total) choose(index)
      else if (reduced) {
        play.textContent = '下一笔'
        play.onclick = () => step(0)
      } else {
        play.textContent = '显示完成画作'
        requestAnimationFrame(step)
      }
    }
    step(at)
  }
  return view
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
