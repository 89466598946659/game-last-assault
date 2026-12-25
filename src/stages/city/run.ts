import * as sfx from '../../audio'
import { W, exitRun, groundY } from '../../game/constants'
import { fortSink } from '../../game/geometry'
import type { Platform } from '../../game/layout'
import type { Player } from '../../game/player'
import { RouteRun } from '../../game/route'
import type { Bullet } from '../../game/run'
import {
  GuardKind,
  bossHp,
  bossGun,
  climberSpec,
  bossGunLife,
  guard,
  infected,
  infectedSpec,
  maxReinforcements,
  spitterSpec,
  type Guard,
} from '../../game/units'
import { openingNotice } from '../../story'
import {
  arena,
  centerX,
  colossus,
  colossusPose,
  coreSize,
  corner,
  face,
  leapHalf,
  leapStart,
  leapTop,
  moves,
  settle,
  slamHalf,
  slamReach,
  slamTop,
  stepTime,
  stompHalf,
  strideLength,
  sweepBand,
  sweepReach,
  sweepTime,
  tempo,
  touch,
  turnTime,
  type Colossus,
  type Move,
} from './colossus'
import {
  blockade,
  cityLayout,
  climbers,
  hordeGap,
  hordeLimit,
  hordes,
  slabFall,
  slabLead,
  slabWarning,
  slabWidth,
  slabs,
  spitters,
} from './layout'

const acidGravity = 420
const carGravity = 560
const carLife = 14
const shockwaveSpeed = 100
// 每个阶段依次使用的招式，两招之间走几步。
const routines: readonly { steps: number; moves: readonly Move[] }[] = [
  { steps: 2, moves: ['throw', 'slam'] },
  { steps: 2, moves: ['leap', 'throw', 'sweep', 'slam'] },
  { steps: 2, moves: ['leap', 'throw', 'slam', 'leap', 'sweep'] },
]

// 碰撞用的线段距离。
function segment(px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t)
}

// 第四关：尸潮、坍塌的楼板、喷吐者、攀附者和全场走动的巨像。
export class CityRun extends RouteRun {
  readonly walksOff = true
  // age 小于 0 表示尚未触发。
  slabs: { x: number; y: number; age: number; deck: Platform }[]
  spitters = spitters.map(([x, y]) => ({ x, y, life: spitterSpec.life, hit: 0, wait: 1.4, kick: 0, face: -1 }))
  climbers = climbers.map(([x, y]) => ({
    x, y, life: climberSpec.life, hit: 0, vy: 0, vx: 0, travel: 0, face: -1,
    // hang 倒挂，shake 抖落灰尘，drop 扑落，crawl 贴地追击。
    state: 'hang' as 'hang' | 'shake' | 'drop' | 'crawl',
    wait: climberSpec.shake as number,
  }))
  acid: { x: number; y: number; vx: number; vy: number; splash: number }[] = []
  cars: { x: number; y: number; vx: number; vy: number; life: number; hit: number; age: number; target: number }[] = []
  // 决战开始时从右侧画面外跃入，落稳前不受伤害。
  giant: Colossus = colossus(this.layout.length + 80)
  private entering = true
  bossWait = 0.35
  private horde = 0
  private pending = 0
  private spawnWait = 0
  private spawned = 0
  private steps = 0
  private routine = 0
  private strays = 4
  // 男女市民轮流出现。
  private crowd = 0

  constructor(duo: boolean) {
    super(4, duo, openingNotice(4), bossHp.colossus[duo ? 'duo' : 'solo'], cityLayout)
    this.guns = [0, 1].map(() => bossGun(bossGunLife.colossus[duo ? 'duo' : 'solo']))
    this.slabs = slabs.map(([x, y]) => {
      // 计时设为无穷大，落稳前不参与碰撞和绘制。
      const deck: Platform = { x, y, w: slabWidth, type: 1, timer: Infinity }
      this.platforms.push(deck)
      return { x, y, age: -1, deck }
    })
  }
  protected get rightEdge() {
    return this.layout.length + (this.leaving ? exitRun : -12)
  }
  toBoss() {
    super.toBoss()
    // 沿途的楼板按已经落稳处理，不再一起砸下来。
    for (const slab of this.slabs) {
      slab.age = slabWarning + slabFall
      slab.deck.timer = -1
    }
  }
  get pose() {
    return colossusPose(this.giant, this.time, this.finale)
  }

