import { pageCue } from '../audio'
import { stages } from '../stages'
import { stageName } from '../story'
import { el } from './dom'

// 隐藏入口：双击首页「音乐」左侧的空白，弹窗选关后直达首领战。
// 元素、按键和样式（styles/bosses.css）都自成一体，不占用 scene.ts 的界面状态。

// 两次点击的最长间隔（毫秒）。
const doubleTap = 450

export function mountBossRush(start: (stage: number) => void) {
  const dialog = document.createElement('dialog')
  dialog.id = 'bosses'
  dialog.tabIndex = -1
  dialog.innerHTML = `<div class="sheet">
    <header><h2>直达首领战</h2><button>关闭<kbd>ESC</kbd></button></header>
    <div class="list">${stages.map(({ hud }, i) => `<button value="${i + 1}"><small>${stageName(i + 1)}</small><b>${hud.boss}</b></button>`).join('')}</div>
  </div>`
  // 点关卡开打，点「关闭」或弹窗外面退出。Esc 由浏览器处理。
  dialog.onclick = event => {
    const button = (event.target as Element).closest('button')
    if (!button && event.target !== dialog) return
    dialog.close()
    // 开打的点击声由 start 播放。
    if (button?.value) start(Number(button.value))
    else pageCue()
  }
  dialog.oncancel = pageCue
  // 弹窗打开时，按键不传给首页。
  dialog.onkeydown = event => event.stopPropagation()

  const spot = document.createElement('i')
  spot.id = 'secret'
  // 触屏 WebView 不一定派发 dblclick，自行按两次点击的间隔判断。
  let tapped = -Infinity
  spot.onclick = event => {
    const again = event.timeStamp - tapped < doubleTap
    tapped = again ? -Infinity : event.timeStamp
    if (!again) return
    dialog.showModal()
    pageCue()
    // 默认会选中「关闭」，焦点放到弹窗本身，免得回车误关。
    dialog.focus()
  }
  el('options').prepend(spot)
  el('options').after(dialog)
}
