import { H, W, clamp01, groundY, scale, smooth } from '../../game/constants'
import { armPose, coreHeight, coreRadius, coreX, fortPortHeights, fortSink } from '../../game/geometry'
import { SOLID, type Platform } from '../../game/layout'
import { flamerSpec, hitFlash, muzzleWarning, spikeWallSpec } from '../../game/units'
import { aftermath, box, brighten, cliffs, cut, fallShadow, load, oval, pave, picture, poseSheet, seamless, texture, type Pen } from '../../render/art'
import { coreFlash, drawCannon } from '../../render/machines'
import { flameJet, flames, heatGlow } from '../../render/grains'
import { drawPlatform } from '../../render/props'
import { breach, drawSites, plume, shadeSites, type Site } from '../../render/sites'
import {
  armHalf,
  belts,
  bossBelt,
  cannonPivot,
  cannonReach,
  coldZone,
  furnaceZone,
  impactAt,
  pools,
  pressAge,
  pressHalf,
  pressShaking,
  presses,
  pressShake,
  ram,
  ramLock,
  ramTop,
  slagBurn,
  slagCharge,
  slagHalf,
  slagMouth,
  slingY,
  spikeCore,
  spikeHalf,
  spikeRow,
} from './layout'
import { flameLength, nozzle, type Flamer, type MillRun, type Slag, type SpikeWall } from './run'

const foundry = picture(new URL('../../../assets/scenery/factory.webp', import.meta.url))
const smelter = picture(new URL('../../../assets/scenery/smelter.webp', import.meta.url), 1254)
const trooper = picture(new URL('../../../assets/actors/flamer.webp', import.meta.url), 1254)
const stances = {
  stand: [36, 92, 364, 456, 185, 544],
  brace: [424, 136, 408, 412, 580, 542],
  walk0: [28, 720, 388, 444, 195, 1160],
  walk1: [464, 720, 364, 444, 590, 1160],
  walk2: [848, 724, 392, 444, 1005, 1160],
} as const
let pose: Awaited<ReturnType<typeof poseSheet<keyof typeof stances>>>
// 钢水表面到画面底部。
const meltTop = groundY + 9
const meltTile = 200
let melt: HTMLCanvasElement
const black = '#101922',
  edge = '#abbac0'
function disc(c: Pen, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fill()
}
const sites: readonly Site[] = [
  ['truck', 170, 215, 162],
  ['line', 638, 215, 210],
  ['line', 1120, 215, 242],
  ['line', 1550, 215, 245],
  ['line', 1960, 176, 167],
  ['furnace', 2232, 215, 205],
  ['furnace', 2694, 215, 184],
  ['furnace', 3290, 180, 185],
  ['cold', 3520, 215, 113],
  ['cold', 3770, 215, 146],
  ['cold', 4080, 215, 144],
  ['cold', 4350, 175, 116],
  ['line', 4570, 215, 240],
  ['line', 4940, 215, 216],
]
// 生产线顶部间歇泄压的排气阀。
const vents = [514, 1210, 1680, 2560, 3080, 3970, 4710, 5240]
// 镜头进出工段时的过渡系数，enter、leave 为过渡距离。
const within = (cam: number, [from, to]: readonly [number, number], enter: number, leave: number) =>
  Math.max(0, Math.min(1, (cam - from) / enter, (to - cam) / leave))

