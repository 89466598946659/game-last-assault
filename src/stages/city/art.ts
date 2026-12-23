import { H, W, groundY } from '../../game/constants'
import { fortSink } from '../../game/geometry'
import { BRIDGE, SOLID, type Platform } from '../../game/layout'
import { bossGunSpec, giantArmLife, spitterSpec } from '../../game/units'
import { box, cut, picture, texture, type Pen } from '../../render/art'
import { drawWater } from '../../render/effects'
import { drawIncoming } from '../../render/hud'
import { drawBridge, drawPlatform } from '../../render/props'
import { drawGunDamage, drawSites, plume, type Site } from '../../render/sites'
import { colossusPose, coreSize, leapHalf, moves, slamHalf, slamReach, stepTime, stompHalf, sweepBand, sweepReach, centerX, type Colossus, type ColossusPose } from './colossus'
import { floods, slabWarning, slabWidth } from './layout'
import { slabY, type CityRun } from './run'

const skyline = picture(new URL('../../../assets/scenery/city.webp', import.meta.url))
const street = picture(new URL('../../../assets/scenery/street.webp', import.meta.url), 1254)
const rock = picture(new URL('../../../assets/scenery/rock.webp', import.meta.url))
const mutants = picture(new URL('../../../assets/actors/mutants.webp', import.meta.url), 1536)
const giant = picture(new URL('../../../assets/actors/colossus.webp', import.meta.url), 1536)

// 街道摆件：原图裁切框和显示宽度。楼房按暗色预绘，退到人物后面。
const props = {
  flats: [44, 16, 340, 532, 124, 0.62],
  shop: [444, 108, 340, 440, 120, 0.62],
  hospital: [836, 288, 404, 260, 236, 0.86],
  sedan: [16, 688, 380, 136, 74, 0.86],
  ambulance: [424, 640, 388, 188, 84, 0.86],
  rubble: [836, 672, 408, 152, 96, 0.8],
  slab: [12, 1148, 440, 84, slabWidth, 1],
  lamp: [560, 848, 168, 392, 46, 0.8],
  roadblock: [784, 1116, 456, 124, 88, 0.86],
} as const
type Prop = keyof typeof props
// 预生成贴图时给已画内容罩一层颜色：黑色压暗，浅黄表示受击。不用画布滤镜，旧版 Safari 不支持。
function tint(c: Pen, width: number, height: number, color: string) {
  c.globalCompositeOperation = 'source-atop'
  box(c, 0, 0, width, height, color)
  c.globalCompositeOperation = 'source-over'
}
const dusk = (light: number) => `rgba(14,10,20,${1 - light})`
const struck = 'rgba(255,240,196,0.62)'
const tiles = {} as Record<Prop, HTMLCanvasElement>
const heightOf = (name: Prop) => (props[name][4] * props[name][3]) / props[name][2]

// 左端、着地高度。楼房排在最前，先画。
const scene: readonly (readonly [Prop, x: number, bottom: number])[] = [
  ['shop', 30, 215],
  ['flats', 330, 215],
  ['shop', 520, 215],
  ['flats', 750, 215],
  ['flats', 1172, 215],
  ['shop', 1400, 215],
  ['flats', 1683, 215],
  ['shop', 1960, 182],
  ['flats', 2578, 211],
  ['shop', 3160, 215],
  ['flats', 3533, 215],
  ['shop', 3840, 215],
  ['shop', 4242, 182],
  ['flats', 4437, 215],
  ['flats', 4602, 215],
  ['shop', 4740, 215],
  ['flats', 4872, 215],
  ['flats', 5112, 215],
  ['hospital', 5402, 215],
  ['lamp', 128, 215],
  ['sedan', 262, 215],
  ['roadblock', 690, 215],
  ['lamp', 1100, 215],
  ['sedan', 1440, 215],
  ['ambulance', 1590, 215],
  ['lamp', 1900, 215],
  ['sedan', 2030, 182],
  ['roadblock', 2152, 211],
  ['rubble', 2640, 211],
  ['roadblock', 3040, 211],
  ['lamp', 3390, 215],
  ['sedan', 3700, 178],
  ['roadblock', 3930, 215],
  ['ambulance', 4080, 215],
  ['lamp', 4400, 215],
  ['sedan', 4745, 215],
  ['ambulance', 5010, 215],
  ['lamp', 5268, 215],
]
// 沿用前几关的军用残骸，只放在封锁线。
const sites: readonly Site[] = [
  ['nest', 2965, 211, 80],
  ['checkpoint', 3250, 215, 140],
  ['carrier', 4120, 215, 112],
]

