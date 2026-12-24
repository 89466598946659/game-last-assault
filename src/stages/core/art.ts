import { H, W, clamp01, groundY, scale, smooth } from '../../game/constants'
import type { Platform } from '../../game/layout'
import { box, cut, oval, pave, picture, seamless, struck, texture, tint, type Pen } from '../../render/art'
import { heatGlow } from '../../render/grains'
import { drawTransport } from '../../render/props'
import { plume } from '../../render/sites'
import { drawLarva } from '../lab/art'
import {
  bites, coreSpot, eyeSpot, faces, gumDepth, jawLeft, jawTip, spurLength, teethCount, toothWidth, type Cage,
} from './cage'
import {
  cageX, exitCamY, exitY, flows, metalEnd, pits, routeEnd, ropeEnd, ropeX, spines, valveWidth, valves,
} from './layout'
import { flowTime, spineHeight, spineReach, springStretch, valveOpen, type Pulse } from './pulse'
import type { CoreRun, Husk, Phage } from './run'

const chamber = picture(new URL('../../../assets/scenery/core.webp', import.meta.url), 1983)
const gullet = picture(new URL('../../../assets/scenery/gullet.webp', import.meta.url), 1024)
const tissue = picture(new URL('../../../assets/scenery/tissue.webp', import.meta.url), 1536)
const fleshwall = picture(new URL('../../../assets/scenery/fleshwall.webp', import.meta.url), 1024)
const corridor = picture(new URL('../../../assets/scenery/lab.webp', import.meta.url), 1983)
const cells = picture(new URL('../../../assets/actors/cells.webp', import.meta.url), 1536)
const organs = picture(new URL('../../../assets/actors/eve.webp', import.meta.url), 1536)
const visage = picture(new URL('../../../assets/actors/eve-face.webp', import.meta.url), 1024)

type Crop = readonly [x: number, y: number, w: number, h: number, width: number]
// 原图裁切框和显示宽度。
const parts = {
  drum: [32, 428, 452, 188, 72], pad: [532, 424, 328, 160, 62], bones: [916, 352, 296, 260, 46],
  rubble: [1280, 404, 180, 164, 28], shelf: [32, 776, 560, 96, 112], film: [636, 728, 596, 164, 250], tuft: [1304, 684, 148, 272, 18],
} as const satisfies Record<string, Crop>
const beasts = {
  rest: [52, 72, 396, 368, 36], tense: [564, 116, 280, 296, 27], lunge: [920, 112, 568, 300, 52],
  aim: [16, 556, 528, 400, 45], sink: [592, 580, 436, 372, 37], cocoon: [1108, 564, 376, 388, 31],
} as const satisfies Record<string, Crop>
const pieces = {
  shut: [20, 16, 344, 344, 37], half: [404, 16, 344, 344, 37], open: [788, 16, 344, 344, 37], blind: [1172, 16, 344, 344, 37],
  gum: [16, 412, 1504, 192, 408], fang: [24, 632, 184, 364, 21], tusk: [264, 632, 156, 356, 18],
  spur: [456, 688, 748, 232, 134], node: [1248, 680, 264, 248, 17],
} as const satisfies Record<string, Crop>
type Name = keyof typeof parts | keyof typeof beasts | keyof typeof pieces
const tiles = {} as Record<Name, { image: HTMLCanvasElement; hit: HTMLCanvasElement; w: number; h: number }>

let backdrop: HTMLCanvasElement
let embers: HTMLCanvasElement
let throat: HTMLCanvasElement
let soil: HTMLCanvasElement
let depths: HTMLCanvasElement
let steel: HTMLCanvasElement
let door: HTMLCanvasElement
let wall: HTMLCanvasElement
let face: HTMLCanvasElement
const backWidth = 641
const throatHeight = 690
const soilWidth = 330
const soilHeight = 40
const steelWidth = 420
const doorWidth = 40
const doorHeight = 250
const wallWidth = 94
const wallHeight = 284
const faceSize = 224

