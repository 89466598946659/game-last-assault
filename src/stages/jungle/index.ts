import { W, leadX } from '../../game/constants'
import { revealAt } from '../../game/geometry'
import { toPlatforms } from '../../game/layout'
import type { StageDef } from '../types'
import {
  jungleBackground,
  jungleBoss,
  jungleDebrief,
  jungleMachinery,
  junglePlatform,
  jungleScenery,
  jungleVeil,
  jungleWater,
  prepareJungle,
} from './art'
import { jungleLayout, rivers } from './layout'
import { JungleRun } from './run'

const { length } = jungleLayout
// 离河道中心多近时听到水声。
const riverRange = 290

export const jungle: StageDef<JungleRun> = {
  create: duo => new JungleRun(duo),
  prepare: prepareJungle,
  platforms: toPlatforms(jungleLayout.terrain),
  rivers,
  background: jungleBackground,
  scenery: jungleScenery,
  platform: junglePlatform,
  machinery: jungleMachinery,
  boss: jungleBoss,
  veil: jungleVeil,
  foreground: jungleWater,
  hud: {
    boss: '装甲堡垒',
    ticks: rivers.map(([x]) => (x - leadX) / (length - W)),
  },
  ambience(g) {
    const river = rivers.some(([x, w]) => Math.abs(g.cam + leadX - (x + w / 2)) < riverRange)
    return {
      cutoff: Math.max(river ? 1500 : 480, 480 + 2300 * g.rain),
      wind: Math.max(river ? 0.115 : 0.067, 0.067 + 0.07 * g.rain),
      pitch: 54,
      hum: 0,
      detail: g.finale >= revealAt ? 'gust' : g.rain > 0.3 ? 'drip' : 'insects',
    }
  },
  debrief: {
    title: '哨站攻克',
    subtitle: '缴获货运单 · 追查北岭钢铁厂',
    place: '河谷三桥    /    堡垒调度室',
    speaker: '灯塔',
    line: '货运单上还有一行字。冷藏车的目的地是北岭钢铁厂。',
    sheetY: 2,
    paint: jungleDebrief,
  },
}
