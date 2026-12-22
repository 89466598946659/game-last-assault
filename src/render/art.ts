import { scale } from '../game/constants'

// 战场使用逻辑坐标，纹理和画布按显示分辨率采样。
export type Pen = CanvasRenderingContext2D

// 图集的裁切坐标以 sheetWidth 宽的版面为准，与文件的实际像素无关，缩放图片文件时不用改坐标。
const sheets = new WeakMap<HTMLImageElement, number>()
export function picture(url: URL, sheetWidth?: number) {
  const img = new Image()
  img.src = url.href
  if (sheetWidth) sheets.set(img, sheetWidth)
  return img
}
// 按版面坐标裁切绘制。声明过 sheetWidth 的图片一律用它，不能直接按原坐标调用 drawImage。
export function cut(
  c: Pen, image: HTMLImageElement,
  x: number, y: number, w: number, h: number,
  dx: number, dy: number, dw: number, dh: number,
) {
  const k = image.naturalWidth / (sheets.get(image) ?? image.naturalWidth)
  c.drawImage(image, x * k, y * k, w * k, h * k, dx, dy, dw, dh)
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
