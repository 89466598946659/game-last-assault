import { scale } from '../game/constants'

// 战场使用逻辑坐标，纹理和画布按显示分辨率采样。
export type Pen = CanvasRenderingContext2D

export function picture(url: URL) {
  const img = new Image()
  img.src = url.href
  return img
}
export const cover = picture(new URL('../../assets/scenery/assault.webp', import.meta.url))
// 战后演出的背景，自上而下每关一格。
export const aftermath = picture(new URL('../../assets/scenery/aftermath.webp', import.meta.url))

export function box(c: Pen, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}

// 静态材质按目标尺寸预绘，战斗时只做贴图。
export function texture(width: number, height: number, paint: (c: Pen) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  const c = canvas.getContext('2d')!
  c.scale(scale, scale)
  paint(c)
  return canvas
}
