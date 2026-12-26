import { H, W, clamp01, groundY, scale } from '../../game/constants'
import { fortSink } from '../../game/geometry'
import { BRIDGE, SOLID, toPlatforms, type Platform } from '../../game/layout'
import { beastSpec, type BossGun } from '../../game/units'
import { drawWaders } from '../../render/actors'
import { box, cut, deepen, glare, load, oval, pave, picture, seamless, struck, texture, tint, type Pen } from '../../render/art'
import { drawWater } from '../../render/effects'
import { grain, heatGlow, iceChips, snowflakes } from '../../render/grains'
import { coreFlash } from '../../render/machines'
import { mesas, riverbanks } from '../../render/outcrop'
import { drawPlatform } from '../../render/props'
import { drawGlare, drawGunDamage, hitGlow, plume } from '../../render/sites'
import { blizzard, cave, gate, ice, icicleShake, lakes, tundraLayout } from './layout'
import {
  barrelAngle,
  barrelReach,
  burstTime,
  chargeTime,
  coreRadius,
  machineGun,
  mainPivot,
  mortarTime,
  mortarY,
  near,
  shutter,
  stalled,
  type Mammoth,
} from './mammoth'
import { icicleTip, type Icicle, type TundraRun } from './run'

const frost = picture(new URL('../../../assets/scenery/permafrost.webp', import.meta.url), 1536)
const cavernSheet = picture(new URL('../../../assets/scenery/cavern.webp', import.meta.url), 1536)
const snowscape = picture(new URL('../../../assets/scenery/tundra.webp', import.meta.url))
const outpost = picture(new URL('../../../assets/scenery/outpost.webp', import.meta.url), 1254)
const armour = picture(new URL('../../../assets/actors/mammoth.webp', import.meta.url), 1536)
const shaft = picture(new URL('../../../assets/scenery/shaft.webp', import.meta.url), 1024)
const pack = picture(new URL('../../../assets/actors/beast.webp', import.meta.url), 1536)

// 雪原摆件：原图裁切框、显示宽度和明暗。
const props = {
  cabin: [4, 80, 444, 350, 112, 0.7],
  mast: [540, 4, 184, 432, 58, 0.7],
  gate: [804, 128, 448, 296, 196, 0.8],
  snowcat: [16, 540, 404, 248, 84, 0.86],
  bunker: [436, 504, 384, 284, 88, 0.8],
  fence: [832, 508, 396, 280, 74, 0.8],
  blocks: [12, 912, 424, 254, 66, 0.62],
  icicle: [552, 828, 148, 394, 15.4, 1],
  mound: [818, 1036, 424, 126, 52, 1],
} as const
type Prop = keyof typeof props
const tiles = {} as Record<Prop, HTMLCanvasElement>
let struckIcicle: HTMLCanvasElement
let rootedIcicle: HTMLCanvasElement
const heightOf = (name: Prop) => (props[name][4] * props[name][3]) / props[name][2]

// 左端、着地高度，先画的在后面。
const scene: readonly (readonly [Prop, x: number, bottom: number])[] = [
  ['mast', 130, 215],
  ['cabin', 200, 215],
  ['blocks', 420, 215],
  ['snowcat', 590, 215],
  ['fence', 740, 215],
  ['blocks', 965, 186],
  ['blocks', 1300, 215],
  ['mast', 1190, 215],
  ['cabin', 1682, 215],
  ['blocks', 2160, 215],
  ['blocks', 2430, 182],
  ['blocks', 2690, 215],
  ['snowcat', 2850, 215],
  ['bunker', 3020, 180],
  ['mast', 3190, 215],
  ['fence', 3270, 215],
  ['cabin', 3390, 215],
  ['fence', 3530, 215],
  ['bunker', 3690, 180],
  ['snowcat', 3840, 215],
  ['mast', 3990, 215],
  ['blocks', 4090, 215],
  ['fence', 4240, 184],
  ['bunker', 4500, 215],
  ['mast', 4680, 215],
  ['cabin', 4760, 215],
  ['fence', 4900, 215],
  ['fence', 4974, 215],
  ['bunker', 5110, 215],
  ['blocks', 5250, 215],
  ['mast', 5330, 215],
  ['gate', 5420, 215],
]