export async function prepareCore() {
  await Promise.all([chamber, gullet, tissue, fleshwall, corridor, cells, organs, visage].map(image => image.decode()))
  const load = (sheet: HTMLImageElement, list: Record<string, Crop>) => {
    for (const [name, [x, y, w, h, width]] of Object.entries(list)) {
      const height = (width * h) / w
      const paint = (hit: boolean) =>
        texture(width, height, c => {
          c.imageSmoothingQuality = 'high'
          cut(c, sheet, x, y, w, h, 0, 0, width, height)
          if (hit) tint(c, width, height, struck)
        })
      tiles[name as Name] = { image: paint(false), hit: paint(true), w: width, h: height }
    }
  }
  load(tissue, parts)
  load(cells, beasts)
  load(organs, pieces)
  backdrop = seamless(backWidth, H, 34, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, chamber, 0, 0, 1983, 793, 0, 0, backWidth + 34, H)
    box(c, 0, 0, backWidth + 34, H, '#06020a30')
  })
  // 只留下远景里的琥珀色血管，心跳时叠加提亮。
  embers = texture(backWidth, H, c => {
    c.drawImage(backdrop, 0, 0, backWidth, H)
    const { width, height } = c.canvas
    const pixels = c.getImageData(0, 0, width, height)
    const d = pixels.data
    for (let i = 0; i < d.length; i += 4) {
      const warm = clamp01((d[i] - d[i + 2] - 42) / 70)
      d[i] = 255
      d[i + 1] = 138
      d[i + 2] = 48
      d[i + 3] = 235 * warm
    }
    c.putImageData(pixels, 0, 0)
  })
  // 井壁上下循环：多出的一段渐隐叠在开头。
  throat = texture(W, throatHeight, c => {
    c.imageSmoothingQuality = 'high'
    c.drawImage(gullet, 0, 0, W, 720)
    const tail = texture(W, 30, t => {
      t.drawImage(gullet, 0, -throatHeight, W, 720)
      t.globalCompositeOperation = 'destination-in'
      const fade = t.createLinearGradient(0, 0, 0, 30)
      fade.addColorStop(0, '#000')
      fade.addColorStop(1, '#0000')
      t.fillStyle = fade
      t.fillRect(0, 0, W, 30)
    })
    c.drawImage(tail, 0, 0, W, 30)
    box(c, 0, 0, W, throatHeight, '#0602083c')
  })
  const strip = (c: Pen) => {
    c.imageSmoothingQuality = 'high'
    cut(c, tissue, 26, 104, 1484, 160, 0, 0, soilWidth + 18, soilHeight)
  }
  soil = seamless(soilWidth, soilHeight, 18, c => {
    strip(c)
    // 底边压暗，与下面的深层接上。
    const fade = c.createLinearGradient(0, soilHeight - 16, 0, soilHeight - 3)
    fade.addColorStop(0, '#0a030800')
    fade.addColorStop(1, '#0a0308e8')
    c.fillStyle = fade
    c.fillRect(0, 0, soilWidth + 18, soilHeight)
  })
  depths = seamless(soilWidth, soilHeight, 18, c => {
    strip(c)
    const fade = c.createLinearGradient(0, 0, 0, soilHeight)
    fade.addColorStop(0, '#0a0308e8')
    fade.addColorStop(0.4, '#0a0308b0')
    fade.addColorStop(1, '#0a0308e8')
    c.fillStyle = fade
    c.fillRect(0, 0, soilWidth + 18, soilHeight)
  })
  steel = seamless(steelWidth, 60, 20, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, corridor, 20, 604, 1620, 156, 0, 0, steelWidth + 20, 60)
  })
  door = texture(doorWidth, doorHeight, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, fleshwall, 128, 68, 228, 1420, 0, 0, doorWidth, doorHeight)
  })
  wall = texture(wallWidth, wallHeight, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, fleshwall, 444, 72, 468, 1412, 0, 0, wallWidth, wallHeight)
  })
  face = texture(faceSize, faceSize, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, visage, 0, 0, 1024, 1024, 0, 0, faceSize, faceSize)
    // 退到背景里，压暗后不抢前景。
    tint(c, faceSize, faceSize, '#12040c4a')
  })
}

function centered(c: Pen, name: Name, x: number, y: number, { angle = 0, sx = 1, sy = 1, hit = false } = {}) {
  const { image, hit: white, w, h } = tiles[name]
  c.save()
  c.translate(x, y)
  if (angle) c.rotate(angle)
  c.scale(sx, sy)
  c.drawImage(image, -w / 2, -h / 2, w, h)
  if (hit) {
    c.globalAlpha *= 0.5
    c.drawImage(white, -w / 2, -h / 2, w, h)
  }
  c.restore()
}
// 原点在底边中点，原图面朝左。
function stand(c: Pen, name: Name, x: number, y: number, face = -1, sx = 1, sy = 1) {
  const { image, w, h } = tiles[name]
  c.save()
  c.translate(x, y)
  c.scale(-face * sx, sy)
  c.drawImage(image, -w / 2, -h, w, h)
  c.restore()
}

