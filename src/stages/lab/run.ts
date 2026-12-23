import * as sfx from '../../audio'
import { H, W, duoLeadX, gravity, leadX, maxScroll, noWater } from '../../game/constants'
import { SOLID } from '../../game/layout'
import type { Player } from '../../game/player'
import { tetheredEnd } from '../../game/route'
import { Run, leapSpeed, type Bullet } from '../../game/run'
import {
  GuardKind, bossBarHp, bossGun, drone, guard, infected, infectedSpec, larvaSpec, sacLife, splitterSpec, tentacleLife,
  turret, wardenSpec, type Guard,
} from '../../game/units'
import { Gun, Supply } from '../../game/weapons'
import { muzzle } from '../../render/actors'
import { openingNotice } from '../../story'
import {
  floodHeight, floodLevel, floodTime, floorY, gapeTime, hatchEvery, hatchPulse, heartAt, heartRadius, hullX,
  inhaleTime, inhaling, lashTime, lashing, maw, maxLarvae, nestWidth, nestX, regrowTime, sacRadius, sacSpots, shiftTime,
  sporeTime, suction, sweepTime, sweepTip, sweeping, tentacle, type Act, type Move,
} from './brood'
import {
  chargeTime, deckAt, deckGap, deckHints, drones, drops, duoSinkLine, fluidDelay, fluidLag, fluidRecede,
  fluidSpeed, gates, guards, hallEnd, hallHints, hallY, legs, liftCamY, liftX, lowBeam, pools, raids, rideLength,
  rideSpeed, rideTime, routeLength, shaftEnd, sinkLine, splitters, sweeperBase, sweepers, terrain, turrets, vatReach, vats, viewBottom,
  wardens, waves, wellX, wellY, type Arrival, type Gate,
} from './layout'

type Walker = { x: number; y: number; vy: number; travel: number }
export type Beam = { x1: number; y1: number; x2: number; y2: number; power: number; live: boolean }
type Leg = 'shaft' | 'hall' | 'well' | 'lift' | 'nest'
const legOrder: readonly Leg[] = ['shaft', 'hall', 'well', 'lift', 'nest']

// 下移和上移时镜头的速度上限。下移须高于落下一层的速度（约 325）。
const sinkScroll = 480
const climbLine = 176
const duoClimbLine = 120
const raidWarning = 1
const pounceSpeed = 150
const sporeRadius = 7
const nestArrival = 4
const routines: readonly (readonly Move[])[] = [
  ['lash', 'sweep'],
  ['inhale', 'lash', 'inhale', 'spores', 'sweep'],
  ['lash', 'spores', 'lash', 'sweep'],
]
const moveGap = [1.4, 1.2, 1.1]
const moveEnd: Record<Move, number> = {
  rest: Infinity, lash: lashTime.end, sweep: sweepTime.rest, inhale: inhaleTime.close, spores: sporeTime.end,
}

// 定时激光在某一刻的状态：熄灭段末尾先充能，power 由 0 升到 1，随后亮起伤人。
export function gateBeam(g: Gate, time: number): Beam {
  const t = (time + g.phase) % (g.on + g.off)
  const charge = (t - g.off + chargeTime) / chargeTime
  return { ...g, power: Math.max(0, Math.min(1, charge)), live: t >= g.off }
}
export function sweeperBeam(s: (typeof sweepers)[number], time: number): Beam {
  const x = s.from + ((s.to - s.from) * (1 - Math.cos((time / s.period) * Math.PI * 2))) / 2
  return { x1: x, x2: x, y1: s.y - lowBeam, y2: s.y - sweeperBase, power: 1, live: true }
}
// 第六关：升降井向下、走廊向右、排液井向上、货梯下降，最后是固定的巨型母巢。
export class LabRun extends Run {
  leg: Leg = 'shaft'
  wardens = wardens.map(([x, y]) => newWarden(x, y))
  larvae: ReturnType<typeof newLarva>[] = []
  splitters = splitters.map(([x, y]) => newSplitter(x, y))
  // age 小于 0 为完好，超过 hatch 后破裂。
  vats = vats.map(([x, y]) => ({ x, y, age: -1 }))
  fluidY = hallY + 90
  private fluidWait = fluidDelay
  incoming?: { dir: number; infected: boolean }
  private raidWait = 3
  private raidCount = 0
  // 货梯已运行的时间，未启动时为 0。
  ride = 0
  private wave = 0
  private deepest = 0
  private readonly hinted = new Set<number>()

  // ───── 母巢 ─────
  act: Act = { move: 'rest', age: 0, lock: { x: nestX - 80, y: floorY } }
  private routine = 0
  // 切换阶段的剩余时间，其间不受伤害。
  shift = 0
  // 进入当前阶段的时间。
  phaseAge = 0
  sacs = sacSpots.map((p, i) => ({ ...p, life: sacLife, hit: 0, wait: hatchEvery + i * 1.1, grow: 1 }))
  // 肋骨张开的剩余时间。
  gape = 0
  flood = 0
  spores: { x: number; y: number; vx: number; vy: number; age: number }[] = []

