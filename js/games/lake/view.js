import {box,oval,path,letter,grad,scene,spark} from '../cafe/ink.js'
import {drawBuddy} from '../../core/townkit.js'
import {el} from '../../core/ui.js'
import {FISH,project} from './logic.js'

const sky=[
  ['#459cce','#8fe1df','#ffecbe','#89b8ad','#387c80','#216562','#73ced1','#379bbb','#135766'],
  ['#735ba2','#ec8384','#ffdf93','#ac6480','#603858','#393457','#ffc56e','#cd6f72','#473963'],
  ['#142451','#345386','#8bbcc5','#48608c','#272f60','#152445','#668fbf','#224b7c','#10203f']
]
function fir(g,x,y,h,c) {
  path(g,c,null,0,x,y-h,x+h*.12,y-h*.55,x+h*.07,y-h*.56,x+h*.19,y-h*.3,x+h*.1,y-h*.32,
    x+h*.25,y,x-h*.25,y,x-h*.1,y-h*.32,x-h*.19,y-h*.3,x-h*.07,y-h*.56,x-h*.12,y-h*.55)
}
function star(g,x,y,r,c) {
  const light=g.createRadialGradient(x,y,0,x,y,r)
  light.addColorStop(0,c)
  light.addColorStop(1,'#f7fda200')
  oval(g,x,y,r,r,light)
}
function ridge(g,h,i,hue) {
  const horizon=h*.42
  const peaks=[]
  for(let j=0;j<42;j++){
    const v=4*Math.sin(j*3.6+i)+19*Math.sin(j*.48+i*1.6)+16*Math.sin(j*.21+i*.8)
    const tall=Math.max(.008,(.18-i*.06)*(1-j/60)+v/425)
    peaks.push(j*15,horizon-tall*h)
  }
  path(g,hue,null,0,0,horizon,...peaks,600,horizon)
}
function shore(g,h,m) {
  const p=sky[m],level=h*.42
  box(g,0,0,600,level,0,grad(g,0,level,p[0],p[1],p[2]))
  if (m===2) {
    for(let i=0;i<83;i++) {
      const x=i*77%596+2,y=((i*397)%167)/167*h*.31
      if(i%11) oval(g,x,y,1,1,'#f7f7e1')
      else spark(g,x,y,4,'#f7f7e1')
    }
  }
  const y=h*.147, r=Math.min(41,h*.091)
  star(g,398,y,106,'#fffbb780')
  oval(g,398,y,r,r,m===2?'#fffbd5':'#ffe792')
  if(m===2) {
    oval(g,385,y-8,5,6,'#eadfae')
    oval(g,404,y+8,7,7,'#eadfae')
    oval(g,412,y+1,3,3,'#eadfae')
  }
  for(let j=0;j<15;j++){
    const x=j*83%650,y=h*(.055+j*19%13*.016)
    oval(g,x,y,33+j*2,2+(j%3)*2,m===2?'#dbe3ff1a':'#fff7d73b')
  }
  ridge(g,h,0,p[3])
  ridge(g,h,1,p[4])
  ridge(g,h,2,p[5])
  for(let i=0;i<44;i++){
    const x=i<24?i*9:600-(i-24)*10
    const edge=1-Math.min(x,600-x)/230
    fir(g,x,level+3,18+(30+i*19%36)*edge*h/400,p[5])
  }
  // 远处亮着灯的木屋和码头。
  for(let i=0;i<3;i++){
    const y=level-i%2*5
    const x=[140,192,470][i]
    box(g,x,y-23,42,25,2,p[4])
    path(g,p[5],null,0,x-6,y-23,x+22,y-42,x+47,y-23)
    for(let q=0;q<3;q++) {
      box(g,x+6+q*12,y-17,6,8,1,'#ffdb8b')
      star(g,x+9+q*12,y-14,11,'#ffd86a77')
    }
    box(g,x-7,level-5,57,8,1,p[5])
  }
  box(g,0,level,600,h-level,0,grad(g,level,h,p[6],p[7],p[8]))
  for(let i=0;i<150;i++){
    const y=level+((i*59)%151)/151*(h-level)
    box(g,i*83%594,y,4+i%31,.8+i%2,1,i%2?'#f4e3bc3b':'#061b461e')
  }
  for(let i=0;i<69;i++){
    const y=level+((i*61)%71)/71*(h-level)*.77
    const dx=(i*31%101)-50
    box(g,398+dx*(1+(y-level)*.001),y,3+i%33,1+i%3,1,'#fff6bd54')
  }
  for(let i=0;i<25;i++) {
    const x=(i*281)%600
    const y=level+(h-level)*(i*65%24)/24
    if(y<level+18 || y>h*.85 || Math.abs(x-300)<90) continue
    oval(g,x,y,6+i%8,1.4,'#93b9b14d')
  }
  for(const sign of [-1,1]){
    const x=sign===-1?0:600
    g.save()
    g.translate(x,0)
    g.scale(-sign,1)
    for(const a of [12,79,144]){
      path(g,null,'#211f2b5f',13,a,.77*h,a+1,.87*h)
      box(g,a-8,h*.67,17,h*.137,6,'#523539','#281f30',2)
      box(g,a-6,h*.71,4,h*.087,2,'#a66636')
      oval(g,a,h*.809,15,4,null,'#c9e4df80',1.6)
    }
    const board=h*.666
    box(g,-5,board,176,23,2,'#694032','#291f27',3)
    for(let i=0;i<6;i++) {
      const x=i*29
      path(g,grad(g,board,board+18,'#ffd787','#b4774a'),'#573530',1.6,x,board,x+24,board,x+30,board+17,x-1,board+17,x,board)
      oval(g,x+18,board+13,1.9,1.4,'#5a3e31')
    }
    box(g,11,board-52,12,52,3,'#654138')
    box(g,4,board-61,26,37,6,'#ffc977','#65352b',3)
    for(let i=0;i<4;i++) path(g,null,'#dd8032',1,6,board-55+8*i,28,board-55+8*i)
    star(g,17,board-44,55,'#ffcb5777')
    for(let i=0;i<32;i++){
      const x=(i*27)%180, y=h-i%7*h*.012
      path(g,p[5],null,0,x-11,y+75,x,y-(8+i*37%52),x+18,y+75)
      if(i%4===0) {
        path(g,null,'#53694d',2,x,y+55,x,y-7)
        oval(g,x,y-6,5,14,'#a77047')
      }
    }
    g.restore()
  }
}
export function drawFish(g,id,x,y,size) {
  const fish=FISH[id]
  if(!fish) return
  g.save()
  g.translate(x,y)
  g.scale(size/80,size/80)
  const k=id%8,c=fish.color
  const h=[13,16,19,17,11,15,21,22][k]
  const border='#183c4c'
  const fin=id>=24?'#ffd774':['#ecaf63','#b7dec8','#ee7957','#8bc3d0'][id%4]
  path(g,fin,border,1.6,-21,1,-39,-h*.88,-35,0,-39,h*.88,-21,1)
  path(g,fin,border,1.5,-14,-h*.6,-9,-h-7,1,-h-3,8,-h*.6)
  oval(g,1,0,27,h,grad(g,-h,h,c,c,'#fff6bd'),border,2)
  if (k%2===0) {
    for(let j=0;j<3;j++) oval(g,-14+j*9,-h*.43,2.4,4,'#18567464')
  } else {
    for(let j=0;j<4;j++) oval(g,-14+j*7,-h*.25+(j%2)*5,2.3,2.3,'#fff8bd')
  }
  oval(g,-7,5,7,4,fin,border,1)
  oval(g,16,-2,5,5,'#fffadd')
  oval(g,17,-2,3.6,3.6,border)
  oval(g,16,-3,1.2,1.2,'#fff')
  path(g,null,border,1.5,27,2,24,4,21,3)
  if (fish.rare) {
    spark(g,-3,-h-7,8,'#ffe36e')
    spark(g,26,-h+2,5,'#fff29b')
  }
  g.restore()
}
// 每次跃起都有独立的出水波和回落波，稀有鱼有更长的金色轨迹。
function leap(g,e,h,age,light) {
  const rare=e.role==='giant', duration=rare?1260:875
  const p=Math.min(1,age/duration)
  const origin=rare?266:e.role==='host'?218:382
  const d=e.role==='guest'?-1:1
  const target=rare?334:origin+d*94
  const water=h*.75
  const arc=4*p*(1-p)
  const x=origin+(target-origin)*p, y=water-arc*h*(rare?.34:.22)
  const tint=rare?'#ffdf73':'#bceaff'
  for(const rebound of [false,true]) {
    const f=rebound?(age-duration)/640:age/duration
    if(f<0 || f>=1)continue
    const a=rebound?target:origin
    g.globalAlpha=1-f
    oval(g,a,water,13+f*109,4+f*19,null,tint,3)
    if(!light) for(let k=0;k<7;k++){
      const dx=Math.cos(k*4)*f*100
      oval(g,a+dx,water-Math.sin(Math.PI*f)*(31+7*k),2+f,4,'#e4f9ff')
    }
    g.globalAlpha=1
  }
  if(p>=1)return
  oval(g,x,water+7,20+arc*16,4,'#07365c56')
  g.save()
  g.translate(x,y)
  g.scale(d,1)
  g.rotate((p-.5)*2.35)
  if(rare){
    star(g,0,0,100,'#ffe87299')
    if(!light)for(let k=0;k<8;k++){
      const angle=k*Math.PI/4+p*2
      spark(g,83*Math.cos(angle),56*Math.sin(angle),6,'#fff4ae')
    }
  }
  drawFish(g,e.id,0,0,(rare?131:69)*(1+.18*arc))
  g.restore()
}
function floatOn(g,x,y,t,hue,line,d,light) {
  const fighting=line.phase==='fight'
  const bite=line.phase==='bite'
  const sway=bite?Math.sin(t*.026):Math.sin(t*.004)
  if(bite||fighting) {
    oval(g,x,y,24+5*sway,6+2*sway,null,bite?'#ffda79':'#fff9dd',2.5)
    if(!light)star(g,x,y,36,bite?'#ffc54c9b':'#bafff657')
  }
  if(!light && t) {
    for(let i=0;i<2;i++) {
      const r=((t/1800+i*.5)%1)
      g.globalAlpha=1-r
      oval(g,x,y,8+r*32,3+r*7,null,'#fff6c5',1.8)
    }
    g.globalAlpha=1
  }
  if(fighting) {
    g.save()
    g.globalAlpha=.56
    g.translate(x+5*Math.sin(t*.003),y+15)
    g.scale(d*.9,.8)
    drawFish(g,line.id,0,0,line.id>=24?100:58)
    g.restore()
  }
  oval(g,x,y,10,3,'#d5f9e3')
  g.save()
  g.translate(x,y+(bite?4+3*sway:0))
  g.rotate((bite?.32:.10)*sway)
  oval(g,0,-8,6,11,hue,'#fff3d7',2)
  box(g,-5,-9,10,4,1,'#fffad5')
  path(g,null,'#fff8b4',3,0,-20,0,-26)
  oval(g,0,-26,bite?4:2.5,bite?4:2.5,'#ffe150')
  g.restore()
  if(line.phase==='bite') {
    oval(g,x,y-47,16,18,'#fa9152','#ffe5bc',2)
    letter(g,x,y-45,'!',25)
  }
}

