import { H, clamp01, waterSurface } from '../game/constants'
import type { Player } from '../game/player'
import { GuardKind } from '../game/units'
import { drawFlash } from './effects'
import { brighten, cut, load, picture, texture, type Pen } from './art'

// 各兵种独立图集。裁切框、脚底锚点和枪口使用原图坐标，同一兵种可跨关卡复用。
type Frame = [
  left: number,
  top: number,
  right: number,
  bottom: number,
  pivot: number,
  muzzleX: number,
  muzzleY: number,
]
// partner 只有玩家图集填写，决定换哪套队伍色；敌兵图集留空，按原色绘制。
type Actor = { image: HTMLImageElement; frames: Frame[]; size: number; partner?: boolean; dye?: (ctx: Pen) => void }
const patrol: Actor = {
  image: picture(new URL('../../assets/actors/patrol.webp', import.meta.url), 1254),
  size: 0.091,
  frames: [
    [100, 0, 370, 406, 193, 352, 76],
    [500, 0, 780, 406, 600, 764, 85],
    [920, 0, 1195, 312, 1010, 1182, 80],
    [36, 425, 393, 813, 194, 374, 525],
    [510, 425, 790, 814, 597, 777, 527],
    [885, 425, 1200, 819, 1023, 1188, 526],
    [40, 836, 400, 1236, 194, 373, 948],
    [510, 836, 800, 1238, 598, 777, 947],
    [885, 836, 1200, 1239, 1023, 1187, 947],
  ],
}
const kneelingPatrol: Actor = {
  image: picture(new URL('../../assets/actors/patrol-kneel.webp', import.meta.url), 1254),
  size: 0.023,
  frames: [[32, 72, 1228, 1186, 515, 1218, 482]],
}
const kneelingDown: Actor = {
  image: picture(new URL('../../assets/actors/patrol-kneel-down.webp', import.meta.url), 1254),
  size: 0.023,
  frames: [[32, 136, 1216, 1192, 515, 1201, 872]],
}
const runner: Actor = {
  image: picture(new URL('../../assets/actors/runner.webp', import.meta.url), 1254),
  size: 0.086,
  frames: [
    [50, 0, 380, 418, 201, 369, 70],
    [450, 0, 790, 418, 600, 777, 81],
    [880, 0, 1240, 355, 1030, 1229, 80],
    [22, 425, 420, 821, 205, 409, 528],
    [484, 425, 830, 812, 615, 822, 529],
    [893, 425, 1245, 823, 1040, 1235, 528],
    [22, 838, 430, 1236, 205, 402, 945],
    [475, 838, 830, 1238, 616, 818, 945],
    [891, 838, 1244, 1243, 1040, 1230, 945],
  ],
}
// 第五关的雪地兵与原兵种共用图片、枪口和遮罩，只在预生成贴图时换色。
const dyed = (actor: Actor, dye: (ctx: Pen) => void): Actor => ({ ...actor, dye, frames: actor.frames.map(f => [...f]) })
const wardrobe = (dye?: (ctx: Pen) => void) =>
  [patrol, kneelingPatrol, kneelingDown, runner].map(actor => (dye ? dyed(actor, dye) : actor))
