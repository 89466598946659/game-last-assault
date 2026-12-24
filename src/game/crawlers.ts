import { gravity } from './constants'
import { SOLID, type Platform } from './layout'
import { infectedSpec, larvaSpec, type Guard } from './units'

// 贴地移动的变异体：幼体、裂殖体和感染者共用的爬行、扑击规则。第六、七关使用。
export type Walker = { x: number; y: number; vy: number; travel: number }
type Prey = { x: number; y: number; active: boolean }
export type Ground = {
  platforms: readonly Platform[]
  // 该处是否为需要跳过的坑。
  gap(x: number, y: number): boolean
}
const pounceSpeed = 150

export const newLarva = (x: number, y: number, face: number) => ({ x, y, vy: 0, travel: 0, face, life: 1, coil: 0, rest: 0.5, leap: false })
export type Larva = ReturnType<typeof newLarva>

// from 到 to 之间最高的落脚面。
export function footing(platforms: readonly Platform[], x: number, from: number, to: number) {
  let best: number | undefined
  for (const p of platforms)
    if (p.y >= from && p.y <= to && x >= p.x && x <= p.x + p.w && (best === undefined || p.y < best)) best = p.y
  return best
}
// 遇台阶和坑起跳，走出边缘就下落。
export function crawl(u: Walker, dx: number, dt: number, { platforms, gap }: Ground) {
  const dir = Math.sign(dx)
  const grounded = !u.vy && footing(platforms, u.x, u.y, u.y) !== undefined
  const step = (x: number) => platforms.some(p => p.type === SOLID && p.y < u.y - 1 && x > p.x && x < p.x + p.w)
  if (grounded && dir && (step(u.x + dir * 20) || gap(u.x + dir * 8, u.y))) u.vy = -310
  if (!step(u.x + dx)) {
    u.x += dx
    u.travel += Math.abs(dx) / 4
  }
  if (grounded && !u.vy && footing(platforms, u.x, u.y, u.y) !== undefined) return
  const from = u.y
  u.vy += gravity * dt
  u.y += u.vy * dt
  const floor = u.vy > 0 ? footing(platforms, u.x, from, u.y) : undefined
  if (floor === undefined) return
  u.y = floor
  u.vy = 0
}
// 幼体：贴地快爬，近身后缩身起跳扑脸。
export function prowl(l: Larva, target: Prey, dt: number, ground: Ground) {
  const dx = target.x - l.x
  if (l.coil > 0) {
    l.coil -= dt
    if (l.coil > 0) return
    l.vy = -215
    l.leap = true
  }
  const grounded = !l.vy && footing(ground.platforms, l.x, l.y, l.y) !== undefined
  if (grounded) {
    l.leap = false
    l.rest -= dt
    if (dx * l.face < -30) l.face = Math.sign(dx)
    if (l.rest <= 0 && target.active && dx * l.face > 0 && Math.abs(dx) < larvaSpec.pounce && Math.abs(target.y - l.y) < 40) {
      l.coil = 0.28
      l.rest = 1.2
      return
    }
  }
  crawl(l, l.face * (l.leap ? pounceSpeed : larvaSpec.speed) * dt, dt, ground)
}
// 感染者：靠近后压低身体，随即前扑。
export function lunge(e: Guard, target: Prey, dt: number, ground: Ground) {
  const dx = target.x - e.x
  if (e.coil > 0) {
    e.coil -= dt
    if (e.coil <= 0) e.vy = -185
    return
  }
  if (!e.vy) {
    if (e.rest > 0) {
      e.rest -= dt
      return
    }
    if (dx * e.runDir < -34) e.runDir = e.face = Math.sign(dx)
    if (target.active && dx * e.runDir > 8 && Math.abs(dx) < infectedSpec.reach && Math.abs(target.y - e.y) < 34) {
      e.coil = infectedSpec.coil
      return
    }
  }
  const air = Boolean(e.vy)
  crawl(e, e.runDir * (air ? infectedSpec.leapSpeed : e.speed) * dt, dt, ground)
  if (air && !e.vy) e.rest = infectedSpec.rest
}
