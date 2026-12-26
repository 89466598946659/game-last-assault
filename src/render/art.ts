import { H, W, groundY, scale } from '../game/constants'

// 战场使用逻辑坐标，纹理和画布按显示分辨率采样。
export type Pen = CanvasRenderingContext2D

// 图集的裁切坐标以 sheetWidth 宽的版面为准，与文件的实际像素无关，缩放图片文件时不用改坐标。
const sheets = new WeakMap<HTMLImageElement, number>()
const sources = new WeakMap<HTMLImageElement, string>()
// 只登记地址，调用 load() 时才下载，没进过的关卡不占流量和内存。
export function picture(url: URL, sheetWidth?: number) {
  const img = new Image()
  sources.set(img, url.href)
  if (sheetWidth) sheets.set(img, sheetWidth)
  return img
}
// 下载并解码。画图前必须先等它完成。
export async function load(...images: HTMLImageElement[]) {
  await Promise.all(
    images.map(async img => {
      if (!img.hasAttribute('src')) img.src = sources.get(img)!
      try {
        await img.decode()
      } catch (error) {
        // 清掉地址，下次调用重新下载。
        img.removeAttribute('src')
        throw error
      }
    }),
  )
}
// 并发或重复调用只执行一次，失败后可以重来。
export function once(job: () => Promise<void>) {
  let task: Promise<void> | undefined
  return () =>
    (task ??= job().catch(error => {
      task = undefined
      throw error
    }))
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
// 预生成贴图时把已画内容整体提亮，gain 取 1 到 2。叠加自身而不是罩浅色，明暗对比不变，不会发雾。
export function brighten(c: Pen, gain: number) {
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = gain - 1
  c.drawImage(c.canvas, 0, 0)
  c.restore()
}
// 首领炮口和手臂受击时叠加的亮图，与原图同尺寸。outline 只保留机体贴图里的这一块，坐标为逻辑像素。
export function glare(source: HTMLCanvasElement, outline?: readonly (readonly [x: number, y: number])[]) {
  return texture(source.width / scale, source.height / scale, c => {
    const w = source.width / scale
    const h = source.height / scale
    if (outline) {
      c.beginPath()
      for (const [x, y] of outline) c.lineTo(x, y)
      c.clip()
    }
    c.drawImage(source, 0, 0, w, h)
    brighten(c, 1.8)
    tint(c, w, h, '#ffe2a838')
  })
}
export const dusk = (light: number) => `rgba(14,10,20,${1 - light})`
export const struck = 'rgba(255,240,196,0.62)'

// 小型敌人的图集：frames 为 [x, y, w, h, 锚点横坐标, 脚底高度]，每帧备常态和受击两张贴图。gain 为提亮倍数。
export type PoseBox = readonly [x: number, y: number, w: number, h: number, pivot: number, foot: number]
export async function poseSheet<K extends string>(image: HTMLImageElement, frames: Record<K, PoseBox>, size: number, gain = 1) {
  await load(image)
  const tiles = {} as Record<K, [normal: HTMLCanvasElement, hit: HTMLCanvasElement]>
  for (const name of Object.keys(frames) as K[]) {
    const [x, y, w, h] = frames[name]
    const paint = (hit: boolean) =>
      texture(w * size, h * size, c => {
        c.imageSmoothingQuality = 'high'
        cut(c, image, x, y, w, h, 0, 0, w * size, h * size)
        if (gain > 1) brighten(c, gain)
        if (hit) tint(c, w * size, h * size, struck)
      })
    tiles[name] = [paint(false), paint(true)]
  }
  // 以锚点为原点绘制，朝向和位置由调用方变换。
  return (c: Pen, name: K, hit: boolean) => {
    const [x, y, w, h, pivot, foot] = frames[name]
    c.drawImage(tiles[name][hit ? 1 : 0], (x - pivot) * size, (y - foot) * size, w * size, h * size)
  }
}

// 按显示宽度裁切的图集：Crop 为原图裁切框和显示宽度，每块备常态和受击两张贴图。
export type Crop = readonly [x: number, y: number, w: number, h: number, width: number]
type Sprite = { image: HTMLCanvasElement; hit: HTMLCanvasElement; w: number; h: number }
type Pose = { angle?: number; sx?: number; sy?: number; hit?: boolean }
// 一关的贴图集合，先 bake 再按名字绘制。flash 为受击贴图的不透明度，小于 1 时叠在原图上。
export function spriteSet<K extends string>(flash = 1) {
  const tiles = {} as Record<K, Sprite>
  const paint = (c: Pen, { image, hit: white, w, h }: Sprite, top: number, hit: boolean) => {
    if (!hit || flash < 1) c.drawImage(image, -w / 2, top, w, h)
    if (!hit) return
    c.globalAlpha *= flash
    c.drawImage(white, -w / 2, top, w, h)
  }
  const place = (c: Pen, x: number, y: number, angle: number, sx: number, sy: number, draw: () => void) => {
    c.save()
    c.translate(x, y)
    if (angle) c.rotate(angle)
    c.scale(sx, sy)
    draw()
    c.restore()
  }
  return {
    tiles,
    // glow 列出要叠加自身提亮的部件和强度。
    bake(sheet: HTMLImageElement, list: Partial<Record<K, Crop>>, glow: Partial<Record<K, number>> = {}) {
      for (const name of Object.keys(list) as K[]) {
        const [x, y, w, h, width] = list[name]!
        const height = (width * h) / w
        const tile = (hit: boolean) =>
          texture(width, height, c => {
            c.imageSmoothingQuality = 'high'
            cut(c, sheet, x, y, w, h, 0, 0, width, height)
            const gain = glow[name]
            if (gain) {
              c.globalCompositeOperation = 'lighter'
              c.globalAlpha = gain
              cut(c, sheet, x, y, w, h, 0, 0, width, height)
              c.globalAlpha = 1
              c.globalCompositeOperation = 'source-over'
            }
            if (hit) tint(c, width, height, struck)
          })
        tiles[name] = { image: tile(false), hit: tile(true), w: width, h: height }
      }
    },
    // 原点在中心。
    centered(c: Pen, name: K, x: number, y: number, { angle = 0, sx = 1, sy = 1, hit = false }: Pose = {}) {
      const tile = tiles[name]
      place(c, x, y, angle, sx, sy, () => paint(c, tile, -tile.h / 2, hit))
    },
    // 原点在底边中点，face 为 -1 时左右翻转。
    stand(c: Pen, name: K, x: number, y: number, face = 1, { sx = 1, sy = 1, hit = false }: Pose = {}) {
      const tile = tiles[name]
      place(c, x, y, 0, face * sx, sy, () => paint(c, tile, -tile.h, hit))
    },
  }
}
// 上下循环的井壁：图铺满画面宽、高 720，多出 height 的一段渐隐叠在开头。shade 为整体压暗的颜色。
export function wellWall(image: HTMLImageElement, height: number, shade: string) {
  const full = 720
  const overlap = full - height
  return texture(W, height, c => {
    c.imageSmoothingQuality = 'high'
    c.drawImage(image, 0, 0, W, full)
    const tail = texture(W, overlap, t => {
      t.drawImage(image, 0, -height, W, full)
      t.globalCompositeOperation = 'destination-in'
      const fade = t.createLinearGradient(0, 0, 0, overlap)
      fade.addColorStop(0, '#000')
      fade.addColorStop(1, '#0000')
      t.fillStyle = fade
      t.fillRect(0, 0, W, overlap)
    })
    c.drawImage(tail, 0, 0, W, overlap)
    box(c, 0, 0, W, height, shade)
  })
}

// 重物将要砸落处的地面投影，t 从 0 到 1 逐渐变深、收拢到 x 至 x + w。
export function fallShadow(c: Pen, x: number, w: number, t: number, bottom = groundY) {
  const middle = x + w / 2
  const spread = 1.5 - 0.5 * t
  c.save()
  c.translate(middle, bottom + 1.5)
  c.scale((w / 2) * spread, 4.2)
  const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  shade.addColorStop(0, '#050406')
  shade.addColorStop(0.55 + 0.25 * t, '#050406e0')
  shade.addColorStop(1, '#05040600')
  c.globalAlpha *= 0.35 + 0.6 * t
  c.fillStyle = shade
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

export function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  c.fill()
}
