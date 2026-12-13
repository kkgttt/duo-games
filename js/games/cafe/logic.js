// 两个工作台允许随时接力。一份订单包含两种材料，取材顺序不限。
export const MENUS = [
  {name:'汉堡店', foods:['牛肉','番茄','鲜鱼','生菜'], heat:[0,2], prep:'切配', cook:'香煎',
    dishes:['番茄牛堡','海陆双拼','田园牛堡','茄汁鱼堡','清爽素堡','脆皮鱼堡']},
  {name:'寿司屋', foods:['鲜虾','黄瓜','鳗鱼','牛油果'], heat:[0,2], prep:'切片', cook:'炙烤',
    dishes:['鲜虾河童卷','双鲜手握','牛油果虾卷','黄瓜鳗卷','翠玉素卷','鳗鱼手握']},
  {name:'甜品铺', foods:['牛奶','草莓','可可','芒果'], heat:[0,2], prep:'打匀', cook:'冰镇',
    dishes:['草莓奶昔','可可奶冻','芒果奶昔','莓果巴菲','双果拼盘','芒果慕斯']}
]
export const PAIRS = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]
export const TARGET = 800
export const PERSONAL = 2
export const DURATION = 180000
export const HEAT_TIME = 1800
const LIMIT = 32000
const FRESH = 7600
const roles = ['host','guest']

function ticket(id, now) {
  return {id, dish:id%6, rev:0, due:now+LIMIT, plate:[], item:-1, phase:'empty', until:0}
}
export function createCafe(start, kitchen, solo=false) {
  const variant = MENUS[kitchen] && Number.isInteger(kitchen) ? kitchen : 0
  const n = Math.floor(start / 13) % 6
  return {t:'cafe',start,variant,lanes:[ticket(n,start),ticket(n+1,start)],winner:null,
    score:{host:0,guest:0}, served:[0,0,0,0,0,0], income:0, lost:0, burns:0, wrong:0, streak:0, best:0,
    solo:!!solo, contributed:0, tips:0, seq:0, event:null}
}
export function recipe(order) {
  return PAIRS[order.dish].filter(id=>!order.plate.includes(id))
}
export function stepFor(order) {
  if (order.item < 0) return order.plate.length === 2 ? 'serve' : 'take'
  return {raw:'prep',cut:'heat',hot:'wait',ready:'plate'}[order.phase]
}
export function secondsLeft(order, now) {
  return Math.max(0, Math.ceil((order.due-now)/1000))
}
export function cookAction(s,i,op,id) {
  const order = s.lanes[i]
  return {start:s.start,i,op,id,ticket:order.id,rev:order.rev}
}
function update(s,i,role,op,delta,patch={}) {
  const lanes = [...s.lanes]
  const order = lanes[i]
  lanes[i] = delta.id == null ? {...order,...delta,rev:order.rev+1} : delta
  return {...s,lanes,...patch,seq:s.seq+1,event:{i,op,role,food:order.item,points:patch.income ? patch.income-s.income : 0}}
}
const clear = {item:-1,phase:'empty',until:0,handled:false}
export function cafeTick(s,now) {
  if (!s || s.t!=='cafe' || s.winner || !Number.isFinite(now) || now<s.start) return s
  if (now>=s.start+DURATION) return {...s,winner:s.income>=TARGET && (!s.solo || s.contributed>=PERSONAL) ? 'team-win' : 'team-loss'}
  for (let i=0;i<2;i++) {
    const o = s.lanes[i]
    if (now>=o.due) s=update(s,i,null,'late',ticket(o.id+2,now),{lost:s.lost+1,streak:0})
    else if (o.phase==='hot' && now>=o.until) {
      s=update(s,i,null,'ding',{phase:'ready',until:o.until+FRESH})
    }
    const next=s.lanes[i]
    if (next.phase==='ready' && next.until && now>=next.until) {
      s=update(s,i,null,'burn',clear,{burns:s.burns+1,streak:0})
    }
  }
  return s
}
// 房主以自己的时间更新保鲜和倒计时。票号 + 工作台版本使重复点击及过期包无效。
export function cook(s,role,move,now) {
  if (s?.t!=='cafe' || s.winner || !roles.includes(role) || move?.start!==s.start || now<s.start || !Number.isFinite(now)) return s
  if (move.op==='clock') return role==='host' ? cafeTick(s,now) : s
  s=cafeTick(s,now)
  const {i,op,id}=move
  if (s.winner || (i!==0 && i!==1)) return s
  const o=s.lanes[i]
  if (o.id!==move.ticket || o.rev!==move.rev || op!==stepFor(o)) return s
  // 只在出餐时记一单。烧焦的食材、拿错材料和过期订单不计入个人贡献。
  const handled=!!o.handled || role==='host'
  if (op==='take') {
    if (!Number.isInteger(id) || id<0 || id>3) return s
    if (!recipe(o).includes(id)) return update(s,i,role,'wrong',{}, {wrong:s.wrong+1,streak:0})
    return update(s,i,role,'take',{item:id,phase:'raw',handled})
  }
  if (op==='prep') return update(s,i,role,op,{handled,phase:MENUS[s.variant].heat.includes(o.item)?'cut':'ready'})
  if (op==='heat') return update(s,i,role,op,{handled,phase:'hot',until:now+HEAT_TIME})
  if (op==='plate') return update(s,i,role,op,{...clear,assisted:handled || !!o.assisted,plate:[...o.plate,o.item]})
  if (op==='serve') {
    const served=[...s.served], streak=s.streak+1
    served[o.dish]++
    const bonus=Math.min(40,(streak-1)*5)
    const income=s.income+60+secondsLeft(o,now)+bonus
    return update(s,i,role,op,ticket(o.id+2,now),{served,streak,best:Math.max(streak,s.best),income,
      tips:(s.tips||0)+bonus, contributed:(s.contributed||0)+Number(!!o.assisted || role==='host'),
      score:{...s.score,[role]:s.score[role]+1}})
  }
  return s
}
