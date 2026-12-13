// 每一关有三个连续的检查区。物理世界固定为 960 × 480，坐标为角色脚底。
export const DT = 1 / 60
export const NAMES = ['晨光海岸','风车森林','珊瑚洞穴','沉船遗迹','星光瀑布','灯塔之巅']
export const clamp = (x,a,b) => Math.min(b,Math.max(a,x))
const levels = [
  // 橙色高台、台面高度、青色机关、贝壳高度、地形
  [[268,235,365,196,'plate'],[354,218,224,170,'spring'],[178,209,375,148,'float']],
  [[336,150,225,113,'wind'],[230,133,350,116,'wind'],[368,106,222,78,'wind']],
  [[200,209,332,172,'pool'],[337,196,232,151,'pool'],[250,187,366,120,'pool']],
  [[185,223,371,162,'crate'],[327,204,350,122,'crate'],[249,185,395,110,'crate']],
  [[308,179,356,131,'lift'],[360,164,292,76,'lift'],[233,139,368,65,'lift']],
  [[298,174,345,144,'pool'],[335,135,380,80,'wind'],[355,158,390,89,'lens']]
]

export function coast(level,zone) {
  const [fox,y,otter,shell,kind] = levels[level][zone]
  const pool = kind === 'pool'
  const wind = kind === 'wind'
  const crate = kind === 'crate' || kind === 'lens'
  const moving = kind === 'lift' || kind === 'lens'
  return {fox,y,otter,shell,kind,pool,wind,crate,moving,beach:430,shore:690,
    targets:[{x:fox,y},{x:otter,y:pool?399:336}],shellX:zone===1?fox+34:548}
}

const spawn = i => ({x:55+i*66,y:336,vx:0,vy:0,face:1,ground:true,hold:false,coyote:4,queued:0,fall:0,swim:false,pull:false})
export function createJourney(level=0,zone=0,stats) {
  const valid=Number.isInteger(level)&&!!levels[level]
  const checkpoint=valid && (zone===1||zone===2) ? zone : 0
  // 贝壳藏在第二段。只有成功跨入第三段的检查点可以携带它。
  const shells=checkpoint===2 && stats?.shells===1 ? 1 : 0
  const saves=checkpoint && Number.isSafeInteger(stats?.saves) && stats.saves>0 ? stats.saves : 0
  return {level:valid?level:0,zone:checkpoint,
    tick:0,people:[spawn(0),spawn(1)],lit:[false,false],open:0,box:182,found:!!shells,shells,
    saves,fade:0,win:false}
}

export function padBits(keys) {
  return +!!keys.left | (+!!keys.right << 1) | (+!!keys.jump << 2) | (+!!keys.action << 3)
}
export function validInput(data,start,zone,seq) {
  return data?.r === start && data.z === zone && Number.isSafeInteger(data.n) &&
    data.n>seq && Number.isInteger(data.k) && data.k>=0 && data.k<16
}

export function terrain(s,c=coast(s.level,s.zone)) {
  const phase=s.tick*DT
  const pieces=[{x:0,w:430,y:336},{x:690,w:270,y:336},{x:c.fox-56,w:112,y:c.y}]
  if(c.pool) {
    pieces[0].w=150
    pieces.push({x:150,w:265,y:399},{x:415,w:15,y:336})
  }
  if(!c.wind && c.y<214) {
    const x=c.fox>275?c.fox-124:c.fox+57
    pieces.push({x,w:72,y:258-(c.moving?Math.sin(phase*1.6)*20:0)})
  }
  if(s.open) {
    // 桥随两人点亮的机关逐渐升起。瀑布段会随水面浮动。
    const gap=(1-s.open/42)*76
    for(let i=0;i<3;i++) {
      if(i===1 && s.level>=4) continue
      const lift=c.moving?Math.sin(phase*2+i)*22:c.kind==='float'?Math.sin(phase*2.5+i)*9:0
      pieces.push({x:428+i*88,w:90,y:336+gap-lift,bridge:true})
    }
  }
  return pieces
}

