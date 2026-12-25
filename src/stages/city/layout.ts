import { exitRun } from '../../game/constants'
import { BRIDGE, SOLID, STEEL, type RouteLayout } from '../../game/layout'

// 第四关「感染都市」的关卡数据，坐标约定与第一关相同。
const length = 5760

export const cityLayout: RouteLayout = {
  length,
  bossX: length - 80,
  terrain: [
    // 港口大道：认识感染者。
    [0, 215, 900, SOLID],
    [170, 163, 110, STEEL],
    [430, 160, 120, STEEL],
    [585, 116, 110, STEEL],
    // 商业街：砸落的楼板搭出通往高路的台阶。
    [900, 182, 170, SOLID],
    [1070, 215, 880, SOLID],
    [1310, 118, 120, STEEL],
    [1500, 150, 120, STEEL],
    [1820, 116, 110, STEEL],
    // 断裂高架：桥面塌陷后落入淹水街道。
    [1950, 182, 190, SOLID],
    [2140, 211, 120, SOLID],
    [2260, 211, 72, BRIDGE],
    [2332, 211, 72, BRIDGE],
    [2404, 211, 72, BRIDGE],
    [2476, 211, 72, BRIDGE],
    [2290, 153, 110, STEEL],
    [2430, 110, 120, STEEL],
    [2548, 211, 190, SOLID],
    [2738, 211, 72, BRIDGE],
    [2810, 211, 72, BRIDGE],
    [2882, 211, 72, BRIDGE],
    [2770, 150, 110, STEEL],
    [2954, 211, 196, SOLID],
    // 黑蝎封锁线
    [3150, 215, 500, SOLID],
    [3240, 161, 120, STEEL],
    [3410, 116, 120, STEEL],
    [3650, 178, 180, SOLID],
    [3830, 215, 400, SOLID],
    [3900, 158, 120, STEEL],
    [4060, 114, 110, STEEL],
    // 医院街区
    [4230, 182, 150, SOLID],
    [4380, 215, length - 4380 + exitRun, SOLID],
    [4730, 114, 120, STEEL],
    [5000, 116, 120, STEEL],
    // 医院门口：站在较高的钢架上平射，正好对准巨像胸口的核心（y = 119）。
    [length - 410, 186, 80, STEEL],
    [length - 310, 151, 100, STEEL],
  ],
  // 溃散后仍守在封锁线附近的黑蝎残兵。
  patrols: [
    [1020, 182],
    [2060, 182],
    [2640, 211],
    [3050, 211],
    [3290, 161, 'kneel'],
    [3340, 215],
    [3510, 116, 'kneel'],
    [3590, 215],
    [3680, 178],
    [3890, 215],
    [3960, 158, 'kneel'],
    [4030, 215],
    [4152, 114, 'kneel'],
  ],
  // 补给与敌人横向至少隔开约 45 像素，同一平台上分列两端。
  drops: [
    [225, 149, 'M'],
    [640, 102, 'R'],
    [1370, 104, 'S'],
    [1560, 136, 'H'],
    [1842, 102, 'M'],
    [2528, 96, 'H'],
    [2825, 136, 'L'],
    [3430, 102, 'S'],
    [3740, 164, 'M'],
    [4078, 100, 'H'],
    [4790, 100, 'S'],
    [5018, 102, 'M'],
    [5180, 201, 'H'],
    [5320, 201, 'R'],
  ],
  drones: [
    [1490, 88],
    [2590, 85],
    [3700, 88],
  ],
  fuel: [
    [820, 215],
    [1240, 215],
    [1780, 215],
    [3190, 215],
    [3540, 215],
    [4020, 215],
    [4560, 215],
    [4960, 215],
  ],
  turrets: [
    [3110, 211],
    [3400, 215],
    [3806, 178],
    [4180, 215],
  ],
  flights: [
    { at: 760, gun: 'S', wave: 8 },
    { at: 4180, gun: 'R', wave: 8 },
  ],
  reinforcements: [
    [900, 3.4],
    [1950, 2.8],
    [3000, 3.4],
    [4000, 4.6],
    [length, 2.4],
  ],
  hints: [
    { at: 110, text: '感染者靠近后会前扑 · 停顿时开枪' },
    { at: 455, text: '头顶有攀附者 · 斜上射击' },
    { at: 1010, text: '楼体坍塌 · 头顶落灰马上离开' },
    { at: 2030, text: '断裂高架 · 桥面会塌' },
    { at: 2520, text: '喷吐者 · 酸液可以打碎' },
    { at: 2990, text: '黑蝎封锁线 · 射击红桶' },
    { at: 4250, text: '医院街区 · 尸潮正在聚集' },
    { at: length - 700, text: '巨像 · 别贴身，逼到墙边时趁它跃起从脚下冲过去', seconds: 2.6 },
  ],
}

// 淹水街道的起点、宽度和桥面高度。
export const floods = [
  [2260, 288, 211],
  [2738, 216, 211],
] as const

// 封锁线一段由黑蝎增援，其余路段来的是感染者（镜头坐标）。
export const blockade = [2850, 3560] as const

// 尸潮：镜头到达 at 时开始，共 count 名，fast 为疾跑者的比例，flanked 表示两侧同时来。
export const hordes: readonly { at: number; count: number; fast: number; flanked?: boolean }[] = [
  { at: 30, count: 3, fast: 0 },
  { at: 560, count: 6, fast: 0.2 },
  { at: 1430, count: 7, fast: 0.25, flanked: true },
  { at: 2560, count: 6, fast: 0.34 },
  { at: 3600, count: 5, fast: 0.34 },
  { at: 4440, count: 6, fast: 0.5, flanked: true },
]
// 同屏感染者上限，以及出现的间隔。
export const hordeLimit = 4
export const hordeGap = 0.55

// 会砸落的楼板：左端和落地后的表面高度。落稳后成为单向平台。
export const slabWidth = 100
export const slabs: readonly (readonly [x: number, y: number])[] = [
  [1185, 165],
  [1695, 165],
  [2590, 162],
  [3545, 165],
  [4450, 165],
  [4615, 165],
  [4885, 165],
  [5125, 165],
]
// 领跑者距楼板左端多近时开始预警，预警和下落的时长（秒）。
export const slabLead = 130
export const slabWarning = 1.2
export const slabFall = 0.32

// 喷吐者的脚底坐标。
export const spitters: readonly (readonly [x: number, y: number])[] = [
  [2205, 211],
  [2700, 211],
  [2990, 211],
  [4345, 182],
  [4690, 215],
  [5100, 116],
  [5250, 215],
]
// 攀附者的悬挂点，挂在较高的钢架下方。
export const climbers: readonly (readonly [x: number, y: number])[] = [
  [640, 129],
  [1332, 131],
  [1412, 131],
  [1850, 129],
  [1908, 129],
  [2530, 123],
  [3490, 129],
  [4082, 127],
  [4148, 127],
  [4750, 127],
  [4830, 127],
  [5014, 129],
  [5084, 129],
]
