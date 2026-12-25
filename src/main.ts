import Phaser from 'phaser'
import './styles/index.css'
import { H, W, scale } from './game/constants'
import { prepareActors } from './render/actors'
import { prepareAftermath } from './render/aftermath'
import { cover } from './render/art'
import { prepareEffects } from './render/effects'
import { prepareMachines } from './render/machines'
import { prepareProps } from './render/props'
import { frontline } from './render/sites'
import { Assault } from './scene'
import { stages } from './stages'
import { el } from './ui/dom'

// 入口：预载公共素材与各关素材，然后启动场景。
// TODO: 再做一轮性能检查。
// - 帧率：逐关实测 FPS，重点看第七关、首领战、双人和手机真机，找出掉帧的地方再优化。
// - 加载：现在启动时一次预载全部七关，可改为先载首页和所选关卡，其余按需加载，减少等待和内存占用。
// - 资源：assets/ 约 21 MB（scenery 10 MB、actors 8 MB），按实际显示尺寸复查图片，能缩的继续压缩，音频一并检查。
async function boot() {
  await Promise.all([
    prepareActors(),
    prepareMachines(),
    prepareEffects(),
    prepareProps(
      stages.flatMap(stage => stage.platforms),
      stages.flatMap(stage => stage.rivers ?? []),
    ),
    ...stages.map(stage => stage.prepare()),
    prepareAftermath(),
    ...[cover, frontline].map(image => image.decode()),
  ])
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
