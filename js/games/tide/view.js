import {drawBuddy} from '../../core/townkit.js'
import {coast,terrain,clamp} from './logic.js'
import {TAU,PI,poly,rect,oval,grad,shine,spark,lantern,boat,paint} from './paint.js'

const palettes=[
  ['#57abc8','#ffe5a3','#eaac62','#669da0','#315f58','#4cbdba','#095979','#8cbb5c'],
  ['#5db9bc','#fff8b9','#efb854','#479486','#1d5348','#5bb996','#104c5c','#9bbe41'],
  ['#144565','#46baba','#a5fff7','#236376','#0d3b54','#18aaaf','#073a65','#60caab'],
  ['#c55d54','#ffdc8a','#ffa44a','#9e6863','#623f42','#4f9d9a','#285071','#e59542'],
  ['#0f1d47','#786cba','#ffe7a3','#403c7a','#162f59','#5a96bd','#132d56','#54b4aa'],
  ['#334471','#ffc692','#ff6c53','#615585','#353e62','#4d9dab','#214364','#70b98d']
]
const texture=n=>Math.abs(Math.sin(n*458.4)*1312.21)%1
const cream='#fff5cf'
function conifer(g,x,y,h,color) {
  rect(g,x-h*.04,y-h*.54,h*.09,h*.54,2,'#704130')
  for(let i=0;i<3;i++) {
    const w=(.4-i*.068)*h,top=y-(.12+i*.19)*h
    poly(g,[x-w,top,x,top-h*.51,x+w,top],color)
    poly(g,[x+.06*w,top,x,top-h*.51,x+w,top],'#062b3835')
  }
}

function layer(g,y,amp,scale,color,zone) {
  const pts=[-90,380]
  for(let x=-90;x<=1080;x+=12) {
    pts.push(x,y+amp*(Math.sin(x/scale+zone)+.48*Math.sin(x/39)+.08*Math.sin(x/8)))
  }
  pts.push(1080,380)
  poly(g,pts,color)
}
function backdrop(g,level,zone) {
  const p=palettes[level]
  rect(g,0,0,1040,480,0,grad(g,0,310,p[0],p[1]))
  const x=641-zone*38,y=94+(zone%2)*21
  shine(g,x,y,157,'#fff4b990')
  if(level===4 || level===5 || level===2){
    for(let i=0;i<108;i++) {
      const px=texture(i+32)*1040,py=texture(133+i)*240
      spark(g,px,py,texture(i)*4+.3,'#fff9d6b0')
    }
  }
  if(level!==2) {
    oval(g,x,y,37,37,level===4?'#feebb5':'#fff2b3')
    if(level===4) oval(g,x-10,y-12,33,33,'#374577')
    for(let i=0;i<10;i++){
      const cx=texture(i+100)*1100,cy=texture(i)*144+28
      const tint=level===4?'#e8def528':'#fff9db65'
      g.beginPath()
      g.moveTo(cx-79,cy+8)
      g.quadraticCurveTo(cx-73,cy-9,cx-48,cy)
      g.bezierCurveTo(cx-39,cy-32,cx-7,cy-25,cx,cy-8)
      g.bezierCurveTo(cx+6,cy-20,cx+32,cy-12,cx+33,cy)
      g.lineTo(cx+69,cy+7)
      g.closePath()
      paint(g,tint)
    }
  }
  layer(g,213,54,100,p[3]+'99',zone)
  layer(g,241,28,88,p[3],zone+1)
  if(level===0 || level===5) {
    for(let i=0;i<11;i++) {
      const x=432+i*27,y=248+Math.sin(i*.49)*13
      rect(g,x,y,24,25,0,i%2?'#ffe4af':'#dfa073')
      poly(g,[x-3,y,x+12,y-18,x+27,y],'#b44f32')
      rect(g,x+5,y+5,5,7,1,'#5f6461')
    }
    lantern(g,479,251,.53,true,1)
  }
  if(level===4) {
    for(const x of [217,558,615,864]) {
      const y=230+28*Math.sin(x/88+zone+1)
      poly(g,[x,y,x+38,y-3,x+47,338,x-20,338],grad(g,201,140,'#98ecf9','#429dce85'))
      for(let j=0;j<8;j++) poly(g,[x+j*5,y+2,x+j*5-6,318],null,'#d2ffff5c',2)
    }
  }
  layer(g,296,16,78,p[4],zone)
  if(level===1||level===4||level===2) {
    for(let i=0;i<27;i++) {
      const h=37+texture(i)*84,cx=texture(i+50)*1040
      if(level!==2) conifer(g,cx,304+Math.cos(cx/75)*7,h,p[4])
      else {
        poly(g,[cx-60,0,cx+13,0,cx+9,h*.42,cx-12,h*.56,cx-23,h,cx-43,h*.58],p[4]+'cd')
        oval(g,cx-22,h+10,3,5,'#67ebe6')
      }
    }
  }
  if(level===3) {
    g.save()
    g.translate(610,333)
    g.rotate(-.21)
    poly(g,[-156,-82,107,-78,167,-115,132,0,-141,5],'#734538','#5b3332',7)
    for(let j=0;j<4;j++) poly(g,[-148,-62+j*19,139,-62+j*19],null,'#db9768',2)
    for(let j=0;j<6;j++) oval(g,-110+j*42,-53,9,9,'#362f38','#ebb572',3)
    rect(g,-22,-245,12,175,3,'#703c2b')
    poly(g,[-16,-242,-125,-78,122,-88,-16,-242],null,'#60443a',3)
    poly(g,[-16,-203,-100,-199,-86,-154,-98,-132,-53,-141,-42,-115,-16,-127],'#ffebbf')
    poly(g,[-8,-214,50,-205,35,-142,11,-143,-8,-151],'#f58757')
    g.restore()
  }
  rect(g,0,307,1050,175,0,grad(g,306,174,p[5],p[6]))
  for(let i=0;i<240;i++){
    const px=texture(i)*1060, py=texture(i+120)*167+310
    oval(g,px,py,texture(i+23)*19+.7,1.1,i%3?'#fdfaf737':'#033b5f27')
  }
}

