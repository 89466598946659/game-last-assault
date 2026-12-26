import type { Supply } from './weapons'
import type { Post } from './units'

// 地形类型：实地从侧面挡人；钢架可从下方跃上、按下加跳穿过；危桥踩上后坍塌。
export const SOLID = 0,
  STEEL = 1,
  BRIDGE = 2
export type Platform = { x: number; y: number; w: number; type: number; timer: number }
type Spot = readonly [x: number, y: number]

// 玩家越过 at 时弹出的提示。once 表示每局只提示一次。
export type Hint = { at: number; text: string; seconds?: number; once?: boolean }

// 横版推进关卡的全部数据。新增横版关卡时填这一份，其余由 RouteRun 处理。
export type RouteLayout = {
  // 地图总长，每关独立。
  length: number
  // 首领的左边缘。
  bossX: number
  terrain: readonly (readonly [x: number, y: number, w: number, type: number])[]
  patrols: readonly (readonly [x: number, y: number, post?: Post])[]
  // 首领身上的枪手，进入首领战后才开火。
  rooftop?: readonly (readonly [x: number, y: number, wait: number])[]
  drops: readonly (readonly [x: number, y: number, gun: Supply])[]
  drones: readonly Spot[]
  fuel: readonly Spot[]
  turrets: readonly Spot[]
  // 嵌在地面下方的地堡炮：横坐标与地表高度。
  bunkers?: readonly Spot[]
  flights?: readonly { at: number; gun: Supply; wave: number }[]
  // [镜头区段终点, 行进中的增援间隔（秒）]。
  reinforcements: readonly (readonly [until: number, interval: number])[]
  hints: readonly Hint[]
}

export const toPlatforms = (rows: RouteLayout['terrain']): Platform[] =>
  rows.map(([x, y, w, type]) => ({ x, y, w, type, timer: -1 }))
