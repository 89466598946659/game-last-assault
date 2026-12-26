import * as sfx from '../audio'
import { idle, read, type Input } from '../input'
import { muzzle, playerCadence, touches } from '../render/actors'
import {
  H,
  W,
  climbLine,
  collapseDelay,
  duoClimbLine,
  duoLeadX,
  epsilon,
  gravity,
  iceFriction,
  iceGrip,
  jumpSpeed,
  leadX,
  maxLives,
  maxScroll,
  pickupPoints,
  respawnDelay,
  respawnInset,
  respawnStagger,
  spawnProtection,
  tetherX,
  wadeSpeed,
  walkSpeed,
  waterSurface,
  waterY,
} from './constants'
import {
  bunkerDepth, bunkerReach, clearLength, proneReach, sinkDuration, sinkStart, turretCap, turretPivot, turretReach, turretSide, turretTop,
} from './geometry'
import { SOLID, STEEL, BRIDGE, type Hint, type Platform } from './layout'
import { Player } from './player'
import { GuardKind, bossGunPoints, bossPhases, bunkerSpec, droneSpec, guardSpec, hitFlash, turretSpec, type BossGun, type Bunker, type Guard, drone, turret } from './units'
import {
  Gun,
  Supply,
  baseBulletSpeed,
  boostedBulletSpeed,
  boostedRifleInterval,
  diagonalAngle,
  enemyBulletPace,
  enemyBulletRadius,
  machineBurst,
  machinePause,
  spread,
  weapons,
} from './weapons'

export type Bullet = {
  damage: number
  x: number
  y: number
  vx: number
  vy: number
  enemy: boolean
  partner: boolean
  gun: Gun
  // 玩家第几次开火。散射一枪的多颗弹丸同号，敌弹为 0。
  round: number
  // 出生点（枪口），draw.ts 据此把刚出膛的子弹藏在枪口火光里。
  ox: number
  oy: number
}
// 重生的候选落脚点，cost 越小越优先。
export type Landing = { x: number; y: number; cost: number }
type SparkKind = 'dust' | 'water' | 'ice' | 'snow'
type Particle = { x: number; y: number; vx: number; vy: number; life: number; kind: SparkKind }
type Item = { x: number; y: number; gun: Supply; taken: boolean; vy?: number }

// 跃台增援的奔跑和腾空速度。
const raiderSpeed = 105
export const leapSpeed = 170

// 门洞：消失点、门口的横坐标，以及首领沉没后起跑前的停顿和跑进去的时长（秒）。
export type Doorway = { x: number; y: number; sill: number; wait: number; enter: number }
// 跑步动画一轮六帧，左右脚各落地一次。
const footfalls = (p: Player) => Math.floor((p.stride * playerCadence) / 3)
// 先炸后沉，下沉开始不久爆炸就停。
const blastEnd = sinkStart + 0.45
const pickupText = (gun: Supply, healed: boolean) =>
  ({
    [Supply.rapid]: 'R · 子弹加速',
    [Supply.spread]: weapons.S.name,
    [Supply.machine]: weapons.M.name,
    [Supply.laser]: weapons.L.name,
    [Supply.medkit]: `${healed ? '奖励 1 条命' : '命数已满'} · +${pickupPoints}`,
  })[gun]

// 一局游戏的状态与各关共用的规则：移动、射击、拾取、守卫、无人机、炮台和命中。不涉及绘制。
// step 以固定步长推进，坐标为世界像素。
// 横版关卡继承 RouteRun，横向、纵向路段交替的继承 LegRun，其他玩法直接继承 Run。标为 protected 的方法是各关的扩展点。
export abstract class Run {
  readonly players = [new Player()]
  time = 0
  cam = 0
  camY = 0
  shake = 0
  hurt = 0
  hurtX = 0
  // 击毁的敌方单位数，只用于结算统计。
  kills = 0
  message: string
  notice = 2
  platforms: Platform[] = []
  barrels: { x: number; y: number; active: boolean }[] = []
  drones: ReturnType<typeof drone>[] = []
  turrets: ReturnType<typeof turret>[] = []
  bunkers: Bunker[] = []
  enemies: Guard[] = []
  items: Item[] = []
  bullets: Bullet[] = []
  sparks: Particle[] = []
  blasts: { x: number; y: number; size: number; progress: number }[] = []
  boss: number
  // 首领身上可击毁的炮口，没有炮口的首领留空。
  guns: BossGun[] = []
  bossWait = 1.8
  volley = 0
  flash = 0
  cannonFlash = 0
  // 首领被击毁后经过的时间。
  finale = 0
  // 首领倒下后时钟照走，水面和待机动作不会定住，这段时间不计入战斗用时。
  private epilogue = 0
  // 首领下沉的时长（秒），各关可单独放慢。
  readonly sinkDuration: number = sinkDuration
  // 首领沉没后，玩家是否自动离场，默认向右走出画面。
  readonly walksOff: boolean = false
  // 首领完全沉没，以及切入战后演出的时刻，以 finale 计。
  get sunkAt() {
    return sinkStart + this.sinkDuration
  }
  get revealAt() {
    return this.sunkAt + clearLength
  }
  get combatTime() {
    return this.time - this.epilogue
  }
  private rounds = 0

