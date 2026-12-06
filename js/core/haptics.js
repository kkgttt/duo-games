import {store} from './storage.js'

// 震动反馈（仅移动端支持）
export const haptics = {
  buzz(pattern = 12) {
    if (!store.get('haptics')) return
    try {
      navigator.vibrate?.(pattern)
    } catch {
      /* 忽略 */
    }
  }
}
