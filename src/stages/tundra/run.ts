import * as sfx from '../../audio'
import { W, clamp01, collapseDelay, gravity, groundY, smooth, waterSurface } from '../../game/constants'
import { fortSink } from '../../game/geometry'
import { BRIDGE, STEEL, type Platform } from '../../game/layout'
import type { Player } from '../../game/player'
import { RouteRun } from '../../game/route'
import type { Bullet } from '../../game/run'
import { beastSpec, bossHp, bossGun, bossGunLife, guard, type Guard } from '../../game/units'
import { openingNotice } from '../../story'
import {
  blizzard,
  cave,
  ceiling,
  gate,
  ice,
  icicleGravity,
  icicleHalf,
  icicleShake,
  icicles,
  mounds,
  tundraLayout,
} from './layout'
import {
  armor,
  burstTime,
  cannonTime,
  chargeTime,
  chargeX,
  charging,
  core,
  coreRadius,
  hullTop,
  home,
  idleTime,
  machineGun,
  mainMuzzle,
  mainPivot,
  mammoth,
  mortarHalf,
  mortarRise,
  mortarSpread,
  mortarTime,
  near,
  reverseSpeed,
  shutter,
  shellHalf,
  shellRise,
  stalled,
  tankWidth,
  type Move,
} from './mammoth'

const shellSpeed = 330
const burstSpeed = 128
const maxBeasts = 2
// 惊动冰原兽的横向距离。隆起的 0.6 秒里人能跑约 85 像素，拦路的要早些惊动，跃出时才不会贴在脚边。
// 身后型等人走过 45 像素才钻出。
const wake = { ahead: 150, behind: [45, 100] } as const
// 每个阶段依次使用的招式。
const routines: readonly (readonly Move[])[] = [
  ['cannon', 'burst'],
  ['cannon', 'charge', 'burst', 'charge'],
  ['mortar', 'charge', 'cannon', 'burst'],
]
type BeastState = 'hide' | 'rise' | 'leap' | 'coil' | 'dash' | 'skid'
export type Icicle = { x: number; lead: number; top: number; floor: number; age: number; life: number; hit: number }

// 第五关：冰面、薄冰、冰锥、暴雪、冰原兽和重型战车「猛犸」。
export class TundraRun extends RouteRun {
  readonly walksOff = true
  readonly doorway = gate
  beasts = mounds.map(([x, behind]) => ({
    x, behind, y: this.roadY(x), vx: 0, vy: 0, travel: 0, face: -1, wait: 0, hit: 0,
    life: beastSpec.life, state: 'hide' as BeastState,
  }))
  // age 小于 0 表示尚未触发，碎裂或落地后移除。
  icicles: Icicle[] = icicles.map(([x, lead]) => ({ x, lead, top: ceiling, floor: this.roadY(x), age: -1, life: 2, hit: 0 }))
  // 暴雪所处的周期时间，0 到 calm 为平静。
  storm = blizzard.calm - 2
  tank = mammoth()
  shells: { x: number; y: number; vx: number; vy: number; target: { x: number; y: number } }[] = []
  mortars: { x: number; y: number; age: number }[] = []
  private routine = 0
  private finalStorm = false

  constructor(duo: boolean) {
    super(5, duo, openingNotice(5), bossHp.mammoth[duo ? 'duo' : 'solo'], tundraLayout)
    const life = bossGunLife.mammoth[duo ? 'duo' : 'solo']
    this.guns = [bossGun(life), bossGun(life)]
    this.reinforcementLimit = 2
    for (const e of this.enemies) e.look = 1
  }
  // 决战时车身挡路。
  protected get rightEdge() {
    if (this.leaving) return this.layout.length - 12
    return this.inFort ? this.tank.x - 8 : this.layout.length - 200
  }

  toBoss() {
    super.toBoss()
    this.icicles = []
  }

  // ───── 冰面 ─────
  protected slippery(player: Player) {
    const deck = this.platforms.find(
      p => p.y === player.floor && p.timer < collapseDelay && player.x >= p.x - 4 && player.x <= p.x + p.w + 4,
    )
    if (!deck || deck.type === STEEL) return false
    return deck.type === BRIDGE || ice.some(([x, w]) => player.x >= x && player.x < x + w)
  }
  protected breakDeck(p: Platform) {
    for (const dx of [12, 36, 60]) this.debris(p.x + dx, waterSurface - 6, 'ice')
    this.shake = 0.1
    sfx.shatter()
  }

