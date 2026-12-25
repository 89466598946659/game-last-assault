import * as sfx from '../../audio'
import { H, W, duoLeadX, groundY, leadX, maxScroll, noWater } from '../../game/constants'
import { crawl, footing, lunge, newLarva, prowl, type Larva } from '../../game/crawlers'
import { bunkerDepth } from '../../game/geometry'
import { SOLID, STEEL, type Platform } from '../../game/layout'
import type { Player } from '../../game/player'
import { tetheredEnd } from '../../game/route'
import { Run, type Bullet } from '../../game/run'
import { bossHp, gulperSpec, huskSpec, infected, larvaSpec, phageSpec, type Guard } from '../../game/units'
import { Gun, Supply } from '../../game/weapons'
import { openingNotice } from '../../story'
import {
  bites, cageLunge, cagePace, cagePhageLife, coreRadius, coreSpot, creep, eyeLife, eyeOpen, eyeRadius, eyeSpot, faces, gumDepth, jawBonus, jawHidden, jawHigh, jawLow, jawStep, jawTip, minGap,
  nerveTime, newCage, regrow, roofHigh, roofLow, shiftTime, spasmEvery, spurLength, spurTime, toothAt, ventY, vents, wallRecoil, wallRest, wallStep,
  type Cage, type Eye,
} from './cage'
import { blasts, climax, deckFalls, surgeAt, tremorAt } from './fall'
import {
  cageMid, cageX, chasers, climbPads, collapseDelay, collapseFrom, collapseRecede, collapseSpeed, drops, exitCamY, exitDeck, exitY, flows,
  gulpers, hints, husks, infectedSpots, larvae, membraneLife, membranes, pace, phages, pits, ropeEnd, ropeX, routeEnd, spines, sporeRadius, sporeSpeed, sporeTurn, springs, swells,
  terrain, valveTop, valveWidth, valves,
} from './layout'
import { Pulse, flowPush, launchSpeed, spineReach, swellLift, valveTime } from './pulse'

type Leg = 'route' | 'cage' | 'escape'
const liftoff = 1e5
const climbLine = 176
const duoClimbLine = 150
// 弹射中的人离画面顶端至少这么远，连续弹射时镜头跟得上。
const headroom = 78
const climbScroll = 520
const debrisShake = 0.75
const escapeLives = 5
export const ropeLift = 245

// 第七关：机关随心跳动作的体内通道，四壁合拢的首领「伊芙」，最后向上逃生。
export class CoreRun extends Run {
  leg: Leg = 'route'
  readonly pulse = new Pulse()
  // 随心跳升降的平台与门，rest 为静止时的高度。
  readonly swells: { deck: Platform; rest: number }[]
  readonly valves: Platform[]
  springs: Platform[] = []
  phages = phages.map(([x, y]) => newPhage(x, y))
  husks = husks.map(([x, y]) => newHusk(x, y))
  gulpers = gulpers.map(([x, y]) => newGulper(x, y))
  larvae: Larva[] = []
  private waiting: { x: number; spawn: () => void }[]
  private readonly hinted = new Set<number>()

  // ───── 牢笼 ─────
  cage: Cage
  shift = 0
  private pain = 0
  private volleys = 0
  private readonly floor: Platform
  private decks: Platform[] = []

  // ───── 逃生 ─────
  escapeAge = 0
  collapseY = collapseFrom
  membranes = membranes.map(y => ({ y, life: membraneLife, hit: 0 }))
  spores: { x: number; y: number; vx: number; vy: number; age: number }[] = []
  private released = 0
  rubble: { x: number; y: number; vy: number; wait: number; spin: number }[] = []

  protected readonly waterline = noWater

  constructor(duo: boolean) {
    super(7, duo, openingNotice(7), bossHp.eve[duo ? 'duo' : 'solo'])
    this.platforms = terrain.map(p => ({ ...p }))
    this.floor = this.platforms.find(p => p.x === cageX)!
    this.springs = this.platforms.filter(p => springs.some(([x, y]) => p.x === x && p.y === y))
    this.swells = swells.map(([x, y, w]) => ({ deck: { x, y, w, type: STEEL, timer: -1 }, rest: y }))
    this.valves = valves.map(x => ({ x, y: valveTop, w: valveWidth, type: SOLID, timer: -1 }))
    this.platforms.push(...this.swells.map(s => s.deck), ...this.valves)
    this.items = drops.map(([x, y, gun]) => ({ x, y, gun, taken: false }))
    this.waiting = [
      ...larvae.map(([x, y]) => ({ x, spawn: () => void this.larvae.push(newLarva(x, y, -1)) })),
      ...infectedSpots.map(([x, look]) => ({ x, spawn: () => void this.enemies.push(infected(x, groundY, -1, false, look)) })),
    ].sort((a, b) => a.x - b.x)
    this.cage = newCage(0, this.eyeLife)
  }
  private get duo() {
    return this.players.length === 2
  }
  private get eyeLife() {
    return this.duo ? eyeLife.duo : eyeLife.solo
  }
  get progress() {
    if (this.leg === 'route') return (this.cam / routeEnd) * 0.55
    if (this.leg === 'cage') return 0.55 + 0.2 * (1 - this.boss / this.fullHp)
    return Math.min(1, 0.75 + 0.25 * (this.camY / exitCamY))
  }
  get inFort() {
    return this.leg === 'cage'
  }
  // 距巢穴完全坍塌的秒数。
  get countdown() {
    return Math.max(0, collapseDelay - this.escapeAge) + Math.max(0, (this.collapseY - exitY) / collapseSpeed)
  }
  protected get leftEdge() {
    return this.leg === 'cage' ? faces(this.cage).left + 8 : this.cam + 10
  }
  protected get rightEdge() {
    if (this.leg === 'cage') return faces(this.cage).right - 8
    return this.leg === 'route' ? routeEnd + W - 40 : cageX + W - 14
  }
  protected engages(e: { x: number }) {
    return this.leg === 'route' && e.x > this.cam - 40 && e.x < this.cam + W + 40
  }
  // 停在通道尽头，下一步由 advance 封闭牢笼。
  toBoss() {
    this.cam = routeEnd
    this.waiting = []
    this.muster(cageX + 200, groundY)
  }
  protected canDrop(player: Player) {
    // 贴地的弹肌下面就是地面，穿下去又会踩回来。
    if (this.leg === 'route' && this.springs.some(s => s.y === player.floor)) return false
    return player.floor < this.camY + H - 40
  }
  private visible(x: number, margin = 0) {
    return x > this.cam - margin && x < this.cam + W + margin
  }
  private quake(size: number) {
    this.shake = Math.max(this.shake, size)
  }

