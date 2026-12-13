import {store, AVATARS} from './storage.js'
import {el, modal, toast, confirmDialog} from './ui.js'
import {audio} from './audio.js'
import {portrait, glyph} from './portraits.js'
import {GAMES, isGameId} from '../games/registry.js'

export const LIMIT = 30
export const BADGES = ['九座灯塔','投环满分','完美翻牌','小聚留影']
export const gamesOf = key => (Array.isArray(store.get(key)) ? store.get(key) : []).filter(isGameId)
export function played(id) {
  if (isGameId(id)) store.set('played',[id, ...gamesOf('played').filter(v => v !== id)].slice(0, 17))
}
export function toggleFavorite(id) {
  if (!isGameId(id)) return false
  const ids = gamesOf('favorites')
  const add = !ids.includes(id)
  store.set('favorites',add ? [id,...ids] : ids.filter(v => v !== id))
  return add
}

export function unlockBadge(badge) {
  const list = store.get('medals') || []
  if (!BADGES.includes(badge) || !Array.isArray(list) || list.includes(badge)) return
  store.set('medals', [...list,badge])
  toast('获得纪念章 · ' + badge,'good')
}

// 只存主动选择的图片。达到上限后先导出或由玩家亲自腾出位置。
export async function albumDB(action, entry) {
  // 部分 WebKit 临时存储拒绝 Blob。先转换二进制，避免在等待期间自动关闭事务。
  if (action === 'add' && entry && entry.blob && typeof entry.blob.arrayBuffer === 'function') {
    entry = {...entry, blob:await entry.blob.arrayBuffer()}
  }
  return new Promise((resolve,reject) => {
    const req = indexedDB.open('duo-keepsakes',1)
    req.onupgradeneeded = () => req.result.createObjectStore('photos',{keyPath:'id'})
    let blocked = false
    req.onblocked = () => { blocked = true; reject(new Error('请关闭其他相册页面')) }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      if (blocked) { db.close(); return }
      db.onversionchange = () => db.close()
      let result, failure
      try {
        const tx = db.transaction('photos',action === 'list' ? 'readonly' : 'readwrite')
        tx.oncomplete = () => { db.close(); resolve(result) }
        tx.onabort = () => { db.close(); reject(failure || tx.error) }
        const photos = tx.objectStore('photos')
        if (action === 'list') {
          const request = photos.getAll()
          request.onsuccess = () => {
            result = request.result.sort((a,b) => b.at-a.at)
            for (const photo of result) {
              if (photo.blob instanceof ArrayBuffer) photo.blob = new Blob([photo.blob], {type:'image/png'})
            }
          }
        } else if (action === 'remove') {
          photos.delete(entry)
        } else if (action === 'add') {
          const count = photos.count()
          count.onsuccess = () => {
            if (count.result >= LIMIT) {
              failure = new Error('相册已满')
              tx.abort()
            } else {
              photos.add({id:entry.id,at:entry.at,title:entry.title,blob:entry.blob})
            }
          }
        } else tx.abort()
      } catch (error) { db.close(); reject(error) }
    }
  })
}