function windmill(g,x,y,t) {
  g.save()
  g.translate(x,y)
  poly(g,[-31,0,-17,-108,17,-108,31,0],'#f9d48f','#80432b',3)
  poly(g,[-24,-105,0,-136,24,-105],'#d0653e','#964739',3)
  rect(g,-7,-27,14,27,6,'#713527')
  rect(g,-6,-63,12,21,5,'#266e6a')
  g.translate(0,-101)
  g.rotate(t*1.12)
  for(let j=0;j<4;j++){
    poly(g,[0,0,0,-72],null,'#885236',5)
    rect(g,0,-72,15,51,1,cream,'#ac774f',2)
    for(let k=0;k<4;k++) rect(g,0,-62+k*12,16,2,0,'#ce995d')
    g.rotate(PI/2)
  }
  oval(g,0,0,8,8,'#f8cb70','#845029',4)
  g.restore()
}
function platform(g,f,p,level) {
  const {x,y,w}=f
  const suspended=f.bridge || w<140
  const h=suspended?28:170
  if(suspended) {
    rect(g,x+2,y+5,w,h,9,'#18333e72')
    rect(g,x,y,w,h,8,grad(g,y,h,'#e59b4c','#975336','#643426'),'#693420',2)
    for(let i=2;i<w-7;i+=22){
      rect(g,x+i,y+2,Math.min(w-i-2,21),8,2,'#f9c681')
      oval(g,x+i+5,y+17,2.6,2.6,'#58352b')
      poly(g,[x+i,y+6,x+i,y+23],null,'#6a3b2870',2)
    }
    for(const dx of [7,w-14]) rect(g,x+dx,y,6,25,2,'#dabc7c','#7e5536',1)
    return
  }
  rect(g,x,y+3,w,h,17,grad(g,y,h,'#97633b','#684129','#57373b'))
  for(let i=0;i<5;i++) {
    for(let u=x+5+(i%2)*14;u<x+w-26;u+=43) {
      rect(g,u,y+23+i*30,38,25,8,i%2?'#ffffff12':'#2d140424')
      poly(g,[u+5,y+28+i*30,u+20,y+28+i*30],null,'#ffbc712e',2)
    }
  }
  rect(g,x,y,w,18,8,p[7])
  rect(g,x,y,w,5,3,'#fff4b5b5')
  for(let i=0;i<w/9-1;i++){
    const xx=x+i*9+6
    oval(g,xx,y+14,6,texture(xx)*10+4,p[7])
    if(i%3===0){
      oval(g,xx,y-6,4,10,p[7],null,0,.47)
      oval(g,xx-7,y-4,3,8,p[7],null,0,-.66)
      if(i%2) oval(g,xx,y-14,3,3,level%2?'#ffab68':'#fff2af')
    }
  }
  // 树根与悬垂藤叶
  for(const a of [x+w-36,x+48]){
    if(a<x || a>x+w) continue
    const len=(a%3)+5
    for(let i=1;i<=len;i++) {
      oval(g,a+4*Math.cos(i),y+11*i+17,5,10,i%2?'#396a43':'#67a158',null,0,i%2?.4:-.38)
    }
  }
}
function station(g,x,y,i,lit,t) {
  const fill=i?'#52deec':'#ffad4a',dark=i?'#1b5e7a':'#9a421b'
  rect(g,x-31,y-12,62,12,5,dark)
  rect(g,x-27,y-14,54,9,4,lit?'#ffee80':fill)
  const py=y-46+(lit?0:3*Math.sin(t*3))
  if(lit) shine(g,x,py,61,'#ffe568')
  oval(g,x,py,19,19,lit?'#ffe178':dark,lit?'#fff8da':fill,4)
  if(lit) poly(g,[x-10,py+1,x-2,py+7,x+11,py-8],null,'#895522',5)
  else if(!i) {
    for(let j=0;j<8;j++) {
      const a=j*TAU/8
      oval(g,x+Math.cos(a)*11,py+Math.sin(a)*11,1.8,1.8,fill)
    }
    oval(g,x,py,6,6,fill)
  } else {
    for(let j=-1;j<=1;j++) {
      g.beginPath()
      g.moveTo(x-11,py+j*6)
      g.bezierCurveTo(x-2,py+j*6-8,x+1,py+j*6+8,x+11,py+j*6)
      paint(g,null,fill,2.5)
    }
  }
}

