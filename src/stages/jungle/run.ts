import * as sfx from '../../audio'
import { W, gravity, groundY } from '../../game/constants'
import { fortGuns, fortPorts } from '../../game/geometry'
import type { Player } from '../../game/player'
import { RouteRun } from '../../game/route'
import type { Bullet } from '../../game/run'
import { bossHp, bossGun, bossGunLife, muzzleWarning, stalkerSpec } from '../../game/units'
import { openingNotice } from '../../story'
import { inMeadow, jungleLayout, rainfall, stalkers } from './layout'

const reloads = [1.55, 1.35, 1.18]
const shellSpeed = 135
// 同时离开草丛的潜伏兵上限。
const maxStalkers = 2
// 开枪后暴露多久，趴在草里才重新藏住。
const exposure = 1.2
// 闪电照亮的时间，以及雷声晚到的时间。
const boltTime = 0.34
const boltDelay = 0.7
const newStalker = (x: number, y: number, behind = false) => ({
  x, y, behind, vx: 0, vy: 0, travel: 0, face: -1, wait: 0, hit: 0, life: stalkerSpec.life as number,
  state: 'hide' as 'hide' | 'rustle' | 'leap' | 'run' | 'rest',
})
export type Stalker = ReturnType<typeof newStalker>

// 第一关：危桥、空投、雷雨高草、潜伏兵和装甲堡垒。
export class JungleRun extends RouteRun {
  firedPorts: number[] = []
  stalkers = stalkers.map(([x, y, behind]) => newStalker(x, y, behind))
  // 距上一道闪电的时间，以及下一道的间隔。
  private boltAge = 9
  private boltWait = 3
  private readonly heard = new Map<Player, number>()
  constructor(duo: boolean) {
    super(1, duo, openingNotice(1), bossHp.fort[duo ? 'duo' : 'solo'], jungleLayout)
    this.guns = [0, 1].map(() => bossGun(bossGunLife.fort[duo ? 'duo' : 'solo']))
  }

  // ───── 雷雨高草 ─────
  get rain() {
    return rainfall(this.cam)
  }
  // 闪电的亮度，先闪一下，再亮一次后衰减。
  get bolt() {
    const t = this.boltAge / boltTime
    return t >= 1 ? 0 : (t < 0.22 ? 1 - t * 3 : 1 - t) * this.rain
  }
  protected concealed(player: Player) {
    return player.low && inMeadow(player.x, player.floor) && this.time - (this.heard.get(player) ?? -9) > exposure
  }
  protected updateMachinery(dt: number) {
    for (const p of this.players) if (p.kick > 0) this.heard.set(p, this.time)
    const before = this.boltAge
    this.boltAge += dt
    if (before < boltDelay && this.boltAge >= boltDelay) sfx.thunder()
    if (this.rain > 0.3 && !this.inFort && (this.boltWait -= dt) <= 0) {
      this.boltAge = 0
      this.boltWait = 5 + Math.random() * 3
    }
    this.updateStalkers(dt)
  }
  private updateStalkers(dt: number) {
    let roused = this.stalkers.filter(s => s.life > 0 && s.state !== 'hide' && Math.abs(s.x - this.cam - W / 2) < W / 2 + 40).length
    for (const s of this.stalkers) {
      if (s.life <= 0 || s.x < this.cam - 40 || s.x > this.cam + W + 40) continue
      s.hit -= dt
      const target = this.target(s.x)
      const dx = target.x - s.x
      if (s.state === 'hide') {
        s.face = Math.sign(dx) || s.face
        const near = Math.abs(dx) < stalkerSpec.reach && Math.abs(target.y - s.y) < 70
        if (roused >= maxStalkers || !target.active || !near || (s.behind && dx < 45)) continue
        roused++
        s.state = 'rustle'
        s.wait = stalkerSpec.rustle
        sfx.rustle()
      }
      s.wait -= dt
      if (s.state === 'rustle') {
        if (s.wait > 0) continue
        s.state = 'leap'
        s.face = Math.sign(dx) || s.face
        s.vx = s.face * Math.min(165, Math.max(70, Math.abs(dx) * 1.6))
        s.vy = -235
      }
      if (s.state === 'leap') {
        s.vy += gravity * dt
        s.y += s.vy * dt
        if (s.y <= this.roadY(s.x + s.vx * dt)) s.x += s.vx * dt
        const floor = this.roadY(s.x)
        if (s.vy < 0 || s.y < floor) continue
        s.y = floor
        s.vy = 0
        s.state = 'rest'
        s.wait = stalkerSpec.rest
        continue
      }
      if (s.state === 'rest') {
        if (s.wait > 0) continue
        s.state = 'run'
        s.face = Math.sign(dx) || s.face
      }
      this.trek(s, s.face * stalkerSpec.speed * dt, dt)
      // 冲过头后停一下再转身。
      if (s.vy || dx * s.face > -50) continue
      s.state = 'rest'
      s.wait = stalkerSpec.rest
    }
  }
  protected touchesHazard(player: Player) {
    return this.stalkers.some(
      s =>
        s.life > 0 && s.state !== 'hide' && s.state !== 'rustle' &&
        Math.abs(s.x - player.x) < 14 && player.y > s.y - 28 && player.y - (player.low ? 11 : 30) < s.y,
    )
  }
  protected scorch(x: number, y: number, radius: number, b: Bullet) {
    for (const s of this.stalkers) {
      if (s.life <= 0 || Math.hypot(s.x - x, s.y - y) >= radius) continue
      s.life = 0
      this.award(b, stalkerSpec.points)
      this.burst(s.x, s.y - 12)
    }
  }
  // 趴在草里时只有贴地的弹道打得到。
  protected hitMachinery(b: Bullet) {
    const s = this.stalkers.find(s => {
      const prone = s.state === 'hide' || s.state === 'rustle'
      return s.life > 0 && Math.abs(s.x - b.x) < (prone ? 16 : 11) && b.y > s.y - (prone ? 13 : 36) && b.y <= s.y
    })
    if (!s) return false
    if (this.strike(s, b, stalkerSpec.points, () => sfx.impact(false))) this.blasts.push({ x: s.x, y: s.y - 12, size: 30, progress: 0 })
    return true
  }

  // ───── 装甲堡垒 ─────
  protected updateBoss(dt: number) {
    if (!this.inFort) return
    this.bossWait -= dt
    const warned = this.bossWait <= muzzleWarning && this.bossWait + dt > muzzleWarning
    if (warned && fortPorts(this.phase, this.volley, this.guns).length === 2) sfx.alarm()
    if (this.bossWait > 0) return
    this.firedPorts = fortPorts(this.phase, this.volley++, this.guns)
    this.bossWait = reloads[this.phase]
    if (!this.firedPorts.length) return
    this.cannonFlash = 0.1
    const x = this.layout.bossX + fortGuns.x
    const target = this.target(x)
    for (const port of this.firedPorts) {
      const y = groundY + port
      const a = Math.atan2(target.aimY - y, target.x - x)
      const fan = port === fortGuns.upper ? [-0.36, 0, 0.36] : this.phase === 1 ? [-0.14, 0.14] : [0]
      for (const d of fan) this.shoot(x, y, a + d, shellSpeed, true)
    }
    sfx.cannon()
  }
  // 换炮型时重新给足读招时间。
  protected onPhaseChange() {
    this.bossWait = Math.max(this.bossWait, 0.72)
  }
}