  private sporeRest = 0

  protected readonly waterline = noWater
  protected readonly bulletFloor = 268

  constructor(duo: boolean) {
    super(6, duo, openingNotice(6), duo ? bossBarHp.brood.duo : bossBarHp.brood.solo)
    this.guns = [0, 1].map(() => ({ ...bossGun(), life: tentacleLife }))
    this.platforms = terrain.map(p => ({ ...p }))
    this.enemies = guards.map(([x, y, post], i) => ({ ...guard(x, y, 1 + (i % 3) * 0.35, 0, post), look: 2 }))
    this.turrets = turrets.map(([x, y]) => ({ ...turret(x, y), wait: 1.2 }))
    this.drones = drones.map(([x, y]) => drone(x, y))
    this.items = drops.map(([x, y, gun]) => ({ x, y, gun, taken: false }))
    this.camY = this.players[0].y - (duo ? duoSinkLine : sinkLine)
    this.bossWait = 1.4
  }

  get progress() {
    const [a, b, c] = legs
    const done = { shaft: this.camY, hall: a + this.cam, well: a + b + shaftEnd - this.camY, lift: a + b + c + this.cam - wellX + this.ride * rideSpeed, nest: routeLength }
    return Math.max(0, Math.min(1, done[this.leg] / routeLength))
  }
  get inFort() {
    return this.leg === 'nest'
  }
  // 母巢随井底从下方升入画面，返回还差多少像素。
  get nestOffset() {
    return Math.max(0, rideLength - this.ride * rideSpeed)
  }
  protected get rightEdge() {
    if (this.leg === 'shaft') return W - 10
    if (this.leg === 'hall' || this.leg === 'well') return wellX + W - 10
    if (this.leg === 'nest') return nestX - 4
    // 母巢升上来之前把人推离右侧。
    const left = rideTime - this.ride
    return liftX + W - 10 - Math.min(1, Math.max(0, (nestArrival + 2 - left) / 2)) * (nestWidth - 6)
  }
  private get camEnd() {
    return this.leg === 'hall' ? hallEnd : liftX
  }
  private get horizontal() {
    return this.leg === 'hall' || (this.leg === 'lift' && this.cam < liftX)
  }
  private visible(x: number, y: number, margin = 0) {
    return x > this.cam - margin && x < this.cam + W + margin && y > this.camY + 20 - margin && y < this.camY + viewBottom + margin
  }
  protected engages(e: { x: number; y: number; runDir?: number }) {
    if (e.runDir) return true
    // 升降井里只有同层和相邻一层的守军开火，不会被几层敌人同时夹击。
    if (this.leg === 'shaft' && !this.players.some(p => p.active && Math.abs(p.y - e.y) < deckGap * 1.4)) return false
    return e.y >= this.camY + 44 && e.y <= this.camY + viewBottom
  }
  // 楼板和井口的地板不能下穿。
  protected canDrop(player: Player) {
    return this.leg !== 'shaft' && player.floor !== wellY
  }

