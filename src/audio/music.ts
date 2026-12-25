// 首页开场曲与战斗配乐。
import { Slot, Track, ctx, fade, music, play, slots, unlock, type Voice } from './mixer'
import { loadSamples } from './samples'
import { stopAmbience } from './ambience'

export let musicOn = true
// 首页是否应播放开场曲、战斗配乐是否应播放。录音就绪后据此补播。
let titleActive = false,
  playing = false
// TODO: 配乐太少，七关和首领战都共用 music-stage01-loop.mp3。需要再找多首，至少区分不同关卡、首领战和结局，
// 找到后让 soundtrack() 按关卡选曲，并在 assets/audio/LICENSE.md 记下来源和授权。
let track: Voice | undefined, intro: Voice | undefined
let trackStart = 0,
  offset = 0

// 录音在模块加载时就开始下载解码，首次点击后即可出声。
void loadSamples(group => {
  if (group === Track.title) playTitle()
  if (group === Track.battle && playing && !track && ctx) startTrack(ctx.currentTime)
})

function playTitle() {
  if (titleActive && musicOn && !intro && ctx?.state === 'running') intro = play(Track.title, { bus: music })
}
function stopTitle(time?: number) {
  fade(intro, time)
  intro = undefined
}
export function titleMusic(active: boolean) {
  titleActive = active
  if (!active) {
    stopTitle(0.018)
    return
  }
  fade(slots[Slot.ui])
  fade(slots[Slot.finale])
  unlock()
  if (ctx) ctx.onstatechange = playTitle
  playTitle()
}
function startTrack(when: number) {
  track = play(Track.battle, { bus: music, when, offset, loop: true })
  trackStart = when - offset
}
export function toggleMusic() {
  unlock()
  musicOn = !musicOn
  if (ctx) music.gain.setTargetAtTime(+musicOn, ctx.currentTime, 0.012)
  if (!titleActive) return
  if (musicOn) playTitle()
  else stopTitle()
}
// 暂停时记下播放位置，继续时从断点接上；restart 从头播放。
export function soundtrack(active: boolean, restart = false) {
  playing = active
  if (!ctx) return
  const now = ctx.currentTime
  if (track) {
    offset = (now - trackStart) % (track.src.loopEnd - track.src.loopStart)
    fade(track, 0.03)
    track = undefined
  }
  if (!active) {
    stopAmbience()
    fade(slots[Slot.hold], 0.02)
    return
  }
  if (restart) {
    offset = 0
    fade(slots[Slot.ui])
    fade(slots[Slot.finale])
  }
  startTrack(now)
}
