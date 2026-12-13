// 进房前的小练习仅持有本地画布状态。连接完成后，移除画布即可停止。
import {drawBuddy} from './townkit.js'
import {audio} from './audio.js'
const navy = '#183e44', cream = '#fff3d3', gold = '#ffcd61', coral = '#ee694b', mint = '#66dbad'
const table = {
  tide:['#7dddcb','#38888a'],jelly:['#ffced9','#b4708c'],cafe:['#fed6a5','#bf6f49'],
  beacon:['#464573','#182f41'],volley:['#ffb670','#8fd4d0'],lake:['#192c59','#337e8e'],
  gomoku: ['#ffe2a7', '#db9e5e'], reversi: ['#24795c', '#104941'],
  dots: ['#fff9e5', '#f8e7bf'], drawguess: ['#fff9e5', '#f8e7bf'],
  snake: ['#cceca7', '#8dc782'], rings: ['#72cec8', '#228196'],
  memory: ['#56968a', '#1c6258'], airhockey: ['#23678b', '#18395b'],
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export function trial(id) {
  const stage = document.createElement('canvas')
  stage.width = 640
  stage.height = 288
  stage.style.cssText = 'display:block;width:100%;height:auto;max-height:150px;object-fit:contain;touch-action:none;border-radius:14px;cursor:pointer'
  stage.setAttribute('aria-label', '本地试玩区')
  const c = stage.getContext('2d')
  c.scale(2, 2)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const bg = c.createLinearGradient(0, 0, 35, 144)
  const tones = table[id] || ['#254266', '#172238']
  stage.style.background = 'linear-gradient(' + tones.join(',') + ')'
  bg.addColorStop(0, tones[0])
  bg.addColorStop(1, tones[1])

  function disc(x, y, r, color, width = 0) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    if (width) {
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    } else {
      c.fillStyle = color
      c.fill()
    }
  }
  function box(x, y, w, h, color, r = 5) {
    c.beginPath()
    c.moveTo(x + r, y)
    c.arcTo(x + w, y, x + w, y + h, r)
    c.arcTo(x + w, y + h, x, y + h, r)
    c.arcTo(x, y + h, x, y, r)
    c.arcTo(x, y, x + w, y, r)
    c.fillStyle = color
    c.fill()
  }
  function line(x, y, X, Y, color, width = 2) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function label(text, x, y, color = cream, px = 13) {
    c.fillStyle = color
    c.font = 'bold ' + px + 'px sans-serif'
    c.fillText(text, x, y)
  }
  function star(x, y, r, color) {
    c.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5
      const d = i % 2 ? r * .46 : r
      c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d)
    }
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function stone(x, y, r, white) {
    disc(x, y + 2, r + 1, '#13242166')
    disc(x, y, r, white ? cream : '#16343a')
    disc(x - .3 * r, y - .4 * r, .24 * r, '#ffffff66')
  }

  let active = null, start, frame, timer, end = '', count = 0
  let down, drag, up, paint, cancel, reset
  const repeat = () => {
    end = ''
    count++
    reset?.()
    draw()
  }
  const win = (msg = '成功！') => { end = msg }
  function draw() {
    c.fillStyle = bg
    c.fillRect(0, 0, 320, 144)
    paint()
    if (end) {
      box(84, 107, 152, 31, navy, 15)
      label(end + ' · 再试一次', 160, 123)
    }
  }
  if (['tide','jelly','cafe','beacon','volley','lake'].includes(id)) {
    let taps,progress
    reset=()=>{taps=0;progress=0}
    const reduce=()=>document.documentElement.dataset.motion==='reduced'
    const cue={tide:'step',jelly:'bounce',lake:'splash',cafe:'chop',volley:'spike',beacon:'chime'}
    down=()=>{
      if (id==='cafe' && taps>=4) return
      taps++
      audio.play(cue[id])
      const started=performance.now()
      cancelAnimationFrame(frame)
      const spin=now=>{
        if(!stage.isConnected) return
        progress=reduce()||document.hidden ? 1 : Math.min(1,(now-started)/(id==='cafe'?205:680))
        if(progress<1) frame=requestAnimationFrame(spin)
        else if(id!=='cafe'||taps>=4) win(id==='cafe'?'出餐啦':'好身手')
        draw()
      }
      spin(started)
    }
    paint=()=>{
      const lift=Math.sin(Math.PI*progress)
      const x=66+progress*183
      disc(272,31,18,cream)
      if (id==='cafe') {
        box(0,92,320,52,'#a45128')
        box(92,99,136,7,cream)
        const color=['#fcb84e','#844229','#81ad38','#e75c34','#ffbb50']
        for(let i=0;i<=taps;i++) {
          const y=88-i*13-(i===taps&&taps?55*(1-progress):0)
          box(111,y,98,i===4?20:12,color[i],6)
        }
        drawBuddy(c,'🐙',48,114,78,{t:taps*222,motion:'pull'})
        return
      }
      if(id==='beacon'||id==='lake'){
        for(let i=0;i<10;i++) star(10+i*30,16+i*39%46,2,cream)
        box(0,83,320,61,'#16516e')
        for(let i=0;i<23;i++)line(13*i,88+i*13%45,13*i+9,88+i*13%45,'#7bc6cd',1)
        if(id==='lake'){
          box(0,84,101,8,'#c99252')
          drawBuddy(c,'🦊',49,84,60,{t:122,motion:'pull'})
          line(60,62,110,23,cream,3);line(110,23,147+90*progress,89,gold,1)
          disc(147+90*progress,89,5,coral)
          if(taps){disc(219,100-lift*50,13,gold);disc(224,98-lift*50,2,navy)}
        }else{
          box(51,35,35,63,cream);box(51,54,35,18,coral);box(47,25,43,9,coral)
          const s=taps?98-61*progress:93
          c.fillStyle='#ffde7d99';c.beginPath();c.moveTo(78,45);c.lineTo(291,s-22);c.lineTo(291,s+22);c.fill()
          star(259,40,12,gold)
        }
        return
      }
      box(0,95,320,49,id==='jelly'?'#8f5181':gold,2)
      if(id==='tide'){
        box(112,95,90,49,'#21788c',0)
        drawBuddy(c,'🐙',280,96,54,{face:-1,t:300,motion:progress===1?'celebrate':'idle'})
        drawBuddy(c,'🦊',x,95-lift*40,58,{t:400*progress,motion:lift?'jump':'idle'})
      } else if(id==='jelly'){
        c.save();c.translate(160,85-46*lift);c.scale(1+lift*.22,1-lift*.25)
        box(-29,-47,58,52,'#e4437b',16);disc(-10,-23,4,navy);disc(10,-23,4,navy);box(-18,-42,28,4,'#ffa6bd',2);c.restore()
      } else {
        line(160,47,160,94,navy,4)
        for(const d of [-1,1]) drawBuddy(c,'🐙',160+106*d,96,45,{face:-d,t:52,motion:'jump'})
        disc(x,42-29*lift,12,cream);line(x-5,34-29*lift,x+6,48-29*lift,coral,4)
      }
    }
  } else if (id === 'gomoku') {
    let moves, first
    reset = () => { moves = [11, 12, 13] }
    paint = () => {
      for (let x = 28; x < 310; x += 33) line(x, 21, x, 120, '#846039', 1)
      for (let y = 21; y <= 120; y += 33) line(28, y, 292, y, '#846039', 1)
      for (const i of [...moves, 3, 22, 23]) stone(28 + i % 9 * 33, 21 + Math.floor(i / 9) * 33, 13, !moves.includes(i))
      if (end) line(28 + first % 9 * 33, 21 + Math.floor(first / 9) * 33, 160 + first % 9 * 33, 21 + Math.floor(first / 9) * 33, gold, 4)
    }
    down = (x, y) => {
      const i = Math.round((x - 28) / 33), j = Math.round((y - 21) / 33)
      const n = i + j * 9
      if (i < 0 || i > 8 || j < 0 || j > 3 || [3, 22, 23, ...moves].includes(n)) return
      moves.push(n)
      for (const m of moves) {
        if (m % 9 <= 4 && [1, 2, 3, 4].every(k => moves.includes(m + k))) {
          win('五子连珠')
          first = m
          break
        }
      }
    }
  } else if (id === 'reversi') {
    paint = () => {
      for (let x = 35; x <= 285; x += 50) line(x, 21, x, 121, '#072f2a88')
      for (let y = 21; y <= 121; y += 50) line(35, y, 285, y, '#072f2a88')
      for (let i = 0; i < 4; i++) stone(60 + 50 * i, 46, 20, !end && i)
      stone(110, 96, 20, true)
      stone(160, 96, 20, false)
      if (end) stone(260, 46, 20, false)
      else disc(260, 46, 17, gold, 3)
    }
    down = (x, y) => { if (Math.hypot(x - 260, y - 46) < 31) win('翻转三枚') }
  } else if (id === 'dots') {
    paint = () => {
      for (let i = 10; i < 145; i += 16) line(0, i, 320, i, '#bccca666', 1)
      if (end) box(116, 17, 88, 88, '#69d8aa66')
      for (let i = 0; i < 4; i++) {
        c.save()
        c.translate(160, 61)
        c.rotate(i * Math.PI / 2)
        if (i === count % 4 && !end) c.setLineDash([5, 8])
        line(-44, -44, 44, -44, i === count % 4 ? coral : '#23846a', 6)
        disc(-44, -44, 6, navy)
        c.restore()
      }
      if (end) star(160, 61, 27, '#ed994b')
    }
    down = (x, y) => {
      const a = count * Math.PI / 2
      if (Math.hypot(x - 160 - 44 * Math.sin(a), y - 61 + 44 * Math.cos(a)) < 46) win('围格加分')
    }
  } else if (id === 'memory') {
    let deck, open, matched
    reset = () => {
      deck = [0, 1, 2, 0, 1, 2]
      for (let i = 5; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        const tmp = deck[i]
        deck[i] = deck[j]
        deck[j] = tmp
      }
      open = []
      matched = []
    }
    paint = () => {
      for (let i = 0; i < 6; i++) {
        const x = 40 + i * 48
        const show = open.includes(i) || matched.includes(i)
        box(x - 21, 26, 42, 73, '#173d3c', 8)
        box(x - 21, 23, 42, 73, matched.includes(i) ? gold : cream, 8)
        if (!show) {
          box(x - 18, 26, 36, 67, '#325c7e', 6)
          star(x, 60, 11, cream)
        } else if (!deck[i]) star(x, 60, 16, coral)
        else if (deck[i] === 1) disc(x, 60, 11, '#347aaa', 5)
        else box(x - 10, 50, 20, 20, '#27896a')
      }
      if (!end) label('已配对 ' + matched.length / 2 + ' / 3', 160, 120)
    }
    down = (x, y) => {
      const i = Math.round((x - 40) / 48)
      if (i < 0 || i >= 6 || y < 15 || y > 104 || matched.includes(i)) return
      if (open.length === 2) open = []
      if (open.includes(i)) return
      open.push(i)
      if (open.length === 2 && deck[open[0]] === deck[i]) {
        matched.push(...open)
        open = []
        if (matched.length === 6) win('集齐啦')
      }
    }
  } else if (id === 'starbridge') {
    paint = () => {
      for (let i = 0; i < 42; i++) star(i * 73 % 320, i * 31 % 144, 1.5 + i % 3, '#fffaff88')
      for (const x of [79, 160, 241]) {
        disc(x, 68, 35, '#122036')
        disc(x, 64, 35, x === 160 ? '#ae6738' : '#408293')
        disc(x, 64, 30, x === 160 ? gold : '#65bfc3', 2)
      }
      line(79, 64, 121, 64, cream, 9)
      line(199, 64, 241, 64, cream, 9)
      if (!end) line(160, 30, 160, 98, gold, 9)
      else line(79, 64, 241, 64, gold, 9)
      disc(160, 64, 15, gold)
      disc(160, 64, 9, '#ef8034')
      star(79, 64, 19, cream)
      star(241, 64, 21, end ? gold : cream)
    }
    down = (x, y) => { if (Math.hypot(x - 160, y - 64) < 48) win('星桥接通') }
  } else if (id === 'drawguess') {
    let ink = [], last
    paint = () => {
      for (let x = 10; x < 320; x += 16) {
        for (let y = 8; y < 144; y += 16) disc(x, y, 1, '#97ac9d88')
      }
      for (const [a, b, x, y] of ink) line(a, b, x, y, navy, 4)
      box(268, 4, 48, 44, '#ffdea5', 13)
      label('擦掉', 292, 26, navy)
    }
    down = (x, y) => {
      if (x >= 268 && y <= 48) {
        ink = []
        last = null
      } else {
        last = [x, y]
        drag(x + .01, y)
      }
    }
    drag = (x, y) => {
      if (!last) return
      ink.push([...last, x, y])
      if (ink.length > 1800) ink.shift()
      last = [x, y]
    }
  } else if (id === 'snake') {
    let x, y, a, b, body
    reset = () => {
      x = 160
      y = 68
      a = [240, 160, 80, 160][count % 4]
      b = [68, 106, 68, 30][count % 4]
      body = [[20, 68], [40, 68], [60, 68], [80, 68], [100, 68], [120, 68], [140, 68]]
      if (a < x) body = body.map(([u, v]) => [320 - u, v])
    }
    paint = () => {
      for (let i = 0; i < 23; i++) disc(i * 57 % 320, i * 41 % 144, i % 3 + 1, '#fff5b2')
      disc(a, b, 12, coral)
      line(a, b - 10, a + 5, b - 17, '#348148', 5)
      for (const [u, v] of body) disc(u, v, 10, '#278069')
      disc(x, y, 15, '#126951')
      disc(x - 5, y - 3, 3, cream)
      disc(x + 5, y - 3, 3, cream)
    }
    up = (u, v) => {
      const dx = u - start.x, dy = v - start.y
      if (Math.hypot(dx, dy) < 8) return
      const oldX = x, oldY = y
      const horizontal = Math.abs(dx) > Math.abs(dy)
      if (horizontal) x = clamp(x + 80 * Math.sign(dx), 80, 240)
      else y = clamp(y + 38 * Math.sign(dy), 30, 106)
      if (x === oldX && y === oldY) return
      const steps = horizontal ? 4 : 2
      for (let i = 0; i < steps; i++) {
        body.push([oldX + (x - oldX) * i / steps, oldY + (y - oldY) * i / steps])
        body.shift()
      }
      if (x === a && y === b) win('吃到了')
    }
  } else if (id === 'blockbattle') {
    let gap, pos
    reset = () => {
      gap = (count * 3 + 1) % 9
      pos = 4
    }
    paint = () => {
      for (let i = 0; i < 10; i++) {
        for (let j = 0; j < 4; j++) {
          const x = 40 + i * 24, y = 8 + j * 24
          const hole = i === gap || i === gap + 1
          let color = j === 3 && !hole ? '#6389e5' : '#b6e9ff22'
          if (j === (end ? 3 : 0) && (i === pos || i === pos + 1)) color = mint
          box(x, y, 22, 22, color)
          line(x + 4, y + 4, x + 17, y + 4, '#ffffff55')
        }
      }
      if (!end) label('点空位落下', 160, 122)
    }
    down = drag = x => { pos = clamp(Math.round((x - 64) / 24), 0, 8) }
    up = x => {
      if (x > 40 + gap * 24 && x < 88 + gap * 24) pos = gap
      if (pos === gap) win('消除一行')
    }
  } else if (id === 'airhockey') {
    let paddle, net, puckY
    reset = () => {
      paddle = 160
      puckY = 65
      net = [160, 92, 228][count % 3]
    }
    paint = () => {
      line(4, 66, 316, 66, '#70c5ff66')
      disc(160, 66, 34, '#70c5ff66', 2)
      line(net - 33, 6, net + 33, 6, coral, 8)
      line(127, 138, 193, 138, mint, 7)
      disc(paddle, 104, 21, mint)
      disc(paddle, 104, 14, '#0b938d')
      disc(paddle, puckY, 11, navy)
      disc(paddle, puckY, 9, cream, 2)
    }
    down = drag = x => {
      cancelAnimationFrame(frame)
      paddle = clamp(x, 24, 296)
      puckY = 65
    }
    up = (x, y) => {
      if (y >= start.y - 12) return
      const begin = performance.now()
      const hit = Math.abs(paddle - net) < 36
      function strike() {
        if (!stage.isConnected) return
        const t = document.documentElement.dataset.motion === 'reduced' || document.hidden
          ? 1 : Math.min(1, (performance.now() - begin) / (hit ? 160 : 320))
        puckY = 65 - 54 * (hit ? t : 1 - Math.abs(1 - t * 2))
        if (t < 1) frame = requestAnimationFrame(strike)
        else if (hit) win('进球啦')
        draw()
      }
      strike()
    }
  } else if (id === 'rings') {
    let begin, power, goal
    reset = () => {
      begin = null
      power = 0
      goal = [164, 221, 116][count % 3]
    }
    paint = () => {
      for (let i = 0; i < 26; i++) {
        const x = i * 43 % 320, y = i * 79 % 144
        line(x, y, x + 14, y - 1, '#ffffff33')
      }
      for (const [i, color] of [cream, coral, cream, coral].entries()) disc(goal, 50, 42 - 11 * i, color)
      const x = 30 + 260 * power
      // 减少动态时，仅蓄力条跟随按压时长变化。
      const ring = begin !== null && document.documentElement.dataset.motion === 'reduced' ? 30 : x
      disc(ring, 52, 23, '#84442099', 9)
      disc(ring, 49, 23, gold, 7)
      if (!end) {
        line(30, 113, 290, 113, navy, 10)
        line(goal - 18, 113, goal + 18, 113, cream, 10)
        line(30, 113, x, 113, gold, 7)
        disc(x, 113, 8, gold)
      }
    }
    const sample = () => {
      const t = (performance.now() - begin) / 950
      power = 1 - Math.abs(t % 2 - 1)
    }
    function charge() {
      if (!stage.isConnected || begin === null || document.hidden) return
      sample()
      draw()
      frame = requestAnimationFrame(charge)
    }
    down = () => {
      begin = performance.now()
      charge()
    }
    up = () => {
      sample()
      begin = null
      const distance = Math.abs(30 + power * 260 - goal)
      win(distance < 12 ? '正中靶心' : distance < 42 ? '命中' : '差一点')
    }
    cancel = () => { begin = null }
  } else {
    let light
    reset = () => {
      light = null
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!stage.isConnected || end) return
        light = performance.now()
        draw()
      }, 1050 + 1100 * Math.random())
    }
    paint = () => {
      box(66, 20, 188, 74, '#112336', 35)
      for (let i = 0; i < 3; i++) {
        const x = 100 + i * 60
        disc(x, 57, 26, '#081827')
        disc(x, 56, 22, light ? mint : coral)
        disc(x - 7, 48, 6, '#ffffff66')
      }
      if (!end) label(light ? '拍！' : '等绿灯', 160, 118)
    }
    down = () => {
      clearTimeout(timer)
      win(light ? Math.round(performance.now() - light) + ' ms' : '抢跑了')
    }
  }

  function point(e) {
    const r = stage.getBoundingClientRect()
    const scale = Math.min(r.width / 320, r.height / 144)
    return {x: 160 + (e.clientX - r.left - r.width / 2) / scale, y: 72 + (e.clientY - r.top - r.height / 2) / scale}
  }
  stage.onpointerdown = e => {
    if (e.button !== 0 || active !== null) return
    if (end) return repeat()
    active = e.pointerId
    stage.setPointerCapture(e.pointerId)
    start = point(e)
    down?.(start.x, start.y)
    draw()
  }
  stage.onpointermove = e => {
    if (active !== e.pointerId || !drag || end) return
    const {x, y} = point(e)
    drag(x, y)
    draw()
  }
  stage.onpointerup = e => {
    if (active !== e.pointerId) return
    active = null
    const {x, y} = point(e)
    up?.(x, y)
    draw()
  }
  stage.onpointercancel = stage.onlostpointercapture = e => {
    if (active !== e.pointerId) return
    active = null
    cancelAnimationFrame(frame)
    cancel?.()
    draw()
  }
  reset?.()
  draw()
  return stage
}
