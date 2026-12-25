import { texture, type Pen } from './art'

// 雪、灰、碎块、火苗和黏液的小贴图。形状不规则、边缘柔和，代替纯色方块和椭圆。
type Sprite = HTMLCanvasElement
// 固定的伪随机数，每次加载形状一致。
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
const variants = (n: number, paint: (i: number) => Sprite) => Array.from({ length: n }, (_, i) => paint(i))

// 柔边的雪粒和灰烬，两三团叠成不规则的一片。
function fluff(color: string, seed: number) {
  return texture(4, 4, c => {
    for (let i = 0; i < 3; i++) {
      const x = 2 + (noise(seed * 9 + i) - 0.5) * 1.1
      const y = 2 + (noise(seed * 9 + i + 4) - 0.5) * 1.1
      const r = 0.7 + noise(seed * 9 + i + 7) * 0.6
      const soft = c.createRadialGradient(x, y, 0, x, y, r)
      soft.addColorStop(0, color)
      soft.addColorStop(0.45, color + 'a0')
      soft.addColorStop(1, color + '00')
      c.fillStyle = soft
      c.fillRect(0, 0, 4, 4)
    }
  })
}
export const snowflakes = variants(4, i => fluff('#eef6fc', i))
export const ashes = variants(4, i => fluff('#a59c98', i + 10))
const dustPuffs = variants(4, i => fluff('#c0a883', i + 20))

// 带受光面和暗面的碎块。
function shard(light: string, body: string, dark: string, seed: number, slim: number) {
  return texture(6, 6, c => {
    const n = 5 + Math.floor(noise(seed) * 3)
    const rim = Array.from({ length: n }, (_, i) => {
      const a = ((i + noise(seed * 7 + i) * 0.7) / n) * Math.PI * 2
      const r = 1.5 + noise(seed * 5 + i) * 1.3
      return [3 + Math.cos(a) * r, 3 + Math.sin(a) * r * slim] as const
    })
    const shade = c.createLinearGradient(1.5, 1, 4.5, 5)
    shade.addColorStop(0, light)
    shade.addColorStop(0.45, body)
    shade.addColorStop(1, dark)
    c.fillStyle = shade
    c.beginPath()
    for (const [x, y] of rim) c.lineTo(x, y)
    c.fill()
    // 折面。
    c.fillStyle = dark + '80'
    c.beginPath()
    c.moveTo(3.1, 2.9)
    c.lineTo(...rim[0])
    c.lineTo(...rim[1])
    c.fill()
  })
}
export const iceChips = variants(5, i => shard('#eefaffee', '#8fb9cfd8', '#3c637de0', i + 1, 0.55))
export const rubbleChips = variants(5, i => shard('#b7a992', '#75695e', '#2f2a2a', i + 30, 0.8))

export function grain(c: Pen, sprites: readonly Sprite[], i: number, x: number, y: number, size: number, angle = 0) {
  const sprite = sprites[Math.abs(Math.floor(i)) % sprites.length]
  if (!angle) {
    c.drawImage(sprite, x - size / 2, y - size / 2, size, size)
    return
  }
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.drawImage(sprite, -size / 2, -size / 2, size, size)
  c.restore()
}
export const puff = (c: Pen, i: number, x: number, y: number, size: number) => grain(c, dustPuffs, i, x, y, size)

// 火舌：底宽顶尖，外焰橙红，内焰亮黄，边缘透明。
const tongues = variants(3, i =>
  texture(10, 16, c => {
    const flame = (w: number, h: number, stops: readonly [number, string][]) => {
      const glow = c.createLinearGradient(0, 15.5, 0, 15.5 - h)
      for (const [at, color] of stops) glow.addColorStop(at, color)
      c.fillStyle = glow
      const tip = 5 + (noise(i + 50) - 0.5) * 4
      c.beginPath()
      c.moveTo(5, 15.5)
      c.bezierCurveTo(5 - w, 15, 5 - w, 15.5 - h * 0.5, tip, 15.5 - h)
      c.bezierCurveTo(5 + w * 0.5, 15.5 - h * 0.6, 5 + w * 1.1, 15, 5, 15.5)
      c.fill()
    }
    for (let k = 0; k < 5; k++) flame(4.4 - k * 0.45, 15 - k * 1.3, [[0, '#ff7a1c18'], [0.35, '#ff641640'], [1, '#e02a0800']])
    for (let k = 0; k < 3; k++) flame(2.3 - k * 0.4, 9 - k * 1.4, [[0, '#ffe9a830'], [0.4, '#ffc24a80'], [1, '#ff8a2000']])
  }),
)
// 原点为火根，t 为模拟时间，r 为火焰半径。
export function flames(c: Pen, t: number, r: number) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  const opacity = c.globalAlpha
  for (let i = 0; i < 5; i++) {
    const beat = 0.5 + 0.5 * Math.sin(t * (9 + i * 1.7) + i * 2.1)
    const h = r * (1.5 + beat * 1.1) * (i % 2 ? 0.75 : 1)
    const w = r * (1.05 + 0.25 * Math.sin(t * 7 + i))
    c.globalAlpha = opacity * (0.55 + 0.4 * beat)
    c.save()
    c.translate((i - 2) * r * 0.3, r * 0.35)
    c.rotate(Math.sin(t * 5 + i * 1.9) * 0.16)
    c.drawImage(tongues[i % tongues.length], -w / 2, -h, w, h)
    c.restore()
  }
  c.restore()
}

