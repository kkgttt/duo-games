// 游戏注册表：大厅卡片与房间内切换都用它
import {fightLobbyPanel} from './fight/lobby.js'
import {pickBotLoadout} from './fight/loadout.js'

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
    hasBot: true, // 有人机（js/games/blockbattle/bot.js）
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
  },
  memory: {
    id: 'memory',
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
    name: '反应力抢答',
    desc: '灯变绿再拍，抢先拍的人得分；拍早了算抢跑扣分',
    tag: '反应',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/react/bot.js）
    load: () => import('./react/index.js')
  },
  fight: {
    id: 'fight',
    name: '大便超人',
    desc: '横版格斗：走、跳、拳脚、格挡闪避，上场前自己挑 3 个招式带',
    tag: '格斗',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/fight/bot.js）
    lobbyPanel: fightLobbyPanel, // 准备阶段：挑 3 个技能（js/games/fight/lobby.js）
    botLoadout: () => pickBotLoadout(), // 人机自己挑 3 个
    load: () => import('./fight/index.js')
  },
  tank: {
    id: 'tank',
    name: '坦克动荡',
    desc: '俯视角迷宫坦克对战：子弹撞墙会反弹，也会弹回来打到自己',
    tag: '射击',
    matchTarget: 2,
    hasBot: true, // 有人机（js/games/tank/bot.js）
    load: () => import('./tank/index.js')
  }
}

export const GAME_LIST = Object.values(GAMES)

export function isGameId(id) {
  return Boolean(id && Object.prototype.hasOwnProperty.call(GAMES, id))
}
