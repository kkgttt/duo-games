// 海岸远景烘成一层，浪线和萤光单独按时钟绘制。
import {clamp} from './common.js'

const TAU = Math.PI*2
export function oval(g,x,y,rx,ry,c) {
  g.beginPath()
  g.ellipse(x,y,Math.abs(rx),Math.abs(ry),0,0,TAU)
  g.fillStyle=c
  g.fill()
}
export function rect(g,x,y,w,h,r,c) {
  g.beginPath()
  g.moveTo(x+r,y)
  g.arcTo(x+w,y,x+w,y+h,r)
  g.arcTo(x+w,y+h,x,y+h,r)
  g.arcTo(x,y+h,x,y,r)
  g.arcTo(x,y,x+w,y,r)
  g.fillStyle=c
  g.fill()
}
export function stroke(g,c,w,...points) {
  g.beginPath()
  g.moveTo(points[0],points[1])
  if (points.length===6) g.quadraticCurveTo(...points.slice(2))
  else g.lineTo(points[2],points[3])
  g.strokeStyle=c
  g.lineWidth=w
  g.lineCap='round'
  g.stroke()
}
export function poly(g,c,...v) {
  g.beginPath()
  g.moveTo(v[0],v[1])
  for (let i=2;i<v.length;i+=2) g.lineTo(v[i],v[i+1])
  g.closePath()
  g.fillStyle=c
  g.fill()
}
export function shade(g,y,h,...colors) {
  const grad=g.createLinearGradient(0,y,0,y+h)
  colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c))
  return grad
}
export function star(g,x,y,size,c) {
  g.save()
  g.translate(x,y)
  g.beginPath()
  for (let i=0;i<10;i++) {
    const angle=(i*2-5)*Math.PI/10, r=i%2 ? .49*size : size
    g.lineTo(Math.cos(angle)*r,Math.sin(angle)*r)
  }
  g.closePath()
  g.fillStyle=c
  g.fill()
  g.restore()
}
export function text(g,message,x,y,color,size=22) {
  g.font='800 '+size+'px system-ui,sans-serif'
  g.textBaseline='middle'
  g.textAlign='center'
  g.fillStyle=color
  g.fillText(message,x,y)
}
const palette = [
  ['#49b4db','#b6eef2','#fff0b9','#61cbcd','#057e9d','#123c62'],
  ['#f78b7a','#ffbd7a','#fff1b7','#f9be83','#b26480','#533961'],
  ['#202056','#404c96','#ec89a0','#845eaf','#3f3d79','#171940'],
  ['#64a5d0','#b0e1e1','#f9ebc2','#87d7d0','#34859b','#195676'],
  ['#9667c5','#ffabce','#ffe1b7','#ffd6df','#b683b8','#77417d'],
  ['#6298de','#9cdbec','#e4faf9','#b1def8','#496ea5','#2d447e'],
  ['#747cce','#f398c7','#ffe1b9','#ffddc2','#a291d6','#525192']
]

function cloud(g,x,y,k,c) {
  g.save()
  g.translate(x,y)
  g.scale(k,k)
  oval(g,0,0,86,9,c)
  oval(g,-19,-9,42,20,c)
  oval(g,9,-18,29,22,c)
  oval(g,40,-9,30,16,c)
  g.restore()
}

function palm(g,x,sign,dark) {
  g.save()
  g.translate(x,0)
  g.scale(sign,1)
  const shade=dark?'#29244a':'#2e6956'
  stroke(g,dark?'#402747':'#955e41',26,20,337,-48,157,46,68)
  stroke(g,dark?'#72445f':'#c38954',9,27,339,-37,155,48,72)
  g.translate(46,68)
  for (let i=0;i<8;i++) {
    g.save()
    g.rotate((i-4)*.48)
    const length=115+Math.sin(i*8.3)*42
    g.beginPath()
    g.moveTo(0,0)
    g.quadraticCurveTo(length*.5,-76,length,5)
    for(let j=6;j>=1;j--) {
      const u=j/7
      g.lineTo(length*u,6-80*u*(1-u))
      g.lineTo(length*u-4,-6-80*u*(1-u))
    }
    g.fillStyle=i%2 ? shade : dark?'#342d59':'#49835a'
    g.fill()
    stroke(g,dark?'#624263':'#9dad5e',2,0,0,length*.52,-55,length,4)
    g.restore()
  }
  for(let i=0;i<3;i++) oval(g,i*10-11,i%2*8,10,11,dark?'#402543':'#97522e')
  g.restore()
}

