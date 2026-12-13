import {FLOOR,forecast,NET,R} from './logic.js'
import {makeView,oval,stroke,star,shade,rect,text,marker} from '../jelly/scenery.js'
import {clamp} from '../jelly/common.js'

const PI=Math.PI
const berry='#e74661', blue='#0774a5'
function net(g) {
  oval(g,486,FLOOR+5,45,7,'#6c382f39')
  for (let i=0;i<9;i++) stroke(g,'#563440b5',2,467,NET+9+i*15,493,NET+9+i*15)
  for (let i=0;i<3;i++) stroke(g,'#fff2ce',2,468+i*12,NET,468+i*12,FLOOR)
  rect(g,475,NET-5,10,FLOOR-NET+12,4,shade(g,NET,130,'#ffecb9','#f9ae55','#e07142'))
  rect(g,461,NET-8,38,15,6,'#fff5d9')
  rect(g,466,FLOOR-10,28,18,7,'#af5540')
  for (let i=0;i<4;i++) stroke(g,'#bd6442',5,478,NET+16+32*i,482,NET+18+32*i)
}

// 海獭的脚掌、尾巴和前爪独立随速度、起跳与挥拍摆动。
function otter(g,p,i,env,win,b) {
  const {mine,t,quiet}=env
  const c=i?berry:blue
  const fur=i?'#9c5838':'#805037', dark='#4e2b25', tip='#fcd3a3'
  const running=p.grounded&&Math.abs(p.vx)>40
  const gait=running ? Math.sin(t*17) : 0
  const swing=Math.sin(PI*p.swing/21)
  const dive=!p.grounded, wait=Math.sin(t*4+i)
  oval(g,p.x,FLOOR+3,47-(FLOOR-p.y)*.13,8,'#562c4142')
  g.save()
  g.translate(p.x,p.y)
  g.scale(p.face,1)
  g.rotate(gait*.06+swing*.19)
  if (!quiet) g.scale(1/p.squash,p.squash)
  stroke(g,dark,20,-11,-27,-40,3,-62,-20+wait*7)
  stroke(g,fur,14,-11,-28,-40,2,-62,-22+wait*7)
  for(const sign of [-1,1]) {
    oval(g,sign*(15+gait*8),-6-(dive?3:gait*sign*4),17,8,dark)
  }
  g.translate(0,-24+wait*1.3)
  oval(g,0,0,30,28,dark)
  oval(g,0,-2,28,26,fur)
  oval(g,4,-1,19,22,tip)
  for(const sign of [-1,1]){
    g.save()
    g.translate(24*sign,-8)
    g.rotate(sign*(win?2.7:gait*.53+.63+(dive?.76:0))+swing*(sign===1?1.88:-.81))
    rect(g,-10,-6,20,36,10,dark)
    rect(g,-8,-6,16,31,8,fur)
    oval(g,0,24,11,10,tip)
    g.restore()
  }
  rect(g,-26,-20,54,13,5,c)
  g.translate(2,-40)
  for (const sign of [-1,1]) {
    oval(g,sign*30,-17,13,13,dark)
    oval(g,sign*30,-17,9,9,'#dea17b')
  }
  oval(g,0,-1,40,35,dark)
  oval(g,0,-2,38,32,shade(g,-34,63,'#bf855c',fur))
  oval(g,3,9,32,19,tip)
  for (const sign of [-1,1]) {
    const x=sign*16+5
    if (win || Math.sin(t*2.5+i)>.994) stroke(g,dark,4,x-4,-3,x,-11,x+4,-3)
    else {
      oval(g,x,-5,5,7,'#301c1c')
      oval(g,x+1,-7,1.8,2,'#fffad9')
    }
    oval(g,sign*23+3,5,6,3,'#ec8f73')
    for(let j=0;j<2;j++) stroke(g,dark,1.6,sign*17+5,10+j*3,sign*38+5,9+j*8)
  }
  oval(g,6,5,7,5,dark)
  stroke(g,dark,2.4,-2,13,6,20,13,12)
  stroke(g,c,11,-36,-15,0,-24,37,-15)
  stroke(g,'#fff8dc',2,-34,-17,0,-26,35,-17)
  star(g,-22,-18,8,'#ffd263')
  g.restore()
  if (swing) {
    g.beginPath()
    g.arc(p.x,p.y-52,76,PI*(i?.86:-.77),PI*(i?1.68:.07))
    g.lineWidth=7*swing
    g.strokeStyle='#fff9b8bf'
    g.stroke()
  }
  // 发球和接球瞬间让玩家标记避开排球。
  const offset=Math.abs(p.x-b.x)<53 && Math.abs(p.y-132-b.y)<60 ? 59*(p.x<480?1:-1) : 0
  marker(g,p.x+offset,p.y-132,mine===i,i?'#ff7990':'#68dcff')
}

