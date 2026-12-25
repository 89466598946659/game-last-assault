import * as sfx from '../../audio'
import { groundY } from '../../game/constants'
import { armPose, fortPortHeights, fortPorts } from '../../game/geometry'
import { ferryPush, sail, type Ferry } from '../../game/ferry'
import { STEEL } from '../../game/layout'
import type { Player } from '../../game/player'
import { RouteRun } from '../../game/route'
import type { Bullet } from '../../game/run'
import { bossHp, bossGun, bossGunLife, crawlerSpec, flamerSpec, guardSpec, maxReinforcements, muzzleWarning, spikeWallSpec, type Guard } from '../../game/units'
import { openingNotice } from '../../story'
import {
  armHalf,
  belts,
  bossBelt,
  bossBeltSpeeds,
  cannonPivot,
  cannonReach,
  crawlerStarts,
  flamers,
  impactAt,
  meltY,
  millLayout,
  poolAt,
  pools,
  pressAge,
  pressHalf,
  pressShaking,
  presses,
  ram,
  ramTop,
  slagBurn,
  slagCharge,
  slagFlight,
  slagHalf,
  slagMouth,
  slings,
  slingY,
  spikeCore,
  spikeHalf,
  spikeRow,
  spikeWalls,
} from './layout'

const { bossX } = millLayout
const shockwaveSpeed = 102
const shellSpeed = 118
// 双炮每轮的间隔，以及下炮连射的间隔。
const cannonReloads = [2.3, 2, 1.8]
const burstGap = 0.16
// 重锤收回后到下一次锁定的间隔（含本次动作）。双炮全毁后重锤加快。
const armReloads = [3.1, 2.9, 2.7]
const enraged = 0.85
// 炉渣每轮的间隔、落点相对玩家的偏移，以及下落加速度。
const slagReloads = [6, 5.2, 4.6]
const slagSpreads = [[0, -58], [0, -56, 56], [0, -52, 52, -104]]
const slagGravity = 300
// 喷火兵离开原位的最远距离，以及燃料罐爆炸的半径。
const flamerRange = 70
const tankBlast = 76
// 离池子多近时停止增援。
const poolside = 170
// 火舌的喷口位置和上下沿（离脚底的高度）。下沿高过趴下的人。
export const nozzle = { x: 20, y: 22 }
const flameTop = 30
const flameBottom = 14
const newFlamer = ([x, y]: readonly [number, number]) => ({
  x, y, base: x, life: flamerSpec.life as number, hit: 0, face: -1, travel: 0, wait: 0.6,
  state: 'walk' as 'walk' | 'light' | 'burn' | 'rest',
})
export type Flamer = ReturnType<typeof newFlamer>
// 火舌的长度，喷出和收回都有过程，绘制与伤害共用。
export const flameLength = (f: Pick<Flamer, 'state' | 'wait'>) =>
  f.state === 'burn' ? flamerSpec.flame * Math.min(1, (flamerSpec.burn - f.wait) / 0.2, f.wait / 0.15) : 0

// 尖刺墙，fallen 为打碎后经过的秒数。
const newSpikeWall = ([x, y, rows]: readonly [number, number, number]) => ({ x, y, rows, top: y - rows * spikeRow, life: spikeWallSpec.life as number, hit: 0, fallen: 0 })
export type SpikeWall = ReturnType<typeof newSpikeWall>
// 增援离墙多远时停下。
const wallStandoff = 34

// 炉渣，burn 为落地后剩余的燃烧时间，0 表示还在飞。
export type Slag = { x: number; y: number; vx: number; vy: number; spin: number; burn: number }

