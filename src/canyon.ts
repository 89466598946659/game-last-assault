import { type Supply } from './level'

// 各段的岩台中心从下到上排列。相邻落脚点最多横移 90，纵升 48。
// 每段末端是休整台，沿两侧崖壁布置独立火力点。
const routes = [
  [140, 225, 310, 393, 310, 225, 140, 60, 145, 230],
  [310, 390, 310, 225, 140, 60, 140, 220, 300, 390],
  [310, 225, 140, 60, 145, 230, 310, 225, 140, 60],
  [140, 220, 300, 390, 310, 225, 140, 220, 300, 390],
  [305, 220, 135, 60, 145, 230, 315, 395, 310, 225],
  [140, 60, 145, 230, 315, 400, 315, 230, 145, 60],
  [145, 230, 315, 400, 315, 230, 145, 230, 315, 400],
  [315, 230, 145, 60, 145, 230, 315, 230, 145, 60],
  [145, 230, 315, 400, 315, 230, 145, 60, 145, 230],
  [315, 400, 315, 230, 145, 60, 145, 230, 315, 400],
  [315, 230, 145, 60, 145, 230, 315, 400, 315, 230],
  [145, 60, 145, 230, 315, 400, 315, 230, 145, 230],
]
export const rise = 48
export const ascent = routes.flat().length * rise
export const summit = 215 - ascent
const centers = [64, ...routes.flat()]
export const heightAt = (i: number) => 215 - i * rise
function shelf(cx: number, i: number, w: number, type = 1) {
  return { x: Math.max(0, Math.min(480 - w, cx - w / 2)), y: heightAt(i), w, type, timer: -1 }
}
export const ledges = centers.map((x, i) =>
  shelf(x, i, !i || i === centers.length - 1 ? 480 : i % 10 === 0 ? 160 : i % 3 === 0 ? 100 : 116, i ? 1 : 0),
)
// 货梯停在折返路线外侧，首尾与岩台相接。中途离开仍有完整的跳跃路线。
export const liftStops = [2, 14, 28, 42, 54, 68, 82, 102].map(i => {
  const side = Math.sign(centers[i] - centers[i + 1])
  return { ...shelf(centers[i] + side * 80, i, 64), bottom: heightAt(i), top: heightAt(i + 4), age: -1 }
})

export const bankAngle = (time: number) => 0.095 * Math.cos(time * 0.93)
export function rotateOffset(x: number, y: number, angle: number) {
  return { x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) }
}
const supplies: Supply[] = ['M', 'H', 'S', 'R', 'H', 'M', 'L', 'H', 'S', 'M', 'R', 'H']
export const cliffItems = centers.flatMap((x, i) =>
  i && (i % 10 === 1 || i % 10 === 7 || i === 119)
    ? [
        {
          x,
          y: heightAt(i) - 15,
          gun:
            i === 119 ? ('M' as const) : supplies[(Math.floor(i / 10) * 2 + (i % 10 === 7 ? 1 : 0)) % supplies.length],
          taken: false,
        },
      ]
    : [],
)
export const outposts = routes
  .flatMap((_, i) => [i * 10 + 4, i * 10 + 9])
  .filter(i => i < 116)
  .map(i => {
    const x = centers[i] < 240 ? 424 : 56
    return shelf(x, i, 96)
  })
export const raiderSpawns = [6, 15, 23, 29, 35, 44, 51, 56, 64, 68, 73, 77, 85, 89, 94, 102, 107, 112].map(i => ({
  x: centers[i] + (centers[i] < 240 ? 34 : -34),
  anchor: heightAt(i),
  y: heightAt(i) - 158,
  life: 4,
  wait: 0.55,
  kick: 0,
  face: 1,
  tilt: 0,
  shots: 0,
  active: false,
}))
export const rockGates = [
  // 谷底单次预警，水雾区成组落石，哨卡和登机坪前各留一段喘息。
  4, 10, 17, 24, 28, 32, 36, 41, 43, 47, 49, 53, 55, 62, 65, 70, 73, 76, 82, 85, 88, 91, 94, 96, 101, 104, 107, 110,
  112, 115,
]
export const milestones = new Map([
  [1, '跳上岩台 · 站上黄箭头货梯自动上升'],
  [3, '落石 · 避开红线或向上射击'],
  [6, '索降突击兵 · 抢先击落'],
  [20, '下峡口 · 沿瀑布折返向上'],
  [40, '水雾带 · 注意连续落石'],
  [60, '半山哨卡 · 优先压制机枪'],
  [80, '上峡口 · 敌人正在增援'],
  [100, '鹰巢外围 · 突破机枪阵地'],
  [117, '夜枭升空 · 向上射击机腹'],
])
