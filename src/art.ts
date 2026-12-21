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
export const scenery = [jungle, rock]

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

export function ground(c: Pen, x: number, y: number, w: number, type: number) {
  const key = type + ':' + w
  const height = type ? 16 : 154
  let tile = tiles.get(key)
  if (!tile) {
    tile = texture(w, height, (ctx) => paintTile(ctx, w, type))
    tiles.set(key, tile)
  }
  c.drawImage(tile, x, y, w, height)
}

const tiles = new Map<string, HTMLCanvasElement>()
function paintTile(c: Pen, w: number, type: number) {
  if (!type) {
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
  } else {
    const steel = c.createLinearGradient(0, 0, 0, 8)
    steel.addColorStop(0, type === 1 ? '#c6ebe4' : '#ffd48e')
    steel.addColorStop(0.2, '#677274')
    steel.addColorStop(0.35, '#242c30')
    steel.addColorStop(0.8, '#465358')
    steel.addColorStop(1, '#111b20')
    c.fillStyle = steel
    c.fillRect(0, 0, w, 8)
    const sections = Math.ceil(w / 15)
    const pitch = w / sections
    for (let i = 0; i < sections; i++) {
      const u = i * pitch
      c.beginPath()
      c.moveTo(u, 7)
      c.lineTo(u + pitch / 2, 14)
      c.lineTo(u + pitch, 7)
      c.strokeStyle = '#172126'
      c.lineWidth = 2
      c.stroke()
      c.strokeStyle = '#8c8980'
      c.lineWidth = 0.5
      c.stroke()
      box(c, u, 0, 0.65, 7, '#172326')
      box(c, u + 1.3, 3, 1, 1, '#bbbeb1')
      box(c, u + 4, 1, pitch - 6, 1, type === 1 ? '#88dfd3' : '#ffb233')
    }
    box(c, 0, 13, w, 1.6, '#243237')
  }
}