function shell(g,x,y,t) {
  shine(g,x,y,37,'#ffffb9c0')
  for(let j=0;j<7;j++){
    const a=(j-3)*.37
    oval(g,x+7*Math.sin(a),y-7*Math.cos(a),4,10,['#ffa57f','#ffc485'][j%2],cream,1,a)
  }
  spark(g,x+15+Math.cos(t*3)*4,y-17,6,cream)
}

function pulley(g,s,c) {
  const x=c.otter,y=c.y-29
  poly(g,[x,328,x,y,c.fox,y,c.fox,c.y],null,'#785336',6)
  poly(g,[x,327,x,y,c.fox,y,c.fox,c.y],null,'#f7c67d',2)
  oval(g,x,y,13,13,'#c88743','#5d3021',3)
  oval(g,x,y,4,4,'#ffcd74')
  const b=s.box-24
  rect(g,b,288,48,48,5,'#d08948','#72412a',4)
  for(let i=0;i<3;i++) rect(g,b+5,294+i*12,38,9,2,'#aa663a')
  poly(g,[b+4,331,b+44,293],null,'#f0ab65',6)
  poly(g,[b+4,293,b+44,331],null,'#edbc71',6)
}

function effects(g,s,c,t,low) {
  if(c.wind) {
    for(let j=0;j<6;j++) {
      const x=c.fox-45+j*18
      const y=321-(t*98+j*61)%193
      poly(g,[x,y+8,x+4,y-12,x+10,y-17],null,'#fcfdd2ae',4)
      oval(g,x+12,y-19,4,7,'#ffe08e',null,0,.57)
    }
  }
  if(c.pool){
    rect(g,150,301,265,98,0,'#178fb49f')
    for(let i=0;i<17;i++) {
      const x=158+15*i
      oval(g,x,301+Math.sin(t*3+i)*2,9,3,'#9bece5')
      oval(g,x,397-(i*23+t*33)%92,3,3,null,'#beffea',1)
    }
  }
  for(let i=0;i<(low?7:21);i++) {
    const x=440+(i*29+t*28)%234
    const y=394+Math.sin(i+t*1.8)*36+i*2
    oval(g,x,y,3+i%10,1.6,'#f7fbebb0')
  }
}

