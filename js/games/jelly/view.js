import {drawBuddy} from '../../core/townkit.js'
import {deck,charge} from './logic.js'
import {clamp} from './common.js'
import {makeView,oval,rect,poly,shade,star,stroke,marker} from './scenery.js'

function platform(g,s,d,t) {
  const ice=s.variant===2, factory=s.variant===1, cloud=s.variant===3
  const w=960-d.edge*2, l=-w/2
  g.save()
  g.translate(480,d.middle)
  g.transform(1,d.slope,0,1,0,0)
  oval(g,0,82,w*.43,16,'#36193734')
  if (ice) {
    poly(g,'#285f97',l,8,l+w,8,l+w-58,78,100,119,-99,104,l+61,90)
    poly(g,'#388cd2',l,8,l+w,8,l+w-43,60,134,87,13,46,-206,69,l+45,40)
    for(let i=0;i<13;i++) {
      const x=l+w*(.04+i*.074), v=18+(i*29)%65
      poly(g,i%2?'#79dcee':'#57b8e3',x-19,14,x+19,14,x+10,v)
    }
    rect(g,l,0,w,21,10,shade(g,0,21,'#faffff','#baf9ff','#5ab6da'))
    for(let i=0;i<7;i++) oval(g,l+w*i/7+w/14,10,21,3,'#ffffff94')
  } else if (factory) {
    rect(g,l,3,w,80,36,shade(g,3,80,'#a85058','#dc766f','#a8315b'))
    for (let i=0;i<10;i++) {
      const x=l+47+i*(w-94)/9
      g.save()
      g.translate(x,46)
      g.rotate(-2.7*Math.cos(s.tick/60*1.3))
      oval(g,0,0,29,29,'#7b3655')
      oval(g,0,-3,28,28,'#eb9b4e')
      oval(g,0,-4,24,24,i%2?'#f98da6':'#7de2cb')
      oval(g,0,-4,10,10,'#864356')
      for(let j=0;j<7;j++) {
        g.rotate(Math.PI/3.5)
        stroke(g,'#fff2a7',3,15,-5,19,-1)
      }
      g.restore()
    }
    rect(g,l-3,0,w+6,14,7,'#453254')
    for(let x=l+12+Math.round(10*(1-Math.cos(s.tick/60*1.3)));x<l+w-14;x+=23) rect(g,x,3,11,6,3,'#ffe290')
  } else if (cloud) {
    for(let i=0;i<11;i++) {
      const y=31+17*Math.sin(i*5+t*2)
      oval(g,l+33+i*(w-66)/10,y,67,42,shade(g,y-42,84,'#fff6d4','#ffcfbf','#eb929f'))
    }
    rect(g,l,0,w,25,12,shade(g,0,25,'#fff9d7','#ffb1ad'))
    for(const sign of [-1,1]) {
      const x=sign*310
      rect(g,x-70,-1,140,24,9,shade(g,0,24,'#fee65c','#ff8038','#ec4055'))
      for(let i=0;i<3;i++){
        const tx=x-38+i*38
        poly(g,'#fffdf1',tx-9,12,tx,3,tx+9,12,tx+9,17,tx,9,tx-9,17)
      }
    }
  } else {
    poly(g,'#532c3d',l,3,l+w,3,l+w-51,74,l+w-120,98,l+112,98,l+41,78)
    poly(g,'#a54d40',l,8,l+w,8,l+w-44,60,l+w-92,78,l+99,78,l+44,63)
    poly(g,'#dc8950',l,8,l+w,8,l+w-43,52,l+43,52)
    for(let i=-2;i<=2;i++) {
      const x=i*110
      oval(g,x,42,21,21,'#68373b')
      oval(g,x,40,19,19,'#ffce78')
      oval(g,x,40,14,14,shade(g,27,27,'#1a4455','#47989f'))
      oval(g,x-5,34,6,4,'#c0e3cebc')
    }
    rect(g,l-7,-1,w+14,20,9,shade(g,0,20,'#ffeab2','#e8a155','#77332f'))
    for(let i=0;i<9;i++) stroke(g,'#b56737',3,l+48+i*86,2,l+44+i*86,12)
    for(let i=0;i<6;i++) oval(g,Math.cos(i*3.5+t)*47+(i*146)-355,91+Math.cos(t+i)*4,52,4,'#f5ffdeaa')
  }
  for(const sign of [-1,1]) {
    rect(g,sign*w/2-18,-2,36,10,5,'#fff1d0')
    for(let i=0;i<3;i++) stroke(g,'#ee5d49',4,sign*w/2-10+i*10,1,sign*w/2-14+i*10,5)
  }
  g.restore()
}