  constructor(
    readonly stage: number,
    duo: boolean,
    openingText: string,
    // 首领的满血值。
    readonly fullHp: number,
  ) {
    this.message = openingText
    this.boss = fullHp
    if (duo) {
      const partner = new Player(true)
      partner.x = 108
      this.players.push(partner)
    }
  }

  // ───── 各关必须实现 ─────
  // 推进进度，0 到 1。
  abstract get progress(): number
  // 是否已进入首领战。
  abstract get inFort(): boolean
  // 镜头、机关和增援，在玩家移动之后执行。
  protected abstract advance(dt: number): void
  // 首领被击毁后的一次爆炸。
  protected abstract explode(sound: () => void): void
  // 开局后直接跳到首领战，供首页的隐藏入口使用。沿途的敌人和机关不再触发。
  abstract toBoss(): void

  // ───── 各关按需覆盖 ─────
  // 水面高度，没有水面的关卡设为 noWater。
  protected readonly waterline: number = waterY
  // 子弹在画面内的下边界。
  protected readonly bulletFloor: number = 268
  // 玩家可到达的最右端。
  protected abstract get rightEdge(): number
  // 玩家可到达的最左端。
  protected get leftEdge() {
    return this.cam + 10
  }
  // 双人时被落后的队友拖住，暂时不能越过的横坐标。
  protected leash(_player: Player) {
    return Infinity
  }
  // 首领开火，在守卫和炮台之后执行。
  protected updateBoss(_dt: number) {}
  // 首领血量降到下一阶段时调用。
  protected onPhaseChange() {}
  // 守卫和炮台是否处于交战范围。
  protected engages(_unit: { x: number; y: number; runDir?: number }) {
    return true
  }
  // 增援兵的冲锋移动。
  protected charge(_guard: Guard, _dt: number) {}
  // 地面推力，如传送带。
  protected drift(_player: Player) {
    return 0
  }
  // 脚下是否为冰面。
  protected slippery(_player: Player) {
    return false
  }
  // 玩家是否藏身隐蔽处。守卫发现不了藏着的人，不会开火；炮台和无人机不受影响。
  protected concealed(_player: Player) {
    return false
  }
  // 危桥踏板坍塌的瞬间。
  protected breakDeck(p: Platform) {
    this.burst(p.x + 36, p.y, 30)
  }
  protected canDrop(_player: Player) {
    return true
  }
  // 玩家移动后触发的区域提示。
  protected announce(_player: Player, _previousX: number) {}
  // 除守卫外会造成接触伤害的单位。
  protected touchesHazard(_player: Player) {
    return false
  }
  // 挡下敌我双方子弹的障碍物，先于其他目标判定，返回 true 表示子弹已消耗。
  protected obstructs(_b: Bullet, _dt: number) {
    return false
  }
  // 玩家子弹按顺序逐类判定，返回 true 表示子弹已消耗。各关在此加入自己的目标。
  protected hits(b: Bullet, _dt: number): boolean {
    return this.hitGuard(b)
  }

  // ───── 查询 ─────
  get phase() {
    // 先乘后除，满血时才不会因舍入误差多算一段。
    return Math.min(bossPhases - 1, bossPhases - Math.ceil((this.boss * bossPhases) / this.fullHp))
  }
  get defeated() {
    return this.players.every(p => p.lives <= 0)
  }
  // 还有命的队友，阵亡等待复活时也算。单人或队友命数耗尽时为空。
  protected mate(player: Player) {
    return this.players.find(p => p !== player && p.lives > 0)
  }
  target(x: number) {
    const [one, two] = this.players
    return two?.active && (!one.active || Math.abs(two.x - x) < Math.abs(one.x - x)) ? two : one
  }

  // ───── 镜头 ─────
  // 双人时镜头最多能推进到哪里。与魂斗罗一致：队友还在画面左缘时镜头不动，不把人拖走。
  private tetheredEnd(player: Player, end: number) {
    const mate = this.mate(player)
    return mate ? Math.max(this.cam, Math.min(end, mate.x - tetherX)) : end
  }
  // 镜头被队友拖住时，前面的人停在推进线上，返回不能越过的横坐标。镜头能到 end 时不限制。
  protected tether(player: Player, end: number) {
    const limit = this.tetheredEnd(player, end)
    return limit < end ? limit + duoLeadX : Infinity
  }
  // 镜头向右跟随跑在最前的人，最远到 end。
  protected follow(end: number, dt: number) {
    const lead = this.players.reduce((a, b) => (b.active && (!a.active || b.x > a.x) ? b : a))
    const goal = Math.min(this.tetheredEnd(lead, end), lead.x - (this.mate(lead) ? duoLeadX : leadX))
    const move = Math.max(0, Math.min(goal - this.cam, maxScroll * dt))
    this.cam += move
    // 玩家子弹随镜头平移，按屏幕坐标飞行：跑动中斜射在画面上仍是 45 度，不会被卷轴拉陡。
    for (const b of this.bullets)
      if (!b.enemy) {
        b.x += move
        b.ox += move
      }
  }
  // 与魂斗罗的瀑布关一致：有人跳起时镜头跟着上移，落回原地也不退回，最高到 top。
  protected ascend(top: number, dt: number) {
    let goal = this.camY
    for (const p of this.players)
      if (p.active && p.vy < 0) goal = Math.min(goal, Math.max(top, p.y - (this.mate(p) ? duoClimbLine : climbLine)))
    this.camY = Math.max(goal, this.camY - maxScroll * dt)
  }

