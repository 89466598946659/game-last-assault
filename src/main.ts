import { prepareEffects } from './effects'
import { prepareMachines } from './machines'
import { end, terrain, rivers } from './level'
import { prepareProps } from './props'
import Phaser from 'phaser'
import './style.css'
import { landscape, W, H, scale, scenery } from './art'
import { actors } from './actors'
import { Run, finaleDuration } from './game'
import { draw } from './draw'
import { el, bind, reset } from './input'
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

// 唯一的场景：负责封面、游戏、暂停、结算之间的切换。Phaser 只用来驱动帧循环并提供主画布。
class Assault extends Phaser.Scene {
  run = new Run()
  mode: 'title' | 'play' | 'pause' | 'win' | 'lost' = 'title'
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
    el('start').querySelector('b')!.textContent = '开始突击'
    el('home').hidden = el('stats').hidden = true
    el('modes').hidden = el('brief').hidden = false
    this.select(this.duo)
    titleMusic(true)
  }
  create() {
    this.background = landscape(end)
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.paint, this)
    this.home()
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
    bind((pauseOnly) => {
      if (!pauseOnly || this.mode === 'play' || this.mode === 'pause') this.toggle()
    })
    el('start').onclick = el('pause').onclick = () => this.toggle()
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
  // 开始、继续或暂停。封面和结算界面点按钮会开新的一局。
  toggle() {
    unlock()
    reset()
    if (this.mode === 'play') {
      this.panel('pause')
      return
    }
    const resume = this.mode === 'pause'
    titleMusic(false)
    soundtrack(true, !resume)
    if (!resume) this.run = new Run(this.duo)
    this.mode = 'play'
    this.frozen = false
    cancelAnimationFrame(counting)
    this.elapsed = 0
    el('menu').hidden = el('help').hidden = true
    el('pad').hidden = el('pause').hidden = false
    if (resume) chime()
    else startCue()
  }
  // 显示暂停或结算面板。
  panel(state: 'pause' | 'lost' | 'win') {
    soundtrack(false)
    const g = this.run
    this.mode = state
    this.frozen = false
    this.state(state)
    el('modes').hidden = el('brief').hidden = true
    el('home').hidden = el('stats').hidden = false
    this.leaving = false
    el('home').textContent = '返回首页'
    el('home').classList.remove('confirm')
    reset()
    el('menu').hidden = el('help').hidden = false
    el('pad').hidden = el('pause').hidden = true
    el('title').textContent = { pause: '暂停行动', lost: '突击失败', win: '哨站攻克' }[state]
    el('sub').textContent = { pause: 'OPERATION PAUSED', lost: 'MISSION FAILED', win: 'MISSION COMPLETE' }[state]
    const progress = Math.round(Math.min(1, g.cam / (end - W)) * 100) + '%'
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
    el('start').querySelector('b')!.textContent = state === 'pause' ? '继续突击' : '再来一局'
    if (state === 'pause') chime()
    else outcome(state === 'win')
  }
  update(_: number, delta: number) {
    const g = this.run
    if (this.mode === 'play') {
      tick()
      // 固定按每秒 60 步推进逻辑，帧率波动不影响手感；单帧最多补 0.1 秒。
      this.elapsed += Math.min(0.1, delta / 1000)
      while (this.elapsed >= 1 / 60) {
        g.step(1 / 60)
        this.elapsed -= 1 / 60
        if (g.finale >= finaleDuration) {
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
    if (this.mode !== 'title') this.background(c, g.cam, g.time)
    draw(c, g, this.mode === 'title' ? 'title' : this.mode === 'play' ? 'play' : 'frozen')
    c.restore()
    this.frozen = this.mode !== 'play' && this.mode !== 'title'
  }
}
async function boot() {
  await Promise.all([
    prepareMachines(),
    prepareEffects(),
    prepareProps(terrain, rivers),
    ...[...actors, ...scenery].map(image => image.decode()),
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
