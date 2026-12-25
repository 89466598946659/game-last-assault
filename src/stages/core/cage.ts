import { W, clamp01, groundY, smooth } from '../../game/constants'
import { cageMid, cageX } from './layout'

// 首领伊芙：房间就是她的身体。壁面、眼睛、利齿和神经束的位置都在这里算，绘制与命中共用。
export type Eye = { side: -1 | 0 | 1; slot: number; life: number; hit: number; blind: number }
export type Nerve = { upright: boolean; at: number }
// 会移动的四个面。
const sides = ['left', 'right', 'roof', 'rise'] as const
export type Span = Record<(typeof sides)[number], number>
export type Cage = Span & {
  // 各面要去的位置和当前速度，招式只改 goal，由 creep 慢慢挪过去。
  goal: Span
  speed: Span
  // 左右肉壁向内伸出的距离。
  // roof 为上颚或顶壁离地的高度，rise 为地面抬起的高度。
  eyes: Eye[]
  // 第二形态的利齿，false 为缺口；lost 为打瞎眼睛崩掉的牙。
  teeth: boolean[]
  lost: number[]
  hunger: number
  // 本形态已跳过的拍数。
  beats: number
  // 神经束在前一拍的第一响亮起，隔一拍的第二响放电；live 为已经放电。
  nerves: Nerve[]
  live: boolean
  // 伸出的骨刺：哪一侧、离地高度。
  spur?: { side: -1 | 1; at: number }
}

// 站在地面、低台、高台平射的弹道离地高度。
export const eyeHeights = [31, 79, 127] as const
export const eyeRadius = 13
export const eyeLife = { solo: 14, duo: 20 }
export const openTime = 1.05
export const shiftTime = 1.5
// 每形态的心跳周期，末尾为狂暴时。
export const cagePace = [2, 1.7, 1.5, 1.25] as const

// 夹击。
export const wallRest = 26
export const wallStep = 14
export const wallRecoil = 58
export const minGap = { solo: 90, duo: 122 }
export const spurReach = 118
export const spurTime = 0.5
// 咬合：利齿列数、平时离地高度的上下限。
export const teethCount = 11
export const jawLeft = cageX + 44
export const toothWidth = (W - 88) / teethCount
export const jawHigh = 130
export const jawLow = 112
export const jawStep = 4
export const biteEvery = 4
export const jawBonus = { solo: 7, duo: 10 }
export const gumDepth = 34
// 咬完抬起时从牙床的两个洞口各吐一只白噬体，吐出前洞口先发亮。at 为第二响之后的秒数，dx 相对牢笼正中。
export const vents = [{ dx: -83, at: 0.85 }, { dx: 89, at: 1 }] as const
export const ventWarn = 0.4
// 牢笼里的白噬体扑得比通道里快（通道里为 phageSpec.lunge）。
export const cageLunge = 260
// 血量比通道里的少，步枪两发打掉。
export const cagePhageLife = 4
export const ventY = (tip: number) => groundY - tip - gumDepth + 8
// 合围。
export const roofHigh = 206
// 上颚入场前藏在画面外的高度。
export const jawHidden = 250
export const roofLow = 142
export const coreRadius = 17
export const nerveTime = 0.26
export const spasmEvery = { solo: 26, duo: 36 }

const span = (t: number, from: number, to: number) => smooth(clamp01((t - from) / (to - from)))

