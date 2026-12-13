import {box,oval,path,letter,grad,scene,spark} from './ink.js'
import {drawBuddy} from '../../core/townkit.js'
import {MENUS,stepFor,HEAT_TIME,PERSONAL,TARGET} from './logic.js'
import {el} from '../../core/ui.js'

const tones=['#d6553c','#196861','#aa507a']
const wood='#6d3528'
export function food(g,v,id,x,y,size) {
  g.save()
  g.translate(x,y)
  g.scale(size/54,size/54)
  oval(g,0,18,23,6,'#683e2233')
  if (v===0 && id===0) {
    oval(g,0,2,24,16,'#8e4330',wood,2)
    oval(g,0,-2,24,15,'#d67550',wood,2)
    for (let j=-2;j<=2;j++) path(g,null,'#934323',3,7*j-4,-11,7*j+4,7)
  } else if (v===0 && id===2) {
    path(g,'#faa054',wood,2,-9,0,-26,-14,-25,15,-9,0)
    oval(g,3,0,21,14,'#fb944f',wood,2)
    for(let j=-1;j<=1;j++) path(g,null,'#ffcc8f',3,8*j-4,-9,8*j+1,0,8*j-4,9)
    oval(g,14,-4,3,3,wood)
  } else if (v===0 && id===3) {
    for(let i=0;i<5;i++) {
      g.rotate(Math.PI*2/5)
      oval(g,0,-9,14,15,'#92c54e','#347648',2)
    }
    path(g,null,'#e4ef88',3,-3,-13,0,18,9,-7)
  } else if (v===1 && id===0) {
    path(g,'#db5343',wood,2,-2,6,18,5,24,21,-2,12)
    for(let j=0;j<6;j++) {
      const a=.91*Math.PI+j*.53
      oval(g,13*Math.sin(a),13*Math.cos(a),10,9,'#ffa977','#c65330',2)
    }
    path(g,null,'#ffeed0',4,-12,-10,-15,-1)
  } else if (v===1 && (id===1 || id===3)) {
    const seed=id===3
    oval(g,0,0,seed?18:23,seed?24:21,'#cdeb81','#3e7940',5)
    if (seed) oval(g,0,6,10,10,'#a65f35',wood,2)
    else for(let i=0;i<6;i++) {g.rotate(Math.PI/3);oval(g,0,-10,3,6,'#fff7c1')}
  } else if (v===1 && id===2 || v===2 && id===2) {
    g.rotate(-.36)
    box(g,-21,-15,42,30,6,'#965132',wood,3)
    for(let i=-1;i<=1;i++) for(let j=0;j<2;j++) {
      box(g,i*13-5,j*13-12,10,10,2,v===1?'#d3914f':'#a5634a',wood,1)
    }
  } else if (v===2 && id===0) {
    box(g,-15,-9,30,31,7,'#fff9dd','#53768a',2)
    box(g,-9,-18,18,10,2,'#fefaee','#53768a',2)
    box(g,-12,-23,24,7,2,'#64bdd4','#53768a',2)
    box(g,-14,-2,28,15,2,'#64bdd4')
    spark(g,0,6,7,'#fff9dd')
  } else {
    oval(g,0,2,20,21,id===3?'#ffb842':'#ee5537','#983527',2)
    if (v===2 && id===1) {
      for(let i=-2;i<=2;i++) oval(g,i*6,Math.abs(i)*4+2,1.4,2.8,'#ffedb2')
    }
    oval(g,-9,-4,3,6,'#fff9c9aa')
    path(g,'#50935f','#346539',1,-16,-13,0,-17,12,-23,8,-17,19,-13,1,-11,-16,-13)
  }
  g.restore()
}

