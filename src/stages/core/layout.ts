import { W, groundY } from '../../game/constants'
import { SOLID, STEEL, type Hint, type Platform } from '../../game/layout'
import type { Supply } from '../../game/weapons'

// 第七关「异变核心」的关卡数据：向右穿过体内，进入牢笼决战，再向上逃生。
type Spot = readonly [x: number, y: number]
type Row = readonly [x: number, y: number, w: number, type: number]

// ───── 体内通道 ─────
export const routeEnd = 5000
const ground: readonly Row[] = [
  [0, groundY, 880, SOLID], [1010, groundY, 750, SOLID], [1880, groundY, 680, SOLID],
  [2640, groundY, 420, SOLID], [3300, groundY, 900, SOLID], [4330, groundY, routeEnd - 4330, SOLID],
]
// 坑底是消化液，掉进去损失一条命。
export const pits = [[880, 130], [1760, 120], [2560, 80], [3060, 240], [4200, 130]] as const
const ledges: readonly Row[] = [
  [380, 84, 100, STEEL], [630, 92, 110, STEEL],
  [1330, 96, 130, STEEL], [1500, 96, 120, STEEL], [1660, 112, 90, STEEL],
  [2130, 150, 90, STEEL], [2470, 156, 90, STEEL], [2650, 150, 90, STEEL],
  [3480, 92, 120, STEEL], [3860, 150, 90, STEEL], [4650, 160, 110, STEEL],
]
// 鼓台：静止时的左端、高度、宽度。
export const swells = [[300, 168, 64], [1796, 206, 52], [2250, 168, 60], [3106, 206, 52], [3202, 206, 52]] as const
export const springs: readonly Row[] = [
  [560, groundY - 9, 56, STEEL], [812, groundY - 9, 58, STEEL], [1262, groundY - 9, 56, STEEL], [3400, groundY - 9, 56, STEEL],
  [4132, groundY - 9, 58, STEEL], [4550, groundY - 9, 56, STEEL],
]
export const spines = [[744, 44], [1186, 44], [1410, 50], [1570, 50], [2140, 44], [2700, 44], [3500, 50], [3600, 50], [3900, 44]] as const
export const valves = [1120, 1930, 2370, 2810, 4056] as const
export const valveWidth = 22
export const valveTop = -210
// 血流：区间和方向，正数向右。
export const flows = [[1990, 340, 1], [2420, 340, -1], [3790, 240, 1]] as const

// 坑和两岸不宜重生的范围 from 到 to。血流冲向坑里的一侧，整段水流都算，否则站着不动会被冲进坑。
export const banks = pits.map(([left, w]) => {
  const right = left + w
  const inflow = (edge: number, dir: number) => flows.find(([x, span, way]) => way === dir && x < edge && x + span > edge)
  const before = inflow(left, 1)
  const after = inflow(right, -1)
  return { left, right, from: before ? before[0] - 6 : left - 56, to: after ? after[0] + after[1] + 6 : right + 20 }
})

export const phages: readonly Spot[] = [[1080, 120], [1480, 60], [1700, 150], [2080, 110], [2300, 90], [2520, 90], [2750, 80],
  [3180, 110], [3440, 70], [3640, 120], [3990, 80], [4270, 100], [4430, 120]]
// 壁中兵：腰部高度与地面平射的弹道相当。
export const husks: readonly Spot[] = [[1360, 197], [1640, 197], [2060, 197], [2190, 132], [2480, 197], [2700, 132], [2900, 197],
  [3370, 197], [3700, 197], [4400, 197]]
// 噬口：长在地面以下，避开骨刺、弹肌、瓣膜和坑。
export const gulpers: readonly Spot[] = [[704, groundY], [1230, groundY], [1530, groundY], [2130, groundY], [2745, groundY], [3575, groundY],
  [3850, groundY], [4690, groundY]]
export const larvae: readonly Spot[] = [[1240, groundY], [1540, groundY], [2010, groundY], [2330, groundY], [2760, groundY],
  [3380, groundY], [3740, groundY], [4460, groundY], [4600, groundY]]