export const faces = (c: Cage) => ({ left: cageX + c.left, right: cageX + W - c.right })
// 眼睛睁开的程度。
export const eyeOpen = (since: number, time = openTime) => Math.min(span(since, 0, 0.12), 1 - span(since, time - 0.15, time))
// 咬合时利齿尖端离地的高度。tension 为预告强度，咬下前先向上收紧。
export function jawTip(c: Cage, since: number, biting: boolean, tension = 0) {
  if (!biting) return c.roof + tension * 12
  if (since < 0.1) return (c.roof + 12) * (1 - (since / 0.1) ** 2)
  return c.roof * span(since, 0.42, 1)
}
export const bites = (beat: number) => beat > 0 && beat % biteEvery === 0
export function eyeSpot(c: Cage, eye: Eye, phase: number) {
  const { left, right } = faces(c)
  if (phase === 0) return { x: eye.side < 0 ? left - 2 : right + 2, y: groundY - eyeHeights[eye.slot] }
  return { x: cageMid + (eye.slot - 1) * 124, y: groundY - c.roof - gumDepth - 2 }
}
export function coreSpot(c: Cage, time: number) {
  const { left, right } = faces(c)
  const sway = Math.max(0, Math.min(46, (right - left) / 2 - 62))
  return { x: (left + right) / 2 + Math.sin(time * 0.8) * sway, y: groundY - c.rise - 94 + Math.cos(time * 1.2) * 8 }
}
export const toothAt = (x: number) => Math.floor((x - jawLeft) / toothWidth)
export const spurLength = (since: number) => spurReach * Math.min(clamp01(since / 0.08), 1 - span(since, 0.3, spurTime))

export const newEyes = (phase: number, life: number): Eye[] =>
  (phase === 0 ? [-1, -1, -1, 1, 1, 1] : phase === 1 ? [0, 0, 0] : []).map((side, i) => ({ side: side as Eye['side'], slot: i % 3, life, hit: 0, blind: 0 }))
const rest = (phase: number): Span => ({
  left: phase ? 40 : wallRest,
  right: phase ? 40 : wallRest,
  roof: phase === 1 ? jawHigh : roofHigh,
  rise: 0,
})
// 换形态时从 from 的位置接着移动，不跳变。
export const newCage = (phase: number, life: number, from = rest(phase)): Cage => ({
  left: from.left,
  right: from.right,
  roof: from.roof,
  rise: from.rise,
  goal: rest(phase),
  speed: { left: 0, right: 0, roof: 0, rise: 0 },
  eyes: newEyes(phase, life),
  teeth: Array(teethCount).fill(true),
  lost: [],
  hunger: 0,
  beats: 0,
  nerves: [],
  live: false,
})
// 各面平滑移向 goal：合拢约 1 秒走完一段，退开快一倍。
export function creep(c: Cage, dt: number) {
  for (const side of sides) {
    const gap = c.goal[side] - c[side]
    const closing = side === 'roof' ? gap < 0 : gap > 0
    const rate = closing ? 4.5 : 9
    c.speed[side] += (rate * rate * gap - 2 * rate * c.speed[side]) * dt
    c[side] += c.speed[side] * dt
    if (Math.abs(gap) > 0.05 || Math.abs(c.speed[side]) > 0.5) continue
    c[side] = c.goal[side]
    c.speed[side] = 0
  }
}
// 重新长牙：留出两列宽的缺口，不与上次重复，也不留在玩家脚下。
export function regrow(c: Cage, avoid: readonly number[]) {
  // 久不打瞎眼睛，缺口由两处减为一处，但总留一条活路。
  const groups = Math.max(1, 2 - c.hunger)
  const old = c.teeth
  const teeth: boolean[] = Array(teethCount).fill(true)
  for (let g = 0; g < groups; g++) {
    const half = groups === 1 ? [0, teethCount - 1] : g ? [6, teethCount - 1] : [0, 5]
    const spots: number[] = []
    for (let i = half[0]; i < half[1]; i++) spots.push(i)
    const fresh = spots.filter(i => old[i] && old[i + 1] && !avoid.some(a => a === i || a === i + 1))
    const pool = fresh.length ? fresh : spots
    const at = pool[Math.floor(Math.random() * pool.length)]
    teeth[at] = teeth[at + 1] = false
  }
  for (const i of c.lost) teeth[i] = false
  c.teeth = teeth
}