// 闸门门洞的轮廓，坐标以 gate 裁切框左上角为原点。
const opening = [[105.5, 287.5], [105.5, 107.5], [136, 76.5], [313.5, 76.5], [345.5, 108.5], [345.5, 287.5]] as const
const seam = 225.7
const gateScale = props.gate[4] / props.gate[2]
const traceOpening = (c: Pen) => {
  c.beginPath()
  for (const [x, y] of opening) c.lineTo(x * gateScale, y * gateScale)
  c.closePath()
}
// 门框、左右门板和门后的通道，同为 gate 的显示尺寸。
let gateFrame: HTMLCanvasElement
let gateLeaves: HTMLCanvasElement[]
let passage: HTMLCanvasElement
function prepareGate() {
  const width = props.gate[4]
  const height = heightOf('gate')
  gateFrame = texture(width, height, c => {
    c.drawImage(tiles.gate, 0, 0, width, height)
    c.globalCompositeOperation = 'destination-out'
    traceOpening(c)
    c.fill()
  })
  gateLeaves = [0, 1].map(side =>
    texture(width, height, c => {
      c.beginPath()
      c.rect(side ? seam * gateScale : 0, 0, side ? width : seam * gateScale, height)
      c.clip()
      traceOpening(c)
      c.clip()
      c.drawImage(tiles.gate, 0, 0, width, height)
    }),
  )
  // 升降井的井壁朝消失点逐层缩小，叠出纵深，越往里越暗。
  passage = texture(width, height, c => {
    c.imageSmoothingQuality = 'high'
    const x = seam * gateScale
    const y = gate.y - (groundY + 2 - height)
    for (let i = 0; i < 14; i++) {
      const size = 0.87 ** i
      c.save()
      c.translate(x, y)
      c.scale(size, size)
      c.translate(-x, -y)
      traceOpening(c)
      c.clip()
      cut(c, shaft, 40, 60 + (i % 3) * 290, 940, 830, 45, 32, 108, 95)
      box(c, 0, 0, width, height, `rgba(4,12,18,${Math.min(0.9, 0.12 + i * 0.075)})`)
      c.restore()
    }
    // 地面是一整块收向消失点的钢板，盖住各层井壁参差的底边。
    const sill = opening[0][1] * gateScale
    const [left, right] = [opening[0][0] * gateScale, opening[5][0] * gateScale]
    const lift = 9
    c.save()
    c.beginPath()
    c.moveTo(left, sill)
    c.lineTo(left, sill - lift)
    c.lineTo(x, y)
    c.lineTo(right, sill - lift)
    c.lineTo(right, sill)
    c.clip()
    const plate = c.createLinearGradient(0, y, 0, sill)
    plate.addColorStop(0, '#0b1a1f')
    plate.addColorStop(0.5, '#16252b')
    plate.addColorStop(1, '#2c3b41')
    c.fillStyle = plate
    c.fillRect(0, y, width, sill - y)
    for (let i = 1; i < 9; i++) {
      const size = 0.78 ** i
      box(c, 0, y + (sill - y) * size, width, 0.6 * size, `rgba(130,170,176,${0.4 * size})`)
    }
    c.strokeStyle = '#05090c90'
    c.lineWidth = 0.5
    for (const dx of [-30, -10, 10, 30]) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + dx, sill)
      c.stroke()
    }
    c.restore()
    const glow = c.createRadialGradient(x, y, 0, x, y, 34)
    glow.addColorStop(0, '#5fe0d058')
    glow.addColorStop(1, '#5fe0d000')
    c.fillStyle = glow
    c.fillRect(x - 34, y - 34, 68, 68)
  })
}
function drawGate(c: Pen, x: number, y: number, open: number) {
  const width = props.gate[4]
  const height = heightOf('gate')
  c.save()
  c.translate(x, y)
  c.save()
  traceOpening(c)
  c.clip()
  c.drawImage(passage, 0, 0, width, height)
  // 门板滑进两侧墙里，留一道边。
  for (const side of [0, 1]) c.drawImage(gateLeaves[side], (side ? 1 : -1) * open * 48, 0, width, height)
  c.restore()
  c.drawImage(gateFrame, 0, 0, width, height)
  c.restore()
}

let snowfield: HTMLCanvasElement
let hills: ReturnType<typeof mesas>
let banks: ReturnType<typeof riverbanks>
let cavern: HTMLCanvasElement
let snowcap: HTMLCanvasElement
let mouth: HTMLCanvasElement
let floes: HTMLCanvasElement[]
let glaze: HTMLCanvasElement[]
// 三块浮冰的裁切框，第二项对齐可站立的冰面。
const floeCuts = [
  [8, 898, 484, 90],
  [532, 896, 472, 100],
  [1050, 896, 482, 96],
] as const
const caveTile = 480
const paintCave = (c: Pen) => {
  c.imageSmoothingQuality = 'high'
  cut(c, cavernSheet, 0, 0, 1536, 648, 0, 0, 512, 216)
  box(c, 0, 0, 512, 216, '#0a142066')
}
// 洞口的轮廓：各高度相对洞口的横向偏移，大小起伏叠加成参差的岩壁。
const mouthEdge = (y: number) =>
  14 + y * 0.17 + Math.sin(y * 0.052 + 1) * 8 + Math.sin(y * 0.17) * 3.4 + Math.sin(y * 0.43 + 2) * 1.6 + Math.sin(y * 1.1) * 0.7
