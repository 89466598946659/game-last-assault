import { W, clamp01, groundY, smooth } from '../../game/constants'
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
// 砸地、车落地和跃砸的伤害上沿（画面纵坐标），站在医院门口的高台上同样会被砸中。
export const slamTop = 150
// 身体各部分的接触半径，比画面略小，擦边不算。跃起时靴子离地，可以从脚下穿过。
export const touch = { leg: 6, belly: 9, chest: 13 }
// 玩家离墙不到 room、离巨像不到 reach 时算被逼到墙边，此时改用跃砸，留出从脚下冲过去的机会。
export const corner = { room: 80, reach: 125 }
export const leapTop = 100
// 各阶段的动作快慢。
export const tempo = [1, 1.1, 1.18] as const
export const coreSize = 17

// 换招时从上一姿势过渡的时长，以及转身的时长。
const blendTime = 0.24
export const turnTime = 0.26
// 迈步中途的惯性，1 为匀速。走走停停时会显得一顿一顿。
const cruise = 0.7
const armSwing = 23

// 与位置无关的姿势分量，换招时逐项过渡。
type Rig = {
  crouch: number
  lean: number
  // 脊柱向前弯的幅度，头顶处的前移像素。
  bend: number
  // 肩膀随手臂前后转动的幅度。
  twist: number
  // 手的位置：相对肩膀的前伸与下垂，顺序为左臂、右臂。
  hands: [number, number][]
  // 靴子的转角，正为踮脚、负为勾脚。
  roll: [number, number]
}
export type Colossus = {
  dir: number
  // 转身的剩余进度，1 到 0，前一半仍朝着旧方向。
  turn: number
  move: Move
  age: number
  // 两只脚的落点，walk 时 swing 那只正从 from 迈向 to。
  feet: [number, number]
  swing: number
  from: number
  to: number
  // 这一步是否从站定起步、走完是否站定。
  starts: boolean
  stops: boolean
  carry?: Rig
  // 跃砸的起点和锁定的落点。
  origin: number
  lockX?: number
}
export const colossus = (x: number): Colossus => ({
  dir: -1,
  turn: 0,
  move: 'walk',
  age: 0,
  feet: [x - stance / 2, x + stance / 2],
  swing: 0,
  from: x - stance / 2,
  to: x - stance / 2,
  starts: true,
  stops: true,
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

// 身体重心在一步中的进度：起步和收步时缓，连续迈步时不停顿。
function advance(b: Colossus, t: number) {
  const a = b.starts ? 0 : cruise
  const z = b.stops ? 0 : cruise
  return (t ** 3 - 2 * t * t + t) * a + (3 - 2 * t) * t * t + (t ** 3 - t * t) * z
}
// 靴子绕脚掌或脚跟转动时，脚踝相对落点的位置。
const ball = 12
const heelBack = 7
function ankleOf(roll: number): Point {
  const pivot = roll > 0 ? ball : -heelBack
  const sin = Math.sin(roll)
  const cos = Math.cos(roll)
  return { x: pivot - pivot * cos + ankleHeight * sin, y: -pivot * sin - ankleHeight * cos }
}

function rig(b: Colossus, time: number): Rig {
  const { age } = b
  const breath = Math.sin(time * 2.1)
  const r: Rig = { crouch: breath * 1.2, lean: 0.05, bend: breath * 0.9, twist: 0, hands: [[12, 64], [4, 65]], roll: [0, 0] }
  const { hands } = r
  const lerpHand = (i: number, to: [number, number], t: number) => {
    hands[i] = [mix(hands[i][0], to[0], t), mix(hands[i][1], to[1], t)]
  }
  if (b.move === 'walk') {
    const t = clamp01(age / stepTime)
    const s = b.swing
    // 手臂与同侧的腿反向摆动，落脚时摆到两端，比腿略慢一拍。
    const swing = Math.cos(Math.PI * t - 0.35)
    for (const i of [0, 1]) {
      const reach = i === s ? swing : -swing
      hands[i][0] += reach * armSwing
      hands[i][1] -= Math.max(0, reach) * 9 + Math.max(0, -reach) * 4
    }
    r.twist = (s ? -swing : swing) * 4
    // 落脚后身体下沉，换腿时升到最高；胸口和头比胯晚一拍。
    r.crouch += -2.5 + 4 * Math.cos(2 * Math.PI * (t - 0.13))
    r.lean += 0.05 + 0.025 * Math.cos(2 * Math.PI * (t - 0.2))
    r.bend += 2.6 * Math.cos(2 * Math.PI * (t - 0.3))
    // 后脚先踮起再离地，落地时脚跟先着地。
    r.roll[s] = b.starts && t < 0.3 ? 0.55 * ramp(t, 0, 0.3) : t < 0.3 ? mix(0.32, 0.62, ramp(t, 0, 0.3)) : mix(0.62, -0.26, ramp(t, 0.3, 0.88))
    if (b.stops) r.roll[s] *= 1 - ramp(t, 0.88, 1)
    r.roll[1 - s] = (b.starts ? 0 : -0.26 * (1 - ramp(t, 0, 0.16))) + (b.stops ? 0 : 0.32 * ramp(t, 0.66, 1))
  } else if (b.move === 'throw') {
    const { hit, end } = moves.throw
    const up = ramp(age, 0, 0.5)
    const out = ramp(age, hit - 0.16, hit + 0.04)
    const rest = ramp(age, hit + 0.15, end)
    lerpHand(1, [-4, -47], up)
    lerpHand(1, [62, -10], out)
    lerpHand(1, [4, 65], rest)
    lerpHand(0, [34, 44], up * (1 - out))
    lerpHand(0, [-20, 58], out * (1 - rest))
    r.lean += -0.16 * up + 0.36 * out - 0.2 * rest
    r.bend += -6 * up + 14 * ramp(age, hit - 0.1, hit + 0.12) - 8 * rest
    r.twist = 4 * up - 9 * out + 5 * rest
  } else if (b.move === 'sweep') {
    const { hit, end } = moves.sweep
    const back = ramp(age, 0, 0.5)
    const out = clamp01((age - hit) / sweepTime)
    const rest = ramp(age, hit + sweepTime + 0.1, end)
    r.crouch += 26 * back * (1 - rest)
    r.lean += 0.32 * back * (1 - rest)
    r.bend += -4 * back + 9 * out - 5 * rest
    r.twist = -6 * back + 12 * out - 6 * rest
    lerpHand(0, [-46, 30], back)
    lerpHand(0, [74, 40], out)
    lerpHand(0, [12, 64], rest)
    lerpHand(1, [26, 50], back * (1 - out))
    lerpHand(1, [-18, 56], out * (1 - rest))
  } else if (b.move === 'slam') {
    const { hit, end } = moves.slam
    const up = ramp(age, 0, 0.55)
    const down = clamp01((age - hit + 0.14) / 0.14) ** 2
    const rest = ramp(age, hit + 0.3, end)
    for (const i of [0, 1]) {
      lerpHand(i, [i ? 22 : 10, -50], up)
      lerpHand(i, [42, 58], down)
      lerpHand(i, [i ? 4 : 12, i ? 65 : 64], rest)
    }
    r.crouch += -3 * up + 33 * down * (1 - rest) + 3 * rest
    r.lean += -0.14 * up + 0.5 * down - 0.36 * rest
    r.bend += -7 * up + 15 * ramp(age, hit - 0.1, hit + 0.1) - 8 * rest
  } else {
    const { hit, end } = moves.leap
    const coil = ramp(age, 0, 0.6) * (1 - ramp(age, leapStart, leapStart + 0.12))
    const land = age >= hit ? 1 - ramp(age, hit + 0.15, end) : 0
    const air = age > leapStart && age < hit
    for (const i of [0, 1]) {
      lerpHand(i, [i ? -30 : -22, 50], coil)
      lerpHand(i, [i ? -34 : 34, -44], ramp(age, 0.5, leapStart + 0.2))
      lerpHand(i, [i ? -22 : 30, 58], age >= hit - 0.12 ? ramp(age, hit - 0.12, hit) : 0)
      // 收势时双手回到身侧。
      lerpHand(i, [i ? 4 : 12, i ? 65 : 64], ramp(age, hit + 0.2, end))
      r.roll[i] = 0.5 * ramp(age, leapStart - 0.08, leapStart + 0.1) * (1 - ramp(age, hit - 0.25, hit))
    }
    r.crouch += 26 * coil + 28 * land + (air ? 8 : 0)
    r.lean += 0.2 * coil + 0.12 * land
    r.bend += 5 * coil + 7 * land - (air ? 4 * Math.sin((Math.PI * (age - leapStart)) / (hit - leapStart)) : 0)
  }
  // 从上一个动作的姿势过渡过来，手脚不会瞬移。
  const k = ramp(age, 0, blendTime)
  if (!b.carry || k >= 1) return r
  const { carry } = b
  return {
    crouch: mix(carry.crouch, r.crouch, k),
    lean: mix(carry.lean, r.lean, k),
    bend: mix(carry.bend, r.bend, k),
    twist: mix(carry.twist, r.twist, k),
    hands: r.hands.map(([x, y], i): [number, number] => [mix(carry.hands[i][0], x, k), mix(carry.hands[i][1], y, k)]),
    roll: [mix(carry.roll[0], r.roll[0], k), mix(carry.roll[1], r.roll[1], k)],
  }
}
// 换动作前记下当前姿势。
export function settle(b: Colossus, time: number) {
  b.carry = rig(b, time)
}
// 转向 dir，转身期间身体先收窄再展开。
export function face(b: Colossus, dir: number) {
  if (dir === b.dir) return
  b.dir = dir
  b.turn = 1 - b.turn
}
// 脊柱在 rise 高处的前移，越靠上弯得越多。
export const spineBend = (bend: number, rise: number) => bend * (Math.max(0, rise) / 84) ** 2

export function colossusPose(b: Colossus, time: number, finale = 0) {
  const { age } = b
  const feet = b.feet.map(x => ({ x, y: groundY })) as [Point, Point]
  const { hands, roll, bend, twist, ...body } = rig(b, time)
  let { crouch, lean } = body
  let middle = centerX(b)
  // 朝向的连续值，转身时从一侧经过 0 到另一侧。
  const turned = b.dir * Math.cos(Math.PI * b.turn)
  const dir = Math.abs(turned) < 0.05 ? Math.sign(turned || b.dir) * 0.05 : turned
  if (b.move === 'walk') {
    const t = clamp01(age / stepTime)
    const s = feet[b.swing]
    const at = clamp01((t - 0.06) / 0.88)
    s.x = mix(b.from, b.to, mix(at, smooth(at), 0.8))
    s.y -= Math.sin(Math.PI * at ** 0.85) * stepLift
    middle = (b.from + b.feet[1 - b.swing]) / 2 + ((b.to - b.from) / 2) * advance(b, t)
  } else if (b.move === 'leap') {
    const t = clamp01((age - leapStart) / (moves.leap.hit - leapStart))
    const shift = ((b.lockX ?? b.origin) - b.origin) * t
    for (const foot of feet) {
      foot.x += shift
      foot.y -= Math.sin(Math.PI * t) * leapHeight
    }
    middle += shift
  }
  // 倒下：先跪地，再向前扑倒。
  const fall = smooth(clamp01((finale - 0.9) / 1.3))
  const kneel = smooth(clamp01(finale / 0.9))
  crouch += kneel * 20 + fall * 26
  lean += fall * 1.25

  const hip = { x: middle, y: (feet[0].y + feet[1].y) / 2 - hipHeight + crouch }
  if (b.move === 'walk') hip.y = groundY - hipHeight + crouch
  const at = (rise: number, forward = 0): Point => {
    const out = forward + spineBend(bend, rise)
    return {
      x: hip.x + dir * (Math.sin(lean) * rise + Math.cos(lean) * out),
      y: hip.y - Math.cos(lean) * rise + Math.sin(lean) * out,
    }
  }
  const core = at(coreRise, coreForward)
  const arms = [0, 1].map(i => {
    const shoulder = at(spine - i * 2, i ? 16 - twist : twist - 21)
    const hand = { x: shoulder.x + dir * hands[i][0], y: Math.min(groundY - 6, shoulder.y + hands[i][1]) }
    const [elbow, end] = joint(shoulder, hand, upperArm, forearm, dir)
    return { shoulder, elbow, hand: end }
  })
  const legs = feet.map((foot, i) => {
    const top = { x: hip.x + (i ? 7 : -7), y: hip.y }
    const rest = ankleOf(roll[i])
    const [knee, ankle] = joint(top, { x: foot.x + dir * rest.x, y: foot.y + rest.y }, thigh, shin, -dir)
    const sunk = knee.y - (groundY - kneeRest)
    // 离地时脚跟随小腿放平而抬起，着地时靴底贴平。
    const lift = clamp01((groundY - foot.y) / 10)
    const tilt = Math.max(roll[i], clamp01(Math.abs(Math.atan2(ankle.x - knee.x, ankle.y - knee.y)) - 0.7) * lift)
    if (sunk <= 0) return { hip: top, knee, ankle, heel: roll[i] < 0 ? roll[i] : tilt, kneeling: false }
    // 蹲得更低时改为跪姿：膝盖抵地，大腿和小腿保持原长，小腿向后放平，脚跟抬起。
    const kneel = smooth(clamp01(sunk / 10))
    knee.y = groundY - kneeRest
    knee.x = top.x + dir * Math.sqrt(Math.max(0, thigh ** 2 - (knee.y - top.y) ** 2))
    ankle.y = Math.min(ankle.y, groundY - ankleHeight - kneel * 5)
    ankle.x = knee.x - dir * Math.sqrt(Math.max(0, shin ** 2 - (knee.y - ankle.y) ** 2))
    return { hip: top, knee, ankle, heel: Math.max(tilt, kneel * 0.85), kneeling: kneel > 0.35 }
  })
  return { dir, lean, bend, hip, core, neck: at(spine + 8, 12), chest: at(spine * 0.55), arms, legs }
}
export type ColossusPose = ReturnType<typeof colossusPose>
