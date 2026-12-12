// 手绘牌面。每张原稿为 100 × 100 的局部坐标，翻开时再绘制。
const ink = '#213f3e'
const snow = '#fff8db'
const coral = '#f46751'
const red = '#df4351'
const gold = '#ffbe39'
const lemon = '#ffe665'
const green = '#58ae79'
const mint = '#a4d976'
const blue = '#478bc8'
const sky = '#85d6de'
const navy = '#39497f'
const plum = '#995ca4'

export const THEMES = [
  {name: '水果', back: '#28755e', faces: ['苹果', '橘子', '柠檬', '葡萄', '西瓜', '草莓', '樱桃', '猕猴桃']},
  {name: '海岸', back: '#2c7590', faces: ['小鱼', '帆船', '贝壳', '海星', '灯塔', '螃蟹', '鲸鱼', '船锚']},
  {name: '星空', back: '#575080', faces: ['弯月', '太阳', '火箭', '土星', '彗星', '星星', '望远镜', '宇航员']}
]

export function paintCard(canvas, variant, id) {
  const ctx = canvas.getContext('2d')
  ctx.setTransform(canvas.width / 100, 0, 0, canvas.height / 100, 0, 0)
  ctx.clearRect(0, 0, 100, 100)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  function draw(shape, color, weight) {
    if (color) {
      ctx.fillStyle = color
      ctx.fill(shape)
    }
    if (weight) {
      ctx.strokeStyle = typeof weight === 'number' ? ink : weight
      ctx.lineWidth = typeof weight === 'number' ? weight : 3
      ctx.stroke(shape)
    }
  }
  function path(d, color, weight = 3.5) {
    draw(new Path2D(d), color, weight)
  }
  function line(d, color = ink) {
    path(d, null, color)
  }
  function dot(x, y, r, color = ink, stroke = 0) {
    const shape = new Path2D()
    shape.arc(x, y, r, 0, Math.PI * 2)
    draw(shape, color, stroke)
  }
  function twinkle(x, y, size) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size, size)
    path('M0 -10 Q2 -2 9 0 Q2 2 0 10 Q-2 2 -9 0 Q-2 -2 0 -10Z', gold, 2)
    ctx.restore()
  }
  function leaf(x, y) {
    ctx.save()
    ctx.translate(x, y)
    path('M0 0 Q-2 -16 24 -15 Q20 5 0 0Z', green, 3)
    ctx.restore()
  }

  switch (THEMES[variant].faces[id]) {
    case '苹果':
      path('M49 30 C14 12 5 56 29 81 Q38 90 50 83 Q66 92 77 72 C96 32 72 18 49 30Z', coral)
      line('M49 34 Q52 17 41 12')
      leaf(51, 24)
      line('M27 48 Q26 41 34 38', snow)
      break
    case '橘子':
      dot(50, 53, 33, gold, 3.5)
      leaf(46, 26)
      line('M46 26 L40 15 M39 28 Q46 26 54 31')
      line('M27 47 Q28 40 34 37', snow)
      for (const [x, y] of [[57, 72], [66, 65], [69, 55], [54, 61]]) dot(x, y, 2, coral)
      break
    case '柠檬':
      path('M23 68 C12 22 62 24 71 15 Q85 9 83 27 C92 67 44 79 35 80 Q14 93 23 68Z', lemon)
      line('M32 52 Q36 40 50 36', snow)
      line('M60 61 l3 -3 M71 48 l1 -3', '#be7929')
      leaf(40, 25)
      break
    case '葡萄':
      line('M49 40 Q53 24 39 13')
      leaf(50, 25)
      for (const [x, y] of [[50, 77], [38, 59], [62, 59], [28, 40], [73, 40], [50, 41]]) {
        dot(x, y, 13, plum, 3)
        dot(x - 4, y - 4, 2.5, snow)
      }
      break
    case '西瓜':
      path('M11 35 Q12 89 54 83 Q91 81 90 30Z', green)
      path('M13 35 Q17 73 52 73 Q81 72 88 31Z', mint, 0)
      path('M11 35 Q23 65 51 66 Q78 63 90 30Z', coral, 3)
      line('M30 44 l2 4 M44 52 l1 4 M58 51 l-1 4 M71 42 l-2 4 M51 40 v3')
      break
    case '草莓':
      path('M51 28 C10 18 12 63 45 85 Q51 90 59 82 C90 54 89 20 51 28Z', red)
      path('M49 27 L31 13 L36 25 L22 31 L41 34 L47 46 L55 32 L76 30 L63 23 L69 12Z', green)
      line('M32 45 l1 3 M39 59 l2 3 M50 69 v3 M53 51 v3 M66 44 l-2 3 M62 57 l-1 3', lemon)
      break
    case '樱桃':
      line('M28 65 Q51 41 52 14 Q75 40 71 61')
      leaf(57, 28)
      dot(32, 66, 19, red, 3.5)
      dot(69, 60, 18, coral, 3.5)
      line('M21 63 q1 -6 7 -6 M59 58 q1 -5 6 -6', snow)
      break
    case '猕猴桃':
      dot(49, 50, 37, '#b27a44', 3.5)
      dot(49, 50, 31, mint, 2)
      dot(49, 50, 12, snow)
      for (let i = 0; i < 12; i++) {
        dot(49 + 18 * Math.cos(i * Math.PI / 6), 50 + 18 * Math.sin(i * Math.PI / 6), 2.5)
      }
      break
    case '小鱼':
      path('M42 37 Q48 16 67 27 L61 42 M73 48 L90 31 L86 50 L90 69 L71 58', gold)
      path('M9 53 Q34 7 76 53 Q45 92 9 53Z', coral)
      line('M37 35 Q48 51 36 69')
      path('M46 49 L60 43 Q58 60 47 59', gold, 2.5)
      dot(28, 49, 4)
      dot(17, 28, 5, sky, 2)
      break
    case '帆船':
      path('M13 64 L88 64 L74 80 L28 80Z', coral)
      path('M45 14 Q34 39 16 58 L45 58Z', gold)
      path('M52 28 Q74 44 80 58 H52Z', sky)
      path('M51 11 L71 17 L51 23Z', red, 2.5)
      line('M10 82 q10 7 20 0 t20 0 t20 0 t20 0', blue)
      break
    case '贝壳':
      path('M38 77 Q-1 47 16 37 Q15 22 33 24 Q40 9 51 20 Q66 10 72 29 Q86 29 84 40 Q95 55 61 77 L64 85 H35Z', '#ff9985')
      line('M17 37 L43 75 M33 24 L46 74 M51 20 L50 75 M72 29 L54 75 M84 40 L57 75', '#b54949')
      dot(51, 68, 11, snow, 2.5)
      break
    case '海星':
      path('M41 36 Q53 -12 61 37 Q110 34 68 59 Q86 101 50 72 Q9 105 31 58 Q-11 30 41 36Z', coral)
      for (const [x, y] of [[52, 34], [50, 52], [30, 46], [70, 46], [39, 66], [62, 66]]) dot(x, y, 3.5, lemon)
      break
    case '灯塔':
      path('M37 23 H62 V41 H37Z', lemon)
      path('M29 24 L50 9 L70 24Z M39 41 H60 L69 84 H28Z', coral)
      path('M36 54 H62 L66 68 H33Z', snow, 2)
      line('M30 41 H69 M26 30 l-13 -4 M74 30 l14 -4 M43 27 v11 M56 27 v11')
      path('M11 85 Q21 76 31 83 T52 83 T72 83 Q85 78 91 87Z', sky, 2)
      break
    case '螃蟹':
      line('M34 58 L18 53 L13 44 M66 58 L82 53 L87 44 M27 61 L13 68 L9 77 M36 69 L22 77 L20 83 M73 61 L87 68 L91 77 M64 69 L78 77 L80 83')
      path('M16 17 L18 32 L31 24 Q39 43 18 47 Q0 42 16 17Z M84 17 L82 32 L69 24 Q61 43 82 47 Q100 42 84 17Z', coral)
      path('M23 57 C22 34 78 34 77 57 C78 81 22 81 23 57Z', coral)
      for (const x of [39, 61]) {
        dot(x, 43, 8, snow, 2.5)
        dot(x, 43, 3.5)
      }
      line('M45 61 q5 6 10 0')
      break
    case '鲸鱼':
      path('M11 52 C18 24 56 31 63 58 Q83 67 70 37 Q79 34 84 42 L93 32 C95 91 27 102 11 63Z', blue)
      path('M11 59 Q23 64 37 58 Q38 72 61 78 Q24 88 11 63Z', snow, 2)
      dot(28, 49, 3.8)
      line('M31 27 Q27 13 17 17 M38 26 Q41 11 52 17', sky)
      break
    case '船锚':
      dot(50, 21, 11, gold, 3)
      dot(50, 21, 4, snow, 2)
      path('M45 32 H55 V40 H69 V49 H55 V76 Q73 73 74 62 L67 61 L85 48 L89 68 L83 66 Q80 81 50 90 Q21 81 17 66 L11 68 L15 48 L33 61 L26 62 Q27 73 45 76 V49 H31 V40 H45Z', blue)
      break
    case '弯月':
      path('M52 11 C-5 20 12 105 68 81 Q82 75 88 59 C46 80 25 34 52 11Z', gold)
      twinkle(65, 36, 1.4)
      twinkle(83, 19, 0.74)
      break
    case '太阳':
      for (let i = 0; i < 12; i++) {
        ctx.save()
        ctx.translate(50, 50)
        ctx.rotate(i * Math.PI / 6)
        line('M0 31 l-2 10', coral)
        ctx.restore()
      }
      dot(50, 50, 25, gold, 3.5)
      dot(40, 47, 3)
      dot(60, 47, 3)
      line('M43 56 q7 9 14 0')
      break
    case '火箭':
      path('M27 65 Q15 63 11 87 Q38 89 37 73Z', gold)
      path('M32 39 L11 55 L30 58 M59 68 L49 89 L41 71Z', red)
      path('M23 57 Q42 11 84 14 Q87 55 42 74Z', sky)
      path('M58 19 Q70 12 84 14 Q87 29 80 40Z', coral)
      dot(54, 44, 10, snow, 3)
      dot(54, 44, 6, blue)
      twinkle(23, 22, 0.87)
      break
    case '土星':
      dot(50, 49, 30, plum, 3)
      line('M29 33 Q49 34 60 23 M39 74 Q62 72 76 55', '#f9a9c7')
      path('M19 51 C-9 72 15 83 61 60 Q106 37 81 31 C94 37 1 80 19 51Z', gold, 2.6)
      twinkle(18, 18, 0.85)
      break
    case '彗星':
      path('M15 48 Q28 33 90 10 L74 32 L88 30 L62 54 L74 53 L48 79Z', gold)
      dot(34, 63, 23, coral, 3.5)
      dot(24, 63, 5, red)
      dot(39, 52, 3, red)
      twinkle(28, 19, 0.85)
      line('M80 75 L88 67 M65 86 L70 81')
      break
    case '星星':
      path('M50 10 L63 36 L91 41 L70 61 L75 89 L49 75 L24 87 L29 58 L9 38 L38 35Z', lemon)
      dot(41, 51, 3)
      dot(59, 51, 3)
      line('M45 59 q5 6 10 0')
      twinkle(82, 19, 0.86)
      break
    case '望远镜':
      line('M49 49 L26 86 M49 49 L51 87 M49 49 L74 86')
      path('M13 53 L36 42 L41 54 L18 65Z', gold)
      path('M26 42 L68 14 L84 44 L37 60Z', blue)
      path('M64 15 L75 10 L90 43 L80 48Z M9 53 L16 49 L24 65 L15 68Z', gold)
      dot(49, 57, 6, coral, 3)
      twinkle(23, 21, 0.91)
      break
    case '宇航员':
      path('M16 42 H8 V60 H21 M81 42 H92 V60 H81 M73 25 L82 11', coral)
      dot(82, 12, 5, coral, 2.5)
      dot(50, 49, 35, snow, 3.5)
      path('M24 45 C27 29 73 29 76 45 Q80 71 50 69 Q20 70 24 45Z', navy, 3)
      line('M34 48 Q35 42 44 41', sky)
      twinkle(62, 53, 0.86)
      path('M32 80 H68 V89 H32Z', coral, 3)
      break
  }
}