export function millBackground(c: Pen, { cam, camEnd, time }: MillRun) {
  const width = (H * foundry.width) / foundry.height
  c.drawImage(foundry, (-(width - W) * cam) / camEnd, 0, width, H)
  box(c, 0, 0, W, H, '#0e18294d')
  const cold = within(cam, coldZone, 240, 240)
  if (cold) box(c, 0, 0, W, H, `rgba(5,55,83,${cold * 0.42})`)
  const heat = within(cam, furnaceZone, 280, 300)
  if (heat) box(c, 0, 0, W, H, `rgba(205,68,12,${heat * 0.16})`)
  // 近景承重柱。TODO: 程序绘制的，看着偏卡通，换成写实素材（见 README「待补素材」）。
  for (let i = 0; i < 6; i++) {
    const x = 65 + i * 470 - cam * 0.44
    if (x < -60 || x > W + 30) continue
    box(c, x - 13, 0, 26, H, '#14212cda')
    for (const dx of [-14, 10]) {
      box(c, x + dx, 0, 4, H, '#34414a')
      box(c, x + dx, 0, 1, H, '#636663')
    }
    for (let y = 12; y < H; y += 47) {
      box(c, x - 16, y, 32, 8, '#263442')
      for (const dx of [-12, 12]) disc(c, x + dx, y + 4, 1, edge)
    }
  }
  for (let i = 0; i < 42; i++) {
    const x = (((i * 83 - cam * 0.65 + time * 9) % W) + W) % W
    box(c, x, 240 - ((i * 73 + time * (13 + (i % 9))) % 210), 0.8, 1.6, cold > 0.3 ? '#bceaff88' : '#ffc263a0')
  }
}
// 同一张图集的四个区域分别是机座、油缸、巡检机和检修地板。
const atlas = picture(new URL('../../../assets/actors/foundry.webp', import.meta.url))
let props: HTMLCanvasElement, vault: HTMLCanvasElement, jamb: HTMLCanvasElement, floor: HTMLCanvasElement, lump: HTMLCanvasElement, puddle: HTMLCanvasElement, roller: HTMLCanvasElement, links: HTMLCanvasElement, crawler: HTMLCanvasElement
// 冷库防火门的门洞尺寸和左侧门框的宽度。
const doorTop = 17
const doorW = 108
const doorH = groundY - doorTop
const jambW = 13
export async function prepareMill() {
  ;[props] = await Promise.all([shadeSites('rgba(18,28,42,0.36)'), load(foundry, atlas, smelter, aftermath)])
  // 防火门后的地下冷库和门框，取自本关战后演出的那一格。
  vault = texture(doorW, doorH, c => {
    c.imageSmoothingQuality = 'high'
    c.drawImage(aftermath, 408, 428, 208, 382, 0, 0, doorW, doorH)
  })
  jamb = texture(jambW, doorH, c => {
    c.imageSmoothingQuality = 'high'
    c.drawImage(aftermath, 146, 420, 27, 410, 0, 0, jambW, doorH)
  })
  pose = await poseSheet(trooper, stances, 0.092, 1.35)
  melt = seamless(meltTile, H - meltTop, 40, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, smelter, 0, 750, 1254, 244, 0, 0, meltTile + 40, H - meltTop)
  })
  // 台沿只在最上面画一次，往下是连续的机壁，逐渐没入暗处。每行重复台沿会像好几层能站的平台。
  floor = texture(152, floorDepth, c => {
    c.imageSmoothingQuality = 'high'
    for (let y = wallTop + wallRow; y < floorDepth; y += wallRow) c.drawImage(atlas, 611, 1016, 632, 100, 0, y, 152, wallRow)
    c.drawImage(atlas, 611, 925, 632, 191, 0, 0, 152, wallTop + wallRow)
    const shade = c.createLinearGradient(0, 0, 0, floorDepth)
    shade.addColorStop(0, '#06132300')
    shade.addColorStop(14 / floorDepth, '#06132355')
    shade.addColorStop(55 / floorDepth, '#050d19c4')
    shade.addColorStop(1, '#040a13f0')
    c.fillStyle = shade
    c.fillRect(0, 0, 152, floorDepth)
  })
  // 炉渣：裹着黑壳的钢水块，落地后摊成一滩。
  lump = texture(16, 16, c => {
    c.imageSmoothingQuality = 'high'
    c.beginPath()
    for (let i = 0; i < 11; i++) {
      const a = (i * Math.PI * 2) / 11
      const r = 6.2 + Math.sin(i * 2.7) * 1.1
      c.lineTo(8 + Math.cos(a) * r, 8 + Math.sin(a) * r)
    }
    c.closePath()
    c.clip()
    cut(c, smelter, 730, 776, 130, 130, 0, 0, 16, 16)
    const crust = c.createRadialGradient(6.5, 6, 1, 8, 8, 8)
    crust.addColorStop(0, '#1a0d0800')
    crust.addColorStop(0.6, '#1a0d0828')
    crust.addColorStop(1, '#160a06b0')
    c.fillStyle = crust
    c.fillRect(0, 0, 16, 16)
  })
  puddle = texture(slagHalf * 2 + 6, 6, c => {
    c.imageSmoothingQuality = 'high'
    const w = slagHalf * 2 + 6
    c.beginPath()
    c.ellipse(w / 2, 3, w / 2, 2.6, 0, 0, Math.PI * 2)
    c.clip()
    cut(c, smelter, 330, 752, 420, 66, 0, 0, w, 6)
  })
  crawler = texture(34, 20, c => {
    c.imageSmoothingQuality = 'high'
    c.drawImage(atlas, 4, 832, 583, 347, 0, 0, 34, 20)
    brighten(c, 1.2)
  })
  roller = texture(12, 12, c => {
    c.beginPath()
    c.arc(6, 6, 6, 0, Math.PI * 2)
    c.clip()
    c.drawImage(atlas, 187, 1052, 96, 96, 0, 0, 12, 12)
    box(c, 5.6, 0.5, 0.8, 3, '#d8c297')
  })
  links = texture(96, 4, c => {
    for (let i = 0; i < 96; i += 8) {
      c.drawImage(atlas, 254, 1032, 26, 18, i, 0, 8, 4)
      box(c, i, 0, 7.6, 0.65, '#c1b396')
    }
  })
}
// 机壁贴图：台沿到第一排格栅上沿的高度、格栅一排的高度，以及总高（最高的台面到画面底部）。
const wallTop = 22
const wallRow = 24
const floorDepth = 130
function deck(c: Pen, x: number, y: number, w: number, cam: number) {
  box(c, x, y, w, H - y, black)
  c.save()
  c.beginPath()
  c.rect(x, y, w, H - y)
  c.clip()
  for (let i = Math.max(0, Math.floor((cam - x) / 152)); i * 152 < w && x + i * 152 < cam + W; i++) {
    const at = x + i * 152
    c.drawImage(floor, at, y, 152, floorDepth)
  }
  c.restore()
}