  // ───── 心跳 ─────
  // 地形先随心跳移动，再结算玩家。
  step(dt: number) {
    if (this.boss <= 0) {
      this.hoist()
      // 可能从弹肌直接够到吊索，镜头补上最后一段，露出鹈鹕。
      this.camY = Math.max(exitCamY, this.camY - climbScroll * dt)
      super.step(dt)
      return
    }
    const beat = this.pulse.step(dt)
    if (beat === 'lub') this.lub()
    if (beat === 'dub') this.dub()
    if (this.leg === 'route')
      for (const s of this.swells) this.shiftDeck(s.deck, s.rest - swellLift(this.pulse.since))
    const open = this.pulse.since < valveTime - 0.1
    for (const v of this.valves) v.y = open ? liftoff : valveTop
    const floors = this.players.map(p => p.floor)
    super.step(dt)
    if (this.leg === 'route') this.players.forEach((p, i) => this.mount(p, floors[i]))
  }
  // 贴地的弹肌走过去就踩上，走出去直接踩回地面，不用起跳，也不算落地。
  private mount(player: Player, previousFloor: number) {
    if (!player.active) return
    const pad = this.padAt(player.x)
    if (pad && player.floor === groundY) player.y = player.floor = pad.y
    else if (!pad && !player.floor && player.vy >= 0 && this.springs.some(s => s.y === previousFloor) && !this.gap(player.x, groundY)) {
      player.y = player.floor = groundY
      player.vy = 0
      player.grace = 0.09
    }
  }
  private padAt(x: number) {
    return this.springs.find(s => x >= s.x - 4 && x <= s.x + s.w + 4)
  }
  // 平台升降时带着站在上面的人，也接住正好被平台越过的人。
  private shiftDeck(p: Platform, y: number) {
    const from = p.y
    if (y === from) return
    p.y = y
    for (const u of this.players) {
      if (u.x < p.x - 4 || u.x > p.x + p.w + 4) continue
      const riding = u.floor === from
      if (!riding && !(u.vy >= 0 && u.y <= from && u.y > y)) continue
      u.y = y
      u.floor = y
      if (!riding) u.vy = 0
    }
    for (const item of this.items) if (item.vy === 0 && item.y === from - 15 && item.x >= p.x && item.x <= p.x + p.w) item.y = y - 15
  }
  private lub() {
    sfx.lub(this.leg === 'cage' ? 1.3 : 0.6 + 0.6 * this.progress)
    if (this.leg === 'route') this.pulse.period = pace(this.cam)
    if (this.leg === 'cage' && this.shift <= 0) this.brace()
  }
  private dub() {
    sfx.dub(this.leg === 'cage' ? 1.3 : 0.6 + 0.6 * this.progress)
    if (this.leg !== 'cage') this.launch()
    if (this.leg === 'route') {
      if (this.valves.some(v => this.visible(v.x))) sfx.squelch()
      if (spines.some(([x, w]) => this.visible(x + w / 2))) sfx.stab()
      this.rouse()
    } else if (this.leg === 'cage' && this.shift <= 0) this.contract()
  }
  private launch() {
    for (const p of this.players) {
      const pad = p.active && p.floor && this.springs.find(s => s.y === p.floor && p.x >= s.x - 4 && p.x <= s.x + s.w + 4)
      if (!pad) continue
      p.vy = -launchSpeed
      p.floor = p.grace = p.buffer = 0
      sfx.bounce()
    }
  }