// ───── 远景 ─────
export function coreBackground(c: Pen, g: CoreRun) {
  const rise = g.leg === 'escape' ? clamp01(-g.camY / 180) : 0
  if (rise < 1) {
    const shift = (g.cam * 0.5) % backWidth
    for (let x = -shift; x < W; x += backWidth) c.drawImage(backdrop, x, 0, backWidth, H)
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = 0.62 * g.pulse.glow
    for (let x = -shift; x < W; x += backWidth) c.drawImage(embers, x, 0, backWidth, H)
    c.restore()
  }
  if (rise) {
    c.save()
    c.globalAlpha = rise
    const offset = (((g.camY * 0.6) % throatHeight) + throatHeight) % throatHeight
    for (let y = -offset; y < H; y += throatHeight) c.drawImage(throat, 0, y, W, throatHeight)
    // 越接近井口，晨光越亮。
    const dawn = clamp01((g.camY / exitCamY - 0.45) / 0.55)
    if (dawn) {
      const light = c.createLinearGradient(0, 0, 0, H * 0.9)
      light.addColorStop(0, `rgba(255,206,150,${0.85 * dawn * dawn})`)
      light.addColorStop(0.4, `rgba(206,132,126,${0.42 * dawn * dawn})`)
      light.addColorStop(1, 'rgba(90,70,120,0)')
      c.fillStyle = light
      c.fillRect(0, 0, W, H)
    }
    c.restore()
  }
}
// 血管段的管壁和随心跳涌动的血细胞。
function drawFlow(c: Pen, g: CoreRun, [x, w, dir]: (typeof flows)[number]) {
  if (x > g.cam + W || x + w < g.cam) return
  const { since, count, tension } = g.pulse
  const travel = dir * 78 * (count + smooth(clamp01(since / flowTime)))
  const rush = 1 - clamp01(since / flowTime)
  c.save()
  c.beginPath()
  c.rect(x, 34, w, groundY - 34)
  c.clip()
  const tube = c.createLinearGradient(x, 0, x + w, 0)
  tube.addColorStop(0, '#7a101c00')
  tube.addColorStop(0.12, '#7a101c55')
  tube.addColorStop(0.88, '#7a101c55')
  tube.addColorStop(1, '#7a101c00')
  c.fillStyle = tube
  c.fillRect(x, 34, w, groundY - 34)
  for (let i = 0; i < 46; i++) {
    const at = (((i * 61.8 + travel * (0.8 + (i % 4) * 0.12)) % w) + w) % w
    const y = 48 + ((i * 37.7) % (groundY - 62)) + Math.sin(g.time * 1.4 + i) * 3
    const size = 2.2 + (i % 3) * 0.9
    c.globalAlpha = Math.min(1, Math.min(at, w - at) / 34) * (0.42 + 0.28 * rush + 0.2 * tension)
    oval(c, x + at, y, size * (1 + rush * 1.1), size * 0.72, '#8d1c28')
    oval(c, x + at, y, size * 0.55 * (1 + rush), size * 0.3, '#4c0a14')
  }
  c.restore()
}
export function coreScenery(c: Pen, g: CoreRun) {
  if (g.leg === 'cage' && g.phase === 2) drawVisage(c, g)
  if (g.leg === 'escape') drawShaft(c, g)
  if (g.leg !== 'route') return
  for (const flow of flows) drawFlow(c, g, flow)
  for (let i = Math.floor(g.cam / 190); i * 190 < g.cam + W + 20; i++) {
    const x = i * 190 + ((i * 67) % 90)
    if (x < 60) continue
    const { image, w, h } = tiles.tuft
    c.save()
    c.translate(x, 0)
    c.rotate(Math.sin(g.time * 0.9 + i) * 0.05)
    c.drawImage(image, -w / 2, -4, w, h * (1 + (i % 3) * 0.4))
    c.restore()
  }
  for (const h of g.husks) if (h.x > g.cam - 40 && h.x < g.cam + W + 40) drawHusk(c, h, g.pulse)
}

// 逃生井两侧的肉壁，刚离开牢笼时渐显。
function drawShaft(c: Pen, g: CoreRun) {
  c.save()
  c.globalAlpha = clamp01(-g.camY / 120)
  if (c.globalAlpha)
    for (const side of [-1, 1]) {
      c.save()
      c.translate(side < 0 ? cageX + 16 : cageX + W - 16, 0)
      c.scale(side, 1)
      const step = wallHeight - 6
      for (let i = Math.floor(g.camY / step); i * step < g.camY + H; i++) c.drawImage(wall, -8, i * step, wallWidth, wallHeight)
      c.restore()
    }
  c.restore()
}

