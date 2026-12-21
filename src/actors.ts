import { picture, texture, type Pen } from './art'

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
type Actor = { image: HTMLImageElement; frames: Frame[]; size: number }
const patrol: Actor = {
  image: picture(new URL('../assets/actors/patrol.png', import.meta.url)),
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
const runner: Actor = {
  image: picture(new URL('../assets/actors/runner.png', import.meta.url)),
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
const hero: Actor = {
  image: picture(new URL('../assets/actors/hero.png', import.meta.url)),
  size: 0.092,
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
const aim: Actor = {
  image: picture(new URL('../assets/actors/aim.png', import.meta.url)),
  size: 0.074,
  frames: [
    [205, 0, 440, 660, 316, 374, 7],
    [645, 85, 1140, 645, 876, 1124, 102],
    [165, 692, 466, 1176, 312, 335, 1168],
    [660, 692, 1145, 1148, 868, 1120, 950],
  ],
}
const partnerBody: Actor = {
  image: picture(new URL('../assets/actors/partner.png', import.meta.url)),
  size: 0.092,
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
  image: picture(new URL('../assets/actors/partner-aim.png', import.meta.url)),
  size: 0.074,
  frames: [
    [170, 0, 440, 662, 316, 374, 7],
    [645, 85, 1140, 643, 876, 1124, 102],
    [160, 670, 466, 1176, 312, 335, 1168],
    [660, 675, 1145, 1145, 868, 1120, 950],
  ],
}
export const actors = [hero, patrol, runner, aim, partnerBody, partnerAim].map((a) => a.image)
// 玩家配色：1P 蓝、2P 红。子弹、枪口火光和头顶标签共用，改颜色只改这里。
// label 是头顶 1P/2P 文字色，shot 是子弹和火光主色，flash 是火光中心的亮色弹道。
export const teamColors = {
  hero: { label: '#62caff', shot: '#159aff', flash: '#d8f1ff' },
  partner: { label: '#ff777c', shot: '#ff2546', flash: '#ffd9db' },
}
// 只在生成缓存时将男兵的青绿色布料调成钴蓝，保留肤色和枪械的原色。
function blueUniform(ctx: Pen) {
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const d = pixels.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const tint = Math.min(g, b) - r
    if (tint <= 0) continue
    d[i] = r * 0.75
    d[i + 1] = g - tint * 0.25
    d[i + 2] = b + tint * 1.9
  }
  ctx.putImageData(pixels, 0, 0)
}

const portraits = new Map<boolean, HTMLCanvasElement>()
export function portrait(c: Pen, x: number, y: number, partner: boolean) {
  let icon = portraits.get(partner)
  if (!icon) {
    icon = texture(16, 16, (ctx) => {
      if (partner) ctx.drawImage(partnerBody.image, 108, 0, 116, 116, 0, 0, 16, 16)
      else {
        ctx.drawImage(hero.image, 145, 0, 105, 104, 0, 0, 16, 16)
        blueUniform(ctx)
      }
    })
    portraits.set(partner, icon)
  }
  c.drawImage(icon, x, y, 16, 16)
}

const sprites = new WeakMap<Frame, Map<string, HTMLCanvasElement>>()
export type Pose = {
  kind?: 'patrol' | 'runner'
  time: number
  step?: number
  air?: number
  low?: boolean
  partner?: boolean
  hit?: boolean
  kick?: number
  landing?: number
}
// 按姿势选出兵种图集和帧：趴下、空中、跑动、站立；玩家斜向或向上瞄准时换用瞄准图集。
function framing(angle: number, p: Pose): [Actor, number] {
  let actor = p.kind === 'runner' ? runner : p.kind === 'patrol' ? patrol : p.partner ? partnerBody : hero
  let frame = p.low ? 1 : p.air !== undefined ? 2 : p.step !== undefined ? 3 + (Math.floor(p.step * 0.65) % 6) : 0
  if (p.kind && p.kick && p.air === undefined) frame = 1
  if (!p.kind && !p.low && Math.abs(angle) > 0.5) {
    actor = p.partner ? partnerAim : aim
    frame = (angle > 0 ? 2 : 0) + (Math.abs(angle) < 1.2 ? 1 : 0)
  }
  return [actor, frame]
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
    ctx.drawImage(actor.image, l, t, r - l, b - t, 0, 0, (r - l) * size, (b - t) * size)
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
// 枪管长度按图集量得约 8 像素；站立、趴下、跑跳时枪管水平，瞄准图集沿瞄准角度。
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
  const barrel = actor === aim || actor === partnerAim ? angle : 0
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
  // 封面三倍放大站姿，按原图精度单独缓存。
  const zoom = !p.kind && frame === 0 && Math.abs(c.getTransform().a) > 5 ? 3 : 1
  const variant = zoom + (p.hit ? 'hit' : 'normal')
  const pose = actor.frames[frame]
  let variants = sprites.get(pose)
  if (!variants) {
    variants = new Map()
    sprites.set(pose, variants)
  }
  const margin = p.kind ? 0 : 4
  const width = (r - l) * s + margin * 2
  const height = (b - t) * s + margin * 2
  let sprite = variants.get(variant)
  if (!sprite) {
    sprite = texture(width * zoom, height * zoom, (ctx) => {
      ctx.scale(zoom, zoom)
      if (!p.kind) {
        ctx.shadowColor = '#ffdd9c99'
        ctx.shadowBlur = 5
      }
      if (p.hit) ctx.filter = 'brightness(2.5)'
      else ctx.filter = p.kind ? 'brightness(1.15) saturate(1.35)' : 'brightness(1.24) saturate(1.23)'
      ctx.drawImage(actor.image, l, t, r - l, b - t, margin, margin, (r - l) * s, (b - t) * s)
    })
    if (actor === hero || actor === aim) blueUniform(sprite.getContext('2d')!)
    variants.set(variant, sprite)
  }
  c.drawImage(sprite, (l - pivot) * s - margin, (t - b) * s + breath - margin, width, height - breath)
  if ((p.kick ?? 0) > 0.53) {
    c.translate((mx - pivot) * s, (my - b) * s)
    c.rotate(p.kind ? 0 : angle)
    // 玩家的火光与自己的子弹同色，敌人保持黄色。
    const team = p.kind ? undefined : p.partner ? teamColors.partner : teamColors.hero
    const glow = c.createRadialGradient(2, 0, 0, 2, 0, 8)
    glow.addColorStop(0, team ? '#ffffff' : '#fffbe8')
    glow.addColorStop(0.32, team ? team.shot + 'd9' : '#ffb83cd9')
    glow.addColorStop(1, team ? team.shot + '00' : '#ff731000')
    c.fillStyle = glow
    c.fillRect(-6, -8, 16, 16)
    c.fillStyle = team ? team.flash : '#fff6cc'
    c.beginPath()
    c.moveTo(0, -1.4)
    c.lineTo(10, 0)
    c.lineTo(0, 1.4)
    c.fill()
  }
  c.restore()
}
