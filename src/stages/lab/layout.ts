import { H, W, groundY } from '../../game/constants'
import { SOLID, STEEL, type Hint, type Platform } from '../../game/layout'
import type { Post } from '../../game/units'
import type { Supply } from '../../game/weapons'

// 第六关「地下实验室」的关卡数据。镜头沿折线推进：升降井向下，走廊向右，排液井向上，最后上货梯。
type Spot = readonly [x: number, y: number]

// ───── 升降井 ─────
// 层距大于起跳极限（约 66），跳下去就回不来。
export const deckGap = 72
// 缺口宽度，以及各层缺口的中心。
export const hatch = 84
const hatches: readonly (readonly number[])[] = [
  [390], [90], [330], [130, 420], [240], [60], [400], [180], [350], [70, 300], [420], [220],
  [70], [380], [150], [300], [60, 420],
]
export const shaftEnd = hatches.length * deckGap
export const deckAt = (i: number) => groundY + i * deckGap
const decks = hatches.flatMap((row, i) => {
  const edges = [0, ...row.flatMap(x => [x - hatch / 2, x + hatch / 2]), W]
  const out: (readonly [number, number, number, number])[] = []
  for (let k = 0; k < edges.length; k += 2) if (edges[k + 1] > edges[k]) out.push([edges[k], deckAt(i), edges[k + 1] - edges[k], STEEL])
  return out
})
// 领先者脚底在画面中的高度，镜头据此下移。双人时放低，给上方的队友留余地。
export const sinkLine = 96
export const duoSinkLine = 168

// ───── 走廊 ─────
export const hallY = deckAt(hatches.length)
export const hallEnd = 1920
// 培养液池：左端、宽度。
export const pools = [[1010, 54], [1548, 54]] as const
const hall: (readonly [number, number, number, number])[] = [
  [0, hallY, 1010, SOLID],
  [1064, hallY, 484, SOLID],
  [1602, hallY, 798, SOLID],
  [700, hallY - 36, 110, SOLID],
  [1180, hallY - 36, 90, SOLID],
  [1270, hallY - 72, 80, SOLID],
  [1720, hallY - 36, 110, SOLID],
  [540, hallY - 52, 110, STEEL],
  [860, hallY - 58, 110, STEEL],
  [980, hallY - 104, 110, STEEL],
  [1430, hallY - 56, 110, STEEL],
  [1600, hallY - 56, 90, STEEL],
  [1880, hallY - 56, 100, STEEL],
]

// ───── 排液井 ─────
export const wellX = 1920
export const wellRise = 48
const climb = [330, 240, 150, 70, 160, 250, 340, 410, 320, 230, 320, 400, 310, 220]
export const wellY = hallY - (climb.length + 1) * wellRise
const ledgeWidth = 104
const ledges = climb.map((x, i) => [wellX + x - ledgeWidth / 2, hallY - (i + 1) * wellRise, ledgeWidth, STEEL] as const)
const ledge = (i: number): Spot => [wellX + climb[i - 1], hallY - i * wellRise]
// 对侧的哨位。
const posts = [5, 12].map(i => [climb[i - 1] < 240 ? wellX + 384 : wellX, hallY - i * wellRise, 96, STEEL] as const)
export const fluidDelay = 2.5
export const fluidSpeed = 30
// 液面始终贴在画面底部下方不远处，最多落后 fluidLag。有人被淹后回落 recede。
export const fluidLag = 14
export const fluidRecede = 130

// ───── 货梯与井底 ─────
export const liftX = wellX + W
export const liftCamY = wellY - groundY
export const rideTime = 26
export const rideSpeed = 62
export const rideLength = rideTime * rideSpeed
export const lowRack = [liftX + 34, wellY - 48, 104] as const
export const highRack = [liftX + 146, wellY - 96, 100] as const
const lift = [
  [wellX, wellY, W, STEEL],
  [liftX, wellY, W, SOLID],
  [...lowRack, STEEL],
  [...highRack, STEEL],
] as const

export const terrain: Platform[] = [...decks, ...hall, ...ledges, ...posts, ...lift].map(([x, y, w, type]) => ({ x, y, w, type, timer: -1 }))

// ───── 守军 ─────
export const guards: readonly (readonly [x: number, y: number, post?: Post])[] = [
  [230, deckAt(1)], [210, deckAt(3)], [420, deckAt(4), 'kneel'], [300, deckAt(6)],
  [170, deckAt(9)], [420, deckAt(11), 'kneel'], [220, deckAt(13)], [420, deckAt(15), 'kneel'],
  [572, hallY - 52, 'kneel'], [900, hallY], [1010, hallY - 104, 'kneel'], [1292, hallY - 72, 'kneel'],
  [1645, hallY - 56, 'kneel'], [1908, hallY - 56, 'kneel'],
  ...posts.map(([x, y, w]) => [x + w / 2, y, 'kneel'] as const),
]
// 举盾的重装兵。
export const wardens: readonly Spot[] = [
  [250, deckAt(5)], [90, deckAt(10)], [320, deckAt(14)],
  [780, hallY - 36], [1140, hallY], [1780, hallY - 36], ledge(9),
]
// 培养舱：玩家走近后破裂，跃出幼体。
export const vats: readonly Spot[] = [
  [560, hallY], [668, hallY], [850, hallY], [1100, hallY], [1420, hallY], [1690, hallY], [1860, hallY],
]
export const vatReach = 105
export const splitters: readonly Spot[] = [[960, hallY], [1500, hallY], [2000, hallY]]
export const turrets: readonly Spot[] = [[60, deckAt(8)]]
// 走廊地板下的地堡炮。
export const bunkers: readonly Spot[] = [[610, hallY], [1465, hallY]]
export const drones: readonly Spot[] = [[wellX + 240, hallY - 8 * wellRise - 60], [wellX + 200, hallY - 11 * wellRise - 60]]
// 走廊的增援：间隔（秒）、同屏上限和起止的镜头位置。
export const raids = { interval: 8, limit: 1, from: 160, until: hallEnd - 260 }

