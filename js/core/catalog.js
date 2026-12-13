import {el, clear, toast} from './ui.js'
import {GAME_LIST, GAMES, playableInMode} from '../games/registry.js'
import {portrait, glyph} from './portraits.js'
import {gamesOf, toggleFavorite, openAlbum} from './keepsakes.js'
import {townMap} from './town.js'
import {audio} from './audio.js'

export const CATEGORIES = ['全部','棋盘策略','动作技巧','聚会益智','合作解谜']
export function lightAt(hour) {
  return hour < 5 || hour >= 19 ? 'night' : hour < 11 ? 'dawn' : hour < 16 ? 'noon' : 'dusk'
}
export const boxArt = id => './art/box-'+id+'.webp'
const lights = {dawn:'清晨',noon:'午后',dusk:'黄昏',night:'夜晚'}
export function seaWindow() {
  const light = lightAt(new Date().getHours())
  const effects = ['beam','reflection','bird','bird second','curtain','motes']
  return el('div',{class:'bay-window',dataset:{light},'aria-label':'海边的秘密基地 · '+lights[light]},
    el('img',{src:'./art/hideout-'+light+'.webp',alt:'窗外是海湾和灯塔，小狐狸在桌边整理游戏盒',fetchPriority:'high'}),
    effects.map(cls=>el('i',{class:cls,'aria-hidden':'true'})))
}

// 纸盒和盒内的木件都脱离页面过渡。下一屏立即可操作。
const bits = {
  tide:'leaf sun leaf',jelly:'candy tile candy',cafe:'peg lamp peg',lake:'moon ring leaf',volley:'pearl ring pearl',beacon:'lamp moon lamp',
  starbridge:'sun tile moon', rings:'ring peg ring', gomoku:'onyx pearl onyx',
  reversi:'pearl onyx pearl', dots:'pencil tile pencil', airhockey:'mallet onyx mallet',
  memory:'card pearl card', drawguess:'pencil card pencil', snake:'candy leaf candy',
  blockbattle:'tile tile tile', react:'lamp mallet lamp', random:'peg tile ring'
}
export function pieces(id) {
  return el('span',{class:'little-pieces','aria-hidden':'true'},
    (bits[id] || bits.random).split(' ').map(kind => el('i',{class:'bit bit-'+kind})))
}
function liftLid(box,id) {
  if (!box || document.documentElement.dataset.motion === 'reduced' || document.documentElement.dataset.quality === 'light') return
  const lid = box.querySelector('.toy-lid')
  if (!lid) return
  const {x,y,width,height} = lid.getBoundingClientRect()
  if (y+height < 0 || y > window.innerHeight || !lid.firstChild.src) return
  const prop = el('span',{class:'loose-lid','aria-hidden':'true',style:{
    left:x+'px',top:y+'px',width:width+'px',height:height+'px'
  }},pieces(id),lid.firstChild.cloneNode(true))
  document.body.append(prop)
  setTimeout(()=>prop.remove(),260)
}

