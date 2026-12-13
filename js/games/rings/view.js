import {el} from '../../core/ui.js'
import {fitCanvas} from '../../core/gamekit.js'
import {courseFor, landing, roleAt, recapRounds} from './logic.js'
import {drawCourse, drawTarget} from './course-art.js'

export const FLIGHT_MS = 420
export const REPLAY_MS = 840

// 以每次房主确认的落点为终点。屏幕朝上是正 y 方向，离地高度单独计算。
export function ringPose(shot, age, reduced = false) {
  if (reduced) return {x: shot.x, y: shot.y, lift: 0, spin: 0}
  const t = Math.max(0, Math.min(1, age / FLIGHT_MS))
  const rebound = Math.max(0, Math.min(1, (age - FLIGHT_MS) / 165))
  const lift = 0.64 * t * (1 - t) + 0.13 * rebound * (1 - rebound)
  return {x: shot.x * t, y: shot.y * t, lift, spin: Math.PI * (3.75 * t + 0.25 * rebound)}
}

// 近靶时减速，擦边落地先侧滚再回正，最终落点与房主判分完全一致。
export function landingPose(shot, age, reduced) {
  const t = Math.max(0, Math.min(1,age/FLIGHT_MS))
  const slow = shot.points === 3 ? 1 - Math.pow(1-t,1.6) : t
  const time = age <= FLIGHT_MS ? slow*FLIGHT_MS : FLIGHT_MS+(age-FLIGHT_MS)*(shot.points===3 ? .65 : 1)
  const pose = ringPose(shot,time,reduced)
  if (!reduced && age > FLIGHT_MS && age < REPLAY_MS) {
    const u = (age-FLIGHT_MS)/(REPLAY_MS-FLIGHT_MS)
    const roll = Math.sin(u*Math.PI*2) * (1-u)*(1-u)
    const distance = shot.points === 3 ? .006 : .036
    pose.x += (shot.x > 0 ? 1 : -1) * distance * roll
    pose.y += distance * roll * .6
    pose.spin += roll * (shot.points===3 ? .35 : 1.2)
  }
  return pose
}

export function targetIndex(state, feedback) {
  if (feedback) return feedback.shot.target
  return Math.min(courseFor(state.variant).targets.length - 1, Math.floor(state.seq / 2))
}

function woodRing(ctx, x, y, radius, spin, lift, role) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(0.4 * Math.sin(spin) * Math.min(1, lift * 14))
  ctx.scale(1, 1 - 0.55 * Math.abs(Math.sin(spin * 0.5)))
  ctx.rotate(spin)
  function arc(r, width, color, from = 0, to = Math.PI * 2) {
    ctx.beginPath()
    ctx.arc(0, 0, r, from, to)
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1, width)
    ctx.stroke()
  }
  arc(radius, radius * 0.57, '#4d3321')
  arc(radius, radius * 0.49, '#9b4820')
  arc(radius, radius * 0.34, '#c47636')
  arc(radius * 1.08, radius * 0.16, '#f5c577')
  arc(radius * 1.14, radius * 0.05, '#fff8c6',.2,2.3)
  arc(radius * .86, radius * 0.045, '#fff3c3',3.5,5.8)
  for (let i=1; i<=25; i++) {
    const angle = i*.25
    arc(radius*(1+.12*Math.cos(i*4)),radius*.024,'#7f451d77',angle,angle+.135)
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3
    arc(radius, radius * 0.47, role === 'host' ? '#bc3c28' : '#244c7b', a, a + 0.48)
    arc(radius, radius * 0.47, '#fff3c8', a + 0.09, a + 0.16)
  }
  ctx.restore()
}

