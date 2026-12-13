// 两处海边场景共用的画笔。底景仅在尺寸或调色板变化后重绘。
export function grad(g,y1,y2,...colors) {
  const gradient=g.createLinearGradient(0,y1,0,y2)
  colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color))
  return gradient
}
function paint(g,c,s,w) {
  if (c) {g.fillStyle=c;g.fill()}
  if (s) {g.strokeStyle=s;g.lineWidth=w;g.stroke()}
}
export function oval(g,x,y,w,h,c,s=null,t=1) {
  g.beginPath()
  g.ellipse(x,y,Math.max(0,w),Math.max(0,h),0,0,Math.PI*2)
  paint(g,c,s,t)
}
export function box(g,x,y,w,h,r,c,s=null,t=1) {
  r=Math.min(w/2,h/2,r)
  g.beginPath()
  g.moveTo(x+r,y)
  g.arcTo(x+w,y,x+w,y+h,r)
  g.arcTo(x+w,y+h,x,y+h,r)
  g.arcTo(x,y+h,x,y,r)
  g.arcTo(x,y,x+w,y,r)
  g.closePath()
  paint(g,c,s,t)
}
export function path(g,c,s,t,...points) {
  g.beginPath()
  g.moveTo(points[0],points[1])
  for (let i=2;i<points.length;i+=2) g.lineTo(points[i],points[i+1])
  paint(g,c,s,t)
}
export function letter(g,x,y,text,size,color='#fff8cd',align='center',width=500) {
  g.font='bold '+size+'px "Microsoft YaHei",sans-serif'
  g.textAlign=align
  g.textBaseline='middle'
  g.fillStyle=color
  g.fillText(text,x,y,width)
}
export function spark(g,x,y,s,color) {
  path(g,color,null,0,x,y-s,x+s*.2,y-s*.2,x+s*.75,y,x+s*.2,y+s*.2,x,y+s,x-s*.2,y+s*.2,x-s*.75,y,x-s*.2,y-s*.2)
}
export function scene(canvas,background) {
  const g=canvas.getContext('2d')
  const base=document.createElement('canvas')
  let dirty=true,stamp=null,h=0
  const quality=()=>document.documentElement.dataset.quality==='light'
  const mark=()=>{dirty=true}
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(mark):null
  observer?.observe(canvas)
  window.addEventListener('resize',mark)
  return {
    frame(v) {
      if (dirty || stamp!==v) {
        const scale=Math.min(quality()?1.25:2,window.devicePixelRatio||1)
        const width=canvas.clientWidth,height=canvas.clientHeight
        if (!width || !height) return null
        dirty=false
        stamp=v
        base.width=canvas.width=Math.min(1700, Math.round(width*scale))
        base.height=canvas.height=Math.round(height*base.width/width)
        const k=base.width/600
        h=base.height/k
        const bg=base.getContext('2d')
        for (const c of [bg,g]) {
          c.setTransform(k,0,0,k,0,0)
          c.lineCap=c.lineJoin='round'
        }
        background(bg,h,v)
      }
      g.drawImage(base,0,0,600,h)
      return {g,h,light:quality()}
    },
    destroy() {
      window.removeEventListener('resize',mark)
      observer?.disconnect()
      base.width=base.height=1
    }
  }
}
