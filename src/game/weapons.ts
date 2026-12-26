// 武器与补给的代号和数值。代号就是战场上印在箱子上的字母，图谱也从这里读取数值。
export const Gun = { rifle: 'B', spread: 'S', machine: 'M', laser: 'L' } as const
export type Gun = (typeof Gun)[keyof typeof Gun]
export const Supply = { spread: 'S', machine: 'M', laser: 'L', rapid: 'R', medkit: 'H' } as const
export type Supply = (typeof Supply)[keyof typeof Supply]

// 间隔单位为秒。S 的节奏和扇面取自魂斗罗原版程序：按住相当于每 7 帧按一次，每次最多 5 发。
// M 沿用原版打 7 发停一下的节奏，按用户要求调快到平均每秒 8 发（原版每 8 帧一发、停 15 帧，约每秒 6.7 发）。
// slots 为每名玩家同屏的子弹上限，飞出画面或命中才腾出，所以越贴近敌人打得越快。
// 这里画面更宽、子弹在途更久，上限按画面放宽，不照搬原版：S 原版 10，放到 12 远处火力才与原版相当；
// M 原版 6，射速也更快，放到 12 才能在最左侧朝右打时也保持每秒 8 发。
// L 按用户要求按住连发，光束一直聚在枪口，松开才飞远。不要改成只认点按，也不要让每束各自飞出。
export const weapons: Record<Gun, { name: string; damage: number; interval: number; slots: number }> = {
  B: { name: '突击步枪', damage: 2, interval: 0.16, slots: Infinity },
  S: { name: '散射枪', damage: 3, interval: 7 / 60, slots: 12 },
  M: { name: '速射机枪', damage: 4, interval: 7 / 60, slots: 12 },
  L: { name: '激光枪', damage: 6, interval: 0.16, slots: Infinity },
}
// R 提升飞行速度，不提高射速，步枪的间隔还会略微拉开。
export const boostedRifleInterval = 0.17
// M 一组的发数，以及组间停顿。首组少一发，与原版的计数一致。
export const machineBurst = 7
export const machinePause = 0.175
export const baseBulletSpeed = 300
export const boostedBulletSpeed = 360
// 斜上、斜下与原版一致为 45°。
export const diagonalAngle = Math.PI / 4
// 敌弹的碰撞半径，与画出的红色圆点一致。
export const enemyBulletRadius = 3
// 玩家子弹画出的半径，战场和图谱共用，不影响命中。B 与敌弹一样大；M、S 是空心泡泡，再大一些才看得清。L 是光束，不在此列。
export const bulletRadius = { B: enemyBulletRadius, M: 4 }
// S 的弹丸与原版一样飞出一段后变大两次，growth 为每次变大相隔的秒数。
export const spreadRadii = [3.3, 4.2, 5.1]
export const spreadGrowth = 16 / 60

// S 一次 5 发，角度相对当前瞄准方向，单位为弧度。空位不足时按这个顺序先打中间、再补两侧。
export const spread = [0, 1, -1, 2, -2].map(n => (n * Math.PI) / 16)

// 敌弹速度倍率，所有敌方子弹统一按此加速，但不会超过玩家子弹的速度。
export const enemyBulletPace = 1.45