export function lakeView(canvas,ctx) {
  const surface=scene(canvas,shore)
  const avatars=['🦊','🐙']
  function update() {
    for(const p of ctx.session.players()) if(p.online) avatars[p.isHost?0:1]=p.avatar
  }
  update()
  return {update,destroy:surface.destroy,
    draw(s,now,last,delta) {
      const f=surface.frame(s.water)
      if(!f) return
      const {g,h,light}=f
      const t=ctx.fx.reduced?0:now%120000
      if(!light && t) {
        if(s.water!==2) {
          for(let j=0;j<3;j++){
            const x=((t*.021+j*30)%700)-48,y=h*.13+Math.sin(t*.001+j*4)*8
            const flap=Math.cos(t*.006+j)*4
            path(g,null,'#244250',2,x-8,y-flap,x,y+3,x+8,y-flap)
          }
        }
        for(let i=0;i<24;i++){
          const x=395+Math.sin(t*.0011+i*7)*(12+i*2)
          const y=h*(.44+i*.014)
          box(g,x,y,7+12*(1+Math.cos(i+t*.0017)),2,1,'#fffadd8a')
        }
        for(let i=0;i<15;i++) {
          const x=20+i*37+Math.sin(t*.0016+i*3)*12
          const y=h*(.8+.09*Math.sin(t*.001+i*3))
          if(s.water===2) star(g,x,y,8,'#ffd2468f')
          oval(g,x,y,1.6,1.7,'#ffe490')
        }
        const drift=(t%12000)/12000
        if(s.water===2 && drift<.11) {
          path(g,null,'#ffebbc99',2,136+drift*981,16+drift*330,167+drift*981,26+drift*330)
          spark(g,167+drift*981,26+drift*330,4,'#fffbd8')
        }
      }
      // 月下游鱼和睡莲层与水面错开运动。
      if (!light) {
        for(let k=0;k<4;k++){
          const a=k%2?-1:1
          const x=300+a*((t*.017+k*105)%710-355),y=h*(.856+k*.021)
          g.save()
          g.globalAlpha=.25
          g.translate(x,y+3*Math.sin(t*.002+k))
          g.scale(a,1)
          drawFish(g,s.water*8+k,0,0,31+5*k)
          g.restore()
        }
      }
      for(let k=0;k<7;k++){
        const x=53+k*23+(k>3?353:0)
        const y=h*(.913+.021*Math.sin(k*3)) + Math.sin(t*.002+k)*2
        oval(g,x,y+2,15,6,'#0c3136')
        oval(g,x,y,15,5,'#357867')
        if(k===2||k===5) {
          for(let j=-1;j<=1;j++) oval(g,x+j*6,y-6+j*j*2,5,6,'#f298a1')
          oval(g,x,y-5,4,3,'#ffd578')
        }
      }
      const big=s.giant
      for(let i=0;i<2;i++) {
        const role=i?'guest':'host'
        const a=i?506:94,d=i?-1:1
        const y=h*.67
        const line=project(big||s[role],now)
        const held=line.held?.[role]
        const fish=line.phase==='fight', bite=line.phase==='bite'
        const count=Math.min(120,h*.28)
        const cast=line.phase==='cast'?Math.min(1,(now-line.at)/380):1
        const reach=(big?206:126)*(line.phase==='idle'?0:Math.max(0,cast))
        const x=a+d*reach+(fish?Math.sin(t*.005)*(big?15:10):0)
        const yy=y+h*.083+Math.sin(t*(bite?.023:.004))*4-Math.sin(cast*Math.PI)*110
        drawBuddy(g,avatars[i],a,y,count,{t,face:d,motion:held?'pull':last?.what==='land' && delta<800 && (last.role===role||last.role==='giant')?'celebrate':'idle'})
        const tx=a+d*count*.16,ty=y-count*.4
        const ang=held?.95:cast<1?.7+Math.sin(cast*Math.PI)*.4:.46+Math.sin(t*.002+i)*.04
        const tipX=tx+Math.cos(ang)*d*105,tipY=ty-Math.sin(ang)*105
        path(g,null,'#2c2431',6,tx,ty,tipX,tipY)
        path(g,null,'#ffcf87',3,tx,ty,tipX,tipY)
        oval(g,tx,ty,7,7,'#944336','#f7c975',2)
        if(line.phase!=='idle') {
          path(g,null,line.tension>.75?'#ff9678':'#fff9ca',1.6,tipX,tipY,x,yy-12)
          if(!big||!i) floatOn(g,x,yy,t,i?'#58cfda':'#ef7552',line,d,light)
        }
        if (fish && held && !light && t) {
          for(let k=0;k<5;k++){
            const p=(t*.002+k*.2)%1
            g.globalAlpha=1-p
            oval(g,x+Math.sin(k*9)*p*34,yy-13*Math.sin(p*Math.PI),2,3,'#eaf5e6')
          }
          g.globalAlpha=1
        }
        if(role===ctx.role) {
          box(g,a-28,y+24,56,26,12,'#184043e0','#ffe0a3',1.3)
          letter(g,a,y+37,'我',18)
        }
      }
      if(last?.what==='land' && delta<2400) {
        const fish=FISH[last.id]
        const y=h*.18
        if (t) leap(g,last,h,delta,light)
        if(fish.rare&&!light)star(g,185,y,91,'#ffd56798')
        box(g,123,y-45,354,90,35,fish.rare?'#503356f5':'#123d43e6',fish.rare?'#ffe875':'#f9d890',fish.rare?4:2)
        drawFish(g,last.id,184,y+Math.sin(t*.008)*3,92)
        letter(g,344,y-11,fish.name+' · '+last.len+' cm',22)
        letter(g,344,y+18,last.role==='giant'?'稀有 · 共同钓起':last.role===ctx.role?'你的鱼获':'伙伴的鱼获',17,'#bddbca')
      }
    }
  }
}

export function fishBook(book) {
  const grid=el('div',{class:'lake-book'})
  for(const f of FISH) {
    const row=book?.[f.id], known=!!row
    const icon=el('canvas',{width:152,height:88,'aria-hidden':'true'})
    if(known) drawFish(icon.getContext('2d'),f.id,84,46,117)
    else letter(icon.getContext('2d'),76,46,'?',48,'#a28862')
    grid.append(el('div',{class:'lake-plate'+(known?' collected':'')},icon,
      el('b',null,known?f.name:'未发现'),el('small',null,known?row.max+' cm · '+row.count+' 条':f.when)))
  }
  return grid
}