export function createCatalog({selection, profile, editProfile, play, invite, diagnostics}) {
  const face = el('span',{class:'profile-face'},portrait(profile.avatar))
  const profileButton = el('button',{class:'profile-button',type:'button',onclick:editProfile,title:'个人资料'},
    face, el('span',null,profile.name || '个人资料'))
  const light = lightAt(new Date().getHours())
  const header = el('header',{class:'cabin-head'},
    el('div',{class:'brand-four'},el('span',{class:'house-logo'},glyph('dice')),el('h1',null,'双人桌游馆'),el('small',{class:'village-name'},'海风小镇 · '+lights[light])),
    profileButton)
  const status = el('div',{class:'shelf-message','aria-live':'polite'})
  const grid = el('div',{class:'games-tray'})
  const filters = el('div',{class:'tabs-four',role:'group','aria-label':'游戏分类'})
  const mode = el('div',{class:'front-actions'})
  const foot = el('nav',{class:'dock-nav','aria-label':'小屋导航'})
  let album, locked = false
  function finishAlbum() {
    album?.close()
    album?.album.remove()
    album = null
  }
  const desk = el('div',{class:'sitting-room port'})
  const village = townMap(light,id=>{
    if(id==='cabin') { enterCabin(true);return }
    open(GAMES[id],true)
  })
  const covers=typeof IntersectionObserver==='function' ? new IntersectionObserver(entries=>{
    for (const e of entries) if(e.isIntersecting){
      const img=e.target
      img.src=img.dataset.src
      covers.unobserve(img)
    }
  },{rootMargin:'0px'}) : null
  let cabin
  function enterCabin(value){
    if (value && !cabin) {
      cabin=el('div',{class:'old-cabin'},seaWindow(),
        el('button',{type:'button',class:'return-town',onclick:()=>enterCabin(false)},'返回小镇'))
      desk.insertBefore(cabin,mode)
    }
    if (cabin) cabin.hidden=!value
    village.root.hidden=value
    desk.classList.toggle('indoors',value)
    selection.category='全部'
    showShelf()
    const view=desk.closest('.view')
    if(view)view.scrollTop=0
  }
  const library = el('div',{class:'library-four'})
  const options = el('details',{class:'club-diagnostics'},el('summary',null,'连接诊断'),diagnostics())
  function tab(name) {
    if (name === 'profile') return editProfile()
    if (name==='home' && cabin && !cabin.hidden) enterCabin(false)
    finishAlbum()
    const isAlbum = name === 'album'
    desk.parentNode.classList.toggle('album-open',isAlbum)
    desk.hidden = isAlbum
    library.hidden = isAlbum
    options.hidden = isAlbum
    for (const b of foot.children) b.setAttribute('aria-pressed',String(b.dataset.tab === name))
    if (isAlbum) {
      album = openAlbum()
      desk.parentNode.insertBefore(album.album, foot)
    }
    const view = desk.closest('.view')
    if (view) view.scrollTop = 0
  }
  for (const [key,title,icon] of [['home','游戏小屋','home'],['album','收藏册','album'],['profile','我的','solo']]) {
    foot.append(el('button',{type:'button',dataset:{tab:key},'aria-pressed':String(key==='home'),onclick:()=>tab(key)},glyph(icon),title))
  }
  function open(item,fromMap=false) {
    if (locked || !item || !playableInMode(item,selection.mode)) return
    const box = grid.querySelector('[data-game="'+item.id+'"]')
    if (!fromMap) {
      liftLid(box,item.id)
      audio.play('paper')
    }
    locked = true
    // 网络和本地开局可立即启动，动画不占用操作时间。
    play(item.id,selection.mode)
    setTimeout(()=>{locked=false},240)
  }
  function option(key,value,title,icon) {
    const button = el('button',{type:'button',dataset:{key,value},onclick:()=>{
      if (key === 'mode' && value === 'duo' && selection.mode === 'duo' && invite) return invite()
      selection[key] = value
      audio.play('click')
      showShelf()
    }},icon && glyph(icon),el('span',null,title))
    ;(key === 'mode' ? mode : filters).append(button)
  }
  option('mode','duo','邀请朋友','duo')
  option('mode','solo','单人练习','solo')
  for (const category of CATEGORIES) option('category',category,category)
  option('category','收藏','收藏','heart')
  filters.lastChild.setAttribute('aria-label','收藏')
  const recent = el('button',{class:'recent-play',type:'button'})
  function latest() { return gamesOf('played').find(id=>playableInMode(GAMES[id],selection.mode)) }
  recent.onclick = () => open(GAMES[latest()])
  const random = el('button',{class:'feature-play draw-lots',type:'button',onclick:()=>{
    const pool = GAME_LIST.filter(g=>(!village.root.hidden || !g.town) && playableInMode(g,selection.mode))
    open(pool[Math.floor(Math.random()*pool.length)])
  }},glyph('dice'),'随机一款')
  const title = el('h2',null,'游戏架')
  function showShelf() {
    const solo = selection.mode === 'solo'
    mode.firstChild.lastChild.textContent = solo && invite ? '返回双人' : '邀请朋友'
    for (const b of [...mode.children,...filters.children]) {
      b.setAttribute('aria-pressed',String(b.dataset.value === selection[b.dataset.key]))
    }
    const saved = gamesOf('favorites')
    const category = selection.category
    village.update(solo)
    const classic=village.root.hidden
    library.scrollTop=0
    const games = GAME_LIST.filter(g=>(!classic || !g.town) && (category === '全部' || category === g.category || category === '收藏' && saved.includes(g.id)))
    title.textContent = solo ? '单人练习' : classic ? '经典木屋' : '游戏架'
    covers?.disconnect()
    clear(grid)
    const id = latest()
    recent.hidden = !id
    if (id) recent.textContent = '上次玩 · '+GAMES[id].name
    status.hidden = games.length !== 0
    status.textContent = games.length ? '' : '点游戏盒右上角的爱心，收藏想再玩的游戏。'
    for (const [i,item] of games.entries()) {
      const available = playableInMode(item,selection.mode)
      const favorite = el('button',{type:'button',class:'pin-game','aria-label':'收藏'+item.name,
        'aria-pressed':String(saved.includes(item.id)),onclick:()=>{
          const added = toggleFavorite(item.id)
          favorite.setAttribute('aria-pressed',String(added))
          if (category === '收藏') showShelf()
          audio.play('glass')
          toast(added?'已收藏「'+item.name+'」':'已取消收藏')
        }},glyph('heart'))
      const cover = el('img',{alt:'',decoding:'async',dataset:{src:boxArt(item.id)}})
      if (!covers || i<2) cover.src=boxArt(item.id)
      else covers.observe(cover)
      const box = el('button',{type:'button',class:'shelf-card toy-box',disabled:!available,
        dataset:{game:item.id},'aria-disabled':String(!available),onclick:()=>open(item)},
        el('span',{class:'toy-lid'},cover),
        el('span',{class:'box-type'},el('h3',null,item.name),el('small',{class:'shelf-kind'},available?item.duration:'仅双人')),
        el('span',{class:'toy-edge'},glyph('arrow')))
      grid.append(el('div',{class:'toy-slot',style:{animationDelay:Math.min(i,6)*28+'ms'}},box,favorite))
    }
  }
  showShelf()
  desk.append(village.root,mode)
  library.append(el('div',{class:'tray-title'},title,recent,random),filters,status,grid,options)
  const shell=el('div',{class:'club hideout seaport'},header,desk,library,foot)
  shell.dispose=()=>{covers?.disconnect();village.destroy();finishAlbum()}
  return shell
}
