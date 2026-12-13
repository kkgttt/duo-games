import {AVATARS,store} from './storage.js'
import {el} from './ui.js'
import {glyph} from './portraits.js'

// 基准人物高 100，脚底为原点。头、耳、尾、手脚、围巾均独立绕关节转动。
const fur = ['#ed7b37','#fcf6e8','#8ec450','#f9ad42','#b17650','#ce9261','#394c5d','#93aab3','#efb24c','#fff6e6','#96897e','#efa871']
const cream = '#fff1d7', ink = '#302428'
export function drawBuddy(g,avatar,x,y,size,opts={}) {
  const n = Math.max(0,AVATARS.indexOf(avatar))
  const tint = fur[n], dark = n===1 || n===6 || n===10 ? '#36313b' : '#714338'
  const m=opts.motion || 'idle', t=(opts.t || 0)/1000
  const run=m==='run', fly=m==='jump', fall=m==='fall', swim=m==='swim'
  const hug=m==='hug'||m==='pull', cheer=m==='celebrate', hurt=m==='hit'||fall
  const beat= Math.sin(t*(run?15:swim?8:cheer?10:2.9)), quick=run||swim||cheer
  const low=typeof document!=='undefined' && document.documentElement?.dataset.quality==='light'
  function oval(a,b,w,h,color,angle=0) {
    g.fillStyle=color
    g.beginPath()
    g.ellipse(a,b,w,h,angle,0,Math.PI*2)
    g.fill()
  }
  function round(a,b,w,h,color,angle=0) {
    if (low || size<30) return oval(a,b,w,h,color,angle)
    const shade=g.createRadialGradient(a-w*.33,b-h*.44,w*.04,a,b,Math.max(w,h)*1.15)
    shade.addColorStop(0,color)
    shade.addColorStop(.63,color)
    shade.addColorStop(1,dark)
    oval(a,b,w,h,shade,angle)
  }
  const paw=n===0||n===1||n===6||n===10?dark:tint
  const scarf=opts.scarf || (n%2===0?'#087763':'#b64941')
  g.save()
  g.translate(x,y)
  const factor= Math.max(.48,Math.min(opts.squash||1,1.6))
  g.scale((opts.face===-1?-1:1)*size/100/factor,size/100*factor)
  if (hurt) g.rotate(fall?beat*.55:-.24)
  if (swim) {g.translate(-12,-10);g.rotate(.72)}
  const shift = quick ? -Math.abs(beat)*(cheer?11:4) : beat*1.3
  g.translate(0,shift)
  // 尾巴与步态反相，松软围巾稍微滞后
  if ([0,3,4,5,8,10,11].includes(n)) {
    g.save()
    g.translate(-12,-24)
    g.rotate(.36+beat*.26)
    round(-15,-2,22,n===0?11:7,tint,.27)
    if (n===0) oval(-31,-6,7,7,cream,.28)
    if (n===10||n===3) for(const d of [-27,-16]) oval(d,-3,3,7,dark,.28)
    if (n===8) oval(-32,-7,7,7,dark)
    g.restore()
  }
  for (const s of [-1,1]) {
    const k=run?beat*s:swim?beat*s*.7:fly||fall?s*.82:0
    round(s*10+k*6,-11-Math.abs(k)*3,7,12,paw,k*.8)
    oval(s*10+k*10+1,-5-Math.abs(k)*5,8,5,n===6?'#f4af39':paw,k*.25)
  }
  round(0,-30,20,22,tint)
  oval(4,-27,12,14,cream)
  oval(-17,-40+beat*3,15,4,scarf,.1-beat*.17)
  for (const s of [-1,1]) {
    g.save()
    g.translate(16*s,-37)
    g.rotate(hug?-1.35:cheer||fly||hurt?-s*2.48:(run||swim)?-beat*s*1.3:-s*.36)
    round(0,6,6.6,12,tint)
    round(0,15,6.4,6.6,paw)
    g.restore()
  }
  oval(0,-45,21,7,scarf)
  oval(6,-44,5,6,scarf)
  oval(7,-45,1.5,1.4,'#fff4ac')
  g.save()
  g.translate(1,-69+beat*(quick?1.7:.65))
  g.rotate((m==='idle'?.07:run?.08:0)*beat)
  if (n===8) for(let i=0;i<13;i++) oval(Math.sin(i*.49)*25,Math.cos(i*.49)*22,12,12,'#b35b2c')
  for (const s of [-1,1]) {
    if(n===6) continue
    if(n===0||n===11||n===10){
      g.save()
      g.scale(s,1)
      g.fillStyle=tint
      g.beginPath()
      g.moveTo(6,-19)
      g.quadraticCurveTo(28,-47,27,-33)
      g.lineTo(28,-4)
      g.closePath()
      g.fill()
      oval(20,-22,4,9,n===10?dark:'#ef9d86',.42)
      g.restore()
    } else {
      const w=n===7?13:n===2?10:8,h=n===9?20:n===5?10:w
      round(s*(n===9?13:21),n===9?-23:-16,w,h,n===1?dark:tint,s*.24)
      if (![1,2].includes(n)) oval(s*(n===9?13:21),n===9?-24:-16,w*.56,h*.68,n===7?cream:'#f3aa96',s*.24)
      if (n===5) {
        g.strokeStyle=dark;g.lineWidth=3.4;g.lineCap='round'
        g.beginPath();g.moveTo(10*s,-19);g.lineTo(14*s,-34);g.lineTo(19*s,-36)
        g.moveTo(14*s,-34);g.lineTo(11*s,-39);g.stroke()
      }
    }
  }
  round(1,0,29,25,tint)
  if (n===6 || n===0) for(const s of [-1,1]) oval(3+s*11,n===6?4:11,n===6?13:15,n===6?17:10,cream,s*-.18)
  if(n===3||n===11) for(const k of [-1,0,1]) oval(2+k*7,-19,2,k===0?6:4,'#965024',k*.24)
  if(n===5) for(const k of [-1,0,1]) oval(2+k*7,-15-k%2*2,2.4,2.4,cream)
  if(n!==2) oval(4,10,12,10,cream)
  const blink=(t+n*.19)%3.1<.11 && t>.1
  for(const s of [-1,1]){
    const a=4+12*s,b=n===2?-10:0
    if(n===1||n===10) oval(a,b,9,8,dark,s*.3)
    oval(a+3*s,8,5,2.8,'rgba(246,122,93,.54)')
    if (n===2) oval(a,b,8,8,cream)
    if (cheer||hug||blink||hurt) {
      g.strokeStyle=ink;g.lineWidth=2.4;g.lineCap='round'
      g.beginPath();g.moveTo(a-4,b);g.quadraticCurveTo(a,b+(hurt?4:blink?0:-6),a+4,b);g.stroke()
    } else {
      oval(a,b,3.5,4.5,ink)
      oval(a-1.1,b-1.6,1.15,1.3,'#fff')
    }
  }
  if(n!==2) oval(5,6,n===6?7:n===7?6:4,n===7?7:3,n===6?'#ffb42e':ink)
  g.lineWidth=1.65;g.strokeStyle=ink;g.beginPath();g.moveTo(0,12);g.quadraticCurveTo(5,hurt?8:17,11,12);g.stroke()
  g.restore()
  g.restore()
}

