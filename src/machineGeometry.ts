// 相对底座的锚点，供弹道、受击和贴图共用。
export const turretPivot = 17
export const turretReach = 22
export const fortGuns = { x: 2, upper: -87, lower: -18 }
export const coreX = 41
export const coreHeight = 56
export const coreRadius = 13

// 爆炸位置、塔身和结算共用同一条下沉时间线（秒）。
export const sinkStart = 1.45
export const sinkDuration = 1.65
export function fortSink(time: number) {
  const t = Math.max(0, Math.min(1, (time - sinkStart) / sinkDuration))
  return t * t * (3 - 2 * t)
}
