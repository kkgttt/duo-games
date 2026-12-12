import {store} from './storage.js'

// WebAudio 合成音效：不依赖任何音频素材
let ctx = null
let master = null

function context() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tone({type = 'sine', f = 440, to = null, dur = 0.12, vol = 0.25, delay = 0, attack = 0.005}) {
  const ac = context()
  if (!ac) return
  const t0 = ac.currentTime + delay
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(f, t0)
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(vol, t0 + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain).connect(master)
  osc.start(t0)
  osc.stop(t0 + dur + 0.03)
}

function noise({dur = 0.1, vol = 0.2, delay = 0, hp = 800}) {
  const ac = context()
  if (!ac) return
  const t0 = ac.currentTime + delay
  const frames = Math.max(1, Math.floor(ac.sampleRate * dur))
  const buffer = ac.createBuffer(1, frames, ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames)
  const src = ac.createBufferSource()
  src.buffer = buffer
  const filter = ac.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = hp
  const gain = ac.createGain()
  gain.gain.value = vol
  src.connect(filter).connect(gain).connect(master)
  src.start(t0)
}

// 海浪由两层不同频率的滤波声组成。缓冲区和振荡器只在玩家开启后创建。
let unlocked = false
let surf = null

function stopSurf() {
  if (!surf) return
  for (const source of surf.sources) {
    source.stop()
    source.disconnect()
  }
  surf.gain.disconnect()
  surf = null
}

function syncSurf() {
  if (!unlocked || !store.get('surf') || document.hidden) {
    stopSurf()
    return
  }
  if (surf) return
  try {
    const ac = context()
    if (!ac) return
    const gain = ac.createGain()
    gain.gain.setValueAtTime(0, ac.currentTime)
    gain.gain.linearRampToValueAtTime(0.09, ac.currentTime + 1.2)
    gain.connect(master)
    surf = {sources: [], gain}
    let seed = 4423
    for (const [cutoff, period, duration] of [[470, 7.5, 2.11], [1900, 11.6, 2.93]]) {
      const frames = Math.floor(duration * ac.sampleRate)
      const buffer = ac.createBuffer(1, frames, ac.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < frames; i++) {
        seed = seed * 16807 % 2147483647
        data[i] = seed / 1073741824 - 1
      }
      const source = ac.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const filter = ac.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = cutoff
      filter.Q.value = -3
      const swell = ac.createGain()
      swell.gain.value = cutoff < 1000 ? 0.88 : 0.32
      const depth = ac.createGain()
      depth.gain.value = swell.gain.value * 0.82
      const cycle = ac.createOscillator()
      cycle.frequency.value = 1 / period
      cycle.connect(depth).connect(swell.gain)
      source.connect(filter).connect(swell).connect(gain)
      source.start()
      surf.sources.push(source)
      cycle.start()
      surf.sources.push(cycle)
    }
  } catch {
    stopSurf()
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener?.('visibilitychange', syncSurf)
  window.addEventListener?.('pagehide', stopSurf)
  window.addEventListener?.('pageshow', syncSurf)
}

const SOUNDS = {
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

export const audio = {
  /** 首次用户手势里调用一次，解锁移动端音频 */
  unlock() {
    unlocked = true
    try {
      context()
      syncSurf()
    } catch {
      /* 音频上下文不可用时继续静音运行 */
    }
  },
  syncSurf,
  play(name) {
    if (!store.get('sound')) return
    const sound = SOUNDS[name]
    if (!sound) return
    try {
      sound()
    } catch {
      /* 音频失败不影响游戏 */
    }
  }
}