  protected updateMachinery(dt: number) {
    this.updateSlabs(dt)
    this.updateSpitters(dt)
    this.updateClimbers(dt)
    this.updateAcid(dt)
    this.updateCars(dt)
  }

  // ───── 建筑倒塌 ─────
  private updateSlabs(dt: number) {
    const lead = this.players.reduce((x, p) => (p.active ? Math.max(x, p.x) : x), 0)
    for (const slab of this.slabs) {
      if (slab.age < 0) {
        if (lead < slab.x - slabLead) continue
        slab.age = 0
        sfx.alarm()
        sfx.crack()
      }
      if (slab.deck.timer < 0) continue
      slab.age += dt
      const fall = slab.age - slabWarning
      if (fall < 0) continue
      const bottom = slabY(slab) + 12
      const inside = (x: number, margin: number) => x > slab.x - margin && x < slab.x + slabWidth + margin
      for (const p of this.players)
        if (inside(p.x, 5) && p.y - (p.low ? 12 : 32) < bottom && p.y > slabY(slab)) this.damage(p)
      if (fall < slabFall) continue
      slab.deck.timer = -1
      this.shake = 0.2
      const middle = slab.x + slabWidth / 2
      for (const dx of [-38, 0, 38]) this.debris(middle + dx, this.roadY(middle), 'dust')
      this.burst(middle, slab.y + 14, 30, sfx.press)
      // 楼板落稳后高过头顶，碎石仍会压住下方，投影内站着或趴着都算砸中。
      for (const p of this.players) if (inside(p.x, 0) && p.y > slab.y) this.damage(p)
      // 落在下面的敌人一并砸死，不计分。
      for (const e of this.enemies) if (e.life > 0 && inside(e.x, 4) && e.y > slab.y) e.life = 0
      for (const s of this.spitters) if (inside(s.x, 4) && s.y > slab.y) s.life = 0
      for (const c of this.climbers) if (inside(c.x, 4) && c.y > slab.y) c.life = 0
    }
  }

  // ───── 感染者 ─────
  protected recruit(x: number, y: number, dir: number) {
    if (this.cam > blockade[0] && this.cam < blockade[1]) return guard(x, y, 1.6, dir)
    return infected(x, y, dir, this.cam > 1400 && Math.random() < 0.25, this.crowd++ % 2)
  }
  protected reinforce(dt: number) {
    if (this.inFort) {
      this.flanked = false
      this.pending = 0
      this.clearInfected()
      this.stray(dt)
      return
    }
    const next = hordes[this.horde]
    if (!this.pending && next && this.cam >= next.at) {
      this.horde++
      this.pending = next.count
      this.spawned = 0
      this.flanked = Boolean(next.flanked)
      this.reinforcementDir = -1
      // 先亮 1 秒箭头再来敌。
      this.reinforcementWait = this.spawnWait = 1
      sfx.groan()
    }
    if (!this.pending) {
      this.reinforcementLimit = this.cam > blockade[0] && this.cam < blockade[1] ? 2 : maxReinforcements
      super.reinforce(dt)
      return
    }
    this.clearInfected()
    this.spawnWait -= dt
    if (this.spawnWait > 0 || this.enemies.length - this.fixedGuardCount >= hordeLimit) return
    const { fast } = hordes[this.horde - 1]
    const dir = this.flanked && this.spawned % 2 ? 1 : -1
    const x = this.cam + (dir > 0 ? -24 : 504)
    // 按固定间隔安排疾跑者，每次重玩的节奏一致。
    const sprint = fast > 0 && this.spawned % Math.round(1 / fast) === 1
    this.enemies.push(infected(x, this.roadY(x), dir, sprint, this.crowd++ % 2))
    this.spawned++
    this.spawnWait = hordeGap + (this.spawned % 3) * 0.12
    if (--this.pending) return
    this.flanked = false
    this.reinforcementWait = 4
  }
  private clearInfected() {
    for (let i = this.enemies.length - 1; i >= this.fixedGuardCount; i--) {
      const e = this.enemies[i]
      if (e.life <= 0 || e.x < this.cam - 32 || e.x > this.cam + W + 32) this.enemies.splice(i, 1)
    }
  }
  // 决战末阶段的零星感染者，箭头由 art.ts 按 strayWarning 绘制。
  private stray(dt: number) {
    if (this.phase < 2 || !this.players.some(p => p.active)) return
    if (this.enemies.length - this.fixedGuardCount >= 3) return
    this.strays -= dt
    if (this.strays > 0) return
    const dir = this.reinforcementDir
    const x = this.cam + (dir > 0 ? -24 : 504)
    this.enemies.push(infected(x, this.roadY(x), dir, false, this.crowd++ % 2))
    this.reinforcementDir = -dir
    this.strays = 4
  }
  get strayWarning() {
    return this.inFort && this.phase === 2 && this.strays <= 1 && this.enemies.length - this.fixedGuardCount < 3
  }
  protected charge(e: Guard, dt: number) {
    if (e.kind !== GuardKind.infected) {
      super.charge(e, dt)
      return
    }
    const target = this.target(e.x)
    const dx = target.x - e.x
    const grounded = !e.vy
    if (e.coil > 0) {
      e.coil -= dt
      if (e.coil > 0) return
      e.coil = 0
      e.vy = -185
    } else if (e.rest > 0 && grounded) {
      e.rest -= dt
      return
    } else if (grounded) {
      // 玩家绕到身后较远时转身追赶。
      if (dx * e.runDir < -34 && target.active) e.runDir = e.face = Math.sign(dx)
      if (target.active && dx * e.runDir > 8 && Math.abs(dx) < infectedSpec.reach && Math.abs(target.y - e.y) < 34) {
        e.coil = infectedSpec.coil
        e.rest = infectedSpec.rest
        return
      }
    }
    const pouncing = e.vy !== 0 && e.rest > 0
    this.trek(e, e.runDir * (pouncing ? infectedSpec.leapSpeed : e.speed) * dt, dt)
  }

