// 每章的线索只发给另一边。航海钟、信号旗、光路各有自己的换算方式。
export const CHAPTERS = [
  {title:'群星航线',names:['北星','月牙','彗星','星环'],recipe:'从左到右照录星图',detail:'读出对方的三枚星徽，顺序不变。'},
  {title:'旗语密码',names:['北','东','南','西'],recipe:'每面旗顺时针转一格',detail:'北转东、东转南、南转西、西转北。'},
  {title:'镜面折光',names:['横','右斜','竖','左斜'],recipe:'从右向左读，左右斜互换',detail:'先倒序，再把右斜换左斜、左斜换右斜。横与竖不变。'},
  {title:'潮汐时刻',names:['零时','六时','午时','十八时'],recipe:'从左到右，每次加十二小时',detail:'零时与午时互换，六时与十八时互换。'},
  {title:'黄铜齿轮',names:['一齿','二齿','三齿','四齿'],recipe:'三轮分别前进一、二、三齿',detail:'第一项加一，第二项加二，第三项加三。超过四齿，从一重新算。'},
  {title:'终夜灯号',names:['赤','金','青','紫'],recipe:'倒序，赤青互换，金紫互换',detail:'先从右向左读四盏灯。赤与青是伙伴，金与紫也是各自的伙伴。'}
]

export function sequenceSize(level) {return level===5?4:3}
export function validCode(code,n) {
  return Array.isArray(code) && code.length===n && Array.from(code).every(x=>Number.isInteger(x)&&x>=0&&x<4)
}
export function decipher(level,code) {
  const reverse=level===2 || level===5
  return (reverse?code.slice().reverse():code).map((v,i)=>{
    if(v==null) return null
    if(level===1) return (v+1)%4
    if(level===2) return (4-v)%4
    if(level===3||level===5) return (v+2)%4
    if(level===4) return (v+i+1)%4
    return v
  })
}
export function newClues(level,random=Math.random) {
  const n=sequenceSize(level)
  function signal() {
    const set=[0,1,2,3]
    return Array.from({length:n},()=>set.splice(Math.floor(random()*set.length),1)[0])
  }
  const a=signal(),b=signal()
  if(a.every((x,i)=>b[i]===x)) b.push(b.shift())
  return [a,b]
}
export function initial(level,r) {
  return {t:'beacon',r,level,solved:[false,false],mistakes:[0,0],seq:[0,0],hints:[0,0],winner:null}
}
export function checkCode(s,book,i,packet) {
  if(!s || s.t!=='beacon' || s.winner || (i!==0&&i!==1) || s.solved[i] ||
    !packet || packet.r!==s.r || !Number.isSafeInteger(packet.n) || packet.n<=s.seq[i] ||
    !validCode(packet.code,sequenceSize(s.level))) return s
  const correct=decipher(s.level,book[1-i]).every((x,j)=>x===packet.code[j])
  const t={...s,solved:s.solved.slice(),mistakes:s.mistakes.slice(),seq:s.seq.slice(),hints:s.hints.slice()}
  t.seq[i]=packet.n
  if(correct) t.solved[i]=true
  else t.mistakes[i]++
  if(Number.isInteger(packet.hint)) t.hints[i]=Math.max(t.hints[i],Math.min(packet.hint,3))
  if(t.solved[0]&&t.solved[1]) t.winner='team-win'
  return t
}
export function advice(level,tier,heard) {
  const {names,detail}=CHAPTERS[level],first=level===2||level===5?heard.length-1:0
  if(tier===1) return '金色纸条要发给伙伴，蓝色纸条才是自己要解的。'+detail
  if(tier===2) {
    if(heard[first]==null) return '请伙伴点第 '+(first+1)+' 枚金色信号发给你。'+detail
    return '第一项取来信第 '+(first+1)+' 枚「'+names[heard[first]]+'」，换算为「'+names[decipher(level,heard)[0]]+'」。'+detail
  }
  const blanks=heard.map((x,i)=>x==null?i+1:0).filter(Boolean)
  if(blanks.length) return '还缺第 '+blanks.join('、')+' 枚信号，请伙伴点亮对应金色图标。收到后再点提示。'
  return '这封来信解作「'+decipher(level,heard).map(x=>names[x]).join(' · ')+'」。两边都要解开。'
}
