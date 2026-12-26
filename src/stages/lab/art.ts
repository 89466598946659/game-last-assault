import { H, W, clamp01, scale, smooth } from '../../game/constants'
import { fortSink } from '../../game/geometry'
import { SOLID, type Platform } from '../../game/layout'
import { larvaSpec } from '../../game/units'
import { soldier } from '../../render/actors'
import {
  aftermath, box, brighten, cut, glare, load, once, oval, pave, picture, seamless, spriteSet, texture, wellWall, type Crop, type Pen,
} from '../../render/art'
import { flameJet, flames, heatGlow } from '../../render/grains'
import { drawIncoming } from '../../render/hud'
import { coreFlash } from '../../render/machines'
import { hitGlow, plume } from '../../render/sites'
import {
  floorY, gapeTime, hatchPulse, heartHome, inhaling, joints, lashTime, maw, mawOpen, nestWidth, nestX, rift, shiftTime,
  sweepTime, tentacle, type Act,
} from './brood'
import { gates, hallY, highRack, liftX, lowRack, muzzleReach, pools, rideSpeed, shaftEnd, sweeperBase, sweepers, wellX } from './layout'
import { jet, wardenPose, type Beam, type LabRun, type Warden } from './run'

const shaftWall = picture(new URL('../../../assets/scenery/shaft.webp', import.meta.url), 1024)
const corridor = picture(new URL('../../../assets/scenery/lab.webp', import.meta.url), 1983)
const labware = picture(new URL('../../../assets/scenery/labware.webp', import.meta.url), 1536)
const specimens = picture(new URL('../../../assets/actors/specimens.webp', import.meta.url), 1536)
const ripples = picture(new URL('../../../assets/effects/water.webp', import.meta.url))
const flesh = picture(new URL('../../../assets/actors/brood.webp', import.meta.url), 1536)

// 原图裁切框和显示宽度。
const parts = {
  vat: [193, 18, 311, 453, 40], cracked: [616, 18, 311, 453, 40], broken: [1042, 18, 311, 453, 40],
  dark: [502, 876, 174, 130, 30], lit: [855, 875, 179, 130, 30.8],
  lift: [83, 710, 1368, 132, 480],
} as const satisfies Record<string, Crop>
const beasts = {
  crawl0: [43, 160, 325, 98, 30], crawl1: [401, 143, 316, 115, 29], coil: [764, 94, 273, 163, 25], leap: [1102, 79, 390, 144, 34],
  blob0: [45, 398, 477, 161, 58], blob1: [563, 322, 350, 243, 43],
  shield: [302, 608, 211, 385, 20], spore: [778, 709, 232, 178, 22],
} as const satisfies Record<string, Crop>
const organs = {
  body: [14, 5, 577, 1014, nestWidth],
  heart: [643, 21, 354, 345, 46], ribs: [1068, 14, 406, 382, 74],
  sac: [622, 415, 201, 367, 23], burst: [876, 415, 208, 373, 23],
  maw: [1138, 426, 370, 322, 74], tip: [1135, 829, 387, 131, 40],
} as const satisfies Record<string, Crop>
type Part = keyof typeof parts
type Beast = keyof typeof beasts
type Organ = keyof typeof organs
type Name = Part | Beast | Organ
const { tiles, bake, centered, stand } = spriteSet<Name>()

// 裂口的外沿，沿翘起的钢板和碎石勾出，原图坐标。
const riftEdge = [
  [846, 2384], [850, 2372], [868, 2352], [886, 2326], [883, 2298], [894, 2278], [893, 2264], [903, 2238], [912, 2234], [922, 2228], [936, 2224],
  [937, 2204], [930, 2202], [938, 2160], [944, 2128], [989, 2112], [985, 2152], [1000, 2146], [1014, 2146], [1029, 2154], [1062, 2138],
  [1096, 2130], [1106, 2125], [1134, 2110], [1144, 2126], [1168, 2124], [1186, 2130], [1191, 2168], [1190, 2222], [1206, 2228], [1222, 2232], [1230, 2262],
  [1240, 2268], [1226, 2290], [1216, 2306], [1218, 2340], [1228, 2356], [1240, 2374], [1240, 2384],
] as const
let breach: HTMLCanvasElement
function prepareRift() {
  const { x, y, w, h, size } = rift
  breach = texture(w * size, h * size, c => {
    c.imageSmoothingQuality = 'high'
    c.scale(size, size)
    c.translate(-x, -y)
    c.beginPath()
    for (const [px, py] of riftEdge) c.lineTo(px, py)
    c.closePath()
    c.clip()
    cut(c, aftermath, x, y, w, h, x, y, w, h)
    // 外沿压暗，与昏暗的井壁接上。
    c.strokeStyle = '#04080c'
    c.lineJoin = 'round'
    for (const [width, alpha] of [[34, 0.16], [22, 0.2], [12, 0.28], [5, 0.45]]) {
      c.lineWidth = width
      c.globalAlpha = alpha
      c.stroke()
    }
  })
}

