import {TAU,PI,poly,rect,oval,grad,shine,spark,lantern,boat,paint} from '../tide/paint.js'
import {CHAPTERS} from './logic.js'

const ink='#0f3544',gold='#ffc871',paper='#fff0bf'
const pigments=['#f57156','#ffcf56','#40e0ce','#cc97f4']

function rune(g,level,v,x,y,r,pen=ink) {
  g.save()
  g.translate(x,y)
  g.scale(r/20,r/20)
  g.lineJoin='round'
  g.lineCap='round'
  if(level===0) {
    if(v===0) {
      spark(g,0,0,19,pen)
      spark(g,10,-10,5,pen)
    } else if(v===1) {
      g.beginPath()
      g.arc(0,1,15,-.4,4.3)
      g.bezierCurveTo(-4,2,4,4,14,-5)
      paint(g,pen)
      spark(g,8,-10,5,pen)
    } else if(v===2) {
      spark(g,-5,6,13,pen)
      poly(g,[-10,-5,6,-18],null,pen,3)
      poly(g,[3,-2,16,-14],null,pen,3)
      poly(g,[8,5,17,-4],null,pen,3)
    } else {
      oval(g,0,0,11,11,null,pen,3)
      oval(g,0,0,18,5,null,pen,3,-.52)
    }
  } else if(level===1) {
    g.rotate(v*PI/2)
    poly(g,[0,-17,12,12,0,6,-12,12],pen)
    oval(g,0,-2,2,2,paper)
  } else if(level===2) {
    g.rotate(-v*PI/4)
    oval(g,0,0,17,17,null,pen,1.5)
    poly(g,[-15,0,15,0],null,pen,5.5)
  } else if(level===3) {
    oval(g,0,0,16,16,null,pen,3)
    g.rotate(v*PI/2)
    poly(g,[0,0,0,-12],null,pen,4)
    oval(g,0,0,3,3,pen)
  } else if(level===4) {
    for(let j=0;j<8;j++){
      g.rotate(PI/4)
      rect(g,-3,-18,6,6,1,pen)
    }
    oval(g,0,0,13,13,null,pen,4)
    for(let j=0;j<=v;j++) rect(g,(j-v/2)*4.7-1.4,-5,2.8,10,1,pen)
  } else {
    rect(g,-10,-14,20,29,7,pigments[v],pen,2)
    oval(g,-2,-5,3,5,'#fff7ca')
    poly(g,[-10,10,10,10],null,pen,2)
    rect(g,-7,-18,14,4,1,pen)
  }
  g.restore()
}

export function tokenArt(canvas,level,value,bright=false) {
  const g=canvas.getContext('2d')
  g.clearRect(0,0,60,60)
  if(value==null) {
    oval(g,30,30,17,17,null,'#fffbd565',3)
    spark(g,30,30,7,'#fff1cd91')
    return
  }
  rune(g,level,value,30,30,26,bright?paper:ink)
}
function sky(g,level) {
  const dusk=['#123470','#662f5c','#1e4967','#116976','#79543f','#33244d'][level]
  rect(g,0,0,960,422,0,grad(g,0,309,ink,dusk,'#eaac79'))
  for(let j=0;j<74;j++){
    const x=(j*157+21)%949,y=(j*j*31+47)%215
    spark(g,x,y,j%4===0?4:1.5,'#ffebbcce')
  }
  const x=710-level*20
  shine(g,x,88,138,'#ffebaa75')
  oval(g,x,88,38,38,paper)
  oval(g,x-11,79,33,33,dusk)
  for(let n=0;n<2;n++){
    const pts=[0,340]
    for(let x=0;x<=960;x+=15) pts.push(x,284+21*n+26*Math.sin(x/62+level+n)+17*Math.sin(x/41+n))
    pts.push(960,341)
    poly(g,pts,n?'#163d4e':'#483f5a')
  }
  rect(g,0,302,960,121,0,grad(g,300,117,'#328493','#14365b','#102838'))
  for(let j=0;j<190;j++) oval(g,(j*71)%963,(j*29)%100+308,j%14+4,1.1,j%2?'#fff8df33':'#0c295655')
  poly(g,[0,225,55,185,172,175,250,244,303,308,325,350,-14,360],'#182e44')
  for(let j=0;j<8;j++) oval(g,40+j*31,311+Math.sin(j)*19,35,24,'#173648','#45616b',1)
}
function gear(g,x,y,t,r){
  g.save()
  g.translate(x,y)
  g.rotate(t)
  for(let j=0;j<12;j++) {
    g.rotate(PI/6)
    rect(g,-r*.13,-r*1.08,r*.26,r*.32,2,gold,ink,1.5)
  }
  oval(g,0,0,r*.89,r*.89,'#b97239',gold,4)
  oval(g,0,0,r*.63,r*.63,ink,'#8a542c',3)
  for(let j=0;j<6;j++) {
    g.rotate(PI/3)
    rect(g,-3,-r*.68,6,r*.68,2,gold)
  }
  oval(g,0,0,r*.21,r*.21,'#653932',gold,2)
  g.restore()
}

