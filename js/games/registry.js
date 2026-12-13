// 游戏注册表：大厅卡片与房间内切换都用它
export const GAMES = {
  tide: {
    id:'tide', name:'潮汐历险记', category:'合作解谜', tag:'冒险', hasBot:true, cooperative:true,
    desc:'小狐爬上高台，水獭潜进水里，合力开启通往右岸的门。',
    chapters:['晨光海岸','风车森林','珊瑚洞穴','沉船遗迹','星光瀑布','灯塔之巅'],
    load:()=>import('./tide/index.js')
  },
  jelly: {
    id:'jelly', name:'软糖大乱斗', category:'动作技巧', tag:'派对', hasBot:true,
    desc:'冲撞或近身抓投，把对手送出平台三次。90 秒后比分高的一方赢。',
    load:()=>import('./jelly/index.js')
  },
  cafe: {
    id:'cafe', name:'海滨小食堂', category:'合作解谜', tag:'经营', hasBot:true, cooperative:true,
    desc:'两份订单分头做，取材、加工、装盘、出餐，三分钟赚够 800 贝币。',
    load:()=>import('./cafe/index.js')
  },
  lake: {
    id:'lake', name:'月光钓友', category:'聚会益智', tag:'休闲', hasBot:true, cooperative:true,
    desc:'轻点抛竿，有鱼时按住收线，张力太高要松手，大鱼一起钓。',
    load:()=>import('./lake/index.js')
  },
  volley: {
    id:'volley', name:'海獭沙滩排球', category:'动作技巧', tag:'竞技', hasBot:true,
    desc:'向落点移动起跳，靠近排球时按扣球，把球打到对方沙地上。',
    load:()=>import('./volley/index.js')
  },
  beacon: {
    id:'beacon', name:'灯塔密语', category:'合作解谜', tag:'推理', hasBot:false, cooperative:true,
    desc:'把你看见的线索告诉伙伴，用对方的线索解开自己的机关。',
    chapters:['群星航线','旗语密码','镜面折光','潮汐时刻','黄铜齿轮','终夜灯号'],
    load:()=>import('./beacon/index.js')
  },
  starbridge: {
    id: 'starbridge',
    name: '星桥搭档',
    desc: '两人转动日月桥片，连起一条通往灯塔的星路。',
    category: '合作解谜',
    tag: '合作',
    coverWide: 'starbridge-wide',
    cooperative: true,
    hasBot: true,
    matchTarget: 1,
    load: () => import('./starbridge/index.js')
  },
  rings: {
    id: 'rings',
    name: '纸上投环',
    desc: '按住蓄力，松手投环，五轮比拼谁离靶心更近。',
    category: '动作技巧',
    tag: '技巧',
    hasBot: true,
    matchTarget: 1,
    load: () => import('./rings/index.js')
  },
  gomoku: {
    id: 'gomoku',
    category: '棋盘策略',
    name: '五子棋',
    desc: '黑白轮流落子，先连成五子者胜',
    tag: '回合制',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/gomoku/bot.js）
    hasFirstMover: true, // 有先后手（准备阶段可交换）
    load: () => import('./gomoku/index.js')
  },
  reversi: {
    id: 'reversi',
    category: '棋盘策略',
    name: '黑白棋',
    desc: '夹住对方的棋子就翻成自己的，棋子多者胜',
    tag: '回合制',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/reversi/bot.js）
    hasFirstMover: true, // 有先后手（准备阶段可交换）
    load: () => import('./reversi/index.js')
  },
  dots: {
    id: 'dots',
    category: '棋盘策略',
    name: '点格棋',
    desc: '轮流连线围格子，围到的格子归自己，格子多者胜',
    tag: '回合制',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/dots/bot.js）
    hasFirstMover: true, // 有先后手（准备阶段可交换）
    load: () => import('./dots/index.js')
  },
  airhockey: {
    id: 'airhockey',
    category: '动作技巧',
    name: '桌面冰球',
    desc: '实时对抗，把球打进对方球门，先得 7 分获胜',
    tag: '实时',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/airhockey/bot.js）
    load: () => import('./airhockey/index.js')
  },
  drawguess: {
    id: 'drawguess',
    category: '聚会益智',
    name: '你画我猜',
    desc: '一人画、一人猜，轮流上场，猜得越快分越高',
    tag: '创意',
    matchTarget: 2,
    hasFirstMover: true, // 有先后手（谁先画；准备阶段可交换）
    load: () => import('./drawguess/index.js')
  },
  blockbattle: {
    id: 'blockbattle',
    category: '动作技巧',
    name: '方块对战',
    desc: '消行把垃圾行塞给对手，别让方块顶到顶',
    tag: '对战',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/blockbattle/bot.js）
    load: () => import('./blockbattle/index.js')
  },
  snake: {
    id: 'snake',
    category: '动作技巧',
    name: '贪吃蛇对战',
    desc: '两条蛇抢同一份食物，撞墙、撞自己、撞对方都算输',
    tag: '实时',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/snake/bot.js）
    load: () => import('./snake/index.js')
  },
  memory: {
    id: 'memory',
    category: '聚会益智',
    name: '记忆翻牌',
    desc: '轮流翻两张牌，图案一样就得分并继续翻，不一样换对方',
    tag: '回合制',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/memory/bot.js）
    hasFirstMover: true, // 有先后手（谁先翻；准备阶段可交换）
    load: () => import('./memory/index.js')
  },
  react: {
    id: 'react',
    category: '聚会益智',
    name: '反应力抢答',
    desc: '灯变绿再拍，抢先拍的人得分；亮出炸弹别拍，拍到扣分',
    tag: '反应',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/react/bot.js）
    load: () => import('./react/index.js')
  }
}

