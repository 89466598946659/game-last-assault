// 声音模块的统一出口。
import { pageCue } from './cues'
import { ctx, effects, enabled, endHold, setEnabled, unlock } from './mixer'

export * from './cues'
export { background, enabled, freezeFinale, thawFinale, unlock } from './mixer'
export { bossMusic, endingMusic, gameOverMusic, loadTrack, musicOn, soundtrack, storyMusic, titleMusic, toggleMusic } from './music'

export function toggleSound() {
  unlock()
  setEnabled(!enabled)
  if (!enabled) endHold()
  if (ctx) effects.gain.setTargetAtTime(+enabled, ctx.currentTime, 0.005)
  pageCue()
}
