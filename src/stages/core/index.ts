import { epilogue } from '../../story'
import type { StageDef } from '../types'
import { coreBackground, coreDebrief, coreForeground, coreMachinery, corePlatform, coreScenery, coreUnits, prepareCore } from './art'
import { CoreRun } from './run'

export const core: StageDef<CoreRun> = {
  create: duo => new CoreRun(duo),
  prepare: prepareCore,
  // 平台全部自绘，不用公共钢架贴图。
  platforms: [],
  background: coreBackground,
  scenery: coreScenery,
  platform: corePlatform,
  machinery: coreMachinery,
  boss: coreUnits,
  foreground: coreForeground,
  hud: {
    boss: '伊芙',
    bossY: 246,
    bossNotices: true,
    // 牢笼和逃生的起点。
    ticks: [0.55, 0.75],
  },
  ambience: g => ({
    cutoff: g.leg === 'escape' ? 700 : 240,
    wind: g.leg === 'escape' ? 0.12 : 0.05,
    pitch: g.inFort ? 34 : 41,
    hum: g.finale ? 0 : 0.026,
    detail: 'drip',
  }),
  debrief: {
    title: '赤潮终结',
    subtitle: '核心崩解 · 全员归队',
    place: '北境冰原    /    黎明',
    speaker: '灯塔',
    line: '看见你们了。欢迎回到地面，破晓。',
    sheetY: 2493,
    paint: coreDebrief,
  },
  ending: {
    title: '最终黎明之后',
    name: '尾声',
    en: 'THE LAST DAWN',
    area: '北境冰原 · 返航途中',
    goal: '回家',
    tint: '#3a3020',
    backdrop: new URL('../../../assets/scenery/dawn.webp', import.meta.url).href,
    curtain: new URL('../../../assets/scenery/epilogue.webp', import.meta.url).href,
    lines: epilogue,
  },
}