const mouthWidth = 90
// 洞口贴图靠里一侧的渐隐宽度，与洞壁叠接。
const mouthFade = 30
export async function prepareTundra() {
  await load(shaft, frost, cavernSheet, pack, snowscape, outpost, armour)
  for (const name of Object.keys(frames) as Frame[]) {
    const [x, y, w, h] = frames[name]
    const paint = (hit: boolean) =>
      texture(w * beastSize, h * beastSize, c => {
        c.imageSmoothingQuality = 'high'
        cut(c, pack, x, y, w, h, 0, 0, w * beastSize, h * beastSize)
        if (hit) tint(c, w * beastSize, h * beastSize, struck)
      })
    beastTiles[name] = [paint(false), paint(true)]
  }
  for (const name of Object.keys(props) as Prop[]) {
    const [x, y, w, h, width, light] = props[name]
    tiles[name] = texture(width, heightOf(name), c => {
      c.imageSmoothingQuality = 'high'
      cut(c, outpost, x, y, w, h, 0, 0, width, heightOf(name))
      if (light < 1) tint(c, width, heightOf(name), `rgba(12,26,46,${1 - light})`)
    })
  }
  prepareGate()
  struckIcicle = texture(props.icicle[4], heightOf('icicle'), c => {
    c.drawImage(tiles.icicle, 0, 0, props.icicle[4], heightOf('icicle'))
    tint(c, props.icicle[4], heightOf('icicle'), struck)
  })
  // 护盖取自炮塔侧面的旧钢板，合缝处加暗缝和受光的棱边。
  lid = texture(socket * 2, socketHeight * 2, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, armour, 1228, 126, 82, 74, 0, 0, socket * 2, socketHeight * 2)
    box(c, 0, 0, socket * 2, socketHeight * 2, '#15181c52')
    box(c, 0, socketHeight - 0.9, socket * 2, 0.5, '#0d0f1280')
    box(c, 0, socketHeight - 0.4, socket * 2, 0.8, '#050607')
    box(c, 0, socketHeight + 0.4, socket * 2, 0.3, '#c9c3b490')
  })
  // 还挂着的冰锥根部渐隐，像从洞顶岩石里长出来。
  rootedIcicle = texture(props.icicle[4], heightOf('icicle'), c => {
    c.drawImage(tiles.icicle, 0, 0, props.icicle[4], heightOf('icicle'))
    c.globalCompositeOperation = 'destination-out'
    const fade = c.createLinearGradient(0, 0, 0, 19)
    fade.addColorStop(0, '#000')
    fade.addColorStop(0.4, '#000c')
    fade.addColorStop(1, '#0000')
    c.fillStyle = fade
    c.fillRect(0, 0, props.icicle[4], 19)
  })
  for (const name of Object.keys(tankParts) as TankPart[]) {
    const [x, y, w, h, size] = tankParts[name]
    tankTiles[name] = texture(w * size, h * size, c => {
      c.imageSmoothingQuality = 'high'
      cut(c, armour, x, y, w, h, 0, 0, w * size, h * size)
    })
  }
  for (const name of ['barrel', 'gun'] as const) struckGuns[name] = glare(tankTiles[name])
  // 积雪冻土，原图底部已接近全黑。
  snowfield = seamless(248, 100, 28, c => {
    c.imageSmoothingQuality = 'high'
    box(c, 0, 8, 276, 92, '#05070b')
    cut(c, frost, 0, 90, 1536, 338, 0, 0, 276, 60.8)
    deepen(c, 276, 38, 62, 0.8, l => cut(l, frost, 0, 240, 1536, 188, 0, 0, 276, 62))
  })
  hills = mesas(toPlatforms(tundraLayout.terrain), (c, x, y, w) => pave(c, snowfield, x, y - 1.4, w, x, x + w))
  banks = riverbanks(toPlatforms(tundraLayout.terrain), lakes, 1.4, (c, x, y, w) => pave(c, snowfield, x, y, w, x, x + w))
  // 每段冰面单独预绘，两端渐隐到积雪里；连到关底的一端不收边。
  const sheet = seamless(206, 36, 24, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, frost, 0, 555, 1536, 236, 0, 0, 230, 35.3)
  })
  glaze = ice.map(([x, w], i) =>
    texture(w, 36, c => {
      c.imageSmoothingQuality = 'high'
      // 各段从素材的不同位置开始，裂纹不重样。
      for (let at = -((i * 67) % 206); at < w; at += 206) c.drawImage(sheet, at, 0, 206.2, 36)
      c.globalCompositeOperation = 'destination-out'
      for (const [from, to] of [[0, 9], x + w < tundraLayout.length ? [w, w - 9] : [0, 0]]) {
        if (from === to) continue
        const fade = c.createLinearGradient(from, 0, to, 0)
        fade.addColorStop(0, '#000')
        fade.addColorStop(1, '#0000')
        c.fillStyle = fade
        c.fillRect(Math.min(from, to), 0, 9, 36)
      }
    }),
  )
  floes = floeCuts.map(([x, y, w, h]) =>
    texture(74, (74 * h) / w, c => {
      c.imageSmoothingQuality = 'high'
      cut(c, frost, x, y, w, h, 0, 0, 74, (74 * h) / w)
    }),
  )
  // 钢架上的薄雪，下沿参差。
  snowcap = texture(120, 5, c => {
    c.imageSmoothingQuality = 'high'
    c.beginPath()
    c.moveTo(0, 1.2)
    for (let x = 0; x <= 120; x += 1.5) c.lineTo(x, 0.5 + Math.sin(x * 0.21) * 0.3 + Math.sin(x * 0.9) * 0.15)
    for (let x = 120; x >= 0; x -= 1.5) c.lineTo(x, 2.5 + Math.sin(x * 0.17 + 2) * 0.8 + Math.sin(x * 0.61) * 0.6 + Math.sin(x * 1.7) * 0.3)
    c.clip()
    cut(c, frost, 340, 98, 700, 30, 0, 0, 120, 5)
  })
  cavern = seamless(caveTile, 216, 32, paintCave)
  mouth = texture(mouthWidth, 216, c => {
    const edge = () => {
      c.beginPath()
      for (let y = -2; y <= 218; y += 1.5) c.lineTo(mouthEdge(y), y)
    }
    c.save()
    edge()
    c.lineTo(mouthWidth, 218)
    c.lineTo(mouthWidth, -2)
    c.clip()
    c.drawImage(cavern, 0, 0, caveTile, 216)
    // 洞口岩壁背光，往里渐亮。
    for (let y = 0; y < 216; y++) {
      const x = mouthEdge(y)
      const rim = c.createLinearGradient(x, 0, x + 30, 0)
      rim.addColorStop(0, '#05080ef0')
      rim.addColorStop(0.3, '#070c14c0')
      rim.addColorStop(1, '#070c1400')
      c.fillStyle = rim
      c.fillRect(x - 1, y, 32, 1.05)
    }
    edge()
    c.strokeStyle = '#9fbccd70'
    c.lineWidth = 1.1
    c.stroke()
    c.restore()
    c.globalCompositeOperation = 'destination-out'
    const fade = c.createLinearGradient(mouthWidth, 0, mouthWidth - mouthFade, 0)
    fade.addColorStop(0, '#000')
    fade.addColorStop(1, '#0000')
    c.fillStyle = fade
    c.fillRect(mouthWidth - mouthFade, 0, mouthFade, 216)
  })
}