let ground: HTMLCanvasElement
let struckCar: HTMLCanvasElement
const groundTile = 240
export async function prepareCity() {
  await Promise.all([skyline, street, rock, mutants, giant].map(image => image.decode()))
  for (const name of Object.keys(props) as Prop[]) {
    const [x, y, w, h, width, light] = props[name]
    tiles[name] = texture(width, heightOf(name), c => {
      c.imageSmoothingQuality = 'high'
      cut(c, street, x, y, w, h, 0, 0, width, heightOf(name))
      if (light < 1) tint(c, width, heightOf(name), dusk(light))
    })
  }
  struckCar = texture(props.sedan[4], heightOf('sedan'), c => {
    c.drawImage(tiles.sedan, 0, 0, props.sedan[4], heightOf('sedan'))
    tint(c, props.sedan[4], heightOf('sedan'), struck)
  })
  for (const name of Object.keys(beasts) as Beast[]) {
    const [x, y, w, h, , size] = beasts[name]
    const paint = (hit: boolean) =>
      texture(w * size, h * size, c => {
        c.imageSmoothingQuality = 'high'
        cut(c, mutants, x, y, w, h, 0, 0, w * size, h * size)
        if (hit) tint(c, w * size, h * size, struck)
      })
    beastTiles[name] = [paint(false), paint(true)]
  }
  // 路面：岩石纹理放大压暗成碎石路基，左右镜像拼接避免接缝，上沿加路缘石。
  ground = texture(groundTile, 100, c => {
    const half = groundTile / 2
    c.drawImage(rock, rock.width * 0.4, rock.height * 0.55, rock.width * 0.22, rock.height * 0.3, 0, 0, half, 100)
    c.save()
    c.translate(groundTile, 0)
    c.scale(-1, 1)
    c.drawImage(rock, rock.width * 0.4, rock.height * 0.55, rock.width * 0.22, rock.height * 0.3, 0, 0, half, 100)
    c.restore()
    box(c, 0, 0, groundTile, 100, '#29262ea8')
    const shade = c.createLinearGradient(0, 0, 0, 70)
    shade.addColorStop(0, '#2a262c66')
    shade.addColorStop(1, '#0b0a10ea')
    c.fillStyle = shade
    c.fillRect(0, 0, groundTile, 100)
    box(c, 0, 0, groundTile, 3.4, '#77706b')
    box(c, 0, 0, groundTile, 0.8, '#b5a591')
    box(c, 0, 3.4, groundTile, 1.4, '#15131a')
    for (let x = 0; x < groundTile; x += 30) box(c, x, 0.8, 0.6, 2.6, '#3a363a')
  })
  limbs = {
    torso: limb([110, 0, 370, 508], torsoSize),
    upperArm: limb([676, 48, 228, 436], 0.1065),
    forearm: limb([1164, 40, 208, 464], 0.117),
    thigh: limb([160, 540, 256, 452], 0.0985),
    // 靴子单独一块，小腿倾斜时鞋底仍贴平地面。
    shin: limb([632, 532, 300, 326], 0.1),
    boot: limb([632, 812, 300, 198], 0.1),
    strap: limb([1104, 664, 320, 220], 0.1),
  }
}