function markScore(ctx, layout, shot, x, y, elapsed, reduced) {
  const {scale, w, h} = layout
  const t = Math.min(1, elapsed / (REPLAY_MS - FLIGHT_MS))
  ctx.save()
  if (shot.points && !reduced) {
    ctx.beginPath()
    ctx.arc(x, y, (0.07 + t * 0.17) * scale, 0, Math.PI * 2)
    ctx.lineWidth = 2.8 * (1 - t)
    ctx.strokeStyle = '#fff0a7'
    ctx.stroke()
  }
  const size = Math.max(16, Math.min(30, 0.115 * scale))
  const label = shot.points === 3 ? '靶心 +3' : shot.points ? '+' + shot.points : '偏了'
  ctx.font = '900 ' + size + 'px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = '#fff4d6'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.fillStyle = shot.points ? '#86401f' : '#634c40'
  ctx.globalAlpha = reduced ? 1 : Math.min(1, (1 - t) * 5)
  const half = ctx.measureText(label).width / 2 + 4
  const tx = Math.max(half, Math.min(w - half, x))
  const ty = Math.max(size, Math.min(h - size, y - scale * 0.13 - (reduced ? 0 : t * size)))
  ctx.strokeText(label, tx, ty)
  ctx.fillText(label, tx, ty)
  ctx.restore()
}

