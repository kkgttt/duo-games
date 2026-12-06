// 人机（虚拟客人）：房主端本地生成一个假 peer，占客人座位、自动准备，
// 它的动作直接喂给房主的对局逻辑——不需要第二个真实设备，也不用改联机层。
// 各游戏自己实现 AI（js/games/<id>/bot.js），通过 ctx.bot / ctx.botSend / ctx.botUserState 接入。

export const BOT_LEVELS = [
  {id: 'normal', label: '普通'},
  {id: 'hard', label: '困难'}
]

export const BOT_PROFILE = {name: '人机', avatar: '🤖'}

export function createBotId() {
  return 'bot-' + Math.random().toString(36).slice(2, 10)
}

/** 人机的「用户状态」本地仓库：游戏通过 ctx.userState().get(botId) 读它（球拍位置等） */
export function createBotStore(id) {
  const values = new Map()
  const subs = new Set()
  return {
    id,
    get(namespace) {
      return values.get(namespace)
    },
    set(namespace, value) {
      values.set(namespace, value)
      for (const fn of [...subs]) fn(value, {userId: id})
    },
    onChange(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    clear() {
      values.clear()
      subs.clear()
    }
  }
}