function island(g,x,y,k,c,ice) {
  g.save()
  g.translate(x,y)
  g.scale(k,k)
  poly(g,c,-156,0,-98,-22,-58,-74,-35,-79,-8,-52,31,-95,48,-90,84,-48,98,-20,145,0)
  if (ice) {
    poly(g,'#edfaffdc',-84,-40,-58,-74,-35,-79,-19,-62,-50,-57,-45,-31)
    poly(g,'#f7fbffdc',6,-66,31,-95,48,-90,69,-65,40,-69,32,-49)
  }
  g.restore()
}

function backdrop(id) {
  const layer=document.createElement('canvas')
  layer.width=960
  layer.height=480
  const g=layer.getContext('2d')
  const [top,middle,gold,water,haze,deep]=palette[id]
  const night=id===2, candy=id===4, ice=id===5, sunset=id===1
  const sx=sunset ? 324 : 648, sy=night?83:144
  rect(g,0,0,960,480,0,shade(g,0,261,top,middle,gold))
  if (night) {
    for (let i=0;i<93;i++) {
      oval(g,(i*64.73)%960,Math.pow(i+7,2.21)%191,1+i%2,1+i%2,'#f8f8e6b3')
    }
  }
  const flare=g.createRadialGradient(sx,sy,20,sx,sy,180)
  flare.addColorStop(0,'#fff5c880')
  flare.addColorStop(1,'#fff5c800')
  oval(g,sx,sy,180,180,flare)
  const radius=night ? 42 : sunset ? 81 : 50
  oval(g,sx,sy,radius,radius,night?'#fdf9d6':'#fff8c8')
  if (night) {
    oval(g,sx-13,sy-10,9,10,'#ebdfb4')
    oval(g,sx+9,sy+10,13,14,'#efe5b9')
  }
  for(let i=0;i<7;i++) cloud(g,90+i*153,58+Math.cos(i*2.3)*38+i*7,.54+(i%3)*.3,night?'#ebccdf30':'#fff9ed93')
  island(g,162,248,1.51,haze+'5a',ice)
  island(g,828,248,1.04,haze+'46',ice)
  island(g,60,249,1.1,deep+'6b',ice)
  island(g,912,249,1.58,deep+'65',ice)
  rect(g,0,247,960,233,0,shade(g,247,233,water,haze,deep))
  for (let i=0;i<26;i++) {
    oval(g,sx+Math.sin(6.6*i)*24,254+i*6,3+(i*7.5)%62,1+(i%2)*.4,'#fff6cb8a')
  }
  if (id<4) {
    // 远处灯塔、鲑红色屋顶与灯火。
    const x=sunset?750:210
    oval(g,x,247,62,12,deep+'cc')
    poly(g,'#fff0cc',x-11,243,x-7,195,x+7,195,x+11,243)
    poly(g,'#df6556',x-8,210,x+9,213,x+9,227,x-9,223)
    rect(g,x-10,184,20,12,2,'#ffd975')
    poly(g,deep,x-15,184,x,174,x+15,184)
    stroke(g,deep,4,x-12,196,x+12,196)
    rect(g,x+9,225,25,16,1,'#fff2d3')
    poly(g,'#e5794d',x+5,225,x+20,215,x+37,225)
    if (id<3) {
      palm(g,7,1,night)
      palm(g,953,-1,night)
    }
  }
  if (candy) {
    for (let i=0;i<10;i++) {
      const x=27+i*109, y=126+Math.sin(i*2.3)*46
      const c=['#ff658d','#3ccbbf','#d66199','#f4957d'][i%4]
      stroke(g,'#ffe5cb',8,x,263,x,y)
      oval(g,x,y,34,34,c)
      for (let j=0;j<34;j++){
        const a=j*.54
        oval(g,x+Math.cos(a)*j*.88,y+Math.sin(a)*j*.88,5,5,'#fffee5cf')
      }
    }
  }
  if (id===6) {
    for (let i=0;i<6;i++) cloud(g,180*i,268+39*Math.sin(i*3.8),1.87,'#fff7e2a3')
  }
  if (id<3) {
    const sand=night?['#f9b396','#c88894','#774f84']:sunset?['#fff3c5','#fcbe74','#d87a50']:['#ffefc7','#ffdb93','#e89b5a']
    rect(g,0,304,960,176,0,shade(g,304,176,...sand))
    for (let i=0;i<240;i++) {
      const x=i*171.462%960,y=308+Math.pow(7+i,1.77)%170
      oval(g,x,y,2+i%4,.8+i%2,i%2?'#98452b23':'#fff8e96a')
    }
    stroke(g,'#fffee1ca',5,58,344,902,344)
    stroke(g,'#f8fff0bd',6,65,344,-16,488)
    stroke(g,'#f8fff0bd',6,895,344,976,488)
    for (let i=0;i<4;i++) {
      const x=[35,276,762,922][i], y=[402,452,423,463][i]
      oval(g,x,y+6,23,7,'#72352243')
      star(g,x,y,18,'#db6849')
      star(g,x-1,y-3,17,'#ff9460')
      oval(g,x-3,y-7,3,2,'#fff5b5')
    }
  }
  return layer
}

