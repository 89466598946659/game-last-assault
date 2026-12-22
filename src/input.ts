// 键盘与触屏输入。触屏摇杆、跳、射按钮和键盘统一折算成同一份输入状态。
export const el = (id: string) => document.getElementById(id)!
// 当前按住的按键；触屏的射击按钮以 'fire' 记入。
const keys = new Set<string>()
const touches = new Map<number, string>()
let dx = 0,
  dy = 0,
  stickId = -1
// 按下瞬间排队，保证一帧内按下又松开的点击也不会丢。
const jumped = [false, false],
  fired = [false, false]
export function read(index = 0, coop = false) {
  const held = (...codes: string[]) => codes.some((code) => keys.has(code))
  const arrows = !coop || index === 1
  const first = index === 0
  const x =
    (first ? dx : 0) ||
    Number((first && held('KeyD')) || (arrows && held('ArrowRight'))) -
      Number((first && held('KeyA')) || (arrows && held('ArrowLeft')))
  const y =
    (first ? dy : 0) ||
    Number((first && held('KeyS')) || (arrows && held('ArrowDown'))) -
      Number((first && held('KeyW')) || (arrows && held('ArrowUp')))
  const jump = jumped[index]
  const firePressed = fired[index]
  const fire = firePressed || (first ? held('KeyJ', 'fire') : held('Comma', 'Numpad1'))
  jumped[index] = fired[index] = false
  return { x, y, jump, fire, firePressed }
}
const stick = el('stick'),
  thumb = stick.firstElementChild as HTMLElement
function release() {
  dx = dy = 0
  stickId = -1
  thumb.style.transform = ''
}
// 切换暂停、开局时清空输入，避免按键残留。
export function reset() {
  keys.clear()
  touches.clear()
  for (const id of ['fire', 'jump']) el(id).classList.remove('pressed')
  fired.fill(false)
  release()
  jumped.fill(false)
}
// 优先按物理位置识别，兼容只提供 key 的浏览器和嵌入式 WebView。
const controls = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'Space',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Comma', 'Period', 'Numpad1', 'Numpad2', 'Enter', 'Escape',
])
function controlCode(e: KeyboardEvent) {
  if (e.code && e.code !== 'Unidentified') return e.code
  if (/^[wasdjk]$/i.test(e.key)) return 'Key' + e.key.toUpperCase()
  if (e.key === ' ') return 'Space'
  if (e.key === ',') return 'Comma'
  if (e.key === '.') return 'Period'
  return e.key
}
export type Command = 'Enter' | 'Escape' | 'Space'
export function bind(command: (code: Command) => void, arrow: (code: string) => void) {
  window.addEventListener('keydown', (e) => {
    const code = controlCode(e)
    if (!controls.has(code) || e.metaKey || e.ctrlKey || e.altKey) return
    // 在输入法开始收集字母前接管游戏键，保留系统和浏览器快捷键。
    e.preventDefault()
    if (code === 'Enter' || code === 'Escape' || code === 'Space') {
      if (!e.repeat) command(code)
      return
    }
    if (code.startsWith('Arrow')) arrow(code)
    if (keys.has(code)) return
    keys.add(code)
    if (code === 'Comma' || code === 'Numpad1') fired[1] = true
    if (code === 'Period' || code === 'Numpad2') jumped[1] = true
    if (code === 'KeyJ') fired[0] = true
    if (code === 'KeyK') jumped[0] = true
  })
  window.addEventListener('keyup', (e) => keys.delete(controlCode(e)))
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  function move(e: PointerEvent) {
    if (e.pointerId !== stickId) return
    const rect = stick.getBoundingClientRect(),
      r = rect.width / 2
    const x = (e.clientX - rect.left - r) / r,
      y = (e.clientY - rect.top - r) / r
    const l = Math.hypot(x, y),
      f = (r * 0.64) / Math.max(1, l)
    dx = Math.abs(x) > 0.38 * Math.max(0.6, l) ? Math.sign(x) : 0
    dy = Math.abs(y) > 0.38 * Math.max(0.6, l) ? Math.sign(y) : 0
    thumb.style.transform = 'translate(' + x * f + 'px,' + y * f + 'px)'
  }
  stick.onpointerdown = (e) => {
    if (stickId !== -1) return
    stickId = e.pointerId
    stick.setPointerCapture(stickId)
    move(e)
  }
  stick.onpointermove = move
  stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = (e: PointerEvent) => {
    if (stickId === e.pointerId) release()
  }
  for (const name of ['fire', 'jump']) {
    const node = el(name)
    node.onpointerdown = (e) => {
      node.setPointerCapture(e.pointerId)
      touches.set(e.pointerId, name)
      node.classList.add('pressed')
      if (name === 'jump') jumped[0] = true
      else {
        fired[0] = true
        keys.add(name)
      }
    }
    node.onpointerup = node.onpointercancel = node.onlostpointercapture = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId) || [...touches.values()].includes(name)) return
      node.classList.remove('pressed')
      keys.delete(name)
    }
  }
}
