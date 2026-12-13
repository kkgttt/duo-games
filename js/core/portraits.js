import {el} from './ui.js'
import {AVATARS} from './storage.js'

const ink = '#332e28'
const cream = '#fff2d5'
const cast = [
  ['小狐', '#ef8538', 'point', 'cheeks'], ['团子', '#fff8e4', 'round', 'panda'],
  ['青蛙', '#81b877', 'frog', 'smile'], ['小虎', '#f7b744', 'round', 'stripes'],
  ['水獭', '#af7754', 'round', 'otter'], ['小鹿', '#d59863', 'deer', 'spots'],
  ['企鹅', '#365463', 'none', 'penguin'], ['考拉', '#8fa6b3', 'koala', 'koala'],
  ['狮仔', '#fac55b', 'lion', 'lion'], ['白兔', '#fff6db', 'bunny', 'rabbit'],
  ['狸猫', '#978479', 'point', 'mask'], ['小猫', '#f0c5a7', 'point', 'cat']
]

export const animalName = face => cast[Math.max(0, AVATARS.indexOf(face))][0]

function vector(markup, viewBox = '0 0 80 80') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('aria-hidden', 'true')
  // 只绘制本模块的固定图形，不插入昵称或网络文本。
  svg.innerHTML = markup
  return svg
}

export function portrait(face, mood = 'idle') {
  const [name, fur, ears, detail] = cast[Math.max(0, AVATARS.indexOf(face))]
  const dark = detail === 'panda' ? ink : fur
  const mirror = part => part + '<g transform="translate(80 0) scale(-1 1)">' + part + '</g>'
  const ear = {
    none: '',
    point: '<path d="M13 38Q5 7 14 8L35 24" fill="'+fur+'"/><path d="M16 27L14 15 25 24" fill="#cf7258" stroke="none"/>',
    round: '<circle cx="18" cy="24" r="12" fill="'+dark+'"/><circle cx="18" cy="24" r="6" fill="#dd8f78" stroke="none"/>',
    bunny: '<ellipse cx="26" cy="22" rx="9" ry="20" fill="'+fur+'" transform="rotate(-12 26 22)"/><path d="M23 10l4 15" stroke="#edaca2" stroke-width="6"/>',
    deer: '<path d="M23 24L17 6m2 8-8-3" stroke-width="5"/><path d="M27 27Q-5 6 10 29L21 37" fill="'+fur+'"/>',
    koala: '<circle cx="16" cy="32" r="14" fill="'+fur+'"/><circle cx="16" cy="32" r="9" fill="'+cream+'" stroke="none"/>',
    frog: '<circle cx="24" cy="27" r="14" fill="'+fur+'"/>',
    lion: '<circle cx="40" cy="41" r="36" fill="#bb572f"/><circle cx="21" cy="25" r="9" fill="'+fur+'"/>'
  }
  const markings = {
    cheeks: '<path d="M11 45Q32 45 40 56V69Q16 70 11 45Z" fill="'+cream+'"/>',
    panda: '<ellipse cx="26" cy="42" rx="10" ry="12" fill="'+ink+'" transform="rotate(26 26 42)"/>',
    mask: '<path d="M11 34Q27 29 42 42L30 53Q16 56 11 34" fill="#4d4139"/>',
    stripes: '<path d="M29 21l6 12-1-14M12 41l9 3-10 3m25-28 4 12 1-12" fill="#754229"/>',
    spots: '<circle cx="25" cy="32" r="3" fill="white"/><circle cx="32" cy="28" r="2" fill="white"/>',
    penguin: '<ellipse cx="32" cy="47" rx="18" ry="21" fill="'+cream+'"/>',
    cat: '<path d="M18 49L6 47m14 6L7 58" fill="none" stroke="'+ink+'" stroke-width="2"/>',
    koala: '<ellipse cx="40" cy="49" rx="6" ry="8" fill="'+ink+'"/>'
  }
  const eye = detail === 'panda' || detail === 'mask' ? cream : ink
  const y = ears === 'frog' ? 29 : 42
  const scarf = ['#188478','#d36442','#cc8a24','#367ba0','#965176','#147d7a'][Math.max(0,AVATARS.indexOf(face))%6]
  const svg = vector('<g stroke="'+ink+'" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6">'+
    mirror(ear[ears])+'<path fill="'+fur+'" d="M10 47Q11 18 40 18Q69 18 70 47Q72 70 40 70Q8 70 10 47Z"/>'+
    '<g stroke="none">'+mirror(markings[detail] || '')+
    (['koala','penguin','smile','cat'].includes(detail)?'':'<ellipse cx="40" cy="55" rx="13" ry="10" fill="'+cream+'"/>')+
    mirror('<ellipse cx="20" cy="51" rx="5" ry="3" fill="#f08068" opacity=".7"/>')+'</g>'+
    '<g class="pupil">'+mirror('<ellipse cx="27" cy="'+y+'" rx="3.7" ry="5" fill="'+eye+'" stroke="none"/><circle cx="28" cy="'+(y-2)+'" r="1.3" fill="'+(eye===ink?cream:ink)+'" stroke="none"/>')+'</g>'+
    '<g class="smiling" fill="none" stroke="'+eye+'">'+mirror('<path d="M22 '+y+'q5-8 10 0"/>')+'</g>'+
    (detail==='penguin'?'<path d="M32 50l8-4 8 4-8 6Z" fill="#ffb644"/>':detail==='koala'||ears==='frog'?'':'<path d="M36 49q4-2 8 0l-4 4Z" fill="'+ink+'"/>')+
    '<path class="mouth" d="M34 56q6 6 12 0" fill="none"/>'+
    '<path d="M12 49Q16 72 52 64Q67 61 70 47Q68 72 40 70Q14 69 12 49" fill="#542312" stroke="none" opacity=".19"/>'+
    '<path d="M20 37C26 20 42 19 51 22Q30 22 20 37" fill="#fff8d2" opacity=".7" stroke="none"/>'+
    '<path d="M25 66Q40 72 55 66L57 73Q40 81 23 73Z" fill="'+scarf+'"/>'+
    '<path d="M29 69l1 4m6-3v4m6-4v4m6-4-1 4" stroke="#fff7ce" opacity=".65" stroke-width="1.7"/>'+
    '<path d="M52 65l6 4-4 5-6-4Z" fill="#ffcc6b"/>'+
    '<path class="happy-star" d="M67 6l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#ffca58" stroke-width="1.5"/></g>')
  const n = Math.max(0, AVATARS.indexOf(face))
  return el('span', {class:'portrait',title:name,dataset:{mood}},svg,
    el('span',{class:'plush',style:{backgroundImage:'url("./art/pal-'+n+'.webp")'}}))
}

