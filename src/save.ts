import { maxLives } from './game/constants'
import { isPlayable } from './stages'

// 进入一关时的状态，也是存档的内容。lives 和 scores 按玩家排列，双人时各有两项。
export type Entry = {
  stage: number
  lives: number[]
  scores: number[]
  // 从第一关连续打到这一关时，此前各关累计的用时和击毁数。
  campaign?: { time: number; kills: number }
}

const key = 'last-assault:save'

const amount = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
// 存档可能被改动，或来自旧版本，读出后逐项核对。
function valid({ stage, lives, scores, campaign }: Entry) {
  return (
    Number.isInteger(stage) &&
    isPlayable(stage) &&
    (lives.length === 1 || lives.length === 2) &&
    lives.every(n => Number.isInteger(n) && n >= 0 && n <= maxLives) &&
    lives.some(n => n > 0) &&
    scores.length === lives.length &&
    scores.every(amount) &&
    (!campaign || (amount(campaign.time) && amount(campaign.kills)))
  )
}
// 没有存档、内容无效或浏览器禁用本地存储时，都按没有存档处理。
export function loadSave(): Entry | undefined {
  try {
    const entry = JSON.parse(localStorage.getItem(key) ?? 'null')
    return entry && valid(entry) ? entry : undefined
  } catch {
    return undefined
  }
}
export function storeSave(entry?: Entry) {
  try {
    if (entry) localStorage.setItem(key, JSON.stringify(entry))
    else localStorage.removeItem(key)
  } catch {
    // 存不了就只在本次打开期间有效。
  }
}
