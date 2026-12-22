import { W, leadX } from '../../game/constants'
import { toPlatforms } from '../../game/layout'
import type { StageDef } from '../types'
import { millBackground, millBoss, millDebrief, millLine, millPlatform, millScenery, prepareMill } from './art'
import { belts, coldZone, millLayout } from './layout'
import { MillRun } from './run'

const { length } = millLayout

export const mill: StageDef<MillRun> = {
  create: duo => new MillRun(duo),
  prepare: prepareMill,
  platforms: toPlatforms(millLayout.terrain),
  background: millBackground,
  scenery: millScenery,
  platform: millPlatform,
  machinery: millLine,
  boss: millBoss,
  hud: {
    boss: '绞肉机',
    // 机械臂占据画面上方，血条移到底部。
    bossY: 233,
    ticks: belts.map(([x]) => (x - leadX) / (length - W)),
  },
  ambience(g) {
    const cold = g.cam > coldZone[0] && g.cam < coldZone[1]
    return { cutoff: cold ? 980 : 320, wind: 0.067, pitch: cold ? 96 : 54, hum: 0.022, detail: 'steam' }
  },
  debrief: {
    title: '工厂攻克',
    subtitle: '冷库已空 · 日志指向鹰巢',
    place: '北岭钢铁厂    /    地下冷库',
    speaker: '苍狼',
    line: '罐子全空了。日志上最后一班车，去了鹰巢机场。',
    sheetY: 419,
    paint: millDebrief,
  },
}
