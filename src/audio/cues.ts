// 每个游戏事件对应一个函数。
import { Gun } from '../game/weapons'
import { Slot, ctx, cue, enabled, fade, notes, play, slots, tone } from './mixer'

// 枪声合成音。只在录音未就绪时使用。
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

// 两名玩家的枪声各占一组槽位，同时开火互不打断。last 和 interval 为最近一次连发的时刻和射击间隔。
type Trigger = { shot: 'gun' | 'gun2'; hold: 'hold' | 'hold2'; last: number; interval: number }
const triggers: readonly [Trigger, Trigger] = [
  { shot: Slot.gun, hold: Slot.hold, last: -1, interval: 0 },
  { shot: Slot.gun2, hold: Slot.hold2, last: -1, interval: 0 },
]
// M 的单发录音在这段时间（秒）还有第二个峰，压低后一发只听到一声。
const echo = [0.06, 0.13] as const
// M 的前几发逐发播放，短按几发就响几声。
function machineShot(now: number, slot: Trigger['shot']) {
  const v = play('shot-machine', { slot })
  if (!v) return false
  const gain = v.env.gain
  const level = gain.value
  gain.setValueAtTime(level, now)
  gain.setTargetAtTime(level * 0.2, now + echo[0], 0.004)
  gain.setTargetAtTime(level, now + echo[1], 0.01)
  return true
}
// 从这一发起改用连发录音。
const burstFrom = 4
// 连发录音每 66.6ms 一发，循环前 9 发，0.66 秒之后是停火的尾音。
const burst = { name: 'shot-machine-burst', pace: 0.0666, loop: 0.599, tail: 0.66 }
// 循环点对齐到波形的上升过零点，避免接缝处咔哒响。
function zeroCross(buffer: AudioBuffer, time: number) {
  const data = buffer.getChannelData(0)
  const from = Math.min(data.length - 2, Math.round(time * buffer.sampleRate))
  for (let d = 0; d < buffer.sampleRate * 0.01; d++)
    for (const i of [from + d, from - d])
      if (i > 0 && i < data.length && data[i - 1] < 0 && data[i] >= 0) return i / buffer.sampleRate
  return time
}
function machineBurst(now: number, interval: number, trigger: Trigger) {
  if (!slots[trigger.hold]?.src.loop) {
    const v = play(burst.name, { slot: trigger.hold, loop: true })
    if (!v) return false
    fade(slots[trigger.shot])
    const { src } = v
    const start = src.loopStart
    src.loopEnd = zeroCross(src.buffer!, start + burst.loop)
    src.loopStart = zeroCross(src.buffer!, start)
  }
  // 按实际射击间隔放慢录音，途中拾取 R 也随之调整。
  slots[trigger.hold]!.src.playbackRate.value = burst.pace / interval
  trigger.last = now
  trigger.interval = interval
  return true
}
// 停火后结束连发循环并接上尾音，游戏进行中每帧调用。
export function settleHold() {
  if (!ctx) return
  for (const { hold, last, interval } of triggers) {
    if (!slots[hold]?.src.loop || ctx.currentTime - last < interval * 1.5) continue
    const tail = play(burst.name, { slot: hold, offset: burst.tail })
    if (tail) tail.src.playbackRate.value = burst.pace / interval
  }
}
const shots: Partial<Record<Gun, string>> = { S: 'shot-spread', M: 'shot-machine', L: 'shot-laser' }
// streak 为按住以来 M 连射到第几发。
export function gunshot(gun: Gun, interval: number, streak: number, partner: boolean) {
  if (!ctx || !enabled) return
  const trigger = triggers[Number(partner)]
  if (gun === Gun.machine) {
    const now = ctx.currentTime
    if (streak >= burstFrom ? machineBurst(now, interval, trigger) : machineShot(now, trigger.shot)) return
  }
  cue(shots[gun] ?? 'shot-rifle', () => synthShot(gun), trigger.shot)
}
// 走 cue() 的事件都有录音，合成音只在录音未就绪时使用。同名多个变体可用 -1、-2 后缀，响度在 levels 里调。
// 直接用 tone() 的机关、敌人和首领音效只有合成音，要补录时先改用 cue()。
// 士兵与无人机等开火，共用一个录音。连续响起时后一声顶掉前一声，不叠在一起，命中声同理。
export const enemyShot = () => cue('enemy-shot', () => tone(175, 74, 0.13, 0.02), Slot.enemyGun)
export const droneShot = () => cue('enemy-shot', () => tone(730, 180, 0.14, 0.026), Slot.enemyGun)
// 命中机械和命中士兵、活体。
export const impact = (metal: boolean) =>
  cue(
    metal ? 'hit-metal' : 'hit-body',
    () => {
      tone(metal ? 2300 : 1150, metal ? 750 : 180, 0.071, 0.115, 'noise')
      tone(metal ? 1150 : 210, metal ? 640 : 73, 0.064, 0.048, metal ? 'sine' : 'triangle')
    },
    Slot.hit,
  )
