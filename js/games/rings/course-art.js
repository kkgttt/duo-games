// 把远景和靶纸留在静态画层。近景的投环与阴影单独绘制。
import {RADII} from './logic.js'

const palettes = [
  {sky: '#7eced9', far: '#81b6b3', near: '#397973', ground: '#edca90', ink: '#664633', rim: '#2a8885'},
  {sky: '#92ccba', far: '#9fbca2', near: '#427f67', ground: '#d0dcac', ink: '#536948', rim: '#5a9072'},
  {sky: '#a1567b', far: '#e08251', near: '#a94b45', ground: '#efb67c', ink: '#884b3b', rim: '#487e8d'}
]

function disc(ctx, x, y, radius, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, 2 * Math.PI)
  ctx.fill()
}

function polygon(ctx, points, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.fill()
}

function sail(ctx, x, y, size) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  polygon(ctx, [[-22, 0], [22, -2], [16, 4], [-13, 6]], '#544335')
  polygon(ctx, [[1, -34], [1, -5], [-18, -4]], '#fff3d2')
  polygon(ctx, [[3, -27], [17, -6], [3, -6]], '#bb573b')
  ctx.fillStyle = '#795342'
  ctx.fillRect(0, -36, 1.5, 36)
  ctx.restore()
}

function bamboo(ctx, size) {
  ctx.save()
  ctx.scale(size, size)
  for (const angle of [-0.34, -0.09]) {
    ctx.rotate(angle)
    for (let i = 0; i < 5; i++) {
      const y = i * 32
      ctx.fillStyle = '#356750'
      ctx.fillRect(-3, y, 6, 31)
      ctx.fillStyle = '#79915a'
      ctx.fillRect(-2, y, 1.7, 30)
      for (let j = 0; j < 3; j++) {
        ctx.save()
        ctx.translate(0, y)
        ctx.rotate(j * 0.44 - 0.12)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(22, -10, 34 + j * 6, 0)
        ctx.quadraticCurveTo(16, 4, 0, 0)
        ctx.fillStyle = ['#4b7651', '#66864e', '#315e46'][j]
        ctx.fill()
        ctx.restore()
      }
    }
  }
  ctx.restore()
}

function cactus(ctx, x, y, size) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.strokeStyle = '#405b49'
  ctx.lineCap = 'round'
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -47)
  ctx.moveTo(-14, -30)
  ctx.quadraticCurveTo(-15, -16, 0, -16)
  ctx.moveTo(16, -38)
  ctx.quadraticCurveTo(19, -23, 0, -23)
  ctx.stroke()
  disc(ctx, 1, -53, 3.8, '#d6503c')
  ctx.restore()
}