// 士兵的服装，序号即 look：0 原色，1 雪地服，2 第六关的实验室安保。
const uniforms = [wardrobe(), wardrobe(winterize), wardrobe(armorize)]
// 感染市民不拿枪，枪口坐标不使用，填 0。
const zombie: Actor = {
  image: picture(new URL('../../assets/actors/infected.webp', import.meta.url), 1254),
  size: 0.096,
  frames: [
    [117, 5, 289, 402, 185, 0, 0],
    [445, 129, 704, 402, 580, 0, 0],
    [782, 33, 1237, 364, 960, 0, 0],
    [67, 428, 390, 806, 190, 0, 0],
    [507, 424, 760, 806, 590, 0, 0],
    [875, 424, 1186, 806, 995, 0, 0],
    [75, 844, 380, 1228, 193, 0, 0],
    [512, 843, 759, 1221, 587, 0, 0],
    [871, 841, 1190, 1227, 995, 0, 0],
  ],
}
const zombieWoman: Actor = {
  image: picture(new URL('../../assets/actors/infected-woman.webp', import.meta.url), 1254),
  size: 0.092,
  frames: [
    [108, 2, 290, 408, 185, 0, 0],
    [434, 114, 706, 404, 580, 0, 0],
    [770, 30, 1246, 364, 960, 0, 0],
    [62, 426, 398, 808, 190, 0, 0],
    [494, 422, 774, 812, 600, 0, 0],
    [866, 418, 1194, 808, 1000, 0, 0],
    [70, 838, 390, 1232, 193, 0, 0],
    [502, 838, 770, 1224, 600, 0, 0],
    [862, 842, 1202, 1232, 995, 0, 0],
  ],
}
// 感染者的外貌，序号即 look：0 男，1 女，2、3 为第六关穿白大褂的研究员。
const crowd = [zombie, zombieWoman, dyed(zombie, winterize), dyed(zombieWoman, winterize)]
export const hero: Actor = {
  image: picture(new URL('../../assets/actors/hero.webp', import.meta.url)),
  size: 0.092,
  partner: false,
  frames: [
    [110, 0, 370, 411, 188, 360, 71],
    [380, 272, 870, 409, 625, 862, 350],
    [920, 0, 1235, 326, 1020, 1224, 80],
    [8, 418, 403, 815, 196, 389, 519],
    [510, 418, 815, 816, 610, 803, 524],
    [887, 418, 1235, 816, 1038, 1222, 520],
    [8, 833, 412, 1239, 196, 395, 943],
    [514, 833, 817, 1243, 610, 807, 945],
    [885, 833, 1236, 1246, 1038, 1223, 943],
  ],
}
// 正上、正下瞄准。图集右侧的两张斜射图双腿是跨步，不再使用。
const aim: Actor = {
  image: picture(new URL('../../assets/actors/aim.webp', import.meta.url), 1254),
  size: 0.074,
  partner: false,
  frames: [
    [205, 0, 440, 660, 316, 374, 7],
    [165, 692, 466, 1176, 312, 335, 1168],
  ],
}
export const partnerBody: Actor = {
  image: picture(new URL('../../assets/actors/partner.webp', import.meta.url)),
  size: 0.092,
  partner: true,
  frames: [
    [98, 0, 370, 412, 182, 357, 77],
    [380, 270, 875, 412, 625, 865, 351],
    [925, 0, 1240, 326, 1020, 1226, 85],
    [4, 422, 400, 818, 186, 379, 524],
    [510, 422, 815, 820, 602, 801, 529],
    [885, 422, 1240, 820, 1038, 1228, 526],
    [4, 834, 410, 1239, 193, 386, 947],
    [510, 834, 815, 1244, 607, 800, 953],
    [880, 834, 1240, 1244, 1032, 1228, 948],
  ],
}
const partnerAim: Actor = {
  image: picture(new URL('../../assets/actors/partner-aim.webp', import.meta.url), 1254),
  size: 0.074,
  partner: true,
  frames: [
    [170, 0, 440, 662, 316, 374, 7],
    [160, 670, 466, 1176, 312, 335, 1168],
  ],
}
// 站定斜射图集：斜上、斜下。由斜射跑动图的上半身接站立图的双腿拼成，靠墙斜射时才不像在跑。
const heroStand: Actor = {
  image: picture(new URL('../../assets/actors/hero-stand.webp', import.meta.url), 880),
  size: 0.092,
  partner: false,
  frames: [
    [90, 0, 360, 425, 170, 344, 6],
    [530, 10, 805, 425, 610, 788, 197],
  ],
}
const partnerStand: Actor = {
  image: picture(new URL('../../assets/actors/partner-stand.webp', import.meta.url), 880),
  size: 0.092,
  partner: true,
  frames: [
    [80, 0, 360, 425, 170, 345, 6],
    [530, 10, 795, 425, 610, 780, 207],
  ],
}
// 斜射跑动图集：上排斜上、下排斜下，各四个步态。静止时用上面的站定图集，腾空用下面的腾空图集。
const heroRun: Actor = {
  image: picture(new URL('../../assets/actors/hero-diagonal.webp', import.meta.url), 1774),
  size: 0.092,
  partner: false,
  frames: [
    // 两排的第 1、3 帧分别是枪套腿后蹬、前伸。
    [20, 0, 440, 439, 219, 401, 16],
    [560, 0, 840, 441, 641, 825, 16],
    [890, 0, 1315, 436, 1084, 1266, 19],
    [1360, 0, 1720, 441, 1519, 1705, 16],
    [20, 452, 445, 869, 220, 406, 650],
    [560, 452, 840, 874, 639, 825, 659],
    [890, 452, 1315, 868, 1080, 1269, 665],
    [1360, 452, 1720, 875, 1517, 1707, 665],
  ],
}
const partnerRun: Actor = {
  image: picture(new URL('../../assets/actors/partner-diagonal.webp', import.meta.url), 1774),
  size: 0.09,
  partner: true,
  frames: [
    [20, 0, 420, 443, 204, 394, 13],
    [550, 0, 852, 444, 648, 837, 14],
    [900, 0, 1304, 437, 1094, 1280, 11],
    [1380, 0, 1740, 443, 1532, 1721, 11],
    [15, 455, 425, 881, 200, 381, 650],
    [550, 455, 846, 882, 642, 820, 652],
    [895, 455, 1305, 876, 1087, 1266, 651],
    [1380, 455, 1730, 879, 1528, 1710, 652],
  ],
}
// 腾空瞄准图集：斜上、斜下、正上，双腿与平射跳跃一样蜷起。正下射沿用瞄准图集，那张本来就是蜷腿。
const heroAir: Actor = {
  image: picture(new URL('../../assets/actors/hero-air.webp', import.meta.url), 1152),
  size: 0.125,
  partner: false,
  frames: [
    [0, 0, 384, 336, 144, 267, 63],
    [384, 0, 768, 336, 528, 693, 253],
    [768, 0, 1152, 336, 912, 933, 9],
  ],
}
const partnerAir: Actor = {
  image: picture(new URL('../../assets/actors/partner-air.webp', import.meta.url), 1152),
  size: 0.125,
  partner: true,
  frames: [
    [0, 0, 384, 336, 144, 267, 64],
    [384, 0, 768, 336, 528, 693, 255],
    [768, 0, 1152, 336, 912, 933, 8],
  ],
}
const actors = [hero, ...uniforms.flat(), ...crowd, aim, partnerBody, partnerAim, heroStand, partnerStand, heroRun, partnerRun, heroAir, partnerAir]
// 只处理缓存中的布料色域，避免改变皮肤、枪械和透明遮罩。
function uniform(ctx: Pen, partner: boolean) {
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]
    if (partner) {
      // 红布的绿、蓝分量接近。偏橙的肤色不参与换色。
      const red = r - Math.max(g, b)
      if (red <= 0) continue
      const weight = Math.min(1, Math.max(0, 2 - 5 * (g - b) / red))
      // 旧军布的赭黄，不用亮黄。
      d[i] = r - red * 0.04 * weight
      d[i + 1] = g + red * 0.63 * weight
      d[i + 2] = b + red * 0.1 * weight
    } else {
      const tint = Math.min(g, b) - r
      if (tint <= 0) continue
      // 褪色的钢蓝，只略微偏蓝。
      d[i] = r + tint * 0.3
      d[i + 1] = g - tint * 0.02
      d[i + 2] = b + tint * 0.12
    }
  }
  ctx.putImageData(pixels, 0, 0)
}