export function createLane(canvas, background) {
  let layout = null
  let lastTarget = null
  let idle = false

  function resize() {
    const {w, h, ctx} = fitCanvas(canvas)
    const ground = fitCanvas(background).ctx
    const scale = Math.min(w / 1.45, h / 1.36)
    layout = {ctx, ground, scale, w, h, ox: w / 2, oy: h / 2 + 0.51 * scale}
    lastTarget = null
    idle = false
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
  observer?.observe(canvas)
  window.addEventListener('resize', resize)
  resize()

  function draw(state, aim, power, mine, feedback, age, reduced) {
    if (!state) return
    const {ctx, ground, w, h, ox, oy, scale} = layout
    const target = courseFor(state.variant).targets[targetIndex(state, feedback)]
    const still = !mine && !feedback
    if (target !== lastTarget) {
      drawCourse(ground, layout, state.variant, target)
      lastTarget = target
    } else if (still && idle) return
    idle = still
    ctx.clearRect(0, 0, w, h)
    const x = v => ox + v * scale
    const y = v => oy - v * scale
    if (mine && !feedback) {
      const far = landing(aim, power ?? 1)
      ctx.save()
      ctx.beginPath()
      ctx.setLineDash([5, 5])
      ctx.moveTo(ox, oy)
      ctx.lineTo(x(far.x), y(far.y))
      ctx.strokeStyle = '#323f36'
      ctx.lineWidth = 2
      ctx.stroke()
      if (power != null) {
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.arc(x(far.x), y(far.y), 0.045 * scale, 0, Math.PI * 2)
        ctx.strokeStyle = '#823d26'
        ctx.stroke()
      }
      ctx.restore()
    }
    const latest = feedback?.shot || state.shots[state.shots.length - 1]
    if (latest && latest.target === targetIndex(state, feedback)) {
      const pose = landingPose(latest, feedback ? age : REPLAY_MS, reduced)
      const radius = scale * .061 * (1+pose.lift*1.55)
      if (feedback && !reduced && age < FLIGHT_MS) {
        ctx.save()
        ctx.strokeStyle = '#fff9d7'
        ctx.lineWidth = 2
        for (let n=1;n<6;n++) {
          const old = landingPose(latest,age-n*15)
          ctx.beginPath()
          ctx.globalAlpha = (6-n) * .055
          ctx.arc(x(old.x),y(old.y+old.lift),radius*(1-n*.06),0,Math.PI*2)
          ctx.stroke()
        }
        ctx.restore()
      }
      ctx.beginPath()
      ctx.ellipse(x(pose.x), y(pose.y) + 3, radius, radius * 0.8, 0, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(69, 41, 23, ' + (0.34 - pose.lift) + ')'
      ctx.lineWidth = radius * 0.55
      ctx.stroke()
      woodRing(ctx, x(pose.x), y(pose.y + pose.lift), radius, pose.spin, pose.lift, latest.role)
      if (feedback && (age >= FLIGHT_MS || reduced)) {
        if (latest.points===3 && !reduced) {
          closeup(ctx,layout,target,latest,age-FLIGHT_MS)
        }
        markScore(ctx, layout, latest, x(latest.x), y(latest.y), Math.max(0, age - FLIGHT_MS), reduced)
      }
    }
    if (!feedback && !state.winner) woodRing(ctx, ox, oy, scale * 0.06, 0, 0, roleAt(state.seq))
  }

  function impact(shot, fx) {
    const rect = canvas.getBoundingClientRect()
    const {ox, oy, scale} = layout
    const x = rect.left + ox + scale * shot.x
    const y = rect.top + oy - scale * shot.y
    fx.burst(x, y, shot.points ? '#ffd875' : '#a66337', shot.points ? 9 : 4, shot.points ? 'spark' : 'wood')
  }

  return {
    draw,
    impact,
    destroy() {
      observer?.disconnect()
      window.removeEventListener('resize', resize)
    }
  }
}

function closeup(c, layout, target, shot, elapsed) {
  const {w,h,scale} = layout
  const t = Math.max(0,Math.min(1,elapsed/(REPLAY_MS-FLIGHT_MS)))
  const radius = Math.min(w,h)*0.155
  const x = shot.x < 0 ? w-radius-9 : radius+9
  const y = radius+9
  c.save()
  c.translate(x,y)
  c.globalAlpha = Math.min(1,t*5,(1-t)*8)
  const s = .88 + Math.sin(t*Math.PI)*.12
  c.scale(s,s)
  // 下垂的缎带和车削木章，边缘留出十二道刻痕。
  for (const side of [-1,1]) {
    c.save()
    c.rotate(side*.27)
    c.fillStyle = side<0 ? '#bb4930' : '#c1572e'
    c.beginPath()
    for (const [x,y] of [[-.2,.8],[.2,.8],[.2,1.45],[0,1.28],[-.2,1.45]]) c.lineTo(x*radius,y*radius)
    c.closePath()
    c.fill()
    c.restore()
  }
  for (const [r,paint] of [[1,'#734423'],[.94,'#edb55c'],[.81,'#ffedba']]) {
    c.beginPath()
    c.arc(0,0,radius*r,0,2*Math.PI)
    c.fillStyle = paint
    c.fill()
  }
  c.save()
  for (let i=0;i<20;i++) {
    c.rotate(Math.PI/10)
    c.fillStyle = i%2 ? '#fff4bd' : '#ab6235'
    c.fillRect(-1,.85*radius,2,.066*radius)
  }
  c.restore()
  c.beginPath()
  c.arc(0,0,radius*.75,0,2*Math.PI)
  c.fillStyle = '#ffeabe'
  c.fill()
  c.strokeStyle = '#6b422b'
  c.lineWidth = 3
  c.stroke()
  c.clip()
  const zoom = Math.max(radius/.145,scale*1.4)
  const pose = landingPose(shot,FLIGHT_MS+elapsed,false)
  drawTarget(c,0,0,zoom)
  woodRing(c,(pose.x-target.x)*zoom,(target.y-pose.y-pose.lift)*zoom,zoom*.061,pose.spin,pose.lift,shot.role)
  c.restore()
}

export function ringPrint(state, role) {
  if (!state) return null
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 640
  const c = canvas.getContext('2d')
  const rows = recapRounds(state)
  const {name} = courseFor(state.variant)
  const inks = {host:'#c44931',guest:'#265686'}
  drawCourse(c,{w:960,h:640,scale:420,ox:480,oy:610},state.variant,rows[0].target)
  c.fillStyle = '#fff4d9'
  c.fillRect(16,170,928,448)
  c.strokeStyle = '#af8f65'
  c.lineWidth = 1
  c.strokeRect(23,177,914,434)
  c.textAlign = 'center'
  for (const [i,{target,host,guest}] of rows.entries()) {
    const cx = 144+i*175
    c.fillStyle='#214a45'
    c.font='bold 26px serif'
    c.fillText(target.name,cx,221)
    c.fillStyle = i%2 ? '#ecd9b1' : '#f5e6c8'
    c.fillRect(cx-82,242,164,163)
    const scale=111
    const pointX=x=>cx+x*scale
    const pointY=y=>386-y*scale
    drawTarget(c,pointX(target.x),pointY(target.y),scale)
    for(const [role,shot] of [['host',host],['guest',guest]]) {
      c.fillStyle = inks[role]
      c.font = 'bold 30px sans-serif'
      c.fillText(shot ? shot.points : '—',cx,role==='host'?460:526)
      if (!shot) continue
      // 同一点命中时画同心圆，两人位置都可辨认。
      c.beginPath()
      c.arc(pointX(shot.x),pointY(shot.y),role==='host'?8:4,0,Math.PI*2)
      c.strokeStyle = '#fff9da'
      c.lineWidth = 5
      c.stroke()
      c.strokeStyle = inks[role]
      c.lineWidth = 3
      c.stroke()
    }
  }
  c.font = 'bold 22px serif'
  c.fillStyle = inks.host
  c.fillText('房主',64,460)
  c.fillStyle = inks.guest
  c.fillText('客人',64,526)
  c.fillStyle='#174740'
  c.font='bold 27px serif'
  c.fillText(name+'   ·   五轮落点   ·   '+state.score.host+'  ∶  '+state.score.guest,480,580)
  const badge = state.score[role] === 15 ? '投环满分' : null
  return {canvas,badge,caption:name+' · 红环是房主，蓝环是客人'}
}

// 逐组回看真实落点，圆心相同也能看出两人的环。坐标范围随偏差调整。
export function reviewRings(state, role) {
  if (!state?.winner) return null
  const rows = recapRounds(state)
  const tabs = el('div',{class:'voyage-tabs'})
  const title = el('strong',{class:'ring-recap-score','aria-live':'polite'})
  const canvas = el('canvas',{width:660,height:400,'aria-label':'双方落点对比'})
  const ctx = canvas.getContext('2d')
  function show(i) {
    const {host,guest,target} = rows[i]
    const red = el('span',{style:{color:'#a53323'}},(role==='host' ? '你' : '对方')+' '+host.points+' 分')
    const blue = el('span',{style:{color:'#225585'}},(role==='guest' ? '你' : '对方')+' '+guest.points+' 分')
    title.replaceChildren(target.name+'　',red,' · ',blue)
    for (let j=0;j<tabs.children.length;j++) tabs.children[j].setAttribute('aria-pressed', String(i===j))
    ctx.fillStyle = '#f6e7c1'
    ctx.fillRect(0,0,660,400)
    ctx.fillStyle='#ad7e3540'
    for (let x=0;x<660;x+=24) for(let y=0;y<400;y+=24) ctx.fillRect(x+12,y+12,2,2)
    const dx = Math.max(.254, Math.abs(host.x-target.x), Math.abs(guest.x-target.x))
    const dy = Math.max(.254, Math.abs(host.y-target.y), Math.abs(guest.y-target.y))
    const scale = Math.min(284/dx,161/dy)
    drawTarget(ctx,330,200,scale)
    for (const shot of [host,guest]) {
      const cx = 330 + (shot.x-target.x)*scale
      const cy = 200 + (target.y-shot.y)*scale
      const red = shot === host
      ctx.strokeStyle = red ? '#b53924' : '#224f89'
      ctx.lineWidth = 3
      ctx.setLineDash([5,5])
      ctx.beginPath()
      ctx.moveTo(330,200)
      ctx.lineTo(cx,cy)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(cx,cy,red ? 25 : 13,0,Math.PI*2)
      ctx.lineWidth = 6
      ctx.strokeStyle = red ? '#b53924' : '#224f89'
      ctx.stroke()
    }
  }
  rows.forEach((_,i)=>tabs.append(el('button',{type:'button',onclick:()=>show(i),'aria-label':'第 '+(i+1)+' 轮'},i+1)))
  show(0)
  return el('section',{class:'voyage-review'},title,canvas,tabs)
}
