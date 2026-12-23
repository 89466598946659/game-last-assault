// 每个游戏事件对应一个函数。
import { Gun } from '../game/weapons'
import { Slot, ctx, cue, enabled, notes, play, slots, tone } from './mixer'

// 枪声合成音。初始步枪暂无录音；S、M、L 在录音未就绪时也用这里的声音。
function synthShot(gun: Gun) {
  if (gun === Gun.laser) {
    tone(1580, 170, 0.17, 0.068, 'sawtooth')
    tone(2290, 450, 0.105, 0.042, 'sine')
    return
  }
  const heavy = gun === Gun.spread,
    fast = gun === Gun.machine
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
const sustained: Partial<Record<Gun, { tap?: string; hold: string; loop: [number, number] }>> = {
  M: { tap: 'shot-machine', hold: 'shot-machine-burst', loop: [0, 0.6] },
}
// 两次开火间隔小于此值视为按住不放。
const holdGap = 0.2
let lastGun: Gun | undefined,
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
function hold(gun: Gun, interval: number) {
  const spec = sustained[gun]!
  const v = play(spec.hold, { slot: Slot.hold, loop: true })
  if (!v) return
  // 按机枪实际射击间隔放慢连发录音。
  if (gun === Gun.machine) v.src.playbackRate.value = 0.07 / interval
  const buffer = v.src.buffer!
  const start = v.src.loopStart
  v.src.loopEnd = zeroCross(buffer, Math.min(start + spec.loop[1], buffer.duration))
  v.src.loopStart = zeroCross(buffer, start + spec.loop[0])
  return v
}
const shots: Partial<Record<Gun, string>> = { S: 'shot-spread', M: 'shot-machine', L: 'shot-laser' }
export function gunshot(gun: Gun, interval: number) {
  if (!ctx || !enabled) return
  const now = ctx.currentTime
  const spec = sustained[gun]
  if (spec) {
    const held = gun === lastGun && now - lastShot < holdGap
    lastGun = gun
    lastShot = now
    if (held && slots.hold?.src.loop) return
    if (held || !spec.tap ? hold(gun, interval) : play(spec.tap, { slot: Slot.hold })) return
  }
  // TODO: 补录 初始步枪枪声 shot-rifle.mp3，补上后删掉这里的合成音。
  cue(shots[gun] ?? 'shot-rifle', () => synthShot(gun), Slot.gun)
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
export const pageCue = () => cue('click', () => tone(660, 990, 0.12))
export const selectCue = (duo: boolean) =>
  cue('select', () => notes(duo ? [988, 1480] : [1175, 1568], 0.038), Slot.ui)
// 剧情页：打字时的轻微电台噪点，换句时的短提示音。
export const typeCue = () => cue('type', () => tone(1500 + Math.random() * 500, 1100, 0.022, 0.01), Slot.type)
export const lineCue = () => cue('line', () => notes([880, 1320], 0.03), Slot.ui)
export const startCue = () => cue('start', () => notes([523, 784, 1047, 1568], 0.064), Slot.ui)

// 以下事件已有录音，合成音只在录音未就绪时使用。
export const playerDeath = () => cue('player-death', () => tone(410, 54, 0.28, 0.08, 'sawtooth'))
export const pickup = (heal: boolean) => cue(heal ? 'pickup-heal' : 'pickup-weapon', () => tone(530, 1500, 0.22), Slot.pickup)
export const bossHit = () => cue('hit-boss', () => impact(true), Slot.bossHit)
export const cannon = () => cue('flame', () => tone(112, 30, 0.22), Slot.cannon)
export const bossDown = () => cue('boss-down', () => {}, Slot.finale)
export const chime = () => cue('pause', () => tone(370, 760, 0.23), Slot.ui)
// 首领消失时播放。与首领爆炸声共用槽位，避免被暂停等界面音打断。
export const stageClear = () => cue('stage-clear', () => tone(360, 1280, 0.7), Slot.finale)

// 机关与首领预警，只用合成音。
export function stone() {
  tone(700, 105, 0.24, 0.19, 'noise')
  tone(123, 48, 0.13, 0.055, 'triangle')
}
export function press() {
  tone(100, 28, 0.35, 0.19, 'sine')
  tone(1850, 155, 0.23, 0.26, 'noise')
  tone(360, 210, 0.29, 0.045, 'triangle')
}
// 第四关：尸潮低吼、楼体开裂、酸液和巨像脚步。
export function groan() {
  tone(128, 71, 0.62, 0.05, 'sawtooth')
  tone(410, 160, 0.5, 0.03, 'noise')
}
export function crack() {
  tone(1500, 240, 0.16, 0.12, 'noise')
  tone(210, 88, 0.4, 0.05, 'triangle')
}
export function spit() {
  tone(320, 96, 0.2, 0.06, 'sine')
  tone(1200, 380, 0.13, 0.05, 'noise')
}
export function stomp() {
  tone(76, 25, 0.3, 0.2, 'sine')
  tone(520, 70, 0.17, 0.12, 'noise')
}
// 第五关：冰面碎裂、冰原兽嚎叫、战车引擎和履带冲撞。
export function shatter() {
  tone(2600, 900, 0.14, 0.13, 'noise')
  tone(1900, 620, 0.2, 0.04, 'triangle')
}
export function gale() {
  tone(300, 900, 1.2, 0.12, 'noise')
  tone(170, 260, 1, 0.02, 'sine')
}
export function howl() {
  tone(210, 480, 0.24, 0.05, 'sawtooth')
  tone(480, 150, 0.4, 0.04, 'triangle')
}
export function engine() {
  tone(46, 92, 0.95, 0.11, 'sawtooth')
  tone(260, 540, 0.8, 0.06, 'noise')
}
export const alarm = () => notes([690, 540], 0.104)

// 停火后结束连发循环，游戏进行中每帧调用。
export function settleHold() {
  const v = slots.hold
  if (ctx && v?.src.loop && ctx.currentTime - lastShot > holdGap) v.src.loop = false
}