  // ───── 暴雪 ─────
  // 强度 0 到 1，绘制、风力和视野共用。
  get snow() {
    const t = this.storm - blizzard.calm - blizzard.warn
    if (t <= 0 || t >= blizzard.blow) return 0
    return Math.min(1, t / 0.5, (blizzard.blow - t) / 0.7)
  }
  get sheltered() {
    return this.cam + W / 2 > cave[0] && this.cam + W / 2 < cave[1]
  }
  private updateStorm(dt: number) {
    if (this.inFort) {
      // 决战末阶段刮一次。
      if (this.phase === 2 && !this.finalStorm) {
        this.finalStorm = true
        this.storm = blizzard.calm - 2.5
      }
      if (this.storm >= blizzard.calm + blizzard.warn + blizzard.blow) return
    } else if (this.cam < blizzard.from) return
    const before = this.storm
    // 进入决战时把正在刮的暴雪吹完，不再开始新的一轮。
    if (this.inFort && !this.finalStorm && before < blizzard.calm) return
    this.storm += dt
    if (before < blizzard.calm && this.storm >= blizzard.calm) {
      this.notify('暴雪来袭 · 看不清时先停下', 1.6)
      sfx.gale()
    }
    if (!this.inFort && this.storm >= blizzard.calm + blizzard.warn + blizzard.blow) this.storm = 0
  }
  // 逆风减速、顺风略快，站着不动时不会被吹走。
  protected drift(player: Player) {
    return player.vx ? -blizzard.wind * this.snow : 0
  }
  private hidden(x: number) {
    return this.snow > 0.6 && Math.abs(this.target(x).x - x) > blizzard.sight
  }
  protected engages(unit: { x: number; runDir?: number }) {
    return Boolean(unit.runDir) || !this.hidden(unit.x)
  }
  protected charge(e: Guard, dt: number) {
    // 在雪幕里只跑动，不开枪。
    if (this.hidden(e.x)) e.wait = Math.max(e.wait, 0.8)
    super.charge(e, dt)
  }
  protected recruit(x: number, y: number, dir: number) {
    return { ...guard(x, y, 1.6, dir), look: 1 }
  }

  protected updateMachinery(dt: number) {
    this.updateStorm(dt)
    this.updateIcicles(dt)
    this.updateBeasts(dt)
  }

  // ───── 冰锥 ─────
  private updateIcicles(dt: number) {
    const lead = this.players.reduce((x, p) => (p.active ? Math.max(x, p.x) : x), 0)
    this.icicles = this.icicles.filter(i => {
      i.hit -= dt
      if (i.age < 0) {
        if (lead < i.x - i.lead) return true
        i.age = 0
        sfx.crack()
      }
      const before = icicleTip(i)
      i.age += dt
      const tip = icicleTip(i)
      if (i.age < icicleShake) {
        if (Math.random() < dt * 24) this.debris(i.x, i.top + 20, 'snow')
        return true
      }
      const inside = (x: number, margin: number) => Math.abs(x - i.x) < icicleHalf + margin
      // 下落途中扫过的人。
      for (const p of this.players)
        if (inside(p.x, 0) && p.y > before - 26 && p.y - (p.low ? 12 : 32) < tip) this.damage(p)
      if (tip < i.floor) return true
      // 落地时伤害范围内一律算砸中，不论站、趴还是跳起。
      for (const p of this.players) if (inside(p.x, 0) && p.y > i.floor - 70 && p.y <= i.floor + 2) this.damage(p)
      for (const e of this.enemies) if (e.life > 0 && inside(e.x, 4) && e.y > i.floor - 40) e.life = 0
      for (const b of this.beasts) if (b.state !== 'hide' && inside(b.x, 10)) b.life = 0
      this.shatter(i.x, i.floor - 6)
      return false
    })
  }
  private shatter(x: number, y: number) {
    for (const dx of [-8, 0, 8]) this.debris(x + dx, y, 'ice')
    sfx.shatter()
  }

