import * as sfx from '../audio'
import { W, collapseDelay, exitRun, gravity, groundY, waterSurface, waterY } from './constants'
import { barrelHeight, barrelWidth, coreHeight, coreRadius, coreX, fortGuns, fortPortHeights, fortSink } from './geometry'
import { BRIDGE, STEEL, toPlatforms, type RouteLayout } from './layout'
import type { Player } from './player'
import { Run, type Bullet, type Landing } from './run'
import { Post, bunker, drone, guard, guardSpec, maxReinforcements, turret, type Guard } from './units'
import type { Supply } from './weapons'

// 吊箱的飞行高度，以及箱体中心到箱底的距离。
const flightY = 83
const crateHalf = 10
// 首领炮口的判定范围。高度含站在地面平射的弹道（比下炮高 13 像素）。
const gunReach = 8
const gunHalfHeight = 15

// 油桶爆炸的波及半径。
const barrelBlast = 94
// 离重生点多远以内有实地就不落在危桥上。
const respawnReach = 160

// 向右推进的横版关卡：镜头跟随、增援、空投、油桶，以及带圆形核心的固定首领。
export abstract class RouteRun extends Run {
  readonly layout: RouteLayout
  reinforcementWait = 4
  reinforcementDir = -1
  flight?: { x: number; y: number; age: number; cargo?: Supply }
  private nextFlight = 0
  private lastAdvance = 0
  private advanceX = 0
  protected readonly fixedGuardCount: number
  // 增援的同屏上限，关卡可按路段调整。
  protected reinforcementLimit = maxReinforcements
  // 两侧同时来敌时，屏幕两边都亮箭头。
  flanked = false

  constructor(stage: number, duo: boolean, openingText: string, fullHp: number, layout: RouteLayout) {
    super(stage, duo, openingText, fullHp)
    this.layout = layout
    this.platforms = toPlatforms(layout.terrain)
    this.barrels = layout.fuel.map(([x, y]) => ({ x, y, active: true }))
    this.drones = layout.drones.map(([x, y]) => drone(x, y))
    this.turrets = layout.turrets.map(([x, y]) => turret(x, y))
    this.bunkers = (layout.bunkers ?? []).map(([x, y]) => bunker(x, y))
    this.items = layout.drops.map(([x, y, gun]) => ({ x, y, gun, taken: false }))
    this.enemies = [
      ...layout.patrols.map(([x, y, post], i) => guard(x, y, 1.1 + (i % 3) * 0.38, 0, post)),
      ...(layout.rooftop ?? []).map(([x, y, wait]) => guard(x, y, wait, 0, Post.roof)),
    ]
    this.fixedGuardCount = this.enemies.length
  }

  // 镜头可到达的最右位置，推到这里即进入首领战。
  get camEnd() {
    return this.layout.length - W
  }
  get progress() {
    return this.cam / this.camEnd
  }
  get inFort() {
    return this.cam >= this.camEnd
  }
  // 首领沉没后不再挡路，自动离场时走到画面外为止。
  protected get rightEdge() {
    return this.leaving ? this.layout.length + exitRun : this.layout.bossX - 12
  }

  toBoss() {
    this.cam = this.advanceX = this.camEnd
    this.nextFlight = this.layout.flights?.length ?? 0
    // 只留首领身边的蹲射兵。阵亡的守军仍占位，增援按 fixedGuardCount 计数。
    for (const e of this.enemies) if (!e.rooftop) e.life = 0
    for (const d of this.drones) d.life = 0
    this.muster(this.cam + 64, this.roadY(this.cam + 64))
  }

  // 本关独有的机关，在镜头移动之后、增援之前执行。
  protected updateMachinery(_dt: number) {}

  protected leash(player: Player) {
    return this.tether(player, this.camEnd)
  }
  protected advance(dt: number) {
    this.follow(this.camEnd, dt)
    this.updateMachinery(dt)
    this.updateSupplies(dt)
    this.reinforce(dt)
  }
  protected announce(player: Player, previousX: number) {
    this.prompt(this.layout.hints, player, previousX)
  }
  protected explode(sound: () => void) {
    const { bossX } = this.layout
    const top = Math.min(groundY - 32, 100 + 180 * fortSink(this.finale, this.sinkDuration))
    this.burst(bossX + 5 + Math.random() * 94, top + Math.random() * (groundY - 16 - top), 48, sound)
  }