let wall: HTMLCanvasElement
let hallway: HTMLCanvasElement
let girder: HTMLCanvasElement
let plating: HTMLCanvasElement
// 高出地板的机座正面，以及液池两侧的槽壁。
let casing: HTMLCanvasElement
let post: HTMLCanvasElement
const postWidth = 7
const poolDepth = 60
let limb: HTMLCanvasElement
// 触手受击时叠加的亮图：肢节和前端各一张，提亮方式相同，整条一起亮。
let struckLimb: HTMLCanvasElement
let struckTip: HTMLCanvasElement
let mawNeck: HTMLCanvasElement
let glow: HTMLCanvasElement
let caustics: HTMLCanvasElement
const causticWidth = 240
const causticHeight = 78
const wallHeight = 690
const hallwayWidth = 640
const girderWidth = 365
const girderHeight = 14
const platingWidth = 420
const limbWidth = 88
const limbHeight = 25

// 幼体、裂殖体等样本。第七关也有幼体，单独成批，不必连带载入整个第六关。
export const prepareSpecimens = once(async () => {
  await load(specimens)
  bake(specimens, beasts)
})
export async function prepareLab() {
  await Promise.all([prepareSpecimens(), load(shaftWall, corridor, labware, flesh, ripples, aftermath)])
  prepareRift()
  // 发射器原图和井壁一样暗，叠加一遍提亮，从背景里分出来。
  bake(labware, parts, { dark: 0.6, lit: 0.6 })
  bake(flesh, organs)
  wall = wellWall(shaftWall, wallHeight, '#03090f4a')
  hallway = seamless(hallwayWidth, H, 34, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, corridor, 0, 0, 1983, 793, 0, 0, hallwayWidth + 34, H)
    box(c, 0, 0, hallwayWidth + 34, H, '#03090f3d')
  })
  girder = seamless(girderWidth, girderHeight, 12, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, labware, 90, 581, 1356, 52, 0, 0, girderWidth + 12, girderHeight)
  })
  plating = seamless(platingWidth, 120, 20, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, corridor, 20, 604, 1620, 156, 0, 0, platingWidth + 20, 60)
    cut(c, corridor, 320, 604, 1620, 156, 0, 60, platingWidth + 20, 60)
  })
  // 墙板原图太暗，机座叠加一遍提亮，和背后的走廊分开。
  casing = seamless(platingWidth, 60, 20, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, corridor, 320, 604, 1620, 156, 0, 0, platingWidth + 20, 60)
    brighten(c, 1.9)
  })
  // 立柱：横梁贴图转成竖向。
  post = texture(postWidth, 80, c => {
    c.imageSmoothingQuality = 'high'
    c.rotate(Math.PI / 2)
    cut(c, labware, 480, 581, 420, 52, 0, -postWidth, 80, postWidth)
  })
  // 触手的一段，两端裁掉圆头，方便首尾相接。
  limb = texture(limbWidth, limbHeight, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, flesh, 690, 837, 350, 127, 0, 0, limbWidth, limbHeight)
  })
  struckLimb = glare(limb)
  struckTip = glare(tiles.tip.image)
  // 原图的颈根是一刀切平的，向右渐隐成长短不一的肉束。
  const { image: mawImage, w: mawW, h: mawH } = tiles.maw
  mawNeck = texture(mawW, mawH, c => {
    c.drawImage(mawImage, 0, 0, mawW, mawH)
    c.globalCompositeOperation = 'destination-in'
    c.filter = 'blur(12px)'
    c.beginPath()
    for (const [x, y] of [[-20, -20], [44, -20], [50, 6], [64, 12], [57, 19], [70, 26], [60, 33], [71, 41], [58, 47], [64, 56], [48, 62], [40, 90], [-20, 90]])
      c.lineTo(x, y)
    c.fill()
  })
  // 水纹只取亮部作为透明度，染成培养液的荧光绿，去掉原图的暖色反光。
  caustics = seamless(causticWidth, causticHeight, 30, c => {
    const { width, height } = c.canvas
    c.imageSmoothingQuality = 'high'
    c.drawImage(ripples, 0, 0, ripples.width * 0.55, ripples.height * 0.9, 0, 0, causticWidth + 30, causticHeight)
    const pixels = c.getImageData(0, 0, width, height)
    const d = pixels.data
    for (let i = 0; i < d.length; i += 4) {
      const light = Math.min(1, Math.max(0, (d[i + 2] - 62) / 120))
      const fade = 1 - Math.floor(i / 4 / width) / height
      d[i] = 90
      d[i + 1] = 255
      d[i + 2] = 196
      d[i + 3] = 255 * light * fade * fade
    }
    c.putImageData(pixels, 0, 0)
  })
  glow = texture(24, 24, c => {
    const light = c.createRadialGradient(12, 12, 0, 12, 12, 12)
    light.addColorStop(0, '#fff2e8')
    light.addColorStop(0.2, '#ff5a40e0')
    light.addColorStop(0.5, '#ff241850')
    light.addColorStop(1, '#ff200000')
    c.fillStyle = light
    c.fillRect(0, 0, 24, 24)
  })
}

