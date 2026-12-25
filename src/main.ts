import Phaser from 'phaser'
import './styles/index.css'
import { H, W, scale } from './game/constants'
import { prepareTitle } from './preload'
import { Assault } from './scene'
import { el } from './ui/dom'

// 入口：载入首页素材后启动场景，其余素材按需载入，见 preload.ts。
// TODO: 再做一轮性能检查。
// - 帧率：逐关实测 FPS，重点看第七关、首领战、双人和手机真机，找出掉帧的地方再优化。
// - 资源：assets/ 约 21 MB（scenery 10 MB、actors 8 MB），按实际显示尺寸复查图片，能缩的继续压缩，音频一并检查。
async function boot() {
  await prepareTitle()
  new Phaser.Game({
    type: Phaser.CANVAS,
    parent: 'screen',
    width: W * scale,
    height: H * scale,
    antialias: true,
    clearBeforeRender: false,
    // 声音由 audio/ 自行管理，关闭 Phaser 的音频系统。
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