  // ───── 重生 ─────
  // 不能当重生点的危险地段，各关按机关补充。
  protected treacherous(_x: number) {
    return false
  }
  // 在画面内找离重生点最近的落脚点，取最上面一层。附近没有实地或钢架时才落在完好的危桥上，全无落脚处则落水。
  protected redeploy(player: Player) {
    const goal = this.respawnX(player)
    const left = this.cam + 16
    const right = Math.min(this.cam + W, this.rightEdge) - 16
    const landing = (x: number) => {
      const decks = this.platforms.filter(p => p.timer < collapseDelay && x >= p.x && x <= p.x + p.w)
      const top = decks.reduce<(typeof decks)[number] | undefined>((a, b) => (a && a.y <= b.y ? a : b), undefined)
      // 离边缘太近，落地前按着方向键就会掉下去。
      const firm = top && x >= top.x + 6 && x <= top.x + top.w - 6
      return firm && !this.treacherous(x) && !this.occupied(x, top.y) ? { y: top.y, bridge: top.type === BRIDGE } : undefined
    }
    const spots: Landing[] = []
    for (let x = left; x <= right; x += 4) {
      const spot = landing(x)
      if (spot) spots.push({ x, y: spot.y, cost: Math.abs(x - goal) + (spot.bridge ? respawnReach : 0) })
    }
    if (!this.settle(player, spots)) {
      player.x = goal
      player.y = this.waterline
    }
    super.redeploy(player)
  }

  // ───── 空投 ─────
  private updateSupplies(dt: number) {
    const flights = this.layout.flights ?? []
    const route = flights[this.nextFlight]
    if (!this.flight && route && this.cam >= route.at) {
      this.flight = { x: this.cam + 545, y: flightY, age: 0, cargo: route.gun }
      this.nextFlight++
    }
    const plane = this.flight
    if (plane) {
      plane.age += dt
      plane.x -= (plane.cargo ? 78 : 145) * dt
      plane.y = flightY + flights[this.nextFlight - 1].wave * Math.sin(plane.age * 2.5)
      if (plane.x < this.cam - 65) this.flight = undefined
    }
    // 以箱底扫过的高度找最近的承托面。桥面塌陷后继续落到水面。
    for (const item of this.items) {
      if (item.taken || item.vy === undefined) continue
      const bottom = item.y + crateHalf
      let surface = waterSurface
      for (const p of this.platforms) {
        if (p.timer >= collapseDelay || item.x < p.x || item.x >= p.x + p.w || p.y < bottom) continue
        surface = Math.min(surface, p.y)
      }
      item.vy += 480 * dt
      item.y = Math.min(surface - crateHalf, item.y + item.vy * dt)
      if (item.y === surface - crateHalf) item.vy = 0
    }
  }

  // ───── 增援 ─────
  // 只取主路表面。断桥下是河水，地图两端沿岸向画外延伸。
  protected roadY(x: number) {
    x = Math.max(0, Math.min(this.layout.length - 1, x))
    return (
      this.platforms.find(p => p.type !== STEEL && p.timer < collapseDelay && x >= p.x && x < p.x + p.w)?.y ?? waterY
    )
  }
  protected recruit(x: number, y: number, dir: number): Guard {
    return guard(x, y, 1.6, dir)
  }
  protected reinforce(dt: number) {
    // 回收离场或阵亡的增援，固定巡逻兵保留原有状态。
    for (let i = this.enemies.length - 1; i >= this.fixedGuardCount; i--) {
      const e = this.enemies[i]
      if (this.inFort || e.life <= 0 || e.x < this.cam - 32 || e.x > this.cam + 512) this.enemies.splice(i, 1)
    }
    if (this.inFort || !this.players.some(p => p.active)) return
    if (this.cam >= this.advanceX + 36) {
      this.advanceX = this.cam
      this.lastAdvance = this.time
    }
    // 关底前 320 像素内不再发起新预警。
    if (this.cam > this.camEnd - 320 && this.reinforcementWait > 1) return
    const stalled = this.time - this.lastAdvance >= 2
    // 停留时缩短下一波的等待，预警开始后不再更换来袭方向。
    if (this.reinforcementWait > 1 && this.time > 4) {
      if (stalled) this.reinforcementWait = Math.min(this.reinforcementWait, 2.8)
      else this.reinforcementDir = -1
    }
    if (this.enemies.length >= this.fixedGuardCount + this.reinforcementLimit) return
    this.reinforcementWait -= dt
    if (this.reinforcementWait > 0) return
    const dir = this.reinforcementDir
    const x = this.cam + (dir > 0 ? -24 : 504)
    this.enemies.push(this.recruit(x, this.roadY(x), dir))
    this.reinforcementDir = -dir
    // 瓶颈处由固定守军和机关主攻，开阔路段加强机动增援。
    const interval = this.layout.reinforcements.find(([until]) => this.cam < until)?.[1] ?? 4
    this.reinforcementWait = stalled ? 2.8 : interval
  }
  protected charge(e: Guard, dt: number) {
    // 近身或已经跑过玩家时直接冲锋，不贴脸开枪。
    const ahead = (this.target(e.x).x - e.x) * e.runDir
    if (ahead < 90) e.wait = Infinity
    const ground = this.roadY(e.x)
    if (e.wait <= 0.5 && !e.vy && e.y === ground) return
    this.trek(e, e.runDir * (ground === waterY ? 68 : 108) * dt, dt)
  }
  // 沿主路移动 dx：遇台阶起跳，断桥处落水。
  protected trek(e: { x: number; y: number; vy: number; travel: number }, dx: number, dt: number) {
    const ground = this.roadY(e.x)
    // 提前起跳越过台阶，落水后也能跃上对岸。
    if (e.y === ground && this.roadY(e.x + Math.sign(dx) * 26) < ground) e.vy = -330
    e.vy += gravity * dt
    e.y += e.vy * dt
    const next = this.roadY(e.x + dx)
    if (next >= ground || e.y <= next) {
      e.x += dx
      e.travel += Math.abs(dx) / 4
    }
    const floor = this.roadY(e.x)
    if (e.y >= floor) {
      e.y = floor
      e.vy = 0
    }
  }