  // 上下推进的路段里脚出了画面底边。不留余量，否则能站在画面外的平台上不死。
  protected offBottom(player: Player) {
    return player.y >= this.camY + H
  }

  // ───── 特效与伤害 ─────
  private readonly announced = new Set<string>()
  // 玩家刚越过某条提示的位置时弹出它，供各关的 announce() 使用。
  protected prompt(hints: readonly Hint[], player: Player, previousX: number) {
    for (const { at, text, seconds = 1.8, once } of hints) {
      if (previousX >= at || player.x < at || (once && this.announced.has(text))) continue
      this.announced.add(text)
      this.notify(text, seconds)
    }
  }
  protected notify(text: string, seconds: number) {
    this.message = text
    this.notice = seconds
  }
  protected award(bullet: Bullet, points: number) {
    this.players[Number(bullet.partner)].score += points
    this.kills++
  }
  // 尘土、水花和碎冰。用户要求子弹命中和爆炸都不喷火星，不要加回。
  protected debris(x: number, y: number, kind: SparkKind) {
    for (let i = 0; i < 6; i++)
      this.sparks.push({
        x,
        y,
        vx: Math.random() * 100 - 50,
        vy: -30 - Math.random() * 48,
        // 碎冰和雪沫多停留一会儿，看得出散落。
        life: (0.11 + Math.random() * 0.13) * (kind === 'ice' || kind === 'snow' ? 2 : 1),
        kind,
      })
  }
  // 爆炸，n 较大时同时震屏。
  protected burst(x: number, y: number, n = 14, sound = sfx.explosion) {
    this.blasts.push({ x, y, size: 16 + n * 1.25, progress: 0 })
    sound()
    if (n >= 30) this.shake = 0.16
  }
  protected shoot(
    x: number,
    y: number,
    a: number,
    speed: number,
    enemy: boolean,
    gun: Gun = Gun.rifle,
    partner = false,
    round = 0,
  ) {
    if (enemy) speed = Math.min(speed * enemyBulletPace, baseBulletSpeed)
    this.bullets.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      enemy,
      partner,
      damage: weapons[gun].damage,
      gun,
      round,
      ox: x,
      oy: y,
    })
  }
  // 当前这条命也计入剩余数。同一帧后续伤害由复活状态拦截。
  protected damage(player: Player) {
    if (!player.active || player.protection > 0) return
    if (player.floor === this.waterline && player.low) return
    player.lives--
    player.gun = Gun.rifle
    player.boosted = false
    player.respawn = respawnDelay
    this.shake = 0.19
    this.hurt = 0.18
    this.hurtX = player.x - this.cam
    this.burst(player.x, player.y - 16, 14, sfx.playerDeath)
  }
  // 全队在首领战场就位。沿途的补给都跳过了，每人发一把速射机枪。
  protected muster(x: number, y: number) {
    this.players.forEach((p, i) => {
      p.x = x + i * 44
      p.y = p.floor = y
      p.gun = Gun.machine
    })
    this.notice = 0
  }
  // 与魂斗罗一致，重生在画面靠左处，不在阵亡的位置。各关据此挑选附近安全的落脚点。
  protected respawnX(player: Player) {
    return Math.max(this.cam, this.leftEdge - 10) + respawnInset + (player.partner ? respawnStagger : 0)
  }
  // 高度 y 的落脚处被炮台或敌人占着，不能落在它们身上。各关补充自己的单位。
  protected occupied(x: number, y: number) {
    return (
      this.turrets.some(t => t.life > 0 && Math.abs(t.x - x) < turretSide + 6 && Math.abs(t.y - y) < turretTop + 8) ||
      this.enemies.some(e => e.life > 0 && Math.abs(e.x - x) < 36 && Math.abs(e.y - y) < 40)
    )
  }
  // 从 x 往左右两边找最近的空位，范围为 from 到 to。整段都被占着时返回 undefined。
  protected vacant(x: number, y: number, from: number, to: number, unsafe: (x: number) => boolean = () => false) {
    for (let d = 0; d <= Math.max(x - from, to - x); d += 4)
      for (const at of [x - d, x + d]) if (at >= from && at <= to && !unsafe(at) && !this.occupied(at, y)) return at
  }
  // 放到代价最小的候选落脚点。没有候选时留在原处，返回是否放下。
  protected settle(player: Player, spots: readonly Landing[]) {
    if (!spots.length) return false
    const spot = spots.reduce((a, b) => (b.cost < a.cost ? b : a))
    player.x = spot.x
    player.y = spot.y
    return true
  }
  protected redeploy(player: Player) {
    // 从选好的落脚点上方落回战场，面朝右。清除上一条命的动作和射击状态。
    player.dir = 1
    player.y = Math.max(this.camY + 48, player.y - 42)
    player.vy = player.floor = player.grace = player.buffer = 0
    player.cooldown = player.kick = player.landing = player.stride = 0
    player.low = player.moving = player.skating = false
    player.vx = 0
    player.angle = 0
    player.protection = spawnProtection
  }

  // ───── 主循环 ─────
  step(dt: number) {
    // 首领被摧毁后只播放连环爆炸，场景据 finale 计时进入结算。
    if (this.boss <= 0) {
      this.collapse(dt)
      return
    }
    this.time += dt
    const trod = new Map(this.enemies.map(e => [e, e.travel]))
    this.hurt = Math.max(0, this.hurt - dt)
    this.shake = Math.max(0, this.shake - dt)
    this.flash -= dt
    this.cannonFlash = Math.max(0, this.cannonFlash - dt)
    this.notice -= dt
    for (const gun of this.guns) gun.hit -= dt
    this.updateBridges(dt)
    this.updatePlayers(dt)
    this.advance(dt)
    this.updateGuards(dt)
    this.updateDrones(dt)
    this.updateTurrets(dt)
    this.updateBunkers(dt)
    this.updateBoss(dt)
    this.updateBullets(dt)
    // 先结算贴身的最后一枪，再判定接触伤害。
    for (const player of this.players)
      if (
        this.boss &&
        (this.touchesHazard(player) ||
          this.enemies.some(e => e.life > 0 && Math.abs(player.x - e.x) < 13 && Math.abs(player.y - e.y) < 25))
      )
        this.damage(player)
    // 完成命中和接触判定后再扣保护时间，确保首个模拟步也受保护。
    for (const p of this.players) {
      if (p.protection > 0) p.protection = p.protection <= dt + epsilon ? 0 : p.protection - dt
    }
    for (const e of this.enemies) e.moving = e.travel !== (trod.get(e) ?? e.travel)
    if (!this.boss) this.bullets = []
    this.updateSparks(dt)
  }
  // 首领倒下后的震屏幅度（像素），默认不震。
  get tremor() {
    return 0
  }
  // 首领已沉没，玩家正自动离场。
  protected get leaving() {
    return this.walksOff && this.finale >= this.sunkAt
  }
  // 离场时跑进去的门洞，没有门洞的关卡留空，玩家向右走出画面。
  readonly doorway?: Doorway
  // 离场时每名玩家的操作。
  private exitInput(p: Player): Input {
    if (!this.doorway) return { ...idle, x: 1 }
    if (this.finale < this.sunkAt + this.doorway.wait) return idle
    return { ...idle, x: p.entered ? p.dir : Math.sign(this.threshold(p) - p.x) || p.dir }
  }
  // 双人在门口各偏一点，不叠在一起。
  private threshold(p: Player) {
    return this.doorway!.sill + (this.players.length < 2 ? 0 : p.partner ? -12 : 12)
  }
  // 离场途中的演出，在玩家移动之后执行。
  protected updateExit(dt: number) {
    if (!this.doorway || !this.leaving || this.finale < this.sunkAt + this.doorway.wait) return
    for (const p of this.players) {
      const x = this.threshold(p)
      if (!p.active || !p.floor || (!p.entered && Math.abs(p.x - x) > 5)) continue
      p.x = x
      p.entered = Math.min(1, p.entered + dt / this.doorway.enter)
    }
  }
  private collapse(dt: number) {
    this.time += dt
    this.epilogue += dt
    // 不再听操作，腾空的人照常落地，阵亡的人照常复活。
    const steps = this.players.map(footfalls)
    this.updatePlayers(dt, p => (this.leaving ? this.exitInput(p) : idle))
    this.updateExit(dt)
    if (this.leaving)
      this.players.forEach((p, i) => {
        if (p.moving && p.floor && p.entered < 1 && p.x < this.cam + W && footfalls(p) !== steps[i]) sfx.footstep()
      })
    for (const p of this.players) p.protection = 0
    for (const e of this.enemies) e.moving = false
    this.flash = 0
    this.finale += dt
    // 画面每秒炸 7 处，爆炸声每 4 处才响一次，免得连成一片盖住首领倒下的录音。
    const blasts = Math.floor(this.finale * 7)
    if (this.finale < blastEnd && blasts !== Math.floor((this.finale - dt) * 7)) this.explode(blasts % 4 ? () => {} : sfx.explosion)
    this.updateSparks(dt)
  }
  private updateBridges(dt: number) {
    for (const p of this.platforms) {
      if (p.timer < 0) continue
      p.timer += dt
      if (p.timer >= collapseDelay && p.timer - dt < collapseDelay) this.breakDeck(p)
    }
  }
  private updatePlayers(dt: number, scripted?: (p: Player) => Input) {
    this.players.forEach((p, i) => {
      if (!p.lives || p.hang) return
      if (p.respawn > 0) {
        p.respawn -= dt
        if (p.respawn > epsilon) {
          // 复活前也读取一次，丢弃这段时间的按键。
          this.readInput(i)
          return
        }
        p.respawn = 0
        this.redeploy(p)
      }
      this.move(p, scripted?.(p) ?? this.readInput(i), dt)
    })
  }
  private readInput(index: number) {
    return read(index, this.players.length === 2)
  }

  // ───── 敌方单位 ─────
  private updateGuards(dt: number) {
    for (const e of this.enemies) {
      if (!this.engages(e)) continue
      if (e.life <= 0 || (!e.runDir && (e.x < this.cam - 10 || e.x > this.cam + 495))) continue
      // 从肩部估算俯角。切换时留出约 4° 的回差，开火后保持姿势直到后坐结束。
      if (e.kind === GuardKind.kneel && !e.kick) {
        const target = this.target(e.x)
        e.face = Math.sign(target.x - e.x) || 1
        const pitch = Math.atan2(target.aimY - e.y + 20, Math.abs(target.x - e.x))
        const threshold = e.rooftop ? 0.32 : 0.46
        e.aimDown = pitch > threshold - (e.aimDown ? 0.07 : 0)
      }
      if ((e.rooftop && !this.inFort) || (!e.runDir && e.x > this.cam + 465)) continue
      e.kick = Math.max(0, e.kick - dt * 10)
      if (this.concealed(this.target(e.x))) e.wait = Math.max(e.wait, 0.7)
      if (e.runDir) this.charge(e, dt)
      else if (e.kind === GuardKind.patrol && e.wait > 0.5) {
        const prev = e.x
        e.phase += dt * 2.6
        e.x = e.base + Math.sin(e.phase) * 15
        e.travel += Math.abs(e.x - prev) / 4
        // 来回巡逻时转身面朝行走方向，不倒退着走。
        e.face = Math.sign(e.x - prev) || e.face
      }
      e.wait -= dt
      if (e.wait <= 0) this.fireGuard(e)
    }
  }
  // 从崖壁或高处跃上平台的增援：落地后转向玩家，跑出边缘就落到下一层。
  protected pursue(e: Guard, dt: number) {
    const target = this.target(e.x)
    // 贴身时直接冲锋，不停下开枪。
    if (Math.hypot(target.x - e.x, target.y - e.y) < 70) e.wait = Infinity
    const footing = (y: number, to: number) => this.platforms.find(p => p.timer < collapseDelay && p.y >= y && p.y <= to && e.x >= p.x && e.x <= p.x + p.w)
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
  private fireGuard(e: Guard) {
    e.wait = e.runDir ? Infinity : guardSpec.reload
    e.kick = 1
    const target = this.target(e.x)
    const dir = e.kind === GuardKind.kneel ? e.face : Math.sign(target.x - e.x) || 1
    const gun = muzzle(e.x, e.y, dir, 0, {
      aimDown: e.aimDown,
      kind: e.kind,
      time: this.time,
      air: e.vy || undefined,
      kick: 1,
    })
    this.shoot(gun.x, gun.y, Math.atan2(target.aimY - gun.y, target.x - gun.x), guardSpec.shotSpeed, true)
    sfx.enemyShot()
  }
  private updateDrones(dt: number) {
    for (const d of this.drones) {
      if (d.life <= 0 || d.base > this.cam + 440 || d.base < this.cam - 35) continue
      d.x = d.base + Math.sin(this.time * 2) * 28
      d.y = d.alt + Math.sin(this.time * 3) * 10
      d.hit -= dt
      d.wait -= dt
      if (d.wait <= 0 && this.engages(d)) {
        const target = this.target(d.x)
        this.shoot(d.x, d.y, Math.atan2(target.aimY - d.y, target.x - d.x), droneSpec.shotSpeed, true)
        sfx.droneShot()
        d.wait = droneSpec.reload
      }
    }
  }
  private updateTurrets(dt: number) {
    for (const t of this.turrets) {
      if (t.life <= 0 || t.x < this.cam || t.x > this.cam + 440 || !this.engages(t)) continue
      t.hit -= dt
      t.recoil = Math.max(0, t.recoil - dt * 8)
      // 红灯亮起后锁定弹道，玩家可跳开或趴下。
      if (t.wait > turretSpec.lock) {
        const target = this.target(t.x)
        t.angle = Math.atan2(target.aimY - (t.y - turretPivot), target.x - t.x)
      }
      t.wait -= dt
      if (t.wait <= 0) {
        const x = t.x + turretReach * Math.cos(t.angle)
        const y = t.y - turretPivot + turretReach * Math.sin(t.angle)
        this.shoot(x, y, t.angle, turretSpec.shotSpeed, true)
        t.wait = turretSpec.reload
        t.recoil = 1
        sfx.cannon()
      }
    }
  }
  // 地堡炮：有人走近时升起闸门，此后一直开着，从地下向上开火。
  private updateBunkers(dt: number) {
    for (const t of this.bunkers) {
      if (t.life <= 0 || t.x < this.cam + 10 || t.x > this.cam + W - 10 || !this.engages(t)) continue
      const y = t.y + bunkerDepth
      const target = this.target(t.x)
      const near = target.active && Math.abs(target.x - t.x) < bunkerSpec.near
      if (near && !t.awake) {
        t.awake = true
        sfx.press()
      }
      if (!t.awake) continue
      t.hit -= dt
      t.recoil = Math.max(0, t.recoil - dt * 8)
      t.open = Math.min(1, t.open + dt / bunkerSpec.open)
      if (t.open < 1) continue
      if (t.wait > bunkerSpec.lock) t.angle = Math.atan2(target.aimY - y, target.x - t.x)
      // 目标走远后停在锁定之前，不朝泥土里开炮。
      if (near || t.wait <= bunkerSpec.lock) t.wait -= dt
      if (t.wait > 0) continue
      this.shoot(t.x + bunkerReach * Math.cos(t.angle), y + bunkerReach * Math.sin(t.angle), t.angle, bunkerSpec.shotSpeed, true)
      t.wait = bunkerSpec.reload
      t.recoil = 1
      sfx.cannon()
    }
  }

  // ───── 子弹与命中 ─────
  private updateBullets(dt: number) {
    this.bullets = this.bullets.filter(b => {
      if (!this.boss) return false
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.x < this.cam || b.x > this.cam + W || b.y < this.camY || b.y > this.camY + this.bulletFloor) return false
      if (this.obstructs(b, dt)) return false
      return b.enemy ? !this.hitPlayer(b) : !this.hits(b, dt)
    })
  }
  private hitPlayer(b: Bullet) {
    for (const player of this.players) {
      if (!player.active) continue
      // 按人物图像像素判定：子弹碰到画出来的人就死，没碰到就不死。
      if (touches(player.x, player.y, player.dir, player.angle, player.pose(this.time), b.x, b.y, enemyBulletRadius)) {
        this.damage(player)
        return true
      }
    }
    return false
  }
  // 有生命值的机械单位共用的受击反馈（闪白和命中声，不冒火星），返回是否击毁。
  protected strike(unit: { life: number; hit: number }, b: Bullet, points: number, sound = () => sfx.impact(true)) {
    unit.life -= b.damage
    unit.hit = hitFlash
    sound()
    if (unit.life > 0) return false
    this.award(b, points)
    return true
  }
  // 爆炸波及：半径内的敌人一并击毁并计分，lift 为爆炸画面离脚底的高度。
  protected engulf(units: readonly { x: number; y: number; life: number }[], x: number, y: number, radius: number, b: Bullet, points: number, lift = 14) {
    for (const u of units) {
      if (u.life <= 0 || Math.hypot(u.x - x, u.y - y) >= radius) continue
      u.life = 0
      this.award(b, points)
      this.burst(u.x, u.y - lift)
    }
  }
  // 首领炮口、核心与固定炮台的命中声相同。
  protected bossHitSound() {
    sfx.bossHit()
    sfx.coreHit()
  }
  protected hitBossGun(gun: BossGun, b: Bullet, x: number, y: number) {
    if (this.strike(gun, b, bossGunPoints, this.bossHitSound)) this.burst(x, y, 32)
  }
  private hitBunker(b: Bullet) {
    const t = this.bunkers.find(t => t.life > 0 && t.open > 0.5 && Math.abs(t.x - b.x) <= 16 && Math.abs(t.y + bunkerDepth - b.y) <= 13)
    if (!t) return false
    if (this.strike(t, b, bunkerSpec.points)) this.burst(t.x, t.y + bunkerDepth, 32)
    return true
  }
  protected hitTurret(b: Bullet) {
    if (this.hitBunker(b)) return true
    // 判定框上沿含炮管高度，站立平射（枪口在脚底上方约 31 像素）也能命中。
    const t = this.turrets.find(t => t.life > 0 && Math.abs(t.x - b.x) <= 15 && b.y >= t.y - 34 && b.y <= t.y)
    if (!t) return false
    if (this.strike(t, b, turretSpec.points, this.bossHitSound)) this.burst(t.x, t.y - 15, 32)
    return true
  }
  protected hitDrone(b: Bullet) {
    const d = this.drones.find(d => d.life > 0 && Math.abs(d.x - b.x) <= 13 && Math.abs(d.y - b.y) <= 8)
    if (!d) return false
    // 激光一枪击落，其他武器至少两枪：首次命中的那一枪无论中几颗弹丸，都留 1 点生命。
    d.firstRound ??= b.round
    if (b.gun === Gun.laser) d.life = Math.min(d.life, b.damage)
    else if (b.round === d.firstRound) d.life = Math.max(d.life, b.damage + 1)
    if (this.strike(d, b, droneSpec.points)) this.burst(d.x, d.y)
    return true
  }
  protected hitGuard(b: Bullet) {
    for (const e of this.enemies) {
      if (e.life <= 0 || b.y > e.y || b.y <= e.y - 38 || Math.abs(e.x - b.x) >= 14) continue
      const kneeling = e.kind === GuardKind.kneel
      if (kneeling) {
        const pose = { kind: e.kind, aimDown: e.aimDown, time: this.time, kick: e.kick }
        if (!touches(e.x, e.y, e.face, 0, pose, b.x, b.y, 2)) continue
      } else if (Math.abs(e.x - b.x) >= 9) continue
      e.life = 0
      this.award(b, guardSpec.points)
      sfx.impact(false)
      this.blasts.push({ x: e.x, y: e.y - (kneeling ? 12 : 17), size: 30, progress: 0 })
      // 激光贯穿守卫。
      if (b.gun !== Gun.laser) return true
    }
    return false
  }
  protected hitBoss(damage: number, x: number, y: number) {
    this.flash = 0.075
    this.bossHitSound()
    const { phase } = this
    this.boss -= damage
    // 换阶段时炸一下作为提示。
    if (this.boss > 0 && this.phase > phase) {
      this.burst(x, y, 30)
      this.onPhaseChange()
    }
    if (this.boss <= 0) {
      this.boss = 0
      for (const e of this.enemies) {
        if (!e.rooftop || !e.life) continue
        e.life = 0
        this.burst(e.x, e.y - 12)
      }
      this.burst(x, y, 35)
      sfx.bossDown()
    }
  }

  // ───── 玩家动作 ─────
  private move(player: Player, input: Input, dt: number) {
    player.cooldown = input.fire ? Math.max(-dt, player.cooldown - dt) : Math.max(0, player.cooldown - dt)
    player.kick = Math.max(0, player.kick - dt * 10)
    player.landing = Math.max(0, player.landing - dt)
    const previousFloor = player.floor
    this.jump(player, input, dt)
    player.low = input.y === 1 && !input.x && !!player.floor
    if (input.x) player.dir = input.x
    player.angle = player.low || !input.y ? 0 : input.y * (input.x ? diagonalAngle : Math.PI / 2)

    const previousX = player.x
    this.walk(player, input, dt)
    if (player.moving && previousFloor) player.stride += Math.abs(player.x - previousX) / 4
    this.fall(player, previousFloor, dt)
    this.announce(player, previousX)
    this.collect(player)
    if (player.floor === this.waterline) this.notify('↑  跳上河岸', 0.3)
    else if (player.floor && this.platforms.some(p => p.type === SOLID && p.x === player.x + 5 && p.y > player.y - 100))
      this.notify('↑  跳上高台', 0.4)
    this.fire(player, input, dt)
  }
  private jump(player: Player, input: Input, dt: number) {
    if (input.jump) player.buffer = 0.13
    player.buffer -= dt
    if (!input.jumpHeld) player.dropped = false
    const pressed = player.buffer > 0 && player.grace > 0
    // 按住不放时，落地即再次起跳。
    if (!pressed && !(input.jumpHeld && player.floor && !player.dropped)) return
    // 穿下钢架只认重新按下，免得按住时一路穿到底。
    const drop =
      pressed &&
      this.canDrop(player) &&
      input.y === 1 &&
      this.platforms.some(
        p => p.type === STEEL && player.floor === p.y && player.x >= p.x - 4 && player.x <= p.x + p.w + 4,
      )
    // 脚底移到当前钢架下方，下一层仍正常参与碰撞。
    if (drop) player.y += 1
    player.dropped = drop
    player.vy = drop ? 80 : -jumpSpeed
    player.grace = player.buffer = player.floor = 0
  }
  private walk(player: Player, input: Input, dt: number) {
    const speed = player.floor === this.waterline ? wadeSpeed : walkSpeed
    const from = player.x
    const goal = input.x * speed
    if (player.floor) player.skating = this.slippery(player)
    if (player.skating) {
      const change = (input.x ? iceGrip : iceFriction) * dt
      player.vx += Math.max(-change, Math.min(change, goal - player.vx))
    } else player.vx = goal
    const wanted = player.x + (player.vx + this.drift(player)) * dt
    player.x = Math.max(this.leftEdge, Math.min(this.rightEdge, this.leash(player), wanted))
    // 实地平台从侧面挡住玩家；钢架平台只在下落时接住脚。
    for (const p of this.platforms) {
      if (p.type !== SOLID || player.y <= p.y) continue
      // 按是否已进入墙内判定，不要求本步恰好越过边界：从台边滑落时会停在边界内侧，漏判就会陷进土里。
      const left = p.x - 5
      const right = p.x + p.w + 5
      if (player.x > left && player.x < right) player.x = from < p.x + p.w / 2 ? left : right
    }
    if (player.low) this.stretch(player, dt)
    this.shoulder(player, from, dt)
    // 被墙或边界挡住后不保留惯性。
    if (player.x !== wanted) player.vx = 0
    // 松手后滑行，或被传送带、移动平台带着走时保持站姿，不播放跑步动作。
    player.moving = player.x !== from && input.x !== 0
  }
  // 趴下后身体变长，离土墙太近时平滑让开，免得腿和枪插进土里。脚下没有余地时不动。
  private stretch(player: Player, dt: number) {
    // 几像素的小台阶不算墙。
    const walls = this.platforms.filter(p => p.type === SOLID && player.y > p.y + 6)
    for (const wall of walls) {
      const left = wall.x - proneReach
      const right = wall.x + wall.w + proneReach
      if (player.x <= left || player.x >= right) continue
      const step = 90 * dt
      const x = player.x < wall.x + wall.w / 2 ? Math.max(left, player.x - step) : Math.min(right, player.x + step)
      const blocked = walls.some(p => p !== wall && x > p.x - proneReach && x < p.x + p.w + proneReach)
      const footing =
        player.floor === this.waterline ||
        this.platforms.some(p => p.y === player.floor && p.timer < collapseDelay && x >= p.x && x <= p.x + p.w)
      if (!blocked && footing && x >= this.leftEdge && x <= Math.min(this.rightEdge, this.leash(player))) player.x = x
      return
    }
  }
  // 完好的炮台挡路：从外侧走来时停在旁边，从下层跳进来或顶上滑落时被缓缓推出去。
  protected shoulder(player: Player, from: number, dt: number) {
    for (const t of this.turrets) {
      if (t.life <= 0 || player.y <= t.y - turretTop || player.y > t.y || Math.abs(player.x - t.x) >= turretSide) continue
      const side = Math.sign(from - t.x) || -player.dir
      const edge = t.x + side * turretSide
      const outside = Math.abs(from - t.x) >= turretSide - epsilon
      player.x = outside ? edge : side > 0 ? Math.min(edge, from + 180 * dt) : Math.max(edge, from - 180 * dt)
    }
  }
  private fall(player: Player, previousFloor: number, dt: number) {
    const from = player.y
    player.vy += gravity * dt
    player.y += player.vy * dt
    player.floor = 0
    player.grace -= dt
    for (const p of this.platforms) {
      if (p.timer >= collapseDelay) continue
      if (player.x < p.x - 4 || player.x > p.x + p.w + 4 || from > p.y || player.y < p.y) continue
      player.floor = p.y
      player.y = p.y
      if (p.type === BRIDGE && p.timer < 0) p.timer = 0
    }
    for (const t of this.turrets) {
      const top = t.y - turretTop
      if (t.life > 0 && Math.abs(player.x - t.x) <= turretCap && from <= top && player.y >= top) player.floor = player.y = top
    }
    if (player.y >= this.waterline) player.floor = player.y = this.waterline
    if (!previousFloor && player.floor && player.vy > 100) {
      const splash = player.floor === this.waterline
      player.landing = 0.067
      this.debris(player.x, splash ? waterSurface : player.y - 2, splash ? 'water' : 'dust')
      if (!splash) sfx.land()
    }
    if (player.floor) {
      player.vy = 0
      player.grace = 0.09
    }
  }
  private collect(player: Player) {
    for (const p of this.items) {
      if (p.taken || p.vy || Math.abs(player.x - p.x) >= 16 || Math.abs(player.y - 15 - p.y) >= 23) continue
      p.taken = true
      const medkit = p.gun === Supply.medkit
      const healed = medkit && player.lives < maxLives
      if (p.gun === Supply.medkit) player.lives = Math.min(maxLives, player.lives + 1)
      else if (p.gun === Supply.rapid) player.boosted = true
      else player.gun = p.gun
      player.score += pickupPoints
      this.notify(pickupText(p.gun, healed), 1.2)
      sfx.pickup(medkit)
    }
  }
  private fire(player: Player, input: Input, dt: number) {
    const spec = weapons[player.gun]
    const laser = player.gun === Gun.laser
    const scatter = player.gun === Gun.spread
    const machine = player.gun === Gun.machine
    if (!machine || !input.fire || input.firePressed) {
      // 松开后重新起一组，不用等完组间停顿。
      if (machine && player.streak % machineBurst === machineBurst - 1) player.cooldown -= machinePause - spec.interval
      player.streak = 0
    }
    // 激光和散射每次点按都立即发射，不等间隔。
    if (!input.fire || (player.cooldown > epsilon && !((laser || scatter) && input.firePressed))) return
    // 激光每次发射都撤掉自己的上一束，按住时光束聚在枪口，松开后最后一束才飞出去。不影响队友。
    if (laser) this.bullets = this.bullets.filter(b => b.gun !== Gun.laser || b.partner !== player.partner)
    const free = spec.slots - this.bullets.filter(b => !b.enemy && b.partner === player.partner).length
    const carry = player.cooldown > -dt ? Math.min(0, player.cooldown) : 0
    // 散射打不出时也照常计一次，隔一阵才成簇补上，不会腾出一个空位就补一发。
    if (scatter) player.cooldown = spec.interval + carry
    if (free <= 0) {
      player.streak = 0
      return
    }
    player.kick = 1
    // 子弹从当前姿势的枪口射出（kick 已置 1，与本帧绘制的开火姿势一致）。
    const gun = muzzle(player.x, player.y, player.dir, player.angle, player.pose(this.time))
    const a = player.dir > 0 ? player.angle : Math.PI - player.angle
    const speed = player.boosted ? boostedBulletSpeed : baseBulletSpeed
    this.rounds++
    for (const d of scatter ? spread.slice(0, free) : [0]) this.shoot(gun.x, gun.y, a + d, speed, false, player.gun, player.partner, this.rounds)
    player.streak++
    if (!scatter) {
      const paused = machine && player.streak % machineBurst === machineBurst - 1
      const interval = paused ? machinePause : player.gun === Gun.rifle && player.boosted ? boostedRifleInterval : spec.interval
      player.cooldown = interval + carry
    }
    sfx.gunshot(player.gun, player.partner)
  }
  private updateSparks(dt: number) {
    this.blasts = this.blasts.filter(b => {
      b.progress += dt / (b.size < 40 ? 0.36 : b.size < 100 ? 0.6 : 1)
      return b.progress < 1
    })
    this.sparks = this.sparks.filter(p => {
      p.life -= dt
      p.vy += 260 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      return p.life > 0
    })
  }
}
