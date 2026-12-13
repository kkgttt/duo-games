// 白昼、暮色、星夜分别有八种常见鱼。两人累计钓起四条后，一起迎接稀有访客。
export const WATER = ['晴日','暮色','星夜']
export const NAMES = [
  '杏仁小鲫','碧叶鱼','点金鲤','蓝背鲈','银尾梭','珊瑚鳍','蜂蜜鲂','小帆鲳',
  '南瓜鲀','落霞鲤','绯红鳟','云朵鱼','桃花鳍','墨线鲈','夕阳鲷','灯笼鲫',
  '星屑鱼','月白鲂','莲灯鱼','青玉鲤','萤火鲶','梦蓝鳐','薄荷鳞','极光鳟',
  '云海鲸','赤焰锦鲤','月光龙鱼'
]
const COLORS = ['#fcad43','#5dc8a3','#f3cd53','#6fa9d5','#b1cfda','#ff8f78','#ffbb44','#8ccac7',
  '#f98a35','#f29c82','#f36264','#a79cde','#f29bba','#749999','#fa9064','#ec6251',
  '#93baff','#daedfa','#f3b4cc','#43c797','#8be6bb','#708ada','#81dbd7','#b293ef','#70c4fa','#ff7948','#af95ff']
export const FISH = NAMES.map((name,id)=>({name,id,color:COLORS[id],rare:id>=24,when:id>=24?'合作':WATER[Math.floor(id/8)]}))
const roles=['host','guest']
export const GOAL=8
export const PERSONAL=2
export const LIMIT=180000
export function phaseAt(h) {
  return h>=6 && h<16 ? 0 : h>=16 && h<20 ? 1 : 2
}
const empty=key=>({phase:'idle',key})
export function makeLake(start,variant,hour,solo=false) {
  return {t:'lake',start,solo:!!solo && variant===1,variant:variant===1?1:0,water:phaseAt(hour),winner:null,
    host:empty(0),guest:empty(0),giant:null,calling:false,rounds:0,
    vote:{host:false,guest:false},serial:{host:0,guest:0},
    score:{host:0,guest:0}, landed:0, escapes:0, casts:0,
    events:[],seq:0,record:null,bag:Array(27).fill(0),longest:Array(27).fill(0)}
}
function noise(n) {
  const x=Math.sin((n%1000003)*12.9898 + 78.233) * 43758.5453
  return x-Math.floor(x)
}
function reel(key,id,now,giant) {
  return {phase:'fight',key,id,at:now,until:now+(giant?30000:21000),
    tension:0.12,progress:0,held:{host:false,guest:false}}
}
export function project(line, now) {
  if (!line || line.phase!=='fight' || line.at>=now) return line
  const seconds=(now-line.at)/1000
  const giant=line.id>=24
  const count=Number(line.held.host)+Number(line.held.guest)
  const pulling=giant ? count===2 : count>0
  // 对拉力波动使用闭式积分，30/60/120 Hz 及不同快照间隔下仍为相同读数。
  const shift=line.id*3
  const drift=0.048*(Math.sin(now/740+shift)-Math.sin(line.at/740+shift))
  const tension=Math.max(0,line.tension+(pulling ? seconds*.224+drift : -seconds*.352))
  const speed=giant ? .128 : .19
  const progress=Math.max(0,line.progress+seconds*(pulling?speed:count===1?0:-.018))
  return {...line,at:now,tension,progress}
}
function event(s,what,role,id,len=0) {
  const seq=s.seq+1
  return {...s,seq,events:[...s.events.slice(-6),{seq,what,role,id,len}]}
}
function settle(s,role,line,landed) {
  const giant=role==='giant'
  const next=giant?null:empty(line.key+1)
  if (!landed) return event({...s,[role]:next,escapes:s.escapes+1},'escape',role,line.id)
  const len=Math.round((giant?105:9)+(giant?100:12)*noise(line.key*43+s.start+line.id)+(line.id%8)*4)
  const bag=[...s.bag]
  bag[line.id]++
  const longest=[...s.longest]
  longest[line.id]=Math.max(longest[line.id],len)
  const score={...s.score}
  for (const r of roles) if (r===role || giant) score[r]++
  const record=s.record?.len>len ? s.record : {len,id:line.id}
  const common=s.landed-s.bag.slice(24).reduce((n,count)=>n+count,0)+1
  return event({...s,[role]:next,bag,longest,score,record,landed:s.landed+1,calling:s.calling || (!giant && common%4===0)},'land',role,line.id,len)
}
export function lakeTick(s,now) {
  if (s?.t!=='lake' || now<s.start || s.winner || !Number.isFinite(now)) return s
  const stop=!!s.variant && now>=s.start+LIMIT
  if (stop) now=s.start+LIMIT
  for (const r of s.giant ? ['giant'] : roles) {
    const line=s[r]
    if (line.phase==='cast') {
      if (now>=line.until) s=settle(s,r,line,false)
      else if (now>=line.bite) s=event({...s,[r]:{...line,phase:'bite'}},'bite',r,line.id)
    } else if (line.phase==='bite' && now>=line.until) s=settle(s,r,line,false)
    else if (line.phase==='fight') {
      // 在真实截止时刻截断。计算到达终点的时刻，确定同时跨过拉满和断线阈值时哪个先发生。
      const end=Math.min(now,line.until)
      const pred=project(line,end)
      if (pred.progress>=1 || pred.tension>=1) {
        const gain=line.id>=24 ? .128 : .19
        const landAt=line.at+(1-line.progress)*1000/gain
        s=settle(s,r,line,pred.progress>=1 && project(line,landAt).tension<1)
      } else if (now>=line.until) s=settle(s,r,line,false)
    }
  }
  if (s.calling && s.host.phase==='idle' && s.guest.phase==='idle') {
    const id=24+(s.water+s.rounds)%3
    s=event({...s,calling:false,rounds:s.rounds+1,giant:reel(s.casts+1,id,now,true)},'giant','giant',id)
  }
  if (stop) return {...s,winner:s.landed>=GOAL && (!s.solo || s.score.host>=PERSONAL)?'team-win':'team-loss'}
  return s
}
export function lakeAction(s,role,op,value=true,serial=s.serial[role]+1) {
  const line=s.giant||s[role]
  return {op,start:s.start,key:line.key,giant:!!s.giant,value,serial}
}
export function fish(s,role,m,now) {
  if (s?.t!=='lake' || !roles.includes(role) || s.winner || m?.start!==s.start || !Number.isFinite(now) || now<s.start) return s
  if (m.op==='clock') return role==='host'?lakeTick(s,now):s
  s=lakeTick(s,now)
  const r=s.giant?'giant':role, line=s[r]
  if (s.winner || m.key!==line.key || m.giant!==!!s.giant || !Number.isSafeInteger(m.serial) || m.serial<=s.serial[role] || typeof m.value!=='boolean') return s
  const serial={...s.serial,[role]:m.serial}
  if (m.op==='finish' && !s.variant) {
    const vote={...s.vote,[role]:m.value}
    return {...s,vote,serial,winner:vote.host && vote.guest ? (s.landed?'team-win':'team-loss') : null}
  }
  if (m.op==='cast' && line.phase==='idle' && !s.calling) {
    const seed=s.casts*311+s.start
    const id=s.water*8+Math.floor(noise(seed)*8)
    const bite=now+1800+Math.floor(noise(seed+5)*2650)
    return event({...s,[r]:{phase:'cast',id,key:line.key+1,at:now,bite,until:bite+3450},casts:s.casts+1,serial},'cast',role,id)
  }
  if (m.op==='hold' && (line.phase==='fight' || line.phase==='bite' && m.value)) {
    const changed=line.phase==='bite'?reel(line.key,line.id,now,false):{...project(line,now)}
    changed.held={...changed.held,[role]:m.value}
    return {...s,[r]:changed,serial}
  }
  return s
}

export function recordCatch(book,e) {
  if (e.what!=='land' || !FISH[e.id]) return book
  const prev=book?.[e.id]
  return {...book,[e.id]:{count:(Number(prev?.count)||0)+1,max:Math.max(e.len,Number(prev?.max)||0)}}
}
