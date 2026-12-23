// 关卡底噪，走音效总线。每局只保持一条风声和一条低频机械声，由各关的 ambience 给出当前参数。
import { ctx, effects, enabled, noiseBuffer, tone, voice } from './mixer'

// 每隔几秒响一次的环境细节。
const details = {
  // 虫鸣。
  insects(now: number) {
    for (let i = 0; i < 3; i++) voice(effects, now + i * 0.085, 3600, 3870, 0.062, 0.009, 'sine')
  },
  // 泄压与金属回响。
  steam() {
    tone(2550, 380, 0.72, 0.067, 'noise')
    tone(460, 130, 0.26, 0.021, 'triangle')
  },
  // 远处的防空警报。
  siren() {
    tone(420, 610, 1.3, 0.016, 'triangle')
    tone(300, 90, 0.7, 0.03, 'noise')
  },
  // 阵风。
  gust() {
    tone(450, 130, 0.8, 0.055, 'noise')
  },
  // 实验室的滴水和远处的低鸣。
  drip(now: number) {
    for (let i = 0; i < 2; i++) voice(effects, now + i * 0.19, 1500 - i * 260, 620, 0.09, 0.018, 'sine')
    tone(74, 58, 1.1, 0.022, 'triangle')
  },
}
export type Ambience = {
  // 风声或水声的低通截止频率与音量。
  cutoff: number
  wind: number
  // 机械声的音高与音量，音量为 0 时静音。
  pitch: number
  hum: number
  detail: keyof typeof details
}

type Bed = { wind: AudioBufferSourceNode; hum: OscillatorNode; filter: BiquadFilterNode; air: GainNode; engine: GainNode }
let bed: Bed | undefined
let nextDetail = 0
function openBed(ctx: AudioContext): Bed {
  const wind = ctx.createBufferSource(),
    hum = ctx.createOscillator()
  const filter = ctx.createBiquadFilter(),
    air = ctx.createGain(),
    engine = ctx.createGain()
  wind.buffer = noiseBuffer
  wind.loop = true
  filter.type = 'lowpass'
  air.gain.value = engine.gain.value = 0
  wind.connect(filter).connect(air).connect(effects)
  hum.connect(engine).connect(effects)
  wind.start()
  hum.start()
  nextDetail = ctx.currentTime + 1
  return { wind, hum, filter, air, engine }
}
// 游戏进行中每帧调用。
export function playAmbience({ cutoff, wind, pitch, hum, detail }: Ambience) {
  if (!ctx || !enabled) return
  const now = ctx.currentTime
  bed ??= openBed(ctx)
  bed.filter.frequency.setTargetAtTime(cutoff * (1 + 0.14 * Math.sin(now * 1.6)), now, 0.2)
  bed.air.gain.setTargetAtTime(wind, now, 0.18)
  bed.hum.frequency.setTargetAtTime(pitch, now, 0.15)
  bed.engine.gain.setTargetAtTime(hum, now, 0.16)
  if (now < nextDetail) return
  nextDetail = now + 2.8 + Math.random() * 2
  details[detail](now)
}
export function stopAmbience() {
  if (!ctx || !bed) return
  const now = ctx.currentTime
  for (const bus of [bed.air, bed.engine]) bus.gain.setTargetAtTime(0, now, 0.02)
  bed.wind.stop(now + 0.13)
  bed.hum.stop(now + 0.13)
  bed = undefined
}