function meal(g,v,x,y) {
  g.save()
  g.translate(x,y)
  oval(g,0,20,48,13,'#fbf7d6','#907558',2)
  oval(g,0,20,38,8,'#bee4d5')
  if (v===0) {
    box(g,-30,6,60,15,6,'#ef9241',wood,2)
    box(g,-34,0,68,12,6,wood)
    box(g,-35,-7,70,10,6,'#88b447')
    oval(g,0,-12,32,16,'#f8ae50',wood,2)
    for(let i=0;i<7;i++) oval(g,8*i-24,-19+7*(i%3),2.5,1.5,'#ffefa4')
  } else if(v===1) {
    for(let i=-1;i<=1;i++) {
      box(g,i*25-12,-7,24,26,6,'#164537')
      oval(g,i*25,-6,12,10,'#fff3de','#13433d',2)
      oval(g,i*25,-6,7,5,'#f7784d')
    }
  } else {
    box(g,-27,-9,54,28,5,'#ff9f8d',wood,2)
    box(g,-26,3,52,7,2,'#fceeb4')
    oval(g,0,-9,28,9,'#fff8e9')
    food(g,2,1,0,-22,26)
  }
  g.restore()
}
function kitchen(g,h,v) {
  const top=h*.68
  const color=tones[v]
  box(g,0,0,600,top,0,grad(g,0,top,'#52aed8','#fff0bf','#f8d491'))
  for(let i=0;i<12;i++) {
    const x=i*53
    oval(g,x,top*(.33+Math.sin(i*2)*.09),50,18,'#fff6de9b')
  }
  oval(g,415,top*.36,32,32,'#ffe798')
  for(let i=0;i<4;i++) {
    const x=i*192
    const hill=top*(.49-.08*(i%2))
    path(g,grad(g,hill,top*.64,'#699d9b','#437e7c'),null,0,x-128,top*.65,x-72,hill+22,x-32,hill+25,x+15,hill,x+62,hill+20,x+130,top*.62)
    path(g,'#415f704d',null,0,x-32,hill+25,x+15,hill,x+26,hill+18,x+43,hill+15,x+78,hill+54)
    for(let k=0;k<5;k++) {
      const a=x-40+k*13, y=top*.60
      box(g,a,y-9,11,11,1,k%2?'#f9d88c':'#fff4df')
      path(g,k%2?'#b94d36':'#cb7448',null,0,a-1,y-9,a+5,y-16,a+13,y-9)
      box(g,a+4,y-7,3,6,0,'#38524f')
    }
  }
  box(g,0,top*.60,600,top*.4,0,grad(g,top*.60,top,'#43aaac','#c8f4db'))
  for (let i=0;i<72;i++) box(g,i*29%600,top*(.61+(i*11%25)/100),12+i%19,2,1,'#fff8de9c')
  path(g,'#fff7cd36',null,0,109,0,200,0,111,top,14,top)
  path(g,'#fff7cd2a',null,0,350,0,381,0,312,top,270,top)
  for (const x of [10,284,566]) {
    box(g,x,0,24,top,2,'#ae602e',wood,3)
    box(g,x+5,0,4,top,0,'#e29448')
  }
  box(g,0,top*.8,600,16,1,'#be6d34',wood,3)
  for(const x of [0,480]) {
    box(g,x,top*.25,120,top*.55,3,'#86492d',wood,3)
    for(let i=0;i<4;i++) {
      const y=top*(i<2?.39:.66)
      const a=x+8+i%2*55
      box(g,a,y,42,top*.11,5,['#f8d467','#f19b6c','#adcf90','#ecb3ac'][i],wood,2)
      box(g,a-2,y-6,46,8,4,'#db884a',wood,1)
      oval(g,a+20,y+top*.055,9,7,'#fff7d9')
    }
    box(g,x,top*.51,120,top*.05,3,'#e9a455',wood,3)
  }
  const counter=top-7
  box(g,0,counter,600,h-counter,0,grad(g,counter,h,'#ffd68f','#ca8049'))
  for (let i=0;i<5;i++) {
    path(g,null,'#b058364f',3,0,counter+i*(h-counter)/5,600,counter+i*(h-counter)/5)
    path(g,null,'#ffecad77',1.5,0,counter+3+i*(h-counter)/5,600,counter+3+i*(h-counter)/5)
  }
  for(let i=0;i<2800;i++) {
    const x=600*((i*71.413)%59)/59, y=top*((i*44.237)%53)/53
    box(g,x,y,1+i%9,1,.25,i%3?'#fbfad717':'#6a4c3e0d')
  }
  for(let i=0;i<10;i++) {
    const c=i%2?grad(g,0,h*.085,'#fffbea','#ffe9b7'):grad(g,0,h*.085,color,['#ea7344','#358379','#c56691'][v])
    const mid=i*60+30
    oval(g,mid,h*.077+10,30,15,'#522f2933')
    oval(g,mid,h*.077,30,15,c)
    box(g,i*60,0,60,h*.077,0,c)
  }
  box(g,196,9,208,51,16,wood,'#ffd477',3)
  letter(g,300,35,['海风汉堡店','汐见寿司屋','草莓甜品铺'][v],26)
  for (const x of [44,553]) {
    path(g,null,wood,4,x,0,x,h*.15)
    oval(g,x,h*.16,13,15,'#fff2a6')
    path(g,color,wood,2,x-22,h*.16,x-8,h*.16-14,x+8,h*.16-14,x+22,h*.16)
  }
}