export function tundraBackground(c: Pen, { cam, camEnd, time }: TundraRun) {
  const width = (H * snowscape.width) / snowscape.height
  // TODO: 远景走完一屏只移动约 18 像素，看后续是否补一层低矮冰脊中景（见 README「待补素材」）。
  c.drawImage(snowscape, (-(width - W) * cam) / camEnd, 0, width, H)
  snowfall(c, cam, time, 46, 0.55)
}
// 平时的飘雪。
function snowfall(c: Pen, cam: number, time: number, n: number, depth: number) {
  for (let i = 0; i < n; i++) {
    const x = (((i * 89 - cam * depth - time * (16 + (i % 7) * 4)) % W) + W) % W
    const y = (i * 71 + time * (22 + (i % 6) * 6)) % 240
    grain(c, snowflakes, i, x, y, 1.8 + ((i * 7) % 5) * 0.55)
  }
}

export function tundraScenery(c: Pen, g: TundraRun) {
  drawCave(c, g)
  for (const [name, x, bottom] of scene) {
    const width = props[name][4]
    if (x + width < g.cam || x > g.cam + W) continue
    if (name === 'gate' && g.gateOpen) drawGate(c, x, bottom - heightOf(name) + 2, g.gateOpen)
    else c.drawImage(tiles[name], x, bottom - heightOf(name) + 2, width, heightOf(name))
    // 天线顶端的警示灯。
    if (name === 'mast' && Math.sin(g.time * 3 + x) > 0) oval(c, x + 28, bottom - heightOf(name) + 9, 3.4, 3.4, '#ff8a3aa0')
  }
}
function drawCave(c: Pen, g: TundraRun) {
  const [from, to] = cave
  if (to < g.cam || from > g.cam + W) return
  // 洞壁和洞顶是同一张图，两端接参差的洞口。
  const inner = [from - 30 + mouthWidth - mouthFade, to + 30 - mouthWidth + mouthFade] as const
  pave(c, cavern, inner[0], 0, inner[1] - inner[0], Math.max(inner[0], g.cam), Math.min(inner[1], g.cam + W))
  c.drawImage(mouth, from - 30, 0, mouthWidth, 216)
  c.save()
  c.translate(to + 30, 0)
  c.scale(-1, 1)
  c.drawImage(mouth, 0, 0, mouthWidth, 216)
  c.restore()
}
export function tundraPlatform(c: Pen, p: Platform, g: TundraRun) {
  if (p.type === BRIDGE) {
    const image = floes[Math.floor(p.x / 72) % floes.length]
    c.drawImage(image, p.x - 1, p.y - 1.6, 74, (74 * image.height) / image.width)
    return
  }
  if (p.type !== SOLID) {
    drawPlatform(c, p.x, p.y, p.w, false, 'frosty')
    c.drawImage(snowcap, 0, 0, p.w * scale, snowcap.height, p.x, p.y - 1.4, p.w, 5)
    return
  }
  const left = Math.max(p.x, g.cam - 8)
  const right = Math.min(p.x + p.w, g.cam + W + 8)
  pave(c, snowfield, p.x, (hills.base(p) ?? p.y) - 1.4, p.w, left, right)
  ice.forEach(([x, w], i) => {
    if (x >= p.x && x < p.x + p.w && x < right && x + w > left) c.drawImage(glaze[i], x, p.y - 1, w, 36)
  })
}

