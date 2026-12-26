// 首页开场曲与战斗配乐。
import { Slot, bossTrack, ctx, dropFinale, endHold, endingTrack, fade, gameOverTrack, intros, music, play, slots, stageTrack, storyTrack, titleTrack, unlock, type Voice } from './mixer'
import { loadSamples, ready } from './samples'

export let musicOn = true
// 首页是否应播放开场曲、战斗配乐是否应播放。录音就绪后据此补播。
let titleActive = false,
  playing = false
// 当前的战斗配乐名，打到首领时换成首领战的。
let current = stageTrack(1)
let track: Voice | undefined, intro: Voice | undefined
let trackStart = 0,
  offset = 0

// 音效和开场曲在模块加载时就开始下载解码，首次点击后即可出声。
// 其余音乐较大，用到时才下载。
void loadSamples(name => !name.startsWith('music-') || name === titleTrack || name === gameOverTrack, onLoaded)
// 用到时还没载完的音乐，载完后补播。
function onLoaded(group: string) {
  if (group === titleTrack) playTitle()
  if (group === current && playing && !track && ctx) startTrack(ctx.currentTime)
  if (group === theme) startTheme()
}
// 用到哪一关才下载哪一关的配乐，首领战的一并载入。
export function loadTrack(stage: number) {
  const wanted = [stageTrack(stage), bossTrack]
  void loadSamples(name => wanted.includes(name), onLoaded)
}

// 剧情页、游戏结束和尾声的音乐各放一遍，离开那个页面时停掉。
let theme: string | undefined, themeVoice: Voice | undefined
function startTheme(delay = 0) {
  if (theme && !themeVoice && ctx) themeVoice = play(theme, { bus: music, when: ctx.currentTime + delay })
}
function playTheme(name: string, delay?: number) {
  stopTheme()
  theme = name
  void loadSamples(wanted => wanted === name, onLoaded)
  startTheme(delay)
}
function stopTheme() {
  fade(themeVoice, 0.05)
  theme = themeVoice = undefined
}
// 等最后一条命的阵亡声放完再响。
export const gameOverMusic = () => playTheme(gameOverTrack, 1.3)
// 跳过演出时直升机等声音可能还没放完，先收掉。
export function endingMusic() {
  dropFinale()
  playTheme(endingTrack)
}
export function storyMusic() {
  titleMusic(false)
  playTheme(storyTrack)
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
  dropFinale()
  stopTheme()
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
    stopTheme()
    current = stageTrack(stage)
    loadTrack(stage)
  }
  if (!ctx) return
  const now = ctx.currentTime
  if (track) {
    const lead = intros[current] ?? 0
    const played = now - trackStart
    offset = played < lead ? played : lead + ((played - lead) % (track.src.loopEnd - track.src.loopStart))
    fade(track, 0.03)
    track = undefined
  }
  if (!active) {
    endHold(0.02)
    return
  }
  if (stage) {
    offset = 0
    fade(slots[Slot.ui])
    dropFinale()
  }
  startTrack(now)
}
// 首领战期间每帧调用，从头换上首领战配乐；还没载完时先沿用本关的。
export function bossMusic() {
  if (!playing || !ctx || current === bossTrack || !ready(bossTrack)) return
  fade(track, 0.15)
  current = bossTrack
  offset = 0
  startTrack(ctx.currentTime)
}