// 喷射火舌的一团火。
const [fireball] = variants(1, () =>
  texture(16, 16, c => {
    const heat = c.createRadialGradient(8, 8, 0, 8, 8, 8)
    heat.addColorStop(0, '#fff0b4d8')
    heat.addColorStop(0.3, '#ffae3aa8')
    heat.addColorStop(0.65, '#f2561650')
    heat.addColorStop(1, '#c0240000')
    c.fillStyle = heat
    c.fillRect(0, 0, 16, 16)
  }),
)
// 从原点沿 x 轴正向喷出的火舌，喷火兵和第六关的火焰机关共用。
// swell 为火团离开喷口后增大的尺寸，fade 越大，火舌越到末端才变淡。
export function flameJet(c: Pen, time: number, length: number, swell = 17, fade = 1.6) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  // 火舌越长火团越多，疏密和喷火兵的一致，流速放慢一些。
  const count = Math.round(26 * Math.max(1, length / 90))
  const flow = 2.6 * Math.min(1, Math.sqrt(90 / length))
  for (let i = 0; i < count; i++) {
    const t = (time * flow + i / count) % 1
    const grown = Math.min(1, (t * length) / Math.min(90, length))
    const size = 7 + grown * swell
    c.globalAlpha = Math.min(1, (1 - t) * fade) * 0.8
    c.drawImage(fireball, t * length - size / 2, Math.sin(i * 2.4 + time * 9) * grown * 4 - size / 2, size, size)
  }
  c.restore()
}

// 酸液团：不规则的黏液，边缘半透明，内部有浑浊的絮状物和气泡。
const lumps = variants(3, i =>
  texture(16, 16, c => {
    const outline = (r: number) => {
      c.beginPath()
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * Math.PI * 2
        const d = r * (1 + 0.13 * Math.sin(a * 2 + i * 2) + 0.09 * Math.sin(a * 3 + i * 1.3 + 1) + 0.05 * Math.sin(a * 5 + i))
        c.lineTo(8 + Math.cos(a) * d, 8 + Math.sin(a) * d)
      }
      c.closePath()
    }
    const halo = c.createRadialGradient(8, 8, 3, 8, 8, 8)
    halo.addColorStop(0, '#b6e03c66')
    halo.addColorStop(1, '#8ac01c00')
    c.fillStyle = halo
    c.fillRect(0, 0, 16, 16)
    const body = c.createRadialGradient(6.8, 6.4, 0.4, 8, 8.2, 5.4)
    body.addColorStop(0, '#dff08a')
    body.addColorStop(0.3, '#a9c93a')
    body.addColorStop(0.68, '#66851e')
    body.addColorStop(1, '#2e3f10d0')
    c.fillStyle = body
    outline(4.5)
    c.fill()
    c.save()
    outline(4.3)
    c.clip()
    for (let k = 0; k < 16; k++) {
      const x = 4 + noise(i * 40 + k) * 8
      const y = 4 + noise(i * 40 + k + 17) * 8
      const r = 0.5 + noise(i * 40 + k + 31) * 1.3
      const clot = c.createRadialGradient(x, y, 0, x, y, r)
      const color = k % 3 ? '#33470f' : '#e6f29a'
      clot.addColorStop(0, color + '8c')
      clot.addColorStop(1, color + '00')
      c.fillStyle = clot
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    c.restore()
    // 湿润的弧形反光，不用圆点高光。
    c.strokeStyle = '#f6ffd880'
    c.lineWidth = 0.45
    c.lineCap = 'round'
    c.beginPath()
    c.arc(8, 8, 3.2, 3.6, 4.5)
    c.stroke()
  }),
)
export function slime(c: Pen, i: number, x: number, y: number, size: number, angle: number, stretch = 1) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(stretch, 1 / stretch)
  c.drawImage(lumps[i % lumps.length], -size / 2, -size / 2, size, size)
  c.restore()
}

// 核心外的热光。用滤色叠加，保留底图的裂纹和机件，亮度随 time 起伏。white 为炽白的内芯，用于枪口和余烬；核心受击用 machines.ts 的 coreFlash。
export function heatGlow(c: Pen, x: number, y: number, r: number, time: number, white: boolean, power: number) {
  if (power <= 0) return
  const size = r * (1 + Math.sin(time * 7) * 0.08) + (white ? 4 : 0)
  const light = c.createRadialGradient(x, y, 0, x, y, size)
  light.addColorStop(0, white ? '#fff6dcf0' : '#ff9a4a8c')
  light.addColorStop(0.34, white ? '#ffb070c0' : '#ff4a1c70')
  light.addColorStop(0.62, '#ff301030')
  light.addColorStop(1, '#ff200000')
  c.save()
  c.globalCompositeOperation = 'screen'
  c.globalAlpha *= power * (0.9 + Math.sin(time * 7) * 0.1)
  c.fillStyle = light
  c.fillRect(x - size, y - size, size * 2, size * 2)
  c.restore()
}