// ───── 远景 ─────
export function labBackground(c: Pen, g: LabRun) {
  // 井壁：横向贴着世界坐标，纵向半速，货梯运行时按实际速度上移。
  const offset = (g.camY * 0.5 + g.ride * rideSpeed) % wallHeight
  for (let x = -(((g.cam % W) + W) % W); x < W; x += W)
    for (let y = -offset; y < H; y += wallHeight) c.drawImage(wall, x, y, W, wallHeight)
  // 走廊与上方井道之间隔着一道楼板，随镜头升入画面。
  const top = shaftEnd - g.camY
  if (top < H && g.cam < liftX) {
    c.save()
    c.beginPath()
    c.rect(0, top, liftX - g.cam, H)
    c.clip()
    const shift = (g.cam * 0.5) % hallwayWidth
    for (let x = -shift; x < W; x += hallwayWidth) c.drawImage(hallway, x, top, hallwayWidth, H)
    c.restore()
    if (top > 0) {
      const shade = c.createLinearGradient(0, top - 10, 0, top + 14)
      shade.addColorStop(0, '#02060900')
      shade.addColorStop(0.45, '#020609f0')
      shade.addColorStop(1, '#02060900')
      c.fillStyle = shade
      c.fillRect(0, top - 10, W, 24)
    }
  }
}
export function labScenery(c: Pen, g: LabRun) {
  if (g.leg === 'hall') for (const [x, w] of pools) if (x + w > g.cam && x < g.cam + W) tank(c, x, w)
  for (const v of g.vats) {
    if (v.x < g.cam - 30 || v.x > g.cam + W + 30) continue
    const breaking = v.age >= 0 && v.age < larvaSpec.hatch
    const name = v.age < 0 ? 'vat' : breaking ? 'cracked' : 'broken'
    stand(c, name, v.x + (breaking ? Math.sin(g.time * 90) * 1.2 : 0), v.y + 1)
  }
  // 货梯上两块钢架的立柱。
  for (const [x, y, w] of [lowRack, highRack])
    for (const at of [x + 8, x + w - 11]) {
      box(c, at, y + 10, 3, floorY - y - 10, '#1a2126')
      box(c, at, y + 10, 0.7, floorY - y - 10, '#5d6a70')
    }
  if ((g.leg === 'lift' || g.leg === 'nest') && g.nestOffset < H) {
    c.save()
    c.translate(0, g.nestOffset)
    drawNest(c, g)
    c.restore()
  }
}

// ───── 平台 ─────
function slab(c: Pen, x: number, y: number, w: number) {
  // 不同横坐标取不同的一段，避免每块花纹相同。
  const from = (x * 0.73) % (girderWidth - Math.min(w, girderWidth - 1))
  let left = 0
  while (left < w) {
    const start = left ? 0 : from
    const length = Math.min(w - left, girderWidth - start)
    c.drawImage(girder, start * scale, 0, length * scale, girder.height, x + left, y - 0.5, length, girderHeight)
    left += length
  }
  for (const at of [x, x + w - 3]) {
    box(c, at, y, 3, girderHeight - 1, '#2b3238')
    box(c, at, y, 3, 0.8, '#8d999e')
  }
}
// 机座：立在地板上的箱体，正面墙板、两侧立柱、底部贴地的阴影。
function plinth(c: Pen, { x, y, w }: Platform) {
  const top = y + girderHeight - 1
  const tall = hallY - top
  c.save()
  c.beginPath()
  c.rect(x, top, w, tall)
  c.clip()
  // 墙板的接缝落在箱体底部，上下两层机座错开花纹。
  for (let at = hallY - 60; at > top - 60; at -= 60) pave(c, casing, x, at, w, x, x + w)
  const shade = c.createLinearGradient(0, top, 0, hallY)
  shade.addColorStop(0, '#02060ab8')
  shade.addColorStop(Math.min(0.9, 7 / tall), '#02060a28')
  shade.addColorStop(1, '#02060a78')
  c.fillStyle = shade
  c.fillRect(x, top, w, tall)
  for (const at of [x, x + w - postWidth]) {
    box(c, at === x ? at + postWidth : at - 1.6, top, 1.6, tall, '#02060a90')
    c.drawImage(post, 0, 0, post.width, tall * scale, at, top, postWidth, tall)
  }
  c.restore()
  slab(c, x, y, w)
  box(c, x - 2, hallY - 1.2, w + 4, 1.8, '#02060a99')
}
// 液池的槽：后壁在人物身后，槽壁和沿口在液体前面。
function tank(c: Pen, x: number, w: number) {
  pave(c, casing, x, hallY + 2, w, x, x + w)
  const shade = c.createLinearGradient(0, hallY, 0, hallY + poolDepth)
  shade.addColorStop(0, '#02060a50')
  shade.addColorStop(0.25, '#02060a90')
  shade.addColorStop(1, '#02060ae0')
  c.fillStyle = shade
  c.fillRect(x, hallY, w, poolDepth)
  box(c, x, hallY, w, 1.4, '#6f7d83')
  box(c, x, hallY + 1.4, w, 2.2, '#02060ab0')
}
function tankRim(c: Pen, x: number, w: number) {
  for (const side of [0, 1]) {
    const edge = side ? x + w : x
    const dir = side ? -1 : 1
    // 液体贴着槽壁处变暗，槽壁朝里的一面映着绿光。
    const shade = c.createLinearGradient(edge + dir * postWidth * 0.6, 0, edge + dir * 20, 0)
    shade.addColorStop(0, '#010d0cd0')
    shade.addColorStop(1, '#010d0c00')
    c.fillStyle = shade
    c.fillRect(side ? edge - 20 : edge, hallY + 13, 20, poolDepth)
    c.drawImage(post, edge - postWidth * 0.4 - (side ? postWidth * 0.2 : 0), hallY + 0.5, postWidth, poolDepth)
    box(c, side ? edge - postWidth * 0.6 : edge + postWidth * 0.6 - 0.6, hallY + 16, 0.6, poolDepth, '#4fe0b466')
  }
  const deep = c.createLinearGradient(0, hallY + 24, 0, hallY + 55)
  deep.addColorStop(0, '#010d0c00')
  deep.addColorStop(1, '#010d0cd8')
  c.fillStyle = deep
  c.fillRect(x, hallY + 24, w, poolDepth - 24)
}
export function labPlatform(c: Pen, p: Platform, g: LabRun) {
  if (p.x >= liftX && p.y === floorY) {
    // 货梯，梯板下的机械结构随镜头固定不动。
    c.drawImage(tiles.lift.image, p.x, p.y, W, tiles.lift.h)
    box(c, p.x, p.y + tiles.lift.h, W, 30, '#02060a99')
    return
  }
  if (p.type !== SOLID) {
    slab(c, p.x, p.y, p.w)
    return
  }
  if (p.y < hallY) {
    plinth(c, p)
    return
  }
  const left = Math.max(p.x, g.cam)
  const right = Math.min(p.x + p.w, g.cam + W)
  pave(c, plating, p.x, p.y + 10, p.w, left, right)
  const depth = c.createLinearGradient(0, p.y + 10, 0, p.y + 70)
  depth.addColorStop(0, '#02060a30')
  depth.addColorStop(1, '#02060ac0')
  c.fillStyle = depth
  c.fillRect(left, p.y + 10, Math.max(0, right - left), 120)
  c.save()
  c.beginPath()
  c.rect(left, p.y - 1, Math.max(0, right - left), girderHeight + 2)
  c.clip()
  slab(c, p.x, p.y, p.w)
  c.restore()
}