function boat(g,x,y,scale) {
  g.save()
  g.translate(x,y)
  g.scale(scale,scale)
  poly(g,'#81483e',-22,0,23,0,13,9,-13,9)
  stroke(g,'#944d38',2,0,0,0,-37)
  poly(g,'#fffbe3',-2,-34,-20,-4,-2,-5)
  poly(g,'#ef855c',3,-29,20,-3,3,-3)
  stroke(g,'#fff9e799',2,-29,11,29,11)
  g.restore()
}

export function paintTag(g,message,x,y,color,w=170) {
  rect(g,x-w/2,y-21,w,47,21,'#231a2b51')
  rect(g,x-w/2,y-24,w,45,21,color)
  text(g,message,x,y-2,'#fffbea',24)
}

function splash(g,x,y,t) {
  const a=1-t
  g.save()
  g.globalAlpha=a
  g.lineWidth=6*a+1
  g.strokeStyle='#c0fffe'
  g.beginPath()
  g.ellipse(x,y,24+92*t,5+20*t,0,0,TAU)
  g.stroke()
  for(const sign of [-1,1]){
    const k=sign*(35+56*t), h=110*Math.sin(t*3.14)
    g.beginPath()
    g.moveTo(x,y+8)
    g.quadraticCurveTo(x+k*.6,y+6-h*.3,x+k,y-h)
    g.quadraticCurveTo(x+k*.86,y,x+k*1.16,y+4)
    g.fillStyle='#70e2fc'
    g.fill()
    stroke(g,'#e6fbff',6*a+1,x+sign*10,y+4,x+k*.58,y-h*.22,x+k,y-h)
    for(let j=0;j<4;j++) {
      const dx=sign*(j*15+12)*(1+t)
      const dy=t*((362-37*j)-366*t)
      oval(g,x+dx,y-dy-22,5*a+2,7*a+2,j%2?'#86faff':'#ffffff')
    }
  }
  g.restore()
}

function burst(g,hit,age) {
  const hard=['hit','throw','perfect','spike','break'].includes(hit.kind)
  g.save()
  g.translate(hit.x,hit.y)
  g.globalAlpha=1-age
  if (hard) {
    for(let i=0;i<11;i++){
      const r=15+age*74
      poly(g,i%2?'#fffbd0':'#ffc64e',r,-6,r+25+(i%3)*9,0,r,6)
      g.rotate(TAU/11)
    }
  }
  g.lineWidth=8*(1-age)+.2
  g.strokeStyle=hit.kind==='point'?'#ffb649':'#fffaec'
  g.beginPath()
  g.arc(0,0,16+52*age,0,TAU)
  g.stroke()
  g.restore()
}

