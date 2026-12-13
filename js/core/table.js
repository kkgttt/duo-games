import {el, toast, copyText, icon, modal} from './ui.js'
import {BOT_LEVELS} from './bot.js'
import {store} from './storage.js'
import {audio} from './audio.js'
import {GAME_LIST, GAMES} from '../games/registry.js'
import {LEVELS} from '../games/starbridge/logic.js'
import {portrait, glyph} from './portraits.js'
import {printTools} from './keepsakes.js'
import {townMap,walkingParty} from './town.js'
import {boxArt,pieces,lightAt} from './catalog.js'
import {inviteCode} from './invite-code.js'
import {trial} from './trial.js'
import {gathering} from './gathering.js'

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
    try { await navigator.share({title:'双人桌游馆', text:game ? '一起来玩' + game.name + '吧' : '桌子摆好了，一起挑款游戏吧', url:url()}) }
    catch (e) { if (e.name !== 'AbortError') copy() }
  }
  const qr = () => {
    try {
      const code = inviteCode(url())
      modal({title:'扫一扫，一起玩',body:el('div',{class:'scan-card'},code,
        el('p',null,'只给一起玩的朋友看。保持本页打开。')),actions:[{label:'收起'}]})
    } catch { toast('请使用复制邀请链接') }
  }
  return el('div', {class:'card invite-ticket'},
    el('div',{class:'invite'},
      navigator.share ? button([glyph('share'), '分享邀请'], share, 'btn--primary') : null,
      button([icon('copy'), '复制邀请链接'], copy, navigator.share ? 'btn--warm' : 'btn--primary btn--block'),
      button([glyph('qr'),'二维码'],qr,'code-button'),
      el('div', {class:'invite__link',tabIndex:0}, url())))
}

function proposals(s,st) {
  if (st.party || !s.features) return null
  const vote = role => {
    const id = st.votes?.[role]
    return id && GAMES[id] && (st.empty || id !== st.game) ? id : null
  }
  const mine = vote(s.isHost ? 'host' : 'guest')
  const other = vote(s.isHost ? 'guest' : 'host')
  if (!mine && !other) return null
  const row = (id, own) => el('div',{class:'proposal-line'},
    el('img',{src:boxArt(id),alt:''}),
    el('span',null,el('small',null,own?'我的提议':'伙伴的提议'),el('strong',null,GAMES[id].name)),
    button(own?'撤回':'同意',()=>s.choose(own?null:id),own?'':'btn--warm'))
  return el('section',{class:'vote-note table-proposals',role:'status'},
    other && row(other,false),mine && row(mine,true),
    !st.empty && st.phase==='lobby' && (s.isHost || s.tableRev >= 51) &&
      button('继续玩「'+GAMES[st.game].name+'」',()=>s.choose(st.game),'btn--block btn--ghost'))
}

function switcher(s, st) {
  if (st.party || (!s.features && (!s.isHost || st.phase !== 'lobby'))) return null
  const items = GAME_LIST.filter(item => (!s.net.local || item.hasBot) && (s.town || !item.town))
  return el('div', {class:'table-options'},
    st.phase !== 'lobby' && proposals(s,st),
    el('details', {class:'pick-drawer',open:st.empty},
      el('summary',null,st.empty ? '挑一款游戏' : '换个游戏'),
      el('div',{class:'game-switch'}, items.map(item =>
        el('button', {class:'chip', type:'button', disabled:!st.empty && item.id === st.game,
          'aria-pressed': String(!st.empty && item.id === st.game),
          onclick: () => s.features ? s.choose(item.id) : s.changeGame(item.id)},
          el('img',{src:boxArt(item.id), loading:'lazy', alt:''}), item.name)))))
}

