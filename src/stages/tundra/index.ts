import { W, leadX } from '../../game/constants'
import { toPlatforms } from '../../game/layout'
import type { StageDef } from '../types'
import {
  prepareTundra,
  tundraBackground,
  tundraBoss,
  tundraDebrief,
  tundraForeground,
  tundraMachinery,
  tundraPlatform,
  tundraScenery,
  tundraVeil,
} from './art'
import { cave, lakes, tundraLayout } from './layout'
import { TundraRun } from './run'

const { length } = tundraLayout

export const tundra: StageDef<TundraRun> = {
  create: duo => new TundraRun(duo),
  prepare: prepareTundra,
  platforms: toPlatforms(tundraLayout.terrain),
  background: tundraBackground,
  scenery: tundraScenery,
  platform: tundraPlatform,
  machinery: tundraMachinery,
  boss: tundraBoss,
  veil: tundraVeil,
  foreground: tundraForeground,
  hud: {
    boss: '猛犸',
    bossY: 240,
    // 冰湖、冰洞和外围防线的起点。
    ticks: [lakes[0][0], ...cave].map(x => (x - leadX) / (length - W)),
  },
  ambience(g) {
    const calm = g.sheltered
    return { cutoff: calm ? 260 : 520 + g.snow * 700, wind: calm ? 0.04 : 0.09 + g.snow * 0.1, pitch: 41, hum: g.inFort ? 0.03 : 0.01, detail: 'gust' }
  },
  debrief: {
    title: '猛犸击毁',
    subtitle: '残骸之下 · 发现升降井',
    place: '永冬基地    /    外围闸门',
    speaker: '灯塔',
    line: '残骸下面有一道升降井，一直通到冰层深处。',
    sheetY: 1667,
    paint: tundraDebrief,
  },
}