  // ───── 镜头与分段 ─────
  protected leash(player: Player) {
    if (!this.horizontal) return Infinity
    const limit = tetheredEnd(this.cam, this.camEnd, this.mate(player))
    return limit < this.camEnd ? limit + duoLeadX : Infinity
  }
  protected advance(dt: number) {
    const active = this.players.filter(p => p.active)
    if (this.leg === 'shaft') this.descend(active, dt)
    else if (this.horizontal) this.scroll(active, dt)
    else if (this.leg === 'well') this.climb(active, dt)
    this.advanceLeg(active)
    this.lose()
    this.updateBeams(dt)
    this.updateVats(dt)
    this.updateWardens(dt)
    this.updateLarvae(dt)
    this.updateSplitters(dt)
    if (this.leg === 'hall') this.raid(dt)
    if (this.leg === 'well') this.rise(dt)
    if (this.leg === 'lift' && this.cam >= liftX) this.descendLift(dt)
    // 走远或阵亡的增援不再保留。
    this.enemies = this.enemies.filter(e => !e.runDir || (e.life > 0 && this.leg !== 'nest' && this.visible(e.x, e.y, 60)))
  }
  private descend(active: Player[], dt: number) {
    for (const p of active) {
      const line = this.mate(p) ? duoSinkLine : sinkLine
      this.camY = Math.max(this.camY, Math.min(shaftEnd, p.y - line, this.camY + sinkScroll * dt))
      if (!p.floor) continue
      const deck = Math.round((p.floor - deckAt(0)) / deckGap)
      if (deck <= this.deepest) continue
      this.deepest = deck
      const hint = deckHints.get(deck)
      if (hint) this.notify(hint, 1.8)
    }
  }
  // 与横版关一致：子弹随镜头平移，斜射在画面上保持 40 度。
  private scroll(active: Player[], dt: number) {
    if (!active.length) return
    const lead = active.reduce((a, b) => (b.x > a.x ? b : a))
    const mate = this.mate(lead)
    const goal = Math.min(tetheredEnd(this.cam, this.camEnd, mate), lead.x - (mate ? duoLeadX : leadX))
    const move = Math.max(0, Math.min(goal - this.cam, maxScroll * dt))
    this.cam += move
    for (const b of this.bullets)
      if (!b.enemy) {
        b.x += move
        b.ox += move
      }
  }
  private climb(active: Player[], dt: number) {
    let goal = this.camY
    if (active.some(p => p.floor === wellY)) goal = liftCamY
    else
      for (const p of active)
        if (p.vy < 0) goal = Math.min(goal, Math.max(liftCamY, p.y - (this.mate(p) ? duoClimbLine : climbLine)))
    this.camY = Math.max(goal, this.camY - maxScroll * dt)
  }
  private advanceLeg(active: Player[]) {
    if (this.leg === 'shaft' && this.camY >= shaftEnd && active.some(p => p.floor === hallY)) {
      this.leg = 'hall'
      this.notify('培养舱走廊 · 一路向右', 1.8)
    } else if (this.leg === 'hall' && this.cam >= hallEnd) {
      this.leg = 'well'
      this.notify('培养液上涨 · 快往上跳', 2.2)
      sfx.alarm()
    } else if (this.leg === 'well' && this.camY <= liftCamY && active.some(p => p.floor === wellY)) {
      this.leg = 'lift'
      this.notify('登上货梯 · 向右', 1.8)
    } else if (this.leg === 'lift' && this.ride >= rideTime) {
      this.leg = 'nest'
      this.notify('打破三枚卵囊 · 让心脏露出来', 2.2)
      sfx.howl()
    }
  }
  // 被镜头甩下、掉进池子或被培养液淹没，不受复活保护。
  private lose() {
    for (const p of this.players) {
      if (!p.active) continue
      const above = this.leg === 'shaft' && p.y < this.camY + 4
      const below = this.leg === 'well' && p.y > this.camY + H + 12
      const pool = this.leg === 'hall' && p.y > hallY + 26
      const drowned = this.leg === 'well' && p.y > this.fluidY + 6
      if (!above && !below && !pool && !drowned) continue
      p.protection = 0
      this.damage(p)
      if (pool || drowned) sfx.land(true)
      if (drowned || below) this.fluidY += fluidRecede
    }
  }
  protected redeploy(player: Player) {
    // 优先原地下方的落脚点，否则取画面内最近的一处，并避开液面。
    const dry = Math.min(this.camY + H - 12, this.leg === 'well' ? this.fluidY - 40 : Infinity, this.floodY - 1)
    const left = this.cam + 16
    const right = Math.min(this.cam + W - 16, this.rightEdge)
    const spots = this.platforms
      .filter(p => p.y >= this.camY + 66 && p.y <= dry && p.x < right && p.x + p.w > left)
      .map(p => {
        const inset = Math.min(20, p.w / 2)
        let x = Math.max(left, p.x + inset, Math.min(right, p.x + p.w - inset, player.x))
        // 落点正对竖向激光栅时让到左侧，左侧放不下就让到右侧。
        const gate = gates.find(g => g.x1 === g.x2 && g.y1 < p.y && g.y2 > p.y - 46 && Math.abs(g.x1 - x) < 26)
        if (gate) x = gate.x1 - 28 >= Math.max(left, p.x + 6) ? gate.x1 - 28 : gate.x1 + 28
        return { x, y: p.y, cost: Math.abs(x - player.x) * 2 + Math.abs(p.y - player.y) + (p.y < player.y - 2 ? 30 : 0) }
      })
      // 实地台阶旁的地面会被台阶挡住，取最高的一层。
      .filter(s => !this.platforms.some(p => p.type === SOLID && p.y < s.y && s.x > p.x - 6 && s.x < p.x + p.w + 6))
    if (spots.length) {
      const spot = spots.reduce((a, b) => (b.cost < a.cost ? b : a))
      player.x = spot.x
      player.y = spot.y
    }
    super.redeploy(player)
  }

  // ───── 培养液 ─────
  private rise(dt: number) {
    if ((this.fluidWait -= dt) > 0) return
    this.fluidY = Math.max(wellY + 60, Math.min(this.fluidY - fluidSpeed * dt, this.camY + H + fluidLag))
  }
  // 首领战中液面的高度，没有漫上来时低于地面。
  get floodY() {
    const level = this.leg === 'nest' ? floodLevel(this.flood) : 0
    return level ? floorY - level : Infinity
  }

  // ───── 激光 ─────
  // 当前画面内的全部激光，绘制与伤害共用。
  beams(): Beam[] {
    const near = ({ x1, x2, y1, y2 }: { x1: number; x2: number; y1: number; y2: number }) =>
      x2 > this.cam - 10 && x1 < this.cam + W + 10 && y2 > this.camY - 10 && y1 < this.camY + H + 10
    if (this.leg !== 'shaft' && this.leg !== 'hall') return []
    return [...gates.map(g => gateBeam(g, this.time)), ...sweepers.map(s => sweeperBeam(s, this.time))].filter(near)
  }
  private updateBeams(dt: number) {
    if (this.leg === 'shaft' || this.leg === 'hall')
      for (const g of gates) {
        if (!this.visible((g.x1 + g.x2) / 2, g.y2, 0)) continue
        const cycle = g.on + g.off
        const t = (this.time + g.phase) % cycle
        if (t >= g.off - chargeTime && t - dt < g.off - chargeTime) sfx.charge()
        if (t >= g.off && t - dt < g.off) sfx.beam()
      }
    for (const b of this.beams()) {
      if (!b.live) continue
      for (const p of this.players) {
        const top = p.y - (p.low ? 11 : 32)
        if (p.x + 5 > b.x1 && p.x - 5 < b.x2 && p.y - 1 > b.y1 && top < b.y2) this.damage(p)
      }
    }
  }

