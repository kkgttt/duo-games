import {el, toast, copyText, icon} from './ui.js'
import {BOT_LEVELS} from './bot.js'
import {store} from './storage.js'
import {audio} from './audio.js'
import {GAME_LIST, GAMES} from '../games/registry.js'
import {LEVELS} from '../games/starbridge/logic.js'
import {portrait, glyph} from './portraits.js'
import {postcardButtons} from './postcard.js'

const button = (label, onclick, className = '', disabled = false) =>
  el('button', {type:'button', class:'btn ' + className, onclick, disabled}, label)

function scoreboard(st, players) {
  const side = host => el('div', null,
    el('div', {class:'score__num'}, st.scores[host ? 'host' : 'guest']),
    el('div', {class:'score__label'}, players.find(p => p.isHost === host && p.online)?.name || (host ? '房主' : '客人')))
  return el('div', {class:'score'}, side(true), el('div', {class:'score__sep'}, '∶'), side(false))
}

function invitation(url, game) {
  const copy = async () => {
    const ok = await copyText(url())
    toast(ok ? '已复制，发给朋友就能入座' : '长按链接即可复制', ok ? 'good' : 'bad')
    if (ok) audio.play('ready')
  }
  const share = async () => {
    if (!navigator.share) return copy()
    try { await navigator.share({title:'双人桌游馆', text:'一起来玩' + game.name + '吧', url:url()}) }
    catch (e) { if (e.name !== 'AbortError') copy() }
  }
  return el('div', {class:'card invite-ticket'},
    el('div',{class:'invite'},
      navigator.share ? button([glyph('share'), '分享邀请'], share, 'btn--primary') : null,
      button([icon('copy'), '复制邀请链接'], copy, navigator.share ? 'btn--warm' : 'btn--primary btn--block'),
      el('div', {class:'invite__link'}, url())))
}

function switcher(s, st) {
  if (!s.features && (!s.isHost || st.phase !== 'lobby')) return null
  const own = st.votes?.[s.isHost ? 'host' : 'guest']
  const other = st.votes?.[s.isHost ? 'guest' : 'host']
  const votes = other && other !== st.game ? other : own && own !== st.game ? own : null
  const items = GAME_LIST.filter(item => !s.net.local || item.hasBot)
  return el('div', {class:'table-options'},
    votes && el('div', {class:'vote-note', role:'status'},
      other === votes ? button('同意换成「' + GAMES[votes].name + '」', () => s.choose(votes), 'btn--warm btn--block') :
        button('已提议「' + GAMES[votes].name + '」 · 取消', () => s.choose(null), 'btn--block')),
    el('details', {class:'pick-drawer'},
      el('summary', null, '换个游戏'),
      el('div',{class:'game-switch'}, items.map(item =>
        el('button', {class:'chip', type:'button', disabled:item.id === st.game,
          'aria-pressed': String(item.id === st.game),
          onclick: () => s.features ? s.choose(item.id) : s.changeGame(item.id)},
          el('img',{src:'./art/'+item.id+'.webp', loading:'lazy', alt:''}), item.name)))))
}