function glow(c: Pen, x: number, y: number, r: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, '#fff4ce')
  light.addColorStop(0.23, color)
  light.addColorStop(1, '#ff300000')
  c.fillStyle = light
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function wheel(c: Pen, x: number, y: number, r: number, distance: number) {
  c.save()
  c.translate(x, y)
  c.rotate(distance / r)
  c.drawImage(roller, -r, -r, 2 * r, 2 * r)
  c.restore()
}

export function drawCrawler(c: Pen, x: number, y: number, wait: number, hit: number) {
  // 待机期间 x 不变。向左行驶时上段相对车体向左，下段相对地面静止。
  c.save()
  c.translate(x, y)
  c.drawImage(crawler, -17, -20, 34, 20)
  for (const [dx, r] of [
    [-3.5, 2.75],
    [1.2, 1.55],
    [5, 1.55],
    [8.8, 1.55],
    [13, 2.75],
  ])
    wheel(c, dx, -1.35 - r, r, x)
  for (const side of [-1, 1]) {
    const phase = (((side * x) % 1.6) + 1.6) % 1.6
    c.drawImage(links, phase * 20, 0, 320, 16, -3.5, side === 1 ? -8.25 : -1.05, 16, 1)
  }
  glow(c, -3, -13.9, wait > 0 ? 4 + Math.sin(wait * 23) : 2.7, '#ff2100')
  if (hit > 0) glow(c, 0, -10, (9 * hit) / hitFlash, '#fff0a7')
  c.restore()
}

