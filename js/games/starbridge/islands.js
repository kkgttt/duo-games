import {LEVELS, litCells, maskAt} from './logic.js'

const seas = [
  ['#102c46','#11707a','#308277','#123b4c','#48a29a'],
  ['#112443','#326083','#3d7090','#163250','#88aec0'],
  ['#181e46','#514b82','#414573','#1c254d','#9196cd']
]
const gold = '#ffdb8a'
const ivory = '#fff1bb'

function poly(c, color, points) {
  c.fillStyle = color
  c.beginPath()
  for (const [x,y] of points) c.lineTo(x,y)
  c.closePath()
  c.fill()
}

function dot(c, x, y, radius, color, height = radius) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, radius, height, 0, 0, Math.PI * 2)
  c.fill()
}

function star(c, x, y, size) {
  const s = size * 0.22
  poly(c, ivory, [[x-size,y],[x-s,y-s],[x,y-size*1.3],[x+s,y-s],[x+size,y],[x+s,y+s],[x,y+size*1.3],[x-s,y+s]])
}

function island(c, x, y, k, tower = false) {
  c.save()
  c.translate(x,y)
  c.scale(k,k)
  dot(c,0,4,43,'#baf3da66',5)
  dot(c,0,3,38,'#14334e',5)
  poly(c, '#102c40', [[-38,3],[-29,-7],[-14,-12],[6,-15],[27,-9],[37,3],[9,6]])
  poly(c, '#9bb170', [[-31,-5],[-13,-14],[6,-16],[24,-10],[11,-5],[-14,-3]])
  poly(c, '#246960', [[-30,-4],[2,-9],[15,-4],[-12,0]])
  for (const [a,b,h] of [[-20,-8,20],[-12,-9,29],[17,-8,20],[24,-6,14]]) {
    poly(c, '#082e38', [[a-6,b],[a,b-h],[a+6,b]])
    poly(c, '#44876a', [[a-5,b-3],[a,b-h],[a,b-4]])
  }
  if (tower) {
    poly(c, ivory, [[-4,-12],[0,-53],[9,-53],[13,-12]])
    for (const p of [0,1]) {
      const a = -23-p*17
      poly(c,'#dd5637',[[-3+p*2,a],[-2+p*2,a-8],[11-p*2,a-8],[12-p*2,a]])
    }
    poly(c,'#392d32', [[-5,-53],[14,-53],[12,-50],[-3,-50]])
    c.fillStyle = '#19253d'
    c.fillRect(-2,-66,13,13)
    c.fillRect(3,-20,4,8)
    c.fillStyle = '#ffdc72'
    c.fillRect(0,-64,9,10)
    poly(c,'#eb6339',[[-5,-66],[5,-74],[14,-66]])
    const glow = c.createRadialGradient(4,-59,1,4,-59,22)
    glow.addColorStop(0,'#fff5ac')
    glow.addColorStop(1,'#fee29900')
    dot(c,4,-59,22,glow)
    const beam = c.createLinearGradient(-122,0,4,0)
    beam.addColorStop(0,'#ffe59600')
    beam.addColorStop(1,'#ffe596a8')
    poly(c,beam,[[3,-62],[3,-56],[-122,-46],[-122,-83]])
  } else {
    c.fillStyle = '#f8cb87'
    c.fillRect(-5,-20,15,11)
    poly(c, '#ca553d', [[-8,-19],[2,-29],[12,-19]])
    c.fillStyle = '#243752'
    c.fillRect(0,-15,4,6)
  }
  c.restore()
}

export function boat(c,x,y,k) {
  c.save()
  c.translate(x,y)
  c.scale(k,k)
  c.fillStyle = '#16687160'
  c.beginPath()
  c.ellipse(0,16,30,6,0,0,Math.PI*2)
  c.fill()
  dot(c,0,18,32,'#ffdfac4f',3)
  dot(c,-5,24,18,'#ffdfac33',1.4)
  poly(c,'#18354a',[[-25,9],[24,7],[14,17],[-16,17]])
  poly(c,'#aa4730',[[-19,12],[19,9],[14,16],[-14,16]])
  for (let i=-2;i<3;i++) dot(c,i*5,12.6-i*.3,1.3,gold)
  poly(c,'#f2aa67',[[-26,8],[25,6],[21,10],[-22,12]])
  poly(c,ivory,[[-3,4],[-3,-26],[-24,4]])
  poly(c,'#ef7150',[[0,4],[0,-21],[20,3]])
  poly(c,'#ffce92',[[0,3],[0,-21],[5,-9]])
  poly(c,'#fff7ee',[[-4,-24],[-4,2],[-14,0]])
  c.fillStyle = '#432e28'
  c.fillRect(-3,-29,2,40)
  poly(c,gold,[[-1,-29],[12,-26],[-1,-22]])
  c.restore()
}

