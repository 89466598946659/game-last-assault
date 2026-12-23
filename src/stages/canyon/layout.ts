import { W, groundY } from '../../game/constants'
import { STEEL, SOLID, type Platform } from '../../game/layout'
import type { Supply } from '../../game/weapons'

// 第三关「瀑布峡谷」的关卡数据。总高度由 routes 的层数决定，加一行多 10 层。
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
// 最高一层的层号，即机场跑道。
export const last = routes.flat().length
export const ascent = last * rise
export const summit = groundY - ascent
const centers = [64, ...routes.flat()]
export const heightAt = (i: number) => groundY - i * rise
// 绘制时按宽度区分平台种类：休整台、机枪哨位和两种岩台。
export const ledgeWidth = { rest: 160, post: 96, small: 100, large: 116 }
function shelf(cx: number, i: number, w: number, type = STEEL): Platform {
  return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: heightAt(i), w, type, timer: -1 }
}
export const ledges = centers.map((x, i) =>
  shelf(x, i, !i || i === centers.length - 1 ? W : i % 10 === 0 ? ledgeWidth.rest : i % 3 === 0 ? ledgeWidth.small : ledgeWidth.large, i ? STEEL : SOLID),
)
const supplies: Supply[] = ['M', 'H', 'S', 'R', 'H', 'M', 'L', 'H', 'S', 'M', 'R', 'H']
export const cliffItems = centers.flatMap((x, i) =>
  i && (i % 10 === 1 || i % 10 === 7 || i === last - 1)
    ? [
        {
          x,
          y: heightAt(i) - 15,
          gun:
            i === last - 1 ? ('M' as const) : supplies[(Math.floor(i / 10) * 2 + (i % 10 === 7 ? 1 : 0)) % supplies.length],
          taken: false,
        },
      ]
    : [],
)
export const outposts = routes
  .flatMap((_, i) => [i * 10 + 4, i * 10 + 9])
  .filter(i => i < last - 4)
  .map(i => {
    const x = centers[i] < 240 ? 424 : 56
    return shelf(x, i, ledgeWidth.post)
  })
export const rockGates = [
  // 谷底单次预警，水雾区成组落石，哨卡和登机坪前各留一段喘息。
  4, 10, 17, 24, 28, 32, 36, 41, 43, 47, 49, 53, 55, 62, 65, 70, 73, 76, 82, 85, 88, 91, 94, 96, 101, 104, 107, 110,
  112, 115,
]
export const milestones = new Map([
  [1, '跳上岩台 · 一路向上攀登'],
  [3, '落石 · 避开红线或向上射击'],
  [20, '下峡口 · 沿瀑布折返向上'],
  [40, '水雾带 · 注意连续落石'],
  [60, '半山哨卡 · 优先压制机枪'],
  [80, '上峡口 · 当心机枪与落石'],
  [100, '鹰巢外围 · 突破机枪阵地'],
  [last - 3, '夜枭升空 · 双炮可击毁，机腹核心才掉血'],
])
