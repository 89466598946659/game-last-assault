import type { Platform } from '../game/layout'
import type { Run } from '../game/run'
import type { Pen } from '../render/art'
import type { HatchStyle } from '../render/machines'
import type { Chapter } from '../story'

export type StageHud = {
  // 血条上的首领名称。
  boss: string
  // 血条和提示条的纵坐标，默认在画面上方。
  bossY?: number
  noticeY?: number
  // 首领战中仍显示提示条，需把血条移到画面下方。
  bossNotices?: boolean
  // 进度条刻度，0 到 1。
  ticks: readonly number[]
}

// 过关后的现场演出和结算文案。
export type Debrief = {
  // 结算面板的标题与副标题。
  title: string
  subtitle: string
  place: string
  speaker: string
  line: string
  // 背景在 aftermath.webp 中的起始行。
  sheetY: number
  paint(c: Pen, motion: number): void
}

// 尾声页的标题、背景和台词，版式与关前剧情页相同。curtain 是对白之后最后一幕的整幅画面。
export type Ending = Pick<Chapter, 'title' | 'name' | 'en' | 'area' | 'goal' | 'tint' | 'backdrop' | 'lines'> & { curtain: string }

// 一关的完整定义。公共代码只认这份接口，不判断关卡编号。
// 新增关卡：建目录 stages/<关卡>/ 实现它，再登记到 stages/index.ts。
export interface StageDef<R extends Run = Run> {
  create(duo: boolean): R
  // 首次进入本关前载入图片、预绘贴图。借用别关的贴图时，要连同那一批一起准备。
  prepare(): Promise<unknown>
  // 用到的平台与桥，载入共用素材时按宽度预绘。
  platforms: readonly Pick<Platform, 'type' | 'w'>[]
  rivers?: readonly (readonly [x: number, w: number, y: number])[]

  // 地堡炮外框的款式，本关有地堡炮时填写。
  hatch?: HatchStyle

  // ───── 绘制，由远到近 ─────
  // 远景，使用屏幕坐标；其余均为世界坐标。
  background(c: Pen, g: R): void
  scenery(c: Pen, g: R): void
  platform(c: Pen, p: Platform, g: R): void
  // 平台之后、敌兵之前的机关。
  machinery?(c: Pen, g: R): void
  // 首领，画在补给之后、守卫之前。
  boss?(c: Pen, g: R): void
  // 遮挡视线的天气，盖住人物，但不盖住爆炸和子弹。
  veil?(c: Pen, g: R): void
  // 盖在人物和子弹前面的部分，如水面。
  foreground?(c: Pen, g: R): void
  showsSupplies?(g: R): boolean

  hud: StageHud
  debrief: Debrief
  // 最后一关：战后演出之后播放尾声，再显示全程战绩。
  ending?: Ending
}