function landscape(ctx, width, height, variant, horizon, scale, palette) {
  const {sky, far, near, ground, ink} = palette
  const skyPaint = ctx.createLinearGradient(0, 0, 0, horizon)
  skyPaint.addColorStop(0, sky)
  skyPaint.addColorStop(1, '#fff0ca')
  ctx.fillStyle = skyPaint
  ctx.fillRect(0, 0, width, height)
  const size = Math.min(scale / 210, horizon / 72)
  disc(ctx, width * 0.68, horizon * 0.45, size * 22, variant === 2 ? '#fff1ba' : '#ef9967')

  // 色纸剪出的两重远山与近岸。靶面在最上层，装饰只留在场边。
  for (const [layer, color] of [far, near].entries()) {
    const base = horizon * (layer ? 0.86 : 0.68)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, horizon)
    ctx.lineTo(0, base)
    for (let i = 0; i < 5; i++) {
      const x = width * i / 5
      const height = horizon * (0.1 + 0.09 * Math.sin(2.4 * i + layer))
      ctx.bezierCurveTo(x + width * 0.08, base - height * 1.7, x + width * 0.1, base + height, x + width * 0.2, base)
    }
    ctx.lineTo(width, horizon)
    ctx.fill()
  }
  ctx.fillStyle = ground
  ctx.fillRect(0, horizon, width, height - horizon)
  if (variant === 0) {
    ctx.fillStyle = '#78ada8'
    ctx.fillRect(0, horizon * 0.77, width, horizon * 0.23)
    ctx.fillStyle = '#fff3cfaa'
    for (let i = 1; i <= 23; i++) {
      ctx.fillRect((i * 0.37 % 1) * width, horizon * (0.8 + i % 5 * 0.038), size * (7 + i % 6 * 3), size)
    }
    sail(ctx, width * 0.2, horizon * 0.92, size)
    sail(ctx, width * 0.83, horizon * 0.86, size * 0.59)
  } else if (variant === 1) {
    bamboo(ctx, size)
    ctx.save()
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
    bamboo(ctx, size * 0.72)
    ctx.restore()
  } else {
    cactus(ctx, width * 0.12, horizon + 9 * size, size)
    cactus(ctx, width * 0.88, horizon - 4 * size, size * 0.58)
  }

  ctx.lineWidth = 1.35
  ctx.strokeStyle = ink
  for (let i = 0; i < 3; i++) {
    const x = width * 0.38 + size * 17 * i
    const y = horizon * (i === 1 ? 0.23 : 0.34)
    ctx.beginPath()
    ctx.moveTo(x - size * 6, y)
    ctx.quadraticCurveTo(x, y, x, y + 4 * size)
    ctx.quadraticCurveTo(x, y, x + 6 * size, y - 1)
    ctx.stroke()
  }
  ctx.save()
  ctx.globalAlpha = 0.15
  ctx.strokeStyle = ink
  for (let i = 1; i < 18; i++) {
    const y = horizon + i * (height - horizon) / 18
    ctx.beginPath()
    if (variant === 0) {
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.moveTo(width * (i % 3 + 1) / 4, y)
      ctx.lineTo(width * (i % 3 + 1) / 4, y + (height - horizon) / 18)
    } else {
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(width * 0.3, y - 22, width * 0.7, y + 25, width, y - 3)
    }
    ctx.stroke()
  }
  ctx.fillStyle = ink
  for (let i = 0; i < 520; i++) {
    ctx.fillRect((0.618034 * i % 1) * width, (0.319904 * i % 1) * height, i % 4 ? 1 : 2.5, 0.9)
  }
  ctx.restore()
}

export function drawTarget(ctx, x, y, scale, palette = palettes[0]) {
  const outer = RADII[2] * scale
  ctx.save()
  ctx.translate(x,y+outer*0.14)
  ctx.scale(1.06,1)
  disc(ctx, 0, 0, outer, '#67422854')
  ctx.restore()
  disc(ctx, x, y + 4, outer + 1, '#79533466')
  disc(ctx, x, y + 2, outer + 1, '#665239')
  const colors = ['#d35b35', '#f6c664', palette.rim]
  for (let i = 2; i >= 0; i--) {
    const paint = ctx.createLinearGradient(x-outer, y-outer, x+outer, y+outer)
    paint.addColorStop(0, '#fff1c5')
    paint.addColorStop(.43, colors[i])
    paint.addColorStop(1, ['#b1392a','#c7762c','#185a54'][i])
    disc(ctx, x, y, RADII[i] * scale, paint)
    ctx.strokeStyle = '#443e30'
    ctx.lineWidth = i === 2 ? 2 : 1
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, Math.max(0, RADII[i] * scale - 2), 0, Math.PI * 2)
    ctx.strokeStyle = '#fff1c3'
    ctx.stroke()
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#ffedca'
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12)
    ctx.fillRect(-0.85, outer - 4, 1.7, i % 3 ? -2 : -4.5)
  }
  ctx.restore()
  disc(ctx, x, y, scale * 0.029, '#713b25')
  ctx.fillStyle = '#a4532e'
  ctx.fillRect(x - 0.018 * scale, y - scale * 0.064, scale * 0.036, scale * 0.064)
  ctx.fillStyle = '#ffe2a1'
  ctx.fillRect(x - 0.012 * scale, y - scale * 0.06, scale * 0.007, scale * 0.06)
  disc(ctx, x, y - scale * 0.065, scale * 0.022, '#75412a')
  disc(ctx, x, y - scale * 0.068, scale * 0.016, '#ffce78')
}