function move(s,c,i,mask,pieces,events) {
  const p=s.people[i], peer=s.people[1-i]
  if(p.fall>0) {
    if(--p.fall===0) Object.assign(p,spawn(i))
    return
  }
  const dir=(mask&2?1:0)-(mask&1?1:0)
  const jump=!!(mask&4), use=!!(mask&8)
  const target=c.targets[i]
  p.pull=false
  if(use && peer.fall>0) {
    Object.assign(peer,spawn(1-i),{x:clamp(p.x-38,24,934),y:p.y-16,ground:false})
    s.saves++
    events.push(['save',i])
  }
  const water=c.pool && p.x>=150 && p.x<415
  p.swim=water && i===1 && p.y>=321
  if(dir) p.face=dir
  const inWind=s.lit[1] && i===0 && c.wind && Math.abs(p.x-c.fox)<72 && !s.lit[0]
  // 潮池中水獭按住潜水，狐狸借浮木过水。
  if(p.swim && use && !s.lit[1]) {
    p.vy=Math.min(202,p.vy+28)
    p.ground=false
    p.pull=true
  }
  if(jump && !p.hold) p.queued=8
  p.hold=jump
  if(p.ground || p.swim) p.coyote=5
  if(p.queued && p.coyote && !(p.swim&&use)) {
    p.vy=i===0?-548:-487
    p.ground=false
    p.coyote=0
    p.queued=0
    events.push(['jump',i])
  }
  if(p.coyote) p.coyote--
  if(p.queued) p.queued--
  if(inWind && p.y>c.y) {
    p.vy=-338
    p.ground=false
  }
  if(i===0 && !c.wind && (use || c.kind==='spring') && Math.abs(p.x-c.fox)<67 && p.y>c.y && !s.lit[0]) {
    p.vy=c.kind==='spring'?-336:-233
    p.ground=false
    p.pull=true
  }
  // 按住互动时向机关中心靠拢，移动平台与窄屏上仍能精准落脚。
  const assist=!s.lit[i]&&(use||inWind||c.kind==='spring') && Math.abs(p.x-target.x)<65 && !(i===1&&c.crate)
  const speed=(p.swim?154:232)
  p.vx+=(dir*speed-p.vx)*(p.ground ? .47 : .31)
  if(assist) p.vx=clamp((target.x-p.x)*8,-speed,speed)
  p.x=clamp(p.x+p.vx*DT,23,936)
  if(c.crate && !s.lit[1] && i===1 && p.y>=321 && Math.abs(s.box-p.x)<=55) {
    if(use) {
      s.box=clamp(s.box+Math.max(1.45,p.vx*DT),180,c.otter)
      p.pull=true
    }
    p.x=Math.min(p.x,s.box-36)
  }
  if(i===1 && c.crate && s.box>=c.otter-5 && !s.lit[i]) {
    s.lit[i]=true
    events.push(['lit',i])
  }
  const before=p.y,wasGround=p.ground
  p.vy+=1120*DT
  p.y+=p.vy*DT
  p.ground=false
  if(water && (i===0 || !use || s.lit[1]) && p.y>=336 && before<409 && p.vy>=0) {
    p.y=336
    p.ground=true
    p.vy=0
  }
  // 平台为单向碰撞体，移动边缘给足落脚宽容。
  if(p.vy>=0) {
    for(const f of pieces){
      const seam=wasGround && s.open===42 && p.x>410 && p.x<720 && f.y>=300 && before>=300 ? 29 : wasGround?4:1
      if(p.x<f.x-10||p.x>f.x+f.w+10 || before>f.y+seam || p.y<f.y-seam) continue
      p.y=f.y
      p.vy=0
      p.ground=true
    }
  }
  if(!s.lit[i] && !(i===1&&c.crate) && Math.abs(p.x-target.x)<=36 && Math.abs(p.y-target.y)<17 && p.ground &&
    (c.kind!=='lens' || use)) {
    s.lit[i]=true
    events.push(['lit',i])
  }
  if(p.ground&&!wasGround) events.push(['land',i])
  if(s.zone===1 && !s.found && Math.hypot(p.x-c.shellX,p.y-34-c.shell)<41) {
    s.found=true
    s.shells++
    events.push(['shell',i])
  }
  if(p.y>475) {
    p.fall=98
    p.ground=false
    events.push(['splash',i])
  }
}

