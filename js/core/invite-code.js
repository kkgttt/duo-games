// 短邀请在设备上直接编码，不向二维码服务发送房间信息。
// QR 版本 10-L，字节模式，掩码 0，四个 Reed-Solomon 块。
function mul(a, b) {
  let n = 0
  while (b) {
    if (b & 1) n ^= a
    a = (a << 1) ^ (a & 128 ? 0x11d : 0)
    b >>= 1
  }
  return n
}

function parity(bytes) {
  let polynomial = [1]
  for (let n = 0, r = 1; n < 18; n++, r = mul(r, 2)) {
    const prev = polynomial
    polynomial = prev.concat(0).map((v, i) => v ^ mul(prev[i-1] || 0, r))
  }
  const block = bytes.concat(Array(18).fill(0))
  for (let i = 0; i < bytes.length; i++) {
    const factor = block[i]
    polynomial.forEach((v, j) => { block[i+j] ^= mul(v, factor) })
  }
  return block.slice(-18)
}

function codewords(url) {
  // URL 序列化后非 ASCII 字符均已百分号转义。
  if (/[^\x20-\x7e]/.test(url) || url.length > 271) throw new Error('请复制邀请链接')
  const bits = []
  const put = (v, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((v >> i) & 1)
  }
  put(4, 4)
  put(url.length, 16)
  for (const c of url) put(c.charCodeAt(0), 8)
  put(0, 4)
  const data = []
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i,i+8).reduce((a,v) => 2*a+v, 0))
  for (let i = 0; data.length < 274; i++) data.push(i%2 ? 17 : 236)
  const blocks = [68,68,69,69].map(size => data.splice(0,size))
  bits.length = 0
  for (const parts of [blocks, blocks.map(parity)]) {
    for (let i = 0; i < parts[3].length; i++) {
      for (const part of parts) if (i < part.length) put(part[i],8)
    }
  }
  return bits
}

export function inviteMatrix(url) {
  const n = 57
  const grid = Array.from({length:n},()=>Array(n).fill(null))
  const draw = (x,y,v) => {
    if (x >= 0 && x < n && y >= 0 && y < n) grid[y][x] = +v
  }
  const square = (x,y,r) => {
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        const d = Math.max(Math.abs(i),Math.abs(j))
        draw(x+i,y+j,r === 4 ? d !== 2 && d !== 4 : d !== 1)
      }
    }
  }
  for (let i = 0; i < n; i++) {
    draw(i,6,1-i%2)
    draw(6,i,1-i%2)
  }
  square(3,3,4)
  square(n-4,3,4)
  square(3,n-4,4)
  for (const x of [6,28,50]) for (const y of [6,28,50]) {
    if (x === 28 || y === 28 || x === 50 && y === 50) square(x,y,2)
  }
  const bit = i => (0x77c4 >> i) & 1
  for (let i = 0; i < 8; i++) {
    draw(8,i < 6 ? i : i+1,bit(i))
    draw(n-1-i,8,bit(i))
  }
  for (let i = 8; i < 15; i++) {
    draw(i === 8 ? 7 : 14-i,8,bit(i))
    draw(8,n-15+i,bit(i))
  }
  draw(8,n-8,1)
  let rem = 10
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ (rem & 2048 ? 0x1f25 : 0)
  const ver = (10 << 12) | rem
  for (let i = 0; i < 18; i++) {
    const a = n-11+i%3, b = Math.floor(i/3)
    draw(a,b,ver >> i & 1)
    draw(b,a,ver >> i & 1)
  }
  const bits = codewords(url)
  let k = 0, up = true
  for (let x = n-1; x > 0; x -= 2) {
    if (x === 6) x--
    for (let i = 0; i < n; i++) {
      const y = up ? n-1-i : i
      for (const col of [x,x-1]) {
        if (grid[y][col] === null) draw(col,y,bits[k++] ^ ((col+y)%2 === 0))
      }
    }
    up = !up
  }
  if (k !== bits.length) throw new Error('二维码编码失败')
  return grid
}

export function inviteCode(url) {
  const grid = inviteMatrix(url)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 520
  canvas.className = 'invite-code'
  canvas.setAttribute('aria-label','邀请二维码')
  const g = canvas.getContext('2d')
  g.fillStyle = 'white'
  g.fillRect(0,0,520,520)
  g.fillStyle = '#102924'
  grid.forEach((row,y) => row.forEach((v,x) => {
    if (v) g.fillRect(8*(x+4),8*(y+4),8,8)
  }))
  return canvas
}
