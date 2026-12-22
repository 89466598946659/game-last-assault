import { bust } from '../render/actors'
import type { Speaker } from '../story'

// 剧情与图谱的人物头像。两名主角从战场图集裁出半身像，其余人物暂用剪影徽记，后续有立绘时只改这里。
const busts = new Map<boolean, HTMLCanvasElement>()
function copy(partner: boolean) {
  let source = busts.get(partner)
  if (!source) {
    source = bust(partner)
    busts.set(partner, source)
  }
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  canvas.getContext('2d')!.drawImage(source, 0, 0)
  return canvas
}

const head = '<circle cx="32" cy="25" r="10.5"/><path d="M9 64c1.5-13 10.5-20.5 23-20.5S53.5 51 55 64Z"/>'
const marks: Record<Exclude<Speaker, 'hero' | 'partner'>, string> = {
  // 大檐帽与肩上三星。
  general:
    head +
    '<path class="mark" d="M18.5 19.5c3-8 24-8 27 0l1.5 3.5h-30Z"/><path class="mark" d="M17 23h30l-2.5 2.5h-25Z"/>' +
    '<path class="mark" d="m14 52 1.1 2.3 2.5.3-1.9 1.7.5 2.5-2.2-1.3-2.2 1.3.5-2.5-1.9-1.7 2.5-.3Zm7-4 1.1 2.3 2.5.3-1.9 1.7.5 2.5-2.2-1.3-2.2 1.3.5-2.5-1.9-1.7 2.5-.3Zm22 0 1.1 2.3 2.5.3-1.9 1.7.5 2.5-2.2-1.3-2.2 1.3.5-2.5-1.9-1.7 2.5-.3Z"/>',
  // 头戴耳机与话筒。
  intel:
    head +
    '<path class="line" d="M19.5 26a12.5 12.5 0 0 1 25 0"/><rect class="mark" x="17" y="23" width="5" height="9" rx="2"/>' +
    '<rect class="mark" x="42" y="23" width="5" height="9" rx="2"/><path class="line" d="M19.5 31c0 5 4 7.5 9 7.5"/>',
  // 贝雷帽与蝎尾徽记。
  voss:
    head +
    '<path class="mark" d="M20 20c2-7 20-9 26-3 2 2 1 4-2 4H21Z"/>' +
    '<path class="line" d="M28 55c-4-1-5-5-2-7s7 0 6 4-5 4-5 1"/>',
  // 盘发与眼镜。
  klein:
    head +
    '<circle class="mark" cx="32" cy="13.5" r="5"/><circle class="line" cx="27.5" cy="26" r="3.2"/>' +
    '<circle class="line" cx="36.5" cy="26" r="3.2"/><path class="line" d="M30.7 26h2.6"/>',
  // 电台波形。
  narrator:
    '<rect class="line" x="12" y="22" width="40" height="28" rx="3"/><path class="line" d="M22 16l14-8M17 36h7l3-7 5 14 4-11 3 4h8"/>',
}

export function avatar(who: Speaker) {
  const frame = document.createElement('div')
  frame.className = 'avatar ' + who
  if (who === 'hero' || who === 'partner') frame.append(copy(who === 'partner'))
  else frame.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true">${marks[who]}</svg>`
  return frame
}
