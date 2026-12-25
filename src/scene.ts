import Phaser from 'phaser'
import {
  chime,
  enabled,
  musicOn,
  pageCue,
  selectCue,
  soundtrack,
  stageClear,
  startCue,
  tick,
  titleMusic,
  toggleMusic,
  toggleSound,
  unlock,
} from './audio'
import { maxLives, scale } from './game/constants'
import { revealAt, sceneLength } from './game/geometry'
import { bossPoints } from './game/units'
import { Key, bind, reset, type Command } from './input'
import { drawFrame, drawTitle } from './render/draw'
import { isPlayable, stageAt } from './stages'
import { chapters } from './story'
import { advance, closeBriefing, drawCurtain, openBriefing, openEnding } from './ui/briefing'
import { mountBossRush } from './ui/bossRush'
import { browse, closeCodex, openCodex } from './ui/codex'
import { el, show, touch } from './ui/dom'
import {
  buildLevels,
  openPanel,
  openTitle,
  setConfirm,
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
// 固定按每秒 60 步推进逻辑，帧率波动不影响手感；单帧最多补 0.1 秒。
const timestep = 1 / 60
const maxCatchUp = 0.1

// 唯一的场景：负责封面、图谱、剧情页、游戏、暂停、结算之间的切换。Phaser 只用来驱动帧循环并提供主画布。
export class Assault extends Phaser.Scene {
  private mode: Mode = Mode.title
  private duo = false
  private stage = firstStage
  // 首页选中的起始关卡，返回首页后保留。
  // TODO: 缺存档。各关可以随便选，存档不用来解锁关卡，但至少要记住上次打到第几关，下次打开时首页直接选中并提示。
  private picked = firstStage
  private run = stageAt(firstStage).create(false)
  // 进入本关时每名玩家的累计分数，重玩本关时恢复。
  private stageScores: number[] = []
  // 从第一关连续打到当前关时，此前各关累计的用时和击毁数。
  private campaign?: { time: number; kills: number }
  // 本次打开页面后看过剧情的关卡，重玩时剧情页直接显示全部台词。
  private readonly seen = new Set<number>()
  private elapsed = 0
  // 暂停和结算时画面静止，画完一帧定格后不再整屏重绘。
  private frozen = false
  // 暂停时返回首页需要再点一次确认；已结算的局直接返回。
  private leaving = false
  // 本局从隐藏入口直达首领战，失败后重来仍从首领战开始。
  private rush = false

  create() {
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.paint, this)
    this.home()
    this.bindMenu()
    this.bindWindow()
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
      showLevel(stage)
      selectCue(false)
    }
    buildLevels(pick)
    showLevel(this.picked)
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
    el('codex-close').onclick = el('story-back').onclick = () => this.home()
    el('story-go').onclick = () => (this.mode === Mode.ending ? this.settle() : this.launch())
    el('story-line').onclick = () => advance()
    el('story').querySelector<HTMLElement>('.scene')!.onclick = () => advance()
    el('sound').onclick = () => {
      toggleSound()
      setToggle('sound', '音效', enabled)
    }
    el('music').onclick = () => {
      toggleMusic()
      setToggle('music', '音乐', musicOn)
    }
    mountBossRush(stage => this.storm(stage))
    show(document.fullscreenEnabled, 'full')
    el('full').onclick = async () => {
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
    })
  }
  // Enter、Esc、空格按当前界面分派。
  private command(code: Command) {
    unlock()
    switch (this.mode) {
      case Mode.story:
        if (code === Key.space) advance()
        else if (code === Key.enter) this.launch()
        else this.home()
        return
      case Mode.ending:
        if (code === Key.space) advance()
        else if (code === Key.enter) this.settle()
        else this.home()
        return
      case Mode.codex:
        if (code === Key.escape) this.home()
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
  private select(duo: boolean) {
    this.duo = duo && !touch.matches
    showHelp(this.duo)
    // 封面按人数画人物，只需要一局初始状态。
    this.run = stageAt(firstStage).create(this.duo)
  }
  private home() {
    reset()
    stopCounting()
    this.mode = Mode.title
    this.frozen = false
    openTitle()
    showLevel(this.picked)
    closeBriefing()
    closeCodex()
    this.select(this.duo)
    titleMusic(true)
  }
  private leave() {
    if (this.mode !== Mode.pause || this.leaving) return this.home()
    this.leaving = true
    setConfirm(true)
  }
  private codex() {
    if (this.mode !== Mode.title) return
    unlock()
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
    // 战后演出时配乐已经结束，继续后不再重启。
    if (!this.revealing) soundtrack(true)
    this.resume()
    chime()
  }
  // 关前剧情页：新开一局时重建本局状态，命数和分数从这里开始显示。
  private story() {
    unlock()
    reset()
    stopCounting()
    // 过关沿用上一关剩下的命数，不补满；选关和重玩本关从满命开始。
    let lives: number[] = []
    if (this.mode === Mode.win && isPlayable(this.stage + 1)) {
      this.stage++
      if (this.campaign) this.campaign = { time: this.campaign.time + this.run.time, kills: this.campaign.kills + this.run.kills }
      this.stageScores = this.run.players.map(p => p.score)
      lives = this.run.players.map(p => p.lives)
    } else if (this.mode === Mode.title) {
      this.stage = this.picked
      this.stageScores = []
      this.campaign = this.stage === firstStage ? { time: 0, kills: 0 } : undefined
    }
    this.rush = false
    this.run = stageAt(this.stage).create(this.duo)
    this.run.players.forEach((p, i) => {
      p.score = this.stageScores[i] ?? 0
      p.lives = lives[i] ?? maxLives
    })
    this.mode = Mode.story
    this.frozen = true
    show(false, 'menu', 'help', 'skip-scene', 'pad', 'pause')
    closeCodex()
    openBriefing(chapters[this.stage - 1], this.run, this.duo, this.seen.has(this.stage))
    this.seen.add(this.stage)
    pageCue()
  }
  // 剧情页「进入第 N 关」。
  private launch() {
    if (this.mode !== Mode.story) return
    unlock()
    reset()
    closeBriefing()
    titleMusic(false)
    soundtrack(true, true)
    this.resume()
    startCue()
  }
  // 隐藏入口：跳过剧情页和沿途，直接开打这一关的首领。
  private storm(stage: number) {
    this.rush = true
    this.stage = stage
    this.stageScores = []
    this.campaign = undefined
    this.run = stageAt(stage).create(this.duo)
    this.run.toBoss()
    this.mode = Mode.story
    this.launch()
  }
  private resume() {
    this.mode = Mode.play
    this.frozen = false
    stopCounting()
    this.elapsed = 0
    show(false, 'menu', 'help')
    show(this.run.boss > 0, 'pad')
    show(this.revealing, 'skip-scene')
    show(true, 'pause')
  }
  // 战后演出结束：最后一关先播放尾声，其余各关直接结算。
  private conclude() {
    const { ending } = stageAt(this.stage)
    if (!ending) return this.panel(Mode.win)
    reset()
    this.mode = Mode.ending
    this.frozen = true
    show(false, 'skip-scene', 'pad', 'pause')
    openEnding(ending, this.run, this.duo)
    pageCue()
  }
  // 尾声页的主按钮：先放最后一幕，再按一次查看战绩。
  private settle() {
    if (this.mode !== Mode.ending || drawCurtain()) return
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
    openPanel(state, this.run, stageAt(this.stage).ending && this.campaign)
    // 通关声在首领消失时已播放，最后一条命耗尽时已播放死亡录音。
    if (state === Mode.pause) chime()
  }

  // ───── 帧循环 ─────
  // 首领已沉没，正在播放战后演出。
  private get revealing() {
    return this.run.finale >= revealAt
  }
  private skipScene() {
    if (this.mode === Mode.play && this.revealing) this.run.finale = revealAt + sceneLength
  }
  update(_: number, delta: number) {
    const g = this.run
    if (this.mode === Mode.title) g.time += delta / 1000
    if (this.mode !== Mode.play) return
    tick(stageAt(g.stage).ambience(g))
    this.elapsed += Math.min(maxCatchUp, delta / 1000)
    while (this.elapsed >= timestep) {
      g.step(timestep)
      this.elapsed -= timestep
      if (!g.boss) {
        show(false, 'pad')
        if (this.revealing && el('skip-scene').hidden) {
          show(true, 'skip-scene')
          // 首领刚消失：停掉战斗配乐，播放通关声。
          soundtrack(false)
          stageClear()
        }
      }
      if (g.finale >= revealAt + sceneLength) {
        for (const p of g.players) p.score += bossPoints / g.players.length
        return this.conclude()
      }
      if (g.defeated) return this.panel(Mode.lost)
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