// 远山与水面仅在切换关卡、改变尺寸时绘制。岛的位置避开所有有效桥片。
export function paintIslands(c, w, h, level, board, cells, printing = false) {
  const [sky, dusk, water, deep, foam] = seas[Math.floor(level / 3)]
  const top = board.y
  const horizon = Math.max(24, top * 0.85)
  const gradient = c.createLinearGradient(0,0,0,h)
  const edge = Math.min(0.55,horizon / h)
  gradient.addColorStop(0, sky)
  gradient.addColorStop(edge, dusk)
  gradient.addColorStop(edge+0.01, water)
  gradient.addColorStop(1, deep)
  c.fillStyle = gradient
  c.fillRect(0,0,w,h)
  const size = Math.min(1.65, w/350)
  for (let i=1; i<54; i++) {
    const x = (i*0.61804%1)*w
    const y = (i*0.41171%1)*horizon*0.83
    if (i%9===0) star(c,x,y,2.7*size)
    else dot(c,x,y,i%3 ? 0.58*size : size,'#ffecb8a6')
  }
  for (const j of [0,1]) {
    c.fillStyle = j ? '#0a2a47ab' : '#7dd5c454'
    c.beginPath()
    c.moveTo(0,horizon)
    for (let i=0; i<=11; i++) {
      c.lineTo(i*w/11,horizon*(0.86 - (0.16-j*0.06)*Math.sin(i*2.34+j*4))+j*3)
    }
    c.lineTo(w,horizon)
    c.fill()
  }
  for (let i=1; i<=165; i++) {
    const x = (i*0.7169%1)*w
    const y = horizon+(i*0.38265%1)*(h-horizon)
    c.fillStyle = foam + (i%3 ? '80' : '41')
    c.fillRect(x,y,size*(3+i%14),size*(i%4 ? 1 : 1.6))
  }
  // 借水下的海床、波纹和岛屿倒影营造微缩沙盘纵深。
  const shade = c.createRadialGradient(w*.47,h*.4,0,w*.5,h*.56,Math.max(w,h)*.68)
  shade.addColorStop(0,'#64dcbf22')
  shade.addColorStop(.74,'#08264940')
  shade.addColorStop(1,'#04172eb3')
  c.fillStyle = shade
  c.fillRect(0,0,w,h)
  if (top>49) {
    const k = Math.min(size,horizon/81)
    dot(c,w*0.19,horizon*.4,17*k,gold)
    dot(c,w*0.19+6*k,horizon*.4-4*k,15*k,sky)
    if (!printing) island(c, w*0.79, horizon-1, k, true)
    else boat(c,w*.79,horizon-6,k*.8)
    island(c, w*0.28, horizon+4, k*.74)
    for (let i=1;i<16;i++) {
      const span = (16-i) * (1.5+Math.cos(i*2.4)) * k
      c.fillStyle = i%3 ? '#fff4b436' : '#ffde7d60'
      c.fillRect(w*.79-span*.5+k*5*Math.sin(i*2.6),horizon+(5+i*2.3)*k,span,k)
    }
  } else if (board.x>50) {
    island(c,board.x/2,h*.54,Math.min(size, board.x/98, h/163),true)
    island(c,w-board.x/2,h*.69,Math.min(size, board.x/90))
  }
  for (const [i,pos] of cells.entries()) {
    if (LEVELS[level].cells[i]) continue
    const x = board.x + pos.x
    const y = board.y + pos.y
    const k = board.w/440
    if ((i+level*3)%13===0) {
      boat(c,x,y,.89*k)
    } else if ((i+level*2)%10===4) {
      island(c,x,y+14*k,0.76*k)
    } else if (i%3===1) {
      star(c,x,y,5*k)
      dot(c,x+12*k,y+6*k,1.25*k,gold)
    } else {
      c.strokeStyle = foam
      c.lineWidth = k*1.6
      c.beginPath()
      for(let j=0;j<3;j++) c.arc(x+(j-1)*12*k,y+4*k,6*k,Math.PI,0)
      c.stroke()
    }
  }
  if (!printing && top>82) {
    island(c,w*.075,h-top*.42,Math.min(board.w/550,top/85))
    island(c,w*.94,h-top*.24,Math.min(board.w/380,top/82))
  }
  const space = h-top-board.w
  const side = space<28
  if (side && board.x<42) return
  const dx = Math.min(side ? (board.x-8)/10 : w/11, 59)
  const y = side ? h-.15*h : h-space*.52
  const middle = side ? board.x/2 : w/2
  c.save()
  c.strokeStyle = '#fff4bb92'
  c.setLineDash([3,4])
  c.lineWidth = 1.5
  c.beginPath()
  c.moveTo(middle-dx*4,y)
  c.lineTo(middle+dx*4,y)
  c.stroke()
  c.setLineDash([])
  for(let i=0;i<9;i++) {
    const x=middle+(i-4)*dx
    const r=dx*(i===level ? .33 : .15)
    dot(c,x,y,r,i<=level ? gold : deep)
    c.strokeStyle = i<=level ? ivory : foam
    c.stroke()
    if(i===level && dx>21) {
      c.fillStyle = deep
      c.font = 'bold '+Math.round(dx*.39)+'px serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(i+1,x,y+1)
    } else if(i<level) star(c,x,y,r*.7)
  }
  c.restore()
}

