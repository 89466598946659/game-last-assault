// 敌方单位的数值。战斗逻辑与作战图谱共用，时间单位为秒。
export const guardSpec = { points: 200, reload: 2.4, shotSpeed: 107 }
export const droneSpec = { life: 8, points: 350, reload: 2.5, shotSpeed: 96 }
// lock 为炮口亮起红灯、锁定方向到开火的时间。
export const turretSpec = { life: 12, points: 500, reload: 3, lock: 0.6, shotSpeed: 122 }
// 第四关的感染者。coil 为前扑前压低身体的时间，rest 为扑空后的停顿。
export const infectedSpec = { points: 200, speed: 74, fastSpeed: 132, reach: 60, coil: 0.35, rest: 0.7, leapSpeed: 165 }
// 喷吐者：glow 为喉囊发亮到吐出酸液的时间。
export const spitterSpec = { life: 6, points: 300, reload: 2.6, glow: 0.6 }
// 攀附者：shake 为扑下前抖落灰尘的时间。
export const climberSpec = { life: 2, points: 300, shake: 0.5, speed: 84 }
// 第五关的冰原兽：rise 为雪堆隆起到跃出的时间，coil 为冲刺前伏低的时间，skid 为冲过头后的停顿。
export const beastSpec = { life: 3, points: 300, rise: 0.6, coil: 0.4, skid: 0.6, speed: 168 }
// 第六关的盾卫：lower 为放低盾牌的时间，shot 为放低后多久开枪。
export const wardenSpec = { life: 4, points: 400, speed: 26, reload: 2.4, lower: 0.65, shot: 0.35 }
// 寄生幼体：hatch 为培养舱抖动到破裂的时间，pounce 为起跳扑脸的距离。
export const larvaSpec = { points: 150, hatch: 0.6, speed: 96, pounce: 62 }
// 裂殖体被打死后分成两只小的。
export const splitterSpec = { life: 8, points: 300, speed: 30, smallLife: 2, smallPoints: 100, smallSpeed: 58 }
// 第七关的白噬体：每次心跳猛窜一段，lunge 为初速度。
export const phageSpec = { life: 5, points: 300, lunge: 185 }
// 壁中兵：心跳时探出，下一拍开枪后缩回。
export const huskSpec = { points: 250, shotSpeed: 104 }
export const crawlerSpec = { life: 6, points: 300, speed: 112 }
// 增援的同屏上限。
export const maxReinforcements = 3

// 首领血量分为多管，打掉一管后进入下一阶段。
export const bossBars = 3
export const bossPoints = 3000
export const bossBarHp = { fort: 55, grinder: { solo: 80, duo: 105 }, owl: { solo: 45, duo: 60 }, colossus: { solo: 100, duo: 130 }, mammoth: { solo: 98, duo: 128 }, brood: { solo: 75, duo: 115 }, eve: { solo: 150, duo: 210 } }
// 首领的炮口可单独击毁，毁掉后不再开火，换阶段也不恢复。
export const bossGunSpec = { life: 24, points: 500 }
export const bossGun = () => ({ life: bossGunSpec.life, hit: 0 })
// 巨像的双臂目标大、容易误中，血量更高。
export const giantArmLife = 48
// 寄生母体的触手和卵囊。
export const tentacleLife = 26
export const sacLife = 12
export type BossGun = ReturnType<typeof bossGun>
// 首领炮口和无人机在开火前亮红灯的时间。
export const muzzleWarning = 0.55
// 受击变白的时间。
export const hitFlash = 0.08

export const Post = { kneel: 'kneel', roof: 'roof' } as const
export type Post = (typeof Post)[keyof typeof Post]
export const GuardKind = { patrol: 'patrol', runner: 'runner', kneel: 'kneel', infected: 'infected' } as const
export type GuardKind = (typeof GuardKind)[keyof typeof GuardKind]

// 增援沿一个方向冲过战场，途中最多停下射击一次。face 是巡逻时的行走朝向。
export function guard(x: number, y: number, wait: number, runDir = 0, post?: Post) {
  const kind = (post ? GuardKind.kneel : runDir ? GuardKind.runner : GuardKind.patrol) as GuardKind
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
    // 以下只用于感染者：移动速度、前扑蓄势和扑空停顿的剩余时间。
    speed: 0,
    coil: 0,
    rest: 0,
    // 外貌序号，含义见 actors.ts 的 uniforms 和 crowd。
    look: 0,
  }
}
export type Guard = ReturnType<typeof guard>
// 感染市民不开枪，靠近后前扑。
export const infected = (x: number, y: number, dir: number, fast = false, look = 0): Guard => ({
  ...guard(x, y, Infinity, dir),
  kind: GuardKind.infected,
  speed: fast ? infectedSpec.fastSpeed : infectedSpec.speed,
  look,
})

export const drone = (x: number, y: number) => ({
  x,
  y,
  base: x,
  alt: y,
  wait: 1.45,
  life: droneSpec.life,
  hit: 0,
  // 首次命中它的是玩家第几次开火，用来保证一枪打不落。
  firstRound: undefined as number | undefined,
})
export const turret = (x: number, y: number) => ({
  x,
  y,
  life: turretSpec.life,
  angle: Math.PI,
  wait: 1.8,
  hit: 0,
  recoil: 0,
})