export function drawCourse(ctx, layout, variant, target) {
  const {w, h, scale, ox, oy} = layout
  if (!Number.isInteger(variant) || !palettes[variant]) variant = 0
  const palette = palettes[variant]
  const horizon = Math.max(h * 0.18, oy - scale * 1.06)
  landscape(ctx, w, h, variant, horizon, scale, palette)
  waterfront(ctx, w, h, variant, horizon, scale)
  decorate(ctx,w,h,horizon,variant)
  ctx.save()
  ctx.strokeStyle = palette.ink
  ctx.globalAlpha = 0.32
  ctx.lineWidth = 1.25
  ctx.setLineDash([4, 5])
  for (const radius of [0.31, 0.54, 0.77, 1]) {
    ctx.beginPath()
    ctx.arc(ox, oy, scale * radius, -Math.PI / 2 - 0.68, -Math.PI / 2 + 0.68)
    ctx.stroke()
  }
  ctx.restore()
  drawTarget(ctx, ox + target.x * scale, oy - target.y * scale, scale, palette)
  ctx.fillStyle = palette.ink
  ctx.fillRect(ox - scale * 0.27, oy + scale * 0.072, scale * 0.54, 2)
  for (const sign of [-1, 1]) {
    disc(ctx, ox + sign * scale * 0.27, oy + scale * 0.072 + 1, 3, palette.ink)
  }
}

function fair(c) {
  c.save()
  c.strokeStyle = '#7b5038'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(-9,27)
  c.lineTo(0,0)
  c.lineTo(9,27)
  c.stroke()
  c.beginPath()
  c.arc(0,0,21,0,2*Math.PI)
  c.strokeStyle = '#965040'
  c.stroke()
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5
    const x=21*Math.cos(a)
    const y=21*Math.sin(a)
    c.beginPath()
    c.moveTo(0,0)
    c.lineTo(x,y)
    c.lineWidth=.72
    c.strokeStyle='#9e704b'
    c.stroke()
    disc(c,x,y+1.6,3.3,['#bb483a','#ffd884','#277580'][i%3])
    c.fillStyle='#fff4d1'
    c.fillRect(x-2,y,4,1.5)
  }
  disc(c,0,0,3.5,'#f8b54d')
  c.restore()
}

function pavilion(c) {
  c.save()
  c.fillStyle = '#c75535'
  c.fillRect(-19,-18,4,19)
  c.fillRect(15,-18,4,19)
  c.fillRect(-20,-5,38,2)
  c.fillStyle='#7b5539'
  c.fillRect(-24,-2,48,5)
  polygon(c,[[-29,-22],[-19,-21],[0,-40],[19,-21],[29,-22],[23,-16],[-23,-16]],'#264f49')
  polygon(c,[[0,-40],[19,-21],[29,-22],[23,-16],[9,-16]],'#143a3a')
  disc(c,0,-40,2,'#bb633c')
  for(const x of [-23,23]){
    c.fillStyle='#d7a245'
    c.fillRect(x-.7,-18,1.4,12)
    disc(c,x,-12,3.4,'#cb563a')
    disc(c,x-1,-13,1.1,'#ffd58d')
  }
  c.restore()
}

function canyon(c) {
  polygon(c,[[-29,0],[-21,-7],[-17,-14],[-13,-16],[-11,-39],[-9,-44],[3,-44],[6,-31],[12,-30],[17,-9],[29,0]],'#b16447')
  polygon(c,[[-29,0],[-17,-14],[-13,-16],[-11,-39],[-9,-44],[-4,-44],[-7,-14],[2,0]],'#dc8654')
  polygon(c,[[-12,-24],[13,-24],[14,-20],[-12,-20]],'#eda66b')
  polygon(c,[[-14,-12],[17,-12],[18,-9],[-17,-9]],'#763e37')
}