  // ───── 培养舱与增援 ─────
  private updateVats(dt: number) {
    if (this.leg !== 'hall' && this.leg !== 'well') return
    for (const v of this.vats) {
      if (v.age >= larvaSpec.hatch || !this.visible(v.x, v.y, 10)) continue
      if (v.age < 0) {
        if (!this.players.some(p => p.active && Math.abs(p.x - v.x) < vatReach)) continue
        v.age = 0
        sfx.crack()
      }
      v.age += dt
      if (v.age < larvaSpec.hatch) continue
      this.breakVat(v)
      const larva = newLarva(v.x, v.y - 26, Math.sign(this.target(v.x).x - v.x) || -1)
      larva.vy = -150
      this.larvae.push(larva)
    }
  }
  private breakVat(v: { x: number; y: number; age: number }) {
    v.age = larvaSpec.hatch
    for (const dy of [18, 32, 44]) this.debris(v.x, v.y - dy, 'ice')
    sfx.shatter()
  }
  private raid(dt: number) {
    if (this.cam < raids.from || this.cam > raids.until || this.enemies.filter(e => e.runDir).length >= raids.limit) return
    this.raidWait -= dt
    if (this.raidWait > raidWarning) return
    this.incoming ??= { dir: this.raidCount % 3 === 2 ? 1 : -1, infected: this.raidCount % 2 === 1 }
    if (this.raidWait > 0) return
    const { dir, infected: sick } = this.incoming
    const x = this.cam + (dir > 0 ? -20 : W + 20)
    const y = this.ground(x)
    this.enemies.push(sick ? infected(x, y, dir, false, 2 + ((this.raidCount >> 1) % 2)) : { ...guard(x, y, 1.5, dir), look: 2 })
    this.raidCount++
    this.incoming = undefined
    this.raidWait = raids.interval
  }
  // 走廊路面的高度，池子处低于地面。
  private ground(x: number) {
    let y = pools.some(([left, w]) => x > left && x < left + w) ? hallY + 90 : hallY
    if (this.leg !== 'hall') return y
    for (const p of this.platforms) if (p.type === SOLID && x >= p.x && x <= p.x + p.w) y = Math.min(y, p.y)
    return y
  }
  private footing(x: number, from: number, to: number) {
    let best: number | undefined
    for (const p of this.platforms)
      if (p.y >= from && p.y <= to && x >= p.x && x <= p.x + p.w && (best === undefined || p.y < best)) best = p.y
    return best
  }
  // 贴地移动：遇台阶和池子起跳，走出边缘就下落。
  private crawl(u: Walker, dx: number, dt: number) {
    const dir = Math.sign(dx)
    const grounded = !u.vy && this.footing(u.x, u.y, u.y) !== undefined
    const step = (x: number) => this.platforms.some(p => p.type === SOLID && p.y < u.y - 1 && x > p.x && x < p.x + p.w)
    if (grounded && dir && (step(u.x + dir * 20) || pools.some(([x, w]) => u.y === hallY && u.x + dir * 8 > x && u.x + dir * 8 < x + w)))
      u.vy = -310
    if (!step(u.x + dx)) {
      u.x += dx
      u.travel += Math.abs(dx) / 4
    }
    if (grounded && !u.vy && this.footing(u.x, u.y, u.y) !== undefined) return
    const from = u.y
    u.vy += gravity * dt
    u.y += u.vy * dt
    const floor = u.vy > 0 ? this.footing(u.x, from, u.y) : undefined
    if (floor === undefined) return
    u.y = floor
    u.vy = 0
  }
  protected charge(e: Guard, dt: number) {
    if (e.kind === GuardKind.infected) {
      this.lunge(e, dt)
      return
    }
    if (this.leg !== 'hall') {
      this.pursue(e, dt)
      return
    }
    if ((this.target(e.x).x - e.x) * e.runDir < 90) e.wait = Infinity
    if (e.wait <= 0.5 && !e.vy) return
    this.crawl(e, e.runDir * 108 * dt, dt)
  }
  // 感染的研究员：靠近后压低身体，随即前扑。
  private lunge(e: Guard, dt: number) {
    const target = this.target(e.x)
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
    this.crawl(e, e.runDir * (air ? infectedSpec.leapSpeed : e.speed) * dt, dt)
    if (air && !e.vy) e.rest = infectedSpec.rest
  }