function mechanism(g,level,k,t) {
  if(level===0) {
    poly(g,[337,144,393,81,470,119,537,67,614,113],null,'#ffe082',2)
    for(const [x,y] of [[337,144],[393,81],[470,119],[537,67],[614,113]]) {
      shine(g,x,y,33,'#ffe5a0c4')
      spark(g,x,y,10+Math.sin(t+x)*3,paper)
    }
  } else if(level===1) {
    g.beginPath()
    g.moveTo(267,48)
    g.quadraticCurveTo(479,152,687,48)
    paint(g,null,paper,2)
    for(let j=0;j<6;j++) {
      const x=302+j*70,y=102-(x-480)*(x-480)/885
      g.save()
      g.translate(x,y)
      g.rotate(Math.sin(t*2+j)*.17)
      poly(g,[-21,0,21,0,22,54,0,42,-21,54],pigments[j%4],gold,2)
      rune(g,1,j%4,0,22,14,ink)
      g.restore()
    }
  } else if(level===2){
    const pts=[216,89,386,126,494,55,607,152,811,111]
    poly(g,pts,null,'#ffbd4657',18)
    poly(g,pts,null,'#ffebb8',4)
    for(let j=2;j<8;j+=2) {
      const x=pts[j],y=pts[j+1]
      shine(g,x,y,41,'#fffbb771')
      rune(g,level,j%3,x,y,25,paper)
    }
  } else if(level===3){
    for(let j=0;j<3;j++) {
      const x=335+j*137,y=102-j%2*15
      oval(g,x,y,54,54,ink,gold,3)
      for(let n=0;n<12;n++) oval(g,x+Math.cos(n*PI/6)*43,y+Math.sin(n*PI/6)*43,2,2,gold)
      poly(g,[x,y,x+Math.sin(t*.27+j*2)*37,y-Math.cos(t*.27+j*2)*37],null,paper,4)
      oval(g,x,y,7,7,'#b47342',gold,2)
    }
  } else if(level===4) {
    gear(g,350,108,t*.38,59)
    gear(g,471,92,-t*.38,63)
    gear(g,579,121,t*.38,49)
  } else {
    for(let j=0;j<4;j++) {
      const x=324+94*j, y=100+Math.sin(t+j)*8
      poly(g,[x,0,x,y],null,gold,3)
      shine(g,x,y,63,pigments[j]+'bb')
      rune(g,5,j,x,y,37,paper)
    }
  }
  for(let j=0;j<k;j++) spark(g,417+j*56,176,8,paper)
}

