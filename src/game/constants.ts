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

export const livesPerStage = 30
export const spawnProtection = 2
export const respawnDelay = 0.35
export const pickupPoints = 100

// 横版关卡掉到水面；攀爬关没有水面。
export const noWater = Infinity

// 缓入缓出，t 需在 0 到 1 之间。
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t))
