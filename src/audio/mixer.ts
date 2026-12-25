// 声音混合。有录音时播放录音，录音缺失、未就绪或无法解码时改用 Web Audio 合成音。
// 信号路径：音效 / 音乐 -> 压缩器 -> 输出。
import { loopPadding, pick } from './samples'

export let ctx: AudioContext | undefined
export let effects: GainNode, music: GainNode, noiseBuffer: AudioBuffer
export let enabled = true
export const setEnabled = (on: boolean) => {
  enabled = on
}

// 音乐的录音名，对应 assets/audio/ 下的文件名。每关各有一首配乐。
export const titleTrack = 'music-intro'
export const stageTrack = (stage: number) => `music-stage0${stage}-loop`
const trackLevel = 0.1
// 声音槽位：同一槽位同时只保留一个声音。
export const Slot = {
  gun: 'gun',
  hold: 'hold',
  ui: 'ui',
  type: 'type',
  pickup: 'pickup',
  bossHit: 'bossHit',
  cannon: 'cannon',
  finale: 'finale',
} as const
type Slot = (typeof Slot)[keyof typeof Slot]

// 每个录音的目标响度（均方根）。录音播放时按此归一化，调整混音只改这里。
const levels: Record<string, number> = {
  [titleTrack]: 0.11,
  'shot-rifle': 0.09,
  'shot-spread': 0.11,
  'shot-machine': 0.1,
  'shot-machine-burst': 0.1,
  'shot-laser': 0.11,
  'pickup-weapon': 0.09,
  'pickup-heal': 0.09,
  'hit-boss': 0.08,
  flame: 0.08,
  'boss-down': 0.13,
  'stage-clear': 0.1,
  'player-death': 0.11,
  pause: 0.08,
  explosion: 0.11,
  land: 0.05,
  select: 0.07,
  click: 0.11,
  blaze: 0.08,
  beam: 0.09,
  whoosh: 0.07,
  type: 0.02,
}

// 标题页尝试自动播放，浏览器拦截时在用户手势中恢复同一个上下文。
export function unlock() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    const limiter = ctx.createDynamicsCompressor()
    limiter.connect(ctx.destination)
    effects = ctx.createGain()
    music = ctx.createGain()
    effects.connect(limiter)
    music.connect(limiter)
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
}

export type Voice = { src: AudioBufferSourceNode; env: GainNode }
// 每个槽位同时只保留一个声音，新声音会淡出旧的，避免快速连发时层层叠加。
export const slots: Partial<Record<Slot, Voice>> = {}
export function fade(v: Voice | undefined, time = 0.012) {
  if (!v || !ctx) return
  const now = ctx.currentTime
  v.env.gain.cancelScheduledValues(now)
  v.env.gain.setTargetAtTime(0, now, time)
  try {
    v.src.stop(now + time * 6)
  } catch {
    // 已经停止。
  }
}
interface PlayOptions {
  bus?: GainNode
  slot?: Slot
  when?: number
  offset?: number
  loop?: boolean
}
// 播放录音。返回 undefined 表示没有可用录音，由调用方改用合成音。
export function play(name: string, { bus = effects, slot, when = 0, offset = 0, loop = false }: PlayOptions = {}) {
  const s = pick(name)
  if (!ctx || !s) return
  const src = ctx.createBufferSource()
  const env = ctx.createGain()
  src.buffer = s.buffer
  src.loop = loop
  if (loop) {
    src.loopStart = s.start + (name.endsWith('-loop') ? loopPadding : 0)
    src.loopEnd = name.endsWith('-loop') ? s.buffer.duration - loopPadding : s.buffer.duration
  }
  env.gain.value = (levels[name] ?? (bus === music ? trackLevel : 0.1)) / s.rms
  src.connect(env).connect(bus)
  src.start(Math.max(when, ctx.currentTime), (loop ? src.loopStart : s.start) + offset)
  const v = { src, env }
  if (slot) {
    fade(slots[slot])
    slots[slot] = v
    src.onended = () => {
      if (slots[slot] === v) slots[slot] = undefined
    }
  }
  return v
}
// 播放音效：关闭音效时不出声，没有录音时调用 synth 合成。
export function cue(name: string, synth: () => void, slot?: Slot) {
  if (ctx && enabled && !play(name, { slot })) synth()
}

// 合成一个音：音高在 duration 内从 from 滑到 to，type 为 noise 时是带通滤波的白噪声。
export function voice(
  bus: GainNode,
  t: number,
  from: number,
  to: number,
  duration: number,
  volume: number,
  type: OscillatorType | 'noise',
) {
  if (!ctx) return
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(volume, t + 0.003)
  env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  env.connect(bus)
  const source = type === 'noise' ? ctx.createBufferSource() : ctx.createOscillator()
  let pitch: AudioParam
  if (source instanceof OscillatorNode) {
    source.type = type as OscillatorType
    pitch = source.frequency
    source.connect(env)
  } else {
    source.buffer = noiseBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.8
    pitch = filter.frequency
    source.connect(filter).connect(env)
  }
  pitch.setValueAtTime(from, t)
  pitch.exponentialRampToValueAtTime(to, t + duration)
  source.start(t)
  source.stop(t + duration + 0.005)
}
export function tone(
  from: number,
  to: number,
  duration: number,
  volume = 0.04,
  type: OscillatorType | 'noise' = 'square',
) {
  if (ctx && enabled) voice(effects, ctx.currentTime, from, to, duration, volume, type)
}
// 依次奏出几个短音，spacing 为间隔秒数。
export function notes(frequencies: number[], spacing: number) {
  if (!ctx || !enabled) return
  const now = ctx.currentTime
  frequencies.forEach((hz, i) => {
    const t = now + i * spacing
    voice(effects, t, hz, hz, 0.105, 0.078, 'triangle')
    voice(effects, t, hz * 2, hz * 2, 0.048, 0.026, 'square')
  })
}
