import { clamp01, exitRun, groundY, smooth } from '../../game/constants'
import { SOLID, STEEL, type RouteLayout } from '../../game/layout'

// 第二关「废弃工厂」的关卡数据，坐标约定与第一关相同。
const length = 5760

export const millLayout: RouteLayout = {
  length,
  bossX: length - 120,
  terrain: [
    // 卸货区：先学趴射，再试顺向履带。
    [0, 215, 910, SOLID],
    [156, 164, 120, STEEL],
    [495, 161, 130, STEEL],
    [685, 118, 112, STEEL],
    [910, 180, 175, SOLID],
    [1085, 215, 865, SOLID],
    // 冲压车间：高架绕过第一段逆向带，冲头之间留出等待区。
    [1210, 160, 132, STEEL],
    [1400, 116, 128, STEEL],
    [1570, 146, 165, STEEL],
    [1950, 176, 185, SOLID],
    [2135, 145, 155, SOLID],
    // 熔炼线：两座钢水池隔开三段路面，池上只有天车吊板可以落脚。
    [2290, 215, 150, SOLID],
    [2350, 164, 100, STEEL],
    [2700, 215, 180, SOLID],
    [2700, 154, 100, STEEL],
    [3160, 215, 120, SOLID],
    [3110, 165, 134, STEEL],
    [3280, 180, 220, SOLID],
    [3500, 215, 840, SOLID],
    // 冷库转运线
    [3560, 162, 130, STEEL],
    [3740, 110, 136, STEEL],
    [3925, 144, 145, STEEL],
    [4150, 165, 112, STEEL],
    [4340, 175, 170, SOLID],
    [4510, 215, length - 4510 + exitRun, SOLID],
    // 装配车间
    [4560, 161, 124, STEEL],
    [4730, 120, 136, STEEL],
    [4925, 150, 111, STEEL],
    [5120, 164, 110, STEEL],
    [length - 438, 162, 112, STEEL],
    [length - 283, 190, 112, STEEL],
  ],
  patrols: [
    [315, 215],
    [585, 161],
    [720, 118, 'kneel'],
    [870, 215],
    [1012, 180],
    [1280, 160],
    [1540, 215],
    [1470, 116, 'kneel'],
    [1630, 146],
    [1760, 215],
    [2010, 176],
    [2244, 145],
    [2390, 164],
    [2745, 154, 'kneel'],
    [2765, 215],
    [3170, 165],
    [3350, 180],
    [3525, 215],
    [3610, 162],
    [3800, 110, 'kneel'],
    [3985, 144],
    [4200, 165],
    [4290, 215],
    [4390, 175],
    [4610, 161],
    [4800, 120, 'kneel'],
    [4985, 150],
    [5070, 215],
    [5180, 164],
  ],
  drops: [
    [206, 150, 'M'],
    [555, 147, 'R'],
    [741, 104, 'H'],
    [1030, 166, 'S'],
    [1700, 132, 'L'],
    [2152, 131, 'R'],
    [2420, 150, 'S'],
    [2725, 200, 'H'],
    [2775, 140, 'M'],
    [3210, 151, 'L'],
    [3655, 148, 'M'],
    [3845, 96, 'H'],
    [4030, 130, 'S'],
    [4436, 161, 'M'],
    [4955, 136, 'R'],
    [5150, 150, 'M'],
    [5360, 148, 'H'],
  ],
  drones: [
    [1010, 90],
    [1700, 82],
    [2320, 87],
    [3200, 95],
    [4070, 90],
    [5030, 88],
  ],
  fuel: [
    [842, 215],
    [1120, 215],
    [1975, 176],
    [2795, 215],
    [3404, 180],
    [4250, 215],
    [5040, 215],
  ],
  turrets: [
    [1050, 180],
    [1910, 215],
    [2260, 145],
    [3250, 215],
    [4310, 215],
    [5105, 215],
  ],
  // 地堡炮的横坐标与地表高度，避开炮台、油桶和危桥。
  bunkers: [
    [330, 215],
    [1270, 215],
    [3385, 180],
    [4060, 215],
    [4850, 215],
  ],
  // 冷库等机关集中处放缓。
  reinforcements: [
    [1000, 6],
    [2200, 4.2],
    [3350, 5.8],
    [4260, 7],
    [length, 3.9],
  ],
  hints: [
    { at: 125, text: '履带巡检机 · 趴射或跳过' },
    { at: 410, text: '传送带 · 留意箭头方向' },
    { at: 615, text: '冲压机 · 抖动时马上离开' },
    { at: 860, text: '尖刺墙 · 撞上就死，开火打碎' },
    { at: 1150, text: '喷火兵 · 趴下躲火舌，打背后燃料罐' },
    { at: 1400, text: '装配线 · 走上层钢架避开逆向带' },
    { at: 2280, text: '高炉区 · 踩着吊板渡过钢水池', seconds: 2.2 },
    { at: 3470, text: '冷库转运线 · 注意连续冲压' },
    { at: 4510, text: '重型车间 · 突破最后防线' },
    { at: length - 700, text: '绞肉机 · 避开灯光照亮的落点，留意炉顶喷出的炉渣' },
  ],
}