// ───── 机关与敌人 ─────
export function labMachinery(c: Pen, g: LabRun) {
  if (g.incoming) drawIncoming(c, g.cam + (g.incoming.dir > 0 ? 6 : W - 6), g.incoming.dir, g.time, g.camY + 170)
  drawEmitters(c, g)
  for (const b of g.beams()) if (b.live) drawJet(c, b, g.time)
}
// 安装座：黄黑警示条，标出发射器的位置。
function drawMount(c: Pen) {
  c.save()
  c.beginPath()
  c.rect(0, -15, 5, 30)
  c.clip()
  box(c, 0, -15, 5, 30, '#d9a520')
  c.fillStyle = '#14181b'
  for (let y = -20; y < 20; y += 8) {
    c.beginPath()
    c.moveTo(0, y + 5)
    c.lineTo(5, y)
    c.lineTo(5, y + 4)
    c.lineTo(0, y + 9)
    c.fill()
  }
  box(c, 4.4, -15, 0.6, 30, '#ffe08a')
  c.restore()
}
function emitter(c: Pen, x: number, y: number, angle: number, power: number, time: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  // 朝左的发射器上下翻转，线缆始终垂在下方。
  if (Math.abs(angle) > 2) c.scale(1, -1)
  const { image, w, h } = tiles[power > 0 ? 'lit' : 'dark']
  drawMount(c)
  c.drawImage(image, -4.7, -h * 0.41, w, h)
  // 炮口光只出现在镜头前方，不盖住机身。待机时是缓慢明灭的小红灯，充能时迅速变亮变大。
  {
    const r = power > 0 ? 4 + power * 5 + Math.sin(time * 40) * power * 0.8 : 3.6 + Math.sin(time * 4) * 0.6
    if (!power) c.globalAlpha = 0.75
    c.globalCompositeOperation = 'lighter'
    c.beginPath()
    c.rect(muzzleReach - 2, -r, r * 2, r * 2)
    c.clip()
    c.drawImage(glow, muzzleReach - r, -r, r * 2, r * 2)
  }
  c.restore()
}
function drawEmitters(c: Pen, g: LabRun) {
  const states = g.beams()
  for (const gate of gates) {
    const power = states.find(b => b.x1 === gate.x1 && b.y1 === gate.y1)?.power
    if (power === undefined) continue
    if (gate.x1 === gate.x2) emitter(c, gate.x1, gate.y1 - muzzleReach, Math.PI / 2, power, g.time)
    else {
      const fromLeft = gate.x1 === muzzleReach
      emitter(c, fromLeft ? 0 : W, gate.y1, fromLeft ? 0 : Math.PI, power, g.time)
    }
  }
  for (const s of sweepers) {
    const b = states.find(b => b.x1 === b.x2 && b.y2 === s.y - sweeperBase && b.x1 >= s.from && b.x1 <= s.to)
    if (!b) continue
    // 滑座沿轨道移动，火从顶端的喷口喷出，不盖住滑座。
    box(c, s.from - 8, s.y - 1.5, s.to - s.from + 16, 2, '#10171c')
    box(c, s.from - 8, s.y - 1.5, s.to - s.from + 16, 0.6, '#77868d')
    box(c, b.x1 - 7, s.y - 4.5, 14, 4, '#1d262c')
    box(c, b.x1 - 7, s.y - 4.5, 14, 0.7, '#8b999f')
    box(c, b.x1 - 3.5, s.y - 6.4, 7, 2, '#46535a')
    box(c, b.x1 - 3.5, s.y - 6.4, 7, 0.6, '#a9b6ba')
  }
}
function drawJet(c: Pen, b: Beam, time: number) {
  const { x, y, dx, dy, length } = jet(b)
  if (length < 1) return
  c.save()
  c.translate(x, y)
  c.rotate(Math.atan2(dy, dx))
  // 贴地移动的火舌短，火团也小，末端早些变淡；其余的到末端才变淡，看得出够得着哪里。
  if (dy < 0) flameJet(c, time, length + 5, 9, 2)
  else flameJet(c, time, length, 12, dy ? 14 : 5)
  c.restore()
  // 朝下喷的火烧到地面，在落点铺开。
  if (dy > 0 && b.reach === 1) for (const d of [-7, 0, 7]) {
    c.save()
    c.translate(x + d, y + length - 2)
    flames(c, time + d, 5)
    c.restore()
  }
}