  // ───── 命中 ─────
  protected hits(b: Bullet, dt: number) {
    return (
      this.hitFlight(b) ||
      this.hitBarrel(b) ||
      this.hitTurret(b) ||
      this.hitMachinery(b) ||
      this.hitDrone(b) ||
      this.hitGuard(b) ||
      this.hitArmor(b, dt)
    )
  }
  // 本关独有的可摧毁机关。
  protected hitMachinery(_b: Bullet) {
    return false
  }
  private hitFlight(b: Bullet) {
    const plane = this.flight
    if (!plane?.cargo || Math.abs(b.x - plane.x) > 15 || Math.abs(b.y - plane.y) > 12) return false
    this.items.push({ x: plane.x, y: plane.y, gun: plane.cargo, taken: false, vy: 20 })
    plane.cargo = undefined
    sfx.impact(true)
    return true
  }
  // 油桶爆炸波及本关独有的敌人。
  protected scorch(_x: number, _y: number, _radius: number, _b: Bullet) {}
  private hitBarrel(b: Bullet) {
    const barrel = this.barrels.find(
      o => o.active && Math.abs(b.x - o.x) <= barrelWidth / 2 && b.y >= o.y - barrelHeight && b.y <= o.y,
    )
    if (!barrel) return false
    barrel.active = false
    this.burst(barrel.x, barrel.y - barrelHeight / 2, 42)
    this.engulf(this.enemies, barrel.x, barrel.y, barrelBlast, b, guardSpec.points)
    this.scorch(barrel.x, barrel.y, barrelBlast, b)
    return true
  }
  // 各首领的外壳、合着的护盾和肉壁只挡弹、不出声，与魂斗罗一致：听到命中声就是扣到了血。
  // 首领外壳挡下所有子弹，只有圆形核心会扣血，炮口可单独击毁。
  protected hitArmor(b: Bullet, dt: number): boolean {
    const { bossX } = this.layout
    const x = bossX + coreX
    const y = groundY - coreHeight
    // 从本步起点向前投影。瞄偏时由装甲挡住，命中时等弹头实际到达圆形核心。
    const dx = x - (b.x - b.vx * dt)
    const dy = y - (b.y - b.vy * dt)
    const speed = Math.hypot(b.vx, b.vy) || 1
    const along = (dx * b.vx + dy * b.vy) / speed
    const offset = (dx * b.vy - dy * b.vx) / speed
    // 炮口先于装甲判定。能打中核心的子弹照常放行，不被炮口挡下。
    if (this.inFort && Math.abs(offset) > coreRadius && Math.abs(b.x - bossX - fortGuns.x) <= gunReach) {
      const i = this.guns.findIndex(
        (gun, i) => gun.life > 0 && Math.abs(b.y - groundY - fortPortHeights[i]) <= gunHalfHeight,
      )
      if (i >= 0) {
        this.hitBossGun(this.guns[i], b, bossX + fortGuns.x + 6, groundY + fortPortHeights[i])
        return true
      }
    }
    // 斜上射击可越过上层炮口打到后排枪手，核心及下层装甲仍会挡弹。
    const armorTop = b.vy < 0 ? groundY + fortGuns.upper + 7 : groundY - 120
    if (!this.inFort || b.x < bossX || b.y <= armorTop || b.y > groundY) return false
    const halfChord = Math.sqrt(Math.max(0, coreRadius ** 2 - offset ** 2))
    if (Math.abs(offset) > coreRadius || along < -halfChord) return true
    if (along - halfChord > speed * dt) return false
    this.hitBoss(b.damage, x, y)
    return true
  }
}