const btn = (text,onclick,cls = '') => el('button',{class:'btn '+cls,type:'button',onclick},text)
function png(canvas) {
  return new Promise((resolve,reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('无法生成图片')),'image/png'))
}
function save(blob,title) {
  const link = el('a',{href:URL.createObjectURL(blob),download:title+'·纪念图.png'})
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
function shareButton(blob,title) {
  try {
    const file = new File([blob],title+'·纪念图.png',{type:'image/png'})
    if (!navigator.canShare?.({files:[file]})) return null
    return btn('分享图片',async () => {
      try { await navigator.share({files:[file]}) }
      catch (err) { if (err.name !== 'AbortError') toast('可下载图片后分享') }
    })
  } catch { return null }
}
async function showPhoto(blob,title,record) {
  const url = URL.createObjectURL(blob)
  try {
    const img = el('img',{src:url,alt:title})
    const zoom = el('div',{class:'print-view',onclick:() => zoom.classList.toggle('zoomed')},img)
    return await modal({title,body:el('div',null,zoom,
      el('div',{class:'print-actions'},btn('下载图片',()=>save(blob,title)),shareButton(blob,title))),
      actions:[record ? {label:'移出收藏册',value:'remove',kind:'danger'} : null,{label:'关闭'}].filter(Boolean)})
  } finally { URL.revokeObjectURL(url) }
}

const snapshots = new WeakMap()
export function printTools(canvas,title) {
  if (snapshots.has(canvas)) return snapshots.get(canvas)
  const row = el('div',{class:'print-actions'})
  snapshots.set(canvas,row)
  const saveButton = btn('保存纪念图',()=>{},'postcard-save')
  saveButton.disabled = true
  row.append(saveButton)
  png(canvas).then(blob => {
    const at = Date.now(), id = at + '-' + Math.random().toString(36).slice(2)
    const collect = btn('收进相册',async () => {
      collect.disabled = true
      try {
        await albumDB('add',{id,at,title,blob})
        collect.textContent = '已收藏'
        toast('已收进本机收藏册','good')
      } catch (error) {
        collect.disabled = false
        toast(error?.message === '相册已满' ? '已收藏 30 张，请下载后手动整理相册' : '本机空间不足或存储不可用，请先保存纪念图','bad',4200)
      }
    },'collect-photo')
    saveButton.disabled = false
    saveButton.onclick = () => save(blob,title)
    canvas.title = '点击放大'
    canvas.tabIndex = 0
    canvas.setAttribute('role','button')
    canvas.onclick = () => showPhoto(blob,title)
    canvas.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') canvas.click() }
    row.prepend(collect)
    const share = shareButton(blob,title)
    if (share) row.append(share)
  }).catch(()=>{ row.textContent = '无法导出，请截图保存' })
  return row
}

export function openAlbum() {
  const album = el('article',{class:'scrapbook'})
  const medals = store.get('medals') || []
  const badges = el('section',{class:'medal-row'},BADGES.map((v,i) =>
    el('span',{class:Array.isArray(medals) && medals.includes(v) ? 'earned' : ''},glyph(['sun','target','star','album'][i]),v)))
  const status = el('p',{class:'album-count','aria-live':'polite'},'正在翻开收藏册…')
  const grid = el('div',{class:'album-grid'})
  let page = 0
  const prev = btn('上一页',()=>turn(page-1))
  const next = btn('下一页',()=>turn(page+1))
  const number = el('span',{'aria-live':'polite'})
  const pager = el('div',{class:'film-pages',hidden:true},prev,number,next)
  function turn(index,silent = false) {
    const count = Math.max(1,Math.ceil(grid.childElementCount/4))
    const old = page
    page = Math.max(0,Math.min(count-1,index))
    prev.disabled = page === 0
    next.disabled = page+1 >= count
    pager.hidden = count < 2
    number.textContent = (page+1)+' / '+count
    grid.dataset.turn = old < page ? 'forward' : 'back'
    Array.from(grid.children).forEach((item,i) => {item.hidden = Math.floor(i/4) !== page})
    if (old !== page && !silent) audio.play('paper')
  }
  let finger
  grid.addEventListener('touchstart',e=>{finger=e.touches.length===1 ? e.touches[0] : null},{passive:true})
  grid.addEventListener('touchend',e=>{
    if (!finger || !e.changedTouches[0]) return
    const dx=e.changedTouches[0].clientX-finger.clientX, dy=e.changedTouches[0].clientY-finger.clientY
    if (Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*2) turn(page+(dx>0?-1:1))
    finger=null
  },{passive:true})
  album.append(el('h2',null,'我们的收藏册'),badges,status,grid,pager)
  const urls = []
  function dispose() {
    for (const u of urls.splice(0)) URL.revokeObjectURL(u)
  }
  let version = 0
  async function refresh() {
    const seq = ++version
    try {
      const photos = await albumDB('list')
      if (version !== seq || !album.isConnected) return
      dispose()
      grid.textContent = ''
      status.textContent = photos.length ? '仅保存在这台设备 · '+photos.length+' / 30' : '还没有照片。结算时点「收进相册」，留下第一张吧。'
      for (const record of photos) {
        const url = URL.createObjectURL(record.blob)
        urls.push(url)
        const item = el('button',{class:'film-print',type:'button',onclick:async () => {
          if (await showPhoto(record.blob,record.title,true) !== 'remove') return
          if (!await confirmDialog('移出这张照片？','只会删除本机收藏的这一张。请先保存需要的图片。',{danger:true,okLabel:'确认移出'})) return
          try { await albumDB('remove',record.id); refresh() } catch { toast('无法更新相册，请重试') }
        }},el('img',{loading:'lazy',src:url,alt:record.title}),el('strong',null,record.title),
        el('small',null,new Date(record.at).toLocaleDateString()))
        grid.append(item)
      }
      turn(page,true)
    } catch { status.textContent = '浏览器没有开放本地相册。仍可在结算页直接下载。' }
  }
  refresh()
  return {album,close:()=>{version++;dispose()}}
}

// 每张照片仅在本次会话内暂存缩略图。刷新后由结算摘要重建没有缩略图的部分。
export function partyStrip(party, players, moments) {
  const rows = party.results
  const art = el('canvas',{class:'postcard party-print',width:960,height:320+rows.length*585,'aria-label':'三局小聚纪念照'})
  const g = art.getContext('2d')
  g.fillStyle = '#fff1d7'
  g.fillRect(0,0,art.width,art.height)
  g.fillStyle = '#12453d'
  g.fillRect(24,24,912,192)
  g.fillStyle = '#ffe4a5'
  g.textAlign = 'center'
  g.font = 'bold 53px serif'
  g.fillText('海风小镇',480,111)
  g.font = '28px sans-serif'
  g.fillText('三局小聚   ·   '+ new Date(party.id).toLocaleDateString(),480,162)
  const avatars = [true,false].map((host,i) => AVATARS[party.faces?.[i]] || players.find(p=>p.isHost === host)?.avatar)
  const ready = avatars.map((v,i) => new Promise(resolve => {
    const img = new Image()
    const n = AVATARS.indexOf(v)
    if (n>=0) {
      img.onload = () => {
        const w=img.naturalWidth/4, h=img.naturalHeight/3
        const x=i?748:58
        g.drawImage(img,n%4*w,Math.floor(n/4)*h,w,h,x,36,154,154)
        resolve()
      }
      img.onerror = () => resolve()
      img.src = './art/figures.webp'
      return
    }
    const svg = portrait(v,'happy').firstChild.cloneNode(true)
    svg.setAttribute('width','120')
    svg.setAttribute('height','120')
    svg.querySelector('.pupil')?.remove()
    img.onload = () => { g.drawImage(img,i ? 765 : 75,55,120,120); resolve() }
    img.onerror = () => resolve()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  }))
  rows.forEach((r,i) => {
    const y = 238+585*i
    g.fillStyle = '#e2bf85'
    g.fillRect(40,y,880,570)
    g.fillStyle = '#fff9e8'
    g.fillRect(44,y+4,872,562)
    const card = moments[i]
    if (card) g.drawImage(card,164,y+12,632,480)
    else {
      g.fillStyle = '#22685c'
      g.fillRect(72,y+20,816,442)
      g.fillStyle = '#f8dda0'
      g.font = 'bold 60px serif'
      g.fillText(GAMES[r.game].name,480,y+256)
    }
    const result = {host:'房主获胜',guest:'客人获胜',draw:'平局','team-win':'一起完成','team-loss':'共同挑战'}[r.winner] || '完成'
    g.fillStyle = '#164138'
    g.font = 'bold 32px sans-serif'
    g.fillText('0'+(i+1)+'    '+GAMES[r.game].name+'   ·   '+result,480,y+532)
  })
  g.font = 'bold 26px serif'
  g.fillStyle = '#98532d'
  g.fillText('双人桌游馆     ✦     下一次，还是这张桌子',480,art.height-40)
  return {art,ready:Promise.all(ready)}
}