// 缆绳端点和通行表面使用同一套地形坐标，随每块浮板单独起伏。
function rigging(g,f,s,t,quiet) {
  const y=f.y, x=f.x, h=s.open/42
  const c=x+f.w*.5
  for(const dx of [10,f.w-11]) {
    const px=x+dx,anchor=px<560?430:690
    poly(g,[anchor,356,px,y+11],null,'#573d30',6)
    poly(g,[anchor,355,px,y+10],null,'#ecc174',2)
  }
  const ringY=y+29
  oval(g,c,ringY,9,9,'#6c4b33','#f6d080',3)
  if(quiet) return
  const distance=Math.abs(c-(430+270*h))
  if(distance<71) {
    const intensity=1-distance/71
    shine(g,c,ringY,49*intensity+3,'#fff899db')
    spark(g,c,ringY,13*intensity,'#fffacf')
  }
  if(h<1) {
    for(let j=0;j<4;j++) {
      const px=x+9+j*22
      oval(g,px,y+24+((j*12+t*180)%43),2.3,4.2,'#c9ffffbc')
    }
  }
}

function impactInk(g,mark,age) {
  const {id,x,y,color}=mark
  g.save()
  g.globalAlpha=1-age
  const a=Math.sin(Math.PI*age)
  if(id==='lit') {
    shine(g,x,y,54+48*a,'#ffe867cf')
    oval(g,x,y,19+42*age,19+42*age,null,cream,5-4*age)
    for(let j=0;j<6;j++) {
      const angle=TAU*j/6+age*.53
      spark(g,x+Math.cos(angle)*(22+age*40),y+Math.sin(angle)*(22+age*40),5+6*a,color)
    }
  } else if(id==='splash') {
    oval(g,x,y,12+85*age,4+16*age,null,'#befbff',5-4*age)
    for(const sign of [-1,1]) {
      const d=sign*(20+55*age)
      g.beginPath()
      g.moveTo(x,y+5)
      g.quadraticCurveTo(x+d*.5,y-a*12,x+d,y-a*82)
      g.quadraticCurveTo(x+d*.8,y-a*20,x+d*1.35,y+3)
      paint(g,'#6ae2edcc','#defffb',3)
      for(let j=0;j<3;j++) {
        oval(g,x+sign*(12+age*(40+j*28)),y-(113-11*j)*a-6,3,6,'#f0ffff',null,0,sign*.42)
      }
    }
  } else {
    oval(g,x,y,18+24*age,4+5*age,null,color,3)
    for(const sign of [-1,1]) {
      for(let j=0;j<3;j++) {
        oval(g,x+sign*(12+(j+2)*9*age),y-4-a*(6+j*5),3,6,j%2?color:cream,null,0,sign*(age+.6))
      }
    }
  }
  g.restore()
}