export const infectedSpots = [[700, 0], [1050, 1], [1720, 0], [2440, 1], [2860, 0], [3460, 1], [3760, 0], [4100, 1], [4480, 0], [4680, 1]] as const
export const drops: readonly (readonly [x: number, y: number, gun: Supply])[] = [
  [430, 69, 'M'], [690, 77, 'R'], [1395, 81, 'S'], [1560, 81, 'H'], [1700, 97, 'L'],
  [2175, 135, 'H'], [2515, 141, 'M'], [3540, 77, 'S'], [3905, 135, 'L'],
  [4705, 145, 'R'], [4830, groundY - 15, 'M'], [4900, groundY - 15, 'H'],
]
// 越往里心跳越快。
export const pace = (cam: number) => (cam < 700 ? 2.4 : cam < 1750 ? 2.2 : cam < 2700 ? 2 : cam < 3900 ? 1.9 : 1.8)
export const hints: readonly Hint[] = ([
  [240, '听心跳 · 第二响时鼓台会升起'],
  [500, '踩上弹肌 · 心跳会把你弹上去'],
  [680, '骨刺随心跳刺出 · 等它缩回再过'],
  [900, '地下的噬口 · 张嘴时斜下射，或跳起往下打'],
  [1030, '白噬体只在心跳时扑来'],
  [1070, '瓣膜随心跳张开 · 抓紧冲过去'],
  [1300, '壁中兵探出身子才打得到'],
  [1975, '血流会推着人走'],
  [2990, '踩着鼓台过去 · 看准它落下再跳'],
  [4780, '前面就是核心 · 补给在此'],
] as const).map(([at, text]) => ({ at, text, seconds: 2, once: true }))

// ───── 牢笼 ─────
export const cageX = routeEnd
export const cageMid = cageX + W / 2
export const cageFloor: Row = [cageX, groundY, W, SOLID]

// ───── 逃生井 ─────
// 弹肌之后隔 116，岩架之后隔 50。x 为中心相对牢笼左缘。
const rises = { spring: 116, ledge: 50 }
const lane = [
  [240, 'spring'], [160, 'spring'], [240, 'ledge'], [320, 'spring'], [390, 'spring'], [310, 'ledge'], [230, 'spring'], [150, 'spring'],
  [80, 'ledge'], [160, 'spring'], [240, 'spring'], [320, 'ledge'], [400, 'spring'], [320, 'spring'], [240, 'ledge'], [160, 'spring'],
  [90, 'spring'], [170, 'ledge'], [250, 'spring'], [330, 'spring'], [250, 'ledge'], [170, 'spring'], [240, 'spring'],
  [160, 'ledge'], [80, 'spring'], [160, 'spring'], [240, 'ledge'], [330, 'spring'], [400, 'spring'], [320, 'ledge'], [240, 'spring'],
] as const
let height = groundY - 9
export const climbPads = lane.map(([x, kind]) => {
  const y = height
  height -= rises[kind]
  const w = kind === 'spring' ? 66 : 92
  return { x: cageX + x - w / 2, y, w, spring: kind === 'spring' }
})
export const exitY = height
export const exitDeck: Row = [cageX + 130, exitY, 220, STEEL]
export const ropeX = cageMid
// 吊索末端的高度，站在井口跳起即可抓住。
export const ropeEnd = exitY - 64
export const exitCamY = exitY - 215
// 挡路的肉膜，打穿才能继续往上弹。
export const membranes = [3, 9, 15, 22].map(i => climbPads[i].y - 78)
export const membraneLife = 12
// 途中从两侧井壁飘出的孢子，追着人飞，一枪打碎。at 为镜头升到全程的几成时出现，左右交替。
export const chasers = Array.from({ length: 10 }, (_, i) => ({ at: 0.05 + i * 0.093, side: i % 2 ? 1 : -1 }))
export const sporeSpeed = 78
// 转向的快慢，越小越容易甩开。
export const sporeTurn = 2.2
// 坍塌线：起始高度、等待和上升速度。
export const collapseFrom = groundY + 70
export const collapseDelay = 3
export const collapseSpeed = 50
export const collapseRecede = 140

export const terrain: Platform[] = [...ground, ...ledges, ...springs, cageFloor].map(([x, y, w, type]) => ({ x, y, w, type, timer: -1 }))
