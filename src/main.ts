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
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = H * scale
  const c = canvas.getContext('2d', { alpha: false })
  if (!c) throw new Error('浏览器不支持 Canvas 2D')
  el('screen').append(canvas)
  loop(new Assault(c))
}
// 单帧最多补 0.1 秒，切回页面或卡顿后不会一下跳过去。
const maxCatchUp = 0.1
// 帧间隔取最近几帧的平均。刷新时刻有细微抖动，直接用会让固定步长时而多走、时而少走一步，画面发顿。
const smoothing = 10
function loop(scene: Assault) {
  const recent = Array<number>(smoothing).fill(1 / 60)
  let index = 0
  let last = performance.now()
  const tick = (now: number) => {
    requestAnimationFrame(tick)
    recent[index] = Math.min(maxCatchUp, Math.max(0, now - last) / 1000)
    index = (index + 1) % smoothing
    last = now
    scene.frame(recent.reduce((sum, delta) => sum + delta) / smoothing)
  }
  requestAnimationFrame(tick)
}
boot().catch(error => {
  el('sub').textContent = '画面资源加载失败，请刷新重试'
  console.error(error)
})