// 所有装饰动画只读取模拟结果。低性能模式省略云层反射、漂浮动效和局部光圈。
export function makeView(canvas,ctx,s,paint) {
  const g=canvas.getContext('2d')
  const id=s.variant+(s.t==='jelly'?3:0)
  const layer=backdrop(id)
  const avatars=[true,false].map(host=>ctx.session.players().find(p=>p.isHost===host)?.avatar)
  const mine=ctx.isHost ? 0 : 1
  let pulse=null
  return {
    impact(kind,x,y) { pulse={kind,x,y,at:performance.now()} },
    draw(state,notice,dt) {
      const quiet=ctx.fx.reduced || document.documentElement.dataset.quality==='light'
      const t=quiet?0:performance.now()/1000
      g.save()
      const res = document.documentElement.dataset.quality==='light' ? .75 : 1
      if (canvas.width!==960*res) {
        g.restore()
        canvas.width=960*res
        canvas.height=480*res
        g.save()
      }
      g.scale(res,res)
      g.save()
      const scoreHit=pulse && (pulse.kind==='point' || pulse.kind==='tie')
      const age=pulse ? clamp((performance.now()-pulse.at)/(scoreHit?760:350),0,1) : 1
      if (scoreHit && !quiet && s.t==='volley') {
        // 在原有得分停顿中，短暂聚焦排球的真实落点。不改比赛计时或下一球输入。
        const zoom=1+.115*Math.sin(Math.PI*Math.sqrt(age))
        g.translate(pulse.x*(1-zoom),pulse.y*(1-zoom))
        g.scale(zoom,zoom)
      }
      g.drawImage(layer,0,0)
      if (!quiet) {
        for (let i=0;i<28;i++) {
          const x=(t*16+i*313.1)%1040-40
          const y=251+(i*37.86)%51+Math.sin(t*1.6+i)*1.3
          oval(g,x,y,5+Math.sin(i*8)*10,1.2,'#f6fedd75')
        }
        if (id<4) boat(g,790-(t*7)%652,267+Math.sin(t*2)*2,.94)
        if (id===2) {
          for(let i=0;i<12;i++) star(g,i*83,20+i*i%110,3+2*Math.cos(t*1.5+i),'#fff3bf')
        } else if (id===6) cloud(g,960-(t*28)%1110,217,1.42,'#fff6e67f')
      }
      paint(g,state,{t,mine,quiet,avatars,dt,scoreHit,age})
      if (pulse && !quiet) {
        if(scoreHit && s.t==='jelly') {
          splash(g,pulse.x,418,age)
          if(pulse.kind==='tie') splash(g,clamp(state.players[1].x,30,930),418,age)
        } else burst(g,pulse,age)
        if (age===1) pulse=null
      }
      g.restore()
      if (notice) {
        const w=Math.max(174,notice.length*24+40)
        paintTag(g,notice,480,s.t==='volley' && s.rally<3 ? 420 : 43,'#113c42db',w)
      }
      g.restore()
    },
    destroy(){ pulse=null; layer.width=layer.height=0 }
  }
}

export function marker(g,x,y,mine,color) {
  const cx=clamp(x,32,928), cy=clamp(y,25,376)
  if(mine){
    rect(g,cx-25,cy-19,50,34,15,'#18343bec')
    text(g,'我',cx,cy-2,'#fff7d0',22)
  }
  poly(g,'#2438409e',cx-12,cy+12,cx+12,cy+12,cx,cy+25)
  poly(g,color,cx-10,cy+10,cx+10,cy+10,cx,cy+21)
}

// 竖屏沿纵向延伸天空和海岸。保留比赛区的物理长宽比，额外画层不进入纪念图。
const tips=[
  ['站到落点光圈旁自动接球','跳起后按扣球，方向键决定落点'],
  ['站到落点光圈旁自动接球','经典赛先到 11 分，尽量打向空档'],
  ['跳起后按扣球，让球穿过星星','快星加速，坠星下沉，慢星减速'],
  ['轻点抓投冲撞，近身按住再松开','甲板会左右倾斜，跳向高处站稳'],
  ['轻点抓投冲撞，近身按住再松开','注意跑道方向，逆着传送带调整位置'],
  ['被抓住时，快按跳挣脱','冰面很滑，两端会慢慢融化'],
  ['轻点抓投冲撞，近身按住再松开','跳到两端的弹床上，借力飞跃对手']
]

