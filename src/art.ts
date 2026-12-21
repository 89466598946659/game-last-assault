// 战场使用逻辑坐标，纹理和画布按显示分辨率采样。
export type Pen = CanvasRenderingContext2D
export const W = 480,
  H = 270,
  scale = 4

export function picture(url: URL) {
  const img = new Image()
  img.src = url.href
  return img
}
const jungle = picture(new URL('../assets/scenery/jungle.png', import.meta.url))
const rock = picture(new URL('../assets/scenery/rock.png', import.meta.url))
export const cover = picture(new URL('../assets/scenery/assault.webp', import.meta.url))
export const scenery = [jungle, rock, cover]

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

export function landscape(worldWidth: number) {
  const backdrop = texture(576, H, (c) => {
    c.drawImage(jungle, 0, -10, 576, 384)
    const haze = c.createLinearGradient(0, 45, 0, H)
    haze.addColorStop(0, '#13232c08')
    haze.addColorStop(0.6, '#10272942')
    haze.addColorStop(1, '#04192399')
    c.fillStyle = haze
    c.fillRect(0, 0, 576, H)
  })
  return (c: Pen, cam: number, time: number) => {
    const offset = Math.round((96 * scale * cam) / (worldWidth - W))
    c.drawImage(backdrop, offset, 0, W * scale, H * scale, 0, 0, W, H)
    for (let i = 0; i < 35; i++) {
      const x = (((i * 137 + time * 5 - cam * 0.55) % W) + W) % W
      const y = 92 + ((i * 47) % 129) + Math.sin(time + i) * 5
      c.fillStyle = '#ffdf9180'
      c.beginPath()
      c.arc(x, y, 0.24 + (i % 3) * 0.12, 0, Math.PI * 2)
      c.fill()
    }
  }
}

const tiles = new Map<number, HTMLCanvasElement>()
export function ground(c: Pen, x: number, y: number, w: number) {
  let tile = tiles.get(w)
  if (!tile) {
    tile = texture(w, 154, ctx => paintRock(ctx, w))
    tiles.set(w, tile)
  }
  c.drawImage(tile, x, y, w, 154)
}

function paintRock(c: Pen, w: number) {
  const width = 242
  for (let left = 0; left < w; left += width) {
    const span = Math.min(width, w - left)
    c.drawImage(rock, 0, 0, (rock.width * span) / width, rock.height, left, 0, span, 154)
  }
  const shade = c.createLinearGradient(0, 0, 0, 84)
  shade.addColorStop(0, '#1e301612')
  shade.addColorStop(1, '#06181bdd')
  c.fillStyle = shade
  c.fillRect(0, 0, w, 154)
}
