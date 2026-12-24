import type { Platform } from './layout'
import type { Player } from './player'

// 横向往复的平台：第二关的天车吊板和第三关的悬索平台共用。from、to 为中心点的两端，两端减速，留出上下的时间。
export type Ferry = { deck: Platform; from: number; to: number; period: number; vx: number }

// 须在玩家移动之前调用，站在上面的人再靠 ferryPush 随行。
export function sail(f: Ferry, time: number, dt: number) {
  const x = f.from + ((f.to - f.from) * (1 - Math.cos((time / f.period) * Math.PI * 2))) / 2 - f.deck.w / 2
  f.vx = (x - f.deck.x) / dt
  f.deck.x = x
}
export const ferryPush = (ferries: readonly Ferry[], player: Player) =>
  ferries.find(({ deck }) => player.floor === deck.y && player.x >= deck.x - 6 && player.x <= deck.x + deck.w + 6)?.vx
