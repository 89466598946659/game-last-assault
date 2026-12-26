import Phaser from 'phaser'
import {
  background,
  bossMusic,
  chime,
  enabled,
  endingMusic,
  freezeFinale,
  gameOverMusic,
  musicOn,
  pageCue,
  selectCue,
  settleHold,
  soundtrack,
  stageClear,
  storyMusic,
  thawFinale,
  titleMusic,
  toggleMusic,
  toggleSound,
  typeCue,
  unlock,
} from './audio'
import { maxLives, scale } from './game/constants'
import { sceneLength } from './game/geometry'
import { bossPoints } from './game/units'
import { Key, bind, reset, type Command } from './input'
import { typedLength } from './render/aftermath'
import { drawFrame, drawTitle } from './render/draw'
import { isReady, prepareStage, preload } from './preload'
import { loadSave, storeSave, type Entry } from './save'
import { isPlayable, stageAt } from './stages'
import { chapters } from './story'
import { advance, closeBriefing, drawCurtain, openBriefing, openEnding, setAction } from './ui/briefing'
import { mountBossRush } from './ui/bossRush'
import { browse, closeCodex, openCodex } from './ui/codex'
import { el, show, touch } from './ui/dom'
import { preparePortraits } from './ui/portraits'
import {
  buildLevels,
  openPanel,
  openTitle,
  setConfirm,
  setStart,
  setToggle,
  showHelp,
  showLevel,
  stopCounting,
  type PanelState,
} from './ui/menu'

const Mode = {
  title: 'title',
  codex: 'codex',
  story: 'story',
  ending: 'ending',
  play: 'play',
  pause: 'pause',
  win: 'win',
  lost: 'lost',
} as const
type Mode = (typeof Mode)[keyof typeof Mode]

const firstStage = 1
const fullLives = (players: number) => Array<number>(players).fill(maxLives)
// 从首页选关重新开始：满命、0 分，从第一关起才累计全程战绩。
const freshEntry = (stage: number, duo: boolean): Entry => ({
  stage,
  lives: fullLives(duo ? 2 : 1),
  scores: duo ? [0, 0] : [0],
  campaign: stage === firstStage ? { time: 0, kills: 0 } : undefined,
})
// 固定按每秒 60 步推进逻辑，帧率波动不影响手感；单帧最多补 0.1 秒。
const timestep = 1 / 60
const maxCatchUp = 0.1

// 唯一的场景：负责封面、图谱、剧情页、游戏、暂停、结算之间的切换。Phaser 只用来驱动帧循环并提供主画布。
export class Assault extends Phaser.Scene {
  private mode: Mode = Mode.title
  // 存档，没有或已通关时为空。
  private saved = loadSave()
  private duo = this.saved?.lives.length === 2
  private stage = firstStage
  // 首页选中的起始关卡，默认为存档的关卡。
  private picked = this.saved?.stage ?? firstStage
  private run = stageAt(firstStage).create(false)
  // 进入本关时的命数、分数和累计战绩，重玩本关时据此恢复。
  private entry = freshEntry(firstStage, false)
  // 本次打开页面后看过剧情的关卡，重玩时剧情页直接显示全部台词。
  private readonly seen = new Set<number>()
  private elapsed = 0
  // 暂停和结算时画面静止，画完一帧定格后不再整屏重绘。
  private frozen = false
  // 暂停时返回首页需要再点一次确认；已结算的局直接返回。
  private leaving = false
  // 本局从隐藏入口直达首领战，失败后重来仍从首领战开始。
  private rush = false
  // 正在等素材的操作。换关卡或离开页面后作废，载入完成也不再执行。
  private waiting?: object