function ball(g,b) {
  g.save()
  g.translate(b.x,b.y)
  g.rotate(b.angle)
  oval(g,0,0,R+2,R+2,'#66432f')
  oval(g,0,0,R,R,'#fff8d7')
  for(let i=0;i<3;i++){
    g.rotate(2*PI/3)
    g.beginPath()
    g.moveTo(0,0)
    g.quadraticCurveTo(-16,-13,-6,-22)
    g.arc(0,0,R,-1.83,-1.03)
    g.quadraticCurveTo(-2,-13,0,0)
    g.fillStyle=[berry,'#0586b3','#f0aa28'][i]
    g.fill()
  }
  g.rotate(-b.angle)
  const glint=g.createRadialGradient(-7,-10,0,-3,-4,R+5)
  glint.addColorStop(0,'#ffffffc8')
  glint.addColorStop(.49,'#ffffff00')
  glint.addColorStop(1,'#71232670')
  oval(g,0,0,R,R,glint)
  g.restore()
}

export function createView(canvas,ctx,initial) {
  const trail=[]
  return makeView(canvas,ctx,initial,(g,s,env)=>{
    const b=s.ball
    if (!s.ready && !s.pause) {
      const x=forecast(b)
      oval(g,x,FLOOR,30,8,'#f978584a')
      if(!env.quiet) {
        const t=(env.t*1.8)%1
        g.beginPath()
        g.ellipse(x,FLOOR,27+t*35,8+t*8,0,0,PI*2)
        g.strokeStyle='rgba(255,246,156,'+(.92*(1-t))+')'
        g.lineWidth=4
        g.stroke()
      }
      g.strokeStyle='#fff8b5'
      g.lineWidth=4
      g.beginPath()
      g.ellipse(x,FLOOR,26+Math.sin(env.t*7)*6,8,0,0,PI*2)
      g.stroke()
    }
    if (s.pause && !env.quiet && env.scoreHit) {
      const a=env.age
      g.save()
      g.globalAlpha=1-a
      for (let j=0;j<3;j++) {
        const radius=22+Math.max(0,a*143-j*26)
        g.beginPath()
        g.ellipse(b.x,FLOOR,radius,radius*.27,0,0,PI*2)
        g.lineWidth=6-j
        g.strokeStyle=['#fffad3','#ffcd5d','#ffffff'][j]
        g.stroke()
      }
      for (const k of [-1,1]) {
        for (let i=0;i<4;i++) {
          star(g,b.x+k*(18+a*(65+17*i)),FLOOR-28-a*(276-i*31)+292*a*a,8-i,'#fff6aa')
        }
      }
      g.restore()
    }
    net(g)
    if (s.power) {
      const c=['','#ff995e','#ff5a94','#59e3de'][s.power]
      oval(g,480,112,32,32,'#ffe99575')
      star(g,480,112,31+Math.sin(env.t*6)*3,c)
      text(g,['','快','坠','慢'][s.power],480,113,'#fffbe7',20)
    }
    s.players.forEach((p,i)=>otter(g,p,i,env,s.winner===(i?'guest':'host'),b))
    if (!env.quiet && !s.ready && !s.pause) {
      const now=env.t*1000
      const fire=Math.abs(b.vx)>=810 && Math.abs(b.spin)>=16
      const length=fire ? 190 : 105
      if (!trail.length || now-trail[trail.length-1][2]>12) trail.push([b.x,b.y,now])
      while (trail.length && now-trail[0][2]>length) trail.shift()
      if(fire) {
        for(let j=1;j<trail.length;j++){
          const [x,y]=trail[j], [px,py]=trail[j-1]
          const k=j/trail.length
          g.globalAlpha=.4+.58*k
          stroke(g,'#ff6a36',35*k,px,py,x,y)
          stroke(g,'#fff5a6',19*k,px,py,x,y)
        }
        g.globalAlpha=.76
        oval(g,b.x,b.y,31,31,'#ffbb44')
      }
      for(const [x,y,at] of trail) {
        const k=1-(now-at)/length
        g.globalAlpha=.38*k
        oval(g,x,y,18*k,18*k,Math.abs(b.vx)>630?'#ffdd47':'#ffffff')
      }
      g.globalAlpha=1
    } else trail.length=0
    oval(g,b.x,FLOOR+3,clamp(25-(FLOOR-b.y)*.05,8,22),5,'#803a2e52')
    ball(g,b)
    if (s.rally>=3 && !s.pause) {
      rect(g,393,394,174,45,20,'#533344a8')
      text(g,'来回 × '+s.rally,480,415,'#ffedb1',23)
    }
  })
}