// 工段的 [起点, 终点]（镜头坐标），决定画面色调和环境音。
export const furnaceZone = [1900, 3350] as const
export const coldZone = [3200, 4470] as const

// 传送带的起点、长度和速度，负值向左。
export const belts = [
  [480, 360, 48],
  [1390, 425, -46],
  [2300, 130, 58],
  [2745, 125, -44],
  [3600, 580, 56],
  [4610, 480, -52],
]
// 首领脚下的传送带，一直把人往炉子方向带，逐阶段加快。速度按阶段取。
export const bossBelt = [length - 440, 300] as const
export const bossBeltSpeeds = [30, 40, 50]
// 冲压机的位置和相位序号，序号决定各台错开的时间。
export const presses = [[795, 0], [1180, 1], [1840, 2], [2830, 4], [3710, 6], [3910, 7], [4110, 8], [4695, 9], [4895, 10]] as const
export const crawlerStarts = [445, 1590, 1740, 2405, 3215, 3650, 4030, 4630, 4970]

// ───── 尖刺墙 ─────
// 横坐标、底面高度和段数。每段高 spikeRow，段数要让附近的高架和台阶都跳不过去。
// 前后留出落脚和站定开枪的距离，巡逻兵的走动范围不要伸进墙里。
export const spikeRow = 20
export const spikeWalls = [
  [970, 180, 5],
  [2190, 145, 5], [2222, 145, 5],
  [3438, 180, 5], [3470, 180, 5],
  [4482, 175, 5],
  [5244, 215, 6], [5273, 215, 6], [5302, 215, 6],
] as const
// 墙身半宽（挡子弹）和连尖刺的半宽（碰到就死）。
export const spikeCore = 6
export const spikeHalf = 13

// ───── 钢水池 ─────
// 池子的起点和宽度。掉到 meltY 以下即损失一条命。
export const pools = [[2440, 260], [2880, 280]] as const
export const meltY = groundY + 18
export const poolAt = (x: number) => pools.find(([at, w]) => x > at && x < at + w)
// 天车吊板：中心点的两端、宽度和往返周期。第二座池的两块同时靠拢，在中间换乘。
export const slingY = 203
export const slings = [
  { from: 2484, to: 2656, w: 84, period: 6.4 },
  { from: 2912, to: 2988, w: 56, period: 5.2 },
  { from: 3128, to: 3052, w: 56, period: 5.2 },
] as const
// 喷火兵的位置，首名独自守在冲压车间的空地上。
export const flamers = [
  [1335, 215], [1660, 215], [2060, 176], [3390, 180], [3555, 215], [4010, 215], [4225, 215], [4420, 175], [4580, 215], [4980, 215], [5190, 215],
] as const

// 冲压机与机械臂锤头的半宽。
export const pressHalf = 20
export const armHalf = 29
// 锤头收起时下沿的高度、砸到地面的行程和触地时刻（秒）。
export const ramTop = 67
export const ramTravel = groundY - ramTop
export const ramLock = 0.85
// 冲压机不画红区，砸下前先抖动这么久（秒）。
export const pressShake = 1
export const impactAt = 1.02
// 冲头下沿和预警共用同一时间线。前 ramLock 秒锁定，砸下后短暂停留再收回。
export function ram(age: number) {
  // 下行加速，回收时两端减速。绘制与伤害共用锤头下沿。
  const drop = clamp01((age - ramLock) / 0.17)
  const depth = drop * drop - smooth(clamp01((age - 1.27) / 0.45))
  return { warning: age >= 0 && age < ramLock, bottom: ramTop + depth * ramTravel }
}
// 冲压机的动作时间，抖动从 ramLock - pressShake 开始，到 ramLock 砸下。
export const pressAge = (time: number, index: number) => ((time + index * 1.37) % 3.6) + ramLock - pressShake
export const pressShaking = (age: number) => age < ramLock

// 「绞肉机」喷出的炉渣：炉口相对机座的位置、喷出前的预告、飞行和燃烧时间（秒），以及火滩半宽。
export const slagMouth = { x: 60, y: 52 }
export const slagCharge = 0.8
export const slagFlight = 1.35
export const slagBurn = 1.3
export const slagHalf = 13

// 「绞肉机」机座左侧的两门炮：炮耳到机座左缘的距离和炮管长度。高度与第一关堡垒相同，共用命中判定。
export const cannonPivot = 14
export const cannonReach = 30