  // ───── 盾卫、幼体、裂殖体 ─────
  private updateWardens(dt: number) {
    this.wardens = this.wardens.filter(w => w.life > 0)
    for (const w of this.wardens) {
      w.hit -= dt
      w.kick = Math.max(0, w.kick - dt * 10)
      w.moving = false
      if (!this.visible(w.x, w.y, 0) && !w.vy) continue
      const target = this.target(w.x)
      const dx = target.x - w.x
      if (w.vy) {
        this.crawl(w, w.face * 60 * dt, dt)
        continue
      }
      if (w.lower > 0) {
        const before = w.lower
        w.lower -= dt
        const at = wardenSpec.lower - wardenSpec.shot
        if (before > at && w.lower <= at) {
          w.kick = 1
          const gun = muzzle(w.x, w.y, w.face, 0, wardenPose(w, this.time))
          this.shoot(gun.x, gun.y, Math.atan2(target.aimY - gun.y, target.x - gun.x), 112, true)
          sfx.enemyShot()
        }
        continue
      }
      // 玩家绕到身后时，过一会儿才转身。
      w.turn = dx * w.face < 0 ? w.turn + dt : 0
      if (w.turn > 0.7) {
        w.face = -w.face
        w.turn = 0
      }
      w.wait -= dt
      if (w.wait <= 0 && target.active && dx * w.face > 0) {
        w.wait = wardenSpec.reload
        w.lower = wardenSpec.lower
        continue
      }
      const step = w.face * wardenSpec.speed * dt
      // 不离开脚下的平台。
      if (Math.abs(dx) > 54 && this.footing(w.x + w.face * 14, w.y, w.y) !== undefined) {
        w.moving = true
        w.x += step
        w.travel += Math.abs(step) / 4
      }
    }
  }
  private updateLarvae(dt: number) {
    this.larvae = this.larvae.filter(l => l.life > 0 && this.visible(l.x, l.y, 90) && l.y < this.floodY + 14 && !(this.leg === 'hall' && l.y > hallY + 30))
    for (const l of this.larvae) {
      const target = this.target(l.x)
      const dx = target.x - l.x
      if (l.coil > 0) {
        l.coil -= dt
        if (l.coil > 0) continue
        l.vy = -215
        l.leap = true
      }
      const grounded = !l.vy && this.footing(l.x, l.y, l.y) !== undefined
      if (grounded) {
        l.leap = false
        l.rest -= dt
        if (dx * l.face < -30) l.face = Math.sign(dx)
        if (l.rest <= 0 && target.active && dx * l.face > 0 && Math.abs(dx) < larvaSpec.pounce && Math.abs(target.y - l.y) < 40) {
          l.coil = 0.28
          l.rest = 1.2
          continue
        }
      }
      this.crawl(l, l.face * (l.leap ? pounceSpeed : larvaSpec.speed) * dt, dt)
      l.x = Math.max(this.cam - 40, Math.min(this.leg === 'nest' ? nestX + 10 : Infinity, l.x))
    }
  }
  private updateSplitters(dt: number) {
    this.splitters = this.splitters.filter(s => s.life > 0)
    for (const s of this.splitters) {
      s.hit -= dt
      if (!this.visible(s.x, s.y, 10)) continue
      const target = this.target(s.x)
      const dx = target.x - s.x
      if (!s.vy && Math.abs(dx) > 4) s.face = Math.sign(dx)
      s.wait -= dt
      const grounded = !s.vy && this.footing(s.x, s.y, s.y) !== undefined
      if (s.small && grounded && s.wait <= 0 && Math.abs(dx) < 110) {
        s.vy = -230
        s.wait = 1.5
      }
      // 大的不越过平台边缘和池子。
      if (!s.small && grounded && this.footing(s.x + s.face * 16, s.y, s.y) === undefined) continue
      this.crawl(s, s.face * (s.small ? (s.vy ? 95 : splitterSpec.smallSpeed) : splitterSpec.speed) * dt, dt)
    }
    this.splitters = this.splitters.filter(s => s.y < this.camY + H + 60 || !s.small)
  }

  // ───── 货梯 ─────
  private descendLift(dt: number) {
    if (!this.ride) {
      this.notify('货梯下降 · 守住平台', 2)
      sfx.engine()
    }
    this.ride += dt
    while (this.wave < waves.length && waves[this.wave][0] <= this.ride) {
      const [, kind, side] = waves[this.wave++]
      this.arrive(kind, side)
    }
    if (this.ride < rideTime) return
    // 到底时清掉残敌，首领战只留幼体。
    for (const u of [...this.wardens, ...this.splitters]) if (u.x > liftX) u.life = 0
    this.shake = 0.3
    sfx.press()
  }
  private arrive(kind: Arrival, side: number) {
    const dir = -side
    const x = side < 0 ? liftX - 14 : liftX + W + 14
    if (kind === 'guard' || kind === 'infected') {
      const flight = 74 / leapSpeed
      const y = wellY - 60
      const e = kind === 'guard' ? { ...guard(x, y, 1.5, dir), look: 2 } : infected(x, y, dir, false, 2)
      e.vy = 60 / flight - (gravity * flight) / 2
      this.enemies.push(e)
      return
    }
    // 其余从上方的检修口落下。
    const at = side < 0 ? liftX + 60 : liftX + W - 70
    const y = this.camY - 6
    if (kind === 'larva') this.larvae.push({ ...newLarva(at, y, dir), vy: 40 })
    else if (kind === 'warden') this.wardens.push({ ...newWarden(at, y), vy: 40, face: dir })
    else this.splitters.push({ ...newSplitter(at, y), vy: 40, face: dir })
  }