// 军服换成灰白色，保留肤色和深色的枪械、靴子。
function winterize(ctx: Pen) {
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const light = r * 0.3 + g * 0.59 + b * 0.11
    const skin = clamp01(((r - b) / Math.max(r, 1) - 0.42) * 6) * clamp01((light - 70) / 30)
    const weight = clamp01((light - 26) / 34) * (1 - skin)
    const pale = Math.min(236, 62 + light * 1.35)
    d[i] = r + (pale * 0.95 - r) * weight
    d[i + 1] = g + (pale - g) * weight
    d[i + 2] = b + (Math.min(255, pale * 1.06) - b) * weight
  }
  ctx.putImageData(pixels, 0, 0)
}

// 第六关的安保：冷灰色制服，与主角的蓝裤子区分开，保留肤色。
function armorize(ctx: Pen) {
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const light = r * 0.3 + g * 0.59 + b * 0.11
    const skin = clamp01(((r - b) / Math.max(r, 1) - 0.42) * 6) * clamp01((light - 70) / 30)
    const weight = clamp01((light - 14) / 26) * (1 - skin)
    d[i] = r + (light * 1.12 + 10 - r) * weight
    d[i + 1] = g + (light * 1.34 + 16 - g) * weight
    d[i + 2] = b + (Math.min(255, light * 1.4 + 22) - b) * weight
  }
  ctx.putImageData(pixels, 0, 0)
}