// 界面按钮的统一点击声。切换单双人、选关用 selectCue，暂停与继续用 chime，其余按钮都用它。
export const pageCue = () => cue('click', () => tone(660, 990, 0.12), Slot.ui)
export const selectCue = (duo: boolean) =>
  cue('select', () => notes(duo ? [988, 1480] : [1175, 1568], 0.038), Slot.ui)
// 落地。落水按用户要求不出声。
export const land = () => cue('land', () => tone(320, 90, 0.09, 0.09, 'noise'))
// 跑步的一次落脚，借用落地录音，放轻并随机变调，左右脚听起来不一样。
export const footstep = () => {
  if (!ctx || !enabled) return
  const v = play('land')
  if (!v) return tone(260, 90, 0.06, 0.05, 'noise')
  v.env.gain.value *= 0.8
  v.src.playbackRate.value = 1.1 + Math.random() * 0.25
}
// 台词逐字打出时的打字机敲键声，每出一个字调用一次，出字太快时隔几个字敲一下。
let lastKey = -1
export const typeCue = () => {
  if (!ctx || (ctx.currentTime >= lastKey && ctx.currentTime - lastKey < 0.08)) return
  lastKey = ctx.currentTime
  cue('type', () => tone(1500 + Math.random() * 500, 1100, 0.022, 0.01), Slot.type)
}
// 几处同时爆炸只响一声，不叠在一起变得刺耳。
let lastExplosion = -1
export const explosion = () => {
  if (!ctx || (ctx.currentTime >= lastExplosion && ctx.currentTime - lastExplosion < 0.06)) return
  lastExplosion = ctx.currentTime
  cue('explosion', () => {
    tone(112, 24, 0.36, 0.2, 'triangle')
    tone(1900, 70, 0.42, 0.38, 'noise')
  })
}
// 第七关通关时巢穴崩塌的爆炸，power 从 0 到 1，越大越响、越低沉，叠一层低频轰鸣。最后一下用专门的大爆炸录音。
export const caveIn = (power: number) => {
  if (!ctx || !enabled) return
  const v = play(power < 1 ? 'explosion' : 'collapse')
  if (v && power < 1) {
    v.env.gain.value *= 0.45 + power * 0.75
    v.src.playbackRate.value = 1.02 - power * 0.42 + Math.random() * 0.1
  } else if (!v) tone(1900, 70, 0.42, 0.15 + power * 0.25, 'noise')
  tone(74, 26, 0.5 + power * 0.9, 0.05 + power * 0.13, 'sine')
  if (power < 1) return
  // 最后一下：碎石倾泻的余响。
  tone(420, 60, 1, 0.24, 'noise')
  tone(46, 22, 2, 0.16, 'triangle')
}
// 喷火：第二关喷火兵和炉渣、第六关的火焰机关。
export const blaze = () =>
  cue('blaze', () => {
    tone(780, 260, 1, 0.16, 'noise')
    tone(92, 58, 0.9, 0.06, 'sawtooth')
  })
// 第七关神经束放电。录音按放电时长截短。
export const beam = () =>
  cue('beam', () => {
    tone(2100, 1250, 0.16, 0.035, 'sawtooth')
    tone(3200, 900, 0.1, 0.05, 'noise')
  })
// 抛射物划过：第四关扔来的车、第五关落下的迫击炮弹。
export const whoosh = () => cue('whoosh', () => tone(1400, 380, 0.5, 0.07, 'noise'))
export const playerDeath = () => cue('player-death', () => tone(410, 54, 0.28, 0.08, 'sawtooth'))
export const pickup = (heal: boolean) => cue(heal ? 'pickup-heal' : 'pickup-weapon', () => tone(530, 1500, 0.22), Slot.pickup)
export const bossHit = () => cue('hit-boss', () => impact(true), Slot.bossHit)
// 与 bossHit 同时响，叠出打中弱点的质感。
export const coreHit = () => cue('hit-core', () => tone(1580, 2100, 0.08, 0.026, 'sine'), Slot.coreHit)
export const cannon = () => cue('flame', () => tone(112, 30, 0.22), Slot.cannon)
export const bossDown = () => cue('boss-down', () => {}, Slot.finale)
// 第七关鹈鹕直升机把人吊走，从抓住吊索一直响到通关声放完。
export const helicopter = () => cue('helicopter', () => engine(), Slot.helicopter)
export const chime = () => cue('pause', () => tone(370, 760, 0.23), Slot.ui)
// 首领消失时播放。与首领爆炸声共用槽位，避免被暂停等界面音打断。
export const stageClear = () => cue('stage-clear', () => tone(360, 1280, 0.7), Slot.finale)