  // ───── 喷吐者 ─────
  private updateSpitters(dt: number) {
    for (const s of this.spitters) {
      if (s.life <= 0 || s.x < this.cam + 8 || s.x > this.cam + 455) continue
      s.hit -= dt
      s.kick = Math.max(0, s.kick - dt * 3)
      const target = this.target(s.x)
      s.face = Math.sign(target.x - s.x) || s.face
      s.wait -= dt
      if (s.wait > 0) continue
      s.wait = spitterSpec.reload
      s.kick = 1
      const x = s.x + s.face * 13
      const y = s.y - 27
      const time = Math.max(0.7, Math.min(1.25, Math.abs(target.x - x) / 170))
      this.acid.push({
        x,
        y,
        vx: (target.x - x) / time,
        vy: (target.y - 14 - y) / time - (acidGravity * time) / 2,
        splash: 0,
      })
      sfx.spit()
    }
  }
  private updateAcid(dt: number) {
    this.acid = this.acid.filter(a => {
      if (a.splash > 0) {
        a.splash -= dt
        return a.splash > 0
      }
      a.vy += acidGravity * dt
      a.x += a.vx * dt
      a.y += a.vy * dt
      for (const p of this.players)
        if (p.active && Math.abs(a.x - p.x) < 10 && a.y > p.y - (p.low ? 14 : 34) && a.y < p.y + 2) {
          this.damage(p)
          a.splash = 0.35
          return true
        }
      const floor = this.roadY(a.x)
      if (a.y >= floor) {
        a.y = floor
        a.splash = 0.35
      }
      return a.x > this.cam - 40 && a.x < this.cam + W + 40
    })
  }

  // ───── 攀附者 ─────
  private updateClimbers(dt: number) {
    for (const c of this.climbers) {
      if (c.life <= 0 || c.x < this.cam - 40 || c.x > this.cam + W) continue
      c.hit -= dt
      const target = this.target(c.x)
      const dx = target.x - c.x
      if (c.state === 'hang') {
        if (!target.active || Math.abs(dx) > climberSpec.near || target.y < c.y) continue
        c.state = 'shake'
        sfx.crack()
      }
      if (c.state === 'shake') {
        c.wait -= dt
        if (Math.random() < dt * 20) this.debris(c.x, c.y + 8, 'dust')
        if (c.wait > 0) continue
        c.state = 'drop'
        // 按玩家的跑速略微提前，直接跑过去也会被追上。
        c.vx = Math.max(-130, Math.min(130, (dx + target.vx * 0.25) / 0.45))
        c.face = Math.sign(dx) || -1
        // 悬挂点在身体上端，松手后以脚底为准。
        c.y += 38
      }
      if (c.state === 'drop') {
        c.vy += 735 * dt
        c.y += c.vy * dt
        c.x += c.vx * dt
        const floor = this.roadY(c.x)
        if (c.y < floor) continue
        c.y = floor
        c.vy = 0
        c.wait = 0.35
        c.state = 'crawl'
        this.debris(c.x, c.y, 'dust')
        continue
      }
      // 落地后先停顿，再贴地追击。
      c.wait -= dt
      if (c.wait > 0) continue
      if (dx * c.face < -40 && !c.vy) c.face = Math.sign(dx)
      this.trek(c, c.face * climberSpec.speed * dt, dt)
    }
  }