const portraits = new Map<boolean, HTMLCanvasElement>()
function portraitIcon(partner: boolean) {
  let icon = portraits.get(partner)
  if (!icon) {
    icon = texture(16, 16, (ctx) => {
      if (partner) ctx.drawImage(partnerBody.image, 108, 0, 116, 116, 0, 0, 16, 16)
      else ctx.drawImage(hero.image, 145, 0, 105, 104, 0, 0, 16, 16)
      uniform(ctx, partner)
    })
    portraits.set(partner, icon)
  }
  return icon
}
export function portrait(c: Pen, x: number, y: number, partner: boolean) {
  c.drawImage(portraitIcon(partner), x, y, 16, 16)
}

// 剧情页与图谱用的半身像：取站立帧的头肩部分，换色规则与战场一致。
export function bust(partner: boolean, size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.filter = 'brightness(1.18) saturate(1.2)'
  if (partner) ctx.drawImage(partnerBody.image, 100, 0, 176, 176, 0, 4, size, size)
  else ctx.drawImage(hero.image, 118, 0, 176, 176, 0, 4, size, size)
  ctx.filter = 'none'
  uniform(ctx, partner)
  return canvas
}

// 封面放大站姿，按原图精度单独缓存。
const coverZoom = 3
// 封面人物按背景的落日打光：背光的左侧偏冷偏暗，朝火光的右侧染暖色。不加轮廓光，否则像贴上去的。
function dusk(c: Pen, width: number, height: number) {
  c.globalCompositeOperation = 'source-atop'
  const light = c.createLinearGradient(0, 0, width, 0)
  light.addColorStop(0.1, '#06121a9c')
  light.addColorStop(0.42, '#0a141852')
  light.addColorStop(0.62, '#ff8a3614')
  light.addColorStop(1, '#ff7a2852')
  c.fillStyle = light
  c.fillRect(0, 0, width, height)
  const ground = c.createLinearGradient(0, height * 0.55, 0, height)
  ground.addColorStop(0, '#05090b00')
  ground.addColorStop(1, '#05090bc0')
  c.fillStyle = ground
  c.fillRect(0, 0, width, height)
  c.globalCompositeOperation = 'source-over'
}
// 玩家贴图四周留白，容纳轮廓光。
const glow = 4
const sprites = new WeakMap<Frame, Map<string, HTMLCanvasElement>>()
// 抓吊索的姿势取腾空正上射的那一帧，双手本就举在头顶，抠掉步枪即可。坐标为图集坐标，两名主角共用。
const rifle = [
  [888, 0], [940, 0], [940, 50], [927, 51], [923, 56], [919, 61], [919, 66], [924, 69], [924, 83], [922, 86], [922, 108], [915, 109],
  [907, 112], [905, 120], [905, 128], [903, 137], [896, 148], [886, 149], [890, 141], [895, 125], [895, 117], [888, 106],
] as const
function unarmed(actor: Actor, [l, t, r, b]: Frame) {
  const canvas = document.createElement('canvas')
  canvas.width = r - l
  canvas.height = b - t
  const c = canvas.getContext('2d')!
  cut(c, actor.image, l, t, r - l, b - t, 0, 0, r - l, b - t)
  c.translate(-l, -t)
  // 弹匣挡住的一小块前臂补上肤色。
  c.globalCompositeOperation = 'source-atop'
  c.fillStyle = '#b57c50'
  c.fillRect(922, 89, 13, 17)
  c.globalCompositeOperation = 'destination-out'
  c.beginPath()
  for (const [x, y] of rifle) c.lineTo(x, y)
  c.fill()
  return canvas
}
function sprite(actor: Actor, frame: Frame, zoom = 1, hit = false, cover = false, hang = false) {
  let variants = sprites.get(frame)
  if (!variants) {
    variants = new Map()
    sprites.set(frame, variants)
  }
  const variant = zoom + (hang ? 'hang' : cover ? 'cover' : hit ? 'hit' : 'normal')
  let image = variants.get(variant)
  if (!image) {
    const [l, t, r, b] = frame
    const s = actor.size
    const player = actor.partner !== undefined
    const margin = player ? glow : 0
    const width = (r - l) * s,
      height = (b - t) * s
    image = texture((width + margin * 2) * zoom, (height + margin * 2) * zoom, (ctx) => {
      ctx.scale(zoom, zoom)
      if (player && !cover) {
        ctx.shadowColor = '#ffdd9c99'
        ctx.shadowBlur = 5
      }
      if (hit) ctx.filter = 'brightness(2.5)'
      else if (player && !cover) ctx.filter = 'brightness(1.24) saturate(1.23)'
      // 城区背景偏暗，感染者稍微提亮。
      else if (crowd.includes(actor)) ctx.filter = 'brightness(1.3)'
      if (hang) ctx.drawImage(unarmed(actor, frame), margin, margin, width, height)
      else cut(ctx, actor.image, l, t, r - l, b - t, margin, margin, width, height)
      // 原色军服在丛林、钢厂和峡谷里都比背景暗，提亮后才分得清。换色的服装已经够亮。
      if (!hit && uniforms[0].includes(actor)) brighten(ctx, 1.4)
    })
    if (actor.partner !== undefined) uniform(image.getContext('2d')!, actor.partner)
    if (actor.dye && !hit) actor.dye(image.getContext('2d')!)
    if (cover) dusk(image.getContext('2d')!, (r - l) * actor.size + glow * 2, (b - t) * actor.size + glow * 2)
    variants.set(variant, image)
  }
  return image
}

