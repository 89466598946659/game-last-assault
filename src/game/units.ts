// 敌方单位的数值。战斗逻辑与作战图谱共用，时间单位为秒。
export const guardSpec = { points: 200, reload: 2.4, shotSpeed: 107 }
export const droneSpec = { life: 8, points: 350, reload: 2.5, shotSpeed: 96 }
// lock 为炮口亮起红灯、锁定方向到开火的时间。
export const turretSpec = { life: 12, points: 500, reload: 3, lock: 0.6, shotSpeed: 122 }
// 地堡炮：嵌在地面下的炮台。near 为惊动的横向距离，open 为闸门升起的时间。
export const bunkerSpec = { life: 8, points: 400, near: 190, open: 0.45, first: 1.3, reload: 3.2, lock: 0.6, shotSpeed: 112 }
// 第一关的潜伏兵：reach 为惊动的距离，rustle 为草丛抖动到跃出的时间，rest 为扑空后的停顿。
export const stalkerSpec = { life: 2, points: 300, reach: 100, rustle: 0.5, rest: 0.45, speed: 118 }
// 第二关的喷火兵：light 为点亮火种的时间，burn 为喷射时间。flame 为火舌长度，near 为开始点火的距离。
export const flamerSpec = { life: 6, points: 400, speed: 28, near: 112, light: 0.6, burn: 1, rest: 1.2, flame: 90 }
// 第三关的崖鹰：poise 为悬停收翅的时间，lock 为俯冲前锁定落点的提前量。
export const eagleSpec = { life: 2, points: 300, poise: 0.6, lock: 0.2, dive: 235, dives: 2 }
// 第四关的感染者。coil 为前扑前压低身体的时间，rest 为扑空后的停顿。
export const infectedSpec = { points: 200, speed: 74, fastSpeed: 132, reach: 60, coil: 0.35, rest: 0.7, leapSpeed: 165 }
// 喷吐者：glow 为喉囊发亮到吐出酸液的时间。
export const spitterSpec = { life: 6, points: 300, reload: 2.6, glow: 0.6 }
// 攀附者：near 为惊动的横向距离，shake 为扑下前抖落灰尘的时间。
export const climberSpec = { life: 2, points: 300, near: 84, shake: 0.5, speed: 84 }
// 第五关的冰原兽：rise 为雪堆隆起到跃出的时间，coil 为冲刺前伏低的时间，skid 为冲过头后的停顿。
export const beastSpec = { life: 3, points: 300, rise: 0.6, coil: 0.4, skid: 0.6, speed: 168 }
// 第六关的盾卫：lower 为放低盾牌的时间，shot 为放低后多久开枪。
export const wardenSpec = { life: 4, points: 400, speed: 26, reload: 2.4, lower: 0.65, shot: 0.35 }
// 寄生幼体：hatch 为培养舱抖动到破裂的时间，pounce 为起跳扑脸的距离。
export const larvaSpec = { points: 150, hatch: 0.6, speed: 96, pounce: 62 }
// 裂殖体被打死后分成两只小的。
export const splitterSpec = { life: 8, points: 300, speed: 30, smallLife: 2, smallPoints: 100, smallSpeed: 58 }
// 第七关的白噬体：每次心跳猛窜一段，lunge 为初速度。birth 为被噬口吐出后上升的时间，其间不扑人。
export const phageSpec = { life: 5, points: 300, lunge: 185, birth: 0.5 }
// 壁中兵：心跳时探出，下一拍开枪后缩回。
export const huskSpec = { points: 250, shotSpeed: 104 }
// 噬口：长在地面肉壁里的变异体，有人走近立刻张开，charge 秒后以 spit 的初速度吐出一只白噬体，再敞口 gape 秒。
// 吐出的白噬体还活着时不再张开，死后隔 reload 秒才吐下一只。
export const gulperSpec = { life: 8, points: 350, near: 190, charge: 0.45, spit: 270, gape: 1.1, reload: 1.6 }
// 第二关的尖刺墙：堵住去路，碰到就死，打碎才能过。
export const spikeWallSpec = { life: 20, points: 100 }
export const crawlerSpec = { life: 6, points: 300, speed: 112 }
// 增援的同屏上限。
export const maxReinforcements = 3

// 首领只有一管血，按总量均分为三个阶段，血量降到 2/3 和 1/3 时换招，血条上不标出。
export const bossPhases = 3
export const bossPoints = 3000
// 双人血量统一为单人的 1.5 倍。
const team = (solo: number) => ({ solo, duo: solo * 1.5 })
// 核心血量从第一关的 100 起逐关加 10，最终首领单独定为 250。
export const bossHp = {
  fort: team(100), grinder: team(110), owl: team(120), colossus: team(130),
  mammoth: team(140), brood: team(150), eve: team(250),
}
// 炮口、手臂和触手每个为核心的 40%。猛犸的主炮和机枪正对平射线、持续挨打，单独加厚。
const part = (hp: { solo: number }) => team(Math.round(hp.solo * 0.4))
export const bossGunLife = {
  fort: part(bossHp.fort), grinder: part(bossHp.grinder), owl: part(bossHp.owl), colossus: part(bossHp.colossus),
  mammoth: team(120), brood: part(bossHp.brood),
}
// 炮口可单独击毁，毁掉后不再开火，换阶段也不恢复，只有寄生母体的触手会重新长出。
export const bossGunPoints = 500
// full 为满血值，掉到一半时开始冒烟。
export const bossGun = (life = 1) => ({ life, full: life, hit: 0 })
// 寄生母体的卵囊，三枚全破才露出心脏，不随核心血量调整。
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
    // 上一步是否走动过，停着时画成站姿。
    moving: false,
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
// y 为地表高度。open 为闸门打开的程度，0 时打不到也不开火。
export const bunker = (x: number, y: number) => ({
  x,
  y,
  life: bunkerSpec.life as number,
  awake: false,
  open: 0,
  angle: -Math.PI / 2,
  wait: bunkerSpec.first,
  hit: 0,
  recoil: 0,
})
export type Bunker = ReturnType<typeof bunker>
