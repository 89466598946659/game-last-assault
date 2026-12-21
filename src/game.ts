import { coreX, coreHeight, coreRadius, fortGuns, fortSink, sinkDuration, sinkStart, turretPivot, turretReach } from './machineGeometry'
import { barrelHeight, barrelWidth, terrain, patrols, drops, flights, type Supply, end, fortX, fortY, drones, fuel, turrets } from './level'
import { read } from './input'
import * as sfx from './audio'
import { muzzle, touches, type Pose } from './actors'

// 一局游戏的全部状态与逻辑：移动、射击、拾取、敌人和堡垒攻击。不涉及绘制。
const damageByGun = { B: 2, S: 3, M: 4, L: 6 }
type Gun = keyof typeof damageByGun
type Bullet = {
  damage: number
  x: number
  y: number
  vx: number
  vy: number
  enemy: boolean
  partner: boolean
  gun: Gun
  passed?: boolean
  // 出生点（枪口），draw.ts 据此把刚出膛的子弹藏在枪口火光里。
  ox: number
  oy: number
}
type Particle = { x: number; y: number; vx: number; vy: number; life: number; kind?: string }
export const livesPerStage = 30
export const spawnProtection = 2
const respawnDelay = 0.35

// 敌弹的碰撞半径，与 draw.ts 里画出的红色圆点一致。
export const enemyBulletRadius = 3
type Item = { x: number; y: number; gun: Supply; taken: boolean; vy?: number }
const baseBulletSpeed = 300
const boostedBulletSpeed = 360
const diagonalAngle = 40 * Math.PI / 180
// 敌弹速度倍率，所有敌方子弹统一按此加速，但不会超过玩家子弹的速度。
const enemyBulletPace = 1.45
export const finaleDuration = sinkStart + sinkDuration + 0.2
// 堡垒血量分为多管，每管 bossBarHp 点，打掉一管后开火间隔缩短。
export const bossBars = 3
export const bossBarHp = 55
// 首轮覆盖两翼，持续射击收束到中央。角度相对当前瞄准方向，单位为弧度。
const spread = [-0.30, -0.15, -0.04, 0.04, 0.15, 0.30]
const spreadAngle = 0.085
const focusedSpread = [-spreadAngle, 0, spreadAngle]
// 双发补射沿相邻两条主弹道的角平分线飞行。
const followUps = [[0], [-spreadAngle / 2, spreadAngle / 2]]
// R 提升飞行速度，同时略微拉开自动射击的间隔。L 仍按次发射。
const fireIntervals = { B: 0.16, M: 0.095, S: 0.4, L: 0.16 }
const boostedIntervals = { B: 0.17, M: 0.1, S: 0.42, L: 0.16 }

// 增援沿一个方向冲过战场，途中最多停下射击一次。face 是巡逻时的行走朝向。
function guard(x: number, y: number, wait: number, runDir = 0, post?: 'kneel' | 'roof') {
  const rooftop = post === 'roof'
  const kind: Pose['kind'] = post ? 'kneel' : runDir ? 'runner' : 'patrol'
  return { x, y, kind, rooftop, aimDown: false, base: x, kick: 0, travel: 0, phase: 0, life: 1, wait, runDir, vy: 0, face: runDir || 1 }
}

export class Player {
  score = 0
  constructor(readonly partner = false) {}
  x = 64
  y = 215
  vy = 0
  dir = 1
  angle = 0
  low = false
  moving = false
  stride = 0
  landing = 0
  kick = 0
  floor = 215
  grace = 0.1
  buffer = 0
  cooldown = 0
  spreadRounds = 0
  followUpThreshold = 0
  protection = spawnProtection
  respawn = 0
  lives = livesPerStage
  get active() {
    return this.lives > 0 && this.respawn === 0
  }
  gun: Gun = 'B'
  boosted = false
  // 敌人瞄准的高度（腰部）。玩家子弹的出生点不用它，用 muzzle 算出的枪口。
  get aimY() {
    return this.y - (this.low ? 8 : 18)
  }
  // 当前绘制姿势。绘制、枪口位置和受击判定都从这里取，保证三者用的是同一帧。
  pose(time: number): Pose {
    return {
      time,
      partner: this.partner,
      step: this.moving && this.floor ? this.stride : undefined,
      air: !this.floor ? this.vy : undefined,
      low: this.low,
      kick: this.kick,
      landing: this.landing,
    }
  }
}

