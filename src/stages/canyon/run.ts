import * as sfx from '../../audio'
import { W, groundY, noWater } from '../../game/constants'
import { fortSink, owlGuns, owlSides } from '../../game/geometry'
import type { Player } from '../../game/player'
import { Run, type Bullet } from '../../game/run'
import { Post, bossBarHp, bossGun, guard } from '../../game/units'
import { openingNotice } from '../../story'
import { ascent, cliffItems, ledges, milestones, outposts, rise, rockGates, summit } from './layout'

// 低于画面顶部这么多像素视为掉出画面。
const fallLine = 260
// 夜枭齐射前锁定落点的时间。
const lockTime = 0.85
const owlReloads = [1.85, 1.72, 1.52]
const owlShotSpeed = 102
// 炮口与机腹核心的判定半径。
const gunRadius = 13
const coreRadius = 17

// 第三关：向上攀爬，没有水面、油桶和增援。落石、机枪哨位和武装飞行器「夜枭」。
export class CanyonRun extends Run {
  // 小队到达过的最高层。
  tier = 0
  rocks: { x: number; y: number; vy: number; wait: number; stop: number }[] = []
  // 夜枭保持固定高度，只左右平移。
  owl = { x: W / 2, y: summit - 110, time: 0 }
  // 齐射锁定的横坐标，未锁定时为空。
  lockX?: number
  private gate = 0
  protected readonly waterline = noWater
  protected readonly bulletFloor = 267

  constructor(duo: boolean) {
    // 只有机腹核心会扣血。登顶前有机枪补给，按单人和双人火力分别设定血量。
    super(3, duo, openingNotice(3), duo ? bossBarHp.owl.duo : bossBarHp.owl.solo)
    this.guns = owlSides.map(bossGun)
    this.platforms = [...ledges, ...outposts].map(p => ({ ...p }))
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
  // 换炮型时重新给足读招时间，已经锁定的齐射仍按原计划完成。
  protected onPhaseChange() {
    if (this.lockX === undefined) this.bossWait = Math.max(this.bossWait, 0.94)
  }

  protected advance(dt: number) {
    // 只跟随已站稳的队员。
    for (const p of this.players) {
      if (!p.active || !p.floor) continue
      const next = Math.min(ledges.length - 1, Math.floor((groundY - p.y) / rise))
      if (next <= this.tier) continue
      this.tier = next
      const hint = milestones.get(next)
      if (hint) this.notify(hint, 1.65)
    }
    this.camY = Math.min(this.camY, Math.max(-this.tier * rise, this.camY - dt * 210))
    const safe = ledges[this.tier]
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
  private updateOwl(dt: number) {
    const owl = this.owl
    const phase = this.phase
    owl.time += dt
    owl.x = W / 2 + Math.sin(owl.time * 0.93) * 135
    this.bossWait -= dt
    // 第二阶段隔轮锁定，最后阶段每轮锁定。红标固定后可横移脱离。
    const armed = this.guns.some(gun => gun.life > 0)
    if (armed && phase && (phase === 2 || this.volley % 2 === 1) && this.bossWait <= lockTime && this.lockX === undefined) {
      this.lockX = this.target(owl.x).x
      sfx.alarm()
    }
    if (this.bossWait > 0) return
    const target = this.target(owl.x)
    this.volley++
    for (const [i, side] of owlSides.entries()) {
      if (this.guns[i].life <= 0) continue
      const x = owl.x + side * owlGuns.x
      const y = owl.y + owlGuns.y
      const aim = Math.atan2((this.lockX === undefined ? target.aimY : summit - 12) - y, (this.lockX ?? target.x) - x)
      const fan = phase === 2 ? [-0.38, 0, 0.38] : this.lockX !== undefined ? [-0.16, 0, 0.16] : [0]
      for (const d of fan) this.shoot(x, y, aim + d, owlShotSpeed, true)
    }
    this.lockX = undefined
    this.bossWait = owlReloads[phase]
    if (!armed) return
    this.cannonFlash = 0.1
    sfx.cannon()
  }

  protected hits(b: Bullet) {
    return this.hitRock(b) || this.hitOwl(b) || this.hitGuard(b)
  }
  private hitRock(b: Bullet) {
    const rock = this.rocks.find(r => r.wait <= 0 && Math.hypot(b.x - r.x, b.y - r.y) <= 13)
    if (!rock) return false
    this.rocks.splice(this.rocks.indexOf(rock), 1)
    this.shatter(rock)
    return true
  }
  private hitOwl(b: Bullet) {
    if (!this.inFort) return false
    const { x, y } = this.owl
    // 弹道朝着机腹核心时放行，等弹头实际到达核心。
    const dx = x - b.x
    const dy = y - b.y
    const speed = Math.hypot(b.vx, b.vy) || 1
    if (Math.hypot(dx, dy) < coreRadius) {
      this.hitBoss(b.damage, x, y)
      this.debris(b.x, b.y, 'hit')
      return true
    }
    if (dx * b.vx + dy * b.vy > 0 && Math.abs(dx * b.vy - dy * b.vx) / speed < coreRadius) return false
    const i = owlSides.findIndex(
      (side, i) => this.guns[i].life > 0 && Math.hypot(b.x - x - side * owlGuns.x, b.y - y - owlGuns.y) <= gunRadius,
    )
    if (i >= 0) {
      this.hitBossGun(this.guns[i], b, x + owlSides[i] * owlGuns.x, y + owlGuns.y)
      return true
    }
    if (((b.x - x) / 72) ** 2 + ((b.y - y + 9) / 22) ** 2 > 1) return false
    // 机身只挡弹，不扣血。
    this.debris(b.x, b.y, 'hit')
    sfx.impact(true)
    return true
  }
}
