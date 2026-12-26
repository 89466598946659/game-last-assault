import { clamp01, smooth } from './constants'

// 相对底座的锚点，供弹道、受击和贴图共用。
export const turretPivot = 17
export const turretReach = 22
// 炮台是实物：玩家中心离它至少 turretSide，站在顶上时脚下高 turretTop、半宽 turretCap。
export const turretSide = 24
export const turretTop = 33
export const turretCap = 16
// 趴下时离土墙的最小距离：身体和枪前后各伸出约 22 像素，岩壁画面还会向外鼓出约 6 像素。
export const proneReach = 28
// 地堡炮嵌在地面下方，炮耳到地表的深度和炮管长度。
export const bunkerDepth = 28
export const bunkerReach = 20
export const fortGuns = { x: 2, upper: -87, lower: -18 }
export const coreX = 41
export const coreHeight = 56
export const coreRadius = 13
export const barrelWidth = 24
export const barrelHeight = 35

// 爆炸位置、塔身和结算共用同一条下沉时间线（秒）。
export const sinkStart = 1.45
export const sinkDuration = 2.2
// 首领沉没后留在战场上放完通关声，再切入战后演出。略长于录音 stage-clear。
export const clearLength = 4
export const sceneLength = 5.8
export function fortSink(time: number, duration = sinkDuration) {
  return smooth(clamp01((time - sinkStart) / duration))
}

// 两门炮的高度，顺序与 Run.guns 一致。
export const fortPortHeights = [fortGuns.upper, fortGuns.lower]
// 下一轮炮位由开火和预警共用。末阶段每隔一轮双炮齐射。已击毁的炮位轮空，由此留出喘息时间。
export function fortPorts(phase: number, round: number, guns: readonly { life: number }[]) {
  const both = phase === 2 && round % 2 === 1
  return fortPortHeights.filter((_, i) => guns[i].life > 0 && (both || i === (round % 2 ? 0 : 1)))
}
// 夜枭双炮相对机身中心的位置，左右对称，顺序与 Run.guns 一致。
export const owlGuns = { x: 42, y: 8 }
export const owlSides = [-1, 1]

// 终阶段冲头在触地后沿导轨横推。回收行程从横推终点开始。
export function armPose(from: number, target: number, sweep: number, age: number) {
  const ease = (t: number) => smooth(clamp01(t))
  const drag = sweep ? Math.min(0.75, Math.max(0, age - 1.08)) : 0
  return { x: from + (target - from) * ease(age / 0.48) + sweep * ease(drag / 0.75), age: age - drag }
}

type Point = { x: number; y: number }
// 点到线段的距离。
export function segmentDistance(px: number, py: number, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t)
}
// 子弹是否正朝着半径 radius 的核心飞，dx、dy 为核心相对子弹的位置。外壳据此放行，等弹头实际到达核心。
export function homing({ vx, vy }: { vx: number; vy: number }, dx: number, dy: number, radius: number) {
  const speed = Math.hypot(vx, vy) || 1
  return dx * vx + dy * vy > 0 && Math.abs(dx * vy - dy * vx) / speed < radius
}