export function cityBackground(c: Pen, { cam, camEnd, time }: CityRun) {
  const width = (H * skyline.width) / skyline.height
  c.drawImage(skyline, (-(width - W) * cam) / camEnd, 0, width, H)
  // 飘散的火星与灰烬。
  for (let i = 0; i < 40; i++) {
    const x = (((i * 83 - cam * 0.6 + time * 11) % W) + W) % W
    box(c, x, 240 - ((i * 73 + time * (12 + (i % 9))) % 230), 0.9, 1.3, i % 3 ? '#ffa35a90' : '#b8a8a870')
  }
}

export function cityScenery(c: Pen, g: CityRun) {
  for (const [name, x, bottom] of scene) {
    const width = props[name][4]
    if (x + width < g.cam || x > g.cam + W) continue
    // 楼房底部的杂草沉入地面，不留缝隙。
    c.drawImage(tiles[name], x, bottom - heightOf(name) + 2, width, heightOf(name))
    if (name === 'ambulance' && Math.floor(g.time * 4 + x) % 2) {
      const glow = c.createRadialGradient(x + 32, bottom - 39, 0, x + 32, bottom - 39, 16)
      glow.addColorStop(0, '#ff5a3cc0')
      glow.addColorStop(1, '#ff2a1000')
      c.fillStyle = glow
      c.fillRect(x + 16, bottom - 55, 32, 32)
    }
  }
  drawSites(c, g, sites, 0.8)
  for (const [x, w, y] of floods) if (x + w > g.cam && x < g.cam + W) drawBridge(c, x, y, w, g.time)
}
export function cityPlatform(c: Pen, p: Platform, g: CityRun) {
  if (g.slabs.some(slab => slab.deck === p)) {
    // 碎石堆托住落稳的楼板。
    const floor = p.y < 164 ? 211 : groundY
    c.drawImage(tiles.rubble, p.x + 2, floor - heightOf('rubble') + 1, props.rubble[4], heightOf('rubble'))
    slabBody(c, p.x, p.y)
    return
  }
  if (p.type !== SOLID) {
    drawPlatform(c, p.x, p.y, p.w, p.type === BRIDGE)
    return
  }
  c.save()
  c.beginPath()
  c.rect(p.x, p.y, p.w, H - p.y)
  c.clip()
  for (let x = Math.floor(Math.max(p.x, g.cam) / groundTile) * groundTile; x < Math.min(p.x + p.w, g.cam + W); x += groundTile)
    c.drawImage(ground, x, p.y, groundTile, 100)
  c.restore()
}
export function cityWater(c: Pen, g: CityRun) {
  for (const [x, w] of floods) if (x + w > g.cam && x < g.cam + W) drawWater(c, x, w, g.time)
}

function slabBody(c: Pen, x: number, y: number) {
  c.drawImage(tiles.slab, x, y - 1, slabWidth, heightOf('slab'))
}
// 红区贴地，两侧立边线，与第二关冲压机的预警一致。
function dangerZone(c: Pen, x: number, w: number, time: number, top = 60) {
  box(c, x, top, w, groundY - top, '#fe28161c')
  box(c, x, top, 0.8, groundY - top, '#ff5d50aa')
  box(c, x + w - 0.8, top, 0.8, groundY - top, '#ff5d50aa')
  c.save()
  c.globalAlpha = 0.55 + 0.3 * Math.sin(time * 26)
  box(c, x, groundY - 3, w, 3, '#ff4b26')
  c.restore()
}

export function cityMachinery(c: Pen, g: CityRun) {
  for (const slab of g.slabs) {
    if (slab.x + slabWidth < g.cam || slab.x > g.cam + W || slab.age < 0) continue
    if (slab.deck.timer < 0) continue
    dangerZone(c, slab.x, slabWidth, slab.age)
    // 落灰越来越密。
    const n = Math.floor((slab.age / slabWarning) * 18)
    for (let i = 0; i < n; i++) {
      const t = (slab.age * 1.7 + i * 0.137) % 1
      box(c, slab.x + ((i * 37) % slabWidth), t * t * groundY, 1.4, 2.4, '#d6c3a4b0')
    }
    slabBody(c, slab.x, slabY(slab))
  }
  for (const s of g.spitters)
    if (s.life > 0 && s.x > g.cam - 30 && s.x < g.cam + W + 30) drawSpitter(c, s, g.time)
  for (const k of g.climbers)
    if (k.life > 0 && k.x > g.cam - 30 && k.x < g.cam + W + 30) drawClimber(c, k, g.time)
  if (g.strayWarning) drawIncoming(c, g.cam + (g.reinforcementDir > 0 ? 6 : W - 6), g.reinforcementDir, g.time)
}