function marketFlags(c, left, right, y, scale) {
  c.strokeStyle='#624534'
  c.lineWidth=1.2*scale
  c.beginPath()
  c.moveTo(left,y)
  c.quadraticCurveTo((left+right)/2,y+22*scale,right,y)
  c.stroke()
  for(let i=0;i<7;i++) {
    const t=(i+1)/8
    const x=left+(right-left)*t
    const h=y+t*(1-t)*44*scale
    polygon(c,[[x-4*scale,h],[x+4*scale,h],[x+scale,h+9*scale]],['#ad4533','#f7c05c','#fef3ce','#286a66'][i%4])
  }
}

function waterfront(c,w,h,variant,top,scale) {
  const s=Math.min(scale/215,top/86)
  c.save()
  if (variant === 0) {
    c.save()
    c.translate(w*.29,top*.4)
    c.scale(s,s)
    fair(c)
    c.restore()
    marketFlags(c,0,w*.24,2,s)
    marketFlags(c,w*.76,w,2,s)
    c.save()
    c.translate(w*.82,top*.72)
    c.scale(s,s)
    polygon(c,[[-10,0],[-6,-43],[6,-43],[10,0]],'#fff7d4')
    polygon(c,[[-8,-15],[-7,-25],[7,-25],[8,-15]],'#bc4e30')
    c.fillStyle='#2b5354'
    c.fillRect(-8,-46,16,5)
    c.fillRect(-6,-55,12,10)
    c.fillStyle='#ffdb75'
    c.fillRect(-4,-54,8,8)
    polygon(c,[[-9,-56],[0,-64],[9,-56]],'#b4452c')
    c.restore()
  } else if (variant === 1) {
    c.save()
    c.translate(.35*w,top*.89)
    c.scale(s,s)
    pavilion(c)
    c.restore()
    c.fillStyle='#4c867d'
    c.fillRect(0,top*.92,w,top*.08)
  } else {
    for (const [x,k] of [[.26,.93],[.4,.56]]) {
      c.save()
      c.translate(x*w,top*.86)
      c.scale(s*k,s*k)
      canyon(c)
      c.restore()
    }
    marketFlags(c,w*.76,w,2,s)
  }
  // 空气透视、檐影和场边绳索只重绘一次，不参与投环轨迹计算。
  const shade=c.createLinearGradient(0,top,0,h)
  shade.addColorStop(0,'#fff3c285')
  shade.addColorStop(.52,'#fff9e300')
  shade.addColorStop(1,'#92563833')
  c.fillStyle=shade
  c.fillRect(0,top,w,h-top)
  const faded=c.createLinearGradient(0,0,w,0)
  faded.addColorStop(0,'#74352767')
  faded.addColorStop(.1,'#fff5e000')
  faded.addColorStop(.9,'#fff5e000')
  faded.addColorStop(1,'#74352767')
  c.fillStyle=faded
  c.fillRect(0,top,w,h-top)
  for(const sign of [1,-1]) {
    c.save()
    c.translate(sign===1?0:w,0)
    c.scale(sign,1)
    const edge=Math.min(12,w*.037)
    if(variant===0) {
      for(let i=0;i<6;i++) {
        const y=top+(h-top)*i/5
        if(i!==5) {
          c.beginPath()
          c.moveTo(edge,y)
          c.quadraticCurveTo(edge*.5,y+(h-top)*.09,edge,y+(h-top)*.2)
          c.lineWidth=4
          c.strokeStyle='#755139'
          c.stroke()
          c.lineWidth=1.7
          c.strokeStyle='#ffe3a2'
          c.stroke()
        }
        disc(c,edge,y,6,'#795539')
        disc(c,edge,y-1.4,4.4,'#fdbb76')
        disc(c,edge,y-1.4,2.3,'#996a42')
      }
    } else {
      for(let i=0;i<34;i++) {
        const y=top+(h-top)*i/34
        if (variant===1) {
          c.save()
          c.translate(edge*(.8+Math.sin(i*5)),y)
          c.rotate(Math.sin(i*6.5))
          polygon(c,[[0,0],[6,-3],[17,1],[7,2]],i%3?'#569271aa':'#f7dc8d')
          c.restore()
        } else {
          polygon(c,[[0,y-6],[edge,y],[0,y+6]],i%3?'#b85638':'#175963')
          disc(c,edge*1.45,y,1.4,'#fff1c0')
        }
      }
    }
    c.restore()
  }
  c.restore()
}

