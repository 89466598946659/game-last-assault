import { W, groundY } from '../../game/constants'
import { STEEL, SOLID, type Platform } from '../../game/layout'
import type { Supply } from '../../game/weapons'

// 第三关「瀑布峡谷」的关卡数据。总高度由 routes 的层数决定，加一行多 10 层。
// 各段的岩台中心从下到上排列。相邻落脚点最多横移 90，纵升 48。
// 每段末端是休整台，沿两侧崖壁布置独立火力点。第 32、85 层是往复平台（见 movers），两侧岩台相距太远，必须搭乘。
const routes = [
  [140, 225, 310, 393, 310, 225, 140, 60, 145, 230],
  [310, 390, 310, 225, 140, 60, 140, 220, 300, 390],
  [310, 225, 140, 60, 145, 230, 310, 225, 140, 60],
  [60, 120, 385, 310, 250, 190, 140, 220, 300, 390],
  [305, 220, 135, 60, 145, 230, 315, 395, 310, 225],
  [140, 60, 145, 230, 315, 400, 315, 230, 145, 60],
  [145, 230, 315, 400, 315, 230, 145, 230, 315, 400],
  [315, 230, 145, 60, 145, 230, 315, 230, 145, 60],
  [145, 230, 315, 400, 355, 75, 145, 60, 145, 230],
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
// 攀爬时画面上移的距离。各层石阶停在画面 47、95、143、191、239 处：
// 最上一层避开 HUD，脚下仍完整露出一层可以落脚。登顶后不再偏移，给夜枭留出空间。
const lead = 24
export const viewAt = (tier: number) => (tier < last ? lead : 0) - tier * rise
export const heightAt = (i: number) => groundY - i * rise
// 绘制时按宽度区分平台种类：休整台、哨位（机枪或炮台）和两种岩台。
export const ledgeWidth = { rest: 160, post: 96, small: 100, large: 116, mover: 80 }
// 往复平台：所在层，以及中心点的起点、终点。起点靠近下一层岩台，终点靠近上一层岩台。
export const movers = [
  { layer: 32, from: 120, to: 330 },
  { layer: 85, from: 355, to: 145 },
] as const
// 崩裂岩台所在的层，避开休整台、补给、巡逻兵和往复平台。踩上后 crumbleTime 秒塌落，regrowTime 秒后恢复。
export const crumbleLayers: readonly number[] = [22, 23, 44, 45, 52, 53, 54, 64, 65, 92, 93, 94, 108, 109]
export const crumbleTime = 0.9
export const regrowTime = 2.6
// 崖鹰来袭的层，同一层写两次表示两侧同时来，不与落石同层。
export const eagleGates = [13, 25, 38, 50, 58, 76, 86, 98, 98, 106]
// 往返一趟的时间（秒）。两端减速，留出上下平台的时间。
export const moverPeriod = 7.4
const isMover = (i: number) => movers.some(m => m.layer === i)
function shelf(cx: number, i: number, w: number, type = STEEL): Platform {
  return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: heightAt(i), w, type, timer: -1 }
}
export const ledges = centers.map((x, i) =>
  shelf(x, i, !i || i === centers.length - 1 ? W : isMover(i) ? ledgeWidth.mover : i % 10 === 0 ? ledgeWidth.rest : i % 3 === 0 ? ledgeWidth.small : ledgeWidth.large, i ? STEEL : SOLID),
)
const supplies: Supply[] = ['M', 'H', 'S', 'R', 'H', 'M', 'R', 'H', 'S', 'M', 'R', 'H']
// 这几层不放补给，控制总量。
const bare = [21, 47, 81, 107]
export const cliffItems = centers.flatMap((x, i) =>
  i && !bare.includes(i) && (i % 10 === 1 || i % 10 === 7 || i === last - 1)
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
function opposite(i: number) {
  return shelf(centers[i] < 240 ? 424 : 56, i, ledgeWidth.post)
}
export const outposts = routes
  .flatMap((_, i) => [i * 10 + 4, i * 10 + 9])
  .filter(i => i < last - 4)
  .map(opposite)
// 固定炮台与机枪哨位错开层数，同样架在石阶对侧的崖壁上。
export const turretPosts = [12, 27, 42, 57, 72, 82, 97, 107].map(opposite)
// 在岩台上巡逻的守军，避开有补给的层。
export const patrolLayers = [6, 15, 20, 26, 35, 40, 46, 55, 63, 66, 75, 80, 88, 95, 103, 105, 113]
export const patrols = patrolLayers.map(i => [ledges[i].x + ledges[i].w / 2, heightAt(i)] as const)
// 增援从崖壁跃上附近的岩台，只选离崖壁够近的层。返回起跳方向，太远时为 0。
export const leapDir = (i: number) => (isMover(i) || crumbleLayers.includes(i) ? 0 : centers[i] <= 150 ? 1 : centers[i] >= 300 ? -1 : 0)
// 增援出现的层数范围，以及两名之间的间隔（秒）。
export const raids = { from: 8, until: last - 6, interval: 4.2, limit: 2 }
export const rockGates = [
  // 避开休整台和往复平台前后，相邻两块至少隔 3 层。
  4, 11, 17, 24, 28, 36, 43, 47, 55, 62, 68, 73, 78, 91, 96, 101, 107, 112, 115,
]
export const milestones = new Map([
  [1, '跳上岩台 · 一路向上攀登'],
  [3, '落石 · 石块抖动时让开或打碎'],
  [8, '增援来袭 · 留意两侧箭头'],
  [11, '固定炮台 · 红灯亮起后避开'],
  [13, '崖鹰 · 收翅悬停后俯冲，横移躲开'],
  [21, '岩台开裂 · 踩上就会塌，连续往上跳'],
  [31, '往复平台 · 跳上去，靠近对岸再起跳'],
  [40, '水雾带 · 注意连续落石'],
  [60, '半山哨卡 · 优先压制机枪'],
  [80, '上峡口 · 当心机枪与落石'],
  [84, '往复平台 · 等它靠过来再跳'],
  [100, '鹰巢外围 · 突破机枪阵地'],
  [last - 3, '夜枭升空 · 躲开机腹火圈，核心才掉血'],
])
