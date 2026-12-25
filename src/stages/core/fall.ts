import { clamp01, smooth } from '../../game/constants'

// 通关后巢穴崩塌的时间线，以抓住吊索后的秒数计。绘制、爆炸和声音共用这一份。
// 爆炸自下而上追着直升机，climax 时整口井塌下来，之后尘埃落定。
export const climax = 3.1

// 爆炸：时刻、画面内的横纵坐标、大小、声音力度。力度为 0 的只有画面。
export const blasts: readonly (readonly [at: number, x: number, y: number, size: number, power: number])[] = [
  [0.1, 86, 236, 40, 0.4], [0.2, 128, 250, 30, 0],
  [0.45, 388, 238, 44, 0.5], [0.52, 344, 252, 30, 0],
  [0.85, 236, 226, 62, 0.7], [0.93, 178, 238, 38, 0], [1, 300, 236, 38, 0],
  [1.25, 34, 208, 54, 0.55], [1.55, 448, 196, 54, 0.6], [1.62, 402, 218, 34, 0],
  [1.8, 150, 210, 60, 0.6], [2, 26, 142, 58, 0.65], [2.08, 66, 172, 36, 0],
  [2.25, 326, 190, 66, 0.7], [2.45, 454, 120, 60, 0.7], [2.52, 412, 150, 38, 0],
  [2.68, 60, 76, 62, 0.75], [2.86, 420, 58, 62, 0.8], [2.94, 150, 150, 54, 0],
  [climax, 240, 176, 130, 1], [climax + 0.06, 112, 160, 96, 0], [climax + 0.12, 368, 166, 96, 0],
  [climax + 0.24, 190, 120, 70, 0], [climax + 0.3, 300, 112, 70, 0],
  // 尘埃里零星的余震。
  [4.5, 104, 170, 34, 0.2], [5.5, 366, 176, 34, 0.15],
]

// 坍塌线在画面内的高度：先追上来吞没井口，再缓缓沉降。
export const surgeAt = (t: number) => 262 - 150 * smooth(clamp01((t - 0.9) / 2.6)) + 44 * smooth(clamp01((t - 3.9) / 3))
// 震屏幅度（像素）。
export const tremorAt = (t: number) => (t < climax ? 1 + (2 * t) / climax : 6 * clamp01(1 - (t - climax) / 1.6) ** 2)
// 0 到 1 之间的固定随机数。
export const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
// 碎块松动前先抖 loosen 秒，松开后下落。
const loosen = 0.35
export function tumble(t: number, at: number, seed: number, drift: number) {
  const f = Math.max(0, t - at)
  const shiver = t > at - loosen && !f ? Math.sin(t * 85 + seed) * 1.3 : 0
  return { x: shiver + drift * f, y: 26 * f + 230 * f * f, angle: (noise(seed) - 0.5) * 3.2 * f }
}
// 井口骨台断成三截：断口的相对位置和各截松开的时刻。
export const deckCuts = [0, 0.35, 0.68, 1] as const
export const deckFalls = [1.02, 0.86, 1.2] as const
// 井壁按画面高度自下而上剥落。
export const wallFall = (y: number, height: number, seed: number) => 0.6 + (1 - clamp01(y / height)) * 1.9 + noise(seed) * 0.35