// 机关与首领预警，除 stone、stomp、engine、alarm 有录音外只用合成音。
export const stone = () =>
  cue('stone', () => {
    tone(700, 105, 0.24, 0.19, 'noise')
    tone(123, 48, 0.13, 0.055, 'triangle')
  })
export function press() {
  tone(100, 28, 0.35, 0.19, 'sine')
  tone(1850, 155, 0.23, 0.26, 'noise')
  tone(360, 210, 0.29, 0.045, 'triangle')
}
// 第五关：闸门向两侧滑开。
export function gateSlide() {
  tone(62, 48, 1.1, 0.16, 'triangle')
  tone(420, 260, 1.1, 0.1, 'noise')
}
// 第一关：草丛抖动。
export function rustle() {
  tone(3100, 1500, 0.2, 0.07, 'noise')
  tone(2300, 3400, 0.26, 0.05, 'noise')
}
// 第二关：点亮火种、坠入钢水。
export function ignite() {
  tone(1900, 3300, 0.12, 0.06, 'noise')
  tone(240, 420, 0.5, 0.025, 'triangle')
}
export function sizzle() {
  tone(3400, 700, 0.8, 0.14, 'noise')
}
// 第三关：崖鹰鸣叫与俯冲。
export function screech() {
  tone(2100, 2900, 0.12, 0.04, 'sawtooth')
  tone(2800, 1500, 0.42, 0.035, 'sawtooth')
}
export function swoop() {
  tone(1400, 380, 0.5, 0.07, 'noise')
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
export const stomp = () =>
  cue('stomp', () => {
    tone(76, 25, 0.3, 0.2, 'sine')
    tone(520, 70, 0.17, 0.12, 'noise')
  })
// 第五关：冰面碎裂、冰原兽嚎叫、战车引擎和履带冲撞。
export function shatter() {
  tone(2600, 900, 0.14, 0.13, 'noise')
  tone(1900, 620, 0.2, 0.04, 'triangle')
}
export function howl() {
  tone(210, 480, 0.24, 0.05, 'sawtooth')
  tone(480, 150, 0.4, 0.04, 'triangle')
}
export const engine = () =>
  cue('engine', () => {
    tone(46, 92, 0.95, 0.11, 'sawtooth')
    tone(260, 540, 0.8, 0.06, 'noise')
  })
// 第六关：机关充能、触手挥动、巨口吸气。
export function charge() {
  tone(420, 1900, 0.42, 0.03, 'sine')
}
export function lash() {
  tone(180, 520, 0.34, 0.05, 'triangle')
  tone(700, 1700, 0.3, 0.07, 'noise')
}
export function inhale() {
  tone(260, 1300, 2.1, 0.16, 'noise')
  tone(62, 118, 2, 0.07, 'sawtooth')
}
// 首领和机关的警报。
export const alarm = () => cue('alarm', () => notes([690, 540], 0.104), Slot.alarm)
// 第七关：心跳两响、弹肌、瓣膜、骨刺、肉壁挤压、咬合、惨叫和坍塌。心跳的 power 随深入核心加大。
export function lub(power: number) {
  tone(62, 38, 0.16, 0.2 * power, 'sine')
  tone(150, 60, 0.07, 0.05 * power, 'triangle')
}
export function dub(power: number) {
  tone(84, 30, 0.24, 0.26 * power, 'sine')
  tone(420, 80, 0.1, 0.06 * power, 'noise')
}
export function bounce() {
  tone(130, 520, 0.24, 0.07, 'triangle')
}
export function squelch() {
  tone(900, 240, 0.18, 0.06, 'noise')
  tone(170, 90, 0.16, 0.04, 'sine')
}
export function stab() {
  tone(2600, 800, 0.09, 0.05, 'noise')
  tone(520, 260, 0.08, 0.025, 'triangle')
}
export function creak() {
  tone(90, 160, 0.42, 0.05, 'sawtooth')
  tone(700, 1100, 0.4, 0.04, 'noise')
}
export function squeeze() {
  tone(360, 120, 0.3, 0.07, 'noise')
}
export function bite() {
  tone(120, 26, 0.34, 0.22, 'sine')
  tone(2400, 300, 0.14, 0.2, 'noise')
}
export function shriek() {
  tone(980, 320, 0.42, 0.045, 'sawtooth')
  tone(1500, 500, 0.36, 0.05, 'noise')
}
export function rumble() {
  tone(220, 50, 0.6, 0.12, 'noise')
  tone(52, 34, 0.6, 0.09, 'sine')
}
