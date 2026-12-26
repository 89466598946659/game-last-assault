import * as sfx from '../audio'
import { W, noWater } from './constants'
import { footing, type Larva } from './crawlers'
import type { Player } from './player'
import { Run, type Bullet, type Landing } from './run'
import { larvaSpec } from './units'
import { Gun } from './weapons'

// 飘在空中的孢子，碰到人或被打中即碎。
export type Spore = { x: number; y: number; vx: number; vy: number; age: number }
export const sporeRadius = 7

// 分段推进的关卡：横向、纵向路段交替，没有水面，坑底致命，共用幼体、孢子和首领战空投。第六、七关使用。
export abstract class LegRun extends Run {
  larvae: Larva[] = []
  spores: Spore[] = []
  protected readonly waterline = noWater

  // ───── 重生 ─────
  // 画面内够宽的平台，每层交给 place 选出一个落脚点。left、right 为可落的横向范围，bottom 为最低高度。
  protected landings(left: number, right: number, bottom: number, place: (deck: Run['platforms'][number]) => Landing) {
    return this.platforms.filter(p => p.y >= this.camY + 66 && p.y <= bottom && p.x < right && p.x + p.w > left + 24).map(place)
  }
  // 横向路段以靠近 goal 为主；上下推进的路段以高度相近为主，免得凭空跳过或倒退几层。brink 为不得已才落的地方，排到最后。
  protected landingCost(player: Player, x: number, y: number, vertical: boolean, brink: boolean) {
    return (brink ? W * 2 : 0) + Math.abs(x - this.respawnX(player)) * (vertical ? 0.4 : 2) + Math.abs(y - player.y)
  }

  // ───── 空投 ─────
  // 首领战空投的武器落到平台上，落稳后才能拾取。
  protected dropItems(dt: number) {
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
  }

  // ───── 接触与命中 ─────
  // 孢子碰到的人。
  protected dusted(s: Spore) {
    return this.players.find(p => p.active && Math.abs(p.x - s.x) < sporeRadius + 4 && s.y > p.y - p.height(12) - 4 && s.y < p.y + 3)
  }
  // slack 为判定比孢子多出的半径。
  protected hitSpore(b: Bullet, slack: number) {
    const i = this.spores.findIndex(s => Math.hypot(s.x - b.x, s.y - b.y) < sporeRadius + slack)
    if (i < 0) return false
    this.debris(b.x, b.y, 'dust')
    this.spores.splice(i, 1)
    sfx.impact(false)
    return b.gun !== Gun.laser
  }
  protected hitLarva(b: Bullet) {
    const l = this.larvae.find(l => l.life > 0 && Math.abs(l.x - b.x) < 13 && b.y > l.y - 17 && b.y <= l.y + 2)
    if (!l) return false
    l.life = 0
    this.award(b, larvaSpec.points)
    this.blasts.push({ x: l.x, y: l.y - 7, size: 22, progress: 0 })
    sfx.impact(false)
    return b.gun !== Gun.laser
  }
}