// 游乐棚的扇贝檐口、庭院灯笼和落日沙海，均只绘入静态底图。
function decorate(c,w,h,top,variant) {
  c.save()
  const k = Math.min(w/360,top/85)
  const glaze = c.createLinearGradient(0,top,0,h)
  glaze.addColorStop(0,'#fff4d158')
  glaze.addColorStop(.29,'#ffefd600')
  glaze.addColorStop(1,['#9b513733','#194f4940','#9a424347'][variant])
  c.fillStyle = glaze
  c.fillRect(0,top,w,h-top)

  if (variant===0) {
    const count = Math.max(10,Math.round(w/35))
    const width = w/count
    c.shadowColor = '#70412659'
    c.shadowBlur = 5*k
    c.shadowOffsetY = 4*k
    for (let i=0; i<count; i++) {
      const x = (i+.5)*width
      const y = Math.min(width*.38,13*k)
      c.beginPath()
      c.ellipse(x,0,width*.51,y,0,0,Math.PI)
      c.fillStyle = i%2 ? '#fff4cd' : '#dd593c'
      c.fill()
    }
    c.shadowColor = 'transparent'
    for (const x of [.23,.75]) {
      c.fillStyle = '#7d5333'
      c.fillRect(x*w-1,0,2,top*.22)
      disc(c,x*w,top*.22,6*k,'#b96a35')
      disc(c,x*w,top*.22,4*k,'#fff6b8')
    }
  } else if (variant===1) {
    for (const [x,y] of [[.16,.36],[.82,.25],[.91,.43]]) {
      c.save()
      c.translate(x*w,y*top)
      c.scale(k,k)
      c.fillStyle = '#674331'
      c.fillRect(-.65,-top*y/k,1.3,top*y/k+22)
      c.fillRect(-5,-12,10,24)
      c.fillStyle = '#da673d'
      c.fillRect(-2,13,4,7)
      for (let i=-2;i<=2;i++) {
        c.beginPath()
        c.ellipse(0,i*3.8,10-i*i,3,0,0,Math.PI*2)
        c.fillStyle = i < 0 ? '#e78b49' : '#c3422c'
        c.fill()
        c.fillStyle = '#ffdfa0'
        c.fillRect(-3.5,i*3.8-2,2,3)
      }
      c.restore()
    }
    for (let i=0;i<24;i++) {
      const x = (i%2 ? w : 0)+(i%2 ? -1 : 1)*(8+i*13%50)*k
      const y = top+(h-top)*(i*.619%1)
      c.save()
      c.translate(x,y)
      c.rotate(i*2)
      c.beginPath()
      c.ellipse(0,0,4*k,1.7*k,0,0,Math.PI*2)
      c.fillStyle = i%3 ? '#fff6da' : '#eb9783'
      c.fill()
      c.restore()
    }
  } else {
    for (let i=0;i<17;i++) {
      const x = w*(i*.618%1)
      const y = top*(.07+i*.379%1*.32)
      const s = (i%4 ? .8 : 1.9)*k
      polygon(c,[[x-s,y],[x-s*.2,y-s*.3],[x,y-s*1.5],[x+s*.2,y-s*.3],[x+s,y],[x,y+s]],'#fffac6')
    }
    for (let i=0; i<7;i++) {
      c.beginPath()
      const y = h-i*6*k
      c.moveTo(0,y-16*k)
      c.bezierCurveTo(w*.13,y-66*k,w*.15,y+40*k,w*.35,y+44*k)
      c.moveTo(w,y-37*k)
      c.bezierCurveTo(w*.83,y-48*k,w*.83,y+35*k,w*.62,y+44*k)
      c.lineWidth = k*2
      c.strokeStyle = i%2 ? '#ffeead88' : '#c9603b54'
      c.stroke()
    }
  }
  c.restore()
}