// 第二关：传送带、冲压机、履带巡检机、钢水池吊板、喷火兵和机械臂「绞肉机」。
export class MillRun extends RouteRun {
  readonly walksOff = true
  crawlers = crawlerStarts.map(x => ({ x, y: groundY, life: crawlerSpec.life, hit: 0, wait: 0.7 }))
  flamers = flamers.map(newFlamer)
  spikeWalls = spikeWalls.map(newSpikeWall)
  // 天车吊板，在玩家移动前更新位置。
  readonly slings: Ferry[] = slings.map(({ from, to, w, period }) => ({
    deck: { x: from - w / 2, y: slingY, w, type: STEEL, timer: -1 }, from, to, period, vx: 0,
  }))
  // 机械臂从 armFrom 移到 armX 上方重砸，armSweep 为落地后横推的距离。
  armX = bossX - 140
  armFrom = this.armX
  armAge = -1
  armSweep = 0
  private armPhase = 0
  // 双炮与重锤各自计时。
  cannonWait = 2.6
  cannonRound = 0
  // 下炮连射中尚未打出的炮弹。
  private burstLeft = 0
  private burstWait = 0
  // 每门炮的后坐，1 为刚开火。
  recoils = [0, 0]
  private followStrike = false
  slagWait = 4.5
  slags: Slag[] = []
  // 首领脚下传送带的当前速度和累计行程。
  private beltSpeed = 0
  beltTravel = 0
  constructor(duo: boolean) {
    super(2, duo, openingNotice(2), bossHp.grinder[duo ? 'duo' : 'solo'], millLayout)
    this.guns = fortPortHeights.map(() => bossGun(bossGunLife.grinder[duo ? 'duo' : 'solo']))
    this.platforms.push(...this.slings.map(s => s.deck))
  }
  step(dt: number) {
    if (this.boss > 0) for (const s of this.slings) sail(s, this.time + dt, dt)
    // 首领倒下后断电，传送带慢慢停住。
    else this.runBelt(0, dt)
    super.step(dt)
  }
  toBoss() {
    super.toBoss()
    this.spikeWalls = []
  }
  protected drift(player: Player) {
    if (player.floor !== groundY) return ferryPush(this.slings, player) ?? 0
    const [x, w] = bossBelt
    if (player.x >= x && player.x < x + w) return this.beltSpeed
    return belts.find(([x, w]) => player.x >= x && player.x < x + w)?.[2] ?? 0
  }
  protected updateMachinery(dt: number) {
    this.updateCrawlers(dt)
    this.updateFlamers(dt)
    for (const w of this.spikeWalls) {
      w.hit = Math.max(0, w.hit - dt)
      if (w.life <= 0) w.fallen += dt
    }
    this.scald()
    presses.forEach(([x, i]) => {
      if (x < this.cam - 20 || x > this.cam + 500) return
      const age = pressAge(this.time, i)
      // 抖动时从导轨上震落灰尘。
      if (pressShaking(age) && Math.random() < dt * 7) this.debris(x, ramTop + 4, 'dust')
      this.crush(x, age, pressHalf, dt)
    })
    if (this.inFort) this.updateArm(dt)
  }

  // ───── 尖刺墙 ─────
  // 从 from 到 to 之间最先碰到的完好的墙，margin 为提前量。
  private wallAhead(from: number, to: number, margin: number) {
    const dir = Math.sign(to - from) || 1
    return this.spikeWalls
      .filter(w => w.life > 0 && (w.x - from) * dir > -margin && (w.x - to) * dir < margin)
      .reduce<SpikeWall | undefined>((a, b) => (a && Math.abs(a.x - from) <= Math.abs(b.x - from) ? a : b), undefined)
  }
  private crack(w: SpikeWall, b: Bullet, damage: number) {
    if (!this.strike(w, { ...b, damage }, spikeWallSpec.points, this.bossHitSound)) return
    this.burst(w.x, w.y - 22, 26)
    this.blasts.push({ x: w.x, y: w.top + 24, size: 38, progress: 0 })
    for (let y = w.top; y < w.y; y += spikeRow) this.debris(w.x, y + 8, 'dust')
    sfx.press()
  }
  protected obstructs(b: Bullet, dt: number) {
    const step = Math.hypot(b.vx, b.vy) * dt
    // 贴着墙开枪时枪口已经伸到墙后，刚出膛的子弹从开枪的人身上算起。
    const fresh = !b.enemy && b.vx && Math.hypot(b.x - b.ox, b.y - b.oy) <= step * 1.5
    const from = fresh ? this.players[Number(b.partner)].x : b.x - b.vx * dt
    const w = this.wallAhead(from, b.x, spikeCore)
    if (!w || b.y < w.top - 4 || b.y > w.y) return false
    if (!b.enemy) this.crack(w, b, b.damage)
    return true
  }
  // 墙是实物，复活保护期内也穿不过去。
  protected shoulder(player: Player, from: number, dt: number) {
    super.shoulder(player, from, dt)
    for (const w of this.spikeWalls) {
      if (w.life <= 0 || player.y <= w.top || player.y > w.y + 4 || Math.abs(player.x - w.x) >= spikeHalf + 3) continue
      player.x = w.x + (Math.sign(from - w.x) || -player.dir) * (spikeHalf + 3)
    }
  }
  private impaled(p: Player) {
    return this.spikeWalls.some(w => w.life > 0 && Math.abs(p.x - w.x) < spikeHalf + 3.5 && p.y > w.top - 6 && p.y <= w.y + 4)
  }

