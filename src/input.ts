// 键盘与触屏输入。触屏摇杆、跳、射按钮和键盘统一折算成同一份输入状态。
import { el } from './ui/dom'

// 键盘的物理键位（KeyboardEvent.code）。
export const Key = {
  up1: 'KeyW',
  left1: 'KeyA',
  down1: 'KeyS',
  right1: 'KeyD',
  fire1: 'KeyJ',
  jump1: 'KeyK',
  up2: 'ArrowUp',
  left2: 'ArrowLeft',
  down2: 'ArrowDown',
  right2: 'ArrowRight',
  fire2: 'Comma',
  jump2: 'Period',
  padFire2: 'Numpad1',
  padJump2: 'Numpad2',
  space: 'Space',
  enter: 'Enter',
  escape: 'Escape',
} as const
export type Command = typeof Key.enter | typeof Key.escape | typeof Key.space
// 触屏按钮，值为元素 id，按住时也以此记入 keys。
const Touch = { fire: 'fire', jump: 'jump' } as const

// 当前按住的按键。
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
  // 单人时方向键也归 1P。
  const arrows = !coop || index === 1
  const first = index === 0
  const axis = (stick: number, plus: [string, string], minus: [string, string]) => {
    const pressed = ([own, arrow]: [string, string]) => Number((first && held(own)) || (arrows && held(arrow)))
    return (first ? stick : 0) || pressed(plus) - pressed(minus)
  }
  const x = axis(dx, [Key.right1, Key.right2], [Key.left1, Key.left2])
  const y = axis(dy, [Key.down1, Key.down2], [Key.up1, Key.up2])
  const jump = jumped[index]
  const jumpHeld = jump || (first ? held(Key.jump1, Touch.jump) : held(Key.jump2, Key.padJump2))
  const firePressed = fired[index]
  const fire = firePressed || (first ? held(Key.fire1, Touch.fire) : held(Key.fire2, Key.padFire2))
  jumped[index] = fired[index] = false
  return { x, y, jump, jumpHeld, fire, firePressed }
}
export type Input = ReturnType<typeof read>
export const idle: Input = { x: 0, y: 0, jump: false, jumpHeld: false, fire: false, firePressed: false }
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
  for (const id of Object.values(Touch)) el(id).classList.remove('pressed')
  fired.fill(false)
  release()
  jumped.fill(false)
}
// 优先按物理位置识别，兼容只提供 key 的浏览器和嵌入式 WebView。
const controls = new Set<string>(Object.values(Key))
function controlCode(e: KeyboardEvent) {
  if (e.code && e.code !== 'Unidentified') return e.code
  if (/^[wasdjk]$/i.test(e.key)) return 'Key' + e.key.toUpperCase()
  if (e.key === ' ') return Key.space
  if (e.key === ',') return Key.fire2
  if (e.key === '.') return Key.jump2
  return e.key
}
// 焦点由 Tab 键移动。鼠标点过的按钮也会留着焦点，那时 Enter 和空格仍是全局命令。
let tabbed = false
export function bind(command: (code: Command) => void, arrow: (code: string) => void) {
  window.addEventListener('pointerdown', () => (tabbed = false), { capture: true, passive: true })
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') tabbed = true
    const code = controlCode(e)
    if (!controls.has(code) || e.metaKey || e.ctrlKey || e.altKey) return
    // 用 Tab 选中按钮后，Enter 和空格交给浏览器去点这个按钮。
    const pressing = code === Key.enter || code === Key.space
    if (pressing && tabbed && !e.repeat && e.target instanceof HTMLButtonElement) return
    // 在输入法开始收集字母前接管游戏键，保留系统和浏览器快捷键。
    e.preventDefault()
    if (code === Key.enter || code === Key.escape || code === Key.space) {
      if (!e.repeat) command(code)
      return
    }
    if (code.startsWith('Arrow')) arrow(code)
    if (keys.has(code)) return
    keys.add(code)
    if (code === Key.fire2 || code === Key.padFire2) fired[1] = true
    if (code === Key.jump2 || code === Key.padJump2) jumped[1] = true
    if (code === Key.fire1) fired[0] = true
    if (code === Key.jump1) jumped[0] = true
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
  for (const name of Object.values(Touch)) {
    const node = el(name)
    node.onpointerdown = (e) => {
      node.setPointerCapture(e.pointerId)
      touches.set(e.pointerId, name)
      node.classList.add('pressed')
      keys.add(name)
      if (name === Touch.jump) jumped[0] = true
      else fired[0] = true
    }
    node.onpointerup = node.onpointercancel = node.onlostpointercapture = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId) || [...touches.values()].includes(name)) return
      node.classList.remove('pressed')
      keys.delete(name)
    }
  }
}