export function seasideFrame(stage,canvas,s,name) {
  const frame=document.createElement('canvas')
  const index=s.variant+(s.t==='jelly'?3:0)
  const [top,,gold,,haze,deep]=palette[index]
  frame.setAttribute('aria-hidden','true')
  Object.assign(frame.style,{position:'absolute',left:'0',top:'0',pointerEvents:'none',boxShadow:'none'})
  stage.append(frame)
  canvas.style.position='relative'
  canvas.style.zIndex='1'
  stage.querySelector('.overlay').style.zIndex='2'
  let previous=''
  return function extend(){
    const w=stage.clientWidth, h=stage.clientHeight
    const key=w+'/'+h
    if (!w || !h || previous===key) return
    previous=key
    const margin=(h-w/2)/2
    const on=margin>=88 && w>=240
    frame.hidden=!on
    canvas.style.borderRadius=on?'0':''
    canvas.style.boxShadow=on?'none':''
    if (!on) {
      frame.width=frame.height=0
      return
    }
    const dw=Math.min(1.65,window.devicePixelRatio||1)
    frame.width=Math.round(w*dw)
    frame.height=Math.round(h*dw)
    frame.style.width=w+'px'
    frame.style.height=h+'px'
    const k=Math.min(1.4,w/352,margin/115)
    const g=frame.getContext('2d')
    g.scale(dw,dw)
    const sunset=index===1, night=index===2
    const base=index===0?'#e89b5a':sunset?'#d87a50':night?'#774f84':deep
    rect(g,0,0,w,margin+3,0,shade(g,0,margin,night?'#101d41':deep,top,top))
    for(let i=0;i<23;i++){
      const x=(i*37.12)%w,y=(i*i*17.2+14)%margin
      if (Math.abs(x-w/2)>97*k) star(g,x,y,1+i%3,night?'#fff6cebb':'#fffded51')
    }
    for(const [x,y,r] of [[.03,.8,.63],[.93,.52,.74],[.07,.34,.48],[.82,.85,.38]]){
      cloud(g,x*w,y*margin,k*r,night?'#c2e7fd13':'#fff8dc30')
    }
    for(let i=0;i<4;i++){
      const x=w*(i<2?.11:.82)+k*(i%2)*22, y=margin*(i<2?.63:.24)-k*(i%2)*8
      stroke(g,'#ffedc7bb',2*k,x-6*k,y-2*k,x-2*k,y-4*k,x,y+2*k)
      stroke(g,'#ffedc7bb',2*k,x+6*k,y-2*k,x+2*k,y-4*k,x,y+2*k)
    }
    const mid=margin*.46
    text(g,name,w/2,mid+2*k,'#17303d61',23*k)
    text(g,name,w/2,mid,'#fff7d8',23*k)
    for(let i=0;i<2;i++)star(g,w/2+(i?69:-69)*k,mid,5*k,gold)
    const ribbon=mid+29*k
    rect(g,w/2-79*k,ribbon-11*k,158*k,22*k,11*k,'#0b213959')
    text(g,index<3?'沙滩排球  ·  '+s.target+' 分制':'软糖擂台  ·  90 秒',w/2,ribbon,'#fff6dc',12*k)
    g.translate(0,h-margin)
    rect(g,0,-4,w,margin+5,0,shade(g,-4,margin,base,base,deep))
    // 层叠波纹与海沫。
    for(let i=0;i<3;i++){
      g.beginPath()
      g.moveTo(0,margin)
      for(let x=0;x<=w+10;x+=6) g.lineTo(x,margin*(.18+i*.11)+k*7*Math.sin(x*.03+i*2))
      g.lineTo(w,margin)
      g.fillStyle=['#fffbe85e','#fff3c86e','#fffdedb6'][i]
      g.fill()
    }
    const y=margin*.56
    const width=Math.min(w-24,310*k)
    rect(g,(w-width)/2,y-33*k,width,74*k,14*k,'#7335283d')
    rect(g,(w-width)/2,y-36*k,width,74*k,14*k,'#fff7df')
    stroke(g,'#e9cd9a',1,w/2-92*k,y,w/2+92*k,y)
    text(g,tips[index][0],w/2,y-16*k,'#18413b',14*k)
    text(g,tips[index][1],w/2,y+17*k,'#875235',13*k)
    for(let i=0;i<2;i++) {
      const x=w/2+(i?1:-1)*(width/2-15*k)
      oval(g,x,y-20*k,4*k,4*k,haze)
      oval(g,x-k,y-21*k,1.4*k,1.4*k,'#fff9e7')
    }
  }
}