  // ───── 钢水池 ─────
  // 掉进钢水，不受复活保护。
  private scald() {
    // 有人正在过池，或入场点落在池子上时不出兵，免得增援堆在岸边堵住落脚处。
    const crossing = this.players.some(p => pools.some(([x, w]) => p.x > x - poolside && p.x < x + w + poolside))
    this.reinforcementLimit = crossing || poolAt(this.cam + (this.reinforcementDir > 0 ? -24 : 504)) ? 0 : maxReinforcements
    for (const p of this.players) {
      if (!p.active || p.y < meltY || !poolAt(p.x)) continue
      p.protection = 0
      this.damage(p)
      sfx.sizzle()
    }
  }
  // 钢水池及岸边。左岸多留一段，落地前按着方向键也不会掉进去。
  protected treacherous(x: number) {
    // 完好的墙后面也不行，否则等于白白过了墙。
    return pools.some(([at, w]) => x > at - 56 && x < at + w + 10) || this.spikeWalls.some(w => w.life > 0 && w.x > this.cam && x > w.x - 44)
  }
  // 增援跑到池边或尖刺墙前就站定开枪。
  protected charge(e: Guard, dt: number) {
    const walled = this.wallAhead(e.x, e.x + e.runDir * wallStandoff, 0)
    if (walled && e.vy) return this.trek(e, 0, dt)
    if (e.vy || (!walled && !poolAt(e.x + e.runDir * 16))) return super.charge(e, dt)
    if (e.wait === Infinity) e.wait = guardSpec.reload
    e.wait = Math.min(e.wait, 0.5)
  }

  // ───── 喷火兵 ─────
  private updateFlamers(dt: number) {
    for (const f of this.flamers) {
      f.hit -= dt
      if (f.life <= 0 || f.x > this.cam + 465 || f.x < this.cam - 20) continue
      const target = this.target(f.x)
      const dx = target.x - f.x
      f.wait -= dt
      if (f.state === 'walk' || f.state === 'rest') {
        if (f.wait > 0 || !target.active) continue
        f.state = 'walk'
        f.face = Math.sign(dx) || f.face
        if (Math.abs(dx) < flamerSpec.near && Math.abs(target.y - f.y) < 50) {
          f.state = 'light'
          f.wait = flamerSpec.light
          sfx.ignite()
          continue
        }
        const next = f.x + f.face * flamerSpec.speed * dt
        if (Math.abs(next - f.base) > flamerRange || this.roadY(next + f.face * 12) !== f.y || this.wallAhead(f.x, next, spikeHalf + 12)) continue
        f.travel += Math.abs(next - f.x)
        f.x = next
      } else if (f.state === 'light') {
        // 从点火到喷完歇气都不转身，可以跳过去打背后的罐子。
        if (f.wait > 0) continue
        f.state = 'burn'
        f.wait = flamerSpec.burn
        sfx.blaze()
      } else if (f.wait <= 0) {
        f.state = 'rest'
        f.wait = flamerSpec.rest
      } else this.sear(f)
    }
  }
  // 火舌被尖刺墙挡住时只喷到墙面。
  flameReach(f: Flamer) {
    const from = f.x + f.face * nozzle.x
    const w = this.wallAhead(f.x, from + f.face * flamerSpec.flame, 0)
    return Math.min(flameLength(f), w ? Math.max(0, Math.abs(w.x - from) - spikeCore) : Infinity)
  }
  private sear(f: Flamer) {
    const reach = this.flameReach(f)
    for (const p of this.players) {
      const along = (p.x - f.x) * f.face - nozzle.x
      if (along > -8 && along < reach && p.y > f.y - flameTop && p.y - (p.low ? 11 : 32) < f.y - flameBottom) this.damage(p)
    }
  }
  // 燃料罐爆炸，波及旁边的敌人。
  private rupture(f: Flamer, b: Bullet) {
    f.life = 0
    this.burst(f.x, f.y - 18, 40)
    for (const e of this.enemies) {
      if (e.life <= 0 || Math.hypot(e.x - f.x, e.y - f.y) >= tankBlast) continue
      e.life = 0
      this.award(b, guardSpec.points)
      this.burst(e.x, e.y - 14)
    }
    this.scorch(f.x, f.y, tankBlast, b)
  }
  protected scorch(x: number, y: number, radius: number, b: Bullet) {
    // 油桶和燃料罐的爆炸能直接炸碎尖刺墙。
    for (const w of this.spikeWalls) if (w.life > 0 && Math.hypot(w.x - x, Math.max(0, y - w.y, w.top - y)) < radius) this.crack(w, b, w.life)
    for (const f of this.flamers) {
      if (f.life <= 0 || Math.hypot(f.x - x, f.y - y) >= radius) continue
      this.award(b, flamerSpec.points)
      this.rupture(f, b)
    }
  }
  private hitFlamer(b: Bullet) {
    const f = this.flamers.find(f => f.life > 0 && Math.abs(f.x - b.x) < 14 && b.y > f.y - 40 && b.y <= f.y)
    if (!f) return false
    if (b.vx * f.face > 0) {
      this.award(b, flamerSpec.points)
      this.rupture(f, b)
    } else if (this.strike(f, b, flamerSpec.points)) this.burst(f.x, f.y - 17, 18)
    return true
  }