  // ───── 母巢 ─────
  get heart() {
    return heartAt(this.phase, this.phaseAge)
  }
  // 心脏能否受伤。
  get exposed() {
    if (this.leg !== 'nest' || this.shift > 0) return false
    return this.phase === 0 ? this.gape > 0.2 && this.gape < gapeTime - 0.25 : this.phase === 1 ? inhaling(this.act) : true
  }
  protected updateBoss(dt: number) {
    if (this.leg !== 'nest') return
    // 空投的武器落到钢架上，落稳后才能拾取。
    for (const item of this.items) {
      if (!item.vy) continue
      const from = item.y + 15
      item.vy += 180 * dt
      item.y += item.vy * dt
      const floor = this.footing(item.x, from, item.y + 15)
      if (floor === undefined) continue
      item.y = floor - 15
      item.vy = 0
    }
    this.phaseAge += dt
    this.sporeRest -= dt
    this.updateSpores(dt)
    if (this.shift > 0) {
      this.shift -= dt
      return
    }
    if (this.phase === 0) this.updateSacs(dt)
    if (this.phase === 2) this.updateFlood(dt)
    this.act.age += dt
    const { act } = this
    if (act.move === 'rest') {
      this.bossWait -= dt
      if (this.bossWait <= 0) this.begin()
      return
    }
    const reached = (at: number) => act.age - dt < at && act.age >= at
    if (act.move === 'lash') {
      if (act.age < lashTime.lock) act.lock = this.quarry()
      if (reached(lashTime.hit)) {
        this.shake = 0.12
        this.debris(act.lock.x, act.lock.y - 3, 'dust')
        sfx.stomp()
      }
    } else if (act.move === 'sweep' && reached(sweepTime.wind)) sfx.lash()
    else if (act.move === 'inhale' && reached(inhaleTime.open)) sfx.inhale()
    else if (act.move === 'spores') {
      for (let i = 0; i < sporeTime.count; i++) if (reached(sporeTime.fire + i * sporeTime.gap)) this.spit(i)
    }
    this.whip()
    // 吸气时碰到巨口。
    if (inhaling(act)) for (const p of this.players) if (p.x > nestX - 14 && p.y > floorY - 100) this.damage(p)
    if (act.age < moveEnd[act.move]) return
    this.act = { move: 'rest', age: 0, lock: act.lock }
    this.bossWait = moveGap[this.phase]
  }
  private begin() {
    const list = routines[this.phase]
    let move = list[this.routine++ % list.length]
    // 触手已断时换成仍可用的招式。
    if (move === 'sweep' && (this.guns[1].life <= 0 || (this.phase === 2 && this.flood > floodTime.calm - 1.2))) move = 'lash'
    if (move === 'lash' && this.guns[0].life <= 0) move = this.guns[1].life > 0 && this.floodY === Infinity && this.phase < 2 ? 'sweep' : 'spores'
    // 触手全断后每招都会换成孢子，冷却没到就先歇着。
    if (move === 'spores') {
      if (this.sporeRest > 0) return
      this.sporeRest = sporeTime.end + sporeTime.rest
    }
    this.act = { move, age: 0, lock: this.act.lock }
    this.volley++
    if (move === 'lash') sfx.lash()
    if (move === 'inhale') sfx.groan()
  }
  // 目标玩家脚下的落脚点。
  private quarry() {
    const targets = this.players.filter(p => p.active)
    if (!targets.length) return this.act.lock
    const p = targets[this.volley % targets.length]
    return { x: Math.min(p.x, nestX - 16), y: this.footing(p.x, p.y - 1, floorY) ?? floorY }
  }
  private whip() {
    if (sweeping(this.act)) {
      const tip = sweepTip(this.act.age)
      for (const p of this.players) if (p.x > tip && p.y > floorY - 15) this.damage(p)
    }
    if (!lashing(this.act)) return
    const line = tentacle(0, this.act, this.time)
    for (const p of this.players)
      if (
        (Math.abs(p.x - this.act.lock.x) < 24 && p.y > this.act.lock.y - 26 && p.y < this.act.lock.y + 6) ||
        line.some(q => [8, 22].some(h => Math.hypot(q.x - p.x, q.y - p.y + (p.low ? 6 : h)) < 10))
      )
        this.damage(p)
  }
  private updateSacs(dt: number) {
    if (this.gape > 0) {
      this.gape -= dt
      if (this.gape > 0) return
      for (const s of this.sacs) Object.assign(s, { life: sacLife, grow: 0, wait: hatchEvery })
      sfx.groan()
      return
    }
    for (const s of this.sacs) {
      s.hit -= dt
      if (s.life <= 0) continue
      s.grow = Math.min(1, s.grow + dt / regrowTime)
      // 幼体已满时停在鼓动之前。
      if (s.wait > hatchPulse || this.larvae.length < maxLarvae) s.wait -= dt
      if (s.wait > 0) continue
      s.wait = hatchEvery
      this.larvae.push({ ...newLarva(s.x - 8, s.y, -1), vy: -120 })
      sfx.spit()
    }
  }
  private updateFlood(dt: number) {
    const before = this.flood
    this.flood += dt
    const { calm, warn, hold } = floodTime
    if (before < calm && this.flood >= calm) {
      this.notify('培养液上涌 · 跳上钢架', 1.2)
      sfx.alarm()
    }
    if (before < calm + warn && this.flood >= calm + warn) sfx.surge()
    if (this.flood >= calm + warn + hold) this.flood = 0
    // 完全漫上来之后才伤人，刚起跳的人不会被边缘蹭到。
    if (floodLevel(this.flood) > floodHeight * 0.3) for (const p of this.players) if (p.y > this.floodY + 6) this.damage(p)
  }
  protected drift() {
    return this.leg === 'nest' && inhaling(this.act) && this.boss > 0 ? suction : 0
  }
  // 先远后近，落点错开，单发武器也来得及逐颗打掉。
  private spit(i: number) {
    this.spores.push({ x: maw.x - 20, y: maw.y - 20, vx: -170 + i * 42, vy: -118 + (i % 2) * 26, age: 0 })
    sfx.spit()
  }
  private updateSpores(dt: number) {
    this.spores = this.spores.filter(s => {
      s.age += dt
      // 先抛起，再缓慢飘落。
      s.vy = Math.min(20, s.vy + 90 * dt)
      s.vx *= 1 - 0.35 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      const struck = this.players.find(p => p.active && Math.abs(p.x - s.x) < sporeRadius + 4 && s.y > p.y - (p.low ? 12 : 32) - 4 && s.y < p.y + 3)
      if (struck) this.damage(struck)
      if (!struck && s.y < Math.min(floorY - 4, this.floodY) && s.x > this.cam) return true
      this.debris(s.x, s.y, 'dust')
      return false
    })
  }
  protected onPhaseChange() {
    this.shift = shiftTime
    // 换阶段时空投武器，阵亡丢枪的玩家不用一直拿步枪打。
    this.items.push({ x: liftX + 86, y: this.camY + 20, gun: this.phase === 1 ? Supply.spread : Supply.machine, taken: false, vy: 20 })
    this.phaseAge = 0
    this.routine = 0
    this.act = { move: 'rest', age: 0, lock: this.act.lock }
    this.bossWait = 0.3
    this.spores = []
    this.gape = 0
    this.shake = 0.3
    for (const s of this.sacs) s.life = 0
    sfx.howl()
    if (this.phase === 1) {
      this.notify('巨口吸气时心脏外露 · 别被拖过去', 2)
      return
    }
    this.notify('心脏脱落 · 追着它打', 2)
    this.larvae = []
    for (const g of this.guns) g.life = tentacleLife / 2
  }
  protected explode() {
    this.burst(nestX + Math.random() * nestWidth, floorY - 14 - Math.random() * 190 * Math.max(0.2, 1 - this.finale / 3), 46)
  }
  protected hitBoss(damage: number, x: number, y: number) {
    super.hitBoss(damage, x, y)
    if (this.boss) return
    this.larvae = []
    this.spores = []
    this.flood = 0
  }

