// 声音混合。有录音时播放录音，录音缺失、未就绪或无法解码时改用 Web Audio 合成音。
// 信号路径：音效 / 音乐 -> 压缩器 -> 输出。
import { loadSamples, loopPadding, pick } from './samples'

let ctx: AudioContext | undefined
let effects: GainNode, music: GainNode, noiseBuffer: AudioBuffer
export let enabled = true,
  musicOn = true

// 每个录音的目标响度（均方根）。录音播放时按此归一化，调整混音只改这里。
const levels: Record<string, number> = {
  'music-intro': 0.075,
  'music-stage01-loop': 0.06,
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
}

// 录音在模块加载时就开始下载解码，首次点击后即可出声。
void loadSamples((group) => {
  if(group==='music-intro') playTitle()
  if(group==='music-stage01-loop'&&playing&&!track&&ctx)startTrack(ctx.currentTime)
})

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
  if (ctx.state === 'suspended') void ctx.resume().catch(()=>{})
}

type Voice = { src: AudioBufferSourceNode; env: GainNode }
// 每个槽位同时只保留一个声音，新声音会淡出旧的，避免快速连发时层层叠加。
const slots: Record<string, Voice | undefined> = {}
function fade(v: Voice | undefined, time = 0.012) {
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
  slot?: string
  when?: number
  offset?: number
  loop?: boolean
}
// 播放录音。返回 undefined 表示没有可用录音，由调用方改用合成音。
function play(name: string, { bus = effects, slot = '', when = 0, offset = 0, loop = false }: PlayOptions = {}) {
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
  env.gain.value = (levels[name] ?? 0.1) / s.rms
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
function cue(name: string, synth: () => void, slot = '') {
  if (ctx && enabled && !play(name, { slot })) synth()
}

// 合成一个音：音高在 duration 内从 from 滑到 to，type 为 noise 时是带通滤波的白噪声。
function voice(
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
function tone(
  from: number,
  to: number,
  duration: number,
  volume = 0.04,
  type: OscillatorType | 'noise' = 'square',
) {
  if (ctx && enabled) voice(effects, ctx.currentTime, from, to, duration, volume, type)
}

// 枪声合成音。初始步枪暂无录音；S、M、L 在录音未就绪时也用这里的声音。
function synthShot(gun: string) {
  if (gun === 'L') {
    tone(1580, 170, 0.17, 0.068, 'sawtooth')
    tone(2290, 450, 0.105, 0.042, 'sine')
    return
  }
  const heavy = gun === 'S',
    fast = gun === 'M'
  tone(
    fast ? 5100 : 3300,
    heavy ? 170 : 620,
    heavy ? 0.23 : fast ? 0.056 : 0.105,
    heavy ? 0.46 : 0.31,
    'noise',
  )
  tone(heavy ? 128 : fast ? 290 : 195, 43, heavy ? 0.21 : fast ? 0.045 : 0.093, 0.135, 'triangle')
  tone(fast ? 920 : 650, 155, 0.035, 0.042)
}

// 可以按住连发的枪：按住时循环录音中段，松开后关闭循环，让录音自带的尾音自然放完。
// tap 为点射时播放的录音，缺省时点射也用 hold 录音；loop 为循环区间（秒）。
// M 的连射录音约每 70ms 一发，循环前 0.6 秒（约九发）。
const sustained: Record<string, { tap?: string; hold: string; loop: [number, number] }> = {
  M: { tap: 'shot-machine', hold: 'shot-machine-burst', loop: [0, 0.6] },
}
// 两次开火间隔小于此值视为按住不放。
const holdGap = 0.2
let lastGun = '',
  lastShot = -1
// 循环点对齐到波形的上升过零点，避免接缝处咔哒响。
function zeroCross(buffer: AudioBuffer, time: number) {
  const data = buffer.getChannelData(0)
  const from = Math.min(data.length - 2, Math.round(time * buffer.sampleRate))
  for (let d = 0; d < buffer.sampleRate * 0.01; d++)
    for (const i of [from + d, from - d])
      if (i > 0 && i < data.length && data[i - 1] < 0 && data[i] >= 0) return i / buffer.sampleRate
  return time
}
function hold(gun: string, interval: number) {
  const spec = sustained[gun]
  const v = play(spec.hold, { slot: 'hold', loop: true })
  if (!v) return
  // 按机枪实际射击间隔放慢连发录音。
  if (gun === 'M') v.src.playbackRate.value = 0.07 / interval
  const buffer = v.src.buffer!
  const start = v.src.loopStart
  v.src.loopEnd = zeroCross(buffer, Math.min(start + spec.loop[1], buffer.duration))
  v.src.loopStart = zeroCross(buffer, start + spec.loop[0])
  return v
}
const shots: Record<string, string> = { S: 'shot-spread', M: 'shot-machine', L: 'shot-laser' }
export function gunshot(gun: string, interval: number) {
  if (!ctx || !enabled) return
  const now = ctx.currentTime
  const spec = sustained[gun]
  if (spec) {
    const held = gun === lastGun && now - lastShot < holdGap
    lastGun = gun
    lastShot = now
    if (held && slots.hold?.src.loop) return
    if (held || !spec.tap ? hold(gun, interval) : play(spec.tap, { slot: 'hold' })) return
  }
  // TODO: 补录 初始步枪枪声 shot-rifle.mp3，补上后删掉这里的合成音。
  cue(shots[gun] ?? 'shot-rifle', () => synthShot(gun), 'gun')
}
// 游戏进行中每帧调用：停火后结束连发循环。
export function tick(stage: number, progress: number, scene: boolean) {
  soundscape(stage, progress, scene)
  const v = slots.hold
  if (ctx && v?.src.loop && ctx.currentTime - lastShot > holdGap) v.src.loop = false
}

// 以下是暂无录音、只用合成音的事件。补录时按 TODO 里的文件名放进 assets/audio/，
// 同名多个变体可用 -1、-2 后缀，重新构建后自动优先使用录音，再到 levels 里调响度。
// TODO: 补录跳跃 jump.mp3。
export const jump = () => cue('jump', () => tone(240, 800, 0.16))
// TODO: 补录落地 land.mp3 和落水 land-water.mp3。
export const land = (water: boolean) =>
  cue(water ? 'land-water' : 'land', () => tone(water ? 1800 : 320, 90, 0.09, 0.09, 'noise'))
// TODO: 补录巡逻兵开火 enemy-shot.mp3 和无人机开火 drone-shot.mp3。
export const enemyShot = () => cue('enemy-shot', () => tone(175, 74, 0.13, 0.02))
export const droneShot = () => cue('drone-shot', () => tone(730, 180, 0.14, 0.026))
// TODO: 补录敌弹擦身而过的呼啸声 whizz.mp3。
export const whizz = () => cue('whizz', () => tone(1600, 460, 0.105, 0.025, 'sine'))
// TODO: 补录命中金属 hit-metal.mp3（无人机）和命中人体 hit-body.mp3（巡逻兵）。
export const impact = (metal: boolean) =>
  cue(metal ? 'hit-metal' : 'hit-body', () => {
    tone(metal ? 2300 : 1150, metal ? 750 : 180, 0.071, 0.115, 'noise')
    tone(metal ? 1150 : 210, metal ? 640 : 73, 0.064, 0.048, metal ? 'sine' : 'triangle')
  })
// TODO: 补录打中堡垒核心弱点的提示音 hit-core.mp3。
export const coreHit = () => cue('hit-core', () => tone(1580, 2100, 0.08, 0.026, 'sine'))
// TODO: 补录爆炸 explosion.mp3，建议准备 explosion-1、explosion-2 等多个变体。
export const explosion = () =>
  cue('explosion', () => {
    tone(112, 24, 0.36, 0.2, 'triangle')
    tone(1900, 70, 0.42, 0.38, 'noise')
  })
// TODO: 补录界面按钮音 click.mp3。
const click = () => cue('click', () => tone(660, 990, 0.12))
function notes(frequencies:number[],spacing:number){
 if(!ctx||!enabled)return
 const now=ctx.currentTime
 frequencies.forEach((hz,i)=>{
  const t=now+i*spacing
  voice(effects,t,hz,hz,.105,.078,'triangle')
  voice(effects,t,hz*2,hz*2,.048,.026,'square')
 })
}
export const selectCue=(duo:boolean)=>cue('select',()=>notes(duo?[988,1480]:[1175,1568],.038),'ui')
// 剧情页：打字时的轻微电台噪点，换句时的短提示音。
export const typeCue=()=>cue('type',()=>tone(1500+Math.random()*500,1100,.022,.01),'type')
export const lineCue=()=>cue('line',()=>notes([880,1320],.03),'ui')
export const pageCue=()=>click()
export const startCue=()=>cue('start',()=>notes([523,784,1047,1568],.064),'ui')

// 以下事件已有录音，合成音只在录音未就绪时使用。
export const playerDeath = () => cue('player-death', () => tone(410, 54, 0.28, 0.08, 'sawtooth'))
export const pickup = (heal: boolean) => cue(heal ? 'pickup-heal' : 'pickup-weapon', () => tone(530, 1500, 0.22), 'pickup')
export const bossHit = () => cue('hit-boss', () => impact(true), 'bossHit')
export const cannon = () => cue('flame', () => tone(112, 30, 0.22), 'cannon')
export const bossDown = () => cue('boss-down', () => {}, 'finale')
export const chime = () => cue('pause', () => tone(370, 760, 0.23), 'ui')
export function outcome(win: boolean) {
  fade(slots.finale, 0.15)
  // 最后一条命耗尽时已经播放死亡录音。
  if (win) cue('stage-clear', () => tone(360, 1280, 0.7), 'ui')
}

export function toggleSound() {
  unlock()
  enabled = !enabled
  if(!enabled){ stopBed(); fade(slots.hold) }
  if (ctx) effects.gain.setTargetAtTime(+enabled, ctx.currentTime, 0.005)
  click()
}

let titleActive=false, playing=false
let track:Voice|undefined, intro:Voice|undefined
let trackStart=0,offset=0

function playTitle(){
 if(titleActive&&musicOn&&!intro&&ctx?.state==='running')intro=play('music-intro',{bus:music})
}
export function titleMusic(active:boolean){
 titleActive=active
 if(!active){
  fade(intro,.018)
  intro=undefined
  return
 }
 fade(slots.ui)
 fade(slots.finale)
 unlock()
 if(ctx)ctx.onstatechange=playTitle
 playTitle()
}
function startTrack(when:number){
 track=play('music-stage01-loop',{bus:music,when,offset,loop:true})
 trackStart=when-offset
}
export function toggleMusic(){
 unlock()
 musicOn=!musicOn
 if(ctx)music.gain.setTargetAtTime(+musicOn,ctx.currentTime,.012)
 if(titleActive){
  if(!musicOn){fade(intro);intro=undefined}
  else playTitle()
 }
}
export function soundtrack(active:boolean,restart=false){
 playing=active
 if(!ctx)return
 const now=ctx.currentTime
 if(track){
  offset=(now-trackStart)%(track.src.loopEnd-track.src.loopStart)
  fade(track,.03)
  track=undefined
 }
 if(!active){
  stopBed()
  fade(slots.hold,.02)
  return
 }
 if(restart){
  offset=0
  fade(slots.ui)
  fade(slots.finale)
 }
 startTrack(now)
}

// 关卡底噪走音效总线。每局只保持一条风声和一条低频机械声。
let bed: { wind:AudioBufferSourceNode; hum:OscillatorNode; filter:BiquadFilterNode; air:GainNode; engine:GainNode } | undefined
let nextDetail=0
function soundscape(stage:number,progress:number,scene:boolean){
  if(!ctx || !playing || !enabled)return
  const now=ctx.currentTime
  if(!bed){
    const wind=ctx.createBufferSource(), hum=ctx.createOscillator()
    const filter=ctx.createBiquadFilter(),air=ctx.createGain(),engine=ctx.createGain()
    wind.buffer=noiseBuffer
    wind.loop=true
    filter.type='lowpass'
    air.gain.value=engine.gain.value=0
    wind.connect(filter).connect(air).connect(effects)
    hum.connect(engine).connect(effects)
    wind.start();hum.start()
    bed={wind,hum,filter,air,engine}
    nextDetail=now+1
  }
  const {filter,air,hum,engine}=bed
  const cold=stage===2 && progress>0.6 && progress<0.83
  const river=stage===3 || (stage===1 && [0.1,0.3,0.63].some(x=>Math.abs(x-progress)<0.055))
  const cutoff=river?1500:stage===1?480:cold?980:320
  filter.frequency.setTargetAtTime(cutoff*(1+0.14*Math.sin(now*1.6)),now,0.2)
  air.gain.setTargetAtTime(river?0.115:0.067,now,0.18)
  hum.frequency.setTargetAtTime(cold?96:stage===3?68:54,now,0.15)
  engine.gain.setTargetAtTime(stage===2?0.022:stage===3&&progress===1&&!scene?0.034:0,now,0.16)
  if(now<nextDetail)return
  nextDetail=now+2.8+Math.random()*2
  if(stage===1 && !scene){
    for(let i=0;i<3;i++)voice(effects,now+i*0.085,3600,3870,0.062,0.009,'sine')
  }else if(stage===2){
    tone(2550,380,0.72,0.067,'noise')
    tone(460,130,0.26,0.021,'triangle')
  }else tone(450,130,0.8,0.055,'noise')
}
function stopBed(){
  if(!ctx||!bed)return
  const now=ctx.currentTime
  for(const bus of [bed.air,bed.engine])bus.gain.setTargetAtTime(0,now,0.02)
  bed.wind.stop(now+0.13)
  bed.hum.stop(now+0.13)
  bed=undefined
}
export function stone(){
  tone(700,105,0.24,0.19,'noise')
  tone(123,48,0.13,0.055,'triangle')
}
export function press(){
  tone(100,28,0.35,0.19,'sine')
  tone(1850,155,0.23,0.26,'noise')
  tone(360,210,0.29,0.045,'triangle')
}
export function alarm(){
  if(ctx&&enabled)notes([690,540],0.104)
}