// ───── 尖刺墙 ─────
// TODO: 目前是程序绘制，墙身借用冲压机的铆接钢块。等 codex 额度恢复后换成正式素材
// （完好、开裂、将碎三档和碎块），尺寸按 spikeHalf × 2 宽、每段 spikeRow 高。
const spikeTiles = new Map<string, HTMLCanvasElement>()
const spikeCap = 9
const spikePad = 2
const spikeWidth = (spikeHalf + spikePad) * 2
// 一根锥形钢刺，从 (x, y) 朝 angle 方向伸出。
function spike(c: Pen, x: number, y: number, angle: number, length: number, half: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  const steel = c.createLinearGradient(0, -half, 0, half)
  steel.addColorStop(0, '#8d9296')
  steel.addColorStop(0.3, '#eef1ee')
  steel.addColorStop(0.55, '#8b8780')
  steel.addColorStop(1, '#2c2726')
  c.fillStyle = steel
  c.strokeStyle = '#120f10'
  c.lineWidth = 0.5
  c.beginPath()
  c.moveTo(-1, -half)
  c.lineTo(length, 0)
  c.lineTo(-1, half)
  c.closePath()
  c.fill()
  c.stroke()
  // 根部锈迹和刺尖的暗红。
  const rust = c.createLinearGradient(0, 0, length, 0)
  rust.addColorStop(0, '#6b3317c0')
  rust.addColorStop(0.42, '#6b331700')
  rust.addColorStop(0.72, '#7a141000')
  rust.addColorStop(1, '#8c1a14c8')
  c.fillStyle = rust
  c.fill()
  c.restore()
}
// wear 为破损程度：0 完好，1 开裂，2 将碎。
function spikeTile(rows: number, wear: number) {
  const key = `${rows}-${wear}`
  let tile = spikeTiles.get(key)
  if (tile) return tile
  const tall = rows * spikeRow
  tile = texture(spikeWidth, tall + spikeCap, c => {
    c.imageSmoothingQuality = 'high'
    const mid = spikeWidth / 2
    // 破损后断掉几根刺，留下短茬。
    const length = (i: number) => ((i * 5 + 3) % 7 < wear * 1.5 ? 2.6 : spikeHalf - spikeCore + 1.5)
    for (let i = 0; i < rows * 2; i++)
      for (const side of [-1, 1]) {
        const at = i * 2 + (side > 0 ? 1 : 0)
        spike(c, mid + side * (spikeCore - 1.5), spikeCap + (i + 0.5) * (spikeRow / 2), side < 0 ? Math.PI : 0, length(at), 4)
      }
    for (const dx of [-4, 0, 4]) spike(c, mid + dx, spikeCap + 1, -Math.PI / 2, dx && wear === 2 ? 3 : spikeCap - 1, 2.3)
    for (let i = 0; i < rows; i++) c.drawImage(atlas, 818, 432, 72, 119, mid - spikeCore, spikeCap + i * spikeRow, spikeCore * 2, spikeRow)
    box(c, mid - spikeCore, spikeCap, spikeCore * 2, tall, '#120e1259')
    // 两侧压暗，墙身显出厚度。
    const round = c.createLinearGradient(mid - spikeCore, 0, mid + spikeCore, 0)
    round.addColorStop(0, '#080a10a0')
    round.addColorStop(0.3, '#fff0d018')
    round.addColorStop(1, '#080a10b8')
    c.fillStyle = round
    c.fillRect(mid - spikeCore, spikeCap, spikeCore * 2, tall)
    // 裂缝：暗缝旁压一道亮边。
    for (let k = 0; k < wear * rows; k++) {
      const y = spikeCap + ((k * 37 + 11) % tall)
      // 从边缘向里裂开，越往里越细。
      const side = k % 2 ? 1 : -1
      const reach = spikeCore * (1.1 + ((k * 13) % 7) / 9)
      const at = (i: number, thick: number) => [mid + side * (spikeCore - (i / 4) * reach), y + Math.sin(k * 3.1 + i * 2.6) * 1.9 + i * 0.9 + thick * (1 - i / 4)] as const
      for (const [shift, color] of [[0.5, '#e0bd9080'], [0, '#08070b']] as const) {
        c.fillStyle = color
        c.beginPath()
        for (let i = 0; i <= 4; i++) c.lineTo(at(i, 0)[0], at(i, 0)[1] + shift)
        for (let i = 4; i >= 0; i--) c.lineTo(at(i, 1.5)[0], at(i, 1.5)[1] + shift)
        c.fill()
      }
    }
  })
  spikeTiles.set(key, tile)
  return tile
}
const rubbleTime = 0.9
export function drawSpikeWall(c: Pen, w: Pick<SpikeWall, 'x' | 'y' | 'rows' | 'life' | 'hit' | 'fallen'>) {
  const tall = w.rows * spikeRow
  if (w.life <= 0) {
    // 逐段炸开，翻滚着落地后淡出，只留一截断茬。
    const tile = spikeTile(w.rows, 2)
    const t = w.fallen
    c.drawImage(tile, 0, (spikeCap + tall - 4) * scale, tile.width, 4 * scale, w.x - spikeWidth / 2, w.y - 4, spikeWidth, 4)
    if (t > rubbleTime) return
    for (let i = 0; i < w.rows * 2; i++) {
      const row = i >> 1
      const side = i % 2 ? 1 : -1
      const h = spikeRow / 2
      const from = w.y - tall + row * spikeRow + (i % 2) * h + h / 2
      const y = Math.min(w.y - 3, from - (40 + ((i * 29) % 50)) * t + 330 * t * t)
      c.save()
      c.globalAlpha = Math.min(1, (rubbleTime - t) * 3)
      c.translate(w.x + side * (24 + ((i * 41) % 60)) * t, y)
      c.rotate(side * t * (3 + (i % 4)))
      c.drawImage(tile, 0, (spikeCap + row * spikeRow + (i % 2) * h) * scale, tile.width, h * scale, -spikeWidth / 2, -h / 2, spikeWidth, h)
      c.restore()
    }
    return
  }
  const wear = w.life > (spikeWallSpec.life * 2) / 3 ? 0 : w.life > spikeWallSpec.life / 3 ? 1 : 2
  const tile = spikeTile(w.rows, wear)
  const jolt = w.hit > 0 ? Math.sin(w.hit * 210) * 0.7 : 0
  c.save()
  c.translate(w.x + jolt - spikeWidth / 2, w.y - tall - spikeCap)
  c.drawImage(tile, 0, 0, spikeWidth, tall + spikeCap)
  if (w.hit > 0) {
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha = Math.min(1, w.hit / hitFlash) * 0.7
    c.drawImage(tile, 0, 0, spikeWidth, tall + spikeCap)
  }
  c.restore()
}

function conveyor(c: Pen, x: number, w: number, travel: number, cam: number, dir: number) {
  c.save()
  c.beginPath()
  c.rect(x, groundY, w, 17)
  c.clip()
  box(c, x, groundY, w, 17, '#100f12')
  const left = Math.max(0, cam - x),
    right = Math.min(w, cam + W - x)
  for (let i = Math.floor(left / 14) * 14; i < right; i += 14) wheel(c, x + i + 7, 224, 5.5, travel)
  // 滚筒轴承固定在机架上，带面和回程链反向运行。
  for (const side of [1, -1]) {
    const offset = (side * travel) % 96
    for (let i = Math.floor((left - offset) / 96) * 96 + offset; i < right; i += 96) {
      c.drawImage(links, x + i, side === 1 ? groundY : 229, 96, side === 1 ? 4 : 3)
      if (side === 1)
        for (let j = 0; j < 96; j += 32) {
          c.save()
          c.translate(x + i + j + 4, 217)
          c.scale(dir, 1)
          c.fillStyle = '#ffc24a'
          c.beginPath()
          c.moveTo(-4, -2)
          c.lineTo(0, -2)
          c.lineTo(4, 0)
          c.lineTo(0, 2)
          c.lineTo(-4, 2)
          c.lineTo(0, 0)
          c.fill()
          c.restore()
        }
    }
  }
  c.restore()
}

