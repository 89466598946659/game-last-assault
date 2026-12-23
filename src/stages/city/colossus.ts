import { W, clamp01, groundY, smooth } from '../../game/constants'
import { fortSink } from '../../game/geometry'
import { cityLayout } from './layout'

// 巨像的动作时间线与关节姿势。绘制、受击和伤害范围共用这一份。
export type Move = 'walk' | 'throw' | 'sweep' | 'slam' | 'leap'
type Point = { x: number; y: number }

// 活动范围。
const camEnd = cityLayout.length - W
export const arena = [camEnd + 62, cityLayout.length - 62] as const

// 各部分尺寸。站直时核心高 96，与 y = 151 的钢架上平射的弹道等高。
export const thigh = 34
// 膝到踝，靴子另占 ankleHeight，始终贴平地面。
export const shin = 26
export const ankleHeight = 14
// 跪地时膝关节离地的高度，约为膝盖的半径。
const kneeRest = 8
export const upperArm = 36
export const forearm = 40
const hipHeight = 60
const spine = 46
const coreRise = 36
const coreForward = 18
const stance = 36

export const stepTime = 0.8
// 每步落在另一只脚前方多远。
export const strideLength = 36
const stepLift = 20
// 各招式的命中时刻与总时长（秒）。
export const moves = {
  throw: { lock: 0.6, hit: 1, end: 1.6 },
  sweep: { lock: 0, hit: 0.75, end: 1.45 },
  slam: { lock: 0, hit: 0.85, end: 1.6 },
  // 0.8 秒起跳，1.5 秒落地。
  leap: { lock: 0.55, hit: 1.5, end: 2.3 },
} as const
export const leapStart = 0.8
const leapHeight = 78
// 横扫的持续时间、前伸距离和高度范围（相对地面）。趴下时在下沿之下。
export const sweepTime = 0.26
export const sweepReach = 82
export const sweepBand = [46, 21] as const
// 砸地的落点距身体中线的距离，以及各招式伤害范围的半宽。
export const slamReach = 50
export const slamHalf = 28
export const leapHalf = 42
export const stompHalf = 17
// 砸地、车落地和跃砸的伤害上沿（画面纵坐标），与红区一致，站在医院门口的高台上同样会被砸中。
export const slamTop = 150
export const leapTop = 100
// 各阶段的动作快慢。
export const tempo = [1, 1.1, 1.18] as const
export const coreSize = 17

export type Colossus = {
  dir: number
  move: Move
  age: number
  // 两只脚的落点，walk 时 swing 那只正从 from 迈向 to。
  feet: [number, number]
  swing: number
  from: number
  to: number
  // 跃砸的起点和锁定的落点。
  origin: number
  lockX?: number
}
export const colossus = (x: number): Colossus => ({
  dir: -1,
  move: 'walk',
  age: 0,
  feet: [x - stance / 2, x + stance / 2],
  swing: 0,
  from: x - stance / 2,
  to: x - stance / 2,
  origin: x,
})
export const centerX = (b: Pick<Colossus, 'feet'>) => (b.feet[0] + b.feet[1]) / 2

// 两段骨骼的关节位置，bend 决定向哪侧弯。够不到时伸直。
function joint(a: Point, b: Point, l1: number, l2: number, bend: number): [mid: Point, end: Point] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const full = Math.hypot(dx, dy) || 1
  const d = Math.min(full, l1 + l2 - 0.5)
  const ux = dx / full
  const uy = dy / full
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const side = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend
  return [
    { x: a.x + ux * along - uy * side, y: a.y + uy * along + ux * side },
    { x: a.x + ux * d, y: a.y + uy * d },
  ]
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ramp = (age: number, from: number, to: number) => smooth(clamp01((age - from) / (to - from)))