export function tableView(s, st, previous, url, profile, stale, photos, interact) {
  const game = GAMES[st.game]
  const players = s.players()
  const me = players.find(p => p.isSelf)
  const guest = players.find(p => !p.isHost && p.online)
  const host = players.find(p => p.isHost && p.online)
  const modern = !['airhockey','drawguess'].includes(st.game) || s.features
  const options = game.options
  const variant = s.contentVersion === 2 && modern ? st.variant || 0 : 0
  const playing = !st.empty && (!st.party || st.party.stage==='active')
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
      el(player.isBot ? 'div' : 'button',{class:'face-btn', title:player.isSelf ? '修改昵称和头像' : '和伙伴互动',
        onclick: player.isSelf ? profile : player.isBot ? null : interact}, portrait(player.avatar, ready ? 'happy' : 'thinking')),
      el('div',{class:'seat__name'}, player.name + (player.isSelf ? '（你）' : '')),
      el('div',{class:'seat__role'},title + (playing && game.hasFirstMover ? (s.firstMover===role ? ' · 先手' : ' · 后手') : '')),
      el('div',{class:'seat__state'},player.isHost ? '已入座' : player.ready ? '已准备' : '未准备'))
  }
  const pick = options && el('div',{class:'variant-picker'},
    el('span',null, st.game === 'memory' ? '牌面' : ['rings','jelly'].includes(st.game) ? '场地' : st.game==='cafe'?'厨房' : '玩法'),
    s.isHost && s.contentVersion === 2 && modern && !(st.party && st.game === 'lake')
      ? options.map((name,i) => el('button',{class:'chip','aria-pressed':String(variant===i),
          disabled:s.hasProposal,onclick:()=>s.setVariant(i)},name))
      : el('strong',null, options[variant] + (!modern || s.contentVersion < 2 ? ' · 兼容模式' : '')))
  const hostAction = guest ? button(s.hasProposal ? '等双方选好游戏' : guest.ready ? '开始游戏' : '等对方准备…', () => s.start(), 'btn--primary btn--lg btn--block', !s.canStart()) : null
  const readyAction = button(me?.ready ? '取消准备' : '我准备好了', () => s.setReady(!me?.ready),
    'btn--lg btn--block' + (me?.ready ? '' : ' btn--primary'))
  const bot = s.bot
  const difficulty = bot ? el('div', {class:'bot-bar'}, el('span', {class:'tiny muted'}, '陪练难度'),
    (st.game==='volley' ? [{id:'easy',label:'轻松'},...BOT_LEVELS] : BOT_LEVELS).map(item => el('button',{class:'chip','aria-pressed': String(item.id === bot.level),
      onclick:()=>{store.set('botLevel',item.id);s.setBotLevel(item.id)}}, item.label)),
    !s.net.local && button('移除人机',()=>s.removeBot(),'btn--sm'))
    : (!guest && s.isHost && game.hasBot ? button('添加人机',()=>s.addBot({level:store.get('botLevel') || 'normal'}),'btn--ghost') : null)
  const count = s.contentVersion === 2 ? LEVELS.length : 3
  const level = (st.coopLevel || 0) % count
  const route = game.chapters ? el('strong',{class:'town-chapter'}, '第 '+(st.coopLevel+1)+' 站 · '+game.chapters[st.coopLevel]+(st.game==='tide' && st.checkpoint ? ' · 检查点 '+st.checkpoint : '')) : st.game==='starbridge' && el('div',{class:'star-route'},
    el('strong',null, LEVELS[level].chapter + ' · ' + LEVELS[level].name),
    el('span', {class:'route-lights','aria-label':'星图 '+(level+1)+' / '+count},
      LEVELS.slice(0,count).map((_,i)=>el('i',{class:i===level?'here':i<level?'lit':''}))))
  const rules = variant === 1 && st.game==='lake' ? (bot ? '三分钟共钓 8 条，自己至少钓起 2 条，合作大鱼也算。' : '三分钟内一起钓到八条鱼，遇到大鱼要同时收线。')
    : bot && st.game==='cafe' ? '三分钟合赚 800 贝币，自己至少参与完成 2 单。'
    : st.game==='volley' ? game.desc + (st.first==='guest'?' 客人先发。':' 房主先发。')
    : variant === 1 && st.game === 'airhockey' ? '90 秒内先得 3 分即胜，时间到则比分高的一方胜。'
    : variant === 1 && st.game === 'drawguess' ? '轮流画一幅，猜中至少一幅就能一起过关。' : game.desc
  const visit = st.empty && !st.party && s.town && guest ? townMap(lightAt(new Date().getHours()),id=>{
    if (id!=='cabin') {s.choose(id);return}
    const shelf=page.querySelector('.pick-drawer')
    if(shelf) {shelf.open=true;shelf.scrollIntoView({block:'start'})}
  }) : null
  if(visit) visit.root.querySelector('.town-scene').append(walkingParty(players))
  const page = el('div', {class:'page room-page cabin-room'},
    el('div',{class:'table-ticket card'},
      el('div',{class:'seats'},seat(host),
        el('div',{class:'table-prop'},
          el('span',{class:'prop-box'},el('img',{src:boxArt(playing?st.game:'random'),alt:''}),pieces(playing?st.game:'random')),
          el('strong',null,playing ? game.name : st.party?'小聚选盒':'等待选盒')),seat(guest)),
      proposals(s,st),
      !guest && s.isHost && invitation(url,playing ? game : null),
      playing && [el('p',{class:'table-goal'},rules),route,pick],
      stale && el('p',{class:'small muted'},'保持房间打开，朋友可用原邀请回来。'),
      playing && [guest && (s.isHost ? hostAction : !s.hasProposal && readyAction),difficulty,
        s.canSwapFirst() && button('交换先后手',()=>s.requestSwapFirst(),'btn--ghost'),
        !coop && (st.scores.host || st.scores.guest ? scoreboard(st,players) : st.recent ?
          el('div',{class:'small muted'},'上一场 · 房主 '+st.recent.host+' ∶ '+st.recent.guest+' 客人') : null),
        el('details',{class:'warmup'},el('summary',null,'先试一手'),
          el('div',{class:'trial-box'},el('p',null,game.demo),trial(st.game)))]),
    (!s.hasProposal || st.party) && gathering(s,st,photos),visit?.root,switcher(s,st),
    !s.net.local && guest && s.isHost && el('details',{class:'more-invite'},el('summary',null,'查看房间邀请'),invitation(url,playing ? game : null)))
  if (visit) page.dispose=()=>visit.destroy()
  return page
}

