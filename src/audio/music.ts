// 首页开场曲与战斗配乐。
import { Slot, ctx, fade, music, play, slots, stageTrack, titleTrack, unlock, type Voice } from './mixer'
import { loadSamples } from './samples'
import { stopAmbience } from './ambience'

export let musicOn = true
// 首页是否应播放开场曲、战斗配乐是否应播放。录音就绪后据此补播。
let titleActive = false,
  playing = false
// TODO: 首领战和结局还没有专属配乐，首领战沿用本关的。
// 当前关卡的配乐名。
let current = stageTrack(1)
let track: Voice | undefined, intro: Voice | undefined
let trackStart = 0,
  offset = 0

// 音效和开场曲在模块加载时就开始下载解码，首次点击后即可出声。
void loadSamples(name => !name.endsWith('-loop'), group => {
  if (group === titleTrack) playTitle()
})
// 关卡配乐较大，用到哪一关才下载哪一首；开打时还没载完，载完后补播。
export function loadTrack(stage: number) {
  const wanted = stageTrack(stage)
  void loadSamples(name => name === wanted, group => {
    if (group === current && playing && !track && ctx) startTrack(ctx.currentTime)
  })
}

function playTitle() {
  if (titleActive && musicOn && !intro && ctx?.state === 'running') intro = play(titleTrack, { bus: music })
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
  track = play(current, { bus: music, when, offset, loop: true })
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
// 暂停时记下播放位置，继续时从断点接上；传入 stage 时从头播放该关的配乐。
export function soundtrack(active: boolean, stage?: number) {
  playing = active
  if (stage) {
    current = stageTrack(stage)
    loadTrack(stage)
  }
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
  if (stage) {
    offset = 0
    fade(slots[Slot.ui])
    fade(slots[Slot.finale])
  }
  startTrack(now)
}