export function tundraMachinery(c: Pen, g: TundraRun) {
  hills.draw(c, g.cam, W)
  banks.draw(c, g.cam, W)
  for (const i of g.icicles) if (i.x > g.cam - 20 && i.x < g.cam + W + 20) drawIcicle(c, i)
  for (const b of g.beasts) {
    if (b.life <= 0 || b.x < g.cam - 40 || b.x > g.cam + W + 40) continue
    if (b.state === 'hide' || b.state === 'rise') drawMound(c, b.x, b.y, b.state === 'rise' ? 1 - b.wait / beastSpec.rise : 0, g.time)
    else drawBeast(c, b)
  }
}
function drawIcicle(c: Pen, i: Icicle) {
  const tip = icicleTip(i)
  const shake = i.age >= 0 && i.age < icicleShake ? Math.sin(i.age * 70) * 0.9 : 0
  c.save()
  c.translate(i.x + shake, tip)
  c.drawImage(i.hit > 0 ? struckIcicle : i.age < icicleShake ? rootedIcicle : tiles.icicle, -props.icicle[4] / 2, -heightOf('icicle'), props.icicle[4], heightOf('icicle'))
  c.restore()
}

// ───── 冰原兽 ─────
// 图集裁切框，后两项是锚点横坐标和脚底高度。
const beastSize = 0.13
const frames = {
  coil: [20, 206, 470, 200, 255, 404],
  leap: [526, 122, 498, 272, 775, 404],
  skid: [1058, 122, 464, 284, 1290, 404],
  run0: [20, 652, 454, 256, 255, 906],
  run1: [526, 646, 472, 252, 765, 896],
  run2: [1032, 652, 496, 210, 1280, 868],
} as const
type Frame = keyof typeof frames
const beastTiles = {} as Record<Frame, [normal: HTMLCanvasElement, hit: HTMLCanvasElement]>
export function drawBeast(
  c: Pen,
  b: { x: number; y: number; face: number; state: string; travel: number; hit: number },
) {
  const name: Frame =
    b.state === 'dash' ? (['run0', 'run1', 'run2', 'run1'] as const)[Math.floor(b.travel * 0.36) % 4]
    : b.state === 'leap' ? 'leap' : b.state === 'skid' ? 'skid' : 'coil'
  const [x, y, w, h, pivot, foot] = frames[name]
  c.save()
  c.translate(b.x, b.y)
  if (b.state !== 'leap') oval(c, 0, 0, 24, 2, '#0a1c2c88')
  c.scale(b.face, 1)
  c.drawImage(beastTiles[name][b.hit > 0 ? 1 : 0], (x - pivot) * beastSize, (y - foot) * beastSize, w * beastSize, h * beastSize)
  c.restore()
}
// 藏身的雪堆，rise 为隆起进度。
function drawMound(c: Pen, x: number, y: number, rise: number, time: number) {
  const height = 11 + rise * 11
  const width = props.mound[4]
  c.save()
  c.translate(x + (rise ? Math.sin(time * 55) * 0.8 : 0), y)
  c.drawImage(tiles.mound, -width / 2, 1.5 - height, width, height)
  // 雪缝里透出的眼睛。
  if (rise > 0.35) for (const dx of [-3, 2]) oval(c, dx, -height * 0.45, 1.1, 0.8, '#ff8a2a')
  c.restore()
}