export function drawWarden(c: Pen, w: Warden, time: number) {
  const pose = wardenPose(w, time)
  soldier(c, w.x, w.y, w.face, 0, { ...pose, hit: w.hit > 0 })
  // 放低盾牌时向下滑并向前倾。
  const down = w.lower > 0 ? Math.min(1, w.lower / 0.12, 1) : 0
  const { image, hit, w: width, h } = tiles.shield
  c.save()
  c.translate(w.x + w.face * (12 + down * 3), w.y - 2 + (pose.step === undefined ? 0 : Math.sin(w.travel * 0.65) * 0.5))
  c.scale(w.face, 1)
  c.rotate(down * 0.5)
  c.drawImage(w.hit > 0 ? hit : image, -width / 2, -h + down * 13, width, h)
  c.restore()
}
type LarvaLike = { x: number; y: number; vy: number; face: number; travel: number; coil: number; leap: boolean }
export function drawLarva(c: Pen, l: LarvaLike) {
  const name: Beast = l.coil > 0 ? 'coil' : l.vy ? 'leap' : Math.floor(l.travel * 0.5) % 2 ? 'crawl1' : 'crawl0'
  if (!l.vy) oval(c, l.x, l.y, 11, 1.3, '#02080c88')
  stand(c, name, l.x, l.y + 1, l.face)
}
type BlobLike = { x: number; y: number; vy: number; face: number; travel: number; hit: number; small: boolean; wait: number }
export function drawSplitter(c: Pen, s: BlobLike, time: number) {
  const size = s.small ? 0.5 : 1
  const beat = Math.sin(time * 4 + s.travel) * 0.06
  const name: Beast = s.vy ? 'blob1' : Math.floor(s.travel * 0.16) % 2 ? 'blob1' : 'blob0'
  if (!s.vy) oval(c, s.x, s.y, 19 * size, 1.8, '#02080c88')
  stand(c, name, s.x, s.y + 1, s.face, { sx: size * (1 + beat), sy: size * (1 - beat), hit: s.hit > 0 })
}

export function labUnits(c: Pen, g: LabRun) {
  for (const s of g.splitters) if (s.life > 0) drawSplitter(c, s, g.time)
  for (const w of g.wardens) if (w.life > 0) drawWarden(c, w, g.time)
  for (const l of g.larvae) drawLarva(c, l)
  if (g.leg !== 'nest') return
  if (!g.finale) {
    for (const i of [1, 0]) if (g.guns[i].life > 0) drawTentacle(c, i, g.act, g.time, hitGlow(g.guns[i]))
    if (g.phase === 2) drawHangingHeart(c, g)
  }
  for (const s of g.spores) drawSpore(c, s)
}
// 第七关逃生时追人的也是这种孢子。
export function drawSpore(c: Pen, s: { x: number; y: number; age: number }) {
  centered(c, 'spore', s.x, s.y, { angle: s.age * 1.4 })
}

