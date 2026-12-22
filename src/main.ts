import { aftermath, drawAftermath, revealAt, sceneLength } from './aftermath'
import { frontline } from './battlefield'
import { canyonBackground, canyonImages } from './canyonArt'
import { ledges, outposts, liftStops } from './canyon'
import { foundry, prepareMill, millBackground } from './mill'
import { prepareEffects } from './effects'
import { prepareMachines } from './machines'
import { end, terrain, millTerrain, rivers } from './level'
import { prepareProps } from './props'
import Phaser from 'phaser'
import './style.css'
import { landscape, W, H, scale, scenery } from './art'
import { actors } from './actors'
import { Run } from './game'
import { draw } from './draw'
import { el, bind, reset, type Command } from './input'
import { openBriefing, closeBriefing, advance } from './briefing'
import { openCodex, closeCodex, browse } from './codex'
import { chapters, stageLabel } from './story'
import {
  unlock,
  enabled,
  toggleSound,
  tick,
  soundtrack,
  toggleMusic,
  musicOn,
  chime,
  outcome,
  startCue,
  selectCue,
  titleMusic,
  pageCue,
} from './audio'

const keys = (...names: string[]) => names.map(n => `<kbd>${n}</kbd>`).join('')
const hint = (k: string, action: string) => `<i>${k}${action}</i>`
const soloHelp = [
  hint(keys('WASD', '方向键'), '移动 · 瞄准'),
  hint(keys('J'), '射击'),
  hint(keys('K'), '跳跃'),
  hint(keys('↓', '跳'), '下穿'),
  hint(keys('ESC', '空格'), '暂停'),
].join('')
const duoHelp = [
  hint('<em>1P</em>' + keys('WASD'), '移动'),
  hint(keys('J'), '射击'),
  hint(keys('K'), '跳跃'),
  hint('<em class="p2">2P</em>' + keys('方向键'), '移动'),
  hint(keys(','), '射击'),
  hint(keys('.'), '跳跃'),
  hint(keys('ESC', '空格'), '暂停'),
].join('')
const clock = (seconds: number) =>
  String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
const stat = (name: string, en: string, value: string, id = '') =>
  `<div><dt>${name}<small>${en}</small></dt><dd${id ? ` id="${id}"` : ''}>${value}</dd></div>`
let counting = 0
// 结算时分数从 0 滚动到最终值，只改一段文字，不触发画布重绘。
function countUp(scores: number[]) {
  const nodes = scores.map((_, i) => el('tally' + i))
  cancelAnimationFrame(counting)
  const begin = performance.now()
  const frame = (now: number) => {
    const t = Math.min(1, (now - begin) / 900)
    nodes.forEach((node, i) => {
      node.textContent = String(Math.round(scores[i] * (1 - (1 - t) ** 3))).padStart(6, '0')
    })
    if (t < 1) counting = requestAnimationFrame(frame)
  }
  counting = requestAnimationFrame(frame)
}