  // ───── 镜头与分段 ─────
  protected leash(player: Player) {
    if (this.leg !== 'route') return Infinity
    const limit = tetheredEnd(this.cam, routeEnd, this.mate(player))
    return limit < routeEnd ? limit + duoLeadX : Infinity
  }
  protected advance(dt: number) {
    const active = this.players.filter(p => p.active)
    if (this.leg === 'route') {
      this.scroll(active, dt)
      this.updateRoute(dt)
      if (this.cam >= routeEnd) this.enterCage()
    } else if (this.leg === 'escape') this.flee(active, dt)
    this.lose()
  }
  private scroll(active: Player[], dt: number) {
    if (!active.length) return
    const lead = active.reduce((a, b) => (b.x > a.x ? b : a))
    const mate = this.mate(lead)
    const goal = Math.min(tetheredEnd(this.cam, routeEnd, mate), lead.x - (mate ? duoLeadX : leadX))
    const move = Math.max(0, Math.min(goal - this.cam, maxScroll * dt))
    this.cam += move
    for (const b of this.bullets)
      if (!b.enemy) {
        b.x += move
        b.ox += move
      }
  }
  // 掉进消化液、被坍塌吞没或被镜头甩下，不受复活保护。
  private lose() {
    for (const p of this.players) {
      if (!p.active) continue
      const pit = this.leg === 'route' && p.y > groundY + 26
      const buried = this.leg === 'escape' && p.y > this.collapseY + 4
      const below = this.leg === 'escape' && p.y > this.camY + H + 12
      if (!pit && !buried && !below) continue
      p.protection = 0
      this.damage(p)
      if (buried) this.collapseY += collapseRecede
    }
  }
  // 取画面靠左的落脚点。逃生时以高度相近为主，免得凭空跳过或倒退几层。
  protected redeploy(player: Player) {
    const goal = this.respawnX(player)
    const left = this.leftEdge + 8
    const right = Math.min(this.cam + W - 16, this.rightEdge - 8)
    const bottom = Math.min(this.camY + H - 14, this.leg === 'escape' ? this.collapseY - 44 : Infinity)
    const spots = this.platforms
      .filter(p => p.y >= this.camY + 66 && p.y <= bottom && p.x < right && p.x + p.w > left + 24)
      .map(p => {
        const inset = Math.min(20, p.w / 2)
        const from = Math.max(left, p.x + inset)
        const to = Math.min(right, p.x + p.w - inset)
        let x = Math.max(from, Math.min(to, goal))
        // 不落在骨刺上。
        const spine = this.leg === 'route' && p.y === groundY && spines.find(([at, w]) => x > at - 14 && x < at + w + 14)
        if (spine) x = spine[0] - 22 >= from ? spine[0] - 22 : spine[0] + spine[1] + 22
        // 离坑边远一些，落地前按着方向键也不会再掉进去。
        const pit = this.leg === 'route' && pits.find(([at, w]) => x > at - 56 && x < at + w + 20)
        if (pit) x = Math.max(from, pit[0] - 56)
        // 被敌人占着时在附近另找空位，仍避开骨刺和坑边。
        const risky = (at: number) =>
          this.leg === 'route' &&
          ((p.y === groundY && spines.some(([s, w]) => at > s - 14 && at < s + w + 14)) || pits.some(([s, w]) => at > s - 56 && at < s + w + 20))
        const free = this.occupied(x, p.y) ? this.vacant(x, p.y, from, to, risky) : x
        x = free ?? x
        // 岸边剩下的地方不够宽或没有空位时，排到最后。
        const brink = free === undefined || (pit && x > pit[0] - 56 && x < pit[0])
        return { x, y: p.y, cost: (brink ? W * 2 : 0) + Math.abs(x - goal) * (this.leg === 'escape' ? 0.4 : 2) + Math.abs(p.y - player.y) }
      })
    if (spots.length) {
      const spot = spots.reduce((a, b) => (b.cost < a.cost ? b : a))
      player.x = spot.x
      player.y = spot.y
    }
    super.redeploy(player)
  }

  // ───── 体内通道 ─────
  readonly gap = (x: number, y: number) => y === groundY && pits.some(([left, w]) => x > left && x < left + w)
  protected drift(player: Player) {
    if (this.leg !== 'route') return 0
    const flow = flows.find(([x, w]) => player.x > x && player.x < x + w)
    return flow ? flow[2] * flowPush(this.pulse.since) : 0
  }
  private updateRoute(dt: number) {
    while (this.waiting.length && this.waiting[0].x < this.cam + W + 24) this.waiting.shift()!.spawn()
    this.enemies = this.enemies.filter(e => e.life > 0 && e.x > this.cam - 40 && e.y < groundY + 60)
    this.larvae = this.larvae.filter(l => l.life > 0 && l.x > this.cam - 40 && l.y < groundY + 40)
    for (const l of this.larvae) prowl(l, this.target(l.x), dt, this)
    const reach = spineReach(this.pulse.since)
    if (reach > 8)
      for (const [x, w] of spines) {
        const inside = (u: { x: number; y: number }, half: number) => u.x > x - half && u.x < x + w + half && u.y > groundY - reach + 4
        for (const p of this.players) if (inside(p, 3)) this.damage(p)
        for (const e of [...this.enemies, ...this.larvae])
          if (e.life > 0 && inside(e, 0)) {
            e.life = 0
            this.blasts.push({ x: e.x, y: e.y - 12, size: 26, progress: 0 })
          }
      }
    this.updatePhages(dt)
    for (const h of this.husks) {
      h.kick = Math.max(0, h.kick - dt * 8)
      if (h.fired > 0 && (h.fired -= dt) <= 0) h.up = false
      h.out = Math.max(0, Math.min(1, h.out + (h.up ? dt / 0.16 : -dt / 0.25)))
    }
    this.husks = this.husks.filter(h => h.life > 0 && h.x > this.cam - 40)
    this.updateGulpers(dt)
    // 闭合的瓣膜挡住敌弹。
    this.bullets = this.bullets.filter(b => !b.enemy || !this.blocked(b))
  }
  private updatePhages(dt: number) {
    for (const a of this.phages) {
      a.hit -= dt
      if (a.life <= 0 || !this.visible(a.x, 30)) continue
      a.x += a.vx * dt
      // 刚吐出来时还在地面以下，升出来之前不贴地。
      a.birth = Math.max(0, a.birth - dt)
      a.y = Math.max(40, Math.min(a.birth ? Infinity : groundY - 14, a.y + a.vy * dt))
      const drag = Math.exp(-dt * 2.7)
      a.vx *= drag
      a.vy *= drag
    }
    this.phages = this.phages.filter(a => a.life > 0 && a.x > this.cam - 40)
  }
  // 有人走近立刻张开，不等心跳；吐出的白噬体照常跟心跳扑人。
  private updateGulpers(dt: number) {
    for (const m of this.gulpers) {
      if (m.life <= 0) continue
      m.hit -= dt
      m.kick = Math.max(0, m.kick - dt * 6)
      m.out = Math.max(0, Math.min(1, m.out + (m.up ? dt / 0.18 : -dt / 0.3)))
      if (m.wait > 0) {
        if ((m.wait -= dt) <= 0) this.spit(m)
        continue
      }
      m.rest -= dt
      if (m.up) {
        if (m.rest <= 0) m.up = false
        continue
      }
      if (m.brood && this.phages.includes(m.brood)) m.rest = gulperSpec.reload
      const t = this.target(m.x)
      if (m.rest > 0 || !this.visible(m.x, -10) || !t.active || Math.abs(t.x - m.x) > gulperSpec.near) continue
      m.up = true
      m.wait = gulperSpec.charge
    }
  }
  private spit(m: Gulper) {
    const t = this.target(m.x)
    m.brood = { ...newPhage(m.x, m.y + bunkerDepth - 8), vy: -gulperSpec.spit, face: Math.sign(t.x - m.x) || -1, birth: phageSpec.birth }
    this.phages.push(m.brood)
    m.kick = 1
    m.rest = gulperSpec.gape
    sfx.squelch()
  }
  private dart(a: Phage, t: Player, speed: number) {
    const angle = Math.atan2(t.y - 18 - a.y, t.x - a.x)
    a.vx = Math.cos(angle) * speed
    a.vy = Math.sin(angle) * speed
    a.face = Math.sign(a.vx) || a.face
  }
  // 第二响时唤醒画面内的白噬体和壁中兵。
  private rouse() {
    for (const a of this.phages) {
      const t = this.target(a.x)
      if (a.birth > 0 || !this.visible(a.x, -10) || !t.active) continue
      this.dart(a, t, this.leg === 'cage' ? cageLunge : phageSpec.lunge)
    }
    for (const h of this.husks) {
      if (!this.visible(h.x, -12)) continue
      const t = this.target(h.x)
      h.face = Math.sign(t.x - h.x) || h.face
      if (!h.up) {
        h.up = true
        h.fired = 0
        continue
      }
      if (h.fired > 0 || !t.active) continue
      const x = h.x + h.face * 27
      const y = h.y - 5
      this.shoot(x, y, Math.atan2(t.aimY - y, t.x - x), huskSpec.shotSpeed, true)
      h.kick = 1
      h.fired = 0.5
      sfx.enemyShot()
    }
  }
  private blocked(b: Bullet) {
    return this.pulse.since >= valveTime - 0.1 && valves.some(x => b.x > x && b.x < x + valveWidth)
  }
  protected charge(e: Guard, dt: number) {
    lunge(e, this.target(e.x), dt, this)
  }
  protected announce(player: Player, previousX: number) {
    if (this.leg !== 'route') return
    for (const [at, text] of hints) {
      if (previousX >= at || player.x < at || this.hinted.has(at)) continue
      this.hinted.add(at)
      this.notify(text, 2)
    }
  }