// 锤头两侧的警示灯向下打出光柱，地面亮斑与锤头投影就是落点，左右边缘与伤害范围一致。
function drawBeacon(c: Pen, x: number, y: number, target: number, r: number, age: number) {
  const pulse = 0.8 + 0.2 * Math.sin(age * 29)
  c.save()
  c.globalCompositeOperation = 'lighter'
  const beam = c.createLinearGradient(0, y, 0, groundY)
  beam.addColorStop(0, '#ff9a4a90')
  beam.addColorStop(1, '#ff541c38')
  c.fillStyle = beam
  for (let i = 0; i < 4; i++) {
    c.globalAlpha = pulse * 0.28
    c.beginPath()
    c.moveTo(x - r * 0.72 + i * 2, y - 2)
    c.lineTo(x + r * 0.72 - i * 2, y - 2)
    c.lineTo(target + r - i * 1.6, groundY)
    c.lineTo(target - r + i * 1.6, groundY)
    c.fill()
  }
  const spot = c.createLinearGradient(target - r - 3, 0, target + r + 3, 0)
  for (const [at, color] of [[0, '#ff6a2400'], [0.1, '#ff8a40f0'], [0.3, '#ff6a2470'], [0.7, '#ff6a2470'], [0.9, '#ff8a40f0'], [1, '#ff6a2400']] as const) spot.addColorStop(at, color)
  c.globalAlpha = pulse
  c.fillStyle = spot
  c.fillRect(target - r - 3, groundY - 2, 2 * r + 6, 4.5)
  c.restore()
  fallShadow(c, target - r * 0.72, r * 1.44, clamp01(age / ramLock))
}
// 横推预警：地面导轨灯从落点起朝横推方向依次点亮。
function drawRailLamps(c: Pen, from: number, sweep: number, age: number) {
  const dir = Math.sign(sweep)
  const count = Math.round(Math.abs(sweep) / 11)
  for (let i = 0; i < count; i++) {
    const at = from + dir * (6 + i * 11)
    box(c, at - 2.6, groundY - 1.6, 5.2, 2.4, '#17120f')
    const wave = 1 - ((age * 2.6 - i / count + 8) % 1)
    const lit = wave ** 3
    box(c, at - 1.8, groundY - 1.2, 3.6, 1.1, lit > 0.25 ? '#ffd9a0' : '#7a3c18')
    glow(c, at, groundY - 1, 2.5 + 7 * lit, lit > 0.25 ? '#ff7a24' : '#8a3410')
  }
}