function oval(c: Pen, x: number, y: number, rx: number, ry: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  c.fill()
}
// 怪物图集的裁切框，后两项是脚底锚点的横坐标和显示比例。
const beasts = {
  idle: [40, 98, 440, 354, 250, 0.104],
  swell: [540, 86, 442, 366, 750, 0.104],
  spew: [1014, 110, 488, 346, 1240, 0.104],
  hang: [178, 514, 160, 488, 258, 0.074],
  drop: [526, 554, 428, 440, 730, 0.078],
  crawl: [950, 730, 564, 244, 1230, 0.074],
} as const
type Beast = keyof typeof beasts
const beastTiles = {} as Record<Beast, [normal: HTMLCanvasElement, hit: HTMLCanvasElement]>
function beast(c: Pen, name: Beast, hit: number, top = false) {
  const [x, , w, h, pivot, size] = beasts[name]
  c.drawImage(beastTiles[name][hit > 0 ? 1 : 0], (x - pivot) * size, top ? 0 : -h * size, w * size, h * size)
}
export function drawSpitter(
  c: Pen,
  s: { x: number; y: number; face: number; wait: number; kick: number; hit: number },
  time: number,
) {
  const glow = s.wait < spitterSpec.glow ? 1 - s.wait / spitterSpec.glow : 0
  c.save()
  c.translate(s.x, s.y)
  oval(c, 0, 0, 19, 2, '#07131588')
  c.scale(s.face, 1)
  // 呼吸起伏，脚底不动。
  c.scale(1, 1 + Math.sin(time * 2.4) * 0.012)
  if (glow) {
    const light = c.createRadialGradient(15, -24, 0, 15, -24, 10 + glow * 12)
    light.addColorStop(0, '#d8ff4acc')
    light.addColorStop(1, '#9ae81e00')
    c.fillStyle = light
    c.fillRect(-8, -47, 46, 46)
  }
  beast(c, s.kick > 0.25 ? 'spew' : glow ? 'swell' : 'idle', s.hit)
  c.restore()
}
export function drawClimber(
  c: Pen,
  k: { x: number; y: number; state: 'hang' | 'shake' | 'drop' | 'crawl'; face: number; travel: number; hit: number; wait: number },
  time: number,
) {
  c.save()
  c.translate(k.x + (k.state === 'shake' ? Math.sin(time * 60) * 1.2 : 0), k.y)
  c.scale(k.face, 1)
  if (k.state === 'crawl') {
    oval(c, 0, 0, 17, 1.7, '#07131588')
    // 单帧爬行，用起伏和前后摆动表现步态。
    c.translate(Math.sin(k.travel * 0.9) * 1.2, -Math.abs(Math.sin(k.travel * 0.9)) * 1.4)
    c.rotate(Math.sin(k.travel * 0.9) * 0.05)
    beast(c, 'crawl', k.hit)
  } else if (k.state === 'drop') beast(c, 'drop', k.hit)
  else {
    c.rotate(Math.sin(time * 1.8 + k.x) * 0.05)
    beast(c, 'hang', k.hit, true)
  }
  c.restore()
}
function drawAcid(c: Pen, a: CityRun['acid'][number]) {
  if (a.splash) {
    const t = 1 - a.splash / 0.35
    c.save()
    c.globalAlpha = 1 - t
    for (let i = 0; i < 7; i++) oval(c, a.x + (i - 3) * 4 * (0.4 + t), a.y - Math.sin((i * Math.PI) / 6) * 9 * t, 1.8, 1.5, '#a6e83c')
    c.restore()
    return
  }
  oval(c, a.x, a.y, 5.4, 5.4, '#16260a')
  oval(c, a.x, a.y, 4.3, 4.3, '#86d62c')
  oval(c, a.x - 1, a.y - 1, 1.9, 1.9, '#efffb8')
}

