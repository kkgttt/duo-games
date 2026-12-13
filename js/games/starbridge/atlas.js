import {el} from '../../core/ui.js'
import {LEVELS, createState} from './logic.js'
import {boat, bridgePrint} from './islands.js'

// 航海日志可随时打开，不修改房间关卡、步数或对方界面。
export function createAtlas(count) {
  const page = el('div',{class:'atlas-print'})
  const heading = el('strong',{class:'atlas-heading'})
  let level = 0
  let index = 0
  const back = el('button',{type:'button',onclick:()=>show(index-1)},'上一张')
  const forward = el('button',{type:'button',onclick:()=>show(index+1)},'下一张')
  const close = el('button',{type:'button',onclick:leave},'回到桥上')
  const controls = el('div',{class:'voyage-tabs'},back,close,forward)
  const root = el('div',{class:'sea-atlas',hidden:true,role:'dialog','aria-label':'九张航海图',
    onkeydown:e=>{ if (e.key==='Escape') leave() }},heading,page,controls)
  const open = el('button',{class:'atlas-open',type:'button','aria-label':'翻阅航海图',
    onclick:()=>{
      if (!root.hidden) return leave()
      root.hidden = false
      show(level)
      close.focus()
    }},'海图')
  function leave() {
    root.hidden = true
    page.replaceChildren()
    open.focus()
  }
  function show(n) {
    index = n
    const map = LEVELS[n]
    const status = n===level ? '航行中' : n<level ? '已点亮' : '待探索'
    heading.textContent = (n+1)+' / '+count+'　'+map.name+' · '+status
    const {canvas} = bridgePrint(createState(n))
    canvas.setAttribute('aria-label',map.chapter+' · '+map.name)
    page.replaceChildren(canvas)
    back.disabled = n===0
    forward.disabled = n===count-1
  }
  return {root,open,at(n) { level = n }}
}

// 小船依次经过解出的每一个转角，最后停在灯塔。依据格子中心实时适应转屏。
export function sail(c,centers,path,age,w) {
  const progress = Math.max(0,Math.min(1,(age-125)/895))
  const at = progress * (path.length-1)
  const index = Math.min(path.length-2, Math.floor(at))
  const f = at-index
  const a = centers[path[index]], b = centers[path[index+1]]
  const x = a.x+(b.x-a.x)*f, y = a.y+(b.y-a.y)*f
  c.save()
  c.strokeStyle = '#fff4a0b8'
  c.lineWidth = w*.022
  c.lineJoin = 'round'
  c.beginPath()
  for (let i=0;i<=index;i++) {
    const pt = centers[path[i]]
    c.lineTo(pt.x,pt.y)
  }
  c.lineTo(x,y)
  c.stroke()
  const glow = c.createRadialGradient(x,y,0,x,y,w*.15)
  glow.addColorStop(0,'#ffffd9c2')
  glow.addColorStop(1,'#ffcb3000')
  c.fillStyle = glow
  c.fillRect(x-w*.15,y-w*.15,w*.3,w*.3)
  c.translate(x,y)
  c.rotate(Math.sin(progress*Math.PI*8)*.115)
  if (b.x < a.x) c.scale(-1,1)
  boat(c,0,0,w/405)
  c.restore()
}

export function tide(c,w,h,top,now) {
  const t = now*.001
  if (top > 55) {
    const scale = Math.min(w/350,top/82)
    const p = (t*.038) % 1
    const x = -32+(w+64)*p, y = top*.89+scale*(9+2*Math.sin(t*2))
    c.save()
    c.translate(x,y)
    c.rotate(.08*Math.sin(t*3))
    boat(c,0,0,.7*scale)
    c.restore()
  }
  for (let i=0;i<12;i++) {
    const phase = (i*.387+t*.45)%1
    const cx = (.63*i+.28)%1*w
    const cy = (.773*i+.1)%1*(h-top)+top
    c.globalAlpha = .39*Math.sin(phase*Math.PI)
    c.strokeStyle = '#bef2da'
    c.lineWidth = 1
    c.beginPath()
    c.ellipse(cx,cy+phase*6,3+phase*15,1+phase*3,0,.17,Math.PI*.96)
    c.stroke()
  }
  c.globalAlpha = 1
}