  // ───── 冰原兽 ─────
  private updateBeasts(dt: number) {
    let active = this.beasts.filter(b => b.life > 0 && b.state !== 'hide' && Math.abs(b.x - this.cam - W / 2) < W / 2 + 40).length
    for (const b of this.beasts) {
      if (b.life <= 0 || b.x < this.cam - 40 || b.x > this.cam + W + 40) continue
      b.hit -= dt
      const target = this.target(b.x)
      const dx = target.x - b.x
      if (b.state === 'hide') {
        if (active >= maxBeasts || !target.active || (b.behind ? dx < wake.behind[0] || dx > wake.behind[1] : Math.abs(dx) > wake.ahead)) continue
        active++
        b.state = 'rise'
        b.wait = beastSpec.rise
        sfx.howl()
      }
      b.wait -= dt
      if (b.state === 'rise') {
        if (Math.random() < dt * 26) this.debris(b.x, b.y - 6, 'snow')
        if (b.wait > 0) continue
        b.state = 'leap'
        b.face = Math.sign(dx) || -1
        b.vx = b.face * 105
        b.vy = -235
      }
      if (b.state === 'leap') {
        b.vy += gravity * dt
        b.y += b.vy * dt
        const next = this.roadY(b.x + b.vx * dt)
        if (b.y <= next) b.x += b.vx * dt
        const floor = this.roadY(b.x)
        if (b.vy < 0 || b.y < floor) continue
        b.y = floor
        b.vy = 0
        this.crouch(b)
        continue
      }
      if (b.state === 'coil') {
        if (b.wait > 0) continue
        b.state = 'dash'
        b.wait = 1
        b.face = Math.sign(dx) || b.face
      }
      if (b.state === 'dash') {
        this.trek(b, b.face * beastSpec.speed * dt, dt)
        // 冲过玩家一段后刹不住脚。
        if (b.vy || (b.wait > 0 && dx * b.face > -55)) continue
        b.state = 'skid'
        b.wait = beastSpec.skid
        b.vx = b.face * beastSpec.speed
        continue
      }
      // skid：滑行减速。
      b.vx *= Math.max(0, 1 - dt * 5)
      this.trek(b, b.vx * dt, dt)
      if (b.wait <= 0 && !b.vy) this.crouch(b)
    }
  }
  private crouch(b: TundraRun['beasts'][number]) {
    b.state = 'coil'
    b.wait = beastSpec.coil
    b.face = Math.sign(this.target(b.x).x - b.x) || b.face
  }