// ───── 巨像 ─────
// 部件原图朝右。锚点为原图坐标，按两个关节的位置旋转摆放。
type Limb = { image: HTMLCanvasElement; far: HTMLCanvasElement; x: number; y: number; w: number; h: number; size: number }
const torsoSize = 0.165
let limbs: Record<'torso' | 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'boot' | 'strap', Limb>
function limb([x, y, w, h]: readonly [number, number, number, number], size: number): Limb {
  // far 是远侧手脚用的压暗版本，拉开前后层次。
  const paint = (light: number) =>
    texture(w * size, h * size, c => {
      c.imageSmoothingQuality = 'high'
      cut(c, giant, x, y, w, h, 0, 0, w * size, h * size)
      if (light < 1) tint(c, w * size, h * size, dusk(light))
    })
  return { image: paint(1), far: paint(0.58), x, y, w, h, size }
}
type Spot = { x: number; y: number }
// 把部件的 from 锚点放到 a，并旋转到使 to 锚点指向 b。
function place(c: Pen, part: Limb, from: Spot, a: Spot, angle: number, far = false) {
  const { x, y, w, h, size } = part
  c.save()
  c.translate(a.x, a.y)
  c.rotate(angle)
  c.drawImage(far ? part.far : part.image, (x - from.x) * size, (y - from.y) * size, w * size, h * size)
  c.restore()
}
const heading = (a: Spot, b: Spot) => Math.atan2(b.y - a.y, b.x - a.x)
const span = (c: Pen, part: Limb, from: Spot, to: Spot, a: Spot, b: Spot, far: boolean) =>
  place(c, part, from, a, heading(a, b) - heading(from, to), far)