type Mode = 'title' | 'codex' | 'story' | 'play' | 'pause' | 'win' | 'lost'
// 唯一的场景：负责封面、图谱、剧情页、游戏、暂停、结算之间的切换。Phaser 只用来驱动帧循环并提供主画布。
class Assault extends Phaser.Scene {
  run = new Run()
  mode: Mode = 'title'
  // 当前关卡（从 1 开始）。
  stage = 1
  stageScores: number[] = []
  // 本次打开页面后看过剧情的关卡，重玩时剧情页直接显示全部台词。
  seen = new Set<number>()
  background!: ReturnType<typeof landscape>
  elapsed = 0
  duo = false
  // 暂停和结算时画面静止，画完一帧定格后不再整屏重绘。
  frozen = false
  // 暂停中的一局无法恢复，返回首页需要再点一次确认；已结算的局直接返回。
  leaving = false
  leave() {
    if (this.mode !== 'pause' || this.leaving) return this.home()
    this.leaving = true
    el('home').textContent = '确认返回？\n本局进度不保留'
    el('home').classList.add('confirm')
  }
  // 切换菜单状态并重新播放面板入场动画。
  state(name: 'title' | 'pause' | 'win' | 'lost') {
    const menu = el('menu')
    menu.dataset.state = name
    menu.classList.remove('enter')
    void menu.offsetWidth
    menu.classList.add('enter')
  }
  select(duo: boolean) {
    this.duo = duo
    el('solo').setAttribute('aria-pressed', String(!duo))
    el('duo').setAttribute('aria-pressed', String(duo))
    el('help').querySelector('span')!.innerHTML = duo ? duoHelp : soloHelp
    el('help').querySelector('b')!.textContent = duo
      ? '1P 触屏　·　2P 需外接键盘　方向键移动　, 射击　. 跳跃'
      : '左侧移动瞄准　·　右侧跳跃射击　·　下＋跳穿过钢架'
    this.run = new Run(duo)
  }
  home() {
    reset()
    cancelAnimationFrame(counting)
    this.mode = 'title'
    this.frozen = false
    this.state('title')
    el('title').textContent = '绝境突击'
    el('sub').textContent = 'LAST ASSAULT'
    el('start').querySelector('b')!.textContent = '进行游戏'
    el('home').hidden = el('stats').hidden = true
    el('modes').hidden = el('brief').hidden = el('archive').hidden = false
    el('menu').hidden = el('help').hidden = false
    el('skip-scene').hidden = el('pad').hidden = el('pause').hidden = true
    closeBriefing()
    closeCodex()
    this.select(this.duo)
    titleMusic(true)
  }
  create() {
    this.background = landscape(end)
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.paint, this)
    this.home()
    el('skip-scene').onclick = () => this.skipScene()
    el('home').onclick = () => this.leave()
    const choose = (duo: boolean) => {
      unlock()
      this.select(duo)
      selectCue(duo)
    }
    el('solo').onclick = () => choose(false)
    el('duo').onclick = () => choose(true)
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('pointerup', unlock, { passive: true })
    window.addEventListener('keydown', (event) => {
      unlock()
      if (this.mode !== 'title' || event.repeat) return
      if (['ArrowLeft', 'ArrowUp', 'Digit1'].includes(event.code)) choose(false)
      if (['ArrowRight', 'ArrowDown', 'Digit2'].includes(event.code)) choose(true)
    })
    bind(
      code => this.command(code),
      code => {
        if (this.mode === 'codex') browse(code)
      },
    )
    el('start').onclick = el('pause').onclick = () => this.toggle()
    el('archive').onclick = () => this.codex()
    el('codex-close').onclick = () => this.home()
    el('story-back').onclick = () => this.home()
    el('story-go').onclick = () => this.launch()
    el('story-line').onclick = () => advance()
    el('story').querySelector<HTMLElement>('.scene')!.onclick = () => advance()
    el('sound').onclick = () => {
      toggleSound()
      el('sound').textContent = enabled ? '音效 开' : '音效 关'
      el('sound').setAttribute('aria-pressed', String(enabled))
    }
    el('music').onclick = () => {
      toggleMusic()
      el('music').textContent = musicOn ? '音乐 开' : '音乐 关'
      el('music').setAttribute('aria-pressed', String(musicOn))
    }
    el('full').hidden = !document.fullscreenEnabled
    el('full').onclick = async () => {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }
    window.addEventListener('blur', () => {
      if (this.mode === 'play') this.panel('pause')
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'play') this.panel('pause')
    })
  }
  // Enter、Esc、空格按当前界面分派。
  command(code: Command) {
    unlock()
    const mode = this.mode
    if (mode === 'play' && this.run.finale >= revealAt && code !== 'Escape') {
      this.skipScene()
      return
    }
    if (mode === 'story') {
      if (code === 'Space') advance()
      else if (code === 'Enter') this.launch()
      else this.home()
    } else if (mode === 'codex') {
      if (code === 'Escape') this.home()
    } else if (mode === 'play' || mode === 'pause') this.toggle()
    else if (code === 'Enter') this.toggle()
  }
  private skipScene() {
    if (this.mode === 'play' && this.run.finale >= revealAt) this.run.finale = revealAt + sceneLength
  }
  // 封面和结算界面的主按钮开新的一局（先进剧情页），游戏中暂停，暂停时继续。
  toggle() {
    unlock()
    reset()
    if (this.mode === 'play') {
      this.panel('pause')
      return
    }
    if (this.mode !== 'pause') {
      this.story()
      return
    }
    soundtrack(true)
    this.resume()
    chime()
  }
  // 关前剧情页：新开一局时重建本局状态，命数和分数从这里开始显示。
  story() {
    unlock()
    reset()
    cancelAnimationFrame(counting)
    if (this.mode === 'win' && chapters[this.stage]?.ready) {
      this.stage++
      this.stageScores = this.run.players.map(p => p.score)
    } else if (this.mode === 'title') {
      this.stage = 1
      this.stageScores = []
    }
    this.run = new Run(this.duo, this.stage)
    this.run.players.forEach((p, i) => {
      p.score = this.stageScores[i] ?? 0
    })
    this.mode = 'story'
    this.frozen = true
    el('menu').hidden = el('help').hidden = true
    el('skip-scene').hidden = el('pad').hidden = el('pause').hidden = true
    closeCodex()
    openBriefing(chapters[this.stage - 1], this.run, this.duo, this.seen.has(this.stage))
    this.seen.add(this.stage)
    pageCue()
  }
  // 剧情页「进入第 N 关」。
  launch() {
    if (this.mode !== 'story') return
    unlock()
    reset()
    closeBriefing()
    titleMusic(false)
    soundtrack(true, true)
    this.resume()
    startCue()
  }
  private resume() {
    this.mode = 'play'
    this.frozen = false
    cancelAnimationFrame(counting)
    this.elapsed = 0
    el('menu').hidden = el('help').hidden = true
    el('pad').hidden = this.run.boss <= 0
    el('skip-scene').hidden = this.run.finale < revealAt
    el('pause').hidden = false
  }
  codex() {
    if (this.mode !== 'title') return
    unlock()
    this.mode = 'codex'
    this.frozen = true
    el('menu').hidden = el('help').hidden = true
    openCodex()
    pageCue()
  }
  // 显示暂停或结算面板。
  panel(state: 'pause' | 'lost' | 'win') {
    soundtrack(false)
    const g = this.run
    this.mode = state
    this.frozen = false
    this.state(state)
    el('modes').hidden = el('brief').hidden = el('archive').hidden = true
    el('home').hidden = el('stats').hidden = false
    const chapter = chapters[this.stage - 1]
    el('label').innerHTML = `<b>${stageLabel(chapter.stage)}</b><i></i>${chapter.name}`
    this.leaving = false
    el('home').textContent = '返回首页'
    el('home').classList.remove('confirm')
    reset()
    el('menu').hidden = el('help').hidden = false
    el('skip-scene').hidden = el('pad').hidden = el('pause').hidden = true
    el('title').textContent = { pause: '暂停行动', lost: '突击失败', win: g.canyon ? '夜枭击落' : g.factory ? '工厂攻克' : '哨站攻克' }[state]
    el('sub').textContent = { pause: 'OPERATION PAUSED', lost: 'MISSION FAILED', win: g.canyon ? '低温罐坠河 · 流向新塔城' : g.factory ? '冷库已空 · 日志指向鹰巢' : '缴获货运单 · 追查北岭钢铁厂' }[state]
    const progress = Math.round(Math.min(1, g.progress) * 100) + '%'
    const lives = g.players.reduce((sum, p) => sum + p.lives, 0)
    el('stats').innerHTML = [
      ...g.players.map((p, i) =>
        stat(this.duo ? (i + 1) + 'P 得分' : '得分', 'SCORE', String(p.score).padStart(6, '0'), 'tally' + i),
      ),
      stat('用时', 'TIME', clock(g.time)),
      stat('击毁', 'KILLS', String(g.kills)),
      state === 'win' ? stat('剩余命数', 'LIVES', String(lives)) : stat('推进', 'PROGRESS', progress),
    ].join('')
    if (state !== 'pause' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      countUp(g.players.map(p => p.score))
    }
    el('start').querySelector('b')!.textContent = state === 'pause' ? '继续突击' :
      state === 'win' && chapters[this.stage]?.ready ? '下一关' : '重玩本关'
    if (state === 'pause') chime()
    else outcome(state === 'win')
  }
  update(_: number, delta: number) {
    const g = this.run
    if (this.mode === 'play') {
      tick(g.stage, g.progress, g.finale >= revealAt)
      // 固定按每秒 60 步推进逻辑，帧率波动不影响手感；单帧最多补 0.1 秒。
      this.elapsed += Math.min(0.1, delta / 1000)
      while (this.elapsed >= 1 / 60) {
        g.step(1 / 60)
        this.elapsed -= 1 / 60
        if (!g.boss) {
          el('pad').hidden = true
          if (g.finale >= revealAt && el('skip-scene').hidden) {
            el('skip-scene').hidden = false
            pageCue()
          }
        }
        if (g.finale >= revealAt + sceneLength) {
          for (const p of g.players) p.score += 3000 / g.players.length
          this.panel('win')
          break
        }
        if (g.defeated) {
          this.panel('lost')
          break
        }
      }
    } else if (this.mode === 'title') g.time += delta / 1000
  }
  // 直接覆盖主画布，避免每帧复制一张全屏 CanvasTexture。
  private paint() {
    if (this.frozen) return
    const g = this.run
    const c = this.sys.context
    c.save()
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.imageSmoothingEnabled = true
    if(g.finale >= revealAt + 0.34) {
      drawAftermath(c,g)
      c.restore()
      this.frozen = this.mode !== 'play'
      return
    }
    if (this.mode !== 'title') {
      if (g.canyon) canyonBackground(c,g)
      else if (g.factory) millBackground(c, g.cam, g.time)
      else this.background(c, g.cam, g.time)
    }
    draw(c, g, this.mode === 'title' ? 'title' : this.mode === 'play' ? 'play' : 'frozen')
    if (g.finale >= revealAt) drawAftermath(c,g)
    c.restore()
    this.frozen = this.mode !== 'play' && this.mode !== 'title'
  }
}
async function boot() {
  await Promise.all([
    prepareMachines(),
    prepareEffects(),
    prepareProps([...terrain, ...millTerrain,...ledges,...outposts,...liftStops], rivers),
    aftermath.decode(),
    frontline.decode(),
    foundry.decode(),
    prepareMill(),
    ...[...actors, ...scenery,...canyonImages].map(image => image.decode()),
  ])
  new Phaser.Game({
    type: Phaser.CANVAS,
    parent: 'screen',
    width: W * scale,
    height: H * scale,
    antialias: true,
    clearBeforeRender: false,
    // 声音由 audio.ts 自行管理，关闭 Phaser 的音频系统。
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false },
    scene: Assault,
    banner: false,
  })
}
boot().catch(error => {
  el('sub').textContent = '画面资源加载失败，请刷新重试'
  console.error(error)
})