// ───── 猛犸 ─────
// 部件的裁切框和显示比例。车身左下角对齐车首下沿，主炮只取炮口到炮盾之间露出的一段。
const tankParts = {
  body: [16, 16, 1512, 662, 0.17],
  barrel: [20, 760, 690, 190, 0.16],
  gun: [920, 768, 332, 156, 0.13],
  wheel: [1284, 744, 232, 236, 0.108],
} as const
type TankPart = keyof typeof tankParts
const tankTiles = {} as Record<TankPart, HTMLCanvasElement>
const wheels = [345, 525, 705, 892, 1073, 1253].map(x => (x - 16) * 0.17)
function part(c: Pen, name: TankPart, x: number, y: number) {
  const [, , w, h, size] = tankParts[name]
  c.drawImage(tankTiles[name], x, y, w * size, h * size)
}
// 主炮和机枪受击时按自身轮廓提亮，随后淡出，并沿炮管后顿。
const struckGuns = {} as Record<'barrel' | 'gun', HTMLCanvasElement>
const jolt = 1.6
function drawGun(c: Pen, name: 'barrel' | 'gun', gun: BossGun, x: number, y: number) {
  const [, , w, h, size] = tankParts[name]
  const at = x + hitGlow(gun) * jolt
  part(c, name, at, y)
  drawGlare(c, gun, () => c.drawImage(struckGuns[name], at, y, w * size, h * size))
}
type TankState = Pick<TundraRun, 'guns' | 'flash' | 'time'> & { cannonFlash?: number; finale?: number }
export function drawMammoth(c: Pen, m: Mammoth, g: TankState) {
  c.save()
  c.translate(m.x, groundY)
  // 发动机怠速的轻微抖动，履带不动。
  const idle = g.finale ? 0 : Math.sin(g.time * 34) * 0.25
  box(c, 34, -2, 190, 3, '#07131599')
  part(c, 'body', 0, idle - 112)
  for (const x of wheels) {
    c.save()
    c.translate(x, -17.4)
    c.rotate(m.x / 12.5)
    part(c, 'wheel', -12.5, -12.7)
    c.restore()
  }
  if (!g.finale) drawCore(c, shutter(m), g)
  if (g.guns[1].life > 0) drawGun(c, 'gun', g.guns[1], machineGun.x - 1, machineGun.y - 11)
  if (g.guns[0].life > 0) {
    c.save()
    c.translate(mainPivot.x, mainPivot.y + idle)
    // 原图炮口朝左，角度以向左为零。
    c.rotate(barrelAngle(m) - Math.PI)
    drawGun(c, 'barrel', g.guns[0], (g.cannonFlash ? 7 : 0) - barrelReach, -16.2)
    c.restore()
  }
  c.restore()
  drawGunDamage(c, g.guns[0], g.time, [m.x + mainPivot.x - 12, groundY + mainPivot.y], [m.x + mainPivot.x - 2, groundY + mainPivot.y])
  drawGunDamage(c, g.guns[1], g.time, [m.x + machineGun.x + 26, groundY + machineGun.y], [m.x + machineGun.x + 28, groundY + machineGun.y])
}
// 核心插座内圈的半宽和半高，中心按原图量得，与判定用的 core 相差不到 1 像素。
const socket = 8.8
const socketHeight = 7.9
const socketAt = { x: 52.6, y: -49.4 }
let lid: HTMLCanvasElement
// 核心与护盖，在炮管之前画，主炮压低时会挡住它。护盖合拢时没有光。
function drawCore(c: Pen, open: number, g: Pick<TankState, 'flash' | 'time'>) {
  const { x, y } = socketAt
  // 插座里的机件由原图画出，这里只加炽热的内芯和光晕。
  heatGlow(c, x, y, socket * 1.3, g.time * 1.6, false, open)
  heatGlow(c, x, y, socket * 0.62, g.time * 1.6, true, open * 0.62)
  heatGlow(c, x, y, coreRadius * 1.35, g.time, false, open)
  if (g.flash > 0) coreFlash(c, x, y, 15)
  if (open === 1) return
  // 两瓣装甲上下滑开，裁在插座内圈，外圈铆接环始终露在外面。
  const gap = open * socketHeight
  c.save()
  c.translate(x, y)
  c.beginPath()
  c.ellipse(0, 0, socket, socketHeight, 0, 0, Math.PI * 2)
  c.clip()
  const w = socket * 2 * scale
  const h = socketHeight * scale
  c.drawImage(lid, 0, 0, w, h, -socket, -socketHeight - gap, socket * 2, socketHeight)
  c.drawImage(lid, 0, h, w, h, -socket, gap, socket * 2, socketHeight)
  // 内圈投在盖面上的阴影，让护盖陷在插座里。
  const shade = c.createRadialGradient(0.8, 1.2, socket * 0.5, 0, 0, socket)
  shade.addColorStop(0, '#0a0c0e00')
  shade.addColorStop(0.65, '#0a0c0e40')
  shade.addColorStop(1, '#07090be0')
  c.fillStyle = shade
  c.fillRect(-socket, -socketHeight, socket * 2, socketHeight * 2)
  c.restore()
}
export function tundraBoss(c: Pen, g: TundraRun) {
  if (g.cam + W < g.tank.x - 90) return
  c.save()
  // 击毁后压碎冰面下沉，地面以下裁掉。
  c.beginPath()
  c.rect(g.cam, 0, W, groundY)
  c.clip()
  c.translate(0, 96 * fortSink(g.finale))
  drawMammoth(c, g.tank, g)
  c.restore()
  if (stalled(g.tank)) plume(c, g.tank.x + 220, groundY - 58, g.time, 20)
}

