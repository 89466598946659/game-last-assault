// 全局尺寸与物理常量。只放各关共用的数值，单个关卡的数据写在 stages/<关卡>/layout.ts。

// 逻辑画面尺寸与渲染倍率。
export const W = 480,
  H = 270,
  scale = 4

// 主路地面、水面判定线和水花高度。
export const groundY = 215
export const waterY = 246
export const waterSurface = 230
// 推进时领跑者在画面中的横坐标，镜头据此跟随。
export const leadX = 155
// 双人时推进线右移到画面中央，给落后的队友留出余地。
export const duoLeadX = 240
// 双人时队友离画面左缘只剩这个距离，镜头才停下，前面的人也走不动。
// 刚好容下站立的身体，要大于玩家能走到的左边界（10）。
export const tetherX = 16
// 镜头每秒最多移动的距离，须高于起跳速度。只在推进线突然改变时（如队友阵亡）起缓冲作用。
export const maxScroll = 340
// 向上攀登时，上升中的玩家高过这条线（到画面顶部的距离）镜头就上移。双人时线更高，给落后的队友留余地。
export const climbLine = 176
export const duoClimbLine = 120

export const gravity = 735
export const walkSpeed = 141
export const wadeSpeed = 80
// 冰面：松手后的减速度（约滑行 40 像素），以及按方向键时的加速度（全速掉头约 0.45 秒）。
export const iceFriction = 248
export const iceGrip = 627
export const jumpSpeed = 311
// 危桥踩上后的坍塌延时（秒）。
export const collapseDelay = 0.53
// 计时器比较的浮点误差。
export const epsilon = 1e-8

export const maxLives = 30
export const spawnProtection = 2
export const respawnDelay = 0.35
// 重生点离画面左缘的距离，双人时 2P 再往右错开一些。
export const respawnInset = 48
export const respawnStagger = 28
// 通关后玩家走出画面右缘的距离，自动离场的关卡把地面多铺出这一段，免得在画外踩空。
export const exitRun = 40
export const pickupPoints = 100

// 横版关卡掉到水面；攀爬关没有水面。
export const noWater = Infinity

// 缓入缓出，t 需在 0 到 1 之间。
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t))
