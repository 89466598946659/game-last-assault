import * as sfx from '../../audio'
import { groundY } from '../../game/constants'
import { armPose } from '../../game/geometry'
import type { Player } from '../../game/player'
import { RouteRun } from '../../game/route'
import type { Bullet } from '../../game/run'
import { bossBarHp, crawlerSpec } from '../../game/units'
import { openingNotice } from '../../story'
import { belts, crawlerStarts, impactAt, millLayout, pressAge, pressHalf, presses, ram, ramTop, armHalf } from './layout'

const { bossX } = millLayout
const shockwaveSpeed = 102

// 第二关：传送带、冲压机、履带巡检机和机械臂「绞肉机」。
export class MillRun extends RouteRun {
  crawlers = crawlerStarts.map(x => ({ x, y: groundY, life: crawlerSpec.life, hit: 0, wait: 0.7 }))
  // 机械臂从 armFrom 移到 armX 上方重砸，armSweep 为落地后横推的距离。
  armX = bossX - 140
  armFrom = this.armX
  armAge = -1
  armSweep = 0
  private armPhase = 0
  private followStrike = false
  constructor(duo: boolean) {
    super(2, duo, openingNotice(2), bossBarHp.grinder, millLayout)
  }
  protected drift(player: Player) {
    if (player.floor !== groundY) return 0
    return belts.find(([x, w]) => player.x >= x && player.x < x + w)?.[2] ?? 0
  }
  protected updateMachinery(dt: number) {
    this.updateCrawlers(dt)
    presses.forEach((x, i) => {
      if (x > this.cam - 20 && x < this.cam + 500) this.crush(x, pressAge(this.time, i), pressHalf, dt)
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
      this.debris(x, groundY, 'hit')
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
      this.bossWait = this.followStrike ? (this.armSweep ? 2.65 : 1.9) : 3.3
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