// ───── 平台 ─────
export function corePlatform(c: Pen, p: Platform, g: Pick<CoreRun, 'cam' | 'springs' | 'swells' | 'pulse'>) {
  if (p.w === valveWidth) return
  if (g.springs.includes(p)) {
    drawSpring(c, p.x + p.w / 2, p.y, g.pulse)
    return
  }
  const swell = g.swells.find(s => s.deck === p)
  if (swell) {
    const { image, w, h } = tiles.drum
    const width = p.w * 1.12
    // 肉柱把鼓台顶起来。架在坑上的一直连到消化液里。
    const pit = pits.some(([x, w]) => p.x > x && p.x < x + w)
    const foot = pit ? H : swell.rest + 14
    if (pit || swell.rest - p.y > 1) {
      const stem = p.w * 0.56
      c.save()
      c.beginPath()
      c.rect(p.x, p.y + 6, p.w, foot - p.y - 6)
      c.clip()
      c.drawImage(door, p.x + (p.w - stem) / 2, p.y + 4, stem, doorHeight)
      c.restore()
    }
    c.drawImage(image, p.x + p.w / 2 - width / 2, p.y - 3 - g.pulse.tension * 1.5, width, ((width * h) / w) * (1 + g.pulse.tension * 0.08))
    return
  }
  if (p.type) {
    const { image, w, h } = tiles.shelf
    c.drawImage(image, p.x - 3, p.y - 3, p.w + 6, ((p.w + 6) * h) / w)
    return
  }
  // 两边多画一截，震屏时不露空。
  const wide = p.x === cageX ? p.w + 12 : p.w
  const left = Math.max(p.x, g.cam - 12)
  const right = Math.min(p.x + wide, g.cam + W + 12)
  pave(c, soil, p.x, p.y - 2, wide, left, right)
  pave(c, depths, p.x, p.y + soilHeight - 3, wide, left, right)
  if (p.x < metalEnd && left < metalEnd) {
    // 入口还是实验室的钢板，往里逐渐被血肉盖住。
    c.save()
    c.beginPath()
    c.moveTo(0, p.y - 1)
    c.lineTo(metalEnd - 40, p.y - 1)
    for (let i = 0; i < 9; i++) c.lineTo(metalEnd - 40 + Math.sin(i * 2.3) * 22 - i * 9, p.y + i * 8)
    c.lineTo(0, H)
    c.closePath()
    c.clip()
    pave(c, steel, 0, p.y - 1, metalEnd, left, Math.min(right, metalEnd))
    box(c, left, p.y - 1, metalEnd - left, 1, '#8d999e')
    c.restore()
  }
  // 坑壁压暗。
  for (const [from, to] of [[p.x, p.x + 9], [p.x + p.w, p.x + p.w - 9]]) {
    if (from <= 0 || from === cageX || from === cageX + W || from === routeEnd) continue
    const shade = c.createLinearGradient(from, 0, to, 0)
    shade.addColorStop(0, '#04020ab0')
    shade.addColorStop(1, '#04020a00')
    c.fillStyle = shade
    c.fillRect(Math.min(from, to), p.y, 9, H)
  }
}
export function drawSpring(c: Pen, x: number, top: number, pulse: Pulse) {
  const { image, w, h } = tiles.pad
  const stretch = 1 + springStretch(pulse) * 0.7
  heatGlow(c, x, top + 8, 26, 0, false, 0.35 + 0.65 * Math.max(pulse.tension, pulse.glow))
  c.drawImage(image, x - w / 2, top - 3 - (stretch - 1) * h * 0.6, w, h * stretch)
}

// ───── 机关 ─────
export function coreMachinery(c: Pen, g: CoreRun) {
  if (g.leg !== 'route') return
  const reach = spineReach(g.pulse.since)
  for (const [x, w] of spines) {
    if (x > g.cam + W || x + w < g.cam) continue
    drawSpines(c, x, w, reach, g.pulse.tension, g.time)
  }
  for (const x of valves) {
    if (x > g.cam + W + 20 || x < g.cam - 40) continue
    drawValve(c, x + valveWidth / 2, g.pulse, g.time)
  }
}
export function drawSpines(c: Pen, x: number, w: number, reach: number, tension: number, time: number) {
  const { image, h } = tiles.bones
  const show = Math.max(reach, 12 + tension * 3)
  c.save()
  c.beginPath()
  c.rect(x - 4, groundY - spineHeight - 8, w + 8, spineHeight + 9)
  c.clip()
  c.drawImage(image, x - 2 + Math.sin(time * 60) * tension * 0.8, groundY - show, w + 4, Math.max(h, spineHeight + 4))
  c.restore()
}
function drawValve(c: Pen, x: number, pulse: Pulse, time: number) {
  const open = valveOpen(pulse.since)
  const shiver = pulse.tension * Math.sin(time * 70) * 0.9
  const top = groundY - doorHeight
  const middle = 0.62
  const k = doorHeight * scale
  const width = doorWidth * (1 + pulse.tension * 0.06)
  // 上下两片分别缩进顶壁和地面。
  c.save()
  c.beginPath()
  c.rect(x - 30, 0, 60, groundY + 2)
  c.clip()
  c.drawImage(door, 0, 0, door.width, k * middle, x - width / 2 + shiver, top - open * 118, width, doorHeight * middle)
  c.drawImage(door, 0, k * middle, door.width, k * (1 - middle), x - width / 2 - shiver, top + doorHeight * middle + open * 92, width, doorHeight * (1 - middle))
  c.restore()
}