  private updateCrawlers(dt: number) {
    for (const bot of this.crawlers) {
      if (bot.life <= 0 || bot.x > this.cam + 465 || bot.x < this.cam - 20) continue
      bot.hit = Math.max(0, bot.hit - dt)
      bot.wait -= dt
      if (bot.wait > 0) continue
      bot.x -= crawlerSpec.speed * dt
      if (this.roadY(bot.x - 14) === bot.y && !this.wallAhead(bot.x, bot.x - 14, spikeCore)) continue
      // 撞上台阶、尖刺墙或冲出路面后报废。
      bot.life = 0
      this.burst(bot.x, bot.y - 10)
    }
  }
  // 锤头下沿压到的玩家受伤，half 为锤头半宽。
  private crush(x: number, age: number, half: number, dt: number) {
    const { bottom } = ram(age)
    if (bottom <= ramTop) return
    if (age >= impactAt && age - dt < impactAt) {
      this.debris(x, groundY, 'dust')
      this.shake = 0.13
      sfx.press()
    }
    for (const p of this.players)
      if (Math.abs(p.x - x) < half + 6 && p.y - (p.low ? 12 : 32) < bottom) this.damage(p)
  }
  private updateArm(dt: number) {
    this.bossWait -= dt
    if (this.bossWait <= 0) {
      const targets = this.players.filter(p => p.active)
      if (!targets.length) return
      this.armFrom = this.armX + this.armSweep
      this.armX = targets[this.volley++ % targets.length].x
      this.armAge = 0
      this.armPhase = this.phase
      sfx.alarm()
      this.armSweep = this.armPhase === 2 && !this.followStrike ? (this.armX < bossX - 180 ? 85 : -85) : 0
      // 两次独立锁定，第二次结束后留出瞄准窗口。
      this.followStrike = this.armPhase > 0 && !this.followStrike
      this.bossWait = this.followStrike ? (this.armSweep ? 2.65 : 1.9) : armReloads[this.armPhase]
      if (!this.followStrike && this.guns.every(gun => gun.life <= 0)) this.bossWait *= enraged
    }
    if (this.armAge < 0) return
    this.armAge += dt
    const pose = armPose(this.armFrom, this.armX, this.armSweep, this.armAge)
    this.crush(pose.x, pose.age, armHalf, dt)
    // 横推时只有落地一波，第二锤才追加冲击波。
    for (const at of this.armPhase && !this.armSweep ? [impactAt, 1.56] : [impactAt]) {
      if (this.armAge >= at && this.armAge - dt < at)
        for (const dir of [0, Math.PI]) this.shoot(this.armX, groundY - 9, dir, shockwaveSpeed, true)
    }
  }
  // ───── 双炮 ─────
  // 炮口位置与炮管朝向，绘制和弹道共用。
  cannonPose(i: number) {
    const x = bossX + cannonPivot
    const y = groundY + fortPortHeights[i]
    const target = this.target(x)
    const angle = Math.atan2(target.aimY - y, target.x - x)
    return { x, y, angle, muzzleX: x + Math.cos(angle) * cannonReach, muzzleY: y + Math.sin(angle) * cannonReach }
  }
  // 本轮开火的炮，亮红灯时即确定。
  get armed() {
    return fortPorts(this.phase, this.cannonRound, this.guns).map(port => fortPortHeights.indexOf(port))
  }
  protected updateBoss(dt: number) {
    if (!this.inFort) return
    this.updateSlag(dt)
    this.recoils = this.recoils.map(r => Math.max(0, r - dt * 6))
    if (this.burstLeft) {
      this.burstWait -= dt
      if (this.guns[1].life <= 0) this.burstLeft = 0
      else if (this.burstWait <= 0) {
        this.burstLeft--
        this.burstWait = burstGap
        this.fireCannon(1, [0])
      }
    }
    // 重锤锁定和落地期间不亮新的红灯，两种攻击不会同时要求躲避。
    const slamming = this.armAge >= 0.3 && this.armAge < impactAt + 0.1
    if (slamming && this.cannonWait > muzzleWarning) return
    this.cannonWait -= dt
    if (this.cannonWait > 0) return
    // 上炮从第二阶段起打三发扇面，下炮改为三连射。
    for (const i of this.armed) {
      this.fireCannon(i, i === 0 && this.phase ? [-0.24, 0, 0.24] : [0])
      if (i === 1 && this.phase) {
        this.burstLeft = 2
        this.burstWait = burstGap
      }
    }
    this.cannonRound++
    this.cannonWait = cannonReloads[this.phase]
  }
  // ───── 炉渣与传送带 ─────
  // 传送带逐渐变速，不会突然把人带走。
  private runBelt(speed: number, dt: number) {
    this.beltSpeed += Math.max(-40 * dt, Math.min(40 * dt, speed - this.beltSpeed))
    this.beltTravel += this.beltSpeed * dt
  }
  private updateSlag(dt: number) {
    this.runBelt(bossBeltSpeeds[this.phase], dt)
    const before = this.slagWait
    // 一轮里最后一锤下砸时开始蓄热，落地后抛出，赶在下一次锁定前落下，不会两招同时要躲。
    const held = before > slagCharge && before - dt <= slagCharge && !(!this.followStrike && this.armAge >= 0.35 && this.armAge < impactAt)
    if (!held) this.slagWait -= dt
    if (before > slagCharge && this.slagWait <= slagCharge) sfx.ignite()
    if (this.slagWait <= 0) {
      const x = bossX + slagMouth.x
      const y = slagMouth.y
      const aim = this.target(x).x
      for (const [i, d] of slagSpreads[this.phase].entries()) {
        // 靠边时落点收在场内。
        const to = Math.max(this.cam + 16, Math.min(bossX - 20, aim + d))
        const time = slagFlight + i * 0.12
        this.slags.push({ x, y, vx: (to - x) / time, vy: (groundY - y) / time - (slagGravity * time) / 2, spin: i * 2, burn: 0 })
      }
      this.slagWait = slagReloads[this.phase]
      sfx.blaze()
    }
    for (let i = this.slags.length - 1; i >= 0; i--) {
      const s = this.slags[i]
      if (s.burn) {
        s.burn -= dt
        if (s.burn <= 0) this.slags.splice(i, 1)
      } else {
        const from = s.y
        s.vy += slagGravity * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        // 钢架也接得住炉渣。
        const deck = this.platforms.filter(p => s.vy > 0 && from <= p.y && s.y >= p.y && s.x >= p.x && s.x < p.x + p.w)
        if (deck.length) {
          s.y = Math.min(...deck.map(p => p.y))
          s.burn = slagBurn
          sfx.sizzle()
        }
      }
      for (const p of this.players) {
        const top = p.y - (p.low ? 12 : 32)
        const hit = s.burn
          ? s.burn > 0.3 && Math.abs(p.x - s.x) < slagHalf + 3 && p.y > s.y - 7 && top < s.y
          : Math.abs(p.x - s.x) < 11 && s.y > top - 5 && s.y < p.y + 5
        if (hit) this.damage(p)
      }
    }
  }
  private fireCannon(i: number, fan: readonly number[]) {
    const { angle, muzzleX, muzzleY } = this.cannonPose(i)
    for (const d of fan) this.shoot(muzzleX, muzzleY, angle + d, shellSpeed, true)
    this.recoils[i] = 1
    sfx.cannon()
  }
  // 换炮型时重新给足读招时间。
  protected onPhaseChange() {
    this.cannonWait = Math.max(this.cannonWait, 0.9)
  }
  protected touchesHazard(player: Player) {
    return (
      this.impaled(player) ||
      this.crawlers.some(bot => bot.life > 0 && Math.abs(bot.x - player.x) < 21 && player.y > bot.y - 20) ||
      this.flamers.some(f => f.life > 0 && Math.abs(f.x - player.x) < 13 && player.y > f.y - 32 && player.y - (player.low ? 11 : 30) < f.y)
    )
  }
  protected hitMachinery(b: Bullet) {
    if (this.hitFlamer(b)) return true
    const bot = this.crawlers.find(
      o => o.life > 0 && Math.abs(o.x - b.x) <= 16 && b.y >= o.y - 20 && b.y <= o.y,
    )
    if (!bot) return false
    if (this.strike(bot, b, crawlerSpec.points)) this.burst(bot.x, bot.y - 10)
    return true
  }
}
