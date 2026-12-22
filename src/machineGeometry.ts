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

// 下一轮炮位由开火和预警共用。末阶段每隔一轮双炮齐射。
export function fortPorts(phase: number, round: number) {
  if (phase === 2 && round % 2 === 1) return [fortGuns.upper, fortGuns.lower]
  return [round % 2 ? fortGuns.upper : fortGuns.lower]
}

// 终阶段冲头在触地后沿导轨横推。回收行程从横推终点开始。
export function armPose(from: number, target: number, sweep: number, age: number) {
  const ease = (t: number) => {
    const u = Math.min(1, Math.max(0, t))
    return u * u * (3 - 2 * u)
  }
  const drag = sweep ? Math.min(0.75, Math.max(0, age - 1.08)) : 0
  return { x: from + (target - from) * ease(age / 0.48) + sweep * ease(drag / 0.75), age: age - drag }
}