const editions = {
  tide:['潮汐森林','3–5 分钟','点一下让狐狸跳过小溪。'],
  jelly:['糖果乐园','90 秒','轻点软糖，试试弹性。',['摇晃轮船','甜甜圈工厂','融化冰川','云端弹床']],
  cafe:['海滨餐厅','3 分钟','按顺序点几次，叠出一个汉堡。',['汉堡店','寿司屋','甜品铺']],
  lake:['月光湖畔','自由时长','点水面，看看谁来咬钩。',['自由垂钓','三分钟挑战']],
  volley:['落日沙滩','2–3 分钟','点击沙滩，试着把球顶起来。',['快速五分','经典十一分','趣味道具赛']],
  beacon:['神秘灯塔','5–10 分钟','轻点灯塔，改变信号。'],
  starbridge: ['星空群岛', '3–6 分钟', '转动太阳桥片，给航线接上下一段。'],
  rings: ['海滨游乐场', '2 分钟', '按住蓄力，松手把木环投向靶心。', ['海湾码头', '青竹庭院', '落日沙丘']],
  gomoku: ['午后木棋桌', '5–10 分钟', '在交点落子，试着连成一条直线。'],
  reversi: ['森林棋盘', '5–10 分钟', '点亮起的位置，夹住并翻转白棋。'],
  dots: ['彩色手账', '4 分钟', '点最后一条边，围住纸上的小方格。'],
  airhockey: ['极光冰场', '90 秒起', '滑动球拍，把冰球打入对面的球门。', ['经典七分', '90 秒快赛']],
  drawguess: ['双人画室', '2 分钟', '试试画笔，画一颗星星给自己看。', ['猜词对战', '合作画册']],
  blockbattle: ['午夜霓虹街', '3 分钟', '移动方块，填满最下面一行。'],
  snake: ['糖果花园', '90 秒', '向果子滑动，让小蛇吃掉它。'],
  memory: ['童话收藏册', '3 分钟', '翻开两张卡，找出一样的图案。', ['水果', '海岸', '星空']],
  react: ['复古电玩厅', '1 分钟', '看到绿灯再拍，试试看你的反应。']
}
for (const [id, [theme, duration, demo, options]] of Object.entries(editions)) {
  Object.assign(GAMES[id], {theme, duration, demo, options})
}

export const TOWN_IDS = ['tide','jelly','cafe','lake','volley','beacon']
for (const id of TOWN_IDS) {
  Object.assign(GAMES[id], {town:true, matchTarget:1, landscape:['tide','jelly','volley'].includes(id),
    realtime:id!=='beacon', scene:'./art/box-'+id+'.webp'})
}
export const availableGames = town => GAME_LIST.filter(game=>town || !game.town)
export const GAME_LIST = Object.values(GAMES)

export function isGameId(id) {
  return Boolean(id && Object.prototype.hasOwnProperty.call(GAMES, id))
}

export function playableInMode(game, mode) {
  return Boolean(game && (mode !== 'solo' || game.hasBot))
}
