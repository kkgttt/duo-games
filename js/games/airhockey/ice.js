// 同一尺寸只绘制一次的极光冰层。纹理使用独立的数列，避免影响发球随机性。
export function paintIce(width, height) {
  const layer = document.createElement('canvas')
  layer.width = Math.max(1, Math.ceil(width))
  layer.height = Math.max(1, Math.ceil(height))
  const g = layer.getContext('2d')
  g.scale(layer.width / 100, layer.height / 170)
  const sky = g.createLinearGradient(0, 0, 0, 170)
  sky.addColorStop(0, '#122c50')
  sky.addColorStop(0.24, '#155278')
  sky.addColorStop(0.53, '#247889')
  sky.addColorStop(0.82, '#274975')
  sky.addColorStop(1, '#202b54')
  g.fillStyle = sky
  g.fillRect(0, 0, 100, 170)
  let seed = 917
  function noise() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 250; i++) {
    const x = noise() * 100
    const y = noise() * 170
    const s = 0.08 + noise() * 0.31
    g.fillStyle = i % 4 ? '#dcffff65' : '#fefed1a8'
    g.fillRect(x - s, y, s * 2, s)
    if (i % 7 === 0) {
      g.fillRect(x, y - s * 3, s, s * 6)
      g.fillRect(x - s * 2, y, s * 5, s)
    }
  }
  for (let j = 0; j < 2; j++) {
    g.save()
    if (j) {
      g.translate(100, 170)
      g.rotate(Math.PI)
    }
    // 极光帘与薄冰下的山脊。
    for (let i = 0; i < 320; i++) {
      const x = i / 3
      const y = 35 + Math.sin(x / 15) * 7 + Math.sin(x / 9) * 3 + x * 0.12
      const light = g.createLinearGradient(x, y, x + 8, y - 32 - noise() * 19)
      light.addColorStop(0, '#8afbe900')
      light.addColorStop(0.1, j ? '#cfa5ff40' : '#60ffd756')
      light.addColorStop(0.42, '#42ebf128')
      light.addColorStop(1, '#4698fc00')
      g.strokeStyle = light
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + 9, y - 53)
      g.lineWidth = 0.51
      g.stroke()
    }
    g.beginPath()
    g.moveTo(0, 0)
    for (let i = 0; i <= 100; i += 2) {
      const h = Math.abs(i - 50) * (0.14 + noise() * 0.28)
      g.lineTo(i, h)
    }
    g.lineTo(100, 0)
    g.fillStyle = '#1228499c'
    g.fill()
    g.lineWidth = 0.2
    g.strokeStyle = '#ccffe980'
    g.stroke()
    g.restore()
  }
  for (let i = 0; i < 120; i++) {
    g.save()
    g.translate(noise() * 100, noise() * 170)
    g.rotate(noise() * 6)
    g.beginPath()
    g.arc(0, 0, noise() * 34, 0, 1.3)
    g.strokeStyle = '#d4faff14'
    g.lineWidth = noise() * 0.3 + 0.06
    g.stroke()
    g.restore()
  }
  // 冰层折射与球拍留下的弧形划痕只在尺寸变化时生成。
  for (let j=0;j<23;j++) {
    g.save()
    g.translate(noise()*100,noise()*170)
    g.rotate(noise()*6.28)
    const r=8+noise()*48
    for (let i=0;i<3;i++) {
      g.strokeStyle = i===1?'#ecfeff44':'#7cffff24'
      g.lineWidth=i===1?.17:.09
      g.beginPath()
      g.arc(0,0,r+i*.38,0,.38+noise()*.25)
      g.stroke()
    }
    g.restore()
  }
  const shine = g.createLinearGradient(16,0,114,68)
  for (const [at,c] of [[0,'#3cbfeb00'],[.19,'#72ffff22'],[.195,'#ffffff09'],[.4,'#fffaff19'],[.41,'#a9edff00'],[1,'#60d8ff23']]) shine.addColorStop(at,c)
  g.fillStyle=shine
  g.fillRect(0,0,100,170)
  return layer
}