// ───── 母巢 ─────
export type NestState = {
  act: Act; time: number; phase: number; phaseAge: number; gape: number; shift: number; flash: number; finale: number
  sacs: readonly { x: number; y: number; life: number; hit: number; grow: number; wait: number }[]
}
// 囊颈顶端高出弹道的距离。三条弹道相隔 48，卵囊连同垂滴要短于它，才碰不到下一条触须。
const sacNeck = 23
// 三条触须根部到卵囊的横向距离，都要伸进躯干里。
const sacRoots = [54, 54, 72]
// 躯干和肋骨一起呼吸，3.2 秒一次，从 -1（呼尽）到 1（吸满）。
const breathing = (time: number) => Math.sin((time * Math.PI * 2) / 3.2)
const pulse = (time: number) => 1 + 0.07 * Math.max(0, Math.sin(time * 7)) ** 3
export function drawNest(c: Pen, g: NestState) {
  const wither = fortSink(g.finale)
  const top = floorY - 220
  c.save()
  c.beginPath()
  c.rect(nestX - 70, top - 40, nestWidth + 70, 262)
  c.clip()
  // 身后的墙裂开，露出通往巢穴的通道，深处的红光随呼吸明暗。
  if (wither) {
    c.save()
    c.globalAlpha = Math.min(1, wither * 4)
    const height = rift.h * rift.size
    c.drawImage(breach, nestX, floorY + 2 - height, rift.w * rift.size, height)
    c.restore()
    heatGlow(c, nestX + 129, floorY - 32, 30, g.time, false, wither * (0.4 + 0.25 * breathing(g.time)))
  }
  const { image, w, h } = tiles.body
  // 右缘和底边不动，向左、向上鼓起。
  const breath = g.finale ? 0 : breathing(g.time)
  c.translate(nestX + w, top + h + wither * 240)
  c.scale(1 + breath * 0.012, 1 + breath * 0.005)
  c.drawImage(image, -w, -h, w, h)
  c.restore()
  if (g.finale > 1.45) return
  const open = g.phase === 0 ? clamp01(Math.min((gapeTime - g.gape) / 0.25, g.gape / 0.25)) * Number(g.gape > 0) : 1
  if (g.phase < 2) {
    const inhale = g.act.move === 'inhale' ? mawOpen(g.act) : 0
    const bare = g.phase ? inhale : open
    // 未外露时心脏沉在胸腔深处，偏暗。
    c.save()
    c.globalAlpha = 0.45 + 0.55 * bare
    const size = (0.8 + 0.2 * bare) * pulse(g.time)
    centered(c, 'heart', heartHome.x, heartHome.y, { sx: size, sy: size })
    c.restore()
    heatGlow(c, heartHome.x, heartHome.y, 30, g.time, false, 0.25 + 0.75 * bare)
    if (g.flash > 0) coreFlash(c, heartHome.x, heartHome.y, 26)
  }
  if (g.phase === 0 || (g.phase === 1 && g.shift > 0)) drawRibs(c, g, open)
  if (g.phase === 0)
    for (const [i, s] of g.sacs.entries()) {
      const swell = s.life > 0 && s.wait < hatchPulse ? 1 + 0.12 * Math.sin(g.time * 34) : 1 + 0.03 * Math.sin(g.time * 3 + i)
      // 从囊颈顶端垂挂，胀缩和重新长出时挂点不动。
      const neck = s.y - sacNeck
      const name = s.life > 0 ? 'sac' : 'burst'
      const size = s.life > 0 ? Math.max(0.15, smooth(s.grow)) * swell : 1
      centered(c, name, s.x, neck + (tiles[name].h / 2) * size, { sx: size, sy: size, hit: s.life > 0 && s.hit > 0 })
      // 触须从躯干伸出，末端弯下来盖住囊颈的切口。
      chain(c, arc({ x: s.x + sacRoots[i], y: s.y - 15 }, { x: s.x + 3, y: s.y - 43 }, { x: s.x, y: neck + 1.5 }, 10), 8.5, 2.4, 0, 2)
    }
  const bite = mawOpen(g.act)
  if (g.phase && bite > 0.02) {
    drawMaw(c, bite, g.time)
    if (inhaling(g.act)) drawSuction(c, g.time)
  }
}
// 巨口从躯干里顶出来：颈根固定在躯干内，张口时向外伸长。
// 颈根的贴图边缘已渐隐，下面垫一圈凹陷的暗影，看不出拼接。
function drawMaw(c: Pen, bite: number, time: number) {
  const { w, h } = tiles.maw
  const root = { x: maw.x + 6 + w / 2, y: maw.y - 4 }
  const size = 0.35 + 0.65 * bite
  c.save()
  c.globalAlpha = bite
  c.translate(root.x - 24, root.y + 2)
  c.scale(1, 0.95)
  const dent = c.createRadialGradient(0, 0, 10, 0, 0, 38)
  dent.addColorStop(0, '#12030ab8')
  dent.addColorStop(0.6, '#12030a70')
  dent.addColorStop(1, '#12030a00')
  c.fillStyle = dent
  c.fillRect(-38, -38, 76, 76)
  c.restore()
  c.save()
  c.globalAlpha = Math.min(1, bite * 4)
  c.translate(root.x, root.y)
  c.scale(size, size * (1 + Math.sin(time * 9) * 0.012))
  c.drawImage(mawNeck, -w, -h / 2, w, h)
  c.restore()
}
// 肋骨左右两半分别向外掀开；进入第二阶段时崩落。
function drawRibs(c: Pen, g: NestState, open: number) {
  const { image, w, h } = tiles.ribs
  const fall = g.phase ? 1 - g.shift / shiftTime : 0
  const breath = breathing(g.time)
  for (const side of [-1, 1]) {
    c.save()
    c.translate(heartHome.x, heartHome.y + fall * fall * 90)
    c.globalAlpha = 1 - fall
    c.scale(1 + breath * 0.055, 1 + breath * 0.035)
    c.translate(side * (open * 24 + fall * 26), 0)
    c.rotate(side * (open * 0.28 + fall))
    c.scale(1 - open * 0.42, 1)
    const from = side < 0 ? 0 : image.width / 2
    c.drawImage(image, from, 0, image.width / 2, image.height, side < 0 ? -w / 2 : 0, -h / 2, w / 2, h)
    c.restore()
  }
}
// 吸气时的气流：尘粒加速飞向巨口。
function drawSuction(c: Pen, time: number) {
  c.save()
  for (let i = 0; i < 34; i++) {
    const t = (time * (0.7 + (i % 5) * 0.12) + i * 0.137) % 1
    const reach = (1 - t * t) * (110 + (i % 7) * 26)
    const spread = Math.sin(i * 2.4) * reach * 0.42
    c.globalAlpha = Math.min(1, t * 3) * 0.55
    box(c, maw.x - 14 - reach, maw.y - 4 + spread - reach * 0.12, 3 + t * 9, 0.7, '#e8c9c4')
  }
  c.restore()
}
type Spot = { x: number; y: number }
// 沿中线首尾相接地贴肢节，宽度由粗到细。
// buried 为根部渐隐的节数，用来藏住埋进躯干那一端的切口。
function chain(c: Pen, line: readonly Spot[], thick: number, thin: number, glow = 0, buried = 0) {
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]
    const b = line[i + 1]
    const t = i / (line.length - 1)
    const width = thick + (thin - thick) * t
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const from = ((i * 0.31) % 0.72) * limb.width
    c.save()
    c.translate((a.x + b.x) / 2, (a.y + b.y) / 2)
    c.rotate(Math.atan2(a.y - b.y, a.x - b.x))
    const fade = i < buried ? ((i + 1) / (buried + 1)) ** 1.5 : 1
    const paint = (image: HTMLCanvasElement) =>
      c.drawImage(image, from, 0, limb.width * 0.28, limb.height, -length / 2 - 2.5, -width / 2, length + 5, width * 1.12)
    c.globalAlpha = fade
    paint(limb)
    if (glow) {
      // 从根部往外逐节变亮，亮暗之间没有直边，渐隐的几节也不会叠实。
      c.globalAlpha = fade * glow * smooth(clamp01((i + 1) / (buried + 5)))
      paint(struckLimb)
    }
    c.restore()
  }
}
const arc = (a: Spot, b: Spot, d: Spot, count: number): Spot[] =>
  Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1)
    const u = 1 - t
    return { x: u * u * a.x + 2 * u * t * b.x + t * t * d.x, y: u * u * a.y + 2 * u * t * b.y + t * t * d.y }
  })