  // ───── 巨像 ─────
  protected updateBoss(dt: number) {
    if (!this.inFort) return
    const g = this.giant
    if (this.bossWait > 0) {
      this.bossWait -= dt
      return
    }
    if (this.entering && g.move === 'walk') {
      g.move = 'leap'
      g.age = leapStart
      g.origin = centerX(g)
      g.lockX = arena[1] - 40
      sfx.groan()
    }
    g.turn = Math.max(0, g.turn - dt / turnTime)
    const before = g.age
    g.age += dt * tempo[this.phase]
    const reached = (at: number) => before < at && g.age >= at
    if (g.move === 'walk') {
      if (g.age < stepTime) return
      g.feet[g.swing] = g.to
      this.quake(g.to, stompHalf)
      sfx.stomp()
      this.steps++
      const { steps, moves: list } = routines[this.phase]
      if (this.pinned) this.begin('leap')
      else if (this.steps >= steps) this.begin(list[this.routine++ % list.length])
      else this.stride()
      return
    }
    const spec = moves[g.move]
    if (spec.lock && reached(spec.lock)) {
      const [from, to] = arena
      g.lockX = Math.max(from - 40, Math.min(to + 40, this.target(centerX(g)).x))
      // 落点略微越过活动范围，墙角也砸得到。
      if (g.move === 'leap') g.lockX = Math.max(from - 12, Math.min(to + 12, g.lockX))
      sfx.alarm()
    }
    if (g.move === 'throw' && reached(spec.hit) && this.guns[1].life > 0) this.hurl()
    if (g.move === 'sweep' && g.age >= spec.hit && g.age < spec.hit + sweepTime) this.sweep()
    if (g.move === 'slam' && reached(spec.hit)) {
      const x = centerX(g) + g.dir * slamReach
      this.quake(x, slamHalf, slamTop)
      this.shockwaves(x)
      // 第二阶段起溅起两块碎石斜飞出去，高台上也要留意。
      if (this.phase) for (const a of [-0.85, 0.85 - Math.PI]) this.shoot(x, groundY - 12, a, shockwaveSpeed, true)
      this.burst(x, groundY - 4, 30, sfx.press)
    }
    if (g.move === 'leap' && reached(spec.hit)) {
      const shift = (g.lockX ?? g.origin) - g.origin
      g.feet = [g.feet[0] + shift, g.feet[1] + shift]
      // 位移已并入脚的位置，起点与落点重合后姿势不再叠加。
      g.origin = g.lockX = centerX(g)
      this.quake(g.origin, leapHalf, leapTop)
      this.shockwaves(g.origin)
      this.burst(g.origin, groundY - 4, 40, sfx.press)
    }
    if (g.age < spec.end) return
    this.steps = 0
    if (this.entering) {
      // 入场后不踱步，直接出第一招。
      this.entering = false
      this.begin(routines[this.phase].moves[this.routine++])
    } else if (this.pinned) this.begin('leap')
    else this.stride()
  }
  // 玩家被夹在巨像和场地边缘之间。
  private get pinned() {
    const x = centerX(this.giant)
    const at = this.target(x).x
    const room = at < x ? at - this.cam - 10 : this.layout.length - 12 - at
    return Math.abs(at - x) < corner.reach && room < corner.room
  }
  // 碰到腿或躯干即受伤，按画面上的姿势判定。
  private tramples(player: Player) {
    const { hip, chest, neck, legs } = this.pose
    const heights = player.low ? [4, 9] : [4, 14, 24]
    return heights.some(h => {
      const near = (a: { x: number; y: number }, b: { x: number; y: number }, radius: number) =>
        segment(player.x, player.y - h, a, b) < radius + 5
      return (
        near(hip, chest, touch.belly) ||
        near(chest, neck, touch.chest) ||
        legs.some(leg => near(leg.hip, leg.knee, touch.leg) || near(leg.knee, leg.ankle, touch.leg))
      )
    })
  }
  // 不在巨像身边重生。
  protected treacherous(x: number) {
    return this.inFort && Math.abs(x - centerX(this.giant)) < 90
  }
  // 选招。对应的手臂已打残时改用砸地。
  private begin(move: Move) {
    const g = this.giant
    settle(g, this.time)
    if (move === 'throw' && this.guns[1].life <= 0) move = 'slam'
    if (move === 'sweep' && this.guns[0].life <= 0) move = 'slam'
    g.move = move
    g.age = 0
    g.origin = centerX(g)
    g.lockX = undefined
    face(g, Math.sign(this.target(g.origin).x - g.origin) || g.dir)
    if (move !== 'throw' && move !== 'leap') sfx.alarm()
  }
  // 迈出下一步：朝玩家走，贴近时继续向前穿过，到边界折返。
  private stride() {
    const g = this.giant
    const x = centerX(g)
    const gap = this.target(x).x - x
    const walking = g.move === 'walk'
    const before = g.dir
    let dir = Math.abs(gap) > 70 ? Math.sign(gap) : g.dir
    if (x < arena[0]) dir = 1
    if (x > arena[1]) dir = -1
    // 同向连续迈步时动作本身首尾相接，其余情况从当前姿势过渡。
    if (walking && dir === before) g.carry = undefined
    else settle(g, this.time)
    face(g, dir)
    g.starts = !walking || dir !== before
    g.stops = this.steps + 1 >= routines[this.phase].steps
    g.move = 'walk'
    g.age = 0
    g.lockX = undefined
    // 后脚向前迈。
    g.swing = (g.feet[0] - g.feet[1]) * g.dir < 0 ? 0 : 1
    g.from = g.feet[g.swing]
    g.to = g.feet[1 - g.swing] + g.dir * strideLength
  }
  // 冲击 top 以下的玩家，踩踏只伤站在地面附近的人。
  private quake(x: number, half: number, top = groundY - 14) {
    this.shake = 0.15
    this.debris(x, groundY, 'dust')
    for (const p of this.players) if (Math.abs(p.x - x) < half + 5 && p.y > top) this.damage(p)
  }
  private shockwaves(x: number) {
    for (const a of [0, Math.PI]) this.shoot(x, groundY - 9, a, shockwaveSpeed, true)
  }
  private sweep() {
    const g = this.giant
    const x = centerX(g)
    const [top, bottom] = sweepBand
    for (const p of this.players) {
      const ahead = (p.x - x) * g.dir
      if (ahead < 4 || ahead > sweepReach) continue
      if (p.y > groundY - top && p.y - (p.low ? 14 : 34) < groundY - bottom) this.damage(p)
    }
  }
  private hurl() {
    const { hand } = this.pose.arms[1]
    const target = this.giant.lockX ?? hand.x
    const time = 0.9
    this.cars.push({
      x: hand.x,
      y: hand.y,
      vx: (target - hand.x) / time,
      vy: (groundY - 10 - hand.y) / time - (carGravity * time) / 2,
      life: carLife,
      hit: 0,
      age: 0,
      target,
    })
    sfx.whoosh()
  }
  private updateCars(dt: number) {
    this.cars = this.cars.filter(car => {
      car.age += dt
      car.hit -= dt
      car.vy += carGravity * dt
      car.x += car.vx * dt
      car.y += car.vy * dt
      for (const p of this.players)
        if (Math.abs(p.x - car.x) < 24 && car.y + 10 > p.y - (p.low ? 14 : 34) && car.y - 10 < p.y) this.damage(p)
      if (car.y < groundY - 10) return true
      this.quake(car.x, slamHalf, slamTop)
      this.burst(car.x, groundY - 10, 42)
      return false
    })
  }
  protected onPhaseChange() {
    this.routine = 0
    this.steps = 0
  }
  protected explode(sound: () => void) {
    const x = centerX(this.giant)
    const sink = fortSink(this.finale)
    this.burst(x + Math.random() * 80 - 40, groundY - 20 - Math.random() * 110 * (1 - sink * 0.7), 44, sound)
  }
  protected hitBoss(damage: number, x: number, y: number) {
    super.hitBoss(damage, x, y)
    if (this.boss) return
    // 首领倒下，场上感染者随之失去活性。
    for (const e of this.enemies) e.life = 0
    this.acid = []
    this.cars = []
  }

