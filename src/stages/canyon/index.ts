import { revealAt } from '../../game/geometry'
import type { StageDef } from '../types'
import {
  canyonBackground,
  canyonDebrief,
  canyonPlatform,
  canyonScenery,
  drawCanyon,
  prepareCanyon,
} from './art'
import { ledges, outposts, turretPosts } from './layout'
import { CanyonRun } from './run'

export const canyon: StageDef<CanyonRun> = {
  create: duo => new CanyonRun(duo),
  prepare: prepareCanyon,
  platforms: [...ledges, ...outposts, ...turretPosts],
  background: canyonBackground,
  scenery: canyonScenery,
  platform: canyonPlatform,
  machinery: drawCanyon,
  // 登顶后画面留给夜枭。
  showsSupplies: g => !g.inFort,
  hud: {
    boss: '夜枭',
    // 提示放在下方，不挡住上方的落脚点和落石。
    noticeY: 248,
    // 按六段等分标记高度。
    ticks: [1, 2, 3, 4, 5].map(i => i / 6),
  },
  ambience: g => ({
    cutoff: 1500,
    wind: 0.115,
    pitch: 68,
    hum: g.progress === 1 && g.finale < revealAt ? 0.034 : 0,
    detail: 'gust',
  }),
  debrief: {
    title: '夜枭击落',
    subtitle: '低温罐坠河 · 流向新塔城',
    place: '峡谷出口    /    卡兰河下游',
    speaker: '战报',
    line: '夜枭坠毁后，几只破裂的低温罐随河水漂向新塔城。',
    sheetY: 838,
    paint: canyonDebrief,
  },
}