// ───── 敌人 ─────
export function drawPhage(c: Pen, a: Phage, pulse: Pulse, time: number) {
  const speed = Math.hypot(a.vx, a.vy)
  const hit = a.hit > 0
  if (speed > 60) {
    const angle = Math.atan2(a.vy, a.vx)
    centered(c, 'lunge', a.x, a.y, { angle: angle + Math.PI, sy: Math.abs(angle) > Math.PI / 2 ? 1 : -1, hit })
    return
  }
  const breath = Math.sin(time * 3 + a.y) * 0.04
  if (pulse.tension) centered(c, 'tense', a.x, a.y, { sx: 1 + pulse.tension * 0.08, sy: 1 - pulse.tension * 0.08, hit })
  else centered(c, 'rest', a.x, a.y + Math.sin(time * 2 + a.x) * 1.5, { sx: 1 + breath, sy: 1 - breath, hit })
}
export function drawHusk(c: Pen, h: Pick<Husk, 'x' | 'y' | 'face' | 'out' | 'up' | 'kick'>, pulse: Pulse) {
  const name = h.out > 0.75 ? 'aim' : h.out > 0.3 ? 'sink' : 'cocoon'
  const swell = !h.up && pulse.tension ? pulse.tension * 0.08 : 0
  // 身体大致在图的右侧，枪管伸向前方。
  const lead = name === 'aim' ? 6 : name === 'sink' ? 3 : 0
  stand(c, name, h.x + h.face * (lead - h.kick * 1.5), h.y + 18, h.face, 1 + swell, 1 + swell)
  if (h.kick > 0.4) {
    heatGlow(c, h.x + h.face * 28, h.y - 5, 9, 0, true, h.kick)
  }
}

export function coreUnits(c: Pen, g: CoreRun) {
  for (const a of g.phages) drawPhage(c, a, g.pulse, g.time)
  for (const l of g.larvae) drawLarva(c, l)
  if (g.leg === 'cage') drawCage(c, g)
  if (g.leg !== 'escape') return
  for (const m of g.membranes) if (m.life > 0 && m.y > g.camY - 40 && m.y < g.camY + H + 40) drawMembrane(c, m.y, m.hit > 0, g.time)
  for (const r of g.rubble)
    centered(c, 'rubble', r.x + (r.wait > 0 ? Math.sin(g.time * 80) * 1.4 : 0), r.y, { angle: r.spin })
  if (g.camY < exitCamY + H) drawExit(c, g)
}
function drawMembrane(c: Pen, y: number, hit: boolean, time: number) {
  for (const [x, side] of [[cageX + 120, 1], [cageX + 360, -1]] as const) centered(c, 'film', x, y + Math.sin(time * 3 + side) * 1.2, { sx: side * 1.02, sy: 0.72, hit })
}
function drawExit(c: Pen, g: CoreRun) {
  const y = exitY - 128 - g.lift
  // 冰层边缘的亮线。
  const beam = c.createLinearGradient(0, g.camY, 0, exitY + 30)
  beam.addColorStop(0, '#ffe2b04a')
  beam.addColorStop(1, '#ffe2b000')
  c.fillStyle = beam
  // 由宽到窄叠几层，边缘才柔和。
  c.save()
  c.globalAlpha = 0.24
  for (let i = 0; i < 6; i++) {
    const half = 100 - i * 13
    c.beginPath()
    c.moveTo(ropeX - half * 0.6, g.camY)
    c.lineTo(ropeX + half * 0.6, g.camY)
    c.lineTo(ropeX + half * 1.6, exitY + 30)
    c.lineTo(ropeX - half * 1.6, exitY + 30)
    c.fill()
  }
  c.restore()
  const sway = g.finale ? 0 : Math.sin(g.time * 1.6) * 3
  const end = ropeEnd - g.lift + (g.finale ? 62 : 0)
  c.strokeStyle = '#d9c69a'
  c.lineWidth = 1.1
  c.beginPath()
  c.moveTo(ropeX, y - 20)
  c.quadraticCurveTo(ropeX + sway, (y + end) / 2, ropeX + sway * 0.6, end)
  c.stroke()
  if (!g.finale) oval(c, ropeX + sway * 0.6, end, 2.2, 2.2, '#ffce6a')
  drawTransport(c, ropeX, y, g.time + g.finale)
}