const bindings={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'jump',ArrowUp:'jump',KeyW:'jump',KeyJ:'jump',KeyK:'action',KeyE:'action',ArrowDown:'action',KeyS:'action',ShiftLeft:'action'}
export function mountPad(container,labels) {
  const keys={}, held=new Map(), buttons={}, tapped=new Set(), drags=new Set()
  const pad=el('div',{class:'town-pad',dataset:{side:store.get('leftHand')?'left':'right'}})
  pad.style.setProperty('--pad-opacity',String(store.get('padOpacity')||.9))
  const move=el('div',{class:'town-directions'}),act=el('div',{class:'town-actions'})
  function set(code,name){
    if(name) { held.set(code,name);tapped.add(name) }
    else held.delete(code)
    const pressed=new Set(held.values())
    for(const id of Object.keys(buttons)){
      if(keys[id]===pressed.has(id))continue
      keys[id]=pressed.has(id)
      buttons[id].classList.toggle('held',keys[id])
    }
  }
  for (const [key,caption] of Object.entries(labels)){
    const dir=key==='left'||key==='right'
    keys[key]=false
    const b=el('button',{type:'button',class:'town-key',dataset:{pad:key},'aria-label':caption},
      dir?glyph('arrow'):caption)
    buttons[key]=b
    function release(e){
      drags.delete(e.pointerId)
      set(e.pointerId)
    }
    b.addEventListener('pointerdown',e=>{
      if (e.pointerType==='mouse' && e.button!==0) return
      e.preventDefault()
      try { b.setPointerCapture(e.pointerId) } catch {}
      if(dir) drags.add(e.pointerId)
      set(e.pointerId,key)
    })
    // 指针由最初按下的按钮捕获。按方向区的稳定边界判定，避免按压缩放让拇指抖动。
    if(dir) b.addEventListener('pointermove',e=>{
      if(!drags.has(e.pointerId))return
      const box=move.getBoundingClientRect()
      const inside=e.clientX>=box.left && e.clientX<=box.right &&
        e.clientY>=box.top && e.clientY<=box.bottom
      const next=inside ? e.clientX<box.left+box.width/2 ? 'left':'right' : undefined
      const prior=held.get(e.pointerId)
      if(next===prior)return
      set(e.pointerId,next)
      // 方向在一次采样内发生改变时仅保留最新方向；其他指针和动作短按不受影响。
      if(prior&&!keys[prior])tapped.delete(prior)
    })
    for (const event of ['lostpointercapture','pointerup','pointercancel']) b.addEventListener(event,release)
    b.oncontextmenu=e=>e.preventDefault()
    ;(dir?move:act).append(b)
  }
  const typing=e=>e.target?.closest?.('input,textarea,select,[contenteditable=true]') || document.querySelector('.modal')
  function down(e) {
    const key=bindings[e.code]
    if(!buttons[key] || typing(e)|| e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    if(!e.repeat) set(e.code,key)
  }
  function up(e){if(held.has(e.code)) set(e.code)}
  function reset(){held.clear();drags.clear();tapped.clear();set(null)}
  let wide=window.innerWidth>window.innerHeight
  function resize(){
    const next=window.innerWidth>window.innerHeight
    if(wide!==next)reset()
    wide=next
  }
  const tip=el('small',{class:'pad-tip'},'横屏视野更宽 · 方向键移动，空格跳，K 互动')
  pad.append(move,tip,act)
  container.classList.add('side-play')
  container.append(pad)
  window.addEventListener('keydown',down)
  window.addEventListener('keyup',up)
  window.addEventListener('blur',reset)
  window.addEventListener('resize',resize)
  window.addEventListener('orientationchange',reset)
  document.addEventListener('visibilitychange',reset)
  return {keys,consume(){
    const state={...keys}
    for (const key of tapped) state[key]=true
    tapped.clear()
    return state
  },destroy(){
    reset()
    window.removeEventListener('keydown',down)
    window.removeEventListener('keyup',up)
    window.removeEventListener('blur',reset)
    window.removeEventListener('resize',resize)
    window.removeEventListener('orientationchange',reset)
    document.removeEventListener('visibilitychange',reset)
    container.classList.remove('side-play')
    pad.remove()
  }}
}