export function colossusPose(b: Colossus, time: number, finale = 0) {
  const { dir, age } = b
  const feet = b.feet.map(x => ({ x, y: groundY })) as [Point, Point]
  let crouch = Math.sin(time * 2.1) * 1.2
  let lean = 0.05
  // 手的位置：相对肩膀的前伸与下垂，顺序为左臂、右臂。
  const hands: [number, number][] = [
    [12, 64],
    [4, 65],
  ]
  const lerpHand = (i: number, to: [number, number], t: number) => {
    hands[i] = [mix(hands[i][0], to[0], t), mix(hands[i][1], to[1], t)]
  }
  if (b.move === 'walk') {
    const t = clamp01(age / stepTime)
    const s = feet[b.swing]
    s.x = mix(b.from, b.to, smooth(t))
    s.y -= Math.sin(Math.PI * t) * stepLift
    const swing = Math.sin(Math.PI * t) * (b.swing ? 1 : -1)
    hands[0][0] += swing * 16
    hands[1][0] -= swing * 16
    crouch += (1 - Math.sin(Math.PI * t)) * 3
  } else if (b.move === 'throw') {
    const { hit, end } = moves.throw
    const up = ramp(age, 0, 0.5)
    const out = ramp(age, hit - 0.16, hit + 0.04)
    lerpHand(1, [-22, -56], up)
    lerpHand(1, [62, -10], out)
    lerpHand(1, [4, 65], ramp(age, hit + 0.15, end))
    lean += -0.16 * up + 0.36 * out - 0.2 * ramp(age, hit + 0.15, end)
  } else if (b.move === 'sweep') {
    const { hit, end } = moves.sweep
    const back = ramp(age, 0, 0.5)
    const out = clamp01((age - hit) / sweepTime)
    const rest = ramp(age, hit + sweepTime + 0.1, end)
    crouch += 26 * back * (1 - rest)
    lean += 0.32 * back * (1 - rest)
    lerpHand(0, [-46, 30], back)
    lerpHand(0, [74, 40], out)
    lerpHand(0, [12, 64], rest)
  } else if (b.move === 'slam') {
    const { hit, end } = moves.slam
    const up = ramp(age, 0, 0.55)
    const down = clamp01((age - hit + 0.14) / 0.14) ** 2
    const rest = ramp(age, hit + 0.3, end)
    for (const i of [0, 1]) {
      lerpHand(i, [6, -72], up)
      lerpHand(i, [42, 58], down)
      lerpHand(i, [i ? 4 : 12, i ? 65 : 64], rest)
    }
    crouch += 30 * down * (1 - rest)
    lean += -0.14 * up + 0.5 * down - 0.36 * rest
  } else {
    const { hit, end } = moves.leap
    const t = clamp01((age - leapStart) / (hit - leapStart))
    const coil = ramp(age, 0, 0.6) * (1 - ramp(age, leapStart, leapStart + 0.12))
    const land = age >= hit ? 1 - ramp(age, hit + 0.15, end) : 0
    const shift = ((b.lockX ?? b.origin) - b.origin) * t
    const air = Math.sin(Math.PI * t) * leapHeight
    for (const [i, foot] of feet.entries()) {
      foot.x += shift
      foot.y -= air
      lerpHand(i, [i ? -34 : 34, -44], ramp(age, 0.5, leapStart + 0.2))
      lerpHand(i, [i ? -22 : 30, 58], age >= hit - 0.12 ? ramp(age, hit - 0.12, hit) : 0)
    }
    crouch += 26 * coil + 28 * land + (air ? 8 : 0)
    lean += 0.2 * coil + 0.12 * land
  }
  // 倒下：先跪地，再向前扑倒。
  const fall = fortSink(finale)
  const kneel = smooth(clamp01(finale / 0.9))
  crouch += kneel * 20 + fall * 26
  lean += fall * 1.25

  const hip = { x: (feet[0].x + feet[1].x) / 2, y: (feet[0].y + feet[1].y) / 2 - hipHeight + crouch }
  if (b.move === 'walk') hip.y = groundY - hipHeight + crouch
  const at = (rise: number, forward = 0): Point => ({
    x: hip.x + dir * (Math.sin(lean) * rise + Math.cos(lean) * forward),
    y: hip.y - Math.cos(lean) * rise + Math.sin(lean) * forward,
  })
  const core = at(coreRise, coreForward)
  const arms = [0, 1].map(i => {
    const shoulder = at(spine - i * 2, i ? 16 : -21)
    const hand = { x: shoulder.x + dir * hands[i][0], y: Math.min(groundY - 6, shoulder.y + hands[i][1]) }
    const [elbow, end] = joint(shoulder, hand, upperArm, forearm, dir)
    return { shoulder, elbow, hand: end }
  })
  const legs = feet.map((foot, i) => {
    const top = { x: hip.x + (i ? 7 : -7), y: hip.y }
    const [knee, ankle] = joint(top, { x: foot.x, y: foot.y - ankleHeight }, thigh, shin, -dir)
    const sunk = knee.y - (groundY - kneeRest)
    // 离地时脚跟随小腿放平而抬起，着地时靴底贴平。
    const lift = clamp01((groundY - foot.y) / 10)
    const tilt = clamp01(Math.abs(Math.atan2(ankle.x - knee.x, ankle.y - knee.y)) - 0.7) * lift
    if (sunk <= 0) return { hip: top, knee, ankle, heel: tilt }
    // 蹲得更低时改为跪姿：膝盖抵地，大腿和小腿保持原长，小腿向后放平，脚跟抬起。
    const kneel = smooth(clamp01(sunk / 10))
    knee.y = groundY - kneeRest
    knee.x = top.x + dir * Math.sqrt(Math.max(0, thigh ** 2 - (knee.y - top.y) ** 2))
    ankle.y = Math.min(ankle.y, groundY - ankleHeight - kneel * 5)
    ankle.x = knee.x - dir * Math.sqrt(Math.max(0, shin ** 2 - (knee.y - ankle.y) ** 2))
    return { hip: top, knee, ankle, heel: Math.max(tilt, kneel * 0.85) }
  })
  return { dir, lean: lean * dir, hip, core, neck: at(spine + 8, 12), chest: at(spine * 0.55), arms, legs }
}
export type ColossusPose = ReturnType<typeof colossusPose>
