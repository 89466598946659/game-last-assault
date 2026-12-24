import { bust } from '../render/actors'
import { picture } from '../render/art'
import type { Speaker } from '../story'

// 剧情与图谱的人物头像。两名主角从战场图集裁出半身像，其余人物用 assets/portraits/ 的立绘。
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

// 随页面加载，剧情页切换说话人时不闪空框。
const paintings = {
  // 旁白没有人物，用野战电台。
  narrator: picture(new URL('../../assets/portraits/radio.webp', import.meta.url)),
  general: picture(new URL('../../assets/portraits/stone.webp', import.meta.url)),
  intel: picture(new URL('../../assets/portraits/wright.webp', import.meta.url)),
  voss: picture(new URL('../../assets/portraits/voss.webp', import.meta.url)),
  klein: picture(new URL('../../assets/portraits/klein.webp', import.meta.url)),
}
export function avatar(who: Speaker) {
  const frame = document.createElement('div')
  frame.className = 'avatar ' + who
  if (who === 'hero' || who === 'partner') frame.append(copy(who === 'partner'))
  else {
    const image = paintings[who].cloneNode() as HTMLImageElement
    image.alt = ''
    image.draggable = false
    frame.append(image)
  }
  return frame
}
