import * as sfx from '../../audio'
import { H, W, clamp01, gravity, groundY, maxScroll, noWater, smooth } from '../../game/constants'
import { fortSink, owlGuns, owlSides } from '../../game/geometry'
import type { Platform } from '../../game/layout'
import type { Player } from '../../game/player'
import { Run, type Bullet } from '../../game/run'
import { Post, bossBarHp, bossGun, guard, turret, type Guard } from '../../game/units'
import { openingNotice } from '../../story'
import {
  ascent,
  cliffItems,
  heightAt,
  leapDir,
  ledgeWidth,
  ledges,
  milestones,
  moverPeriod,
  movers,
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
// 上升中的玩家高过这条线（到画面顶部的距离）时，镜头随之上移。
// 单人连续攀登时脚下石阶停在画面 191 处；双人时线更高，队友落后三层仍在画面内。
const climbLine = 176
const duoClimbLine = 120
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
// 落石悬在上方抖动的时间，以及悬停处到画面顶部的距离：左侧要避开 HUD。
const rockShake = 1
const rockHang = (x: number) => (x < 160 ? 56 : 32)
// 机腹火圈：蓄力时间、各阶段间隔、最大半径、张开用时、下落速度和火环半厚。
export const ringCharge = 0.75
const ringReloads = [3.6, 3.1, 2.6]
export const ringSize = 50
const ringGrow = 0.45
const ringSpeed = 78
const ringHalf = 7
// 火圈落地后余火持续的时间。双炮全毁后火圈加快。
export const ringBurn = 0.7
const ringRage = 0.75

// 火圈张开的半径，绘制与伤害共用。
export const ringRadius = (age: number) => 10 + (ringSize - 10) * smooth(clamp01(age / ringGrow))

// 第三关：向上攀爬，没有落水、油桶和增援。往复平台、落石、机枪哨位、固定炮台和武装飞行器「夜枭」。
export class CanyonRun extends Run {
  // 小队到达过的最高层。
  tier = 0
  // wait 大于 0 时悬在上方抖动，spin 为下落时的转角。
  rocks: { x: number; y: number; vy: number; wait: number; stop: number; spin: number }[] = []
  // 往复平台，vx 为当前速度，站在上面的人随之移动。
  readonly movers: { deck: Platform; from: number; to: number; vx: number }[]
  // 机腹喷出的火圈。burn 大于 0 表示已落地，为余火的剩余时间。
  rings: { x: number; y: number; age: number; burn: number }[] = []
  ringWait = 3
  // 末阶段连喷两圈，还没喷出的圈数。
  private ringsLeft = 0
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
    this.movers = movers.map(({ layer, from, to }) => ({
      deck: this.platforms.find(p => p.y === heightAt(layer) && p.w === ledgeWidth.mover)!, from, to, vx: 0,
    }))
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
  // 平台先移动，再结算玩家的站立和随行。
  step(dt: number) {
    for (const m of this.movers) {
      const x = m.from + ((m.to - m.from) * (1 - Math.cos(((this.time + dt) / moverPeriod) * Math.PI * 2))) / 2 - m.deck.w / 2
      m.vx = (x - m.deck.x) / dt
      m.deck.x = x
    }
    super.step(dt)
  }
  protected drift(player: Player) {
    return this.movers.find(({ deck }) => player.floor === deck.y && player.x >= deck.x - 6 && player.x <= deck.x + deck.w + 6)?.vx ?? 0
  }
  // 某一层主路的落脚点，往复平台取当前位置。
  private footholdAt(tier: number) {
    return this.movers.find(m => m.deck.y === ledges[tier].y)?.deck ?? ledges[tier]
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
    this.climb(dt)
    const safe = this.footholdAt(this.tier)
    for (const p of this.players) {
      if (!p.active || p.y < this.camY + fallLine) continue
      // 失足坠落和被队友带走的镜头甩下都算，不受复活保护。
      p.protection = 0
      this.damage(p)
    }
    this.raid(dt)
    if (this.inFort) {
      this.rocks.length = 0
      this.updateOwl(dt)
      this.updateRings(dt)
      return
    }
    this.updateRocks(dt, safe.y + rise)
  }
  // 与魂斗罗的瀑布关一致：跳起时镜头跟着上移，落回原地也不退回，掉出画面底部即死亡。
  private climb(dt: number) {
    const top = viewAt(ledges.length - 1)
    let goal = this.camY
    // 登顶后镜头自动升到首领战的位置。
    if (this.inFort) goal = Math.max(top, this.camY - 210 * dt)
    else
      for (const p of this.players)
        if (p.active && p.vy < 0) goal = Math.min(goal, Math.max(top, p.y - (this.mate(p) ? duoClimbLine : climbLine)))
    this.camY = Math.max(goal, this.camY - maxScroll * dt)
  }
  // 原位置下方没有落脚点时，回到已到达的最高一层，避免复活后接着坠亡。
  protected redeploy(player: Player) {
    const { x, y } = player
    // 往复平台会移开，不算原地的落脚点，改为落回平台中央。
    const footing = this.platforms.some(p => p.w !== ledgeWidth.mover && p.y >= y && p.y < this.camY + H && x >= p.x && x <= p.x + p.w)
    if (!footing) {
      const safe = this.footholdAt(this.tier)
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
      // 只选没被 HUD 挡住的层。
      const layer = [2, 3, 1].map(n => this.tier + n).find(n => leapDir(n) && heightAt(n) >= this.camY + 44)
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
      this.rocks.push({ x: p.x, y: this.camY + rockHang(p.x), vy: 0, wait: rockShake, stop, spin: 0 })
      this.gate++
      sfx.crack()
    }
    this.rocks = this.rocks.filter(r => {
      r.wait -= dt
      if (r.wait > 0) {
        if (Math.random() < dt * 16) this.debris(r.x, r.y + 8, 'dust')
        return true
      }
      r.vy += 540 * dt
      r.y += r.vy * dt
      r.spin += dt * 5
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

  // ───── 机腹火圈 ─────
  private updateRings(dt: number) {
    const before = this.ringWait
    // 齐射已经锁定时先不蓄力，避免两种攻击同时压过来。
    if (before > ringCharge && this.lockX !== undefined) this.ringWait = Math.max(ringCharge, before - dt)
    else this.ringWait -= dt
    if (before > ringCharge && this.ringWait <= ringCharge) sfx.engine()
    if (this.ringWait <= 0) {
      this.rings.push({ x: this.owl.x, y: this.owl.y, age: 0, burn: 0 })
      sfx.cannon()
      if (this.ringsLeft) this.ringsLeft--
      else this.ringsLeft = Number(this.phase === 2)
      const calm = this.guns.every(gun => gun.life <= 0) ? ringRage : 1
      this.ringWait = this.ringsLeft ? 1 : ringReloads[this.phase] * calm
    }
    this.rings = this.rings.filter(ring => {
      if (ring.burn > 0) {
        ring.burn -= dt
        for (const p of this.players)
          if (Math.abs(p.x - ring.x) < ringSize - 6 && p.y > summit - 12) this.damage(p)
        return ring.burn > 0
      }
      ring.age += dt
      ring.y += ringSpeed * dt
      const r = ringRadius(ring.age)
      // 只有火环本身伤人，按头、腰、脚三点判定。
      for (const p of this.players)
        if ([6, 20, p.low ? 10 : 34].some(h => Math.abs(Math.hypot(p.x - ring.x, p.y - h - ring.y) - r) < ringHalf)) this.damage(p)
      if (ring.y + r < summit) return true
      ring.burn = ringBurn
      this.shake = 0.12
      this.burst(ring.x, summit - 6, 24)
      return true
    })
  }

  protected hits(b: Bullet) {
    return this.hitRock(b) || this.hitOwl(b) || this.hitTurret(b) || this.hitGuard(b)
  }
  private hitRock(b: Bullet) {
    const rock = this.rocks.find(r => Math.hypot(b.x - r.x, b.y - r.y) <= 13)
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
