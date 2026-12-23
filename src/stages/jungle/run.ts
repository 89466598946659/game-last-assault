import * as sfx from '../../audio'
import { groundY } from '../../game/constants'
import { fortGuns, fortPorts } from '../../game/geometry'
import { RouteRun } from '../../game/route'
import { bossBarHp, bossGun, muzzleWarning } from '../../game/units'
import { openingNotice } from '../../story'
import { jungleLayout } from './layout'

const reloads = [1.55, 1.35, 1.18]
const shellSpeed = 135

// 第一关：危桥、空投和装甲堡垒。
export class JungleRun extends RouteRun {
  firedPorts: number[] = []
  constructor(duo: boolean) {
    super(1, duo, openingNotice(1), bossBarHp.fort, jungleLayout)
    this.guns = [bossGun(), bossGun()]
  }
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