// ───── 伊芙 ─────
type EyeLook = { open: number; blind?: boolean; hit?: boolean; size?: number; angle?: number }
export function drawEye(c: Pen, x: number, y: number, { open, blind = false, hit = false, size = 1, angle = 0 }: EyeLook) {
  const name = blind ? 'blind' : open > 0.7 ? 'open' : open > 0.2 ? 'half' : 'shut'
  centered(c, name, x, y, { sx: size, sy: size, angle, hit })
  if (!blind && open > 0.2) heatGlow(c, x, y, 22 * size, 0, false, open)
}
// 左右肉壁。edge 为内侧边缘，side 为 -1 左、1 右。
function drawWall(c: Pen, edge: number, side: number, pulse: Pulse, time: number) {
  const depth = side < 0 ? edge - cageX : cageX + W - edge
  const swell = pulse.tension * Math.sin(time * 50) * 0.8
  c.save()
  c.translate(edge + swell, groundY + 22)
  c.scale(side, 1)
  box(c, 60, -H, Math.max(0, depth - 40), H + 40, '#16050c')
  for (let x = Math.floor(depth / 58) * 58; x >= 0; x -= 58) {
    // 靠里的一层更暗。
    c.drawImage(wall, x - 8, -wallHeight + 14 + ((x / 58) % 2) * 12, wallWidth, wallHeight)
    if (x) box(c, x + 6, -H - 20, wallWidth, H + 60, '#0a03085c')
  }
  const lit = c.createLinearGradient(-8, 0, 34, 0)
  lit.addColorStop(0, '#ff7a3000')
  lit.addColorStop(0.3, '#ff7a3040')
  lit.addColorStop(1, '#ff7a3000')
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = pulse.glow
  c.fillStyle = lit
  c.fillRect(-8, -H, 42, H + 40)
  c.restore()
}
export type CageView = { cage: Cage; phase: number; pulse: Pulse; time: number; gaze: number; biting: boolean; shift: number; flash: number }
export function drawCage(c: Pen, g: CageView) {
  const { cage, phase, pulse, time } = g
  const { left, right } = faces(cage)
  if (phase === 1) drawJaw(c, g)
  if (phase === 2) {
    drawRoof(c, groundY - cage.roof, pulse)
    drawNerves(c, g)
  }
  drawWall(c, left, -1, pulse, time)
  drawWall(c, right, 1, pulse, time)
  if (phase) return
  if (cage.spur) {
    const { side, at } = cage.spur
    const y = groundY - at
    const edge = side < 0 ? left : right
    const reach = pulse.tension ? 6 + pulse.tension * 8 : cage.beats ? spurLength(pulse.since) : 0
    // 壁面先鼓起一块，再刺出骨刺。
    if (reach > 1) {
      const { image, w, h } = tiles.spur
      c.save()
      c.beginPath()
      if (side < 0) c.rect(edge - 6, y - 30, 200, 60)
      else c.rect(edge - 194, y - 30, 200, 60)
      c.clip()
      c.translate(edge - side * reach, y + (pulse.tension ? Math.sin(time * 70) * 0.8 : 0))
      c.scale(side, 1)
      c.drawImage(image, 0, -h / 2, w, h)
      c.restore()
      if (pulse.tension) heatGlow(c, edge, y, 26, 0, false, pulse.tension)
    }
  }
  for (const eye of cage.eyes) {
    const { x, y } = eyeSpot(cage, eye, phase)
    drawEye(c, x, y, { open: g.gaze, blind: eye.blind > 0, hit: eye.hit > 0 })
  }
}
// 顶部的肉层，下缘在 y。
function drawRoof(c: Pen, y: number, pulse: Pulse) {
  c.save()
  c.translate(0, y)
  c.scale(1, -1)
  pave(c, soil, cageX, -2, W, cageX, cageX + W)
  pave(c, depths, cageX, soilHeight - 2, W, cageX, cageX + W)
  box(c, cageX, soilHeight * 2 - 4, W, H, '#0d0308')
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = 0.5 * pulse.glow
  box(c, cageX, 0, W, 3, '#ff7a3060')
  c.restore()
}
function drawJaw(c: Pen, g: CageView) {
  const { cage, pulse, time } = g
  const biting = g.biting
  const tip = jawTip(cage, pulse.since, biting && !pulse.tension && bites(cage.beats), biting ? pulse.tension : 0)
  const y = groundY - tip
  const gum = y - gumDepth
  const shiver = biting && pulse.tension ? Math.sin(time * 80) * 1.2 : 0
  c.save()
  c.translate(shiver, 0)
  drawRoof(c, gum - 8, pulse)
  for (let i = 0; i < teethCount; i++) {
    if (!cage.teeth[i]) continue
    const x = jawLeft + i * toothWidth
    for (const [name, dx, flip] of [['fang', 0.26, 1], ['tusk', 0.74, -1]] as const) {
      const { image, h } = tiles[name]
      const long = h + (i * 7 + dx * 10) % 4 - 4
      c.save()
      c.translate(x + toothWidth * dx, y)
      c.scale(flip, 1)
      c.drawImage(image, -toothWidth * 0.27, -long, toothWidth * 0.54, long)
      c.restore()
    }
  }
  const { image, w, h } = tiles.gum
  c.drawImage(image, cageX + W / 2 - w / 2, gum - h * 0.72, w, h)
  // 打瞎眼睛崩掉的牙，牙床上留下伤口。
  for (const i of cage.lost) heatGlow(c, jawLeft + (i + 0.5) * toothWidth, gum + 6, 12, time, false, 0.6)
  for (const eye of cage.eyes) {
    const at = eyeSpot(cage, eye, 1)
    drawEye(c, at.x, at.y + cage.roof - tip, { open: g.gaze, blind: eye.blind > 0, hit: eye.hit > 0 })
  }
  c.restore()
}
export function drawVisage(c: Pen, g: CageView) {
  const { x, y } = coreSpot(g.cage, g.time)
  const show = 1 - clamp01((g.shift - 0.2) / 1.1)
  const size = faceSize * (0.8 + 0.2 * show) * (1 + 0.012 * g.pulse.glow)
  c.save()
  c.globalAlpha = show
  // 额头的空洞在原图约 (0.505, 0.262) 处，与核心对齐。
  c.drawImage(face, x - size * 0.505, y - size * 0.262, size, size)
  drawEye(c, x, y, { open: g.gaze, hit: g.flash > 0, size: 1.5 })
  c.restore()
}
// 神经束：先亮一拍半，临放电时变亮，第二响时放电。
function drawNerves(c: Pen, { cage, pulse, time }: CageView) {
  if (!cage.nerves.length) return
  const live = cage.live
  const { left, right } = faces(cage)
  const top = groundY - cage.roof
  const floor = groundY - cage.rise
  const power = live ? 1 : 0.45 + 0.08 * Math.sin(time * 9) + 0.45 * (cage.beats % 2 ? pulse.tension : 0)
  c.save()
  for (const n of cage.nerves) {
    const y = floor - n.at
    const ends = n.upright ? [[n.at, top], [n.at, floor]] : [[left, y], [right, y]]
    c.globalCompositeOperation = 'lighter'
    for (const [width, color] of live ? ([[9, '#ff7a2030'], [4, '#ffa040a0'], [1.6, '#fff6d8']] as const) : ([[3.2, '#ff8a3050'], [1, '#ffc070d0']] as const)) {
      c.globalAlpha = power
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      const steps = 16
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const jag = i && i < steps ? Math.sin(i * 12.9 + Math.floor(time * 30) * 7.1) * (live ? 3.2 : 1) : 0
        const px = ends[0][0] + (ends[1][0] - ends[0][0]) * t + (n.upright ? jag : 0)
        const py = ends[0][1] + (ends[1][1] - ends[0][1]) * t + (n.upright ? 0 : jag)
        if (i) c.lineTo(px, py)
        else c.moveTo(px, py)
      }
      c.stroke()
    }
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    for (const [x, at] of ends) centered(c, 'node', x, at, { sx: 0.8 + power * 0.4, sy: 0.8 + power * 0.4 })
  }
  c.restore()
}

