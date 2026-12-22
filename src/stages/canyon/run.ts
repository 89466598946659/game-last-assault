import * as sfx from '../../audio'
import { W, groundY, noWater } from '../../game/constants'
import { fortSink } from '../../game/geometry'
import type { Player } from '../../game/player'
import { Run, type Bullet } from '../../game/run'
import { GuardKind, Post, bossBarHp, guard, raiderSpec } from '../../game/units'
import { muzzle } from '../../render/actors'
import { openingNotice } from '../../story'
import {
  ascent,
  bankAngle,
  cliffItems,
  harness,
  ledges,
  liftStops,
  milestones,
  outposts,
  raiderSpawns,
  rise,
  rockGates,
  rotateOffset,
  summit,
} from './layout'

// 低于画面顶部这么多像素视为掉出画面。
const fallLine = 260
// 夜枭俯冲前锁定落点的时间。
const diveLock = 0.85
const owlReloads = [1.85, 1.72, 1.52]
const owlShotSpeed = 102

// 第三关：向上攀爬，没有水面、油桶和增援。货梯、落石、索降兵和武装飞行器「夜枭」。
export class CanyonRun extends Run {
  // 小队到达过的最高层。
  tier = 0
  lifts = liftStops.map(lift => ({ ...lift }))
  raiders = raiderSpawns.map(e => ({ ...e }))
  rocks: { x: number; y: number; vy: number; wait: number; stop: number }[] = []
  owl = { x: W / 2, y: summit - 120, time: 0 }
  // 俯冲锁定的横坐标，未锁定时为空。
  diveX?: number
  private diveRecovery = 0
  private gate = 0
  protected readonly waterline = noWater
  protected readonly bulletFloor = 267

  constructor(duo: boolean) {
    // 夜枭机腹有双倍伤害，登顶前又有机枪补给，分别按单人和双人火力留出俯冲窗口。
    super(3, duo, openingNotice(3), duo ? bossBarHp.owl.duo : bossBarHp.owl.solo)
    this.platforms = [...ledges, ...outposts].map(p => ({ ...p }))
    this.platforms.push(...this.lifts)
    this.items = cliffItems.map(item => ({ ...item }))
    this.enemies = outposts.map(p => guard(p.x + p.w / 2, p.y, 1.3, 0, Post.kneel))
  }
  get progress() {
    return -this.camY / ascent
  }
  get inFort() {
    return this.tier === ledges.length - 1
  }
  protected get rightEdge() {
    return W - 10
  }
  protected engages(e: { y: number }) {
    return !this.inFort && e.y >= this.camY + 40 && e.y <= this.camY + 265
  }
  protected canDrop(player: Player) {
    return player.floor !== summit
  }
  protected explode() {
    this.burst(this.owl.x + Math.random() * 90 - 45, this.owl.y + 110 * fortSink(this.finale), 42)
  }
  // 换炮型时重新给足读招时间，已经锁定的俯冲仍按原计划完成。
  protected onPhaseChange() {
    if (this.diveX === undefined) this.bossWait = Math.max(this.bossWait, 0.94)
  }

