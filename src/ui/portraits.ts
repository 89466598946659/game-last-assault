import { bust } from '../render/actors'
import { load, picture } from '../render/art'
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

const paintings = {
  // 旁白没有人物，用野战电台。
  narrator: picture(new URL('../../assets/portraits/radio.webp', import.meta.url)),
  general: picture(new URL('../../assets/portraits/stone.webp', import.meta.url)),
  intel: picture(new URL('../../assets/portraits/wright.webp', import.meta.url)),
  voss: picture(new URL('../../assets/portraits/voss.webp', import.meta.url)),
  klein: picture(new URL('../../assets/portraits/klein.webp', import.meta.url)),
}
// 首页出现后提前载入，剧情页切换说话人时不闪空框。
export const preparePortraits = () => load(...Object.values(paintings))
export function avatar(who: Speaker) {
  const frame = document.createElement('div')
  frame.className = 'avatar ' + who
  if (who === 'hero' || who === 'partner') frame.append(copy(who === 'partner'))
  else {
    // 还没载入时先设好地址，克隆出的图片会自己显示出来。
    load(paintings[who]).catch(error => console.warn(error))
    const image = paintings[who].cloneNode() as HTMLImageElement
    image.alt = ''
    image.draggable = false
    frame.append(image)
  }
  return frame
}
