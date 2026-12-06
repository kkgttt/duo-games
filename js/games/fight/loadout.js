// 「带哪 3 个技能」的小工具：准备阶段的面板、对局里的技能栏、人机自动挑都用它
import {SKILLS, LOADOUT_SIZE, DEFAULT_LOADOUT, normalizeLoadout} from './logic.js'

export const LOADOUT_KEY = 'fightLoadout'

/** 读自己记着的选择（没记过就是默认那 3 个） */
export function readLoadout(store) {
  return normalizeLoadout(store.get(LOADOUT_KEY))
}

export function saveLoadout(store, list) {
  store.set(LOADOUT_KEY, normalizeLoadout(list))
}

export function sameLoadout(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return a.every((n, index) => Number(n) === Number(b[index]))
}

/** 技能编号 → 名字（不认识的丢掉） */
export function loadoutNames(list) {
  return normalizeLoadout(list).map((n) => SKILLS[n - 1].name)
}

/**
 * 人机自己挑 3 个：一个远程、一个近身、再随机补一个。
 * 这样它不会只带一堆打不到人的远程招式，也不会只带贴身的。
 */
export function pickBotLoadout(rng = Math.random) {
  const ranged = [3, 9, 4, 10, 8, 12, 1, 7, 2]
  const close = [11, 6, 5]
  const picked = [ranged[Math.floor(rng() * ranged.length)], close[Math.floor(rng() * close.length)]]
  const rest = SKILLS.map((skill) => skill.n).filter((n) => !picked.includes(n))
  picked.push(rest[Math.floor(rng() * rest.length)])
  return normalizeLoadout(picked)
}

export {LOADOUT_SIZE, DEFAULT_LOADOUT}