export function bridgePrint(state) {
  if (!state) return null
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 640
  const c = canvas.getContext('2d')
  const board = {x:260, y:134, w:440}
  const cells = Array.from({length:25}, (_,i)=>({x:i%5*88+44, y:Math.floor(i/5)*88+44}))
  const map = LEVELS[state.level]
  const lit = litCells(state)
  paintIslands(c,960,640,state.level,board,cells,true)
  island(c,114,350,2.3)
  island(c,824,402,2.3,true)
  for (const [i,cell] of map.cells.entries()) {
    if (!cell) continue
    const x = cells[i].x+board.x
    const y = cells[i].y+board.y
    const sun = cell.role === 'host'
    const wood = c.createLinearGradient(x-26,y-33,x+14,y+39)
    wood.addColorStop(0,sun ? '#ffdfa2' : '#d1edf7')
    wood.addColorStop(1,sun ? '#cb8243' : '#74a1c4')
    for (const d of [5,0]) {
      c.beginPath()
      c.moveTo(x,y-40+d)
      c.arcTo(x+40,y-40+d,x+40,y+d,9)
      c.arcTo(x+40,y+40+d,x,y+40+d,9)
      c.arcTo(x-40,y+40+d,x-40,y+d,9)
      c.arcTo(x-40,y-40+d,x,y-40+d,9)
      c.closePath()
      c.fillStyle = d ? '#092d43' : wood
      c.fill()
      c.strokeStyle = d ? '#092d43' : '#ffefb5'
      c.lineWidth = 1.4
      c.stroke()
    }
    for (let n=-28;n<=32;n+=9) {
      c.strokeStyle = '#543f3824'
      c.beginPath()
      c.moveTo(x-38,y+n+4)
      c.lineTo(x+38,y+n-5)
      c.stroke()
    }
    const mask = maskAt(state,i)
    const color = lit.has(i) ? '#ffe175' : '#30485a'
    for (const [dx,dy,bit] of [[0,-1,1],[1,0,2],[0,1,4],[-1,0,8]]) {
      if (!(mask&bit)) continue
      c.beginPath()
      c.moveTo(x,y)
      c.lineTo(x+dx*44,y+dy*44)
      c.strokeStyle = '#292932'
      c.lineWidth = 23
      c.stroke()
      c.strokeStyle = color
      c.lineWidth = 14
      c.stroke()
    }
    dot(c,x,y,13,color)
    dot(c,x,y,5,'#fff4c1')
    if (i===map.start || i===map.end) {
      c.fillStyle = '#fff2c6'
      c.fillRect(x-7,y+16,46,22)
      c.fillStyle = '#27394a'
      c.font = 'bold 16px sans-serif'
      c.fillText(i===map.start ? '入口' : '灯塔',x,y+33)
    }
  }
  const title = map.name.startsWith(map.chapter) ? map.name : map.chapter+' · '+map.name
  const badge = state.level === LEVELS.length-1 && state.result === 'team-win' ? '九座灯塔' : null
  return {canvas, badge, caption: title+' · 共转动 '+(map.budget-state.left)+' 次'}
}