export function makePainter(canvas,ctx) {
  const g=canvas.getContext('2d')
  const bg=document.createElement('canvas')
  bg.width=1040
  bg.height=480
  const paper=bg.getContext('2d')
  let chapter='',lastDraw=-100,lastWidth=0
  const light=()=>document.documentElement.dataset.quality==='light'
  const marks=[]
  function impact(s,id,i) {
    if(id==='checkpoint') marks.length=0
    if(ctx.fx.reduced || light() || !['lit','splash','land'].includes(id)) return
    const q=id==='lit'?coast(s.level,s.zone).targets[i]:s.people[i]
    const y=id==='splash'?424:id==='lit'?q.y-46:q.y
    if(marks.length>=4) marks.shift()
    marks.push({id,i,x:q.x,y,at:performance.now(),duration:id==='land'?300:565,color:i?'#91f7ff':'#ffd585'})
  }
  function draw(s,ms,me,force=false) {
    const low=light(), reduced=ctx.fx.reduced
    if(!force && ms-lastDraw<(low?29:13)) return
    lastDraw=ms
    if(!lastWidth||!Number.isFinite(lastWidth)) lastWidth=canvas.clientWidth
    const w=low?800:clamp(Math.round(lastWidth*Math.min(window.devicePixelRatio||1,2)),960,1536)
    if(canvas.width!==w) {
      canvas.width=w
      canvas.height=Math.round(w/2)
    }
    g.setTransform(w/960,0,0,canvas.height/480,0,0)
    g.lineCap='round'
    g.lineJoin='round'
    const p=palettes[s.level],c=coast(s.level,s.zone)
    const t=reduced?0:ms/1000
    const scene=s.level+'-'+s.zone
    if(scene!==chapter) {
      chapter=scene
      paper.clearRect(0,0,1040,480)
      backdrop(paper,s.level,s.zone)
    }
    const scroll=reduced?30:(s.people[0].x+s.people[1].x)*.038
    g.drawImage(bg,-scroll,0)
    if(s.level===1) windmill(g,545-scroll*.4,282,t)
    if(!low && s.level!==2) {
      for(let i=0;i<3;i++) {
        const x=(t*27+i*44)%1140-86,y=75+i*10+Math.sin(i+t)*8
        const a=Math.sin(t*4+i*.5)*7
        poly(g,[x-11,y-a,x,y+2,x+10,y-a],null,p[4],2)
      }
    }
    if(s.level===3 || s.level===0 || s.level===5) boat(g,445+(t*26+62)%219,366+Math.sin(t*3)*3,.75)
    if(s.level===4 && !low) {
      for(let j=0;j<12;j++) {
        const x=518+j*9
        oval(g,x,234+(j*49+t*60)%78,1,8,'#8dfafa8c')
      }
    }
    lantern(g,866,336,1.32,!!s.open,t)
    if(s.level===2 || s.level===4) {
      for(let j=0;j<(low?8:29);j++) {
        const x=45+(iNoise(j)*931+t*5)%979
        const y=34+texture(j+35)*248+Math.sin(j*1.32+t)*12
        spark(g,x,y,3+Math.sin(t*3+j)*2,'#fff9bcb3')
      }
    }
    const floors=terrain(s,c)
    for(const f of floors) if(f.bridge) rigging(g,f,s,t,low||reduced)
    for(const f of floors) platform(g,f,p,s.level)
    if(c.crate) pulley(g,s,c)
    for(let i=0;i<2;i++) station(g,c.targets[i].x,c.targets[i].y,i,s.lit[i],t)
    if(s.zone===1&&!s.found) shell(g,c.shellX,c.shell+4*Math.sin(t*3),t)
    effects(g,s,c,t,low)
    const squash=[1,1]
    for(let j=marks.length-1;j>=0;j--){
      const m=marks[j],u=clamp((ms-m.at)/m.duration,0,1)
      if(low || reduced || u>=1) {marks.splice(j,1);continue}
      if(m.id==='land' && s.people[m.i].ground) squash[m.i]=1-.16*Math.sin(u*TAU)*(1-u)
      impactInk(g,m,u)
    }
    if(s.open) {
      if(!reduced && !low && s.open<42) {
        for (const target of c.targets) {
          const f=s.open/42
          const x=target.x+(866-target.x)*f
          const y=target.y-46+(214-target.y)*f-111*Math.sin(f*PI)
          shine(g,x,y,30,'#ffd15bda')
          spark(g,x,y,12,cream)
        }
      }
      for(let i=0;i<7;i++){
        const x=450+(i*36+t*104)%229
        spark(g,x,305-15*Math.sin(x/16),3.2,cream)
      }
    }
    for(let i=0;i<2;i++) {
      const q=s.people[i]
      if(q.fall) {
        const radius=Math.min(39,4+(98-q.fall)*.62)
        oval(g,q.x,424,radius,radius*.35,null,'#e2ffffbd',2)
        continue
      }
      const ending=s.fade>0||s.win
      const x=ending?826+i*37:q.x, y=ending?336:q.y
      const mode=ending?'hug':q.swim?'swim':q.pull?'pull':q.vy>98?'fall':!q.ground?'jump':Math.abs(q.vx)>15?'run':'idle'
      if(ending) shine(g,x,y-44,48,'#ffdc674f')
      if(q.ground) oval(g,x,y+1,23,6,'#07141f54')
      drawBuddy(g,i?'🐙':'🦊',x,y,75,{t:reduced?0:ms,face:ending?(i?-1:1):q.face,motion:mode,squash:squash[i]})
      if(!ending&&me===i) {
        const y0=y-89+Math.sin(t*4)*2
        poly(g,[x-9,y0-8,x+9,y0-8,x,y0+2],i?'#45daeb':'#ff9354',cream,2)
      }
      if(ending) spark(g,x,y-88,10+Math.sin(t*3)*4,'#fff3aa')
    }
    if((s.win||s.fade)&&!low&&!reduced) {
      const u=s.win?1:Math.min(1,(35-s.fade)/27)
      for(let j=0;j<18;j++) {
        const a=j*2.4
        const rad=(j%3+3)*u*24
        spark(g,810+Math.cos(a)*rad,188+Math.sin(a)*rad+u*u*12,5*(1-u*.5),['#ffe48a','#ff9876',cream][j%3])
      }
    }
    if(!low && !reduced) {
      for(let j=0;j<10;j++) {
        const x=(t*14+texture(j+4)*960)%1030-36
        const y=65+((t*6+texture(j+87)*415)%395)
        oval(g,x,y,5,2,s.level===1?'#fbd675c7':'#fcfff368',null,0,j+Math.sin(t))
      }
    }
  }
  function iNoise(j) {return texture(97+j)}
  return {draw,impact,resize(){lastWidth=canvas.clientWidth},destroy(){marks.length=0;bg.width=bg.height=0}}
}