export function awardView(s, st, art, leave, photos, review, initial = true) {
  const players = s.players()
  const won = st.winner === 'team-win' || st.winner === (s.isHost ? 'host' : 'guest')
  const album = st.game === 'drawguess' && st.variant === 1
  const bridge = st.game === 'starbridge'
  const final = bridge && st.coopLevel + 1 === (st.contentVersion === 2 ? LEVELS.length : 3)
  const chapter = GAMES[st.game].chapters
  const newTitles = {tide:'一起抵达了彼岸！',beacon:'灯塔收到了信号！',lake:st.variant?'渔获满舱！':'湖畔的好时光',cafe:'今天的小店打烊了'}
  const title = newTitles[st.game] ? won ? newTitles[st.game] : '差一点就成功了' : bridge ? won ? final ? '全部灯塔都亮了！' : '一起点亮了灯塔！' : '星桥还差一点'
    : album ? won ? '我们的双人画册' : '画册里有两道谜' : st.winner === 'draw' ? '平局' : won ? '这一局你赢了！' : '这一局输了'
  const again = chapter ? won ? st.coopLevel+1===chapter.length?'从第一站再玩':'前往下一站' : '重试这一站' : bridge ? won ? final ? '从第一关再玩' : '前往下一张星图' : '重试这张星图'
    : album ? '再画一本' : '再来一局'
  const mine = st.votes?.[s.isHost ? 'host' : 'guest'] === st.game
  const theirs = st.votes?.[s.isHost ? 'guest' : 'host'] === st.game
  const next = st.features === 3 ?
    button(mine ? '已准备 · 取消' : again,()=>s.choose(mine ? null : st.game),'btn--primary btn--lg btn--block') :
    button(s.isHost ? again : '请房主再来一局',()=>s.isHost?s.confirmRematch():s.requestRematch(),'btn--primary btn--lg btn--block')
  return el('div',{class:'page album-page'+(initial?' fresh-print':'')},
    el('div',{class:'souvenir'},art, printTools(art,GAMES[st.game].name),
      review && el('details',{class:'round-review'},el('summary',null,({lake:'鱼获图鉴',cafe:'营业小票',tide:'冒险足迹',beacon:'谜题回顾',gomoku:'回看最后五手',memory:'查看完整插画',rings:'逐轮回顾',drawguess:'回放画作',starbridge:'查看航海图'})[st.game] || '回看这一局'),review)),
    el('div',{class:'afterword'},
      el('div',{class:'victory-pair'},
        won && el('span',{class:'harbor-medal','aria-hidden':'true'},glyph(st.winner==='team-win'?'heart':'star')),
        players.filter(p=>p.online).map(p=>portrait(p.avatar,
        (st.winner==='team-win'||st.winner===(p.isHost?'host':'guest'))?'winner':st.winner==='draw'?'happy':'lost'))),
      el('h1',{class:'result__title'},title),
      st.note && el('p',{class:'result__desc'},st.note),
      !GAMES[st.game].cooperative && !album && el('div',{class:'match-score'},el('small',null,st.matchTarget===1?'胜局':'本场胜局'),scoreboard(st,players)),
      theirs && !mine && el('div',{class:'vote-note'},'朋友已准备好了'),
      st.party ? gathering(s,st,photos) : next, switcher(s,st), button('回大厅',leave,'btn--ghost')))
}
