// 绘本海岸的通用纸雕形状。所有画面只使用本地几何，不加载外部资源。
export const PI=Math.PI, TAU=Math.PI*2
export function paint(g,fill,stroke,w=1) {
  if(fill) {
    g.fillStyle=fill
    g.fill()
  }
  if(stroke) {
    g.strokeStyle=stroke
    g.lineWidth=w
    g.stroke()
  }
}
export function poly(g,pts,fill,stroke,w) {
  g.beginPath()
  g.moveTo(pts[0],pts[1])
  for(let i=2;i<pts.length;i+=2) g.lineTo(pts[i],pts[i+1])
  if(fill) g.closePath()
  paint(g,fill,stroke,w)
}
export function oval(g,x,y,a,b,fill,stroke,w,rot=0) {
  g.beginPath()
  g.ellipse(x,y,a,b,rot,0,TAU)
  paint(g,fill,stroke,w)
}
export function rect(g,x,y,a,b,r,fill,stroke,w) {
  r=Math.min(r,a/2,b/2)
  g.beginPath()
  g.moveTo(x+r,y)
  g.arcTo(x+a,y,x+a,y+b,r)
  g.arcTo(x+a,y+b,x,y+b,r)
  g.arcTo(x,y+b,x,y,r)
  g.arcTo(x,y,x+a,y,r)
  g.closePath()
  paint(g,fill,stroke,w)
}
export function grad(g,y,h,...colors) {
  const f=g.createLinearGradient(0,y,0,y+h)
  colors.forEach((v,i)=>f.addColorStop(i/(colors.length-1),v))
  return f
}
export function shine(g,x,y,r,tint) {
  const f=g.createRadialGradient(x,y,0,x,y,r)
  f.addColorStop(0,tint)
  f.addColorStop(1,'#fff29600')
  oval(g,x,y,r,r,f)
}
export function spark(g,x,y,r,c) {
  poly(g,[x,y-r,x+r*.22,y-r*.14,x+r*.85,y,x+r*.22,y+r*.14,x,y+r,x-r*.22,y+r*.14,x-r*.85,y,x-r*.22,y-r*.14],c)
}
export function lantern(g,x,y,k,on,t) {
  g.save()
  g.translate(x,y)
  g.scale(k,k)
  const dark='#223d46',red='#bd4f37',cream='#ffebbc'
  if(on) {
    g.save()
    g.translate(0,-126)
    g.rotate(Math.sin(t*.9)*.16)
    const beam=g.createLinearGradient(-390,0,2,0)
    beam.addColorStop(0,'#ffefaa00')
    beam.addColorStop(1,'#fff197df')
    poly(g,[0,4,-390,65,-390,-44,0,-4],beam)
    g.restore()
  }
  poly(g,[-33,0,-15,-102,15,-102,33,0],cream,dark,3)
  poly(g,[-23,-61,18,-85,22,-63,-27,-34],red)
  poly(g,[-33,-14,26,-39,29,-20,0,0,-33,0],red)
  poly(g,[8,-100,15,-100,33,0,15,0],'#4c233451')
  rect(g,-9,-25,18,25,8,dark)
  rect(g,-5,-22,9,22,4,on?'#ffcd63':'#75534b')
  for(let i=0;i<2;i++) oval(g,0,-81+35*i,5,7,dark,'#e4b174',2)
  rect(g,-25,-112,50,8,3,dark)
  rect(g,-16,-141,32,29,2,on?'#ffdb65':'#769da2',dark,3)
  poly(g,[-7,-141,-7,-112,8,-112,8,-141],null,dark,2)
  rect(g,-23,-118,46,11,1,null,dark,2)
  poly(g,[-23,-141,-3,-159,3,-159,23,-141],red,dark,2)
  poly(g,[0,-157,0,-173],null,dark,2)
  poly(g,[0,-174,18,-170,0,-164],'#ec6344')
  if(on) {
    shine(g,0,-127,54,'#fff6c1')
    oval(g,0,-127,6,9,'#fffcc8')
  }
  g.restore()
}

export function boat(g,x,y,k) {
  g.save()
  g.translate(x,y)
  g.scale(k,k)
  poly(g,[-31,-9,30,-9,17,1,-18,1],'#a8583b','#754436',2)
  poly(g,[-29,-8,26,-8],null,'#fce5ab',3)
  poly(g,[-3,-9,-3,-64],null,'#523531',3)
  poly(g,[-6,-14,-30,-14,-6,-55],'#ffd586')
  poly(g,[0,-60,0,-15,27,-15,17,-38],'#fff2ce')
  poly(g,[-2,-64,13,-60,-2,-55],'#e7653e')
  for(let i=0;i<3;i++) oval(g,0,3+i*4,30-i*7,1,'#fff4ce9c')
  g.restore()
}
