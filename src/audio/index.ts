// 声音模块的统一出口。
import { playAmbience, stopAmbience, type Ambience } from './ambience'
import { pageCue, settleHold } from './cues'
import { Slot, ctx, effects, enabled, fade, setEnabled, slots, unlock } from './mixer'

export * from './cues'
export { enabled, unlock } from './mixer'
export { loadTrack, musicOn, soundtrack, titleMusic, toggleMusic } from './music'

export function toggleSound() {
  unlock()
  setEnabled(!enabled)
  if (!enabled) {
    stopAmbience()
    fade(slots[Slot.hold])
  }
  if (ctx) effects.gain.setTargetAtTime(+enabled, ctx.currentTime, 0.005)
  pageCue()
}
// 游戏进行中每帧调用。
export function tick(ambience: Ambience) {
  playAmbience(ambience)
  settleHold()
}