  // ───── 猛犸 ─────
  protected updateBoss(dt: number) {
    if (!this.inFort) return
    this.updateShells(dt)
    this.updateMortars(dt)
    if (this.bossWait > 0) {
      this.bossWait -= dt
      return
    }
    const m = this.tank
    const before = m.age
    const x = m.x
    m.age += dt
    const reached = (at: number) => before < at && m.age >= at
    if (m.move === 'idle') {
      // 回到停车位再出招。
      m.x = Math.min(home, m.x + reverseSpeed * dt)
      if (m.x < home) return
      // 末阶段回位后立刻第二次冲撞，否则停顿片刻再出招。
      if (m.charges) {
        m.charges--
        this.start('charge')
      } else if (m.age >= idleTime) this.begin()
    } else if (m.move === 'cannon') this.fireCannon(reached)
    else if (m.move === 'burst') this.fireBurst(reached)
    else if (m.move === 'mortar') this.fireMortar(reached)
    else this.ram(reached)
    m.travel += m.x - x
  }
  private begin() {
    const list = routines[this.phase]
    let move = list[this.routine++ % list.length]
    // 炮口已毁时改用不依赖炮口的招式。
    if ((move === 'cannon' && this.guns[0].life <= 0) || (move === 'burst' && this.guns[1].life <= 0))
      move = this.phase && this.routine % 2 ? 'charge' : 'mortar'
    this.start(move)
    this.tank.charges = move === 'charge' && this.phase === 2 ? 1 : 0
  }
  private start(move: Move) {
    const m = this.tank
    m.move = move
    m.age = 0
    m.from = m.x
    m.aim = undefined
    if (move === 'charge') sfx.engine()
    else if (move !== 'idle') sfx.alarm()
  }
  // 玩家脚下的承托面，腾空时取正下方。
  private footing(p: Pick<Player, 'x' | 'y'>) {
    const floors = this.platforms.filter(d => p.x >= d.x && p.x <= d.x + d.w && d.y >= p.y - 1).map(d => d.y)
    return { x: p.x, y: Math.min(groundY, ...floors) }
  }
  private quarry(index: number) {
    const targets = this.players.filter(p => p.active)
    return targets.length ? this.footing(targets[index % targets.length]) : { x: near - 60, y: groundY }
  }
  private fireCannon(reached: (at: number) => boolean) {
    const m = this.tank
    if (m.age < cannonTime.lock) m.aim = this.quarry(this.volley)
    if (reached(cannonTime.fire)) {
      this.volley++
      if (this.guns[0].life > 0 && m.aim) {
        const { x, y } = mainMuzzle(m)
        const a = Math.atan2(m.aim.y - y, m.aim.x - x)
        this.shells.push({ x, y, vx: Math.cos(a) * shellSpeed, vy: Math.sin(a) * shellSpeed, target: m.aim })
        this.cannonFlash = 0.12
        sfx.cannon()
      }
    }
    if (m.age >= cannonTime.end) this.start('idle')
  }
  private fireBurst(reached: (at: number) => boolean) {
    const m = this.tank
    if (m.age < burstTime.warn - 0.2) m.aim = this.quarry(this.volley)
    const x = m.x + machineGun.x
    const y = groundY + machineGun.y
    // 平时贴地平射，趴下可躲；目标在钢架上时抬高枪口。
    const angle = m.aim && m.aim.y < groundY - 10 ? Math.atan2(m.aim.y - 19 - y, m.aim.x - x) : Math.PI
    for (let i = 0; i < burstTime.shots; i++)
      if (reached(burstTime.warn + i * burstTime.gap) && this.guns[1].life > 0) {
        this.shoot(x, y, angle, burstSpeed, true)
        sfx.enemyShot()
      }
    if (m.age < burstTime.end) return
    this.volley++
    this.start('idle')
  }
  private fireMortar(reached: (at: number) => boolean) {
    for (let i = 0; i < 3; i++)
      if (reached(0.2 + i * mortarTime.gap)) {
        // 以玩家为中心铺开，停在原地或只挪一小步都会被砸中。
        const { x, y } = this.quarry(this.volley)
        const spot = Math.max(this.cam + 10, x + mortarSpread[i])
        this.mortars.push({ ...this.footing({ x: spot, y }), age: 0 })
        sfx.droneShot()
      }
    if (this.tank.age < mortarTime.end) return
    this.volley++
    this.start('idle')
  }
  private ram(reached: (at: number) => boolean) {
    const m = this.tank
    const stop = chargeTime.rev + chargeTime.run
    m.x = chargeX(m)
    if (charging(m) || reached(stop))
      for (const p of this.players) if (p.x > m.x - 10 && p.y > groundY + hullTop) this.damage(p)
    if (reached(stop)) {
      this.shake = 0.24
      this.burst(m.x - 6, groundY - 8, 24, sfx.press)
      // 震落闸门上的冰锥，砸向玩家当前位置。
      for (const p of this.players)
        if (p.active) this.icicles.push({ x: p.x, lead: 0, top: ceiling, floor: this.footing(p).y, age: 0, life: 2, hit: 0 })
    }
    // 末阶段第一次冲撞后很快倒车再冲。
    if (m.charges && m.age >= stop + 0.5) this.start('idle')
    else if (stalled(m) && m.age >= stop + chargeTime.stall) this.start('idle')
  }
  private blast(x: number, y: number, half: number, rise: number) {
    this.burst(x, y - 8, 30)
    for (const p of this.players) if (Math.abs(p.x - x) < half && p.y > y - rise && p.y < y + 12) this.damage(p)
  }
  private updateShells(dt: number) {
    this.shells = this.shells.filter(s => {
      s.x += s.vx * dt
      s.y += s.vy * dt
      if (s.y < s.target.y) return true
      this.blast(s.target.x, s.target.y, shellHalf, shellRise)
      return false
    })
  }
  private updateMortars(dt: number) {
    this.mortars = this.mortars.filter(s => {
      if (s.age < mortarTime.hover && s.age + dt >= mortarTime.hover) sfx.whoosh()
      s.age += dt
      if (s.age < mortarTime.hover + mortarTime.fall) return true
      this.blast(s.x, s.y, mortarHalf, mortarRise)
      return false
    })
  }
  protected onPhaseChange() {
    this.routine = 0
  }
  protected explode(sound: () => void) {
    const sink = fortSink(this.finale)
    this.burst(this.tank.x + Math.random() * tankWidth * 0.9, groundY - 14 - Math.random() * 80 * (1 - sink * 0.8), 44, sound)
  }
  protected hitBoss(damage: number, x: number, y: number) {
    super.hitBoss(damage, x, y)
    if (this.boss) return
    this.shells = []
    this.mortars = []
    this.icicles = []
  }

