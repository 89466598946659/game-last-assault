import * as sfx from '../../audio'
import { H, W, clamp01, collapseDelay, exitRun, gravity, groundY, maxScroll, noWater, smooth } from '../../game/constants'
import { fortSink, owlGuns, owlSides } from '../../game/geometry'
import { ferryPush, sail, type Ferry } from '../../game/ferry'
import type { Platform } from '../../game/layout'
import type { Player } from '../../game/player'
import { Run, leapSpeed, type Bullet } from '../../game/run'
import { Post, bossHp, bossGun, bossGunLife, drone, eagleSpec, guard, turret, type Guard } from '../../game/units'
import { openingNotice } from '../../story'
import {
  ascent,
  cliffItems,
  crumbleLayers,
  crumbleTime,
  eagleGates,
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
  regrowTime,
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
// 增援的箭头预警时间。
const raidWarning = 1
// 夜枭齐射前锁定落点的时间。
const lockTime = 0.85
const owlReloads = [1.85, 1.72, 1.52]
const owlShotSpeed = 102
// 夜枭左右平移的幅度和快慢，每次飞到两端停留 swayRest 秒再折返。
const swayWidth = 135
const swaySpeed = 0.93
const swayRest = 0.5
// 炮口与机腹核心的判定半径。
const gunRadius = 13
const coreRadius = 17
// 落石悬在上方抖动的时间，以及悬停处到画面顶部的距离：左侧要避开 HUD。
const rockShake = 1
const rockHang = (x: number) => (x < 160 ? 56 : 32)
// 机腹火圈：蓄力时间、各阶段间隔、最大半径、张开用时、下落速度和火环半厚。
export const ringCharge = 0.75
const ringReloads = [5.2, 4.8, 4.6]
export const ringSize = 25
const ringGrow = 0.45
const ringSpeed = 78
const ringHalf = 3.5
// 火圈落地后余火持续的时间。双炮全毁后火圈加快。
export const ringBurn = 0.7
const ringRage = 0.85
// 机腹护盖：聚火时滑开，喷完最后一圈后再敞开 vent 秒散热，双炮全毁后多敞开 ventBonus 秒。
// 换阶段时立刻合上，下一圈火至少等 regroup 秒，让新阶段的招式先出场。
const ventTime = [2.5, 2.4, 2.1]
// 不能再加：双炮全毁后火圈间隔变短，再长护盖就合不上了。
const ventBonus = 0.5
const hatchTime = 0.18
const regroup = 2.6
// 护航无人机：第二阶段起在两侧各一架，从画面上方降下，全部击落后隔一段时间再来。
const escortBases = [52, W - 52]
const escortHeight = 88
const escortDrop = 110
const escortReloads = [Infinity, 7, 6]

// 火圈张开的半径，绘制与伤害共用。
export const ringRadius = (age: number) => 5 + (ringSize - 5) * smooth(clamp01(age / ringGrow))

// 崖鹰悬停处：在目标斜上方，side 为横向距离，y 为到画面顶部的距离。俯冲要够陡，横移才躲得开。
const perch = { side: 88, y: 58, margin: 26 }
export type Eagle = {
  x: number; y: number; face: number; life: number; hit: number; wait: number; age: number
  // 从哪一侧起飞，还剩几次俯冲。
  side: number; dives: number
  state: 'enter' | 'poise' | 'dive' | 'climb' | 'leave'
  aim: { x: number; y: number }; vx: number; vy: number
}
// 第三关：向上攀爬，没有落水和油桶。往复平台、崩裂岩台、落石、崖鹰、机枪哨位、固定炮台和武装飞行器「夜枭」。
export class CanyonRun extends Run {
  readonly walksOff = true
  // 小队到达过的最高层。
  tier = 0
  // wait 大于 0 时悬在上方抖动，spin 为下落时的转角。
  rocks: { x: number; y: number; vy: number; wait: number; stop: number; spin: number }[] = []
  readonly movers: Ferry[]
  // 崩裂岩台。age 小于 0 为未踩过，塌落后 gone 为恢复前的剩余时间。
  readonly crumbles: { deck: Platform; age: number; gone: number }[]
  eagles: Eagle[] = []
  private flock = 0
  // 机腹喷出的火圈。burn 大于 0 表示已落地，为余火的剩余时间。
  rings: { x: number; y: number; age: number; burn: number }[] = []
  ringWait = 3
  // 末阶段连喷两圈，还没喷出的圈数。
  private ringsLeft = 0
  // 护盖的开合，0 关 1 开，过半才能打到核心。vent 为喷火后继续敞开的剩余时间。
  hatch = 0
  private vent = 0
  private escortWait = 0
  // 夜枭保持固定高度，只左右平移。
  // sway 为平移的相位，rest 为在端点还要停留的时间，time 只用于尾焰动画。
  owl = { x: W / 2, y: summit - 110, time: 0, sway: 0, rest: 0 }
  // 齐射锁定的横坐标，未锁定时为空。
  lockX?: number
  private gate = 0
  // 正在预警的增援：落脚层和冲入方向。
  incoming?: { layer: number; dir: number }
  private raidWait = raidWarning
  protected readonly waterline = noWater

  constructor(duo: boolean) {
    // 只有机腹核心会扣血。登顶前有机枪补给，按单人和双人火力分别设定血量。
    super(3, duo, openingNotice(3), bossHp.owl[duo ? 'duo' : 'solo'])
    this.guns = owlSides.map(() => bossGun(bossGunLife.owl[duo ? 'duo' : 'solo']))
    this.camY = viewAt(0)
    // 从高到低排列，跑道底板先画，不盖住它下方的石阶。
    this.platforms = [...ledges, ...outposts, ...turretPosts].map(p => ({ ...p })).sort((a, b) => a.y - b.y)
    // 跑道多铺出一段，通关后走出画面时不会踩空。
    this.platforms.find(p => p.y === summit)!.w += exitRun
    this.movers = movers.map(({ layer, from, to }) => ({
      deck: this.platforms.find(p => p.y === heightAt(layer) && p.w === ledgeWidth.mover)!, from, to, period: moverPeriod, vx: 0,
    }))
    this.crumbles = crumbleLayers.map(i => ({
      deck: this.platforms.find(p => p.y === ledges[i].y && p.x === ledges[i].x)!, age: -1, gone: 0,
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
    return this.leaving ? W + exitRun : W - 10
  }
  // 最上一层的敌人会被 HUD 挡住上半身，再降一层完整露出后才开火。
  protected engages(e: { y: number; runDir?: number }) {
    if (e.runDir) return !this.inFort
    // 登顶后下方的守军已在画面外，只剩护航无人机。
    return e.y >= this.camY + 60 && e.y <= this.camY + 265
  }
  // 平台先移动，再结算玩家的站立和随行。
  step(dt: number) {
    for (const m of this.movers) sail(m, this.time + dt, dt)
    if (this.boss > 0) this.updateCrumbles(dt)
    super.step(dt)
  }
  // 踩上后开始掉屑，时间一到整块塌落，过一会儿恢复，掉队的人不会被困住。
  private updateCrumbles(dt: number) {
    for (const c of this.crumbles) {
      const { deck } = c
      if (c.gone > 0) {
        c.gone -= dt
        if (c.gone <= 0) this.mend(c)
        continue
      }
      if (c.age < 0) {
        // 刚复活的人站上来先不塌，留出看清局面的时间。
        if (!this.players.some(p => p.active && p.protection <= 0 && p.floor === deck.y && p.x >= deck.x - 4 && p.x <= deck.x + deck.w + 4)) continue
        c.age = 0
        sfx.crack()
      }
      c.age += dt
      if (Math.random() < dt * 20) this.debris(deck.x + Math.random() * deck.w, deck.y + 16, 'dust')
      if (c.age < crumbleTime) continue
      c.gone = regrowTime
      deck.timer = Infinity
      for (const at of [0.2, 0.5, 0.8]) this.debris(deck.x + deck.w * at, deck.y + 8, 'dust')
      sfx.stone()
    }
  }
  private mend(c: CanyonRun['crumbles'][number]) {
    c.age = -1
    c.gone = 0
    c.deck.timer = -1
  }
  protected drift(player: Player) {
    return ferryPush(this.movers, player) ?? 0
  }
  // 某一层主路的落脚点，往复平台取当前位置。
  private footholdAt(tier: number) {
    return this.movers.find(m => m.deck.y === ledges[tier].y)?.deck ?? ledges[tier]
  }
  toBoss() {
    this.tier = ledges.length - 1
    this.camY = viewAt(this.tier)
    this.muster(200, summit)
  }
  protected canDrop(player: Player) {
    return player.floor !== summit
  }
  protected explode(sound: () => void) {
    this.burst(this.owl.x + Math.random() * 90 - 45, this.owl.y + 110 * fortSink(this.finale), 42, sound)
  }
  // 换炮型时重新给足读招时间，已经锁定的齐射仍按原计划完成。
  protected onPhaseChange() {
    if (this.lockX === undefined) this.bossWait = Math.max(this.bossWait, 0.94)
    this.vent = this.ringsLeft = 0
    this.ringWait = regroup
    this.escortWait = 0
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
      this.eagles.length = 0
      this.updateOwl(dt)
      this.updateRings(dt)
      this.updateEscorts(dt)
      return
    }
    this.updateRocks(dt, safe.y + rise)
    this.updateEagles(dt)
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
  // 在已到达的几层主路里挑靠左的岩台，不高于最高层。往复平台会移开，没有别的选择时才用。
  protected redeploy(player: Player) {
    const goal = this.respawnX(player)
    const spots = [0, 1, 2]
      .map(n => this.tier - n)
      .filter(tier => tier >= 0)
      .map(tier => {
        const deck = this.footholdAt(tier)
        const inset = Math.min(20, deck.w / 2)
        const near = Math.max(deck.x + inset, Math.min(deck.x + deck.w - inset, goal))
        const free = this.vacant(near, deck.y, deck.x + inset, deck.x + deck.w - inset)
        const x = free ?? near
        const mover = this.movers.some(m => m.deck === deck)
        return { x: mover ? deck.x + deck.w / 2 : x, y: deck.y, cost: Math.abs(x - goal) + (mover ? W : 0) + (free === undefined ? W : 0) }
      })
      // 离画面底部太近的岩台，镜头稍一上移就会把人甩下。
      .filter((s, i) => !i || s.y < this.camY + fallLine - rise)
    const spot = spots.reduce((a, b) => (b.cost < a.cost ? b : a))
    player.x = spot.x
    player.y = spot.y
    // 落脚处的裂台先恢复完整，不会一复活就塌。
    for (const c of this.crumbles) if (c.deck.y >= player.y - 1 && c.deck.y < player.y + rise + 1) this.mend(c)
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
    this.pursue(e, dt)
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

  // ───── 崖鹰 ─────
  private updateEagles(dt: number) {
    while (this.flock < eagleGates.length && this.tier >= eagleGates[this.flock]) {
      const side = this.flock % 2 ? 1 : -1
      this.eagles.push({
        x: side < 0 ? -24 : W + 24, y: this.camY + 30, face: -side, life: eagleSpec.life, hit: 0, wait: 0, age: 0,
        side, dives: eagleSpec.dives, state: 'enter', aim: { x: 0, y: 0 }, vx: 0, vy: 0,
      })
      this.flock++
      sfx.screech()
    }
    this.eagles = this.eagles.filter(e => {
      e.hit -= dt
      e.age += dt
      e.wait -= dt
      if (e.life <= 0) return false
      const target = this.target(e.x)
      const post = { x: Math.max(perch.margin, Math.min(W - perch.margin, target.x + e.side * perch.side)), y: this.camY + perch.y }
      if (e.state === 'enter' || e.state === 'climb') {
        // 飞向悬停点，越近越慢；镜头上移时跟着走。
        const dx = post.x - e.x
        const dy = post.y - e.y
        const d = Math.hypot(dx, dy)
        const move = Math.min(d, Math.max(60, Math.min(190, d * 2.4)) * dt)
        if (d > 0) {
          e.x += (dx / d) * move
          e.y += (dy / d) * move
        }
        if (Math.abs(dx) > 4) e.face = Math.sign(dx)
        if (d > 4) return true
        e.state = 'poise'
        e.wait = eagleSpec.poise
        e.aim = { x: NaN, y: NaN }
        return true
      }
      if (e.state === 'poise') {
        e.y += Math.max(-170 * dt, Math.min(170 * dt, post.y - e.y))
        if (Number.isNaN(e.aim.x)) {
          e.x += Math.max(-120 * dt, Math.min(120 * dt, post.x - e.x))
          e.face = Math.sign(target.x - e.x) || e.face
          if (e.wait <= eagleSpec.lock && target.active) e.aim = { x: target.x, y: target.y - 14 }
        }
        // 目标正在复活时继续盘旋。
        if (e.wait > 0 || Number.isNaN(e.aim.x)) return true
        const angle = Math.atan2(e.aim.y - e.y, e.aim.x - e.x)
        e.vx = Math.cos(angle) * eagleSpec.dive
        e.vy = Math.sin(angle) * eagleSpec.dive
        e.face = Math.sign(e.vx) || e.face
        e.state = 'dive'
        e.wait = (Math.hypot(e.aim.x - e.x, e.aim.y - e.y) + 10) / eagleSpec.dive
        e.dives--
        sfx.swoop()
        return true
      }
      if (e.state === 'dive') {
        e.x += e.vx * dt
        e.y += e.vy * dt
        if (e.wait > 0) return true
        e.side = e.vx > 0 ? 1 : -1
        e.state = e.dives > 0 ? 'climb' : 'leave'
        return true
      }
      e.x += e.face * 130 * dt
      e.y -= 150 * dt
      return e.x > -40 && e.x < W + 40 && e.y > this.camY - 40
    })
  }
  protected touchesHazard(player: Player) {
    return this.eagles.some(
      e => e.state === 'dive' && Math.abs(e.x - player.x) < 12 && e.y > player.y - (player.low ? 14 : 32) && e.y < player.y + 5,
    )
  }
  private hitEagle(b: Bullet) {
    const e = this.eagles.find(e => e.life > 0 && Math.abs(e.x - b.x) < 17 && Math.abs(e.y - b.y) < 13)
    if (!e) return false
    if (this.strike(e, b, eagleSpec.points, () => sfx.impact(false))) this.blasts.push({ x: e.x, y: e.y, size: 32, progress: 0 })
    return true
  }
  private shatter(rock: { x: number; y: number }) {
    this.debris(rock.x, rock.y, 'dust')
    sfx.stone()
  }
  private updateOwl(dt: number) {
    const owl = this.owl
    const phase = this.phase
    owl.time += dt
    if (owl.rest > 0) owl.rest -= dt
    else {
      const side = Math.cos(owl.sway)
      owl.sway += swaySpeed * dt
      if (side * Math.cos(owl.sway) <= 0) owl.rest = swayRest
    }
    owl.x = W / 2 + Math.sin(owl.sway) * swayWidth
    this.bossWait -= dt
    // 第二阶段隔轮锁定，最后阶段每轮锁定。按用户要求不画瞄准线和落点圈，听到警报、看到炮口亮灯后横移脱离。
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
      const disarmed = this.guns.every(gun => gun.life <= 0)
      this.ringWait = this.ringsLeft ? 1 : ringReloads[this.phase] * (disarmed ? ringRage : 1)
      if (!this.ringsLeft) this.vent = ventTime[this.phase] + (disarmed ? ventBonus : 0)
    } else this.vent -= dt
    const open = this.ringWait <= ringCharge || this.ringsLeft > 0 || this.vent > 0
    this.hatch = clamp01(this.hatch + (open ? dt : -dt) / hatchTime)
    this.rings = this.rings.filter(ring => {
      if (ring.burn > 0) {
        ring.burn -= dt
        for (const p of this.players)
          if (Math.abs(p.x - ring.x) < ringSize - 3 && p.y > summit - 6) this.damage(p)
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
      this.shake = 0.06
      this.burst(ring.x, summit - 3, 12)
      return true
    })
  }

  // ───── 护航无人机 ─────
  private updateEscorts(dt: number) {
    this.drones = this.drones.filter(d => d.life > 0)
    for (const d of this.drones) d.alt = Math.min(summit - escortHeight, d.alt + escortDrop * dt)
    if (!this.phase || this.drones.length) return
    this.escortWait -= dt
    if (this.escortWait > 0) return
    this.escortWait = escortReloads[this.phase]
    // 两架错开开火。
    this.drones = escortBases.map((x, i) => ({ ...drone(x, this.camY - 20), wait: 1.9 + i * 1.1 }))
  }

  protected hits(b: Bullet) {
    return this.hitRock(b) || this.hitEagle(b) || this.hitDrone(b) || this.hitOwl(b) || this.hitTurret(b) || this.hitGuard(b)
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
      // 护盖合着时只挡弹。
      if (this.hatch <= 0.5) sfx.impact(true)
      else this.hitBoss(b.damage, x, y)
      if (!this.boss)
        for (const d of this.drones.splice(0)) this.burst(d.x, d.y)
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
