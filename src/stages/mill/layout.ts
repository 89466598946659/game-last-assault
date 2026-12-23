import { clamp01, groundY, smooth } from '../../game/constants'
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
    [2290, 215, 990, SOLID],
    // 熔炼线
    [2350, 164, 122, STEEL],
    [2520, 121, 122, STEEL],
    [2705, 154, 128, STEEL],
    [3110, 165, 134, STEEL],
    [3280, 180, 220, SOLID],
    [3500, 215, 840, SOLID],
    // 冷库转运线
    [3560, 162, 130, STEEL],
    [3740, 110, 136, STEEL],
    [3925, 144, 145, STEEL],
    [4150, 165, 112, STEEL],
    [4340, 175, 170, SOLID],
    [4510, 215, length - 4510, SOLID],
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
    [966, 180],
    [1280, 160],
    [1360, 215],
    [1470, 116, 'kneel'],
    [1630, 146],
    [1760, 215],
    [2010, 176],
    [2210, 145],
    [2390, 164],
    [2585, 121],
    [2760, 154, 'kneel'],
    [2860, 215],
    [3170, 165],
    [3350, 180],
    [3460, 180],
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
    [2170, 131, 'R'],
    [2440, 150, 'S'],
    [2560, 107, 'H'],
    [2790, 140, 'M'],
    [3210, 151, 'L'],
    [3655, 148, 'M'],
    [3845, 96, 'H'],
    [4030, 130, 'S'],
    [4460, 161, 'M'],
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
    [1310, 215],
    [1975, 176],
    [2820, 215],
    [3420, 180],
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
    { at: 1350, text: '装配线 · 走上层钢架避开逆向带' },
    { at: 2280, text: '高炉区 · 留意前方冲头' },
    { at: 3470, text: '冷库转运线 · 注意连续冲压' },
    { at: 4510, text: '重型车间 · 突破最后防线' },
    { at: length - 700, text: '绞肉机 · 躲开红区，双炮可击毁' },
  ],
}

// 工段的 [起点, 终点]（镜头坐标），决定画面色调和环境音。
export const furnaceZone = [1900, 3350] as const
export const coldZone = [3200, 4470] as const

// 传送带的起点、长度和速度，负值向左。
export const belts = [
  [480, 360, 48],
  [1390, 425, -46],
  [2350, 390, 58],
  [2840, 370, -44],
  [3600, 580, 56],
  [4610, 480, -52],
]
export const presses = [795, 1180, 1840, 2490, 2680, 3050, 3710, 3910, 4110, 4695, 4895]
export const crawlerStarts = [445, 1340, 1740, 2430, 2960, 3650, 4030, 4630, 4970]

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

// 「绞肉机」机座左侧的两门炮：炮耳到机座左缘的距离和炮管长度。高度与第一关堡垒相同，共用命中判定。
export const cannonPivot = 14
export const cannonReach = 30