  // ───── 接触与命中 ─────
  protected touchesHazard(player: Player) {
    const near = (u: { x: number; y: number }, half: number, height: number) =>
      Math.abs(u.x - player.x) < half && player.y > u.y - height && player.y - (player.low ? 11 : 30) < u.y
    return (
      this.larvae.some(l => near(l, 11, 12)) ||
      this.wardens.some(w => w.life > 0 && near(w, 13, 34)) ||
      this.splitters.some(s => s.life > 0 && near(s, s.small ? 10 : 17, s.small ? 11 : 20))
    )
  }
  protected hits(b: Bullet, dt: number) {
    return (
      this.hitSpore(b) || this.hitLarva(b) || this.hitWarden(b) || this.hitSplitter(b) || this.hitVat(b) ||
      this.hitTurret(b) || this.hitDrone(b) || this.hitGuard(b) || this.hitNest(b, dt)
    )
  }
  private hitSpore(b: Bullet) {
    const i = this.spores.findIndex(s => Math.hypot(s.x - b.x, s.y - b.y) < sporeRadius + 3)
    if (i < 0) return false
    this.debris(b.x, b.y, 'dust')
    this.spores.splice(i, 1)
    sfx.impact(false)
    return b.gun !== Gun.laser
  }
  private hitLarva(b: Bullet) {
    const l = this.larvae.find(l => l.life > 0 && Math.abs(l.x - b.x) < 13 && b.y > l.y - 17 && b.y <= l.y + 2)
    if (!l) return false
    l.life = 0
    this.award(b, larvaSpec.points)
    this.blasts.push({ x: l.x, y: l.y - 7, size: 22, progress: 0 })
    sfx.impact(false)
    return b.gun !== Gun.laser
  }
  private hitWarden(b: Bullet) {
    const w = this.wardens.find(w => w.life > 0 && Math.abs(w.x + w.face * 3 - b.x) < 13 && b.y > w.y - 40 && b.y <= w.y)
    if (!w) return false
    // 盾牌只挡正面较平的弹道，陡角和背后都打得到。激光穿盾。
    const guarded = w.lower <= 0 && !w.vy && b.vx * w.face < 0 && Math.abs(b.vy) < Math.abs(b.vx) * 0.6
    if (guarded && b.gun !== Gun.laser) {
      sfx.impact(true)
      return true
    }
    if (this.strike(w, b, wardenSpec.points, () => sfx.impact(false))) this.blasts.push({ x: w.x, y: w.y - 17, size: 32, progress: 0 })
    return true
  }
  private hitSplitter(b: Bullet) {
    const s = this.splitters.find(s => s.life > 0 && Math.abs(s.x - b.x) < (s.small ? 11 : 19) && b.y > s.y - (s.small ? 16 : 33) && b.y <= s.y)
    if (!s) return false
    if (!this.strike(s, b, s.small ? splitterSpec.smallPoints : splitterSpec.points, () => sfx.impact(false))) return true
    this.blasts.push({ x: s.x, y: s.y - 9, size: s.small ? 20 : 34, progress: 0 })
    if (s.small || b.gun === Gun.laser) return true
    sfx.spit()
    for (const dir of [-1, 1])
      this.splitters.push({ ...newSplitter(s.x + dir * 6, s.y - 2), small: true, life: splitterSpec.smallLife, vy: -170, face: dir, wait: 1 })
    return true
  }
  // 提前打碎培养舱，里面的幼体随之死亡。
  private hitVat(b: Bullet) {
    const v = this.vats.find(v => v.age < larvaSpec.hatch && Math.abs(v.x - b.x) < 14 && b.y > v.y - 56 && b.y < v.y - 14)
    if (!v) return false
    this.breakVat(v)
    this.award(b, larvaSpec.points)
    return b.gun !== Gun.laser
  }
  private hitNest(b: Bullet, dt: number) {
    if (this.leg !== 'nest') return false
    const heart = this.heart
    const dx = heart.x - b.x
    const dy = heart.y - b.y
    if (this.exposed) {
      if (Math.hypot(dx, dy) < heartRadius) {
        this.hitBoss(b.damage, heart.x, heart.y)
        return true
      }
      // 朝心脏飞的子弹放行，等弹头实际到达。
      const speed = Math.hypot(b.vx, b.vy) || 1
      if (dx * b.vx + dy * b.vy > 0 && Math.abs(dx * b.vy - dy * b.vx) / speed < heartRadius) return false
    }
    if (this.phase === 0 && this.shift <= 0) {
      const sac = this.sacs.find(s => s.life > 0 && s.grow === 1 && Math.hypot(s.x - b.x, s.y - b.y) < sacRadius + Math.abs(b.vx) * dt * 0.5)
      if (sac) {
        if (this.strike(sac, b, 0, sfx.coreHit)) this.popSac(sac)
        return true
      }
    }
    for (const i of [0, 1]) {
      if (this.guns[i].life <= 0 || !tentacle(i, this.act, this.time).some(p => Math.hypot(p.x - b.x, p.y - b.y) < 9)) continue
      this.hitBossGun(this.guns[i], b, b.x, b.y)
      return true
    }
    if (b.x < hullX) return false
    sfx.impact(false)
    return true
  }
  private popSac(sac: { x: number; y: number }) {
    this.burst(sac.x, sac.y, 16)
    sfx.spit()
    if (this.sacs.some(s => s.life > 0)) return
    this.gape = gapeTime
    this.notify('肋骨张开 · 打心脏', 1.4)
    sfx.crack()
  }
  protected announce(player: Player, previousX: number) {
    if (this.leg !== 'hall') return
    for (const [at, text] of hallHints) {
      if (previousX >= at || player.x < at || this.hinted.has(at)) continue
      this.hinted.add(at)
      this.notify(text, 1.8)
    }
  }
}

const newWarden = (x: number, y: number) => ({
  x, y, vy: 0, travel: 0, face: -1, life: wardenSpec.life as number, hit: 0, wait: 1.2, lower: 0, turn: 0, kick: 0, moving: false,
})
export type Warden = ReturnType<typeof newWarden>
const newLarva = (x: number, y: number, face: number) => ({ x, y, vy: 0, travel: 0, face, life: 1, coil: 0, rest: 0.5, leap: false })
const newSplitter = (x: number, y: number) => ({
  x, y, vy: 0, travel: 0, face: -1, life: splitterSpec.life as number, hit: 0, wait: 1, small: false,
})
// 盾卫开枪的姿势，绘制与枪口共用。
export const wardenPose = (w: Warden, time: number) => ({
  kind: GuardKind.patrol, look: 2, time, kick: w.kick,
  step: w.moving ? w.travel : undefined,
})
