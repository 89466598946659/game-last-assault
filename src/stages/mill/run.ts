import * as sfx from '../../audio'
import { groundY } from '../../game/constants'
import { armPose, fortPortHeights, fortPorts } from '../../game/geometry'
import type { Player } from '../../game/player'
import { RouteRun } from '../../game/route'
import type { Bullet } from '../../game/run'
import { bossBarHp, bossGun, crawlerSpec, muzzleWarning } from '../../game/units'
import { openingNotice } from '../../story'
import {
  armHalf,
  belts,
  cannonPivot,
  cannonReach,
  crawlerStarts,
  impactAt,
  millLayout,
  pressAge,
  pressHalf,
  pressShaking,
  presses,
  ram,
  ramTop,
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

// 第二关：传送带、冲压机、履带巡检机和机械臂「绞肉机」。
export class MillRun extends RouteRun {
  crawlers = crawlerStarts.map(x => ({ x, y: groundY, life: crawlerSpec.life, hit: 0, wait: 0.7 }))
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
  constructor(duo: boolean) {
    super(2, duo, openingNotice(2), duo ? bossBarHp.grinder.duo : bossBarHp.grinder.solo, millLayout)
    this.guns = fortPortHeights.map(bossGun)
  }
  protected drift(player: Player) {
    if (player.floor !== groundY) return 0
    return belts.find(([x, w]) => player.x >= x && player.x < x + w)?.[2] ?? 0
  }
  protected updateMachinery(dt: number) {
    this.updateCrawlers(dt)
    presses.forEach((x, i) => {
      if (x < this.cam - 20 || x > this.cam + 500) return
      const age = pressAge(this.time, i)
      // 抖动时从导轨上震落灰尘。
      if (pressShaking(age) && Math.random() < dt * 7) this.debris(x, ramTop + 4, 'dust')
      this.crush(x, age, pressHalf, dt)
    })
    if (this.inFort) this.updateArm(dt)
  }
  private updateCrawlers(dt: number) {
    for (const bot of this.crawlers) {
      if (bot.life <= 0 || bot.x > this.cam + 465 || bot.x < this.cam - 20) continue
      bot.hit = Math.max(0, bot.hit - dt)
      bot.wait -= dt
      if (bot.wait > 0) continue
      bot.x -= crawlerSpec.speed * dt
      if (this.roadY(bot.x - 14) === bot.y) continue
      // 撞上台阶或冲出路面后报废。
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
    return this.crawlers.some(bot => bot.life > 0 && Math.abs(bot.x - player.x) < 21 && player.y > bot.y - 20)
  }
  protected hitMachinery(b: Bullet) {
    const bot = this.crawlers.find(
      o => o.life > 0 && Math.abs(o.x - b.x) <= 16 && b.y >= o.y - 20 && b.y <= o.y,
    )
    if (!bot) return false
    if (this.strike(bot, b, crawlerSpec.points)) this.burst(bot.x, bot.y - 10)
    return true
  }
}