// 同一套牌共用一张烫金原版，无论牌面是什么都不会透出线索。
export function gildedBack(variant) {
  const card = document.createElement('canvas')
  card.width = card.height = 200
  const ctx = card.getContext('2d')
  ctx.scale(2, 2)
  const colors = [
    ['#39735c', '#155e53', '#bee095'],
    ['#3e93a0', '#144568', '#a2ece3'],
    ['#795a94', '#29285e', '#e3c0fb']
  ][variant]
  function shape(d, fill, stroke, weight = 1) {
    const path = new Path2D(d)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill(path)
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = weight
      ctx.stroke(path)
    }
  }
  function disc(x, y, r, fill) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const foil = ctx.createLinearGradient(0, 0, 60, 94)
  foil.addColorStop(0, '#e7b44c')
  foil.addColorStop(0.36, '#fff8c1')
  foil.addColorStop(0.64, '#edbc64')
  foil.addColorStop(1, '#ffdc86')
  const ink = ctx.createLinearGradient(0, 0, 100, 94)
  ink.addColorStop(0, colors[0])
  ink.addColorStop(1, colors[1])
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, 100, 100)
  for (let i = 0; i < 26; i++) {
    ctx.save()
    ctx.translate(50, 50)
    ctx.rotate(i * Math.PI / 13)
    shape('M0 0 L-3 66 L3 66 Z', '#fff6b611')
    ctx.restore()
  }
  shape('M17 6 H83 Q94 6 94 17 V83 Q94 94 83 94 H17 Q6 94 6 83 V17 Q6 6 17 6Z', null, foil, 1.8)
  for (let corner = 0; corner < 4; corner++) {
    shape('M15 9 Q17 15 22 16 Q17 16 15 23 Q14 17 9 16 Q14 15 15 9', foil)
    shape('M23 11 Q29 9 36 11 M88 25 Q90 32 88 39', null, colors[2], 1.3)
    shape('M40 16 Q48 13 50 8 Q52 13 60 16 Q52 18 50 23 Q48 18 40 16', null, foil, 1.4)
    disc(50, 16, 2, foil)
    disc(25, 24, 1.4, foil)
    ctx.translate(100, 0)
    ctx.rotate(Math.PI / 2)
  }
  disc(50, 50, 27, foil)
  disc(50, 50, 25, colors[1])
  disc(50, 50, 23.5, colors[0])
  if (variant === 0) {
    shape('M51 45 C25 31 32 70 47 67 Q50 66 53 67 C68 69 76 31 51 45 Z', foil, colors[1], 1.5)
    shape('M50 48 Q49 40 41 35 M49 41 Q52 30 63 34 Q59 43 49 41', colors[2], colors[1], 1.7)
    shape('M44 48 Q39 50 41 56', null, snow, 2.4)
  } else if (variant === 1) {
    shape('M35 54 L49 30 V54 Z M53 35 L65 53 H53Z M33 57 H68 L61 64 H40Z', foil)
    shape('M35 67 Q40 63 45 67 Q50 63 55 67 Q60 63 65 67', null, colors[2], 1.8)
  } else {
    shape('M51 29 C33 50 49 60 68 52 C59 79 26 68 33 46 Q37 33 51 29', foil)
    shape('M59 31 Q60 40 69 41 Q60 42 59 50 Q58 42 49 41 Q58 40 59 31', snow)
    disc(54, 62, 1.7, snow)
  }
  return card
}
