// 敌方单位的数值。战斗逻辑与作战图谱共用，时间单位为秒。
export const guardSpec = { points: 200, reload: 2.4, shotSpeed: 107 }
export const droneSpec = { life: 8, points: 350, reload: 2.5, shotSpeed: 96 }
// lock 为炮口亮起红灯、锁定方向到开火的时间。
export const turretSpec = { life: 12, points: 500, reload: 3, lock: 0.6, shotSpeed: 122, fan: [-0.21, 0, 0.21] }
export const crawlerSpec = { life: 6, points: 300, speed: 112 }
// 增援的同屏上限。
export const maxReinforcements = 3

// 首领血量分为多管，打掉一管后进入下一阶段。
export const bossBars = 3
export const bossPoints = 3000
export const bossBarHp = { fort: 55, grinder: 55, owl: { solo: 45, duo: 60 } }
// 首领的炮口可单独击毁，毁掉后不再开火，换阶段也不恢复。
export const bossGunSpec = { life: 24, points: 500 }
export const bossGun = () => ({ life: bossGunSpec.life, hit: 0 })
export type BossGun = ReturnType<typeof bossGun>
// 首领炮口和无人机在开火前亮红灯的时间。
export const muzzleWarning = 0.55
// 受击变白的时间。
export const hitFlash = 0.08

export const Post = { kneel: 'kneel', roof: 'roof' } as const
export type Post = (typeof Post)[keyof typeof Post]
export const GuardKind = { patrol: 'patrol', runner: 'runner', kneel: 'kneel' } as const
export type GuardKind = (typeof GuardKind)[keyof typeof GuardKind]

// 增援沿一个方向冲过战场，途中最多停下射击一次。face 是巡逻时的行走朝向。
export function guard(x: number, y: number, wait: number, runDir = 0, post?: Post) {
  const kind: GuardKind = post ? GuardKind.kneel : runDir ? GuardKind.runner : GuardKind.patrol
  return {
    x,
    y,
    kind,
    rooftop: post === Post.roof,
    aimDown: false,
    base: x,
    kick: 0,
    travel: 0,
    phase: 0,
    life: 1,
    wait,
    runDir,
    vy: 0,
    face: runDir || 1,
  }
}
export type Guard = ReturnType<typeof guard>

export const drone = (x: number, y: number) => ({ x, y, base: x, alt: y, wait: 1.45, life: droneSpec.life, hit: 0 })
export const turret = (x: number, y: number) => ({
  x,
  y,
  life: turretSpec.life,
  angle: Math.PI,
  wait: 1.8,
  hit: 0,
  recoil: 0,
})