function steam(g,x,y,t,iced) {
  for(let k=-1;k<=1;k++) {
    const wave=t*.004+k*1.7
    const flow=g.createLinearGradient(0,y,0,y-58)
    flow.addColorStop(0,iced?'#a5e9fe':'#fff8c8')
    flow.addColorStop(.45,'#fffef3cb')
    flow.addColorStop(1,'#fffff000')
    const a=x+k*17
    g.beginPath()
    g.moveTo(a,y)
    for(let j=1;j<=12;j++)g.lineTo(a+Math.sin(wave+j*.48)*(5+j*.42),y-5*j)
    g.lineWidth=5
    g.strokeStyle=flow
    g.stroke()
    if(iced)spark(g,a,y-29-9*Math.sin(wave),4,'#e9fbff')
  }
}
export function kitchenView(canvas,ctx) {
  const surface=scene(canvas,kitchen)
  const avatars=['🦊','🐙']
  function update() {
    for(const p of ctx.session.players()) if(p.online) avatars[p.isHost?0:1]=p.avatar
  }
  update()
  return {destroy:surface.destroy,update,
    draw(s,now,lane,age) {
      const v=s.variant, palette=tones[v]
      const f=surface.frame(v)
      if(!f) return
      const {g,h,light}=f
      const t=ctx.fx.reduced?0:now%120000
      if (t && !light) for(let i=0;i<8;i++) {
        const k=i*2.38+t*.002
        spark(g,139+i*45+3*Math.sin(k),h*(.425+.088*(i%4)/3),2+Math.sin(k)*2,'#fffbe3')
      }
      if (h>390) {
        for(const x of [67,533]) {
          for(let j=-1;j<=1;j++){
            const leaf=x+j*19+2*Math.sin(t*.002+j)
            path(g,null,'#467442',3,x,h*.17,leaf,h*.13)
            oval(g,leaf,h*.13,9,13,j>0?'#80a843':'#42855b')
          }
          path(g,palette,wood,2,x-20,h*.17-11,x+20,h*.17-11,x+14,h*.17+8,x-14,h*.17+8,x-20,h*.17-11)
        }
      }
      const customerSize=Math.min(h*.29,120)
      for(let i=0;i<2;i++) {
        const x=150+300*i
        const o=s.lanes[i]
        const active=i===lane
        const step=stepFor(o)
        const y=h*.68
        const selected=active?'#ffc73d':'#ad6243'
        const cooking=o.phase==='hot', serving=s.event?.i===i && s.event?.op==='serve' && age<950
        const bob=Math.sin(t*.003+i*2)*3
        drawBuddy(g,avatars[i],x,y+10+bob,Math.min(h*.415,204),{t,face:i?-1:1,motion:serving?'celebrate':cooking?'pull':'idle'})
        // 顾客坐在窗口两侧，耐心值低时皱眉，出餐时微笑。
        const cx=i?548:52, cy=y-customerSize*.24
        const anxious=o.due-now<8500
        const fur=['#f0b465','#dda07f','#e2bc83','#f9f0d6'][o.id%4]
        for(const a of [-1,1]) oval(g,cx+a*23,cy-22,10,11,fur,wood,2)
        oval(g,cx,cy,34,30,fur,wood,2)
        for(const a of [-1,1]) {
          oval(g,cx+a*13,cy-4,3,4,wood)
          oval(g,cx+a*20,cy+6,5,3,'#ef8866')
        }
        path(g,null,wood,2,cx-6,cy+9,cx,cy+(anxious?6:13),cx+6,cy+9)
        if (anxious || serving) letter(g,cx,cy-44,serving?'♥':'!',25,serving?'#b41642':'#9a361a')
        box(g,x-138,y,276,h*.3,14,'#87482b',selected,5)
        box(g,x-135,y+3,270,h*.3-9,11,grad(g,y,y+h*.23,'#fff1c3','#efc47a'),wood,2)
        const mid=y+h*.148
        for(let k=0;k<5;k++) box(g,x-113,mid+(k-2)*.048*h,226,1,0,'#aa5b2a33')
        if (h>530) {
          for(let k=0;k<2;k++) {
            const a=x+(k?117:-117)
            path(g,null,'#fffbdd',5,a,mid-28,a,mid+32)
            if(k) box(g,a-5,mid-33,9,35,4,'#ffffec','#d7c497',1)
            else for(let j=-1;j<=1;j++) path(g,null,'#fffbdd',3,a+5*j,mid-31,a+5*j,mid-16,a,mid-11)
          }
        }
        oval(g,x-54,mid+10,54,24,'#ad743d')
        oval(g,x-54,mid+5,54,24,'#fff8d2','#e5a870',3)
        oval(g,x-54,mid+3,41,16,'#e5ecce')
        if(step==='serve') meal(g,v,x-54,mid-11)
        else if(o.plate.length) food(g,v,o.plate[0],x-54,mid,38)
        else letter(g,x-54,mid+5,i?'乙':'甲',22,'#875532')
        if (o.phase==='cut'||cooking||o.until) {
          path(g,null,wood,12,x+66,mid,x+113,mid-18)
          oval(g,x+52,mid,49,30,'#211e22','#f9efdf',3)
          oval(g,x+52,mid-3,43,24,v===2?'#3999ba':'#61453a',cooking?'#ff9e39':'#9fa9a0',3)
        } else box(g,x+8,mid-29,91,61,12,'#eaa05e','#ae6035',2)
        const slicing=t && age<460 && s.event?.i===i && s.event?.op==='prep'
        if(o.item>=0) {
          food(g,v,o.item,x+52,mid+(cooking?Math.sin(t*.017)*2:0),55)
          if(slicing) {
            const a=x+52-18*Math.cos(age/95),b=mid-10-Math.abs(Math.sin(age*.02))*28
            box(g,a-14,b,40,13,4,'#eef4ec','#806750',1)
            box(g,a+26,b,22,7,3,wood)
          }
        }
        if(cooking) {
          const p=Math.min(1,1-(o.until-now)/HEAT_TIME)
          box(g,x+9,mid+29,90,7,3,'#53342b')
          box(g,x+9,mid+29,Math.max(2,p*90),7,3,'#ffd640')
          if(!light && t) steam(g,x+52,mid-20,t,v===2)
          if(!light && t) for(let k=0;k<4;k++) {
            const phase=(t*.001+k/7)%1
            g.globalAlpha=1-phase
            oval(g,x+52+Math.sin(k*4+phase*4)*25,mid-20-phase*50,3+phase*5,4+phase*6,'#fff8e3')
            oval(g,x+52+Math.cos(k*2)*30,mid+Math.sin(t*.008+k)*18,2+phase*3,2+phase*3,null,'#fff498',2)
            g.globalAlpha=1
          }
        }
        if(step==='serve' || step==='plate') spark(g,x+99,mid-22,9+Math.sin(t*.009)*3,'#fffbea')
        if(step==='plate' && o.until) {
          const urgency=o.until-now<2200
          oval(g,x+52,mid,52+Math.sin(t*.01)*2,33,null,urgency?'#f04532':'#fff8b3',4)
        }
        if(s.event?.i===i && age<1050) {
          const e=s.event
          const msg={ding:v===2?'冰好啦，装盘':'出锅啦，装盘',wrong:'看订单取材',late:'客人离开了',burn:v===2?'融化了':'烤焦了',serve:'+'+e.points+' 贝',plate:'已装盘',prep:'加工好啦'}[e.op]
          if(msg) {
            const offset=t?Math.min(age/32,30):10
            const mint=e.op==='serve'||e.op==='ding'
            box(g,x-65,y-33-offset,130,33,14,mint?'#18614e':palette)
            letter(g,x,y-16-offset,msg,18)
            if(serving && s.streak>=2) {
              const bonus=Math.min(40,(s.streak-1)*5)
              box(g,x-88,y-65-offset,176,32,12,'#ffdf73',wood,2)
              letter(g,x,y-49-offset,'连单 ×'+s.streak+'  奖励 +'+bonus,18,wood)
            }
          }
        }
      }
    }
  }
}

export function receipt(s) {
  const result=el('article',{class:'cafe-receipt'})
  result.append(el('b',null,'海风小镇 · '+MENUS[s.variant].name),el('p',null,'今日营业小票'))
  s.served.forEach((n,i)=>{if(n) result.append(el('div',null,MENUS[s.variant].dishes[i],el('b',null,'× '+n)))})
  const count=s.score.host+s.score.guest
  result.append(el('div',null,'已送达',el('b',null,count+' 单')))
  if(s.solo) result.append(el('div',null,'你参与完成',el('b',null,s.contributed+' / '+PERSONAL+' 单')))
  result.append(el('div',null,'最高连单',el('b',null,String(s.best))),el('div',null,'错拿 / 超时 / 损耗',
    el('b',null,[s.wrong,s.lost,s.burns].join(' / '))),
    el('div',null,'菜金与速度奖励',el('b',null,(s.income-s.tips)+' 贝币')),
    el('div',{class:'cafe-bonus'},'连单奖励',el('b',null,'+'+s.tips+' 贝币')),
    el('div',{class:'cafe-subtotal'},'合计 · 目标 '+TARGET,el('strong',null,s.income+' 贝币')))
  return result
}
