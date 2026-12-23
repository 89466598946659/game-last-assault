import { W, leadX } from '../../game/constants'
import { toPlatforms } from '../../game/layout'
import type { StageDef } from '../types'
import { cityBackground, cityBoss, cityDebrief, cityMachinery, cityPlatform, cityScenery, cityWater, prepareCity } from './art'
import { blockade, cityLayout, floods } from './layout'
import { CityRun } from './run'

const { length } = cityLayout

export const city: StageDef<CityRun> = {
  create: duo => new CityRun(duo),
  prepare: prepareCity,
  platforms: toPlatforms(cityLayout.terrain),
  rivers: floods,
  background: cityBackground,
  scenery: cityScenery,
  platform: cityPlatform,
  machinery: cityMachinery,
  boss: cityBoss,
  foreground: cityWater,
  hud: {
    boss: '巨像',
    // 巨像占据画面上方，血条移到底部。
    bossY: 240,
    // 高架、封锁线和医院街区的起点。
    ticks: [floods[0][0], blockade[0] + leadX, 4230].map(x => (x - leadX) / (length - W)),
  },
  ambience: () => ({ cutoff: 420, wind: 0.08, pitch: 47, hum: 0.014, detail: 'siren' }),
  debrief: {
    title: '巨像倒下',
    subtitle: '通道打通 · 发现沃斯终端',
    place: '新塔城    /    市立医院门口',
    speaker: '灯塔',
    line: '等等……它军服上的肩章，是黑蝎司令沃斯的。',
    sheetY: 1254,
    paint: cityDebrief,
  },
}