export function step(s,masks) {
  const events=[]
  if(s.win) return events
  s.tick++
  if(s.fade>0) {
    if(!--s.fade) {
      const {level,zone,shells,saves,tick}=s
      if(zone===2) {
        s.win=true
        events.push(['win'])
      } else {
        Object.assign(s,createJourney(level,zone+1,{shells,saves}),{tick})
        events.push(['checkpoint'])
      }
    }
    return events
  }
  const c=coast(s.level,s.zone),pieces=terrain(s,c)
  for(let i=0;i<2;i++) move(s,c,i,masks[i],pieces,events)
  if(s.lit.every(Boolean)) {
    s.open=Math.min(42,s.open+1)
    if(s.open===1) events.push(['bridge'])
  }
  if(s.open===42 && s.people.every(p=>p.x>=795&&p.ground&&p.y===336)) {
    s.fade=35
    events.push(['meet'])
  }
  return events
}

export function hint(s,i) {
  const c=coast(s.level,s.zone)
  if(s.win||s.fade) return s.zone===2?'我们到家了！':'合力抵达 · 保存进度'
  if(s.people[1-i].fall) return i?'按互动键拉伙伴上岸！':'按攀爬键拉伙伴上岸！'
  if(s.people[i].fall) return '落水啦 · 正在回到岸边'
  if(s.open) return s.people[i].x>=795?'在右岸等伙伴':s.level>=4?'跑上第一块木板，跳过桥心的缺口':'桥升起来了，向右到灯塔会合！'
  if(s.lit[i]) return i?'已点亮，等狐狸登上高台':'已点亮，等水獭启动蓝机关'
  if(i) return c.crate?'走近木箱，按住互动向右推到蓝色机关':c.pool?'走到蓝色水池，按住互动潜水点亮机关':'踩亮蓝色机关，等狐狸爬上高台'
  if(c.wind) return s.lit[1]?'站在风道中央，乘风升到橙色平台':'到风道中央，等水獭启动风车'
  if(c.kind==='lens') return '长按攀爬，登上橙色高台调整镜片'
  return '跳上橙色平台，也可在台下长按攀爬键'
}

// 只发送可见物理量，输入与接收端的平滑误差不进入检查点。
export function snapshot(s,r,ack) {
  const short=n=>Math.round(n*10)/10
  return {r,ack,z:s.zone,n:s.tick,
    p:s.people.map(q=>[short(q.x),short(q.y),short(q.vx),short(q.vy),q.face,+q.ground,q.fall,+q.swim,+q.pull,+q.hold]),
    l:+s.lit[0]+2*s.lit[1],b:short(s.box),o:s.open,h:s.shells,v:s.saves,f:s.fade,w:+s.win}
}
export function receive(s,d,r) {
  if(!d || d.r!==r || !Number.isSafeInteger(d.n) || d.n<=s.tick || !Number.isInteger(d.z) || d.z<s.zone || d.z>2 ||
    !Array.isArray(d.p)|| d.p.length!==2 || !d.p.every(p=>Array.isArray(p)&&p.length===10&&p.every(Number.isFinite)) ||
    ![d.l,d.b,d.o,d.h,d.v,d.f,d.w].every(Number.isFinite)) return false
  s.tick=d.n
  s.zone=d.z
  s.lit=[!!(d.l&1),!!(d.l&2)]
  s.open=clamp(d.o,0,42)
  s.box=clamp(d.b,180,410)
  s.shells=d.h
  s.found=!!s.shells
  s.saves=d.v
  s.fade=d.f
  s.win=!!d.w
  d.p.forEach(([x,y,vx,vy,face,ground,fall,swim,pull,hold],i)=>
    Object.assign(s.people[i],{x,y,vx,vy,face,ground:!!ground,fall,swim:!!swim,pull:!!pull,hold:!!hold}))
  return true
}
