// 键盘与触屏输入。触屏摇杆、跳、射按钮和键盘统一折算成同一份输入状态。
export const el = (id: string) => document.getElementById(id)!
// 当前按住的按键；触屏的射击按钮以 'fire' 记入。
const keys = new Set<string>()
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
  const fire = fired[index] || (first ? held('KeyJ', 'Space', 'fire') : held('Comma', 'Numpad1'))
  jumped[index] = fired[index] = false
  return { x, y, jump, fire }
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
  fired.fill(false)
  release()
  jumped.fill(false)
}
export function bind(toggle: (escape: boolean) => void) {
  window.addEventListener('keydown', (e) => {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Enter' || e.code === 'Escape') {
      e.preventDefault()
      toggle(e.code === 'Escape')
      return
    }
    if (e.code === 'Comma' || e.code === 'Numpad1') fired[1] = true
    if (e.code === 'Period' || e.code === 'Numpad2') jumped[1] = true
    keys.add(e.code)
    if (e.code === 'KeyJ' || e.code === 'Space') fired[0] = true
    if (e.code === 'KeyK') jumped[0] = true
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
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
    stickId = e.pointerId
    stick.setPointerCapture(stickId)
    move(e)
  }
  stick.onpointermove = move
  stick.onlostpointercapture = (e) => {
    if (stickId === e.pointerId) release()
  }
  for (const name of ['fire', 'jump']) {
    const node = el(name)
    node.onpointerdown = (e) => {
      node.setPointerCapture(e.pointerId)
      if (name === 'jump') jumped[0] = true
      else keys.add(name)
    }
    node.onlostpointercapture = () => keys.delete(name)
  }
}