  // ───── 接触与命中 ─────
  protected touchesHazard(player: Player) {
    if (this.inFort && this.tramples(player)) return true
    if (this.spitters.some(s => s.life > 0 && Math.abs(s.x - player.x) < 17 && Math.abs(s.y - player.y) < 28)) return true
    return this.climbers.some(c => {
      if (c.life <= 0 || (c.state !== 'drop' && c.state !== 'crawl')) return false
      const height = c.state === 'drop' ? 28 : 17
      return Math.abs(c.x - player.x) < 15 && player.y > c.y - height && player.y - (player.low ? 12 : 30) < c.y
    })
  }
  protected scorch(x: number, y: number, radius: number, b: Bullet) {
    for (const [units, points] of [
      [this.spitters, spitterSpec.points],
      [this.climbers, climberSpec.points],
    ] as const)
      for (const u of units) {
        if (u.life <= 0 || Math.hypot(u.x - x, u.y - y) >= radius) continue
        u.life = 0
        this.award(b, points)
        this.burst(u.x, u.y - 14)
      }
  }
  protected hitMachinery(b: Bullet) {
    const blob = this.acid.find(a => !a.splash && Math.hypot(a.x - b.x, a.y - b.y) < 9)
    if (blob) {
      blob.splash = 0.35
      sfx.impact(false)
      return true
    }
    const car = this.cars.find(c => c.life > 0 && Math.abs(c.x - b.x) < 25 && Math.abs(c.y - b.y) < 13)
    if (car) {
      if (this.strike(car, b, 0)) {
        this.burst(car.x, car.y, 42)
        this.cars.splice(this.cars.indexOf(car), 1)
      }
      return true
    }
    const spitter = this.spitters.find(s => s.life > 0 && Math.abs(s.x - b.x) < 20 && b.y > s.y - 38 && b.y <= s.y)
    if (spitter) {
      if (this.strike(spitter, b, spitterSpec.points)) this.burst(spitter.x, spitter.y - 16, 24)
      return true
    }
    const climber = this.climbers.find(c => {
      if (c.life <= 0 || Math.abs(c.x - b.x) > (c.state === 'crawl' ? 19 : 14)) return false
      if (c.state === 'hang' || c.state === 'shake') return b.y >= c.y - 2 && b.y <= c.y + 42
      return b.y >= c.y - (c.state === 'drop' ? 29 : 22) && b.y <= c.y
    })
    if (!climber) return false
    if (this.strike(climber, b, climberSpec.points))
      this.burst(climber.x, climber.y + (climber.state === 'hang' || climber.state === 'shake' ? 20 : -10))
    return true
  }
  // 身体挡弹，只有胸口核心扣血，双臂可单独打残。
  protected hitArmor(b: Bullet) {
    if (!this.inFort) return false
    const { core, chest, neck, hip, arms, legs } = this.pose
    const dx = core.x - b.x
    const dy = core.y - b.y
    if (Math.hypot(dx, dy) < coreSize) {
      if (this.entering) {
        sfx.impact(true)
        return true
      }
      this.hitBoss(b.damage, core.x, core.y)
      return true
    }
    // 朝着核心飞的子弹放行，等它实际到达。
    const speed = Math.hypot(b.vx, b.vy) || 1
    if (dx * b.vx + dy * b.vy > 0 && Math.abs(dx * b.vy - dy * b.vx) / speed < coreSize) return false
    const i = arms.findIndex(
      (arm, i) => !this.entering && this.guns[i].life > 0 && Math.min(segment(b.x, b.y, arm.elbow, arm.hand), segment(b.x, b.y, arm.shoulder, arm.elbow)) < 9,
    )
    if (i >= 0) {
      const { elbow } = arms[i]
      this.hitBossGun(this.guns[i], b, elbow.x, elbow.y)
      return true
    }
    const solid =
      segment(b.x, b.y, chest, neck) < 21 ||
      segment(b.x, b.y, hip, chest) < 15 ||
      legs.some(leg => Math.min(segment(b.x, b.y, leg.hip, leg.knee), segment(b.x, b.y, leg.knee, leg.ankle)) < 8)
    if (!solid) return false
    sfx.impact(true)
    return true
  }
}

// 楼板当前的高度：预警时悬在画面上方，随后加速落到位。
export function slabY(slab: { y: number; age: number; deck: Platform }) {
  if (slab.deck.timer < 0) return slab.y
  const t = Math.min(1, Math.max(0, (slab.age - slabWarning) / slabFall))
  return -30 + (slab.y + 30) * t * t
}
