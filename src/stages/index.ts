import { canyon } from './canyon'
import { city } from './city'
import { core } from './core'
import { jungle } from './jungle'
import { lab } from './lab'
import { mill } from './mill'
import { tundra } from './tundra'
import type { StageDef } from './types'

// 可玩关卡，按顺序排列。新关卡完成后加到末尾，流程、图谱和加载会自动接上。
export const stages: readonly StageDef[] = [jungle, mill, canyon, city, tundra, lab, core]

// 关卡编号从 1 开始，与 story.ts 的章节一致。
export const isPlayable = (stage: number) => stage >= 1 && stage <= stages.length
export function stageAt(stage: number) {
  const def = stages[stage - 1]
  if (!def) throw new Error(`第 ${stage} 关尚未开放`)
  return def
}