  // ───── 牢笼 ─────
  private enterCage() {
    this.leg = 'cage'
    this.enemies = []
    this.larvae = []
    this.phages = []
    this.husks = []
    this.gulpers = []
    this.bullets = []
    this.shift = shiftTime
    this.pulse.period = cagePace[0]
    this.setDecks([[-62, 48, 124], [-42, 96, 84]])
    this.notify('眼睛睁开时才打得到 · 打瞎它逼退肉壁', 3)
    sfx.howl()
    sfx.press()
  }
  private setDecks(rows: readonly (readonly [dx: number, height: number, w: number])[]) {
    this.platforms = this.platforms.filter(p => !this.decks.includes(p))
    this.decks = rows.map(([dx, height, w]) => ({ x: cageMid + dx, y: groundY - height, w, type: STEEL, timer: -1 }))
    this.platforms.push(...this.decks)
  }
  // 咬合发生在第几拍：下一次第二响是否咬下。
  get biting() {
    const { beats } = this.cage
    return this.phase === 1 && (this.pulse.tension > 0 ? bites(beats + 1) : bites(beats) && this.pulse.since < 1)
  }
  get core() {
    return coreSpot(this.cage, this.time)
  }
  // 眼睛睁开的程度；咬合和变形期间闭着。
  get gaze() {
    if (this.leg !== 'cage' || this.shift > 0 || !this.cage.beats) return 0
    if (this.phase === 1 && bites(this.cage.beats)) return 0
    return eyeOpen(this.pulse.since, this.phase === 2 ? Math.min(0.85, this.pulse.period - 0.2) : undefined)
  }
  // 第一响：预告本拍的动作。
  private brace() {
    const { cage, phase } = this
    const prey = this.players.filter(p => p.active)
    if (phase === 0 && cage.beats % 3 === 1 && prey.length) {
      const p = prey[cage.beats % prey.length]
      const { left, right } = faces(cage)
      cage.spur = { side: p.x < (left + right) / 2 ? -1 : 1, at: groundY - p.y + 17 }
      sfx.creak()
    }
    if (phase === 1 && bites(cage.beats + 1)) sfx.creak()
    // 单数拍的第一响亮起，双数拍的第二响放电，两次放电之间留出一拍输出。
    if (phase === 2 && cage.beats % 2 === 0) this.kindle()
  }
  // 神经束亮起，提前一拍半标出位置，至放电约 2 秒。贴地、竖向、齐腰、竖向轮流。
  private kindle() {
    const { cage } = this
    const turn = (cage.beats / 2) % 4
    cage.live = false
    if (turn % 2 === 0) {
      // 贴地的一道要跳过，两侧高台是安全处；齐腰的两道要趴下，高台上同样打得到。
      cage.nerves = (turn ? [27, 75] : [9]).map(at => ({ upright: false, at }))
      return
    }
    const { left, right } = faces(cage)
    const at = new Set<number>()
    for (const p of this.players) if (p.active) for (const d of [-58, 0, 58]) if (p.x + d > left && p.x + d < right) at.add(Math.round(p.x + d))
    cage.nerves = [...at].map(at => ({ upright: true, at }))
  }
  // 第二响：肉壁往里挪，睁眼，出招。
  private contract() {
    const { cage, phase } = this
    cage.beats++
    for (const eye of cage.eyes) {
      if (!eye.blind) continue
      eye.blind--
      if (!eye.blind) eye.life = this.eyeLife
    }
    if (phase === 0) {
      cage.goal.left += wallStep
      cage.goal.right += wallStep
      if (cage.spur) sfx.stab()
    } else if (phase === 1) {
      if (bites(cage.beats)) {
        sfx.bite()
        this.quake(0.24)
        // 没打掉的白噬体被一并咬碎，不会越攒越多。
        for (const a of this.phages) this.blasts.push({ x: a.x, y: a.y, size: 34, progress: 0 })
        this.phages = []
      } else {
        cage.goal.roof = Math.max(jawLow, cage.goal.roof - jawStep)
        // 咬合前一拍不扑人，让人能安心站进牙缝。
        if (!bites(cage.beats + 1)) this.rouse()
      }
    } else {
      const { goal } = cage
      goal.left += 10
      goal.right += 10
      goal.roof = Math.max(roofLow, goal.roof - 6)
      goal.rise = Math.min(24, goal.rise + 2)
      if (cage.beats % 2 === 0 && cage.nerves.length) {
        cage.live = true
        sfx.beam()
      }
    }
    sfx.squeeze()
    if (this.gazeOnly()) this.glare()
  }
  private gazeOnly() {
    return !(this.phase === 1 && bites(this.cage.beats))
  }
  // 睁开的眼睛轮流射出一发瞄准弹。
  private glare() {
    const { cage, phase } = this
    // 咬合前一拍不开火，让人能安心站进牙缝。
    if (phase === 1 && bites(cage.beats + 1)) return
    this.volleys++
    if (phase === 2) {
      if (this.volleys % 3) return
      const { x, y } = this.core
      this.aimed(x, y)
      return
    }
    for (const side of phase ? [0] : [-1, 1]) {
      const open = cage.eyes.filter(e => e.side === side && !e.blind)
      if (!open.length || (!phase && (this.volleys + (side > 0 ? 1 : 0)) % 2)) continue
      const { x, y } = eyeSpot(cage, open[this.volleys % open.length], phase)
      this.aimed(x - side * 12, y + (phase ? 12 : 0))
    }
  }
  private aimed(x: number, y: number) {
    const t = this.target(x)
    if (!t.active) return
    this.shoot(x, y, Math.atan2(t.aimY - y, t.x - x), 96, true)
    sfx.droneShot()
  }
  // 两壁夹住：损失一条命，随后弹回大半。
  private crush() {
    const { cage } = this
    const { goal } = cage
    const least = this.duo ? minGap.duo : minGap.solo
    // 正在退开时不算夹住。
    if (W - cage.left - cage.right >= least || W - goal.left - goal.right >= least) return
    for (const p of this.players) this.damage(p)
    goal.left = goal.right = wallRest + 30
    goal.rise = 0
    goal.roof = roofHigh
    this.quake(0.3)
    sfx.bite()
  }
  protected updateBoss(dt: number) {
    if (this.leg !== 'cage') return
    const { cage, phase } = this
    for (const item of this.items) {
      if (!item.vy) continue
      const from = item.y + 15
      item.vy += 180 * dt
      item.y += item.vy * dt
      const floor = footing(this.platforms, item.x, from, item.y + 15)
      if (floor === undefined) continue
      item.y = floor - 15
      item.vy = 0
    }
    for (const eye of cage.eyes) eye.hit -= dt
    this.updatePhages(dt)
    // 两壁合拢时往里推，不埋进墙里。
    const { left, right } = faces(cage)
    for (const a of this.phages) a.x = Math.max(left + 14, Math.min(right - 14, a.x))
    creep(cage, dt)
    if (phase === 2) {
      this.shiftDeck(this.floor, groundY - cage.rise)
      for (const d of this.decks) this.shiftDeck(d, groundY - 48 - cage.rise)
    }
    if (this.shift > 0) {
      this.shift -= dt
      return
    }
    if (phase !== 1) this.crush()
    const { since, tension } = this.pulse
    if (phase === 0 && cage.spur && !tension && cage.beats) {
      const reach = spurLength(since)
      const { left, right } = faces(cage)
      const y = groundY - cage.spur.at
      if (reach > 10)
        for (const p of this.players) {
          const near = cage.spur.side < 0 ? p.x - 5 < left + reach : p.x + 5 > right - reach
          if (near && y > p.y - (p.low ? 11 : 32) - 3 && y < p.y + 2) this.damage(p)
        }
      if (since > spurTime) cage.spur = undefined
    }
    if (phase === 1 && bites(cage.beats) && !tension) {
      if (since < 0.45) {
        const tip = jawTip(cage, since, true)
        for (const p of this.players) {
          const stuck = [p.x - 5, p.x + 5].some(x => cage.teeth[Math.max(0, Math.min(cage.teeth.length - 1, toothAt(x)))])
          if (stuck && groundY - p.y + (p.low ? 11 : 32) > tip) this.damage(p)
        }
      } else if (since - dt < 0.45) this.swallow()
      vents.forEach(({ dx, at }, i) => {
        if (since >= at && since - dt < at) this.spew(cageMid + dx, ventY(jawTip(cage, since, true)), i)
      })
    }
    if (phase === 2 && cage.live) {
      if (since < nerveTime)
        for (const n of cage.nerves)
          for (const p of this.players) {
            const y = groundY - cage.rise - n.at
            if (n.upright ? Math.abs(p.x - n.at) < 7 : y > p.y - (p.low ? 11 : 32) && y < p.y - 1) this.damage(p)
          }
      else {
        cage.nerves = []
        cage.live = false
      }
    }
  }
  // 两只白噬体分别扑向两名玩家，单人时都扑向同一人。
  private spew(x: number, y: number, i: number) {
    const prey = this.players.filter(p => p.active)
    if (!prey.length) return
    const phage = { ...newPhage(x, y), life: cagePhageLife }
    this.dart(phage, prey[i % prey.length], cageLunge)
    this.phages.push(phage)
    sfx.squelch()
  }
  // 咬合结束，换一副牙。
  private swallow() {
    const { cage } = this
    cage.hunger++
    regrow(cage, this.players.filter(p => p.active).map(p => toothAt(p.x)))
  }
  protected onPhaseChange() {
    this.shift = shiftTime
    this.pain = 0
    this.phages = []
    this.bullets = this.bullets.filter(b => !b.enemy)
    const { left, right, roof, rise } = this.cage
    this.cage = newCage(this.phase, this.eyeLife, { left, right, roof: this.phase === 1 ? jawHidden : roof, rise })
    this.pulse.period = cagePace[this.phase]
    this.items.push({ x: cageMid, y: 60, gun: this.phase === 1 ? Supply.spread : Supply.machine, taken: false, vy: 20 })
    this.quake(0.35)
    sfx.howl()
    if (this.phase === 1) {
      this.setDecks([])
      regrow(this.cage, [])
      this.notify('每四拍咬合一次 · 站进牙缝里', 3)
      return
    }
    this.setDecks([[-118, 48, 64], [54, 48, 64]])
    this.notify('额头的巨眼就是核心', 2.4)
  }
  private wound(eye: Eye, b: Bullet, x: number, y: number) {
    eye.life -= b.damage
    eye.hit = 0.08
    const phase = this.phase
    this.hitBoss(b.damage, x, y)
    if (eye.life > 0 || this.phase !== phase || this.leg !== 'cage') return
    eye.blind = 3
    this.burst(x, y, 20)
    this.quake(0.14)
    sfx.shriek()
    const { cage } = this
    if (phase === 0) {
      if (eye.side < 0) cage.goal.left = Math.max(wallRest, cage.goal.left - wallRecoil)
      else cage.goal.right = Math.max(wallRest, cage.goal.right - wallRecoil)
      return
    }
    cage.hunger = 0
    cage.goal.roof = Math.min(jawHigh, cage.goal.roof + jawStep * 2)
    // 上颚每四拍只有三拍睁眼，打瞎时额外扣血，免得这一形态拖得过长。
    this.hitBoss(this.duo ? jawBonus.duo : jawBonus.solo, x, y)
    if (this.phase !== phase) return
    const at = toothAt(x)
    if (cage.lost.length > 2) cage.lost.shift()
    cage.lost.push(at)
    cage.teeth[at] = false
  }
  private hitCage(b: Bullet) {
    const { cage, phase, gaze } = this
    const { left, right } = faces(cage)
    if (this.shift > 0) return b.x < left || b.x > right
    if (phase === 2) {
      const { x, y } = this.core
      if (gaze > 0.4 && Math.hypot(b.x - x, b.y - y) < coreRadius) {
        this.hitBoss(b.damage, x, y)
        if (this.leg !== 'cage') return true
        this.pain += b.damage
        if (this.boss < this.fullHp * 0.05) this.pulse.period = cagePace[3]
        if (this.pain >= (this.duo ? spasmEvery.duo : spasmEvery.solo)) {
          this.pain = 0
          const { goal } = cage
          goal.left = Math.max(40, goal.left - 46)
          goal.right = Math.max(40, goal.right - 46)
          goal.roof = Math.min(roofHigh, goal.roof + 18)
          goal.rise = Math.max(0, goal.rise - 10)
          this.quake(0.14)
          sfx.shriek()
        }
        return true
      }
      // 闭眼时子弹从眼前掠过，打不到背景里的脸。
      return b.x < left || b.x > right || b.y < groundY - cage.roof - 14
    }
    if (gaze > 0.4)
      for (const eye of cage.eyes) {
        const { x, y } = eyeSpot(cage, eye, phase)
        if (eye.blind || Math.hypot(b.x - x, b.y - y) > eyeRadius) continue
        this.wound(eye, b, x, y)
        return true
      }
    const wall = b.x < left - 2 || b.x > right + 2 || (phase === 1 && b.y < groundY - cage.roof - gumDepth - 6)
    if (wall) sfx.impact(false)
    return wall
  }
  protected hitBoss(damage: number, x: number, y: number) {
    if (this.boss > damage) {
      super.hitBoss(damage, x, y)
      return
    }
    // 倒下后留 1 点血继续模拟，抓住吊索才算过关。
    this.boss = 1
    this.breakOut(x, y)
  }

