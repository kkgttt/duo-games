import {el} from './ui.js'
import {glyph,portrait} from './portraits.js'
import {GAMES} from '../games/registry.js'
import {audio} from './audio.js'

const stops=[
  ['tide',11,40,'潮汐森林'],['jelly',21,78,'糖果乐园'],['beacon',35,29,'神秘灯塔'],
  ['cabin',49,67,'桌游木屋'],['cafe',66,39,'海滨餐厅'],['volley',76,77,'落日沙滩'],['lake',90,54,'月光湖畔']
]
const point=(x,y)=>({left:x+'%',top:y+'%'})
const ornament=(name,x,y)=>el('i',{class:name,'aria-hidden':'true',style:point(x,y)})
const quiet=()=>document.documentElement.dataset.motion==='reduced' || document.documentElement.dataset.quality==='light'

// 开桌会立即替换地图。用按钮的视口坐标让引路狐与光圈延续到下一帧，不拦截下一次输入。
function welcome(stop) {
  if (quiet()) return
  const box=stop.getBoundingClientRect()
  const glow=el('div',{class:'town-welcome','aria-hidden':'true',
    style:{left:(box.left+box.width/2)+'px',top:(box.top+box.height/2)+'px'}},portrait('🦊','happy'))
  document.body.append(glow)
  setTimeout(()=>glow.remove(),410)
}

// 在同一张海图上移动视口。地图标记保持原始场景坐标，前景和天空另算偏移。
export function townMap(light,onPick) {
  const image=el('img',{class:'village-art',src:'./art/town-'+light+'.webp',fetchPriority:'high',
    alt:'海风小镇，从瀑布树屋和灯塔，经过桌游木屋，走到沙滩与湖畔'})
  const near=el('div',{class:'sea-near'},ornament('little-yacht',40,0),
    ...[11,27,45,66,84].map((x,i)=>ornament('foam',x,8+i*23%54)))
  const far=el('div',{class:'sea-far'},ornament('bird',13,8),ornament('bird second',17,4),ornament('bird',71,14))
  const scene=el('div',{class:'town-scene'},image,far,near,
    ornament('beacon-light',35.3,7.4),ornament('beacon-glow',35.3,7.4),ornament('falls',19,39),ornament('lake-pulse',84,47),
    ornament('dinner-steam',61,12),ornament('dinner-steam slow',61.5,12),ornament('dinner-steam chimney',53,18),
    ornament('shore-ball',75,66),ornament('wheel-lights',16.8,61.3),
    ...Array.from({length:14},(_,i)=>ornament('town-spark',7+i*6.7,32+i*37%53)))
  const scroll=el('div',{class:'town-scroll',tabIndex:0,role:'region','aria-label':'左右滑动探索小镇'},scene)
  const buttons=stops.map(([id,x,y,title])=>{
    const b=el('button',{type:'button',class:'landmark',style:point(x,y),dataset:{stop:id},title:GAMES[id]?.name||'木屋里的 11 款桌游',
      'aria-label':title+' · '+(GAMES[id]?.name||'经典游戏'),onclick:()=>{welcome(b);audio.play('glass');onPick(id)}},
      el('span',null,title))
    scene.append(b)
    return b
  })
  const move=(d)=>{
    const dx=d*scroll.clientWidth*.58
    if (scroll.scrollBy) scroll.scrollBy({left:dx,behavior:quiet()?'auto':'smooth'})
    else scroll.scrollLeft+=dx
  }
  const left=el('button',{class:'town-edge west',type:'button','aria-label':'前往潮汐森林',onclick:()=>move(-1)},glyph('arrow'))
  const right=el('button',{class:'town-edge east',type:'button','aria-label':'前往月光湖畔',onclick:()=>move(1)},glyph('arrow'))
  const root=el('section',{class:'town-map',dataset:{light}},scroll,left,right)
  let anchor=.5,oldWidth=0,oldFull=0
  function position(){
    const w=scroll.clientWidth, full=scroll.scrollWidth
    if(!w||!full)return
    left.hidden=scroll.scrollLeft<2
    right.hidden=scroll.scrollLeft+w>=full-2
    anchor=(scroll.scrollLeft+w/2)/full
    buttons.forEach((b,i)=>{
      const center=stops[i][1]*full/100-scroll.scrollLeft
      const cut=center<34 || center>w-34
      b.classList.toggle('cut',cut)
    })
    const distance=quiet()?0:(anchor-.5)*full
    near.style.transform='translateX('+(-distance*.24)+'px)'
    far.style.transform='translateX('+(distance*.38)+'px)'
  }
  function resize(){
    if(!scroll.clientWidth||oldWidth===scroll.clientWidth&&oldFull===scroll.scrollWidth)return
    oldWidth=scroll.clientWidth
    oldFull=scroll.scrollWidth
    scroll.scrollLeft=scroll.scrollWidth*anchor-scroll.clientWidth/2
    position()
  }
  scroll.onscroll=position
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null
  observer?.observe(scroll)
  image.onload=resize
  if(typeof requestAnimationFrame==='function') requestAnimationFrame(resize)
  return {root,update(solo){
    for(const b of buttons) b.disabled=solo&&GAMES[b.dataset.stop]?.hasBot===false
  },destroy(){observer?.disconnect();scroll.onscroll=image.onload=null}}
}

// 空桌时伙伴已经来到镇上，可以直接从地图提议。
export function walkingParty(players) {
  return el('div',{class:'walkers','aria-hidden':'true'},players.filter(p=>p.online).map(p=>portrait(p.avatar,'happy')))
}