// 竖屏时可同时看到三段航线，以及伙伴当前在做的事。
export const routes=[
  ['潮间滩','贝壳湾','风浪渡'],
  ['风车坪','雾松岭','风之谷'],
  ['浅水窟','珊瑚廊','海晶潭'],
  ['断桅滩','旧船舱','绞盘台'],
  ['蓝星池','流萤瀑','月影涧'],
  ['潮港','风哨','光之巅']
]

export function journeyMap(canvas,s,ms) {
  const g=canvas.getContext('2d'),t=ms/1000
  const p=palettes[s.level]
  g.clearRect(0,0,720,218)
  g.lineJoin='round'
  g.lineCap='round'
  rect(g,5,4,710,210,28,grad(g,0,210,'#174857','#102f42'),'#bfad726e',2)
  for(let j=0;j<89;j++) oval(g,24+texture(j)*675,35+texture(j+81)*145,11,.9,'#96eef01e')
  g.save()
  g.setLineDash([7,12])
  g.beginPath()
  g.moveTo(100,108)
  g.bezierCurveTo(199,225,298,66,360,101)
  g.bezierCurveTo(477,173,547,17,620,102)
  paint(g,null,'#f7eacda6',4)
  g.restore()
  g.textAlign='center'
  g.font='bold 23px serif'
  for(let i=0;i<3;i++){
    const x=104+i*256,y=107
    const active=i===s.zone,past=i<s.zone
    if(active) shine(g,x,y-21,92,'#ffe38b86')
    g.globalAlpha=active||past?1:.63
    oval(g,x,y+21,80,20,'#a3dbd533','#a7e6d671',2)
    oval(g,x,y+15,69,21,'#315164','#85dcdd8c',2)
    oval(g,x,y+5,63,24,'#cf965c')
    oval(g,x,y-2,59,22,p[7],'#ffdc89',3)
    conifer(g,x-19,y-2,44,p[4])
    conifer(g,x+23,y,57,p[4])
    lantern(g,x+2,y+4,.47,past||active,t)
    if(past) spark(g,x-36,y-41,16,'#ffe085')
    if(active) boat(g,x-58+Math.sin(t*.9)*8,y+33+Math.cos(t*2)*3,.84)
    g.fillStyle=active?'#ffd77b':cream
    g.fillText(routes[s.level][i],x,185)
  }
  g.globalAlpha=1
  for(let i=0;i<12;i++) spark(g,53+texture(i+101)*614,18+texture(i+3)*54,3+Math.sin(t*2+i)*2,'#ffe9a3')
}

export function companionLog(canvas,s,me,ms) {
  const g=canvas.getContext('2d')
  g.clearRect(0,0,720,168)
  const c=coast(s.level,s.zone)
  const jobs=[c.wind?'搭乘上升风道':c.kind==='lens'?'调整灯塔镜片':'登上橙色平台',c.pool?'潜到蓝色机关':c.crate?'推箱启动绞盘':'踩亮蓝色机关']
  for(let i=0;i<2;i++){
    const x=i*362+4,q=s.people[i]
    const color=i?'#97eae0':'#ffd490'
    rect(g,x,11,350,143,24,'#103342bd',i===me?color:'#729b991c',3)
    oval(g,x+65,82,48,48,i?'#1c5862':'#77432e')
    drawBuddy(g,i?'🐙':'🦊',x+65,125,85,{t:ms,face:i?-1:1,motion:s.lit[i]?'celebrate':'idle'})
    g.fillStyle=color
    g.font='bold 27px serif'
    g.fillText((i?'水獭':'狐狸')+(i===me?' · 我':' · 伙伴'),x+129,68)
    g.font='24px sans-serif'
    g.fillStyle=cream
    const msg=q.fall?'等待伙伴救援':s.open&&q.x>=795?'抵达灯塔':s.open?'前往右岸':s.lit[i]?'机关点亮！':jobs[i]
    g.fillText(msg,x+129,112)
  }
}
