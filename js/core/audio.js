import {store} from './storage.js'

// 只创建一个音频上下文。短音和四种环境声分路，关闭其中一路不会打断其他声音。
let ctx = null
let master = null
let unlocked = false
let away = false
const channels = new Map()
const visible = () => !away && (typeof document === 'undefined' || !document.hidden)

function silence(name) {
  const channel = channels.get(name)
  if (!channel) return
  channels.delete(name)
  clearTimeout(channel.timer)
  channel.output.disconnect()
  for (const src of channel.sources) {
    src.onended = null
    try { src.stop() } catch { /* iOS 切后台时音源可能已经结束 */ }
    src.disconnect()
  }
  channel.sources.clear()
}

function pause() {
  for (const key of channels.keys()) silence(key)
  if (ctx?.state === 'running') ctx.suspend?.().catch(() => {})
}

function context() {
  if (!ctx || ctx.state === 'closed') {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    if (ctx) pause()
    const ac = new AC()
    master = ac.createGain()
    master.gain.value = 0.5
    master.connect(ac.destination)
    ctx = ac
  }
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {})
  return ctx
}

function channel(name, volume = 1) {
  if (channels.has(name)) return channels.get(name)
  const output = ctx.createGain()
  if (name === 'sound') output.gain.value = volume
  else {
    output.gain.setValueAtTime(0, ctx.currentTime)
    output.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.45)
  }
  output.connect(master)
  const bus = {output, sources: new Set(), timer: 0}
  channels.set(name, bus)
  return bus
}

function start(bus, source, at = ctx.currentTime, stop) {
  bus.sources.add(source)
  source.onended = () => {
    source.disconnect()
    bus.sources.delete(source)
  }
  source.start(at)
  if (stop != null) source.stop(stop)
}

function tone({type = 'sine', f = 440, to = null, dur = 0.12, vol = 0.25, delay = 0, attack = 0.005}, bus = channel('sound')) {
  const t0 = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(f, t0)
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(vol, t0 + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain).connect(bus.output)
  start(bus, osc, t0, t0 + dur + 0.03)
}

function noise({dur = 0.1, vol = 0.2, delay = 0, hp = 800}) {
  const bus = channel('sound')
  const frames = Math.max(1, Math.floor(ctx.sampleRate * dur))
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = hp
  const gain = ctx.createGain()
  gain.gain.value = vol
  src.connect(filter).connect(gain).connect(bus.output)
  start(bus, src, ctx.currentTime + delay)
}

