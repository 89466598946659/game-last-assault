import { H, groundY, scale } from '../game/constants'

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

// 横向可循环的地面贴图：素材比贴图宽出 overlap，多出的尾段渐隐叠在开头，接缝处内容连续，不用左右镜像。
// paint 按 width + overlap 的宽度铺满素材。
export function seamless(width: number, height: number, overlap: number, paint: (c: Pen) => void) {
  const tail = texture(overlap, height, c => {
    c.save()
    c.translate(-width, 0)
    paint(c)
    c.restore()
    c.globalCompositeOperation = 'destination-in'
    const fade = c.createLinearGradient(0, 0, overlap, 0)
    fade.addColorStop(0, '#000')
    fade.addColorStop(1, '#0000')
    c.fillStyle = fade
    c.fillRect(0, 0, overlap, height)
  })
  return texture(width, height, c => {
    paint(c)
    c.drawImage(tail, 0, 0, overlap, height)
  })
}
// 高台露出的地层更深：底层素材错开半幅接着往下铺，上沿渐显，不留横缝。
export function deepen(c: Pen, width: number, top: number, height: number, opacity: number, paint: (c: Pen) => void) {
  const layer = texture(width, height, l => {
    for (const x of [-width / 2, width / 2]) {
      l.save()
      l.translate(x, 0)
      paint(l)
      l.restore()
    }
    l.globalCompositeOperation = 'destination-in'
    const fade = l.createLinearGradient(0, 0, 0, height)
    fade.addColorStop(0, '#0000')
    fade.addColorStop(0.4, '#000')
    fade.addColorStop(1, '#0006')
    l.fillStyle = fade
    l.fillRect(0, 0, width, height)
  })
  c.save()
  c.globalCompositeOperation = 'lighten'
  c.globalAlpha = opacity
  c.drawImage(layer, 0, top, width, height)
  c.restore()
}
// 在 left 到 right 之间循环平铺，tile 的逻辑尺寸由画布换算。
export function pave(c: Pen, tile: HTMLCanvasElement, x: number, y: number, w: number, left: number, right: number) {
  if (left >= right) return
  const span = tile.width / scale
  c.save()
  c.beginPath()
  c.rect(x, y, w, tile.height / scale)
  c.clip()
  for (let at = Math.floor(left / span) * span; at < right; at += span) c.drawImage(tile, at, y, span, tile.height / scale)
  c.restore()
}
// 高台两侧压暗，与前方低处的地面拉开层次。bottom 为画面底部的世界坐标，镜头会上下移动的关卡必须传入。
export function cliffs(c: Pen, x: number, y: number, w: number, bottom = H) {
  for (const [from, to] of [[x, x + 9], [x + w, x + w - 9]]) {
    const shade = c.createLinearGradient(from, 0, to, 0)
    shade.addColorStop(0, '#04060ab0')
    shade.addColorStop(1, '#04060a00')
    c.fillStyle = shade
    c.fillRect(Math.min(from, to), y, 9, bottom - y)
  }
}

// 预生成贴图时给已画内容罩一层颜色：黑色压暗，浅黄表示受击。不用画布滤镜，旧版 Safari 不支持。
export function tint(c: Pen, width: number, height: number, color: string) {
  c.globalCompositeOperation = 'source-atop'
  box(c, 0, 0, width, height, color)
  c.globalCompositeOperation = 'source-over'
}
export const dusk = (light: number) => `rgba(14,10,20,${1 - light})`
export const struck = 'rgba(255,240,196,0.62)'

// 红区贴地，两侧立边线，与第二关「绞肉机」的预警一致。
export function dangerZone(c: Pen, x: number, w: number, time: number, top = 60, bottom = groundY) {
  box(c, x, top, w, bottom - top, '#fe28161c')
  box(c, x, top, 0.8, bottom - top, '#ff5d50aa')
  box(c, x + w - 0.8, top, 0.8, bottom - top, '#ff5d50aa')
  c.save()
  c.globalAlpha = 0.55 + 0.3 * Math.sin(time * 26)
  box(c, x, bottom - 3, w, 3, '#ff4b26')
  c.restore()
}

export function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  c.fill()
}