  // ───── 逃生 ─────
  private breakOut(x: number, y: number) {
    this.leg = 'escape'
    this.phages = []
    this.bullets = []
    this.shift = 0
    for (const at of [-70, 0, 70]) this.burst(x + at, y + Math.abs(at) * 0.3, 40)
    this.quake(0.6)
    sfx.bossDown()
    sfx.shriek()
    this.setDecks([])
    this.shiftDeck(this.floor, groundY)
    this.pulse.period = 1.1
    this.pulse.age = Math.min(this.pulse.age, 1)
    this.springs = []
    for (const { x, y, w, spring } of climbPads) {
      const pad = { x, y, w, type: STEEL, timer: -1 }
      this.platforms.push(pad)
      if (spring) this.springs.push(pad)
    }
    const [ex, ey, ew, type] = exitDeck
    this.platforms.push({ x: ex, y: ey, w: ew, type, timer: -1 })
    this.items = []
    // 谁也不许掉队：阵亡的队友归队，命数不足的补足。
    for (const p of this.players) {
      const fallen = p.lives <= 0
      p.lives = Math.max(escapeLives, p.lives)
      if (!fallen) continue
      p.respawn = 0
      p.x = this.players.find(q => q !== p)!.x
      p.y = groundY
      this.redeploy(p)
    }
    this.notify('核心崩解 · 鹈鹕在冰面上等你们，往上跑！', 3)
  }
  private rubbleWait = 2.5
  private flee(active: Player[], dt: number) {
    this.escapeAge += dt
    if (this.escapeAge > collapseDelay) this.collapseY = Math.max(exitY + 30, this.collapseY - collapseSpeed * dt)
    if (Math.floor(this.escapeAge * 1.4) !== Math.floor((this.escapeAge - dt) * 1.4)) sfx.rumble()
    // 主要跟随站稳的人：弹起一次没接上，仍能落回原处。
    let goal = this.camY
    for (const p of active) goal = Math.min(goal, p.floor ? p.floor - (this.mate(p) ? duoClimbLine : climbLine) : p.y - headroom)
    // 都到了井口，镜头再抬高，露出悬停的鹈鹕。
    if (active.length && active.every(p => p.y < exitY + 20) && active.some(p => p.floor === exitY)) goal = exitCamY
    this.camY = Math.max(goal, exitCamY, this.camY - climbScroll * dt)
    for (const m of this.membranes) {
      m.hit -= dt
      if (m.life <= 0) continue
      for (const p of active) {
        const head = p.y - 36
        if (p.vy < 0 && head < m.y + 4 && p.y > m.y + 4) {
          p.y = m.y + 40
          p.vy = 0
        }
      }
    }
    this.updateRubble(active, dt)
    this.updateSpores(active, dt)
    // 井口的吊索。
    const grab = active.find(p => Math.abs(p.x - ropeX) < 17 && p.y - 36 < ropeEnd && p.y < exitY + 4)
    if (!grab) return
    this.boss = 0
    this.bullets = []
    this.rubble = []
    this.spores = []
    this.notice = 0
    // 骨台改由崩塌的画面接手。
    this.platforms = this.platforms.filter(p => p.y !== exitY)
    const hangers = this.players.filter(p => p.lives > 0)
    hangers.forEach((p, i) => {
      p.respawn = p.protection = 0
      // 单人抓套圈正中，两人分在两侧，面对面抓。
      p.x = ropeX + (hangers.length < 2 ? -2 : i ? 6 : -6)
      p.hang = true
      p.dir = i ? -1 : 1
      p.angle = p.floor = 0
      p.vy = -40
      p.low = false
    })
    this.hoist()
    sfx.engine()
  }
  // 抓住吊索后随鹈鹕升空。
  get lift() {
    const t = Math.min(1, this.finale / this.sunkAt)
    return ropeLift * t * t
  }
  private hoist() {
    // 举过头顶的手正好落在套圈底部，两人抓的是两侧，略高一些。
    const hangers = this.players.filter(p => p.active)
    for (const p of hangers) p.y = ropeEnd + (hangers.length < 2 ? 49 : 42) - this.lift
  }
  // 随镜头上升逐枚放出，追着最近的人飞，转弯不快，可以甩开。落到画面下方的不再追。
  private updateSpores(active: Player[], dt: number) {
    while (this.released < chasers.length && this.camY <= exitCamY * chasers[this.released].at) {
      const { side } = chasers[this.released++]
      this.spores.push({ x: side < 0 ? cageX - 10 : cageX + W + 10, y: this.camY + 70, vx: -side * sporeSpeed, vy: 0, age: 0 })
      sfx.spit()
    }
    this.spores = this.spores.filter(s => {
      s.age += dt
      const reach = (p: Player) => Math.hypot(p.x - s.x, p.y - 18 - s.y)
      if (active.length) {
        const t = active.reduce((a, b) => (reach(b) < reach(a) ? b : a))
        const angle = Math.atan2(t.y - 18 - s.y, t.x - s.x)
        const turn = 1 - Math.exp(-sporeTurn * dt)
        s.vx += (Math.cos(angle) * sporeSpeed - s.vx) * turn
        s.vy += (Math.sin(angle) * sporeSpeed - s.vy) * turn
      }
      s.x += s.vx * dt
      s.y += s.vy * dt
      const struck = active.find(p => p.active && Math.abs(p.x - s.x) < sporeRadius + 4 && s.y > p.y - (p.low ? 12 : 32) - 4 && s.y < p.y + 3)
      if (struck) this.damage(struck)
      if (!struck && s.y < Math.min(this.camY + H + 30, this.collapseY)) return true
      this.debris(s.x, s.y, 'dust')
      return false
    })
  }
  private updateRubble(active: Player[], dt: number) {
    this.rubbleWait -= dt
    if (this.rubbleWait <= 0 && active.length && this.camY > exitCamY + 60) {
      const p = active[Math.floor(Math.random() * active.length)]
      this.rubble.push({ x: p.x, y: this.camY + 30, vy: 0, wait: debrisShake, spin: 0 })
      this.rubbleWait = 2.6
      sfx.crack()
    }
    this.rubble = this.rubble.filter(r => {
      r.wait -= dt
      if (r.wait > 0) {
        r.y = Math.min(r.y, this.camY + 30)
        return true
      }
      r.vy += 480 * dt
      r.y += r.vy * dt
      r.spin += dt * 4
      const struck = active.find(p => p.active && Math.abs(p.x - r.x) < 14 && r.y > p.y - (p.low ? 20 : 42) && r.y < p.y + 6)
      if (struck) this.damage(struck)
      if (!struck && r.y < this.camY + H + 20) return true
      this.debris(r.x, r.y, 'dust')
      if (struck) sfx.stone()
      return false
    })
  }
  // 爆炸按 fall.ts 的时间线来，不用公共的随机爆炸。
  protected explode() {}
  get tremor() {
    return tremorAt(this.finale)
  }
  protected updateExit(dt: number) {
    const t = this.finale
    const reached = (at: number) => t <= at && t + dt > at
    const surge = exitCamY + surgeAt(t)
    this.collapseY = t < climax ? Math.min(this.collapseY, surge) : surge
    for (const [at, x, y, size, power] of blasts)
      // 不埋进坍塌线以下。
      if (reached(at)) this.burst(cageX + x, Math.min(exitCamY + y, this.collapseY - 24), size, () => power && sfx.caveIn(power))
    if (reached(deckFalls[1] - 0.3)) sfx.crack()
    if (t < climax && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) sfx.rumble()
  }