// 海水、炉火均为低通噪声。炉火同时叠上不规则的松木爆裂声。
function texture(bus, seconds, cutoff, volume, period, fire = false) {
  const frames = Math.floor(seconds * ctx.sampleRate)
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = cutoff + 4423
  let ember = 0
  let crackle = 0
  const decay = Math.exp(-1 / (0.006 * ctx.sampleRate))
  for (let i = 0; i < frames; i++) {
    seed = seed * 16807 % 2147483647
    const sample = seed / 1073741824 - 1
    if (fire) {
      if (--ember <= 0) {
        ember = Math.floor((0.03 + sample * sample * 0.45) * ctx.sampleRate)
        crackle = 0.4 + 0.45 * sample
      }
      crackle *= decay
    }
    data[i] = sample * (fire ? 0.025 + crackle : 1)
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = cutoff
  filter.Q.value = -3
  const swell = ctx.createGain()
  swell.gain.value = volume
  const depth = ctx.createGain()
  depth.gain.value = volume * (fire ? 0.3 : 0.82)
  const cycle = ctx.createOscillator()
  cycle.frequency.value = 1 / period
  cycle.connect(depth).connect(swell.gain)
  source.connect(filter).connect(swell).connect(bus.output)
  start(bus, source)
  start(bus, cycle)
}

// 每次只提前一小节交给 Web Audio。计时器只负责补谱，节拍跟随音频时钟。
function perform(bus, playBar) {
  let bar = 0
  let next = ctx.currentTime + 0.14
  function refill() {
    if (!visible()) return
    if (bar === 0 || (ctx.state === 'running' && next - ctx.currentTime <= 0.25)) {
      next = Math.max(next, ctx.currentTime + 0.03)
      next += playBar(bar++, next - ctx.currentTime)
    }
    const until = (next - ctx.currentTime - 0.22) * 1000
    bus.timer = setTimeout(refill, ctx.state === 'running' ? Math.max(120, until) : 800)
  }
  refill()
}

// 小屋主题曲《回潮》。四拍的拨弦低音和软琴错开，八小节后回答上一段旋律。
const score = [
  [48, 67, 72, 76, 74], [43, 71, 67, 62], [45, 64, 69, 72, 76], [40, 71, 67],
  [41, 69, 72, 74, 76], [48, 72, 67, 64], [38, 65, 69, 72], [43, 71, 67],
  [48, 76, 79, 76, 74], [43, 74, 71, 67], [45, 69, 72, 76, 79], [40, 76, 71],
  [41, 72, 69, 67, 69], [43, 71, 74, 67], [48, 64, 67, 72], [48, 60]
]
const hz = midi => 440 * Math.pow(2, (midi - 69) / 12)
let soundtrack=''
const areaMusic = {
  tide:[[50,69,74,78,81],[43,71,74,79],[47,66,74,78,76],[45,73,69,64]],
  jelly:[[53,72,77,81,84],[46,74,77,82,86],[48,76,79,84,81],[53,77,72,69]],
  cafe:[[48,64,67,69,72],[45,67,71,72],[41,69,72,76,74],[43,74,71,67,64]],
  beacon:[[45,64,69,72],[40,71,67],[41,64,69,72,76],[38,65,69,74]],
  volley:[[50,66,69,74,78],[47,74,78,81],[43,71,74,79,81],[45,76,73,69,64]],
  lake:[[41,60,65,72],[48,67,64],[46,65,69,74],[43,62,69]]
}
function song(bus) {
  perform(bus, (index, when) => {
    const bars = areaMusic[soundtrack] || score
    const [bass, ...notes] = bars[index % bars.length]
    const beat = 60 / 78
    tone({f: hz(bass), vol: 0.14, dur: 3.3, delay: when, attack: 0.05}, bus)
    tone({f: hz(bass + 7), vol: 0.07, dur: 2.7, delay: when + 1.5 * beat, attack: 0.06}, bus)
    notes.forEach((note, i) => {
      const delay = when + beat * [0, 1, 2.5, 3][i]
      const f = hz(note)
      tone({f, dur: 2.5, vol: i ? 0.084 : 0.105, delay, attack: 0.032}, bus)
      tone({f: f * 2.002, dur: 0.56, vol: 0.026, delay, attack: 0.016}, bus)
    })
    return 4 * beat
  })
}

function chimes(bus) {
  perform(bus, (i, when) => {
    const order = [[76, 79], [81, 74, 79], [84], [79, 76, 72]][i % 4]
    order.forEach((note, n) => {
      const delay = when + [0, 0.217, 0.59][n]
      const f = hz(note)
      tone({f, dur: 3.5, vol: 0.07, delay, attack: 0.011}, bus)
      tone({f: f * 2.73, dur: 1.18, vol: 0.019, delay}, bus)
    })
    return [8.7, 13.4, 6.9, 11][i % 4]
  })
}

const ambience = {
  surf() {
    const bus = channel('surf', 0.09)
    texture(bus, 2.11, 470, 0.88, 7.5)
    texture(bus, 2.93, 1900, 0.32, 11.6)
  },
  fire() {
    const bus = channel('fire', 0.22)
    texture(bus, 2.73, 260, 0.58, 3.6)
    texture(bus, 4.21, 5300, 1.8, 2.9, true)
  },
  chime() { chimes(channel('chime', 0.6)) },
  music() { song(channel('music', 0.68)) }
}

function syncSurf() {
  if (!visible()) return pause()
  if (!store.get('sound')) silence('sound')
  if (!unlocked) return
  const enabled = Object.keys(ambience).filter(key => store.get(key) === true)
  for (const key of Object.keys(ambience)) if (!enabled.includes(key)) silence(key)
  if (!enabled.length) return
  try {
    if (!context()) return
    for (const key of enabled) {
      if (channels.has(key)) continue
      try { ambience[key]() } catch { silence(key) }
    }
  } catch { /* 手机浏览器禁止播放时，保留设置，下一次手势再试 */ }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener?.('visibilitychange', syncSurf)
  window.addEventListener?.('pagehide', () => {
    away = true
    pause()
  })
  window.addEventListener?.('pageshow', () => {
    away = false
    syncSurf()
  })
  // 部分 iPhone 在来电或切应用后，只有下一次真实手势才能恢复音频。
  const retry = () => {
    if (visible() && (!unlocked || ctx?.state !== 'running')) audio.unlock()
  }
  document.addEventListener?.('touchend', retry, {passive: true})
  document.addEventListener?.('keydown', retry)
}

// 每款游戏沿用其材质音色收尾，正向与下行乐句分别用于获胜与惜败。
const endings = {
  tide:['splash','sine',.105,[62,69,74,78,81],[62,57,54]],
  jelly:['bounce','triangle',.086,[65,69,72,77,84],[69,65,53]],
  volley:['spike','triangle',.108,[71,74,78,83],[64,61,57]],
  beacon:['chime','sine',.154,[64,69,72,76,81],[64,60,57]],
  cafe:['chop','triangle',.101,[60,64,67,72,76],[67,60,52]],
  lake:['reel','sine',.178,[60,65,69,72,77],[65,60,53]],
  gomoku:      ['wood',  'triangle', 0.115, [55, 62, 67, 74], [62, 55, 50]],
  reversi:     ['wood',  'sine',     0.082, [59, 62, 66, 71], [66, 62, 59]],
  dots:        ['paper', 'triangle', 0.105, [64, 67, 72, 76], [67, 64, 57]],
  memory:      ['paper', 'sine',     0.131, [72, 76, 79, 84], [76, 72, 69]],
  drawguess:   ['paper', 'sine',     0.095, [65, 69, 72, 77], [72, 69, 65]],
  airhockey:   ['hit',   'triangle', 0.074, [50, 57, 62, 69, 74], [57, 50, 45]],
  starbridge:  ['glass', 'sine',     0.14,  [67, 72, 76, 79, 84], [72, 67, 64]],
  rings:       ['wood',  'sine',     0.098, [57, 64, 69, 73, 76], [69, 64, 57]],
  blockbattle: ['drop',  'square',   0.073, [60, 63, 67, 72, 79], [63, 60, 48]],
  snake:       ['move',  'triangle', 0.066, [62, 66, 69, 74, 78], [69, 66, 57]],
  react:       ['tick',  'square',   0.092, [67, 71, 74, 79], [71, 67, 62]]
}

function finale(name, gameId) {
  const [cue, type, beat, win, lose] = endings[gameId]
  SOUNDS[cue]()
  const notes = name === 'win' ? win : lose
  notes.forEach((note, i) => {
    const last = i === notes.length - 1
    const delay = 0.056 + i * beat * (name === 'lose' ? 1.42 : 1)
    tone({f: hz(note), type, dur: last ? 0.55 : 0.25, vol: type === 'square' ? 0.078 : 0.19, delay})
    if (last) tone({f: hz(note - 12), dur: 0.8, vol: 0.12, delay})
  })
}

const SOUNDS = {
  step:()=>noise({dur:.044,hp:430,vol:.075}),
  bounce:()=>tone({type:'sine',f:142,to:514,dur:.148,vol:.17}),
  spike:()=>{noise({dur:.098,hp:620,vol:.23});tone({f:206,to:78,dur:.14,vol:.2})},
  chop:()=>{noise({dur:.028,hp:1740,vol:.15});tone({type:'triangle',f:520,to:260,dur:.064,vol:.1})},
  sizzle:()=>noise({dur:.65,hp:2400,vol:.1}),
  splash:()=>{
    noise({dur:.34,hp:660,vol:.105})
    for(let i=0;i<4;i++) tone({f:245+i*59,to:610+i*120,dur:.083,delay:i*.047,vol:.074})
  },
  reel:()=>{for(let i=0;i<4;i++) noise({dur:.022,hp:1950,vol:.105,delay:i*.048})},
  chime:()=>{for(const f of [784,1175,1568]) tone({f,dur:.58,vol:.058,delay:(f-784)/6000})},
  wood: () => {
    noise({dur: 0.021, vol: 0.095, hp: 840})
    tone({type: 'triangle', f: 408, to: 172, dur: 0.072, vol: 0.17, attack: 0.003})
    tone({f: 117, to: 83, dur: 0.105, vol: 0.14})
  },
  paper: () => {
    noise({dur: 0.075, vol: 0.062, hp: 2400})
    noise({dur: 0.117, vol: 0.042, delay: 0.033, hp: 1300})
    noise({dur: 0.063, vol: 0.026, delay: 0.118, hp: 3850})
  },
  glass: () => {
    tone({f: 1124, dur: 0.21, vol: 0.091, attack: 0.002})
    tone({f: 1816, dur: 0.19, vol: 0.056, delay: 0.002})
    tone({f: 3050, dur: 0.09, vol: 0.02})
  },
  click: () => tone({type: 'triangle', f: 620, to: 520, dur: 0.06, vol: 0.14}),
  ready: () => {
    tone({type: 'triangle', f: 520, dur: 0.08, vol: 0.18})
    tone({type: 'triangle', f: 780, dur: 0.12, vol: 0.18, delay: 0.08})
  },
  start: () => {
    tone({type: 'square', f: 440, dur: 0.09, vol: 0.12})
    tone({type: 'square', f: 660, dur: 0.09, vol: 0.12, delay: 0.1})
    tone({type: 'square', f: 880, dur: 0.16, vol: 0.14, delay: 0.2})
  },
  tick: () => tone({type: 'square', f: 900, dur: 0.04, vol: 0.08}),
  place: () => {
    noise({dur: 0.05, vol: 0.18, hp: 1500})
    tone({type: 'sine', f: 240, to: 150, dur: 0.09, vol: 0.22})
  },
  hit: () => {
    tone({type: 'triangle', f: 320, to: 180, dur: 0.07, vol: 0.22})
    noise({dur: 0.03, vol: 0.12, hp: 2500})
  },
  wall: () => tone({type: 'sine', f: 190, to: 130, dur: 0.06, vol: 0.16}),
  goal: () => {
    tone({type: 'sawtooth', f: 300, to: 90, dur: 0.35, vol: 0.2})
    noise({dur: 0.2, vol: 0.14, hp: 600})
  },
  move: () => tone({type: 'triangle', f: 380, dur: 0.035, vol: 0.08}),
  rotate: () => tone({type: 'triangle', f: 520, dur: 0.05, vol: 0.1}),
  drop: () => {
    noise({dur: 0.06, vol: 0.16, hp: 900})
    tone({type: 'sine', f: 160, to: 90, dur: 0.1, vol: 0.2})
  },
  clear: () => {
    ;[523, 659, 784, 1047].forEach((f, i) => tone({type: 'triangle', f, dur: 0.1, vol: 0.16, delay: i * 0.05}))
  },
  garbage: () => tone({type: 'sawtooth', f: 140, to: 80, dur: 0.22, vol: 0.16}),
  cast: () => tone({type: 'triangle', f: 300, to: 620, dur: 0.12, vol: 0.14}),
  block: () => {
    tone({type: 'square', f: 520, to: 380, dur: 0.06, vol: 0.14})
    noise({dur: 0.04, vol: 0.12, hp: 3000})
  },
  parry: () => {
    tone({type: 'triangle', f: 980, to: 1480, dur: 0.14, vol: 0.2})
    tone({type: 'sine', f: 1960, dur: 0.1, vol: 0.1, delay: 0.02})
  },
  dodge: () => noise({dur: 0.12, vol: 0.12, hp: 1200}),
  correct: () => {
    ;[659, 880, 1175].forEach((f, i) => tone({type: 'triangle', f, dur: 0.14, vol: 0.2, delay: i * 0.07}))
  },
  wrong: () => {
    tone({type: 'square', f: 220, to: 160, dur: 0.14, vol: 0.12})
  },
  join: () => {
    tone({type: 'sine', f: 660, dur: 0.1, vol: 0.18})
    tone({type: 'sine', f: 990, dur: 0.14, vol: 0.18, delay: 0.09})
  },
  leave: () => tone({type: 'sine', f: 520, to: 260, dur: 0.22, vol: 0.16}),
  win: () => {
    ;[523, 659, 784, 1047, 1319].forEach((f, i) =>
      tone({type: 'triangle', f, dur: 0.2, vol: 0.22, delay: i * 0.09})
    )
  },
  lose: () => {
    ;[392, 330, 262].forEach((f, i) => tone({type: 'triangle', f, dur: 0.22, vol: 0.18, delay: i * 0.12}))
  }
}

// 灯塔沿线的七音八音盒，第二层是短促的金属泛音。
;[72, 74, 76, 79, 81, 84, 88].forEach((note, i) => {
  SOUNDS['bridge' + i] = () => {
    const f = hz(note)
    tone({f, dur: 0.72, vol: 0.14, attack: 0.006})
    tone({f: f * 2.02, dur: 0.25, vol: 0.039, attack: 0.002})
    tone({f: f * 3.98, dur: 0.09, vol: 0.016, attack: 0.001})
  }
})

export const audio = {
  scene(id) {
    if (soundtrack===id) return
    soundtrack=id
    if (unlocked && store.get('music')) {silence('music');syncSurf()}
  },
  /** 首次用户手势里调用一次，解锁移动端音频 */
  unlock() {
    if (!visible()) return
    unlocked = true
    try {
      if (store.get('sound')) context()
      syncSurf()
    } catch { /* 音频上下文不可用时继续静音运行 */ }
  },
  syncSurf,
  play(name, gameId) {
    if (!visible() || !store.get('sound') || !Object.prototype.hasOwnProperty.call(SOUNDS, name)) return
    try {
      if (!context()) return
      if ((name === 'win' || name === 'lose') && Object.prototype.hasOwnProperty.call(endings, gameId)) {
        finale(name, gameId)
      } else {
        SOUNDS[name]()
      }
    } catch { /* 音频失败不影响游戏 */ }
  }
}
