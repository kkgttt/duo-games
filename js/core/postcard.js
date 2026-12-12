import {el, toast} from './ui.js'
import {GAMES} from '../games/registry.js'

// 仅接收游戏的绘制结果和受控字段，不抓取页面、用户昵称、邀请或聊天。
export function createPostcard(instance, game, st) {
  let moment = null
  try { moment = instance?.postcard?.() } catch { /* 极端断线时保留比分卡 */ }
  const source = moment?.canvas || game?.querySelector('.stage canvas')
  const art = el('canvas', {width: 1080, height: 820, class: 'postcard', 'aria-label': GAMES[st.game].name + ' · 本局纪念图'})
  const g = art.getContext('2d')
  const ink = '#163d36'
  g.fillStyle = '#fff6dd'
  g.fillRect(0, 0, 1080, 820)
  g.strokeStyle = '#cc9251'
  g.lineWidth = 3
  g.strokeRect(17, 17, 1046, 786)
  g.fillStyle = ink
  g.font = 'bold 43px serif'
  g.fillText(GAMES[st.game].name, 50, 80)
  g.textAlign = 'right'
  g.font = 'bold 28px serif'
  g.fillText('灯塔小屋  /  双人桌游馆', 1026, 76)
  const gradient = g.createLinearGradient(0, 110, 0, 690)
  gradient.addColorStop(0, '#15463f')
  gradient.addColorStop(1, '#276c63')
  g.fillStyle = gradient
  g.fillRect(48, 110, 984, 566)
  for (let i = 1; i < 32; i++) {
    const x = 72 + ((i * 79) % 920), y = 140 + ((i * 91) % 490)
    g.fillStyle = i%3 ? '#fffcda85' : '#f2bd5f'
    g.fillRect(x-6, y-1, 14, 3)
    g.fillRect(x, y-6, 3, 14)
  }
  g.textAlign = 'center'
  if (source?.width && source?.height) {
    const scale = Math.min(984 / source.width, 566 / source.height)
    const w = source.width * scale, h = source.height * scale
    g.drawImage(source, 540-w/2, 393-h/2, w, h)
  } else {
    g.font = 'bold 68px serif'
    g.fillStyle = '#ffd982'
    g.fillText(st.winner === 'team-win' ? '一起完成了！' : st.scores.host + '  :  ' + st.scores.guest, 540, 405)
  }
  g.fillStyle = ink
  g.font = 'bold 33px serif'
  const caption = moment?.caption || (GAMES[st.game].theme + ' · 第 ' + st.round + ' 局')
  g.fillText(caption, 540, 729, 946)
  const stamp = new Date()
  g.font = '24px sans-serif'
  g.fillStyle = '#9a5432'
  g.fillText(stamp.getFullYear() + '  /  ' + (stamp.getMonth() + 1) + '  /  ' + stamp.getDate(), 540, 777)
  return art
}

export function postcardButtons(canvas, gameId) {
  let file
  const save = el('button', {class:'btn postcard-save', disabled:true, onclick: () => {
    const link = el('a', {href: URL.createObjectURL(file), download: GAMES[gameId].name + '·纪念图.png'})
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }}, '保存纪念图')
  const share = el('button', {class:'btn', hidden:true, onclick: async () => {
    try { await navigator.share({files:[file]}) }
    catch (e) { if (e.name !== 'AbortError') toast('可先保存，再从相册分享') }
  }}, '分享图片')
  canvas.toBlob(blob => {
    if (!blob) return
    file = typeof File === 'function' ? new File([blob], '纪念图.png', {type:'image/png'}) : blob
    save.disabled = false
    try { share.hidden = !navigator.canShare?.({files:[file]}) } catch { share.hidden = true }
  }, 'image/png')
  return el('div', {class:'souvenir-actions'}, save, share)
}
