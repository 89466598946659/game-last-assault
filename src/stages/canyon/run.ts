import * as sfx from '../../audio'
import { H, W, gravity, groundY, noWater } from '../../game/constants'
import { fortSink, owlGuns, owlSides } from '../../game/geometry'
import type { Player } from '../../game/player'
import { Run, type Bullet } from '../../game/run'
import { Post, bossBarHp, bossGun, guard, turret, type Guard } from '../../game/units'
import { openingNotice } from '../../story'
import {
  ascent,
  cliffItems,
  leapDir,
  ledges,
  milestones,
  outposts,
  patrols,
  raids,
  rise,
  rockGates,
  summit,
  turretPosts,
  viewAt,
} from './layout'

// 脚底低于画面顶部这么多像素即坠亡。画面外的下一层在 287，不会先踩到它。
const fallLine = H + 12
// 增援的奔跑和腾空速度，以及箭头预警时间。
const raiderSpeed = 105
const leapSpeed = 170
const raidWarning = 1
// 夜枭齐射前锁定落点的时间。
const lockTime = 0.85
const owlReloads = [1.85, 1.72, 1.52]
const owlShotSpeed = 102
// 炮口与机腹核心的判定半径。
const gunRadius = 13
const coreRadius = 17

// 第三关：向上攀爬，没有水面、油桶和增援。落石、机枪哨位、固定炮台和武装飞行器「夜枭」。
export class CanyonRun extends Run {
  // 小队到达过的最高层。
  tier = 0
  rocks: { x: number; y: number; vy: number; wait: number; stop: number }[] = []
  // 夜枭保持固定高度，只左右平移。
  owl = { x: W / 2, y: summit - 110, time: 0 }
  // 齐射锁定的横坐标，未锁定时为空。
  lockX?: number
  private gate = 0
  // 正在预警的增援：落脚层和冲入方向。
  incoming?: { layer: number; dir: number }
  private raidWait = raidWarning
  protected readonly waterline = noWater
  protected readonly bulletFloor = 267

  constructor(duo: boolean) {
    // 只有机腹核心会扣血。登顶前有机枪补给，按单人和双人火力分别设定血量。
    super(3, duo, openingNotice(3), duo ? bossBarHp.owl.duo : bossBarHp.owl.solo)
    this.guns = owlSides.map(bossGun)
    this.camY = viewAt(0)
    // 从高到低排列，跑道底板先画，不盖住它下方的石阶。
    this.platforms = [...ledges, ...outposts, ...turretPosts].map(p => ({ ...p })).sort((a, b) => a.y - b.y)
    this.items = cliffItems.map(item => ({ ...item }))
    this.enemies = [
      ...outposts.map(p => guard(p.x + p.w / 2, p.y, 0.6, 0, Post.kneel)),
      ...patrols.map(([x, y]) => guard(x, y, 1.1)),
    ]
    // 攀爬时炮台只在画面里停留几秒，首发比横版关卡来得快。
    this.turrets = turretPosts.map(p => ({ ...turret(p.x + p.w / 2, p.y), wait: 0.7 }))
  }
  get progress() {
    return Math.max(0, -this.camY / ascent)
  }
  get inFort() {
    return this.tier === ledges.length - 1
  }
  protected get rightEdge() {
    return W - 10
  }
  // 最上一层的敌人会被 HUD 挡住上半身，再降一层完整露出后才开火。
  protected engages(e: { y: number; runDir?: number }) {
    if (e.runDir) return !this.inFort
    return !this.inFort && e.y >= this.camY + 60 && e.y <= this.camY + 265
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
    this.camY = Math.min(this.camY, Math.max(viewAt(this.tier), this.camY - dt * 210))
    const safe = ledges[this.tier]
    for (const p of this.players) {
      if (!p.active || p.y < this.camY + fallLine) continue
      if (p.floor && this.players.some(other => other !== p && other.active)) {
        // 站着没动，只是被队友带走了镜头：归队，不扣命。
        p.x = safe.x + safe.w / 2
        p.y = p.floor = safe.y
        p.protection = Math.max(1, p.protection)
        continue
      }
      // 坠落不受复活保护。
      p.protection = 0
      this.damage(p)
    }
    this.raid(dt)
    if (this.inFort) {
      this.rocks.length = 0
      this.updateOwl(dt)
      return
    }
    this.updateRocks(dt, safe.y + rise)
  }
  // 原位置下方没有落脚点时，回到已到达的最高一层，避免复活后接着坠亡。
  protected redeploy(player: Player) {
    const { x, y } = player
    const footing = this.platforms.some(p => p.y >= y && p.y < this.camY + H && x >= p.x && x <= p.x + p.w)
    if (!footing) {
      const safe = ledges[this.tier]
      player.x = safe.x + safe.w / 2
      player.y = safe.y
    }
    super.redeploy(player)
  }
  // 增援：先在屏幕边缘亮箭头，再从崖壁跃上岩台，沿石阶一路往下追。
  private raid(dt: number) {
    this.enemies = this.enemies.filter(
      e => !e.runDir || (!this.inFort && e.life > 0 && e.x > -30 && e.x < W + 30 && e.y < this.camY + H + 45),
    )
    if (this.tier < raids.from || this.tier > raids.until || !this.players.some(p => p.active)) {
      this.incoming = undefined
      return
    }
    if (this.enemies.filter(e => e.runDir).length >= raids.limit) return
    this.raidWait -= dt
    if (this.raidWait > raidWarning) return
    if (!this.incoming) {
      const layer = [2, 3, 1].map(n => this.tier + n).find(leapDir)
      if (!layer) return
      this.incoming = { layer, dir: leapDir(layer) }
      this.raidWait = raidWarning
    }
    if (this.raidWait > 0) return
    const { layer, dir } = this.incoming
    const ledge = ledges[layer]
    const x = dir > 0 ? -16 : W + 16
    // 从高处起跳，落点在岩台外沿内侧 24 像素。
    const flight = Math.abs((dir > 0 ? ledge.x + 24 : ledge.x + ledge.w - 24) - x) / leapSpeed
    const raider = guard(x, ledge.y - 40, 1.4, dir)
    raider.vy = 40 / flight - (gravity * flight) / 2
    this.enemies.push(raider)
    this.incoming = undefined
    this.raidWait = raids.interval
  }
  protected charge(e: Guard, dt: number) {
    const target = this.target(e.x)
    // 贴身时直接冲锋，不停下开枪。
    if (Math.hypot(target.x - e.x, target.y - e.y) < 70) e.wait = Infinity
    const footing = (y: number, to: number) => this.platforms.find(p => p.y >= y && p.y <= to && e.x >= p.x && e.x <= p.x + p.w)
    const grounded = !e.vy && footing(e.y, e.y)
    if (grounded && e.wait <= 0.5) return
    const dx = e.runDir * (grounded ? raiderSpeed : leapSpeed) * dt
    e.x += dx
    e.travel += Math.abs(dx) / 4
    if (grounded) return
    const from = e.y
    e.vy += gravity * dt
    e.y += e.vy * dt
    const floor = e.vy > 0 && footing(from, e.y)
    if (!floor) return
    e.y = floor.y
    e.vy = 0
    // 每次落地重新转向玩家。
    e.runDir = e.face = Math.sign(target.x - e.x) || e.runDir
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
    return this.hitRock(b) || this.hitOwl(b) || this.hitTurret(b) || this.hitGuard(b)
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
    sfx.impact(true)
    return true
  }
}