function gummy(g,p,i,s,env) {
  const {avatars,mine,t,quiet}=env
  const me=i===mine, grab=s.grab===1-i, holder=s.grab===i
  const win=s.winner===(i?'guest':'host')
  const dark=i?'#a32955':'#074076', c=i?'#ff6695':'#3ebff1', rim=i?'#ffc4df':'#b9fbff'
  const bounce=quiet ? 0 : 1.3*Math.sin(t*5+i)
  const x=clamp(p.x,10,950), y=Math.min(p.y,470)
  g.save()
  g.translate(x,y)
  if (p.swing && !quiet) {
    for(let j=0;j<3;j++) stroke(g,rim,5,-p.face*41,-19-j*14,-p.face*(75+j*24),-24-j*13)
  }
  g.translate(0,-40)
  g.rotate(grab ? -.7*p.face : p.lock ? p.face*.45 : p.vx/2700)
  const tension=holder?charge(s.carry):0
  const rebound=p.lock ? Math.sin((19-p.lock)*.53)*.14*p.lock/19 : 0
  const k=quiet ? 1 : clamp(p.squash + bounce*.022 + rebound - tension*.16,.66,1.28)
  if(!quiet) g.translate(0,40*(1-k))
  g.scale(1/k,k)
  if (!grab) {
    for(const sign of [-1,1]) {
      oval(g,sign*18,33,17,9,dark)
      oval(g,sign*18,31,17,9,c)
    }
  }
  for (const sign of [-1,1]) {
    const dx=holder ? 34 : p.swing ? 50 : 44
    const y=holder ? -39 : grab ? 8+15*Math.sin(t*18) : p.swing ? -9 : 6
    oval(g,sign*dx,y+3,13,14,dark)
    oval(g,sign*dx,y,13,14,c)
    oval(g,sign*dx-3,y-6,5,3,rim)
  }
  const gloss=g.createRadialGradient(-14,-27,8,0,0,56)
  gloss.addColorStop(0,rim)
  gloss.addColorStop(.67,c)
  gloss.addColorStop(1,dark)
  rect(g,-45,-43,90,81,31,dark)
  rect(g,-43,-43,86,77,29,gloss)
  oval(g,0,-5,35,35,'#fff7da83')
  const motion=win ? 'celebrate' : p.lock ? 'hit' : holder ? 'pull' : !p.grounded ? 'jump' : Math.abs(p.vx)>100 ? 'run' : 'idle'
  drawBuddy(g,avatars[i],0,25,64,{t:t*1000,face:p.face,motion,squash:1})
  oval(g,-22,-34,11,4,'#ffffffe6')
  oval(g,-34,-22,4,6,'#ffffffa5')
  stroke(g,'#fff7e697',3,13,28,28,26,34,16)
  g.restore()
  if (holder && !s.pause) {
    const cx=clamp(x,80,880),cy=y+20
    rect(g,cx-65,cy-10,130,20,10,'#263145')
    rect(g,cx-60,cy-5,10+110*tension,10,5,tension<1?'#ffce53':'#b7ff9d')
    for(let j=0;j<3;j++) stroke(g,'#34304a',3,cx-30+j*30,cy-6,cx-30+j*30,cy+6)
    if(tension>=1) star(g,cx+58,cy,quiet?13:14+3*Math.sin(t*18),'#fffeca')
  }
  if (grab || p.lock) for(let j=0;j<3;j++) star(g,x+Math.sin(t*6+j*2.1)*36,y-102+Math.cos(t*6+j*2.1)*6,9,'#ffdd5b')
  if (!s.pause && !holder) marker(g,x,y-(grab||p.lock?145:115),me,rim)
  if (p.cooldown && p.grounded && me && !holder && !s.pause) {
    rect(g,x-27,y+9,54,6,3,dark)
    const w=54*(1-p.cooldown/36)
    if (w>6) rect(g,x-27,y+9,w,6,3,'#ffffef')
  }
}

export function createView(canvas,ctx,initial) {
  return makeView(canvas,ctx,initial,(g,s,env)=>{
    const d=deck(s)
    platform(g,s,d,env.t)
    for(const p of s.players) if (p.x>=d.edge && p.x<=960-d.edge) {
      const y=d.floor(p.x)
      oval(g,p.x,y,clamp(46-(y-p.y)*.11,16,46),7,'#29173163')
    }
    s.players.forEach((p,i)=>gummy(g,p,i,s,env))
  })
}