// ───── 火焰机关 ─────
// 定时开关：两端坐标、亮起和熄灭的时间、相位。
// 发射器从安装面到炮口的长度，火舌从炮口算起。
export const muzzleReach = 25
// 横向火焰离下层楼板的高度：站着会烧到，趴下（高 11）能躲过。
export const chestHigh = 24
export type Gate = { x1: number; y1: number; x2: number; y2: number; on: number; off: number; phase: number }
export const gates: readonly Gate[] = [
  // 升降井：横在缺口下方，先看准熄灭的时机再落。高度齐胸，落地后要马上走开或趴下。
  ...[[2, 0], [6, 0.6], [8, 1.1], [10, 0.5], [12, 0.3], [15, 0.8]].map(([i, phase]) => {
    const x = hatches[i][0]
    return { x1: x < W / 2 ? muzzleReach : x - 60, y1: deckAt(i + 1) - chestHigh, x2: x < W / 2 ? x + 60 : W - muzzleReach, y2: deckAt(i + 1) - chestHigh, on: 0.9, off: 2, phase }
  }),
  // 走廊：立在路上，等熄灭再走。
  ...[[500, 0], [1130, 0.4], [1380, 0.9], [1850, 0.7]].map(([x, phase]) => ({
    x1: x, y1: hallY - 170, x2: x, y2: hallY, on: 1, off: 2, phase,
  })),
]
export const chargeTime = 0.5
// 贴地来回平移，高到膝盖，要跳过。
export const sweepers = [
  { from: 830, to: 1000, y: hallY, period: 6.4 },
  { from: 2010, to: 2130, y: hallY, period: 5.6 },
] as const
export const lowBeam = 26
// 滑座的高度，火从滑座顶端的喷口喷出。
export const sweeperBase = 7

// ───── 货梯守卫战 ─────
export type Arrival = 'guard' | 'larva' | 'warden' | 'splitter' | 'infected' | 'drone'
// side 为 -1 左、1 右，0 居中（只用于无人机）。
export const waves: readonly (readonly [at: number, kind: Arrival, side: number])[] = [
  [2, 'guard', -1], [4, 'guard', 1], [5.5, 'drone', 1], [6.5, 'guard', -1],
  [8.5, 'larva', -1], [10.5, 'larva', 1],
  [11.5, 'drone', -1], [12.5, 'warden', 1], [15, 'larva', -1],
  [17, 'splitter', 1], [18.5, 'drone', 0], [20.5, 'guard', -1],
]

// 无人机从井口降到画面内的悬停高度，以及下降速度。
export const droneHover = 62
export const droneSink = 70

// ───── 补给 ─────
export const drops: readonly (readonly [x: number, y: number, gun: Supply])[] = [
  [440, deckAt(1) - 15, 'M'], [440, deckAt(5) - 15, 'H'], [40, deckAt(9) - 15, 'S'], [130, deckAt(13) - 15, 'R'],
  [440, deckAt(14) - 15, 'H'],
  [625, hallY - 67, 'S'], [1072, hallY - 119, 'L'], [1332, hallY - 87, 'R'], [1485, hallY - 71, 'H'], [1960, hallY - 71, 'M'],
  [ledge(7)[0], ledge(7)[1] - 15, 'S'], [ledge(13)[0], ledge(13)[1] - 15, 'H'],
  [liftX - 200, wellY - 15, 'M'], [highRack[0] + 50, highRack[1] - 15, 'H'], [lowRack[0] + 50, lowRack[1] - 15, 'S'],
]

// ───── 进度与提示 ─────
export const legs = [shaftEnd, hallEnd, hallY - wellY, W + rideLength] as const
export const routeLength = legs.reduce((a, b) => a + b, 0)
export const deckHints = new Map([
  [1, '从缺口往下跳 · 下去就回不来'],
  [2, '火焰熄灭时再往下跳 · 趴下可躲'],
  [5, '盾卫 · 绕到身后，或等他放低盾牌'],
])
export const hallHints: readonly Hint[] = ([
  [400, '培养舱在抖动 · 幼体要破舱了'],
  [820, '移动火焰 · 看准时机跳过去'],
  [930, '裂殖体 · 打死后会一分为二'],
] as const).map(([at, text]) => ({ at, text, once: true }))
export const viewBottom = H - 8
