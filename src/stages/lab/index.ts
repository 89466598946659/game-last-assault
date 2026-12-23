import type { StageDef } from '../types'
import { labBackground, labDebrief, labForeground, labMachinery, labPlatform, labScenery, labUnits, prepareLab } from './art'
import { legs, routeLength } from './layout'
import { LabRun } from './run'

const [shaft, hall, well] = legs

export const lab: StageDef<LabRun> = {
  create: duo => new LabRun(duo),
  prepare: prepareLab,
  // 平台全部自绘，不用公共钢架贴图。
  platforms: [],
  background: labBackground,
  scenery: labScenery,
  platform: labPlatform,
  machinery: labMachinery,
  boss: labUnits,
  foreground: labForeground,
  hud: {
    boss: '寄生母体',
    bossY: 240,
    // 走廊、排液井和货梯的起点。
    ticks: [shaft, shaft + hall, shaft + hall + well].map(x => x / routeLength),
  },
  ambience: g => ({
    cutoff: g.leg === 'well' ? 900 : 300,
    wind: g.leg === 'well' ? 0.1 : 0.045,
    pitch: g.leg === 'lift' && g.ride ? 58 : g.inFort ? 37 : 46,
    hum: g.leg === 'lift' && g.ride ? 0.05 : g.finale ? 0 : 0.022,
    detail: 'drip',
  }),
  debrief: {
    title: '母体枯萎',
    subtitle: '井底洞开 · 通往原种巢穴',
    place: '永冬基地    /    实验区底层',
    speaker: '灯塔',
    line: '母体身后的墙裂开了。那条通道……在呼吸。',
    sheetY: 2080,
    paint: labDebrief,
  },
}
