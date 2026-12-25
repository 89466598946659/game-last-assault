// 武器与补给的代号和数值。代号就是战场上印在箱子上的字母，图谱也从这里读取数值。
export const Gun = { rifle: 'B', spread: 'S', machine: 'M', laser: 'L' } as const
export type Gun = (typeof Gun)[keyof typeof Gun]
export const Supply = { spread: 'S', machine: 'M', laser: 'L', rapid: 'R', medkit: 'H' } as const
export type Supply = (typeof Supply)[keyof typeof Supply]

// R 提升飞行速度，同时略微拉开自动射击的间隔。L 仍按次发射。间隔单位为秒。
export const weapons: Record<Gun, { name: string; damage: number; interval: number; boostedInterval: number }> = {
  B: { name: '突击步枪', damage: 2, interval: 0.16, boostedInterval: 0.17 },
  S: { name: '散射枪', damage: 3, interval: 0.4, boostedInterval: 0.42 },
  M: { name: '速射机枪', damage: 4, interval: 0.095, boostedInterval: 0.1 },
  L: { name: '激光枪', damage: 6, interval: 0.16, boostedInterval: 0.16 },
}
export const baseBulletSpeed = 300
export const boostedBulletSpeed = 360
export const diagonalAngle = (40 * Math.PI) / 180
// 子弹画出的半径，战场和图谱共用。M、S 是空心泡泡，比实心弹大一些才看得清。L 是光束，不在此列。
export const bulletRadius = { B: 1.7, S: 3.3, M: 4 }

// 首轮覆盖两翼，持续射击收束到中央。角度相对当前瞄准方向，单位为弧度。
export const spread = [-0.3, -0.15, -0.04, 0.04, 0.15, 0.3]
const spreadAngle = 0.085
export const focusedSpread = [-spreadAngle, 0, spreadAngle]
// 双发补射沿相邻两条主弹道的角平分线飞行。
export const followUps = [[0], [-spreadAngle / 2, spreadAngle / 2]]

// 敌弹的碰撞半径，与画出的红色圆点一致。
export const enemyBulletRadius = 3
// 敌弹速度倍率，所有敌方子弹统一按此加速，但不会超过玩家子弹的速度。
export const enemyBulletPace = 1.45
