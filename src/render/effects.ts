import { W, scale, waterSurface } from '../game/constants'
import { load, picture, texture, type Pen } from './art'
import { teamColors, type Team } from './theme'

type Tile = HTMLCanvasElement
let waves: Tile
let reflections: Tile
let frames: Tile[]
let flashes: Record<Team, Tile>

// 用原枪焰的明暗控制队色浓度，保持最亮的燃气接近白色。只在载入时执行。
function flash(image: HTMLImageElement, team: typeof teamColors.hero) {
  return texture(24, 14, c => {
    c.imageSmoothingQuality = 'high'
    c.drawImage(image, 0, 0, 24, 14)
    const pixels = c.getImageData(0, 0, c.canvas.width, c.canvas.height)
    const d = pixels.data
    const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
    const base = rgb(team.shot), hot = rgb(team.flash)
    for (let i = 0; i < d.length; i += 4) {
      const intensity = d[i] / 255, heat = d[i + 2] / 255
      for (let k = 0; k < 3; k++) d[i + k] = intensity * (base[k] + (hot[k] - base[k]) * heat)
    }
    c.putImageData(pixels, 0, 0)
  })
}

// 爆炸前三帧火球的实心半径和淡出半径。
const fireballs = [[4, 9], [15, 21], [25, 30]]
export async function prepareEffects() {
  const water = picture(new URL('../../assets/effects/water.webp', import.meta.url))
  const blast = picture(new URL('../../assets/effects/blast.webp', import.meta.url))
  const flame = picture(new URL('../../assets/effects/muzzle.webp', import.meta.url))
  await load(water, blast, flame)
  flashes = {
    enemy: flash(flame, teamColors.enemy),
    hero: flash(flame, teamColors.hero),
    partner: flash(flame, teamColors.partner),
  }
  frames = Array.from({ length: 9 }, (_, i) => texture(72, 72, c => {
    c.imageSmoothingQuality = 'high'
    const side = blast.width / 3
    c.drawImage(blast, (i % 3) * side, Math.floor(i / 3) * side, side, side, 0, 0, 72, 72)
    // 用户要求不喷火星：烟雾帧里的橙色火星取最暗通道，融进灰烟。
    if (i >= 5) {
      const pixels = c.getImageData(0, 0, c.canvas.width, c.canvas.height)
      const d = pixels.data
      for (let k = 0; k < d.length; k += 4) d[k] = d[k + 1] = d[k + 2] = Math.min(d[k], d[k + 1], d[k + 2])
      c.putImageData(pixels, 0, 0)
    }
    // 前三帧裁掉火球外迸射的火星，其余帧收掉图集边缘的烟雾，避免相邻帧串色。
    const [core, rim] = fireballs[i] ?? [27, 36]
    const mask = c.createRadialGradient(36, 36, core, 36, 36, rim)
    mask.addColorStop(0, '#fff')
    mask.addColorStop(1, '#fff0')
    c.globalCompositeOperation = 'destination-in'
    c.fillStyle = mask
    c.fillRect(0, 0, 72, 72)
  }))
  waves = texture(W, 42, c => {
    // 预绘起伏的水线，波峰的细亮边随底层水纹移动。
    c.beginPath()
    for (let i = 0; i <= W; i++) {
      const phase = 2 * Math.PI * i / W
      c.lineTo(i, 1.4 + 0.7 * Math.sin(phase * 12) + 0.45 * Math.sin(phase * 31))
    }
    c.strokeStyle = '#b7e9e7cc'
    c.lineWidth = 0.7
    c.stroke()
    c.lineTo(W, 42)
    c.lineTo(0, 42)
    c.clip()
    c.drawImage(water, 0, 0, water.width, 285, 0, 0, W, 42)
    const depth = c.createLinearGradient(0, 0, 0, 42)
    depth.addColorStop(0, '#bbf5f7ad')
    depth.addColorStop(0.09, '#3c91971a')
    depth.addColorStop(1, '#02182899')
    c.fillStyle = depth
    c.fillRect(0, 0, W, 42)
  })
  reflections = texture(W, 42, c => {
    c.drawImage(water, 0, 370, water.width, water.height - 370, 0, 0, W, 42)
  })
}

// 两层水流以不同速度循环，跨过纹理边界时分两次画，不在岸边溢出。
function flow(c: Pen, tile: Tile, x: number, y: number, w: number, offset: number) {
  let u = Math.floor(offset * scale) % tile.width
  while (w > 0) {
    const length = Math.min(w, (tile.width - u) / scale)
    c.drawImage(tile, u, 0, length * scale, tile.height, x, y, length, 42)
    x += length
    w -= length
    u = 0
  }
}

