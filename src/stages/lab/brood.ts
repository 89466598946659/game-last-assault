import { W, clamp01, smooth } from '../../game/constants'
import { liftX, wellY } from './layout'

// 寄生母体的部件坐标与招式时间线。绘制、命中和伤害范围共用这一份。
export const floorY = wellY
export const nestWidth = 171
export const nestX = liftX + W - nestWidth
// 站在地面、低架、高架平射的弹道，离地约 31、79、127，三枚卵囊各占一条。
export const sacSpots = [
  { x: nestX + 2, y: floorY - 31 },
  { x: nestX - 4, y: floorY - 79 },
  { x: nestX + 6, y: floorY - 127 },
] as const
export const sacRadius = 14
// 心脏在躯干中部的胸腔里。
export const heartHome = { x: nestX + 118, y: floorY - 79 }
export const heartRadius = 16
export const maw = { x: nestX + 26, y: floorY - 30 }
// 躯干挡弹的左缘。
export const hullX = nestX + 22

// 封巢：卵囊全破后肋骨张开的时间、卵囊重新长出的时间。
export const gapeTime = 6
export const regrowTime = 0.8
export const hatchEvery = 4.8
export const hatchPulse = 0.6
export const maxLarvae = 2
// 吞吸：张口、吸气、收口。
export const inhaleTime = { open: 0.7, end: 2.9, close: 3.3 }
export const suction = 48
// 泛滥：平静、冒泡、淹没。
export const floodTime = { calm: 5.5, warn: 1.3, hold: 2.4 }
export const floodRise = 0.35
export const floodHeight = 30
export const shiftTime = 1.2

export type Move = 'rest' | 'lash' | 'sweep' | 'inhale' | 'spores'
// 抽打：卷起后锁定，再砸下。横扫：贴地伸出后收回。
export const lashTime = { lock: 0.6, hit: 0.86, hold: 1.16, end: 1.75 }
export const sweepTime = { wind: 0.6, out: 0.9, hold: 0.95, end: 1.25, rest: 1.5 }
// 孢子逐颗吐出：首颗时刻、每颗间隔、颗数，rest 为两轮之间至少相隔的时间。
export const sporeTime = { fire: 0.5, gap: 0.45, count: 4, end: 2.2, rest: 6 }

type Point = { x: number; y: number }
export type Act = { move: Move; age: number; lock: Point }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (age: number, from: number, to: number) => smooth(clamp01((age - from) / (to - from)))

const upperRoot = { x: nestX + 66, y: floorY - 160 }
const lowerRoot = { x: nestX + 44, y: floorY - 10 }
const sweepLeft = liftX + 4

// 触手的中线，从根部到尖端均匀取点。index 0 为上触手，1 为下触手。
export const joints = 16
export function tentacle(index: number, act: Act, time: number): Point[] {
  const sway = Math.sin(time * 1.7 + index * 2)
  let root: Point, bend: Point, tip: Point
  if (!index) {
    root = upperRoot
    bend = { x: nestX - 34, y: floorY - 212 + sway * 4 }
    tip = { x: nestX - 44 + sway * 7, y: floorY - 160 + sway * 5 }
    if (act.move === 'lash') {
      const up = ease(act.age, 0, lashTime.lock)
      const down = clamp01((act.age - lashTime.lock) / (lashTime.hit - lashTime.lock)) ** 2
      const back = ease(act.age, lashTime.hold, lashTime.end)
      const reach = down * (1 - back)
      const coil = up * (1 - down)
      tip = { x: tip.x + coil * 26, y: tip.y - coil * 34 }
      bend = { x: bend.x - coil * 30, y: bend.y - coil * 26 }
      tip = { x: mix(tip.x, act.lock.x, reach), y: mix(tip.y, act.lock.y - 5, reach) }
      bend = { x: mix(bend.x, (root.x + act.lock.x) / 2 - 24, reach), y: mix(bend.y, floorY - 206, reach) }
    }
  } else {
    root = lowerRoot
    bend = { x: nestX - 6, y: floorY - 2 }
    tip = { x: nestX - 22 + sway * 4, y: floorY - 9 }
    if (act.move === 'sweep') {
      const wind = ease(act.age, 0, sweepTime.wind) * (1 - clamp01((act.age - sweepTime.wind) / 0.1))
      tip = { x: sweepTip(act.age) + wind * 16 + sway * 2, y: floorY - 8 - wind * 14 }
      bend = { x: (root.x + tip.x) / 2, y: floorY - 6 - wind * 16 }
    }
  }
  return Array.from({ length: joints }, (_, i) => {
    const t = i / (joints - 1)
    const u = 1 - t
    return {
      x: u * u * root.x + 2 * u * t * bend.x + t * t * tip.x,
      y: u * u * root.y + 2 * u * t * bend.y + t * t * tip.y,
    }
  })
}
// 横扫时尖端的横坐标。
export function sweepTip(age: number) {
  const out = clamp01((age - sweepTime.wind) / (sweepTime.out - sweepTime.wind))
  const back = clamp01((age - sweepTime.hold) / (sweepTime.end - sweepTime.hold))
  return mix(nestX - 22, sweepLeft, out * (1 - back))
}
export const lashing = (act: Act) => act.move === 'lash' && act.age > lashTime.hit - 0.08 && act.age < lashTime.hold
export const sweeping = (act: Act) => act.move === 'sweep' && act.age > sweepTime.wind && act.age < sweepTime.end
export const inhaling = (act: Act) => act.move === 'inhale' && act.age > inhaleTime.open && act.age < inhaleTime.end
// 巨口的张开程度。
export const mawOpen = (act: Act) =>
  act.move === 'inhale' ? Math.min(ease(act.age, 0, inhaleTime.open), 1 - ease(act.age, inhaleTime.end, inhaleTime.close))
  : act.move === 'spores' ? 0.55 * Math.min(ease(act.age, 0, 0.4), 1 - ease(act.age, sporeTime.end - 0.35, sporeTime.end)) : 0
// 末阶段心脏挂在肉茎上游走，age 为进入该阶段的时间。
export function heartAt(phase: number, age: number): Point {
  if (phase < 2) return heartHome
  const out = ease(age, 0, shiftTime)
  return {
    x: mix(heartHome.x, nestX - 12 + Math.cos(age * 1.3) * 10, out),
    y: heartHome.y + out * Math.sin((age - shiftTime) * 0.95) * 48,
  }
}
// 液面高出地面的距离，cycle 为本轮已过的时间。
export function floodLevel(cycle: number) {
  const t = cycle - floodTime.calm - floodTime.warn
  if (t <= 0) return 0
  return floodHeight * Math.min(1, t / floodRise, Math.max(0, (floodTime.hold - t) / floodRise))
}
