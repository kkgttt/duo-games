// 大便超人在准备阶段（房间页）的面板：自己挑 3 个技能带上场，并看看对方带了什么
import {el} from '../../core/ui.js'
import {store} from '../../core/storage.js'
import {SKILLS, LOADOUT_SIZE} from './logic.js'
import {readLoadout, saveLoadout, sameLoadout, loadoutNames} from './loadout.js'

/**
 * 返回一个卡片节点；只有大便超人的准备阶段会调用。
 * 自己的选择记在本地（下次进来还是它），同时同步给房间：房主直接写房间状态，客人发给房主。
 */
export function fightLobbyPanel({session, st, audio}) {
  const myRole = session.isHost ? 'host' : 'guest'
  const theirRole = myRole === 'host' ? 'guest' : 'host'
  const remote = st.loadout?.[myRole]
  // 房间里有记录就以房间为准（客人重连回来还是自己那套），没有就把本地的推上去
  let mine = Array.isArray(remote) && remote.length ? remote.slice(0, LOADOUT_SIZE).map(Number) : readLoadout(store)
  if (!sameLoadout(remote, mine)) session.setLoadout(mine)

  const theirs = st.loadout?.[theirRole]
  const theirText = Array.isArray(theirs) && theirs.length ? loadoutNames(theirs).join(' / ') : '还没选'

  const hint = el('div', {class: 'tiny muted'}, '')
  const setHint = () => {
    hint.textContent = `已选 ${mine.length} / ${LOADOUT_SIZE} 个，对局里按 1、2、3 放。` + (mine.length >= LOADOUT_SIZE ? '再点别的会顶掉最早选的那个。' : '')
  }
  setHint()

  const chips = SKILLS.map((skill) => {
    const chip = el(
      'button',
      {
        class: 'chip',
        type: 'button',
        'aria-pressed': String(mine.includes(skill.n)),
        title: `${skill.n} ${skill.name}`,
        onclick: () => {
          if (mine.includes(skill.n)) {
            if (mine.length <= 1) return // 至少留一个，其它的按默认补齐
            mine = mine.filter((n) => n !== skill.n)
          } else {
            mine = [...mine, skill.n].slice(-LOADOUT_SIZE)
          }
          saveLoadout(store, mine)
          session.setLoadout(mine)
          for (const [index, other] of SKILLS.entries()) {
            chips[index].setAttribute('aria-pressed', String(mine.includes(other.n)))
          }
          setHint()
          audio?.play('click')
        }
      },
      el('span', {class: 'skill-btn__n'}, String(skill.n)),
      skill.name
    )
    return chip
  })

  return el(
    'div',
    {class: 'card stack'},
    el('div', {class: 'card__title'}, `带哪 ${LOADOUT_SIZE} 个技能`),
    el('div', {class: 'loadout-grid'}, ...chips),
    hint,
    el('div', {class: 'tiny muted'}, `对方带：${theirText}`)
  )
}