  protected advance(dt: number) {
    let height = this.tier * rise
    this.updateLifts(dt)
    // 只跟随已站稳的队员，货梯连续移动时不按层跳动。
    for (const p of this.players) {
      if (!p.active || !p.floor) continue
      height = Math.max(height, groundY - p.y)
      const next = Math.min(ledges.length - 1, Math.floor((groundY - p.y) / rise))
      if (next <= this.tier) continue
      this.tier = next
      const hint = milestones.get(next)
      if (hint) this.notify(hint, 1.65)
    }
    this.camY = Math.min(this.camY, Math.max(-height, this.camY - dt * 210))
    // 货梯在两层之间停留或失足时，避免把队员送回画面下缘以外。
    const safe = ledges[this.tier + (ledges[this.tier].y >= this.camY + fallLine ? 1 : 0)]
    for (const p of this.players) {
      if (!p.active || p.y < this.camY + fallLine) continue
      p.x = safe.x + safe.w / 2
      p.y = p.floor = safe.y
      p.vy = 0
      p.grace = 0.09
      p.protection = Math.max(1, p.protection)
    }
    if (this.inFort) {
      this.rocks.length = 0
      this.updateOwl(dt)
      return
    }
    this.updateRocks(dt, safe.y + 30)
    this.updateRaiders(dt)
  }
  // 玩家落地后再移动货梯。起跳、下穿和走出边缘的队员不会被吸回。
  private updateLifts(dt: number) {
    for (const lift of this.lifts) {
      if (lift.y === lift.top) continue
      const riders = this.players.filter(p => p.active && p.floor === lift.y && p.x >= lift.x && p.x <= lift.x + lift.w)
      if (lift.age < 0 && !riders.length) continue
      lift.age = Math.max(0, lift.age) + dt
      const t = Math.min(1, Math.max(0, (lift.age - 0.18) / 1.9))
      lift.y = lift.bottom + (lift.top - lift.bottom) * t * t * (3 - 2 * t)
      for (const p of riders) p.y = p.floor = lift.y
    }
  }
  private updateRocks(dt: number, stop: number) {
    if (this.gate < rockGates.length && this.tier >= rockGates[this.gate]) {
      const p = this.players.reduce((a, b) => (b.active && (!a.active || b.y < a.y) ? b : a))
      this.rocks.push({ x: p.x, y: this.camY - 12, vy: 55, wait: 0.95, stop })
      this.gate++
    }
    this.rocks = this.rocks.filter(r => {
      r.wait -= dt
      if (r.wait > 0) {
        r.y = this.camY - 12
        return true
      }
      r.vy += 540 * dt
      r.y += r.vy * dt
      const struck = this.players.find(
        p => p.active && Math.abs(p.x - r.x) <= 17 && r.y >= p.y - (p.low ? 22 : 43) && r.y <= p.y + 10,
      )
      if (!struck && r.y < r.stop && r.y <= this.camY + 265) return true
      if (struck) this.damage(struck)
      this.shatter(r)
      return false
    })
  }
  private shatter(rock: { x: number; y: number }) {
    this.debris(rock.x, rock.y, 'dust')
    sfx.stone()
  }
  private updateRaiders(dt: number) {
    for (const e of this.raiders) {
      if (e.life <= 0 || e.anchor < this.camY + 50 || e.anchor > this.camY + 280) continue
      e.active = true
      e.y = Math.min(e.anchor, e.y + dt * raiderSpec.descent)
      const p = this.target(e.x)
      if (e.kick <= 0) {
        e.face = Math.sign(p.x - e.x) || 1
        e.tilt = e.face * Math.atan2(p.aimY - e.y + harness, Math.abs(p.x - e.x)) * 0.38
      }
      e.kick = Math.max(0, e.kick - dt * 10)
      if (e.y < this.camY + 40) continue
      e.wait -= dt
      if (e.wait > 0) continue
      e.kick = 1
      const tip = muzzle(0, harness, e.face, 0, { kind: GuardKind.patrol, time: this.time, air: 1, kick: 1 })
      const offset = rotateOffset(tip.x, tip.y, e.tilt)
      const x = e.x + offset.x
      const y = e.y - harness + offset.y
      this.shoot(x, y, Math.atan2(p.aimY - y, p.x - x), raiderSpec.shotSpeed, true)
      // 每轮连开两枪。
      e.wait = ++e.shots % 2 ? 0.26 : 2.3
      sfx.enemyShot()
    }
  }
  private updateOwl(dt: number) {
    const owl = this.owl
    const phase = this.phase
    owl.time += dt
    owl.x = W / 2 + Math.sin(owl.time * 0.93) * 135
    this.bossWait -= dt
    // 第二阶段隔轮锁定，最后阶段每轮压低机身。红标固定后可横移脱离。
    if (phase && (phase === 2 || this.volley % 2 === 1) && this.bossWait <= diveLock && this.diveX === undefined) {
      this.diveX = this.target(owl.x).x
      sfx.alarm()
    }
    const dip = this.diveX !== undefined ? diveLock - this.bossWait : this.diveRecovery
    owl.y = summit - 110 + Math.sin(owl.time * 1.85) * 13 + 32 * Math.sin((Math.min(diveLock, dip) * Math.PI) / 1.7)
    this.diveRecovery = Math.max(0, this.diveRecovery - dt * 1.6)
    if (this.bossWait > 0) return
    const target = this.target(owl.x)
    this.volley++
    for (const side of [-1, 1]) {
      const offset = rotateOffset(side * 42, 8, bankAngle(owl.time))
      const x = owl.x + offset.x,
        y = owl.y + offset.y
      const aim = Math.atan2((this.diveX === undefined ? target.aimY : summit - 12) - y, (this.diveX ?? target.x) - x)
      const fan = phase === 2 ? [-0.38, 0, 0.38] : this.diveX !== undefined ? [-0.16, 0, 0.16] : [0]
      for (const d of fan) this.shoot(x, y, aim + d, owlShotSpeed, true)
    }
    if (this.diveX !== undefined) this.diveRecovery = diveLock
    this.diveX = undefined
    this.bossWait = owlReloads[phase]
    this.cannonFlash = 0.1
    sfx.cannon()
  }

  protected hits(b: Bullet) {
    return this.hitRock(b) || this.hitRaider(b) || this.hitOwl(b) || this.hitGuard(b)
  }
  private hitRock(b: Bullet) {
    const rock = this.rocks.find(r => r.wait <= 0 && Math.hypot(b.x - r.x, b.y - r.y) <= 13)
    if (!rock) return false
    this.rocks.splice(this.rocks.indexOf(rock), 1)
    this.shatter(rock)
    return true
  }
  private hitRaider(b: Bullet) {
    for (const e of this.raiders) {
      if (!e.active || e.life <= 0) continue
      const hit = rotateOffset(b.x - e.x, b.y - e.y + harness, -e.tilt)
      if (Math.abs(hit.x) > 11 || Math.abs(hit.y - 5) > 20) continue
      e.life -= b.damage
      this.debris(b.x, b.y, 'hit')
      if (e.life <= 0) {
        this.award(b, raiderSpec.points)
        this.burst(e.x, e.y - 16)
      }
      return true
    }
    return false
  }
  private hitOwl(b: Bullet) {
    if (!this.inFort) return false
    const { x, y, time } = this.owl
    const local = rotateOffset(b.x - x, b.y - y, -bankAngle(time))
    if ((local.x / 72) ** 2 + ((local.y + 9) / 22) ** 2 > 1) return false
    // 机腹核心受到双倍伤害。
    const core = Math.hypot(b.x - x, b.y - y) < 17
    this.hitBoss(core ? b.damage * 2 : b.damage, x, y, core)
    this.debris(b.x, b.y, 'hit')
    return true
  }
}