// ───── 暴雪 ─────
// 雪幕画在小画布上，在每名玩家周围挖出看得清的范围。
const curtain = document.createElement('canvas')
curtain.width = W / 2
curtain.height = H / 2
const drape = curtain.getContext('2d')!
export function tundraVeil(c: Pen, g: TundraRun) {
  const { snow } = g
  if (snow > 0) {
    drape.setTransform(0.5, 0, 0, 0.5, 0, 0)
    drape.globalCompositeOperation = 'source-over'
    drape.clearRect(0, 0, W, H)
    box(drape, 0, 0, W, H, `rgba(206,224,238,${0.82 * snow})`)
    drape.globalCompositeOperation = 'destination-out'
    for (const p of g.players) {
      if (p.lives <= 0) continue
      const x = p.x - g.cam
      const y = p.y - 20
      const hole = drape.createRadialGradient(x, y, blizzard.sight * 0.5, x, y, blizzard.sight * 1.05)
      hole.addColorStop(0, 'rgba(0,0,0,0.92)')
      hole.addColorStop(1, 'rgba(0,0,0,0)')
      drape.fillStyle = hole
      drape.fillRect(0, 0, W, H)
    }
    c.drawImage(curtain, g.cam, 0, W, H)
  }
  // 横飞的雪粒，预警时先稀疏出现。
  const early = g.storm > blizzard.calm && g.storm < blizzard.calm + blizzard.warn ? 0.35 : 0
  const force = Math.max(snow, early)
  if (!force) return
  c.save()
  c.globalAlpha = 0.75 * force
  for (let i = 0; i < 110 * force; i++) {
    const x = (((i * 97 - g.time * (260 + (i % 5) * 60)) % (W + 40)) + W + 40) % (W + 40)
    const y = (i * 53 + g.time * (60 + (i % 4) * 18)) % H
    c.drawImage(snowflakes[i % snowflakes.length], g.cam + x - 20, y, 9 + (i % 4) * 4, 1.6 + (i % 3) * 0.5)
  }
  c.restore()
}