  create() {
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.paint, this)
    this.home()
    this.bindMenu()
    this.bindWindow()
    preload(this.picked)
    preparePortraits().catch(error => console.warn(error))
  }
  private bindMenu() {
    const choose = (duo: boolean) => {
      if (duo && touch.matches) return
      unlock()
      this.select(duo)
      selectCue(duo)
    }
    el('solo').onclick = () => choose(false)
    el('duo').onclick = () => choose(true)
    // 停在首页时切到触屏（如平板拔掉键盘），人数退回单人；进行中的一局不受影响，返回首页时再退回。
    touch.onchange = () => {
      if (this.mode === Mode.title) this.select(this.duo)
    }
    const pick = (stage: number) => {
      if (!isPlayable(stage)) return
      unlock()
      this.picked = stage
      this.mark()
      selectCue(false)
    }
    buildLevels(pick)
    this.mark()
    window.addEventListener('keydown', event => {
      unlock()
      if (this.mode !== Mode.title || event.repeat) return
      // 战线横排，左右选关；上下切换人数。
      const solo: string[] = [Key.up2, 'Digit1']
      const duo: string[] = [Key.down2, 'Digit2']
      if (solo.includes(event.code)) choose(false)
      if (duo.includes(event.code)) choose(true)
      if (event.code === Key.left2) pick(this.picked - 1)
      if (event.code === Key.right2) pick(this.picked + 1)
    })
    bind(
      code => this.command(code),
      code => {
        if (this.mode === Mode.codex) browse(code)
      },
    )
    el('start').onclick = el('pause').onclick = () => this.toggle()
    el('home').onclick = () => this.leave()
    el('skip-scene').onclick = () => this.skipScene()
    el('archive').onclick = () => this.codex()
    el('codex-close').onclick = el('story-back').onclick = () => this.back()
    el('story-go').onclick = () => (this.mode === Mode.ending ? this.settle() : this.launch())
    el('story-line').onclick = () => advance()
    el('story').querySelector<HTMLElement>('.scene')!.onclick = () => advance()
    el('sound').onclick = () => {
      toggleSound()
      setToggle('sound', '音效', enabled)
    }
    el('music').onclick = () => {
      toggleMusic()
      pageCue()
      setToggle('music', '音乐', musicOn)
    }
    mountBossRush(stage => this.storm(stage))
    show(document.fullscreenEnabled, 'full')
    el('full').onclick = async () => {
      pageCue()
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }
  }
  private bindWindow() {
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('pointerup', unlock, { passive: true })
    const suspend = () => {
      if (this.mode === Mode.play) this.panel(Mode.pause)
    }
    window.addEventListener('blur', suspend)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) suspend()
      background(document.hidden)
    })
  }
  // Enter、Esc、空格按当前界面分派。
  private command(code: Command) {
    unlock()
    switch (this.mode) {
      case Mode.story:
        if (code === Key.space) advance()
        else if (code === Key.enter) this.launch()
        else this.back()
        return
      case Mode.ending:
        if (code === Key.space) advance()
        else if (code === Key.enter) this.settle()
        else this.back()
        return
      case Mode.codex:
        if (code === Key.escape) this.back()
        return
      case Mode.play:
        if (this.revealing && code !== Key.escape) this.skipScene()
        else this.toggle()
        return
      case Mode.pause:
        this.toggle()
        return
      default:
        if (code === Key.enter) this.toggle()
    }
  }

  // ───── 界面切换 ─────
  // 选中的关卡和人数都与存档一致时，主按钮接着存档打，否则重新开始。
  private get resumable() {
    return this.saved?.stage === this.picked && this.saved.lives.length === (this.duo ? 2 : 1)
  }
  private mark() {
    this.waiting = undefined
    showLevel(this.picked, this.saved?.stage, this.resumable)
  }
  private select(duo: boolean) {
    this.duo = duo && !touch.matches
    showHelp(this.duo)
    this.mark()
    // 封面按人数画人物，只需要一局初始状态。
    this.run = stageAt(firstStage).create(this.duo)
  }
  private home() {
    reset()
    stopCounting()
    this.mode = Mode.title
    this.frozen = false
    openTitle()
    closeBriefing()
    closeCodex()
    this.select(this.duo)
    titleMusic(true)
  }
  // 按「返回」或 Esc 回首页。回首页会淡出界面音，点击声要放在后面，否则刚响就被掐掉。
  private back() {
    this.home()
    pageCue()
  }
  private leave() {
    // 首领倒下后已经记为下一关，返回不丢进度，不用确认。
    const kept = !this.rush && !this.run.boss && isPlayable(this.stage + 1)
    if (this.mode !== Mode.pause || this.leaving || kept) return this.back()
    pageCue()
    this.leaving = true
    setConfirm(true)
  }
  private codex() {
    if (this.mode !== Mode.title) return
    unlock()
    this.waiting = undefined
    this.mode = Mode.codex
    this.frozen = true
    show(false, 'menu', 'help')
    openCodex()
    pageCue()
  }
  // 封面和结算界面的主按钮开新的一局（先进剧情页），游戏中暂停，暂停时继续。
  private toggle() {
    unlock()
    reset()
    if (this.mode === Mode.play) return this.panel(Mode.pause)
    if (this.mode === Mode.lost && this.rush) return this.storm(this.stage)
    if (this.mode !== Mode.pause) return this.story()
    // 首领倒下后配乐已经结束，继续后不再重启。
    if (this.run.boss) soundtrack(true)
    thawFinale()
    this.resume()
    chime()
  }
  // 关前剧情页：新开一局时重建本局状态，命数和分数从这里开始显示。
  private story() {
    unlock()
    storyMusic()
    reset()
    stopCounting()
    // 过关沿用剩下的命数，不补满；重玩本关恢复满命，分数退回进入本关时。
    if (this.mode === Mode.win && isPlayable(this.stage + 1)) this.entry = this.nextEntry()
    else if (this.mode === Mode.title) this.entry = this.resumable ? this.saved! : freshEntry(this.picked, this.duo)
    else this.entry = this.retry()
    this.waiting = undefined
    this.stage = this.entry.stage
    // 看剧情时载入本关素材。
    preload(this.stage)
    this.rush = false
    this.run = stageAt(this.stage).create(this.duo)
    this.run.players.forEach((p, i) => {
      p.score = this.entry.scores[i]
      p.lives = this.entry.lives[i]
    })
    this.mode = Mode.story
    this.frozen = true
    show(false, 'menu', 'help', 'skip-scene', 'pad', 'pause')
    closeCodex()
    openBriefing(chapters[this.stage - 1], this.run, this.duo, this.seen.has(this.stage))
    this.seen.add(this.stage)
    pageCue()
  }
  private nextEntry(): Entry {
    const { players, combatTime, kills } = this.run
    const { campaign } = this.entry
    return {
      stage: this.stage + 1,
      lives: players.map(p => p.lives),
      scores: players.map(p => p.score),
      campaign: campaign && { time: campaign.time + combatTime, kills: campaign.kills + kills },
    }
  }
  private retry(): Entry {
    return { ...this.entry, lives: fullLives(this.entry.lives.length) }
  }
  // 更新存档，首页随之选中这一关。通关后清空，回到第一关。隐藏入口的首领战不计入。
  private keep(entry?: Entry) {
    if (this.rush) return
    this.saved = entry
    this.picked = entry?.stage ?? firstStage
    storeSave(entry)
  }
  // 剧情页「进入第 N 关」。
  private launch() {
    if (this.mode !== Mode.story) return
    if (!isReady(this.stage)) return this.wait(this.stage, setAction, () => this.launch())
    this.keep(this.entry)
    unlock()
    reset()
    closeBriefing()
    titleMusic(false)
    soundtrack(true, this.stage)
    this.resume()
    pageCue()
  }
  // 隐藏入口：跳过剧情页和沿途，直接开打这一关的首领。
  private storm(stage: number) {
    if (!isReady(stage)) return this.wait(stage, setStart, () => this.storm(stage))
    this.rush = true
    this.stage = stage
    this.entry = { ...freshEntry(stage, this.duo), campaign: undefined }
    this.run = stageAt(stage).create(this.duo)
    this.run.toBoss()
    this.mode = Mode.story
    this.launch()
  }
  // 素材没载完就点了开始：按钮显示载入状态，载完自动开始。
  private wait(stage: number, label: (text: string) => void, start: () => void) {
    const token = (this.waiting = {})
    label('载入中…')
    pageCue()
    prepareStage(stage).then(
      () => {
        if (this.waiting !== token) return
        this.waiting = undefined
        start()
        // 等待时切走了页面，停在暂停，回来再继续。
        if (document.hidden && this.mode === Mode.play) this.panel(Mode.pause)
      },
      error => {
        console.error(error)
        if (this.waiting !== token) return
        this.waiting = undefined
        label('载入失败 重试')
      },
    )
  }
  private resume() {
    this.mode = Mode.play
    this.frozen = false
    // 开打后按键都归游戏，焦点不留在按钮上。
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    stopCounting()
    this.elapsed = 0
    show(false, 'menu', 'help')
    show(this.run.boss > 0, 'pad')
    show(this.revealing, 'skip-scene')
    show(true, 'pause')
  }
  // 首领倒下即算过关：结算首领得分并存档，不等战后演出放完。最后一关要看完演出才清空存档。
  private triumph() {
    const g = this.run
    if (g.defeated) return
    for (const p of g.players) p.score += bossPoints / g.players.length
    if (isPlayable(this.stage + 1)) this.keep(this.nextEntry())
  }
  // 战后演出结束：最后一关先播放尾声，其余各关直接结算。
  private conclude() {
    this.keep(isPlayable(this.stage + 1) ? this.nextEntry() : undefined)
    const { ending } = stageAt(this.stage)
    if (!ending) {
      // 看结算时先载入下一关。
      preload(this.stage + 1)
      return this.panel(Mode.win)
    }
    reset()
    this.mode = Mode.ending
    this.frozen = true
    show(false, 'skip-scene', 'pad', 'pause')
    openEnding(ending, this.run, this.duo)
    endingMusic()
    pageCue()
  }
  // 尾声页的主按钮：先放最后一幕，再按一次查看战绩。
  private settle() {
    if (this.mode !== Mode.ending || drawCurtain()) return
    pageCue()
    closeBriefing()
    this.panel(Mode.win)
  }
  // 显示暂停或结算面板。
  private panel(state: PanelState) {
    soundtrack(false)
    this.mode = state
    this.frozen = false
    this.leaving = false
    reset()
    openPanel(state, this.run, stageAt(this.stage).ending && this.entry.campaign)
    // 通关声在首领消失时已播放，最后一条命耗尽时已播放死亡录音。
    if (state === Mode.pause) {
      freezeFinale()
      chime()
    }
    if (state === Mode.lost) gameOverMusic()
  }

  // ───── 帧循环 ─────
  // 首领已沉没，先放通关声。
  private get sunk() {
    return this.run.finale >= this.run.sunkAt
  }
  // 通关声放完，正在播放战后演出。
  private get revealing() {
    return this.run.finale >= this.run.revealAt
  }
  // 战后演出的台词已打出几个字。
  private get typed() {
    return typedLength(stageAt(this.run.stage).debrief.line, this.run.finale - this.run.revealAt)
  }
  private skipScene() {
    if (this.mode !== Mode.play || !this.revealing) return
    pageCue()
    this.run.finale = this.run.revealAt + sceneLength
  }
  update(_: number, delta: number) {
    const g = this.run
    if (this.mode === Mode.title) g.time += delta / 1000
    if (this.mode !== Mode.play) return
    settleHold()
    if (g.boss && g.inFort) bossMusic()
    this.elapsed += Math.min(maxCatchUp, delta / 1000)
    while (this.elapsed >= timestep) {
      const { sunk } = this
      const fighting = g.boss > 0
      const typed = this.typed
      g.step(timestep)
      this.elapsed -= timestep
      if (!g.boss) {
        show(false, 'pad')
        // 首领倒下的瞬间停掉战斗配乐，只留爆炸声。
        if (fighting) {
          soundtrack(false)
          this.triumph()
        }
        if (this.revealing) show(true, 'skip-scene')
        if (this.sunk && !sunk) {
          // 首领刚消失，播放通关声。
          stageClear()
          // 关掉音效时没有通关声可等，直接切入演出。玩家要走出画面的关卡照常等人走完。
          if (!enabled && !g.walksOff) g.finale = g.revealAt
        }
      }
      if (g.finale >= g.revealAt + sceneLength) return this.conclude()
      if (this.typed > typed) typeCue()
      if (g.defeated) {
        // 命数耗尽后关掉页面，下次继续等同于重玩本关。
        this.keep(this.retry())
        return this.panel(Mode.lost)
      }
    }
  }
  // 直接覆盖主画布，避免每帧复制一张全屏 CanvasTexture。
  private paint() {
    if (this.frozen) return
    const c = this.sys.context
    c.save()
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.imageSmoothingEnabled = true
    if (this.mode === Mode.title) drawTitle(c, this.run)
    else drawFrame(c, this.run, this.mode === Mode.play ? 'play' : 'frozen')
    c.restore()
    this.frozen = this.mode !== Mode.play && this.mode !== Mode.title
  }
}
