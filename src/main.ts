import { end } from './level'
import Phaser from 'phaser'
import './style.css'
import { landscape, W, H, scale, scenery } from './art'
import { actors } from './actors'
import { Run } from './game'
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

// 唯一的场景：负责封面、游戏、暂停、结算之间的切换。Phaser 只用来驱动帧循环并提供主画布。
class Assault extends Phaser.Scene {
  run = new Run()
  mode: 'title' | 'play' | 'pause' | 'win' | 'lost' = 'title'
  background!: ReturnType<typeof landscape>
  elapsed = 0
  duo = false
  select(duo: boolean) {
    this.duo = duo
    el('solo').setAttribute('aria-pressed', String(!duo))
    el('duo').setAttribute('aria-pressed', String(duo))
    el('help').querySelector('span')!.textContent = duo
      ? '1P　WASD 移动　J 射击　K 跳跃　　 2P　方向键移动　, 射击　. 跳跃'
      : 'WASD / 方向键　移动 · 瞄准　　J　射击　　K　跳跃　　ESC　暂停'
    el('help').querySelector('b')!.textContent = duo
      ? '1P 触屏　·　2P 需外接键盘　方向键移动　, 射击　. 跳跃'
      : '横屏体验更佳　·　左侧移动瞄准　右侧跳跃射击'
    this.run = new Run(duo)
  }
  home() {
    reset()
    this.mode = 'title'
    el('title').textContent = '绝境突击'
    el('sub').textContent = 'LAST ASSAULT'
    el('start').textContent = '▶　开始突击'
    el('home').hidden = true
    el('modes').hidden = false
    this.select(this.duo)
    titleMusic(true)
  }
  create() {
    this.background = landscape(end)
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.paint, this)
    this.home()
    el('home').onclick = () => this.home()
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
    bind((escape) => {
      if (!escape || this.mode === 'play' || this.mode === 'pause') this.toggle()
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
    this.elapsed = 0
    el('menu').hidden = el('help').hidden = true
    el('pad').hidden = el('pause').hidden = false
    if (resume) chime()
    else startCue()
  }
  // 显示暂停或结算面板。
  panel(state: 'pause' | 'lost' | 'win') {
    soundtrack(false)
    this.mode = state
    el('modes').hidden = true
    el('home').hidden = false
    reset()
    el('menu').hidden = el('help').hidden = false
    el('pad').hidden = el('pause').hidden = true
    el('title').textContent = { pause: '暂停行动', lost: '突击失败', win: '哨站攻克' }[state]
    el('sub').textContent = 'SCORE ' + String(this.run.score).padStart(6, '0')
    el('start').textContent = state === 'pause' ? '▶　继续突击' : '▶　再来一局'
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
        if (g.finale >= 1.4) {
          g.score += 3000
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
    const g = this.run
    const c = this.sys.context
    c.save()
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.imageSmoothingEnabled = true
    this.background(c, g.cam, g.time)
    draw(c, g, this.mode === 'title')
    c.restore()
  }
}
async function boot() {
  await Promise.all([...actors, ...scenery].map(image => image.decode()))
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