export function drawWater(c: Pen, x: number, w: number, time: number) {
  c.save()
  c.globalAlpha = 0.86
  flow(c, waves, x, waterSurface + Math.sin(time * 3) * 0.6, w, time * 8)
  c.globalCompositeOperation = 'screen'
  c.globalAlpha = 0.26 + 0.08 * Math.sin(time * 4)
  flow(c, reflections, x, waterSurface + Math.cos(time * 2), w, time * 19)
  c.restore()
}

// 原点为枪口，局部正 X 轴为开火方向。
export function drawFlash(c: Pen, team: Team, length: number) {
  c.drawImage(flashes[team], -0.4, -length * 0.288, length, length * 0.5)
}

export function drawBlast(c: Pen, x: number, y: number, size: number, progress: number) {
  const frame = frames[Math.min(8, Math.floor(progress * 9))]
  c.save()
  c.globalAlpha = Math.min(1, (1 - progress) * 1.65)
  c.drawImage(frame, x - size / 2, y - size * (0.5 + 0.32 * progress), size, size)
  c.restore()
}

// 圆形弹芯、炽热内圈和散射光共用一张小贴图，不沿飞行方向拖尾。
export function projectile(color: string, radius: number, enemy = false) {
  return texture(16, 16, c => {
    const light = c.createRadialGradient(8, 8, 0, 8, 8, 8)
    const rim = radius / 8
    light.addColorStop(0, '#ffffff')
    light.addColorStop(rim * 0.36, '#fffde9')
    light.addColorStop(rim * 0.68, color)
    light.addColorStop(rim, color)
    light.addColorStop(rim + 0.04, color + '78')
    light.addColorStop(rim + 0.26, color + '20')
    light.addColorStop(1, color + '00')
    c.fillStyle = light
    c.fillRect(0, 0, 16, 16)
    if (enemy) {
      c.beginPath()
      c.arc(8, 8, radius, 0, Math.PI * 2)
      c.strokeStyle = '#38070e'
      c.lineWidth = 0.75
      c.stroke()
    }
  })
}

// M、S 的泡泡弹：队伍色的亮环包着半透明的内里，左上高光、右下反光，同样不拖尾。
export function bubble(color: string, radius: number) {
  return texture(16, 16, c => {
    const disc = (r: number, fill: string | CanvasGradient) => {
      c.fillStyle = fill
      c.beginPath()
      c.arc(8, 8, r, 0, Math.PI * 2)
      c.fill()
    }
    const glow = c.createRadialGradient(8, 8, radius, 8, 8, radius + 2.4)
    glow.addColorStop(0, color + '70')
    glow.addColorStop(1, color + '00')
    disc(radius + 2.4, glow)
    // 挖空光晕中央，内里透出背景。
    c.globalCompositeOperation = 'destination-out'
    disc(radius, '#000')
    c.globalCompositeOperation = 'source-over'
    const film = c.createRadialGradient(8, 8, 0, 8, 8, radius)
    film.addColorStop(0, color + '1c')
    film.addColorStop(0.55, color + '48')
    film.addColorStop(0.78, color + 'd0')
    film.addColorStop(1, color)
    disc(radius, film)
    c.lineCap = 'round'
    c.strokeStyle = '#ffffffb0'
    c.lineWidth = radius * 0.13
    c.beginPath()
    c.arc(8, 8, radius * 0.72, 0.15, 1.35)
    c.stroke()
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.ellipse(8 - radius * 0.36, 8 - radius * 0.4, radius * 0.3, radius * 0.19, -0.75, 0, Math.PI * 2)
    c.fill()
  })
}

export const ember = texture(8, 8, c => {
  const glow = c.createRadialGradient(4, 4, 0, 4, 4, 4)
  glow.addColorStop(0, '#fff8bd')
  glow.addColorStop(0.22, '#ffae35')
  glow.addColorStop(0.5, '#ff560a7a')
  glow.addColorStop(1, '#ff3d0000')
  c.fillStyle = glow
  c.fillRect(0, 0, 8, 8)
})

// 激光束前端对应弹头，白色光芯外沿保留玩家的队伍颜色。
export function laserBeam(color: string) {
  return texture(42, 10, c => {
    const glow = c.createLinearGradient(0, 0, 0, 10)
    glow.addColorStop(0, color + '00')
    glow.addColorStop(0.34, color)
    glow.addColorStop(0.44, '#ffffff')
    glow.addColorStop(0.56, '#ffffff')
    glow.addColorStop(0.66, color)
    glow.addColorStop(1, color + '00')
    c.fillStyle = glow
    c.fillRect(0, 0, 42, 10)
    c.fillStyle = '#ffffff'
    for (let x = 5; x < 42; x += 7) c.fillRect(x, 3.9, 2, 2.2)
  })
}