const paths = {
  star:'M12 2l3 6 7 1-5 5 1.3 7-6.3-3.5L5.7 21 7 14 2 9l7-1Z',
  home:'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',
  album:'M12 21Q7 18 2 19V4q6-1 10 2 4-3 10-2v15q-5-1-10 2ZM12 6v15M5 8h3m8 0h3',
  target:'M21 12A9 9 0 1 1 12 3M17 12A5 5 0 1 1 12 7M12 12l8-8M17 7l1-5M17 7l5-1',
  qr:'M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm11-1h3v3h4m-7 0v4h3m4-7v.1m0 6v1',
  heart:'M12 21 4 13C-3 6 6-1 12 6c6-7 15 0 8 7Z',
  wave:'M2 9q3-4 7 0t7 0q3-4 6 0M2 15q3-4 7 0t7 0q3-4 6 0',
  dice: 'M5 4l11-2q3 0 4 3l2 12q0 3-3 3L7 22q-3 0-3-3L2 7q0-3 3-3ZM7 8h.2M12 12h.2M17 16h.2',
  solo: 'M12 3a4 4 0 1 1-.01 0M4 21q0-8 8-8t8 8Z',
  duo: 'M9 4a3.5 3.5 0 1 1-.1 0M2 20q0-7 7-7t7 7ZM16 5a3.5 3.5 0 0 1 0 6M18 14q4 1 4 6h-3',
  chat: 'M3 6Q3 3 7 3h10q4 0 4 4v7q0 4-4 4h-6l-6 4v-4q-2 0-2-4ZM8 9h8M8 13h5',
  share: 'M12 15V3M7 8l5-5 5 5M6 11H3v10h18V11h-3',
  sun: 'M12 7a5 5 0 1 1-.1 0M12 2v1M2 12h1m18 0h1M12 21v1M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  moon: 'M19 16A10 10 0 0 1 8 3a9.2 9.2 0 1 0 11 13Z',
  like: 'M3 10h4v11H3ZM7 11l5-5 1-4q4 0 2 7h5q2 0 1 4l-2 7H7',
  cheer: 'M12 2l3 7 7 .5-5 5L18 22l-6-4-6 4 1-7.5-5-5L9 9Z',
  pat: 'M3 10l5 5V5q1-2 2 0v6-8q1-2 2 0v8-7q1-2 2 0v7-4q2-2 2 1v7q0 6-6 6L2 12ZM19 3l1-2m-1 6 3-1m-3 5 3 2',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  clock: 'M12 2a10 10 0 1 0 .1 0M12 6v6l4 2'
}
export function glyph(id) {
  const svg = vector('<path d="'+paths[id]+'" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(id==='dice'?2.6:1.9)+'"/>','0 0 24 24')
  svg.setAttribute('class','house-icon')
  return svg
}