// 缸座固定，锤头和活塞杆共用碰撞计算的下沿。只拉长镀铬杆的直线部分。
function piston(c: Pen, x: number, age: number, r: number, target = x, fall = 0, broken = false, impactAge = age, lift = 0) {
  const { warning, bottom } = ram(age)
  // 断电砸到地面，随后按 lift 升回原位。
  const slumped = bottom + (groundY - bottom) * fall
  const y = slumped + (ramTop - slumped) * lift
  const top = r === armHalf ? 13 : 0
  const head = r === armHalf ? 32 : 25
  // 机械臂用机头警示灯照出落点。
  const marked = warning && !broken && r === armHalf
  if (marked) {
    drawBeacon(c, x, y, target, r, age)
  }
  const mount = top + 17
  c.drawImage(atlas, 721, 298, 490, 75, x - r, mount, 2 * r, y - head - mount + 1)
  c.drawImage(atlas, 721, 87, 490, 184, x - r, top, 2 * r, 19)
  c.drawImage(atlas, 721, 402, 490, 315, x - r, y - head, 2 * r, head)
  if (marked) for (const side of [-1, 1]) glow(c, x + side * (r - 4), y - 6, 5 + Math.sin(age * 29 + side), '#ff5a1c')
  // 触地瞬间向两侧喷出铁屑。
  const t = impactAge - impactAt
  if (t >= 0 && t < 0.32 && !broken) {
    for (let i = 0; i < 18; i++) {
      const dx = (i % 2 ? 1 : -1) * (r * 0.7 + t * (35 + i * 7))
      const dy = t * (30 + ((i * 17) % 83)) - 245 * t * t
      if (dy > 0) box(c, x + dx, 214 - dy, 1.4, 0.7, i % 3 ? '#ff9339' : '#fff8c6')
    }
  }
}
export function millScenery(c: Pen, g: MillRun) {
  const t = g.time
  // 生产线顶部排气阀间歇泄压。
  for (const x of vents) {
    if (x < g.cam - 70 || x > g.cam + W + 60) continue
    const age = (t + x * 0.023) % 4
    if (age > 1.5) continue
    c.save()
    c.globalAlpha = Math.sin((age * Math.PI) / 1.5) * 0.5
    plume(c, x + age * 17, 126 - age * 12, t, 22, true)
    c.restore()
  }
  drawSites(c, g, sites, 0.66, props)
  for (const [x, w] of pools) if (x + w >= g.cam && x <= g.cam + W) drawPool(c, g, x, w)
}
// 天车轨道、钢水和池壁。
const railY = 47
function drawPool(c: Pen, g: MillRun, x: number, w: number) {
  box(c, x - 34, railY, w + 68, 5, '#19222b')
  box(c, x - 34, railY, w + 68, 0.8, '#7a8890')
  for (let i = x - 26; i < x + w + 34; i += 26) box(c, i, railY + 1.4, 1.2, 3, '#4a565e')
  for (const at of [x - 34, x + w + 28]) box(c, at, 0, 6, railY, '#19222b')
  const light = c.createLinearGradient(0, meltTop, 0, meltTop - 80)
  light.addColorStop(0, '#ff7a2470')
  light.addColorStop(1, '#ff5a1000')
  c.fillStyle = light
  c.fillRect(x, meltTop - 80, w, 80)
  c.save()
  c.beginPath()
  c.rect(x, meltTop - 3, w, H)
  c.clip()
  const drift = g.time * 7
  c.translate(-drift, Math.sin(g.time * 1.6) * 0.8)
  pave(c, melt, x + drift, meltTop, w, Math.max(x, g.cam) + drift, Math.min(x + w, g.cam + W) + drift)
  c.restore()
  // 缓慢鼓起又破开的气泡。
  for (let i = 0; i < w / 40; i++) {
    const age = (g.time * 0.45 + i * 0.37) % 1
    heatGlow(c, x + 18 + ((i * 83) % (w - 36)), meltTop + 3, 4 + age * 9, g.time + i, false, Math.sin(age * Math.PI) * 0.8)
  }
}
// 吊板由天车小车吊着走，钢索随板移动。
function drawSling(c: Pen, { x, y, w }: Platform, g: MillRun) {
  const mid = x + w / 2
  const joint = y - 62
  c.drawImage(craneTile('trolley'), mid - 17, railY - 7, 34, 26)
  box(c, mid - 1.6, railY + 14, 0.8, joint - railY - 20, '#a9b0b2')
  box(c, mid + 0.8, railY + 14, 0.8, joint - railY - 20, '#6d777b')
  c.strokeStyle = '#8d979b'
  c.lineWidth = 0.9
  c.beginPath()
  for (const side of [0.15, 0.85]) {
    c.moveTo(mid, joint + 6)
    c.lineTo(x + w * side, y - 4)
  }
  c.stroke()
  c.drawImage(craneTile('hook'), mid - 6, joint - 16, 12, 27)
  const h = (w * 220) / 940
  // 裁切框顶部是吊耳，板面在其下 78 像素。
  c.drawImage(craneTile('plate'), x, y - (w * 78) / 940, w, h)
  heatGlow(c, mid, y + h - 4, w * 0.42, g.time, false, 0.35)
}
const crane = {
  plate: [160, 32, 940, 220, 84],
  trolley: [168, 360, 504, 304, 43],
  hook: [892, 308, 172, 388, 12],
} as const
const craneTiles = new Map<string, HTMLCanvasElement>()
function craneTile(name: keyof typeof crane) {
  let tile = craneTiles.get(name)
  if (!tile) {
    const [x, y, w, h, width] = crane[name]
    tile = texture(width, (width * h) / w, k => {
      k.imageSmoothingQuality = 'high'
      cut(k, smelter, x, y, w, h, 0, 0, width, (width * h) / w)
    })
    craneTiles.set(name, tile)
  }
  return tile
}