  // ───── 通关离场 ─────
  // 闸门打开的程度，0 合拢，1 全开。
  get gateOpen() {
    return smooth(clamp01((this.finale - this.sunkAt) / gate.open))
  }
  protected updateExit(dt: number) {
    // 倒下时还在刮的暴雪照常吹完，不挡住闸门。
    if (this.snow) this.storm += dt
    if (this.leaving && this.finale - dt < this.sunkAt) sfx.gateSlide()
    super.updateExit(dt)
  }

  // ───── 接触与命中 ─────
  protected touchesHazard(player: Player) {
    return this.beasts.some(
      b =>
        b.life > 0 && b.state !== 'hide' && b.state !== 'rise' &&
        Math.abs(b.x - player.x) < 19 && player.y > b.y - 24 && player.y - (player.low ? 12 : 30) < b.y,
    )
  }
  protected scorch(x: number, y: number, radius: number, b: Bullet) {
    for (const u of this.beasts) {
      if (u.life <= 0 || u.state === 'hide' || Math.hypot(u.x - x, u.y - y) >= radius) continue
      u.life = 0
      this.award(b, beastSpec.points)
      this.burst(u.x, u.y - 14)
    }
  }
  protected hitMachinery(b: Bullet) {
    const spike = this.icicles.find(i => Math.abs(i.x - b.x) < 8 && b.y > icicleTip(i) - 34 && b.y < icicleTip(i))
    if (spike) {
      if (this.strike(spike, b, 0)) {
        this.shatter(spike.x, icicleTip(spike) - 12)
        this.icicles.splice(this.icicles.indexOf(spike), 1)
      }
      return true
    }
    const beast = this.beasts.find(
      u => u.life > 0 && u.state !== 'hide' && Math.abs(u.x - b.x) < 21 && b.y > u.y - (u.state === 'rise' ? 18 : 34) && b.y <= u.y,
    )
    if (!beast) return false
    if (this.strike(beast, b, beastSpec.points)) this.burst(beast.x, beast.y - 14, 18)
    return true
  }
  // 车身挡弹，只有护盖打开时的车首核心扣血，主炮和机枪可单独击毁。
  protected hitArmor(b: Bullet) {
    if (!this.inFort) return false
    const m = this.tank
    const x = b.x - m.x
    const y = b.y - groundY
    const dx = core.x - x
    const dy = core.y - y
    const open = shutter(m) === 1
    if (open && Math.hypot(dx, dy) < coreRadius) {
      this.hitBoss(b.damage, m.x + core.x, groundY + core.y)
      return true
    }
    // 朝着核心飞的子弹放行，等它实际到达。
    const speed = Math.hypot(b.vx, b.vy) || 1
    if (open && dx * b.vx + dy * b.vy > 0 && Math.abs(dx * b.vy - dy * b.vx) / speed < coreRadius) return false
    const muzzle = mainMuzzle(m)
    if (this.guns[0].life > 0 && nearBarrel(b, { x: m.x + mainPivot.x, y: groundY + mainPivot.y }, muzzle)) {
      this.hitBossGun(this.guns[0], b, m.x + mainPivot.x - 20, groundY + mainPivot.y)
      return true
    }
    if (this.guns[1].life > 0 && Math.abs(x - machineGun.x) < 12 && Math.abs(y - machineGun.y) < 14) {
      this.hitBossGun(this.guns[1], b, m.x + machineGun.x, groundY + machineGun.y)
      return true
    }
    if (!armor.some(([l, t, r, bottom]) => x >= l && x <= r && y >= t && y <= bottom)) return false
    sfx.impact(true)
    return true
  }
}

// 冰锥尖端的高度。
export function icicleTip(i: Pick<Icicle, 'top' | 'floor' | 'age'>) {
  const t = Math.max(0, i.age - icicleShake)
  return Math.min(i.floor, i.top + 32 + (icicleGravity * t * t) / 2)
}
// 子弹是否碰到炮管（线段，半宽 8）。
function nearBarrel(b: Bullet, from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const t = Math.max(0, Math.min(1, ((b.x - from.x) * dx + (b.y - from.y) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(b.x - from.x - dx * t, b.y - from.y - dy * t) < 8
}