// 各部件两端的关节，原图坐标。
const joints = {
  hip: { x: 301, y: 480 },
  shoulder: [{ x: 828, y: 102 }, { x: 794, y: 440 }],
  elbow: [{ x: 1272, y: 96 }, { x: 1297, y: 435 }],
  thigh: [{ x: 311, y: 588 }, { x: 273, y: 935 }],
  knee: [{ x: 748, y: 590 }, { x: 735, y: 850 }],
  ankle: { x: 735, y: 868 },
  strap: { x: 1250, y: 716 },
}
export function drawColossus(c: Pen, pose: ColossusPose, g: Pick<CityRun, 'guns' | 'flash' | 'time'> & { finale?: number }) {
  const { dir } = pose
  // 一律按朝右摆放，朝左时整体镜像。
  const flip = ({ x, y }: Spot) => ({ x: x * dir, y })
  const arm = (i: number) => {
    const { shoulder, elbow, hand } = pose.arms[i]
    span(c, limbs.upperArm, joints.shoulder[0], joints.shoulder[1], flip(shoulder), flip(elbow), i === 1)
    if (g.guns[i].life > 0) span(c, limbs.forearm, joints.elbow[0], joints.elbow[1], flip(elbow), flip(hand), i === 1)
  }
  const leg = (i: number) => {
    const { hip, knee, ankle } = pose.legs[i]
    place(c, limbs.boot, joints.ankle, flip(ankle), 0, i === 1)
    span(c, limbs.shin, joints.knee[0], joints.knee[1], flip(knee), flip(ankle), i === 1)
    span(c, limbs.thigh, joints.thigh[0], joints.thigh[1], flip(hip), flip(knee), i === 1)
  }
  c.save()
  c.scale(dir, 1)
  arm(1)
  leg(1)
  leg(0)
  place(c, limbs.torso, joints.hip, flip(pose.hip), pose.lean * dir)
  arm(0)
  place(c, limbs.strap, joints.strap, flip(pose.arms[0].shoulder), pose.lean * dir)
  c.restore()
  const { x, y } = pose.core
  const r = coreSize * (1.35 + Math.sin(g.time * 7) * 0.12) + (g.flash > 0 ? 7 : 0)
  const light = c.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, g.flash > 0 ? '#ffffff' : '#fff0c0dd')
  light.addColorStop(0.3, '#ff4a1cb0')
  light.addColorStop(1, '#ff200000')
  c.save()
  // 击倒后核心逐渐熄灭。
  c.globalAlpha *= Math.max(0, 1 - (g.finale ?? 0) / 1.6)
  c.fillStyle = light
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
  for (const i of [0, 1]) {
    const { elbow } = pose.arms[i]
    drawArmDamage(c, g, i, elbow)
  }
}
function drawArmDamage(c: Pen, g: Pick<CityRun, 'guns' | 'time'>, i: number, { x, y }: Spot) {
  // 共用炮口的受损效果，按手臂血量折算。
  const gun = g.guns[i]
  drawGunDamage(c, { ...gun, life: (gun.life * bossGunSpec.life) / giantArmLife }, g.time, [x, y], [x, y])
}
function drawCar(c: Pen, x: number, y: number, angle: number, hit: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.drawImage(hit > 0 ? struckCar : tiles.sedan, -28, -10, 56, 20)
  c.restore()
}
// 各招式的预警：红区标出伤害范围。
function telegraph(c: Pen, b: Colossus, time: number) {
  const x = centerX(b)
  if (b.move === 'walk' && b.to !== b.from) {
    c.save()
    c.globalAlpha = 0.35 + 0.5 * Math.min(1, b.age / stepTime)
    oval(c, b.to, groundY, stompHalf, 3, '#ff3a1c')
    c.restore()
  }
  if (b.move === 'slam' && b.age < moves.slam.hit) dangerZone(c, x + b.dir * slamReach - slamHalf, slamHalf * 2, time, 150)
  if (b.move === 'leap' && b.lockX !== undefined && b.age < moves.leap.hit) dangerZone(c, b.lockX - leapHalf, leapHalf * 2, time, 100)
  if (b.move === 'throw' && b.lockX !== undefined && b.age < moves.throw.hit) dangerZone(c, b.lockX - slamHalf, slamHalf * 2, time, 150)
  if (b.move === 'sweep' && b.age < moves.sweep.hit) {
    const [top, bottom] = sweepBand
    c.save()
    c.globalAlpha = 0.5 + 0.3 * Math.sin(time * 26)
    box(c, b.dir > 0 ? x : x - sweepReach, groundY - top, sweepReach, top - bottom, '#ff3a1c55')
    box(c, b.dir > 0 ? x : x - sweepReach, groundY - bottom, sweepReach, 1, '#ff6a45')
    c.restore()
  }
}
export function cityBoss(c: Pen, g: CityRun) {
  for (const a of g.acid) drawAcid(c, a)
  if (g.cam + W < g.layout.length - 200) return
  const b = g.giant
  if (g.inFort && !g.finale) telegraph(c, b, g.time)
  const pose = colossusPose(b, g.time, g.finale)
  if (b.move === 'throw' && b.age > 0.3 && b.age < moves.throw.hit && g.guns[1].life > 0) drawCar(c, pose.arms[1].hand.x, pose.arms[1].hand.y - 8, 0, 0)
  c.save()
  c.globalAlpha = 1 - 0.25 * fortSink(g.finale)
  drawColossus(c, pose, g)
  c.restore()
  for (const car of g.cars) {
    dangerZone(c, car.target - slamHalf, slamHalf * 2, g.time, 150)
    drawCar(c, car.x, car.y, car.age * 5 * Math.sign(car.vx || 1), car.hit)
  }
}

// 战后演出的动态细节，motion 为已播放秒数。
export function cityDebrief(c: Pen, motion: number) {
  plume(c, 96, 150, motion, 24)
  plume(c, 210, 168, motion + 2, 20, true)
}