export function drawFlamer(c: Pen, f: Pick<Flamer, 'x' | 'y' | 'face' | 'state' | 'wait' | 'hit' | 'travel'>, time: number, length = flameLength(f)) {
  const firing = f.state === 'light' || f.state === 'burn'
  const step = Math.floor(f.travel * 0.12) % 4
  c.save()
  c.translate(f.x, f.y)
  oval(c, 0, 0, 13, 1.8, '#07131588')
  c.scale(f.face, 1)
  pose(c, firing ? 'brace' : f.state === 'walk' && f.travel ? (['walk0', 'walk1', 'walk2', 'walk1'] as const)[step] : 'stand', f.hit > 0)
  c.translate(nozzle.x, -nozzle.y)
  // 点火时喷口的火苗越来越旺。
  if (f.state === 'light') flames(c, time, 2.5 + 3.5 * (1 - f.wait / flamerSpec.light))
  if (length) flameJet(c, time, length)
  c.restore()
}
export function millPlatform(c: Pen, p: Platform, g: MillRun) {
  if (p.type === SOLID) {
    deck(c, p.x, p.y, p.w, g.cam)
    if (p.y < groundY || pools.some(([x, w]) => x === p.x + p.w || x + w === p.x)) cliffs(c, p.x, p.y, p.w)
  } else if (p.y === slingY) drawSling(c, p, g)
  else drawPlatform(c, p.x, p.y, p.w, false, 'rusty')
}
export function millLine(c: Pen, g: MillRun) {
  for (const [x, w, speed] of belts)
    if (x + w >= g.cam && x <= g.cam + W) conveyor(c, x, w, g.time * speed, g.cam, Math.sign(speed))
  const [beltX, beltW] = bossBelt
  if (beltX <= g.cam + W) conveyor(c, beltX, beltW, g.beltTravel, g.cam, 1)
  presses.forEach(([x, i]) => {
    if (x < g.cam - 25 || x > g.cam + W + 25) return
    const age = pressAge(g.time, i)
    // 砸下前整台抖动，越临近幅度越大，不画红色提示。
    const power = pressShaking(age) ? 0.6 + 1.1 * Math.min(1, age + pressShake - ramLock) : 0
    c.save()
    c.translate(power * Math.sin(g.time * 97), power * 0.5 * Math.sin(g.time * 71))
    piston(c, x, age, pressHalf)
    c.restore()
  })
  for (const b of g.crawlers)
    if (b.life > 0 && b.x >= g.cam - 20 && b.x <= g.cam + 500) drawCrawler(c, b.x, b.y, b.wait, b.hit)
  for (const f of g.flamers) if (f.life > 0 && f.x >= g.cam - 120 && f.x <= g.cam + W + 120) drawFlamer(c, f, g.time, g.flameReach(f))
  for (const w of g.spikeWalls) if (w.x > g.cam - 60 && w.x < g.cam + W + 60) drawSpikeWall(c, w)
}