// 预警和炮弹画在雪幕之上，暴雪中也看得清。
export function tundraForeground(c: Pen, g: TundraRun) {
  for (const [x, w] of lakes) if (x + w > g.cam && x < g.cam + W) drawWater(c, x, w, g.time)
  drawWaders(c, g)
  banks.submerged(c, g.cam, W)
  if (g.finale) return
  if (!g.inFort) return
  const m = g.tank
  if (m.move === 'burst' && m.age < burstTime.warn && g.guns[1].life > 0 && Math.floor(g.time * 14) % 2)
    oval(c, m.x + machineGun.x, groundY + machineGun.y, 3.4, 3.4, '#ff3a22')
  if (m.move === 'charge' && m.age < chargeTime.rev + chargeTime.run) drawHeadlights(c, m.x, m.age, g.time)
  for (const s of g.shells) shell(c, s.x, s.y, Math.atan2(s.vy, s.vx), true)
  for (const s of g.mortars) {
    c.save()
    c.globalAlpha = Math.min(1, s.age / 0.3)
    // 悬停时轻微晃动，临落下前抖得更快。
    const sway = s.age < mortarTime.hover ? Math.sin(s.age * (s.age > mortarTime.hover - 0.4 ? 60 : 5)) * 0.8 : 0
    shell(c, s.x + sway, mortarY(s), Math.PI / 2, false)
    c.restore()
  }
}
// 冲撞预警：车灯照亮整条冲撞路线，光照到 near 为止，路面积雪被发动机震得跳起。
function drawHeadlights(c: Pen, x: number, age: number, time: number) {
  const end = near - 10
  const reach = x - end
  const power = clamp01(age / 0.18) * (age < 0.4 ? 0.7 + 0.3 * Math.sign(Math.sin(age * 42)) : 0.92 + 0.08 * Math.sin(time * 31))
  c.save()
  c.globalCompositeOperation = 'lighter'
  const beam = c.createLinearGradient(x, 0, end, 0)
  beam.addColorStop(0, '#ffe7b0c0')
  beam.addColorStop(0.5, '#ffca7860')
  beam.addColorStop(1, '#ffb45c00')
  c.fillStyle = beam
  // 由宽到窄叠几层，光束边缘才柔和。
  for (let i = 0; i < 4; i++) {
    c.globalAlpha = power * 0.26
    c.beginPath()
    c.moveTo(x + 6, groundY - 36 + i)
    c.lineTo(x + 6, groundY - 29 - i)
    c.lineTo(end, groundY)
    c.lineTo(end, groundY - 62 + i * 9)
    c.fill()
  }
  const lit = c.createLinearGradient(x, 0, end, 0)
  lit.addColorStop(0, '#ffe2a800')
  lit.addColorStop(0.12, '#ffd08a90')
  lit.addColorStop(0.75, '#ffb45c58')
  lit.addColorStop(1, '#ffb45c00')
  c.fillStyle = lit
  for (let i = 0; i < 4; i++) {
    c.globalAlpha = power * 0.3
    c.fillRect(end, groundY - 1 + i * 0.4, reach, 9 - i * 2.2)
  }
  c.restore()
  heatGlow(c, x + 3, groundY - 32, 15, time, true, power)
  const shake = Math.min(1, age / chargeTime.rev)
  for (let i = 0; i < reach / 7; i++) {
    const hop = Math.abs(Math.sin(time * (13 + (i % 4) * 3) + i * 2.3)) * (1 + 7 * shake)
    grain(c, i % 3 ? snowflakes : iceChips, i, end + ((i * 61.8) % reach), groundY - hop, 1.8 + (i % 4) * 0.8, i)
  }
}
// hot 为主炮刚射出的炮弹，后方带灼热气团；迫击炮弹只有弹体。
function shell(c: Pen, x: number, y: number, angle: number, hot: boolean) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  if (hot) {
    const heat = c.createRadialGradient(-2, 0, 0, -2, 0, 11)
    heat.addColorStop(0, '#ff7a30d0')
    heat.addColorStop(0.45, '#ff481860')
    heat.addColorStop(1, '#ff300000')
    c.fillStyle = heat
    c.fillRect(-13, -11, 22, 22)
  }
  const steel = c.createLinearGradient(0, -3, 0, 3)
  steel.addColorStop(0, '#6d6a66')
  steel.addColorStop(0.3, '#c9bfae')
  steel.addColorStop(0.55, '#5c5550')
  steel.addColorStop(1, '#1d1a1a')
  c.fillStyle = steel
  c.beginPath()
  c.moveTo(-6, -2.8)
  c.lineTo(1.5, -2.8)
  c.quadraticCurveTo(6, -2.2, 8.5, 0)
  c.quadraticCurveTo(6, 2.2, 1.5, 2.8)
  c.lineTo(-6, 2.8)
  c.fill()
  box(c, -4.4, -2.9, 1.3, 5.8, '#a5622ecc')
  box(c, -6.4, -2.4, 0.9, 4.8, '#ffb25c')
  c.restore()
}

export function tundraDebrief(c: Pen, motion: number) {
  // 残骸上的两处余火。
  plume(c, 92, 84, motion, 26)
  plume(c, 44, 134, motion, 16)
  snowfall(c, 0, motion, 40, 0)
}