// 首页封面上的两名主角。
export function prepareCover() {
  for (const body of [hero, partnerBody]) sprite(body, body.frames[0], coverZoom, false, true)
}
// 加载时生成全部人物贴图、受击遮罩和头像。换色与遮罩要逐像素读取，放到战斗中首次出现时会掉帧。
// 新增图集只需加入 actors。
export async function prepareActors() {
  await load(...actors.map(a => a.image))
  for (const actor of actors) {
    for (const frame of actor.frames) {
      sprite(actor, frame)
      if (!actor.dye) mask(actor, frame)
    }
    // 每套图集之间让出主线程，避免加载时页面长时间无响应。
    await new Promise((done) => setTimeout(done))
  }
  for (const body of [hero, partnerBody]) sprite(body, body.frames[0], coverZoom)
  for (const body of [heroAir, partnerAir]) sprite(body, body.frames[2], 1, false, false, true)
  for (const partner of [false, true]) portraitIcon(partner)
}

export type Pose = {
  aimDown?: boolean
  kind?: GuardKind
  time: number
  step?: number
  air?: number
  low?: boolean
  partner?: boolean
  hit?: boolean
  // 首页封面专用的落日打光。
  cover?: boolean
  // 双手抓着吊索，不持枪。
  hang?: boolean
  kick?: number
  // 感染者前扑前压低身体。
  coil?: boolean
  // 外貌序号，含义见 uniforms 和 crowd。
  look?: number
  landing?: number
}
// 每累计一格 step（4 像素）前进的帧数。玩家跑得快，按用户反馈放慢迈腿，敌人不变。
export const playerCadence = 0.28,
  enemyCadence = 0.65