export function millBoss(c: Pen, g: MillRun) {
  if (g.cam + W <= g.layout.bossX) return
  grinder(c, g.layout.bossX, g)
  if (!g.finale) for (const s of g.slags) drawSlag(c, s, g.time)
}
function drawSlag(c: Pen, s: Slag, time: number) {
  if (s.burn) {
    // 落地后摊开燃烧，最后 0.3 秒冷却变暗。
    const power = Math.min(1, s.burn / 0.3)
    const spread = Math.min(1, 0.5 + (slagBurn - s.burn) * 4)
    const w = (slagHalf * 2 + 6) * spread
    c.save()
    c.globalAlpha = power
    heatGlow(c, s.x, s.y - 2, 26, time, false, 0.8)
    c.drawImage(puddle, s.x - w / 2, s.y - 2.6, w, 6)
    for (const dx of [-0.55, 0, 0.55]) {
      c.save()
      c.translate(s.x + dx * slagHalf * spread, s.y - 1)
      flames(c, time + dx * 3 + s.x, 4.2 * power)
      c.restore()
    }
    c.restore()
    return
  }
  // 飞行时火苗拖在后方。
  c.save()
  c.translate(s.x, s.y)
  heatGlow(c, 0, 0, 24, time, false, 1)
  c.save()
  c.rotate(Math.atan2(s.vy, s.vx) - Math.PI / 2)
  flames(c, time + s.spin, 6.5)
  c.restore()
  c.rotate(s.spin + time * 5)
  c.drawImage(lump, -8, -8, 16, 16)
  c.restore()
}
// 图谱也用它画静态插图，因此只取需要的字段。
export function grinder(
  c: Pen,
  bossX: number,
  g: Pick<MillRun, 'armX' | 'armFrom' | 'armAge' | 'flash' | 'finale'> &
    Partial<Pick<MillRun, 'armSweep' | 'phase' | 'time' | 'guns' | 'recoils' | 'cannonWait' | 'armed' | 'cannonPose' | 'slagWait'>>,
) {
  c.save()
  c.translate(bossX, 0)
  const sweep = g.armSweep ?? 0
  const pose = armPose(g.armFrom, g.armX, sweep, g.armAge)
  const hand = pose.x - bossX
  if (sweep && g.armAge < 1.83 && !g.finale) {
    const start = g.armX - bossX
    drawRailLamps(c, start + Math.sign(sweep) * armHalf, sweep, g.armAge)
  }
  const collapse = fortSink(g.finale)
  const fall = Math.min(1, Math.max(0, (g.finale - 0.55) / 0.42)) ** 2
  const lift = smooth(clamp01((g.finale - 1.9) / 1.6))
  // 冷库防火门在设备后方，断电后上卷，露出里面的冷库。
  box(c, 12, 17, 108, 198, '#09131e')
  const open = Math.max(0, collapse * 2 - 1)
  if (open) c.drawImage(vault, 12, doorTop, doorW, doorH)
  for (let i = 0; i < 12; i++) {
    const y = 17 + i * 16 - open * 165
    if (y > 0) c.drawImage(atlas, 615, 926, 625, 48, 12, y, 108, 16)
  }
  // 门板压暗，衬出前面的机身。
  if (open < 1) box(c, 12, doorTop, doorW, doorH - open * 165, '#07172477')
  c.drawImage(jamb, 12 - jambW + 2, doorTop, jambW, doorH)
  if (open) {
    const fog = c.createLinearGradient(0, groundY, 0, groundY - open * 85)
    fog.addColorStop(0, '#c2efff60')
    fog.addColorStop(1, '#6dbdff00')
    c.fillStyle = fog
    c.fillRect(12, groundY - open * 85, 108, open * 85)
    // 冷气贴着地面往外涌。
    c.save()
    c.globalAlpha = open * 0.5
    for (const x of [22, 58, 94]) plume(c, x, groundY - 3, (g.time ?? 0) + x, 17, true)
    c.restore()
  }
  for (let i = -360; i < 120; i += 120) c.drawImage(atlas, 611, 924, 633, 75, i, 0, 120, 17)
  c.drawImage(atlas, 745, 91, 440, 68, hand - 32, 3, 64, 12)
  for (const dx of [-23, 23]) wheel(c, hand + dx, 9, 5, hand)
  piston(c, hand, pose.age, armHalf, g.armX - bossX, fall, g.finale > 0, g.armAge, lift)
  // 核心在图集 (252,485)，下半部按受击圆心和地面锚点定标。
  const cx = coreX,
    cy = groundY - coreHeight
  const left = cx - ((252 - 15) * 120) / 675
  const scale = 120 / 675
  const seam = cy - (485 - 350) * scale
  const base = cy + (709 - 485) * scale
  c.save()
  c.beginPath()
  // 左侧留出炮管伸出的宽度。
  c.rect(-40, 0, 162, groundY)
  c.clip()
  // 机座底板随机体一起沉下去，不留一层台阶。
  c.drawImage(atlas, 611, 925, 632, 73, 0, base - 1 + collapse * (groundY - base + 1), 120, groundY - base + 1)
  const cannon = (i: number) => {
    const gun = g.guns?.[i]
    if (!gun) return
    drawCannon(c, cannonPivot, groundY + fortPortHeights[i], {
      gun,
      angle: g.cannonPose?.(i).angle ?? Math.PI,
      reach: cannonReach,
      recoil: g.finale ? 0 : (g.recoils?.[i] ?? 0),
      armed: !g.finale && (g.cannonWait ?? Infinity) < muzzleWarning && !!g.armed?.includes(i),
      time: g.time ?? 0,
    })
  }
  // 管路与反应炉分开破裂，一起沉入地面。
  if (collapse < 1) {
    c.save()
    c.translate(0, collapse * 200)
    c.translate(60, seam)
    c.rotate(-collapse * 0.48)
    c.drawImage(atlas, 15, 0, 675, 350, left - 60, 35 - seam, 120, seam - 35 + 0.2)
    c.translate(-60, -seam)
    cannon(0)
    c.restore()
    c.save()
    c.translate(60, base + collapse * 150)
    c.rotate(collapse * 0.24)
    c.drawImage(atlas, 15, 350, 675, 359, left - 60, seam - base, 120, base - seam)
    c.translate(-60, -base)
    cannon(1)
    c.restore()
  }
  if (!g.finale) {
    glow(c, cx, cy, coreRadius * (1.3 + 0.12 * Math.sin(g.armAge * 9)), '#ff2600')
    // 喷炉渣前炉顶冒烟，越来越亮。
    const heat = 1 - (g.slagWait ?? Infinity) / slagCharge
    if (heat > 0) {
      plume(c, slagMouth.x, slagMouth.y - 4, g.time ?? 0, 16 + heat * 10)
      heatGlow(c, slagMouth.x, slagMouth.y + 6, 16 + heat * 20, g.time ?? 0, false, heat)
      heatGlow(c, slagMouth.x, 94, 26, g.time ?? 0, false, heat)
    }
    if (g.phase) breach(c, 87, 139, g.time ?? 0, 9)
    if (g.phase === 2) breach(c, 32, 84, g.time ?? 0, 7)
    if (g.flash > 0) coreFlash(c, cx, cy, 24)
  }
  c.restore()
  c.restore()
}

// 战后演出的动态细节，motion 为已播放秒数。
export function millDebrief(c: Pen, motion: number) {
  for (let i = 0; i < 5; i++) plume(c, 70 + i * 83, 183, motion + i, 28, true)
  c.fillStyle = '#1c313e'
  c.font = 'bold 7px monospace'
  c.fillText('ORIGIN', 405, 125)
}