// 一局的状态。step 以固定步长推进，坐标为世界像素。
export class Run {
  readonly players = [new Player()]
  constructor(duo = false) {
    if (duo) {
      const partner = new Player(true)
      partner.x = 108
      this.players.push(partner)
    }
  }
  get defeated() {
    return this.players.every((p) => p.lives <= 0)
  }
  target(x: number) {
    const [one, two] = this.players
    return two?.active && (!one.active || Math.abs(two.x - x) < Math.abs(one.x - x)) ? two : one
  }
  time = 0
  cam = 0
  shake = 0
  // 镜头推到地图尽头即进入堡垒战。
  get inFort() {
    return this.cam >= end - 480
  }
  barrels = fuel.map(([x, y]) => ({ x, y, active: true }))
  drones = drones.map(([x, y]) => ({ x, y, base: x, alt: y, wait: 1.45, life: 8, hit: 0 }))
  turrets = turrets.map(([x, y]) => ({
    x, y, life: 12, angle: Math.PI, wait: 1.8, hit: 0, recoil: 0,
  }))
  // 击毁的敌方单位数（守卫、增援、无人机、炮台），只用于结算统计。
  kills = 0
  private award(bullet: Bullet, points: number) {
    this.players[Number(bullet.partner)].score += points
    this.kills++
  }
  message = '01  /  丛林哨站'
  notice = 2
  enemies = [
    ...patrols.map(([x, y, post], i) => guard(x, y, 1.1 + (i % 3) * 0.38, 0, post)),
    guard(fortX + 29, fortY - 147, 0.95, 0, 'roof'),
    guard(fortX + 79, fortY - 147, 2.15, 0, 'roof'),
  ]
  private readonly fixedGuardCount = this.enemies.length
  reinforcementWait = 4
  reinforcementDir = -1
  private lastAdvance = 0
  private advanceX = 0
  flight?: { x: number; y: number; age: number; cargo?: Supply }
  private nextFlight = 0
  items: Item[] = drops.map(([x, y, gun]) => ({ x, y, gun, taken: false }))
  bullets: Bullet[] = []
  sparks: Particle[] = []
  blasts: { x: number; y: number; size: number; progress: number }[] = []
  cannonFlash = 0
  warned = false
  finale = 0
  boss = bossBars * bossBarHp
  bossWait = 1.8
  volley = 0
  flash = 0
  platforms = terrain.map((p) => ({ ...p }))
  // 尘土、命中火花和水花。
  debris(x: number, y: number, kind: 'dust' | 'hit' | 'water') {
    for (let i = 0; i < 6; i++)
      this.sparks.push({
        x,
        y,
        vx: Math.random() * 100 - 50,
        vy: -30 - Math.random() * 48,
        life: 0.11 + Math.random() * 0.13,
        kind,
      })
  }
  // 爆炸火花，n 较大时同时震屏。
  burst(x: number, y: number, n = 14, sound = sfx.explosion) {
    this.blasts.push({ x, y, size: 16 + n * 1.25, progress: 0 })
    // 主体由爆炸图集表现，只保留少量受重力影响的余烬。
    for (let i = 0; i < Math.ceil(n / 3); i++)
      this.sparks.push({
        x,
        y,
        vx: Math.random() * 144 - 72,
        vy: Math.random() * 140 - 100,
        life: 0.1 + Math.random() * 0.4,
      })
    sound()
    if (n >= 30) this.shake = 0.16
  }
  shoot(x: number, y: number, a: number, speed: number, enemy: boolean, gun: Gun = 'B', partner = false) {
    if (enemy) speed = Math.min(speed * enemyBulletPace, baseBulletSpeed)
    this.bullets.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      enemy,
      partner,
      damage: damageByGun[gun],
      gun,
      ox: x,
      oy: y,
    })
  }
  // 当前这条命也计入剩余数。同一帧后续伤害由复活状态拦截。
  damage(player: Player) {
    if (!player.active || player.protection > 0) return
    if (player.floor === 246 && player.low) return
    player.lives--
    player.spreadRounds = 0
    player.gun = 'B'
    player.boosted = false
    player.respawn = respawnDelay
    this.shake = 0.19
    this.burst(player.x, player.y - 16, 14, sfx.playerDeath)
  }
  private redeploy(player: Player) {
    // 从当前位置上方落回战场。清除上一条命的动作和射击状态。
    player.y = Math.max(48, player.y - 42)
    player.vy = player.floor = player.grace = player.buffer = 0
    player.cooldown = player.kick = player.landing = player.stride = 0
    player.low = player.moving = false
    player.angle = 0
    player.protection = spawnProtection
  }
  step(dt: number) {
    // 堡垒被摧毁后只播放连环爆炸，main.ts 据 finale 计时进入结算。
    if (this.boss <= 0) {
      for (const p of this.players) {
        p.kick = 0
        p.moving = false
      }
      this.flash = 0
      this.finale += dt
      if (this.finale < finaleDuration - 0.45 && Math.floor(this.finale * 7) !== Math.floor((this.finale - dt) * 7)) {
        const top = Math.min(fortY - 32, 100 + 180 * fortSink(this.finale))
        this.burst(fortX + 5 + Math.random() * 94, top + Math.random() * (fortY - 16 - top), 48)
      }
      this.updateSparks(dt)
      return
    }
    this.time += dt
    this.shake = Math.max(0, this.shake - dt)
    this.flash -= dt
    this.cannonFlash = Math.max(0, this.cannonFlash - dt)
    this.notice -= dt
    for (const p of this.platforms) {
      if (p.timer >= 0) {
        p.timer += dt
        if (p.timer >= 0.53 && p.timer - dt < 0.53) this.burst(p.x + 36, p.y, 30)
      }
    }
    this.players.forEach((p, i) => {
      if (!p.lives) return
      if (p.respawn > 0) {
        p.respawn -= dt
        if (p.respawn > 1e-8) {
          read(i, this.players.length === 2)
          return
        }
        p.respawn = 0
        this.redeploy(p)
      }
      this.move(p, i, dt)
    })
    const lead = this.players.reduce((a, b) => (b.active && (!a.active || b.x > a.x) ? b : a))
    const scroll = Math.min(end - 480, Math.max(this.cam, lead.x - 155)) - this.cam
    this.cam += scroll
    // 玩家子弹随镜头平移，按屏幕坐标飞行：跑动中斜射在画面上仍是 40 度，不会被卷轴拉陡。
    for (const b of this.bullets)
      if (!b.enemy) {
        b.x += scroll
        b.ox += scroll
      }
    // 队友掉出画面时从领跑者上方归队，避免被镜头推入墙内。
    for (const p of this.players)
      if (p.active && p.x < this.cam + 10) {
        p.x = lead.x
        p.y = lead.y - 40
        p.vy = 0
        p.floor = p.grace = 0
        p.protection = Math.max(p.protection, 1)
      }
    this.updateSupplies(dt)
    this.reinforce(dt)
    for (const e of this.enemies) {
      if (e.life <= 0 || (!e.runDir && (e.x < this.cam - 10 || e.x > this.cam + 495))) continue
      // 从肩部估算俯角。切换时留出约 4° 的回差，开火后保持姿势直到后坐结束。
      if (e.kind === 'kneel' && !e.kick) {
        const target = this.target(e.x)
        e.face = Math.sign(target.x - e.x) || 1
        const pitch = Math.atan2(target.aimY - e.y + 20, Math.abs(target.x - e.x))
        const threshold = e.rooftop ? 0.32 : 0.46
        e.aimDown = pitch > threshold - (e.aimDown ? 0.07 : 0)
      }
      if ((e.rooftop && !this.inFort) || (!e.runDir && e.x > this.cam + 465)) continue
      e.kick = Math.max(0, e.kick - dt * 10)
      if (e.runDir) {
        // 近身或已经跑过玩家时直接冲锋，不贴脸开枪。
        const ahead = (this.target(e.x).x - e.x) * e.runDir
        if (ahead < 90) e.wait = Infinity
        if (e.wait > 0.5 || e.vy || e.y !== this.roadY(e.x)) this.rush(e, dt)
      } else if (e.kind === 'patrol' && e.wait > 0.5) {
        const prev = e.x
        e.phase += dt * 2.6
        e.x = e.base + Math.sin(e.phase) * 15
        e.travel += Math.abs(e.x - prev) / 4
        // 来回巡逻时转身面朝行走方向，不倒退着走。
        e.face = Math.sign(e.x - prev) || e.face
      }
      e.wait -= dt
      if (e.wait <= 0) {
        e.wait = e.runDir ? Infinity : 2.4
        e.kick = 1
        const target = this.target(e.x)
        const dir = e.kind === 'kneel' ? e.face : Math.sign(target.x - e.x) || 1
        const gun = muzzle(e.x, e.y, dir, 0, {
          aimDown: e.aimDown,
          kind: e.kind,
          time: this.time,
          air: e.vy || undefined,
          kick: 1,
        })
        this.shoot(gun.x, gun.y, Math.atan2(target.aimY - gun.y, target.x - gun.x), 107, true)
        sfx.enemyShot()
      }
    }
    for (const d of this.drones) {
      if (d.life <= 0 || d.base > this.cam + 440 || d.base < this.cam - 35) continue
      d.x = d.base + Math.sin(this.time * 2) * 28
      d.y = d.alt + Math.sin(this.time * 3) * 10
      d.hit -= dt
      d.wait -= dt
      if (d.wait <= 0) {
        const target = this.target(d.x)
        this.shoot(d.x, d.y, Math.atan2(target.aimY - d.y, target.x - d.x), 96, true)
        sfx.droneShot()
        d.wait = 2.5
      }
    }
    for (const t of this.turrets) {
      if (t.life <= 0 || t.x < this.cam || t.x > this.cam + 440) continue
      t.hit -= dt
      t.recoil = Math.max(0, t.recoil - dt * 8)
      // 红灯亮起后锁定弹道，玩家可跳开或趴下。
      if (t.wait > 0.6) {
        const target = this.target(t.x)
        t.angle = Math.atan2(target.aimY - (t.y - turretPivot), target.x - t.x)
      }
      t.wait -= dt
      if (t.wait <= 0) {
        const x = t.x + turretReach * Math.cos(t.angle)
        const y = t.y - turretPivot + turretReach * Math.sin(t.angle)
        for (const offset of [-0.21, 0, 0.21]) this.shoot(x, y, t.angle + offset, 122, true)
        t.wait = 3
        t.recoil = 1
        sfx.cannon()
      }
    }
    if (this.inFort) {
      this.bossWait -= dt
      if (this.bossWait <= 0) {
        this.volley++
        this.cannonFlash = 0.08
        // 每打掉一管血，开火间隔缩短 0.11 秒；最后一管剩不到一半时再加快。
        const broken = bossBars - Math.ceil(this.boss / bossBarHp)
        this.bossWait = this.boss < bossBarHp / 2 ? 0.95 : 1.55 - broken * 0.11
        const y = fortY + (this.volley % 2 ? fortGuns.lower : fortGuns.upper)
        const muzzleX = fortX + fortGuns.x
        const target = this.target(muzzleX)
        const a = Math.atan2(target.aimY - y, target.x - muzzleX)
        for (const d of this.volley % 2 ? [0] : [-0.36, 0, 0.36]) this.shoot(muzzleX, y, a + d, 135, true)
        sfx.cannon()
      }
    }
    this.bullets = this.bullets.filter((b) => {
      if (!this.boss) return false
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.x < this.cam || b.x > this.cam + 480 || b.y < 0 || b.y > 255) return false
      if (b.enemy) {
        // 敌弹从玩家头顶或脚下擦过时，每颗只响一次呼啸声。
        for (const player of this.players) {
          if (!player.active) continue
          const gap = Math.abs(b.y - player.aimY)
          if (!b.passed && Math.abs(b.x - player.x) < 3 && gap > 18 && gap < 42) {
            b.passed = true
            sfx.whizz()
          }
          // 按人物图像像素判定：子弹碰到画出来的人就死，没碰到就不死。
          if (touches(player.x, player.y, player.dir, player.angle, player.pose(this.time), b.x, b.y, enemyBulletRadius)) {
            this.damage(player)
            return false
          }
        }
        return true
      }
      const plane = this.flight
      if (plane?.cargo && Math.abs(b.x - plane.x) <= 15 && Math.abs(b.y - plane.y) <= 12) {
        this.items.push({ x: plane.x, y: plane.y, gun: plane.cargo, taken: false, vy: 20 })
        plane.cargo = undefined
        this.debris(b.x, b.y, 'hit')
        sfx.impact(true)
        return false
      }
      for (const barrel of this.barrels) {
        if (!barrel.active || Math.abs(b.x - barrel.x) > barrelWidth / 2 || b.y < barrel.y - barrelHeight || b.y > barrel.y) continue
        barrel.active = false
        this.burst(barrel.x, barrel.y - barrelHeight / 2, 42)
        for (const e of this.enemies) {
          if (e.life > 0 && Math.hypot(e.x - barrel.x, e.y - barrel.y) < 94) {
            e.life = 0
            this.award(b, 200)
            this.burst(e.x, e.y - 14)
          }
        }
        return false
      }
      for (const t of this.turrets) {
        // 判定框上沿含炮管高度，站立平射（枪口在脚底上方约 31 像素）也能命中。
        if (t.life <= 0 || Math.abs(t.x - b.x) > 15 || b.y < t.y - 34 || b.y > t.y) continue
        t.life -= b.damage
        t.hit = 0.08
        sfx.impact(true)
        if (t.life <= 0) {
          this.award(b, 500)
          this.burst(t.x, t.y - 15, 32)
        }
        return false
      }
      for (const d of this.drones) {
        if (d.life <= 0 || Math.abs(d.x - b.x) > 13 || Math.abs(d.y - b.y) > 8) continue
        d.hit = 0.08
        d.life -= b.damage
        sfx.impact(true)
        if (d.life <= 0) {
          this.award(b, 350)
          this.burst(d.x, d.y)
        }
        return false
      }
      for (const e of this.enemies) {
        if (e.life <= 0 || b.y > e.y || b.y <= e.y - 38 || Math.abs(e.x - b.x) >= 14) continue
        const kneeling = e.kind === 'kneel'
        if (kneeling) {
          const pose = { kind: e.kind, aimDown: e.aimDown, time: this.time, kick: e.kick }
          if (!touches(e.x, e.y, e.face, 0, pose, b.x, b.y, 2)) continue
        } else if (Math.abs(e.x - b.x) >= 9) continue
        e.life = 0
        this.award(b, 200)
        sfx.impact(false)
        this.blasts.push({ x: e.x, y: e.y - (kneeling ? 12 : 17), size: 30, progress: 0 })
        if (b.gun !== 'L') return false
      }
      // 斜上射击可越过上层炮口打到后排枪手，核心及下层装甲仍会挡弹。
      const armorTop = b.vy < 0 ? fortY + fortGuns.upper + 7 : fortY - 120
      if (this.inFort && b.x >= fortX && b.y > armorTop && b.y <= fortY) {
        // 从本步起点向前投影。瞄偏时由装甲挡住，命中时等弹头实际到达圆形核心。
        const dx = fortX + coreX - (b.x - b.vx * dt)
        const dy = fortY - coreHeight - (b.y - b.vy * dt)
        const speed = Math.hypot(b.vx, b.vy) || 1
        const along = (dx * b.vx + dy * b.vy) / speed
        const offset = (dx * b.vy - dy * b.vx) / speed
        const halfChord = Math.sqrt(Math.max(0, coreRadius ** 2 - offset ** 2))
        if (Math.abs(offset) > coreRadius || along < -halfChord) {
          sfx.impact(true)
          return false
        }
        if (along - halfChord > speed * dt) return true
        this.flash = 0.075
        sfx.bossHit()
        sfx.coreHit()
        const bars = Math.ceil(this.boss / bossBarHp)
        this.boss -= b.damage
        // 打掉一管血时炸一下，提示进入下一阶段。
        if (this.boss > 0 && Math.ceil(this.boss / bossBarHp) < bars) this.burst(fortX + coreX, fortY - coreHeight, 30)
        if (this.boss <= 0) {
          this.boss = 0
          for (const e of this.enemies) {
            if (!e.rooftop || !e.life) continue
            e.life = 0
            this.burst(e.x, e.y - 12)
          }
          this.burst(fortX + coreX, fortY - coreHeight, 35)
          sfx.bossDown()
        }
        return false
      }
      return true
    })
    // 先结算贴身的最后一枪，再判定接触伤害。
    for (const player of this.players)
      if (
        this.enemies.some((e) => e.life > 0 && Math.abs(player.x - e.x) < 13 && Math.abs(player.y - e.y) < 25)
      )
        this.damage(player)
    // 完成命中和接触判定后再扣保护时间，确保首个模拟步也受保护。
    for (const p of this.players) {
      if (p.protection > 0) p.protection = p.protection <= dt + 1e-8 ? 0 : p.protection - dt
    }
    if (!this.boss) this.bullets = []
    this.updateSparks(dt)
  }
  private updateSupplies(dt: number) {
    const route = flights[this.nextFlight]
    if (!this.flight && route && this.cam >= route.at) {
      this.flight = { x: this.cam + 545, y: 83, age: 0, cargo: route.gun }
      this.nextFlight++
    }
    const plane = this.flight
    if (plane) {
      plane.age += dt
      plane.x -= (plane.cargo ? 78 : 145) * dt
      plane.y = 83 + flights[this.nextFlight - 1].wave * Math.sin(plane.age * 2.5)
      if (plane.x < this.cam - 65) this.flight = undefined
    }
    // 以箱底扫过的高度找最近的承托面。桥面塌陷后继续落到水面。
    for (const item of this.items) {
      if (item.taken || item.vy === undefined) continue
      const bottom = item.y + 10
      let surface = 230
      for (const p of this.platforms) {
        if (p.timer >= 0.53 || item.x < p.x || item.x >= p.x + p.w || p.y < bottom) continue
        surface = Math.min(surface, p.y)
      }
      item.vy += 480 * dt
      item.y = Math.min(surface - 10, item.y + item.vy * dt)
      if (item.y === surface - 10) item.vy = 0
    }
  }
  // 只取主路表面。断桥下是河水，地图两端沿岸向画外延伸。
  private roadY(x: number) {
    x = Math.max(0, Math.min(end - 1, x))
    return this.platforms.find(p => p.type !== 1 && p.timer < 0.53 && x >= p.x && x < p.x + p.w)?.y ?? 246
  }
  private reinforce(dt: number) {
    // 回收离场或阵亡的增援，固定巡逻兵保留原有状态。
    for (let i = this.enemies.length - 1; i >= this.fixedGuardCount; i--) {
      const e = this.enemies[i]
      if (this.inFort || e.life <= 0 || e.x < this.cam - 32 || e.x > this.cam + 512)
        this.enemies.splice(i, 1)
    }
    if (this.inFort || !this.players.some(p => p.active)) return
    if (this.cam >= this.advanceX + 36) {
      this.advanceX = this.cam
      this.lastAdvance = this.time
    }
    const stalled = this.time - this.lastAdvance >= 2
    // 停留时缩短下一波的等待，预警开始后不再更换来袭方向。
    if (this.reinforcementWait > 1 && this.time > 4) {
      if (stalled) this.reinforcementWait = Math.min(this.reinforcementWait, 2.8)
      else this.reinforcementDir = -1
    }
    if (this.enemies.length >= this.fixedGuardCount + 3) return
    this.reinforcementWait -= dt
    if (this.reinforcementWait > 0) return
    const dir = this.reinforcementDir
    const x = this.cam + (dir > 0 ? -24 : 504)
    this.enemies.push(guard(x, this.roadY(x), 1.6, dir))
    this.reinforcementDir = -dir
    this.reinforcementWait = stalled ? 2.8 : 5
  }
  private rush(e: ReturnType<typeof guard>, dt: number) {
    const ground = this.roadY(e.x)
    const dx = e.runDir * (ground === 246 ? 68 : 108) * dt
    // 提前起跳越过台阶，落水后也能跃上对岸。
    if (e.y === ground && this.roadY(e.x + e.runDir * 26) < ground) e.vy = -330
    e.vy += 735 * dt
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
  private move(player: Player, index: number, dt: number) {
    const input = read(index, this.players.length === 2)
    const previousCooldown = player.cooldown
    player.cooldown = input.fire ? Math.max(-dt, player.cooldown - dt) : Math.max(0, player.cooldown - dt)
    player.kick = Math.max(0, player.kick - dt * 10)
    player.landing = Math.max(0, player.landing - dt)
    const previousFloor = player.floor
    if (input.jump) player.buffer = 0.13
    player.buffer -= dt
    if (player.buffer > 0 && player.grace > 0) {
      const drop = input.y === 1 && this.platforms.some(p =>
        p.type === 1 && player.floor === p.y && player.x >= p.x - 4 && player.x <= p.x + p.w + 4)
      // 脚底移到当前钢架下方，下一层仍正常参与碰撞。
      if (drop) player.y += 1
      else sfx.jump()
      player.vy = drop ? 80 : -311
      player.grace = player.buffer = player.floor = 0
    }
    player.low = input.y === 1 && !input.x && !!player.floor

    if (input.x) player.dir = input.x
    player.angle = player.low || !input.y ? 0 : input.y * (input.x ? diagonalAngle : Math.PI / 2)
    const speed = player.floor === 246 ? 80 : 141
    const oldX = player.x
    player.x = Math.max(this.cam + 10, Math.min(end - 132, player.x + input.x * speed * dt))
    // 实地平台从侧面挡住玩家；钢架平台只在下落时接住脚。
    for (const p of this.platforms) {
      if (p.type !== 0 || player.y <= p.y) continue
      if (oldX <= p.x - 5 && player.x > p.x - 5) player.x = p.x - 5
      if (oldX >= p.x + p.w + 5 && player.x < p.x + p.w + 5) player.x = p.x + p.w + 5
    }
    player.moving = player.x !== oldX
    if (player.moving && previousFloor) player.stride += Math.abs(player.x - oldX) / 4
    const prev = player.y
    player.vy += 735 * dt
    player.y += player.vy * dt
    player.floor = 0
    player.grace -= dt
    for (const p of this.platforms) {
      if (p.timer >= 0.53) continue
      if (player.x < p.x - 4 || player.x > p.x + p.w + 4 || prev > p.y || player.y < p.y) continue
      player.floor = p.y
      player.y = p.y
      if (p.type === 2 && p.timer < 0) p.timer = 0
    }
    if (player.y >= 246) player.floor = player.y = 246
    if (!previousFloor && player.floor && player.vy > 100) {
      player.landing = 0.067
      this.debris(player.x, player.floor === 246 ? 230 : player.y - 2, player.floor === 246 ? 'water' : 'dust')
      sfx.land(player.floor === 246)
    }
    if (player.floor) {
      player.vy = 0
      player.grace = 0.09
    }
    if (player.x > 446 && !this.warned) {
      this.warned = true
      this.message = '⚠  危桥 · 落水后跳回岸上'
      this.notice = 2
    }
    if (oldX < 1120 && player.x >= 1120) {
      this.message = '山脊伏击 · 射击红桶'
      this.notice = 1.8
    }
    if (oldX < 705 && player.x >= 705) {
      this.message = '固定炮台 · 红灯亮起后闪避'
      this.notice = 1.8
    }
    if (oldX < 3240 && player.x >= 3240) {
      this.message = '前方危桥 · 高路有补给'
      this.notice = 1.8
    }
    if (oldX < end - 830 && player.x >= end - 830) {
      this.message = '堡垒前线 · 高台瞄准核心'
      this.notice = 2
    }
    for (const p of this.items)
      if (!p.taken && !p.vy && Math.abs(player.x - p.x) < 16 && Math.abs(player.y - 15 - p.y) < 23) {
        p.taken = true
        const heal = p.gun === 'H' && player.lives < livesPerStage
        if (p.gun === 'H') player.lives = Math.min(livesPerStage, player.lives + 1)
        else if (p.gun === 'R') player.boosted = true
        else player.gun = p.gun
        player.score += 100
        this.message = {
          R: 'R · 子弹加速',
          S: '散射枪',
          M: '速射机枪',
          L: '激光枪',
          H: heal ? '奖励 1 条命 · +100' : '命数已满 · +100',
        }[p.gun]
        this.notice = 1.2
        sfx.pickup(p.gun === 'H')
      }
    if (player.floor === 246) {
      this.message = '↑  跳上河岸'
      this.notice = 0.3
    } else if (player.floor && this.platforms.some((p) => !p.type && p.x === player.x + 5)) {
      this.message = '↑  跳上高台'
      this.notice = 0.4
    }
    // 激光每次点按都立即重发，只撤掉当前玩家的旧光束。
    const laser = player.gun === 'L'
    const scatter = player.gun === 'S'
    if (!scatter || !input.fire || input.firePressed) player.spreadRounds = 0
    // 连射主轮之间交替补 1、2 发。只在跨过半程时触发，补射不重置主轮冷却。
    const followUp = player.spreadRounds >= 2 &&
      previousCooldown > player.followUpThreshold && player.cooldown <= player.followUpThreshold
    const fire = laser ? input.firePressed : input.fire && player.cooldown <= 1e-8
    if (fire || followUp) {
      if (laser) this.bullets = this.bullets.filter(b => b.gun !== 'L' || b.partner !== player.partner)
      player.kick = 1
      // 子弹从当前姿势的枪口射出（kick 已置 1，与本帧绘制的开火姿势一致）。
      const gun = muzzle(player.x, player.y, player.dir, player.angle, player.pose(this.time))
      const a = player.dir > 0 ? player.angle : Math.PI - player.angle
      const interval = (player.boosted ? boostedIntervals : fireIntervals)[player.gun]
      let fan = [0]
      if (followUp) fan = followUps[player.spreadRounds % 2]
      else if (scatter) {
        fan = player.spreadRounds === 0 ? spread : focusedSpread
        player.spreadRounds++
        // 按本轮开火时的间隔确定补射点，中途拾取 R 不改变本轮节奏。
        player.followUpThreshold = interval / 2 + 1e-8
      }
      for (const d of fan)
        this.shoot(gun.x, gun.y, a + d, player.boosted ? boostedBulletSpeed : baseBulletSpeed, false, player.gun, player.partner)
      if (!followUp) player.cooldown = interval + (player.cooldown > -dt ? player.cooldown : 0)
      sfx.gunshot(player.gun, interval)
    }
  }
  private updateSparks(dt: number) {
    if (this.blasts.length) {
      this.blasts = this.blasts.filter(b => {
        b.progress += dt / (b.size < 40 ? 0.36 : 0.6)
        return b.progress < 1
      })
    }
    this.sparks = this.sparks.filter((p) => {
      p.life -= dt
      p.vy += 260 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      return p.life > 0
    })
  }
}