  // ───── 接触与命中 ─────
  protected touchesHazard(player: Player) {
    if (this.leg === 'escape') return false
    const head = player.y - (player.low ? 11 : 30)
    return (
      this.larvae.some(l => Math.abs(l.x - player.x) < 11 && player.y > l.y - 12 && head < l.y) ||
      this.phages.some(a => a.life > 0 && Math.abs(a.x - player.x) < 14 && player.y > a.y - 9 && head < a.y + 9)
    )
  }
  protected hits(b: Bullet, _dt: number) {
    if (this.leg === 'cage') return this.hitPhage(b) || this.hitCage(b)
    if (this.leg === 'escape') return this.hitSpore(b) || this.hitMembrane(b) || this.hitRubble(b)
    if (this.hitLarva(b) || this.hitPhage(b) || this.hitHusk(b) || this.hitGulper(b) || this.hitGuard(b)) return true
    if (!this.blocked(b)) return false
    sfx.impact(false)
    return true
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
  private hitPhage(b: Bullet) {
    const a = this.phages.find(a => a.life > 0 && Math.hypot(a.x - b.x, a.y - b.y) < 17)
    if (!a) return false
    if (this.strike(a, b, phageSpec.points, () => sfx.impact(false))) this.blasts.push({ x: a.x, y: a.y, size: 34, progress: 0 })
    return true
  }
  private hitHusk(b: Bullet) {
    const h = this.husks.find(h => h.life > 0 && h.out > 0.6 && Math.abs(h.x - b.x) < 12 && b.y > h.y - 16 && b.y < h.y + 14)
    if (!h) return false
    h.life = 0
    this.award(b, huskSpec.points)
    this.blasts.push({ x: h.x, y: h.y, size: 32, progress: 0 })
    sfx.impact(false)
    return b.gun !== Gun.laser
  }
  private hitGulper(b: Bullet) {
    const m = this.gulpers.find(m => m.life > 0 && m.out > 0.5 && Math.abs(m.x - b.x) < 17 && Math.abs(m.y + bunkerDepth - b.y) < 15)
    if (!m) return false
    if (this.strike(m, b, gulperSpec.points, () => sfx.impact(false))) {
      this.blasts.push({ x: m.x, y: m.y + bunkerDepth, size: 38, progress: 0 })
      sfx.squelch()
    }
    return true
  }
  private hitMembrane(b: Bullet) {
    const m = this.membranes.find(m => m.life > 0 && Math.abs(b.y - m.y) < 8)
    if (!m) return false
    m.life -= b.damage
    m.hit = 0.08
    sfx.impact(false)
    if (m.life > 0) return true
    for (const x of [90, 180, 270, 360]) this.debris(cageX + x, m.y, 'dust')
    sfx.squelch()
    return true
  }
  private hitSpore(b: Bullet) {
    const i = this.spores.findIndex(s => Math.hypot(s.x - b.x, s.y - b.y) < sporeRadius + 4)
    if (i < 0) return false
    this.debris(b.x, b.y, 'dust')
    this.spores.splice(i, 1)
    sfx.impact(false)
    return b.gun !== Gun.laser
  }
  private hitRubble(b: Bullet) {
    const i = this.rubble.findIndex(r => Math.hypot(r.x - b.x, r.y - b.y) < 14)
    if (i < 0) return false
    this.debris(b.x, b.y, 'dust')
    this.rubble.splice(i, 1)
    sfx.stone()
    return true
  }
}

const newPhage = (x: number, y: number) => ({ x, y, vx: 0, vy: 0, face: -1, life: phageSpec.life as number, hit: 0, birth: 0 })
export type Phage = ReturnType<typeof newPhage>
// out 为探出的程度，fired 为开枪后到缩回的剩余时间。
const newHusk = (x: number, y: number) => ({ x, y, face: -1, life: 1, up: false, out: 0, fired: 0, kick: 0 })
export type Husk = ReturnType<typeof newHusk>
// y 为地表高度。wait 为张开到吐出的剩余时间，rest 为吐完到闭合、闭合到再次张开的剩余时间，brood 为上一只吐出的白噬体。
const newGulper = (x: number, y: number) => ({
  x, y, life: gulperSpec.life as number, hit: 0, up: false, out: 0, wait: 0, rest: 0, kick: 0,
  brood: undefined as Phage | undefined,
})
export type Gulper = ReturnType<typeof newGulper>
