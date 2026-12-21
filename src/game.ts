import { terrain, patrols, drops, end, drones, fuel } from './level'
import { read } from './input'
import * as sfx from './audio'

// 一局游戏的全部状态与逻辑：移动、射击、拾取、敌人和堡垒攻击。不涉及绘制。
type Bullet = {
  x: number
  y: number
  vx: number
  vy: number
  enemy: boolean
  laser: boolean
  passed?: boolean
}
type Particle = { x: number; y: number; vx: number; vy: number; life: number; kind?: string }
export const livesPerStage = 30
export const spawnProtection = 2
const respawnDelay = 0.35

export class Player {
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
  protection = spawnProtection
  respawn = 0
  lives = livesPerStage
  get active() {
    return this.lives > 0 && this.respawn === 0
  }
  gun = 'R'
  get aimY() {
    return this.y - (this.low ? 8 : 18)
  }
}

// 一局的状态。step 以固定步长推进，坐标为世界像素。
export class Run {
  readonly players = [new Player()]
  constructor(duo = false) {
    if (duo) {
      const partner = new Player()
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
  drones = drones.map(([x, y]) => ({ x, y, base: x, alt: y, wait: 1.45, life: 3, hit: 0 }))
  score = 0
  message = '01  /  丛林哨站'
  notice = 2
  enemies = patrols.map(([x, y], i) => ({
    x,
    y,
    base: x,
    hit: 0,
    kick: 0,
    travel: 0,
    phase: 0,
    life: 2,
    wait: 1.1 + (i % 3) * 0.38,
  }))
  items = drops.map(([x, y, gun]) => ({ x, y, gun, taken: false }))
  bullets: Bullet[] = []
  sparks: Particle[] = []
  warned = false
  finale = 0
  boss = 55
  bossWait = 1.8
  volley = 0
  flash = 0
  platforms = terrain.map((p) => ({ ...p }))
  // 弹壳、尘土、命中火花和水花。
  debris(x: number, y: number, kind: 'shell' | 'dust' | 'hit' | 'water', dir = 1) {
    const shell = kind === 'shell'
    for (let i = 0; i < (shell ? 1 : 6); i++)
      this.sparks.push({
        x,
        y,
        vx: (shell ? -53 : Math.random() * 100 - 50) * dir,
        vy: -30 - Math.random() * 48,
        life: shell ? 0.38 : 0.11 + Math.random() * 0.13,
        kind,
      })
  }
  // 爆炸火花，n 较大时同时震屏。
  burst(x: number, y: number, n = 14, sound = sfx.explosion) {
    for (let i = 0; i < n; i++)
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
  shoot(x: number, y: number, a: number, speed: number, enemy: boolean, gun = 'R') {
    this.bullets.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      enemy,
      laser: !enemy && gun === 'L',
    })
  }
  // 当前这条命也计入剩余数。同一帧后续伤害由复活状态拦截。
  damage(player: Player) {
    if (!player.active || player.protection > 0) return
    player.lives--
    player.respawn = respawnDelay
    this.shake = 0.19
    this.burst(player.x, player.y - 16, 14, sfx.playerDeath)
  }
  private redeploy(player: Player) {
    // 从当前位置上方落回战场。保留武器，清除上一条命的动作和射击状态。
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
      if (this.finale < 1.1 && Math.floor(this.finale * 7) !== Math.floor((this.finale - dt) * 7))
        this.burst(2945 + Math.random() * 94, 100 + Math.random() * 99, 48)
      this.updateSparks(dt)
      return
    }
    this.time += dt
    this.shake = Math.max(0, this.shake - dt)
    this.flash -= dt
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
    this.cam = Math.min(end - 480, Math.max(this.cam, lead.x - 155))
    // 队友掉出画面时从领跑者上方归队，避免被镜头推入墙内。
    for (const p of this.players)
      if (p.active && p.x < this.cam + 10) {
        p.x = lead.x
        p.y = lead.y - 40
        p.vy = 0
        p.floor = p.grace = 0
        p.protection = Math.max(p.protection, 1)
      }
    for (const e of this.enemies) {
      if (e.life <= 0 || e.x < this.cam - 10 || e.x > this.cam + 465) continue
      e.hit -= dt
      e.kick = Math.max(0, e.kick - dt * 10)
      if (e.wait > 0.5) {
        const prev = e.x
        e.phase += dt * 2.6
        e.x = e.base + Math.sin(e.phase) * 15
        e.travel += Math.abs(e.x - prev) / 4
      }
      e.wait -= dt
      if (e.wait <= 0) {
        e.wait = 2.4
        e.kick = 1
        const target = this.target(e.x)
        this.shoot(e.x, e.y - 18, Math.atan2(target.aimY - e.y + 18, target.x - e.x), 107, true)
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
    if (this.inFort) {
      this.bossWait -= dt
      if (this.bossWait <= 0) {
        this.volley++
        this.bossWait = this.boss < 26 ? 1.1 : 1.55
        const y = this.volley % 2 ? 197 : 128
        const target = this.target(2942)
        const a = Math.atan2(target.aimY - y, target.x - 2942)
        for (const d of this.volley % 2 ? [0] : [-0.36, 0, 0.36]) this.shoot(2942, y, a + d, 135, true)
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
          if (Math.abs(player.x - b.x) < 8 && b.y > player.y - (player.low ? 13 : 29) && b.y < player.y + 2) {
            this.damage(player)
            return false
          }
        }
        return true
      }
      for (const barrel of this.barrels) {
        if (!barrel.active || Math.abs(b.x - barrel.x) > 9 || b.y < barrel.y - 24 || b.y > barrel.y) continue
        barrel.active = false
        this.burst(barrel.x, barrel.y - 12, 42)
        for (const e of this.enemies) {
          if (e.life > 0 && Math.hypot(e.x - barrel.x, e.y - barrel.y) < 94) {
            e.life = 0
            this.score += 200
            this.burst(e.x, e.y - 14)
          }
        }
        return false
      }
      for (const d of this.drones) {
        if (d.life <= 0 || Math.abs(d.x - b.x) > 13 || Math.abs(d.y - b.y) > 8) continue
        d.hit = 0.08
        d.life -= b.laser ? 3 : 1
        this.debris(b.x, b.y, 'hit')
        sfx.impact(true)
        if (d.life <= 0) {
          this.score += 350
          this.burst(d.x, d.y)
        }
        if (!b.laser) return false
      }
      for (const e of this.enemies)
        if (e.life > 0 && Math.abs(e.x - b.x) < 9 && b.y > e.y - 32 && b.y <= e.y) {
          e.hit = 0.08
          this.debris(b.x, b.y, 'hit')
          sfx.impact(false)
          e.life -= b.laser ? 2 : 1
          if (e.life <= 0) {
            this.score += 200
            this.burst(e.x, e.y - 17)
          }
          if (!b.laser) return false
        }
      if (this.inFort && b.x >= 2940 && b.y > 95 && b.y <= 215) {
        this.flash = 0.075
        this.debris(2940, b.y, 'hit')
        sfx.bossHit()
        if (Math.abs(b.y - 159) < 13) sfx.coreHit()
        this.boss -= b.laser || Math.abs(b.y - 159) < 13 ? 2 : 1
        if (this.boss <= 0) {
          this.boss = 0
          this.burst(2980, 156, 35)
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
  private move(player: Player, index: number, dt: number) {
    const input = read(index, this.players.length === 2)
    player.cooldown = input.fire ? Math.max(-dt, player.cooldown - dt) : Math.max(0, player.cooldown - dt)
    player.kick = Math.max(0, player.kick - dt * 10)
    player.landing = Math.max(0, player.landing - dt)
    const previousFloor = player.floor
    if (input.jump) player.buffer = 0.13
    player.buffer -= dt
    if (player.buffer > 0 && player.grace > 0) {
      player.vy = -311
      player.grace = player.buffer = player.floor = 0
      sfx.jump()
    }
    player.low = input.y === 1 && !input.x && !!player.floor

    if (input.x) player.dir = input.x
    player.angle = player.low ? 0 : Math.atan2(input.y, Math.abs(input.x) || Number(!input.y))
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
      this.debris(player.x, player.y - 2, player.floor === 246 ? 'water' : 'dust')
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
    if (oldX < 2230 && player.x >= 2230) {
      this.message = '堡垒前线 · 高台瞄准核心'
      this.notice = 2
    }
    for (const p of this.items)
      if (!p.taken && Math.abs(player.x - p.x) < 16 && Math.abs(player.y - 15 - p.y) < 23) {
        p.taken = true
        const heal = p.gun === 'H' && player.lives < livesPerStage
        if (p.gun === 'H') player.lives = Math.min(livesPerStage, player.lives + 1)
        else player.gun = p.gun
        this.score += 100
        this.message = {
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
    const py = player.aimY
    if (input.fire && player.cooldown <= 1e-8) {
      player.kick = 1
      if (player.gun !== 'L') this.debris(player.x, py, 'shell', player.dir)
      const a = player.dir > 0 ? player.angle : Math.PI - player.angle
      for (const d of player.gun === 'S' ? [-0.27, 0, 0.27] : [0])
        this.shoot(player.x, py, a + d, player.gun === 'L' ? 540 : 420, false, player.gun)
      const interval = player.gun === 'M' ? 0.085 : player.gun === 'S' ? 0.23 : 0.16
      player.cooldown = interval + (player.cooldown > -dt ? player.cooldown : 0)
      sfx.gunshot(player.gun)
    }
  }
  private updateSparks(dt: number) {
    this.sparks = this.sparks.filter((p) => {
      p.life -= dt
      p.vy += 260 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      return p.life > 0
    })
  }
}