export function engraving(canvas,level,role,ctx) {
  const layer=document.createElement('canvas')
  layer.width=960
  layer.height=420
  sky(layer.getContext('2d'),level)
  const g=canvas.getContext('2d')
  let last=-1000, turn=-1000, lastCount=0, lit=-1000
  const signals=[]
  return {
    signal(sender,value) {
      if (ctx.fx.reduced) return
      if(signals.length>=4)signals.shift()
      signals.push({sender,value,at:performance.now()})
    },
    draw(ms,entry,solved,force=false) {
      const lite=document.documentElement.dataset.quality==='light'
      if(!force && ms-last<(lite?90:42)) return
      last=ms
      const still=ctx.fx.reduced || ms===1
      const t=still?1:ms*.001
      const done=solved.every(Boolean)
      if(ms!==1) {
        if(lastCount!==entry.length){turn=ms;lastCount=entry.length}
        if((solved[0]||solved[1]) && lit<0)lit=ms
      }
      const open=still?1:Math.min(1,(ms-lit)/520)
      const click=still?1:Math.min(1,(ms-turn)/190)
      g.drawImage(layer,0,0)
      g.lineCap='round'
      g.lineJoin='round'
      lantern(g,142,225,1.11,role===0||solved[0],t)
      boat(g,766+Math.sin(t*.45)*13,355+Math.sin(t*1.2)*3,2.14)
      if(role===1||solved[1]) {
        shine(g,763+Math.sin(t*.45)*13,296,42,'#ffd657db')
        spark(g,763+Math.sin(t*.45)*13,296,12,paper)
      }
      if(!lite) {
        for(let j=0;j<15;j++) oval(g,603+Math.sin(t*.5+j)*51,311+j*5,4+(j*j%13),1.1,'#ffe698be')
      }
      if(done) {
        const light=g.createLinearGradient(142,84,770,280)
        light.addColorStop(0,'#fffaccbd')
        light.addColorStop(1,'#ffd47818')
        poly(g,[142,85,911,177,850,356],light)
        shine(g,142,85,104,'#fff59eb8')
        if(!lite)for(let k=0;k<11;k++){
          const p=(k*.39+t*.27)%1
          spark(g,142+p*625,86+p*(127+k*9),5+2*Math.cos(t*3+k),paper)
        }
      }
      mechanism(g,level,+solved[0]+ +solved[1],t)
      if(!still)for(let i=signals.length-1;i>=0;i--) {
        const f=signals[i], p=(ms-f.at)/760
        if(p>=1){signals.splice(i,1);continue}
        if(p<0)continue
        const a=f.sender===0?p:1-p
        const x=142+621*a,y=86+208*a-141*Math.sin(PI*a)
        const hue=f.sender===0?gold:'#86f6fd'
        if(!lite)shine(g,x,y,53,hue+'bd')
        oval(g,x,y,23,23,ink,hue,3)
        rune(g,level,f.value,x,y,17,hue)
      }
      const len=level===5?4:3
      const w=len*87+42
      rect(g,480-w/2,206,w,126,29,'#3322389c')
      rect(g,480-w/2,193,w,128,27,grad(g,193,129,'#ffe6a6','#a86c44','#82482b'),paper,2)
      rect(g,486-w/2,200,w-12,110,21,'#143845',ink,3)
      for(let i=0;i<len;i++) {
        const x=480+(i-(len-1)/2)*87,y=253
        const idle=entry[i]==null
        g.save()
        g.translate(x,y)
        if(i===entry.length-1)g.rotate(-PI*.38*Math.pow(1-click,2))
        if(done) shine(g,0,0,65,'#fadb65b0')
        const edge=solved[role]?'#a1edd2':gold
        oval(g,0,0,36,36,idle?ink:paper,edge,3)
        for(let k=0;k<8;k++) {
          const a=k*PI/4+(solved[role]?open*PI/2:0)
          oval(g,32*Math.cos(a),32*Math.sin(a),1.9,1.9,idle?edge:'#ad7441')
        }
        if(!idle) rune(g,level,entry[i],0,0,25)
        else spark(g,0,0,7,'#f2ce7677')
        g.restore()
      }
      for(let i=0;i<2;i++){
        const dir=i===0?-1:1
        const x=480+dir*(w*.5+14+(solved[i]?open*22:0))
        rect(g,x-9,233,18,43,6,solved[i]?'#8ce1c5':'#c88756',ink,2)
        oval(g,x,253,5,5,solved[i]?paper:ink)
      }
      rect(g,303,360,354,46,20,'#143041cc','#d1995a',2)
      g.font='bold 24px serif'
      g.textAlign='center'
      g.fillStyle=paper
      g.fillText(done?'第 '+(level+1)+' 章完成 · 灯塔点亮':solved[role]?'你已解锁 · 等待伙伴':solved[1-role]?'伙伴已解锁 · 轮到你了':CHAPTERS[level].title+'   /   '+(role===0?'灯塔值守':'航船领航'),480,391)
      if(role===0) {
        for(const x of [19,941]) {
          rect(g,x-11,0,22,420,7,'#734633','#d8a760',4)
          for(let j=0;j<5;j++) oval(g,x,j*91+27,4,4,ink,gold,2)
        }
        rect(g,0,0,960,19,2,'#423834')
      } else {
        poly(g,[0,23,117,23,117,52,56,53,17,197,0,197],'#543225','#d5a269',4)
        poly(g,[960,23,843,23,843,52,903,53,943,197,960,197],'#543225','#d5a269',4)
        gear(g,41,367,t*.22,58)
      }
    },
    destroy(){layer.width=layer.height=0}
  }
}