// ───── 前景 ─────
function drawAcid(c: Pen, x: number, w: number, time: number) {
  const y = groundY + 18
  c.save()
  c.beginPath()
  c.rect(x, y - 6, w, H - y + 6)
  c.clip()
  c.beginPath()
  c.moveTo(x, H)
  for (let i = 0; i <= w; i += 4) c.lineTo(x + i, y + Math.sin((x + i) * 0.13 + time * 2) * 1 + Math.sin((x + i) * 0.31 - time * 3) * 0.5)
  c.lineTo(x + w, H)
  c.closePath()
  const body = c.createLinearGradient(0, y, 0, H)
  body.addColorStop(0, '#e09a34e0')
  body.addColorStop(0.15, '#8d4a16ec')
  body.addColorStop(1, '#2a0d08')
  c.fillStyle = body
  c.fill()
  // 液面的亮边。
  c.clip()
  c.strokeStyle = '#ffdc8ac0'
  c.lineWidth = 1.4
  c.beginPath()
  for (let i = -4; i <= w + 4; i += 4) c.lineTo(x + i, y + Math.sin((x + i) * 0.13 + time * 2) * 1 + Math.sin((x + i) * 0.31 - time * 3) * 0.5)
  c.stroke()
  for (let i = 0; i < w / 12; i++) {
    const t = (time * (0.3 + (i % 4) * 0.08) + i * 0.37) % 1
    c.globalAlpha = Math.sin(Math.PI * t) * 0.8
    c.strokeStyle = '#ffe9b0'
    c.lineWidth = 0.4
    c.beginPath()
    c.arc(x + ((i * 47) % w), y + 22 * (1 - t) + 2, 0.8 + (i % 3) * 0.5, 0, Math.PI * 2)
    c.stroke()
  }
  c.restore()
}
export function coreForeground(c: Pen, g: CoreRun) {
  if (g.leg === 'route') {
    for (const [x, w] of pits) if (x < g.cam + W && x + w > g.cam) drawAcid(c, x, w, g.time)
    return
  }
  if (g.leg !== 'escape') return
  drawCollapse(c, g)
  if (!g.finale) drawCountdown(c, g)
}
// 坍塌线：翻涌的碎肉和尘雾从下方追上来。
function drawCollapse(c: Pen, g: CoreRun) {
  const y = g.collapseY
  const bottom = g.camY + H
  if (y > bottom + 40) return
  c.save()
  const glow = c.createLinearGradient(0, y - 46, 0, y + 10)
  glow.addColorStop(0, '#ff6a2000')
  glow.addColorStop(1, '#ff6a2048')
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = glow
  c.fillRect(cageX, y - 46, W, 56)
  c.globalCompositeOperation = 'source-over'
  const body = c.createLinearGradient(0, y - 4, 0, y + 60)
  body.addColorStop(0, '#5a1420f0')
  body.addColorStop(0.3, '#2a0810fa')
  body.addColorStop(1, '#0a0206')
  c.fillStyle = body
  c.beginPath()
  c.moveTo(cageX, bottom + 40)
  for (let i = 0; i <= W; i += 8) c.lineTo(cageX + i, y + Math.sin(i * 0.05 + g.time * 5) * 4 + Math.sin(i * 0.17 - g.time * 7) * 3)
  c.lineTo(cageX + W, bottom + 40)
  c.fill()
  for (let i = 0; i < 17; i++) {
    const bob = Math.sin(g.time * (3 + (i % 4)) + i * 1.7) * 7
    centered(c, 'rubble', cageX + i * 30 + 4, y + 5 + bob, { angle: g.time * (i % 2 ? 1.3 : -1.1) + i, sx: 1.1, sy: 1.1 })
  }
  for (let i = 0; i < 5; i++) plume(c, cageX + 40 + i * 100, y + 4, g.time + i * 0.4, 26)
  c.restore()
}
function drawCountdown(c: Pen, g: CoreRun) {
  const left = Math.ceil(g.countdown)
  const urgent = left <= 10
  // 双人铭牌和右上角的按钮占满了顶部，倒计时放在按钮下方。
  const x = g.cam + W - 58
  const y = g.camY + 62
  c.save()
  c.textAlign = 'center'
  box(c, x - 46, y - 13, 92, 21, '#05090cc8')
  box(c, x - 46, y - 13, 92, 0.6, urgent ? '#ff5a40' : '#e8a23ecc')
  box(c, x - 46, y + 7.4, 92, 0.6, urgent ? '#ff5a40' : '#e8a23ecc')
  c.font = '600 7px sans-serif'
  c.fillStyle = '#d8cdb8'
  c.fillText('巢穴坍塌', x - 18, y)
  c.font = 'bold 13px monospace'
  c.fillStyle = urgent && Math.floor(g.time * 6) % 2 ? '#fff' : urgent ? '#ff6a4c' : '#ffbe58'
  c.fillText(String(left).padStart(2, '0'), x + 26, y + 2)
  c.restore()
}

// 战后演出：坑口冒烟，灰烬在晨光里飘散。
export function coreDebrief(c: Pen, motion: number) {
  plume(c, 110, 96, motion * 0.6, 20)
  for (let i = 0; i < 40; i++) {
    const t = (motion * (0.05 + (i % 5) * 0.012) + i * 0.083) % 1
    c.save()
    c.globalAlpha = Math.sin(Math.PI * t) * 0.7
    oval(c, 60 + ((i * 53) % 380) + t * 40, 170 - t * 110 + Math.sin(i + motion) * 5, 0.7 + (i % 3) * 0.3, 0.5 + (i % 2) * 0.3, '#ffe6bd')
    c.restore()
  }
}