// 按姿势选出兵种图集和帧：趴下、空中、跑动、站立；玩家斜向或上下瞄准时换用瞄准、斜射跑动或腾空图集。
function framing(angle: number, p: Pose): [Actor, number] {
  const [standing, kneeling, kneelingLow, running] = uniforms[p.kind === GuardKind.infected ? 0 : (p.look ?? 0)]
  if (p.kind === GuardKind.kneel) return [p.aimDown ? kneelingLow : kneeling, 0]
  if (p.kind === GuardKind.infected)
    return [crowd[p.look ?? 0], p.air !== undefined ? 2 : p.coil ? 1 : p.step !== undefined ? 3 + (Math.floor(p.step * enemyCadence) % 6) : 0]
  if (p.hang) return [p.partner ? partnerAir : heroAir, 2]
  let actor = p.kind === GuardKind.runner ? running : p.kind === GuardKind.patrol ? standing : p.partner ? partnerBody : hero
  let frame = p.low ? 1 : p.air !== undefined ? 2 : p.step !== undefined ? 3 + (Math.floor(p.step * (p.kind ? enemyCadence : playerCadence)) % 6) : 0
  if (p.kind && p.kick && p.air === undefined) frame = 1
  if (!p.kind && !p.low && Math.abs(angle) > 0.5) {
    if (p.step !== undefined && p.air === undefined && Math.abs(angle) < 1.2) {
      // 与六帧平跑保持相同的跨步周期。
      const phase = Math.floor(p.step * playerCadence * 4 / 6) % 4
      return [p.partner ? partnerRun : heroRun, (angle > 0 ? 4 : 0) + phase]
    }
    const steep = Math.abs(angle) >= 1.2
    if (p.air !== undefined && !(steep && angle > 0)) return [p.partner ? partnerAir : heroAir, steep ? 2 : angle > 0 ? 1 : 0]
    actor = steep ? (p.partner ? partnerAim : aim) : p.partner ? partnerStand : heroStand
    frame = angle > 0 ? 1 : 0
  }
  return [actor, frame]
}
// 两张蹲射图的枪管分别向下约 11° 和 42°。
function barrelAngle(p: Pose, angle: number) {
  if (p.kind === GuardKind.kneel) return p.aimDown ? 0.74 : 0.19
  return p.kind ? 0 : angle
}
// 当前姿势下枪口的世界坐标，子弹从这里射出，与 soldier 画出的枪口火光重合。
// 注意：子弹出生点必须用这里的枪口坐标，不能用角色中心或 aimY 估算，否则弹道和枪口会错位。
// 调用时传入的姿势要和绘制时完全一致（玩家统一用 Player.pose），换帧或换图集后枪口会跟着变。
export function muzzle(x: number, y: number, dir: number, angle: number, p: Pose) {
  const [actor, frame] = framing(angle, p)
  const [, , , b, pivot, mx, my] = actor.frames[frame]
  const s = actor.size
  return {
    x: x + dir * ((mx - pivot) * s - (p.kick ?? 0) * 0.8),
    y: y + (p.landing ? 0.6 : 0) + (my - b) * s,
  }
}
// 河水盖在人物身上。水面以下的身体再半透明补画一遍，趴进水里也找得到自己。在河水之后画。
export function drawWaders(c: Pen, g: { players: readonly Player[]; time: number }) {
  for (const p of g.players) {
    if (!p.active || p.y <= waterSurface || p.faded(g.time)) continue
    c.save()
    c.beginPath()
    c.rect(p.x - 60, waterSurface + 1, 120, H - waterSurface)
    c.clip()
    // 站着时上身露在水面外，双腿只淡淡透出，免得像站在水面上。
    c.globalAlpha = p.low ? 0.65 : 0.2
    soldier(c, p.x, p.y, p.dir, p.angle, p.pose(g.time))
    c.restore()
  }
}
// 受击遮罩按两倍逻辑分辨率缓存，避免细枪管在缩小时消失。
const maskScale = 2
const masks = new WeakMap<Frame, { width: number; height: number; solid: Uint8Array }>()
function mask(actor: Actor, frame: Frame) {
  let m = masks.get(frame)
  if (!m) {
    const [l, t, r, b] = frame
    const size = actor.size * maskScale
    const width = Math.ceil((r - l) * size),
      height = Math.ceil((b - t) * size)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    // 按实际绘制比例缩小，避免取整拉伸和低质量采样漏掉细枪管。
    ctx.imageSmoothingQuality = 'high'
    cut(ctx, actor.image, l, t, r - l, b - t, 0, 0, (r - l) * size, (b - t) * size)
    const data = ctx.getImageData(0, 0, width, height).data
    const solid = new Uint8Array(width * height)
    for (let i = 0; i < solid.length; i++) solid[i] = data[i * 4 + 3] > 128 ? 1 : 0
    m = { width, height, solid }
    masks.set(frame, m)
  }
  return m
}
// 半径为 radius 的圆（世界坐标 px, py）是否碰到当前姿势画出的人物像素。
// 受击判定用它而不是固定矩形：跑动时两腿张开、趴下时身体前后伸展，矩形都会漏判或误判。
// 坐标换算与 soldier 的绘制变换一一对应，改绘制偏移时这里要同步。
// 枪管不算身体：从枪口沿枪管往回 gunLength 像素、半宽 gunHalf 的长条内不判定。
// 枪管长度按图集量得约 8 像素；站立、趴下、跑跳时枪管水平，瞄准和腾空图集沿瞄准角度。
const gunLength = 8,
  gunHalf = 2.5
