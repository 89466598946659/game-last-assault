// index.html 里的元素。统一从这里取，id 写错会在编译时报出来。
export const ids = [
  'screen', 'menu', 'label', 'title', 'sub', 'brief', 'brief-stage', 'brief-name', 'brief-area', 'brief-goal', 'stats', 'modes', 'solo', 'duo', 'levels', 'start', 'archive', 'home',
  'story', 'story-stage', 'story-title', 'story-name', 'story-en', 'story-area', 'story-goal', 'story-roster',
  'story-log', 'story-line', 'story-who', 'story-text', 'story-count', 'story-back', 'story-go',
  'codex', 'codex-tabs', 'codex-list', 'codex-detail', 'codex-close',
  'options', 'music', 'sound', 'pause', 'full', 'help', 'skip-scene', 'pad', 'stick', 'jump', 'fire',
] as const
export type ElementId = (typeof ids)[number]
export const el = (id: ElementId) => document.getElementById(id)!

// 以触屏为主的设备只提供单人模式，条件与 responsive.css 的「触屏」一节相同。
export const touch = matchMedia('(pointer: coarse), (hover: none)')

// 只显示或隐藏列出的元素。
export function show(visible: boolean, ...targets: ElementId[]) {
  for (const id of targets) el(id).hidden = !visible
}
// 移除再加上同一个类，让入场动画从头播放。
export function replay(node: HTMLElement, name: string) {
  node.classList.remove(name)
  void node.offsetWidth
  node.classList.add(name)
}