export function tableView(s, st, previous, url, profile, stale) {
  const game = GAMES[st.game]
  const players = s.players()
  const me = players.find(p => p.isSelf)
  const guest = players.find(p => !p.isHost && p.online)
  const host = players.find(p => p.isHost && p.online)
  const modern = !['airhockey','drawguess'].includes(st.game) || s.features
  const options = game.options
  const variant = s.contentVersion === 2 && modern ? st.variant || 0 : 0
  const coop = game.cooperative || (st.game === 'drawguess' && variant === 1)
  const seat = player => {
    if (!player) return el('div', {class:'seat seat--empty'}, el('div', {class:'empty-chair'}, glyph('solo')),
      el('div', {class:'seat__name'}, '空座位'), el('div',{class:'seat__role'}, '等朋友加入'))
    const last = previous.find(p => p.id === player.id && p.online)
    const ready = player.ready || player.isHost
    const motion = (!last ? ' arriving' : '') + (player.ready && !last?.ready ? ' stamped' : '')
    const role = player.isHost ? 'host' : 'guest'
    const title = player.isHost ? '房主' : player.isBot ? '陪练' : '客人'
    return el('div',{class:'seat' + motion + (ready ? ' seat--ready' : '')},
      el(player.isSelf ? 'button' : 'div',{class:'face-btn', title:player.isSelf ? '修改昵称和头像' : title,
        onclick: player.isSelf ? profile : null}, portrait(player.avatar, ready ? 'happy' : 'thinking')),
      el('div',{class:'seat__name'}, player.name + (player.isSelf ? '（你）' : '')),
      el('div',{class:'seat__role'},title + (game.hasFirstMover ? (s.firstMover===role ? ' · 先手' : ' · 后手') : '')),
      el('div',{class:'seat__state'},player.isHost ? '已入座' : player.ready ? '已准备' : '未准备'))
  }
  const pick = options && el('div',{class:'variant-picker'},
    el('span',null, st.game === 'memory' ? '牌面' : st.game === 'rings' ? '场地' : '玩法'),
    s.isHost && s.contentVersion === 2 && modern
      ? options.map((name,i) => el('button',{class:'chip','aria-pressed':String(variant===i),
          onclick:()=>s.setVariant(i)},name))
      : el('strong',null, options[variant] + (!modern || s.contentVersion < 2 ? ' · 兼容模式' : '')))
  const hostAction = guest ? button(guest.ready ? '开始游戏' : '等对方准备…', () => s.start(), 'btn--primary btn--lg btn--block', !s.canStart()) : null
  const readyAction = button(me?.ready ? '取消准备' : '我准备好了', () => s.setReady(!me?.ready),
    'btn--lg btn--block' + (me?.ready ? '' : ' btn--primary'))
  const bot = s.bot
  const difficulty = bot ? el('div', {class:'bot-bar'}, el('span', {class:'tiny muted'}, '陪练难度'),
    BOT_LEVELS.map(item => el('button',{class:'chip','aria-pressed': String(item.id === bot.level),
      onclick:()=>{store.set('botLevel',item.id);s.setBotLevel(item.id)}}, item.label)),
    !s.net.local && button('移除人机',()=>s.removeBot(),'btn--sm'))
    : (!guest && s.isHost && game.hasBot ? button('添加人机',()=>s.addBot({level:store.get('botLevel') || 'normal'}),'btn--ghost') : null)
  const count = s.contentVersion === 2 ? LEVELS.length : 3
  const level = (st.coopLevel || 0) % count
  const route = game.cooperative && el('div',{class:'star-route'},
    el('strong',null, LEVELS[level].chapter + ' · ' + LEVELS[level].name),
    el('span', {class:'route-lights','aria-label':'星图 '+(level+1)+' / '+count},
      LEVELS.slice(0,count).map((_,i)=>el('i',{class:i===level?'here':i<level?'lit':''}))))
  const rules = variant === 1 && st.game === 'airhockey' ? '90 秒内先得 3 分即胜，时间到则比分高的一方胜。'
    : variant === 1 && st.game === 'drawguess' ? '轮流画一幅，猜中至少一幅就能一起过关。' : game.desc
  return el('div', {class:'page room-page cabin-room'},
    el('div',{class:'table-ticket card'},
      el('div', {class:'seats'},seat(host), el('div',{class:'table-prop'},
        el('img',{src:'./art/'+st.game+'.webp',alt:''}), el('strong',null,game.name)),seat(guest)),
      el('p',{class:'table-goal'}, rules), route, pick,
      !guest && s.isHost ? invitation(url,game) : s.isHost ? hostAction : readyAction,
      stale && el('p',{class:'small muted'}, '请保持房间打开，朋友可以用原邀请重新连接。'),
      difficulty,
      s.canSwapFirst() && button('交换先后手',()=>s.requestSwapFirst(),'btn--ghost'),
      !coop && (st.scores.host || st.scores.guest ? scoreboard(st,players) : st.recent ?
        el('div',{class:'small muted'},'上一场 · 房主 '+st.recent.host+' ∶ '+st.recent.guest+' 客人') : null)),
    switcher(s,st),
    !s.net.local && guest && s.isHost && el('details',{class:'more-invite'},el('summary',null,'查看房间邀请'),invitation(url,game)))
}

export function awardView(s, st, art, leave) {
  const players = s.players()
  const won = st.winner === 'team-win' || st.winner === (s.isHost ? 'host' : 'guest')
  const album = st.game === 'drawguess' && st.variant === 1
  const bridge = st.game === 'starbridge'
  const final = bridge && st.coopLevel + 1 === (st.contentVersion === 2 ? LEVELS.length : 3)
  const title = bridge ? won ? final ? '全部灯塔都亮了！' : '一起点亮了灯塔！' : '星桥还差一点'
    : album ? won ? '我们的双人画册' : '画册里有两道谜' : st.winner === 'draw' ? '平局' : won ? '这一局你赢了！' : '这一局输了'
  const again = bridge ? won ? final ? '从第一关再玩' : '前往下一张星图' : '重试这张星图'
    : album ? '再画一本' : '再来一局'
  const mine = st.votes?.[s.isHost ? 'host' : 'guest'] === st.game
  const theirs = st.votes?.[s.isHost ? 'guest' : 'host'] === st.game
  const next = st.features === 3 ?
    button(mine ? '已准备 · 取消' : again,()=>s.choose(mine ? null : st.game),'btn--primary btn--lg btn--block') :
    button(s.isHost ? again : '请房主再来一局',()=>s.isHost?s.confirmRematch():s.requestRematch(),'btn--primary btn--lg btn--block')
  return el('div',{class:'page album-page'},
    el('div',{class:'souvenir'},art, postcardButtons(art,st.game)),
    el('div',{class:'afterword'},
      el('div',{class:'victory-pair'},players.filter(p=>p.online).map(p=>portrait(p.avatar,
        (st.winner==='team-win'||st.winner===(p.isHost?'host':'guest'))?'winner':'idle'))),
      el('h1',{class:'result__title'},title),
      st.note && el('p',{class:'result__desc'},st.note),
      !bridge && !album && el('div',{class:'match-score'},el('small',null,st.matchTarget===1?'胜局':'本场胜局'),scoreboard(st,players)),
      theirs && !mine && el('div',{class:'vote-note'},'朋友已准备好了'),
      next, switcher(s,st), button('回大厅',leave,'btn--ghost')))
}
