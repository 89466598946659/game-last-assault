import { W, clamp01, groundY, smooth } from '../../game/constants'
import { tundraLayout } from './layout'

// 重型战车「猛犸」的动作时间线与部件坐标。绘制、命中和伤害范围共用这一份。
// 坐标相对车首下沿：x 向右为正，y 向上为负。车头始终朝左。
export const tankWidth = 256
export const core = { x: 52, y: -50 }
export const coreRadius = 14
// 主炮的耳轴和炮管长度，机枪枪口。
export const mainPivot = { x: 118, y: -80 }
export const barrelReach = 110
export const machineGun = { x: -10, y: -20 }
// 挡弹的车身与炮塔：左、上、右、下。
export const armor = [
  [0, -37, tankWidth, 0],
  [24, -60, 250, -37],
  [109, -102, 232, -60],
] as const
// 冲撞伤人的高度。
export const hullTop = -60

// 车首的活动范围：冲撞停在 near，平时停在 home 附近。near 左侧是安全的雪地。
const camEnd = tundraLayout.length - W
export const near = camEnd + 122
export const home = tundraLayout.length - 172

export type Move = 'idle' | 'cannon' | 'burst' | 'charge' | 'mortar'
// 各招式的时间点（秒）。
export const cannonTime = { lock: 0.5, fire: 1.1, end: 1.7 }
export const burstTime = { warn: 0.6, shots: 6, gap: 0.11, end: 1.9 }
// 迫击炮弹先在高处悬停 hover 秒，再用 fall 秒落地。
export const mortarTime = { gap: 0.35, hover: 2, fall: 1, end: 2.6 }
// 悬停高度，避开左上角的 HUD。
const mortarTop = 54
export function mortarY(s: { y: number; age: number }) {
  const t = clamp01((s.age - mortarTime.hover) / mortarTime.fall)
  return mortarTop + (s.y - 6 - mortarTop) * t * t
}
// 三发炮弹相对玩家的横向间隔。
export const mortarSpread = [0, -44, 44] as const
export const chargeTime = { rev: 1, run: 0.62, stall: 2 }
export const idleTime = 0.8
// 冲撞后倒车回位的速度（像素/秒）。
export const reverseSpeed = 150
// 爆炸伤害的半宽和向上的高度。主炮不超出火球，原地起跳就能躲开；迫击炮从头顶落下，跳起来躲不掉。
export const shellHalf = 20
export const shellRise = 30
export const mortarHalf = 22
export const mortarRise = 60

export type Mammoth = {
  x: number
  move: Move
  age: number
  // 冲撞的起点与剩余次数。
  from: number
  charges: number
  // 主炮锁定的落点，或机枪瞄准的位置。
  aim?: { x: number; y: number }
  travel: number
}
export const mammoth = (): Mammoth => ({ x: home, move: 'idle', age: 0, from: home, charges: 0, travel: 0 })

// 冲撞中车首的位置：前段加速，撞停后熄火。
export function chargeX(m: Pick<Mammoth, 'from' | 'age'>) {
  const t = clamp01((m.age - chargeTime.rev) / chargeTime.run)
  return m.from + (near - m.from) * t * t
}
export const charging = (m: Mammoth) =>
  m.move === 'charge' && m.age >= chargeTime.rev && m.age < chargeTime.rev + chargeTime.run
export const stalled = (m: Mammoth) => m.move === 'charge' && m.age >= chargeTime.rev + chargeTime.run

// 核心护盖的开合，0 关 1 开。只在开火和冲撞熄火时打开，完全打开才会受伤。
export function shutter(m: Pick<Mammoth, 'move' | 'age'>) {
  const [open, close] = {
    idle: [Infinity, Infinity],
    cannon: [cannonTime.lock, cannonTime.end],
    burst: [burstTime.warn - 0.2, burstTime.end],
    mortar: [0.5, 2.2],
    charge: [chargeTime.rev + chargeTime.run, chargeTime.rev + chargeTime.run + chargeTime.stall],
  }[m.move]
  return clamp01(Math.min((m.age - open) / 0.15, (close - m.age) / 0.15))
}
// 主炮角度：平时略微上扬，锁定后指向落点。
export function barrelAngle(m: Pick<Mammoth, 'x' | 'move' | 'age' | 'aim'>) {
  const rest = Math.PI + 0.06
  if (m.move !== 'cannon' || !m.aim) return rest
  const x = m.x + mainPivot.x
  const y = groundY + mainPivot.y
  const aim = Math.atan2(m.aim.y - 6 - y, m.aim.x - x)
  const wanted = aim < 0 ? aim + Math.PI * 2 : aim
  const back = smooth(clamp01((m.age - cannonTime.fire - 0.15) / 0.4))
  const t = smooth(clamp01(m.age / cannonTime.lock)) * (1 - back)
  return rest + (wanted - rest) * t
}
export function mainMuzzle(m: Pick<Mammoth, 'x' | 'move' | 'age' | 'aim'>) {
  const angle = barrelAngle(m)
  return {
    x: m.x + mainPivot.x + Math.cos(angle) * barrelReach,
    y: groundY + mainPivot.y + Math.sin(angle) * barrelReach,
  }
}
