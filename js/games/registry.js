// 游戏注册表：大厅卡片与房间内切换都用它
export const GAMES = {
  gomoku: {
    id: 'gomoku',
    name: '五子棋',
    desc: '黑白轮流落子，先连成五子者胜',
    tag: '回合制',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/gomoku/bot.js）
    hasFirstMover: true, // 有先后手（准备阶段可交换）
    load: () => import('./gomoku/index.js')
  },
  airhockey: {
    id: 'airhockey',
    name: '桌面冰球',
    desc: '实时对抗，把球打进对方球门，先得 7 分获胜',
    tag: '实时',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/airhockey/bot.js）
    load: () => import('./airhockey/index.js')
  },
  drawguess: {
    id: 'drawguess',
    name: '你画我猜',
    desc: '一人画、一人猜，轮流上场，猜得越快分越高',
    tag: '创意',
    matchTarget: 2,
    hasFirstMover: true, // 有先后手（谁先画；准备阶段可交换）
    load: () => import('./drawguess/index.js')
  },
  blockbattle: {
    id: 'blockbattle',
    name: '方块对战',
    desc: '消行把垃圾行塞给对手，别让方块顶到顶',
    tag: '对战',
    matchTarget: 2,
    load: () => import('./blockbattle/index.js')
  },
  snake: {
    id: 'snake',
    name: '贪吃蛇对战',
    desc: '两条蛇抢同一份食物，撞墙、撞自己、撞对方都算输',
    tag: '实时',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/snake/bot.js）
    load: () => import('./snake/index.js')
  }
}

export const GAME_LIST = Object.values(GAMES)

export function isGameId(id) {
  return Boolean(id && Object.prototype.hasOwnProperty.call(GAMES, id))
}