export function drawTentacle(c: Pen, index: number, act: Act, time: number, glow: number) {
  const line = tentacle(index, act, time)
  chain(c, line, 21, 10, glow, index ? 5 : 3)
  const end = line[joints - 1]
  const before = line[joints - 3]
  // 出招前尖端抖动。
  const tense = (act.move === 'lash' && !index && act.age < lashTime.lock) || (act.move === 'sweep' && index && act.age < sweepTime.wind)
  const angle = Math.atan2(before.y - end.y, before.x - end.x) + (tense ? Math.sin(time * 46) * 0.12 : 0)
  const { image, w, h } = tiles.tip
  c.save()
  c.translate(end.x, end.y)
  c.rotate(angle)
  c.drawImage(image, -w * 0.55, -h * 0.5, w, h)
  if (glow) {
    c.globalAlpha *= glow
    c.drawImage(struckTip, -w * 0.55, -h * 0.5, w, h)
  }
  c.restore()
}
function drawHangingHeart(c: Pen, g: LabRun) {
  const { x, y } = g.heart
  const root = { x: heartHome.x, y: heartHome.y - 14 }
  const bend = { x: (x + root.x) / 2, y: Math.min(y, root.y) - 34 }
  chain(c, arc(root, bend, { x, y: y - 12 }, 11), 15, 8)
  // 肉茎根部没入胸腔的阴影。
  const dark = c.createRadialGradient(root.x, root.y, 0, root.x, root.y, 26)
  dark.addColorStop(0, '#0c0207f4')
  dark.addColorStop(0.45, '#0c0207c0')
  dark.addColorStop(1, '#0c020700')
  c.fillStyle = dark
  c.fillRect(root.x - 26, root.y - 26, 52, 52)
  const beat = pulse(g.time * 1.4)
  centered(c, 'heart', x, y, { angle: Math.sin(g.time * 2) * 0.12, sx: beat, sy: beat })
  heatGlow(c, x, y, 32, g.time * 1.4, false, 1)
  if (g.flash > 0) coreFlash(c, x, y, 26)
}

// ───── 培养液 ─────
// 起伏的液面，几组不同波长、方向相反的波叠加，不会整齐重复。
const swell = (x: number, time: number, shift: number) =>
  Math.sin(x * 0.041 + time * 1.5 + shift) * 1.7 + Math.sin(x * 0.097 - time * 2.1 + shift * 2.3) * 0.9 + Math.sin(x * 0.23 + time * 3.3 + shift) * 0.35
