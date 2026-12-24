import { clamp01, smooth } from '../../game/constants'

// 心跳：先响「咚」作预告，warning 秒后响「哒」，机关同时动作。绘制与判定共用。
export const warning = 0.5
export class Pulse {
  // 已经响过的「哒」的次数。
  count = 0
  // 距上一次「咚」和「哒」的时间。
  age = warning
  since = 9
  period = 2.4
  step(dt: number): 'lub' | 'dub' | undefined {
    const before = this.age
    this.age += dt
    this.since += dt
    if (this.age >= this.period) {
      this.age -= this.period
      return 'lub'
    }
    if (before < warning && this.age >= warning) {
      this.since = this.age - warning
      this.count++
      return 'dub'
    }
  }
  // 预告的强度，从「咚」到「哒」由 0 升到 1，其余时间为 0。
  get tension() {
    return this.age < warning ? this.age / warning : 0
  }
  // 肉壁的亮度：两响各亮一次，随后衰减。
  get glow() {
    return Math.max(0.55 * Math.exp(-this.age * 7), Math.exp(-this.since * 4))
  }
}

const span = (t: number, from: number, to: number) => smooth(clamp01((t - from) / (to - from)))

// 鼓台：升起、停留、落回。
export const swellHeight = 42
export const swellLift = (since: number) => swellHeight * Math.min(span(since, 0, 0.16), 1 - span(since, 0.75, 1.35))
// 弹肌的初速度，约弹起 150 像素。
export const launchSpeed = 470
export const springStretch = (p: Pulse) => (p.age < warning ? -0.35 * p.tension : 0.9 * Math.exp(-p.since * 9))
// 瓣膜张开的时间。
export const valveTime = 0.95
export const valveOpen = (since: number) => Math.min(span(since, 0, 0.12), 1 - span(since, valveTime - 0.18, valveTime))
// 骨刺伸出的高度。
export const spineHeight = 34
export const spineReach = (since: number) => spineHeight * Math.min(clamp01(since / 0.07), 1 - span(since, 0.4, 0.62))
// 血流的推力。
export const flowTime = 0.95
export const flowPush = (since: number) => 96 * Math.min(clamp01(since / 0.1), 1 - span(since, flowTime - 0.3, flowTime))