export function touches(x: number, y: number, dir: number, angle: number, p: Pose, px: number, py: number, radius: number) {
  const [actor, index] = framing(angle, p)
  const frame = actor.frames[index]
  const [l, t, , b, pivot, mx, my] = frame
  const s = actor.size
  const { width, height, solid } = mask(actor, frame)
  // 换算到人物本地坐标（脚底为原点、面朝右），与 soldier 的绘制变换一致。
  const lx = (px - x) * dir + (p.kick ?? 0) * 0.8
  const ly = py - y - (p.landing ? 0.6 : 0)
  const gx = (mx - pivot) * s,
    gy = (my - b) * s
  const barrel = barrelAngle(p, angle)
  const cos = Math.cos(barrel),
    sin = Math.sin(barrel)
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue
      const qx = lx + dx,
        qy = ly + dy
      const along = (gx - qx) * cos + (gy - qy) * sin
      const across = Math.abs((gx - qx) * sin - (gy - qy) * cos)
      if (along >= -1 && along <= gunLength && across <= gunHalf) continue
      const i = Math.floor((qx - (l - pivot) * s) * maskScale),
        j = Math.floor((qy - (t - b) * s) * maskScale)
      if (i >= 0 && j >= 0 && i < width && j < height && solid[j * width + i]) return true
    }
  return false
}
export function soldier(c: Pen, x: number, y: number, dir: number, angle: number, p: Pose) {
  const [actor, frame] = framing(angle, p)
  const moving = p.step !== undefined
  const [l, t, r, b, pivot, mx, my] = actor.frames[frame]
  const s = actor.size
  c.save()
  c.translate(x, y)
  c.scale(dir, 1)
  if (p.air === undefined) {
    c.fillStyle = '#07131588'
    c.beginPath()
    c.ellipse(0, 0, p.low ? 20 : 10, 1.7, 0, 0, Math.PI * 2)
    c.fill()
  }
  const breath = moving || p.air !== undefined || p.low ? 0 : Math.sin(p.time * 3) * 0.32
  c.translate(-(p.kick ?? 0) * 0.8, p.landing ? 0.6 : 0)
  const zoom = !p.kind && frame === 0 && Math.abs(c.getTransform().a) > 5 ? coverZoom : 1
  const image = sprite(actor, actor.frames[frame], zoom, p.hit, p.cover, p.hang)
  const margin = p.kind ? 0 : glow
  const width = (r - l) * s + margin * 2
  const height = (b - t) * s + margin * 2
  c.drawImage(image, (l - pivot) * s - margin, (t - b) * s + breath - margin, width, height - breath)
  if ((p.kick ?? 0) > 0.53) {
    c.translate((mx - pivot) * s, (my - b) * s)
    c.rotate(barrelAngle(p, angle))
    drawFlash(c, p.kind ? 'enemy' : p.partner ? 'partner' : 'hero', 10 + (p.kick ?? 0) * 6)
  }
  c.restore()
}