function surface(c: Pen, x: number, y: number, w: number, time: number, size: number, shift: number) {
  for (let i = 0; i <= w; i += 4) c.lineTo(x + i, y + swell(x + i, time, shift) * size)
  c.lineTo(x + w, y + swell(x + w, time, shift) * size)
}
// size 为浪高，窄池子取小值。
function culture(c: Pen, x: number, y: number, w: number, depth: number, time: number, size = 1) {
  if (depth <= 0) return
  c.save()
  c.beginPath()
  c.rect(x, y - 40, w, depth + 40)
  c.clip()
  // 液体自身发光，映亮上方的井壁。
  // 小池子只映亮槽口以内，不在走廊墙上留下方形光块。
  const reach = size < 1 ? 13 : 34
  const halo = c.createLinearGradient(0, y - reach, 0, y)
  halo.addColorStop(0, '#1fd69a00')
  halo.addColorStop(1, '#1fd69a2e')
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = halo
  c.fillRect(x, y - reach, w, reach)
  c.globalCompositeOperation = 'source-over'
  // 靠里的一排浪略高略暗，与前排错开，看得出液面有纵深。
  const back = y - 3.2 * size
  c.beginPath()
  surface(c, x, back, w, time * 0.8, size, 2.1)
  c.lineTo(x + w, y + 5)
  c.lineTo(x, y + 5)
  c.closePath()
  c.fillStyle = '#0d5f50d0'
  c.fill()
  c.beginPath()
  surface(c, x, back, w, time * 0.8, size, 2.1)
  c.strokeStyle = '#4fc9a470'
  c.lineWidth = 0.5
  c.stroke()
  // 前排液体半透明，越深越浓，浸在里面的楼板仍隐约可见。
  c.save()
  c.beginPath()
  surface(c, x, y, w, time, size, 0)
  c.lineTo(x + w, y + depth)
  c.lineTo(x, y + depth)
  c.closePath()
  c.clip()
  const body = c.createLinearGradient(0, y, 0, y + 130)
  body.addColorStop(0, '#167f66b4')
  body.addColorStop(0.12, '#0b5548cc')
  body.addColorStop(0.5, '#05352fe4')
  body.addColorStop(1, '#03211ff4')
  c.fillStyle = body
  c.fillRect(x, y - 6, w, depth + 6)
  // 两层焦散纹理反向漂移，随深度减弱。
  c.globalCompositeOperation = 'lighter'
  for (const [speed, alpha, drop] of [[7, 0.34, 0], [-4.5, 0.2, 9]] as const) {
    c.globalAlpha = alpha
    const shift = (((x * 0.9 + time * speed) % causticWidth) + causticWidth) % causticWidth
    for (let left = x - shift; left < x + w; left += causticWidth) c.drawImage(caustics, left, y + drop, causticWidth, causticHeight)
  }
  c.globalAlpha = 1
  // 气泡从深处摇晃着升起，越近液面越大。
  for (let i = 0; i < w / 15; i++) {
    const rise = (time * (0.16 + (i % 5) * 0.035) + i * 0.617) % 1
    const span = Math.min(depth, 120)
    const px = x + ((i * 61.8 + 11) % w) + Math.sin(time * 2.2 + i * 1.7) * 2.2
    const r = (0.5 + (i % 4) * 0.32) * (0.6 + rise * 0.6)
    c.globalAlpha = 0.6 * Math.min(1, rise * 5) * Math.min(1, (1 - rise) * 9)
    c.beginPath()
    c.arc(px, y + span * (1 - rise), r, 0, Math.PI * 2)
    c.strokeStyle = '#a9ffdf'
    c.lineWidth = 0.35
    c.stroke()
    box(c, px - r * 0.5, y + span * (1 - rise) - r * 0.6, r * 0.5, r * 0.4, '#e6fff5')
  }
  c.restore()
  // 液面边缘：外圈柔光，内圈细亮线，波峰处更亮。
  for (const [width, color] of [[2.6, '#3fe0ac38'], [0.8, '#8ff5d0c0']] as const) {
    c.beginPath()
    surface(c, x, y, w, time, size, 0)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  for (let i = 0; i < w; i += 9) {
    const px = x + i + Math.sin(i * 7.3) * 4
    const lift = -swell(px, time, 0)
    if (lift < 0.7) continue
    c.globalAlpha = Math.min(1, (lift - 0.7) * 0.7)
    oval(c, px, y - lift * size + 0.2, 2.2 + (i % 4) * 0.7, 0.5, '#e4fff4')
  }
  c.restore()
}
export function labForeground(c: Pen, g: LabRun) {
  if (g.camY > hallY - H - 40) for (const [x, w] of pools) {
    if (x + w <= g.cam || x >= g.cam + W) continue
    culture(c, x, hallY + 16, w, 60, g.time, 0.4)
    tankRim(c, x, w)
  }
  if ((g.leg === 'well' || (g.leg === 'lift' && g.cam < liftX)) && g.fluidY < g.camY + H + 4)
    culture(c, Math.max(wellX, g.cam), g.fluidY, liftX - Math.max(wellX, g.cam), g.camY + H - g.fluidY + 4, g.time)
}

// 战后演出：残骸冒烟，孢子从洞口飘出。
export function labDebrief(c: Pen, motion: number) {
  plume(c, 96, 92, motion, 24)
  for (let i = 0; i < 46; i++) {
    const t = (motion * (0.09 + (i % 5) * 0.02) + i * 0.071) % 1
    c.save()
    c.globalAlpha = Math.sin(Math.PI * t) * 0.8
    oval(c, 430 - t * 210 + Math.sin(i * 3 + motion) * 9, 130 + Math.sin(i * 7) * 34 - t * 34, 0.8 + (i % 3) * 0.4, 0.8 + (i % 3) * 0.4, '#ff9a86')
    c.restore()
  }
}
