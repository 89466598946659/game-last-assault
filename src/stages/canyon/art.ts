import { H, W, clamp01, groundY, scale, waterSurface } from '../../game/constants'
import { fortSink, owlGuns, owlSides } from '../../game/geometry'
import { SOLID, type Platform } from '../../game/layout'
import { muzzleWarning, type BossGun } from '../../game/units'
import { box, brighten, cut, glare, load, picture, poseSheet, texture, type Pen } from '../../render/art'
import { ember, drawWater } from '../../render/effects'
import { flames, heatGlow } from '../../render/grains'
import { drawIncoming } from '../../render/hud'
import { coreFlash } from '../../render/machines'
import { drawPlatform } from '../../render/props'
import { breach, drawGlare, drawGunDamage, drawSites, mist, plume, shearGun, wreckIndex, type Site } from '../../render/sites'
import { crumbleTime, heightAt, last, ledgeWidth, movers, regrowTime, rise, summit, viewAt } from './layout'
import { ringBurn, ringCharge, ringRadius, ringSize, type CanyonRun, type Eagle } from './run'

const gorge = picture(new URL('../../../assets/scenery/canyon.webp', import.meta.url))
// 从 canyon.webp 裁出的左右近景崖壁，上下首尾相接；右侧两条是补在原图崖壁处的远景。
const bluffs = picture(new URL('../../../assets/scenery/bluffs.webp', import.meta.url), 730)
const aircraft = picture(new URL('../../../assets/actors/owl.webp', import.meta.url))
const terrain = picture(new URL('../../../assets/scenery/ledges.webp', import.meta.url))
const crag = picture(new URL('../../../assets/scenery/crag.webp', import.meta.url), 1536)
const salvage = picture(new URL('../../../assets/scenery/salvage.webp', import.meta.url), 1536)
const blaze = picture(new URL('../../../assets/scenery/blaze.webp', import.meta.url))
const raptor = picture(new URL('../../../assets/actors/eagle.webp', import.meta.url), 1254)
const wings = {
  up: [24, 64, 316, 436, 210, 400],
  level: [384, 264, 448, 216, 625, 385],
  down: [856, 324, 380, 276, 1080, 385],
  poise: [20, 760, 300, 364, 190, 930],
  dive: [376, 860, 412, 168, 600, 945],
  glide: [812, 736, 432, 352, 1040, 985],
} as const
// 近景崖壁：裁切框、画面横坐标和一圈的高度。两侧高度不同，不会同时重复。
const bluffSides = [
  { crop: [0, 0, 206, 903], x: 0, width: 96.6, height: 423 },
  { crop: [210, 0, 198, 825], x: 387.2, width: 92.8, height: 387 },
] as const
// 崖壁移动速度与岩台之比。
const bluffPace = 0.4
let bluffTiles: HTMLCanvasElement[]
let pose: Awaited<ReturnType<typeof poseSheet<keyof typeof wings>>>
// 崩裂岩台和六块碎石的裁切框。
const chunks = [
  [32, 692, 224, 176], [288, 688, 220, 176], [548, 696, 208, 176],
  [788, 692, 212, 176], [1036, 692, 216, 180], [1284, 696, 224, 180],
] as const
const sites: readonly Site[] = [
  ['tower', -6, heightAt(19) + 2, 103],
  ['station', -28, heightAt(39) + 4, 135],
  ['tower', 382, heightAt(59) + 2, 101],
  ['station', -28, heightAt(64) + 4, 135],
  ['station', -28, heightAt(84) + 4, 135],
  ['tower', -6, heightAt(99) + 2, 105],
  ['station', -28, heightAt(109) + 4, 135],
  ['cold', 373, heightAt(114), 93],
]

// 夜枭贴图，按双炮的击毁情况各备一张。原点在机身中心，即贴图的 (88, 45)。
let owls: HTMLCanvasElement[]
// 核心护盖取自引擎短舱的装甲，分左右两瓣。socket 为插座内圈的半径。
const socket = 8.8
let doors: HTMLCanvasElement
// 机翼下转管炮吊舱的轮廓，横坐标相对吊舱中线，纵坐标按机体贴图。
const podOutline = [
  [-3, 38.3], [3, 38.3], [5.2, 40.3], [6.8, 43.5], [6.5, 46.5], [4, 49.5], [2.5, 53.4], [-2.5, 53.4], [-4, 49.5], [-6.5, 46.5], [-6.9, 43.5], [-5, 40.3],
] as const
let struckPods: HTMLCanvasElement[]
// 不规则的火环，缺口和长短火舌由素材带来。素材中火环的平均半径约为图宽的三分之一。
let ringTile: HTMLCanvasElement
const ringSpan = ringSize / 0.335
export async function prepareCanyon() {
  await load(gorge, bluffs, aircraft, terrain, crag, salvage, blaze)
  bluffTiles = bluffSides.map(({ crop: [x, y, w, h], width, height }) =>
    texture(width, height, c => {
      c.imageSmoothingQuality = 'high'
      cut(c, bluffs, x, y, w, h, 0, 0, width, height)
    }),
  )
  pose = await poseSheet(raptor, wings, 0.1, 1.25)
  ringTile = texture(ringSpan, ringSpan, c => {
    c.imageSmoothingQuality = 'high'
    c.drawImage(blaze, 0, 0, ringSpan, ringSpan)
  })
  doors = texture(socket * 2, socket * 2, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, aircraft, 236, 92, 72, 40, 0, 0, socket * 2, socket * 2)
    brighten(c, 1.5)
    box(c, socket - 0.9, 0, 0.5, socket * 2, '#0d0f1280')
    box(c, socket - 0.4, 0, 0.8, socket * 2, '#050607')
    box(c, socket + 0.4, 0, 0.3, socket * 2, '#b9bcc890')
  })
  owls = [0, 1, 2, 3].map(wreck =>
    texture(176, 58, c => {
      c.imageSmoothingQuality = 'high'
      c.drawImage(aircraft, 0, 0, 176, 58)
      brighten(c, 1.35)
      // 切掉吊舱下方的枪管，保留吊舱。
      const edge = [[-10, 1.5], [-6, -0.5], [-4, 2], [-1.5, -0.5], [1, 2.5], [3.5, 0], [6, 1.5], [10, -0.5]]
      owlSides.forEach((side, i) => {
        if (!(wreck & (1 << i))) return
        const x = 88 + side * owlGuns.x
        shearGun(c, [[x - 10, 58], ...edge.map(([ex, ey]) => [x + ex, 45 + ey] as const), [x + 10, 58]], x, 44, 9)
      })
    }),
  )
  struckPods = owlSides.map(side => glare(owls[0], podOutline.map(([x, y]) => [88 + side * owlGuns.x + x, y] as const)))
}

export function canyonBackground(c: Pen, g: CanyonRun) {
  const h = (W * gorge.height) / gorge.width
  const offset = (h - H) * (1 - g.progress)
  c.drawImage(gorge, 0, -offset, W, h)
  // 原图自带的崖壁跟着远景走，会从近景崖壁后面露出来，先用远景盖住。
  cut(c, bluffs, 412, 0, 110, 1536, 51.6, -offset, 51.6, h)
  cut(c, bluffs, 526, 0, 204, 1536, 354.4, -offset, 95.6, h)
  bluffSides.forEach(({ x, height }, i) => {
    // 对齐到物理像素，两段相接处才不会露缝。
    const shift = Math.round(-g.camY * bluffPace * scale) / scale
    const tile = bluffTiles[i]
    for (let y = (((shift % height) + height) % height) - height; y < H; y += height) {
      c.drawImage(tile, x, y, tile.width / scale, height)
    }
  })
  box(c, 0, 0, W, H, '#061c3080')
  // 瀑流与近景水雾的速度分开，瀑布顶端不越过崖线。
  for (let i = 0; i < 100; i++) {
    const y = ((i * 67 + g.time * (92 + (i % 9) * 5) - g.camY * 0.36) % 300) - 20
    if (y + offset < 75) continue
    const x = 196 + ((i * 83) % 94)
    box(c, x, y, i % 3 === 0 ? 1 : 0.5, 5 + (i % 15), '#e1ffff48')
  }
  for (let i = 0; i < 48; i++) {
    const x = (i * 151 + g.time * 14) % W
    const y = (i * 83 - g.camY * 0.7 + Math.sin(i + g.time) * 6) % H
    box(c, x, y, 1.4, 1.3, '#dcffff93')
  }
}

export function canyonScenery(c: Pen, g: CanyonRun) {
  const t = g.time
  c.save()
  // 岩台下沿的水珠先聚集，随后加速坠落。
  for (const ledge of g.platforms) {
    if ((ledge.w !== ledgeWidth.small && ledge.w !== ledgeWidth.large) || ledge.y < g.camY || ledge.y > g.camY + H) continue
    const age = (t * 0.68 + Math.abs(ledge.y) * 0.027) % 1
    const drop = Math.max(0, age - 0.6)
    const x = ledge.x + ledge.w * (ledge.x % 3 ? 0.32 : 0.68)
    box(c, x, ledge.y + 15 + drop * drop * 250, 0.8, 1 + drop * 7, '#bde5f5ac')
  }
  const fog = Math.max(0, Math.min(1, (g.tier - 31) / 9, (60 - g.tier) / 8))
  for (let i = 0; i < 5 && fog; i++) {
    c.globalAlpha = fog * 0.43
    c.drawImage(mist, ((t * 16 + i * 177) % 850) - 420, g.camY + 35 * i - 60, 460, 200)
  }
  c.restore()
  drawSites(c, g, sites, 0.72)
}

// 石阶滚入画面时渐显，停稳后不会在 HUD 后面露出半截。登顶后跑道下方的石阶随镜头隐去。
export function canyonPlatform(c: Pen, p: Platform, g: CanyonRun) {
  const buried = g.inFort && p.y > summit
  const alpha = buried
    ? clamp01((g.camY - viewAt(last)) / (viewAt(last - 1) - viewAt(last)))
    : clamp01((p.y - g.camY) / 40)
  if (!alpha) return
  c.save()
  c.globalAlpha = alpha
  const crumble = g.crumbles.find(({ deck }) => deck === p)
  if (crumble) paintCrumble(c, p, crumble.age, g.time)
  else paintPlatform(c, p, g.time)
  c.restore()
}
// 踩上后抖动，越临近塌落幅度越大，不画红色提示。
function paintCrumble(c: Pen, { x, y, w }: Platform, age: number, time: number) {
  const power = age >= 0 ? 0.4 + 1.3 * (age / crumbleTime) : 0
  cut(c, crag, 20, 260, 1496, 228, x - 2 + power * Math.sin(time * 91), y - 3 + power * 0.5 * Math.sin(time * 73), w + 4, 24)
}
// 塌落的碎块，恢复前一刻岩台渐显。
function drawCrumbles(c: Pen, g: CanyonRun) {
  for (const { deck, gone } of g.crumbles) {
    if (gone <= 0 || deck.y < g.camY - 60 || deck.y > g.camY + H + 40) continue
    const t = regrowTime - gone
    c.save()
    if (t < 1.1) {
      c.globalAlpha = clamp01((1.1 - t) * 2)
      chunks.forEach(([sx, sy, sw, sh], i) => {
        c.save()
        c.translate(deck.x + ((i + 0.5) / 6) * deck.w + (i - 2.5) * t * 9, deck.y + 9 + t * 25 + 330 * t * t)
        c.rotate((i % 2 ? 1 : -1) * t * (2 + (i % 3)))
        cut(c, crag, sx, sy, sw, sh, -10, -8, 20, 16)
        c.restore()
      })
    }
    if (gone < 0.5) {
      c.globalAlpha = (1 - gone / 0.5) * 0.6
      paintCrumble(c, deck, -1, g.time)
    }
    c.restore()
  }
}
export function drawEagle(c: Pen, e: Pick<Eagle, 'x' | 'y' | 'face' | 'state' | 'age' | 'hit' | 'vx' | 'vy'>) {
  const beat = (['up', 'level', 'down', 'level'] as const)[Math.floor(e.age * 11) % 4]
  c.save()
  c.translate(e.x, e.y)
  c.scale(e.face, 1)
  if (e.state === 'dive') c.rotate(Math.atan2(e.vy, Math.abs(e.vx)))
  pose(c, e.state === 'dive' ? 'dive' : e.state === 'poise' ? 'poise' : e.state === 'leave' ? 'glide' : beat, e.hit > 0)
  c.restore()
}
// 往复平台挂在两岸之间的钢索上，滑轮随平台滚动。
function paintMover(c: Pen, { x, y, w }: Platform) {
  const track = movers.find(m => heightAt(m.layer) === y)!
  const left = Math.min(track.from, track.to) - w / 2 - 8
  const right = Math.max(track.from, track.to) + w / 2 + 8
  const cable = y + 17
  box(c, left, cable, right - left, 1.4, '#141a1f')
  box(c, left, cable, right - left, 0.5, '#93a5ac')
  for (const at of [left, right]) {
    box(c, at - 3, cable - 5, 6, 11, '#1b2429')
    box(c, at - 2, cable - 4, 4, 1, '#7c8c92')
    box(c, at - 2, cable + 3, 4, 1, '#46545a')
  }
  for (const dx of [12, w - 12]) {
    box(c, x + dx - 1.5, y + 10, 3, 6, '#2b363c')
    c.save()
    c.translate(x + dx, cable - 1.6)
    c.rotate(x / 3)
    c.fillStyle = '#59686f'
    c.beginPath()
    c.arc(0, 0, 3, 0, Math.PI * 2)
    c.fill()
    box(c, -2.4, -0.4, 4.8, 0.8, '#1a2126')
    c.restore()
  }
  drawPlatform(c, x, y, w, false, 'mossy')
}
function paintPlatform(c: Pen, p: Platform, time: number) {
  const { x, y, w } = p
  if (w === ledgeWidth.mover) {
    paintMover(c, p)
    return
  }
  if (y === summit) {
    // 塔台和机库位于跑道后方，跑道上沿与角色落脚点相同。
    c.drawImage(terrain, 14, 698, 1508, 308, 0, y - 74, W, 98)
    c.drawImage(terrain, 1330, 610, 177, 88, 419, y - 102, 56.35, 28)
    c.drawImage(terrain, 16, 959, 1506, 47, 0, y + 23, W, 32)
    box(c, 0, y + 22, W, 33, '#04142799')
    if (Math.sin(time * 5) > 0) box(c, 76, y - 75, 2, 2, '#ff4531')
    for (let i = 0; i < 12; i++) {
      const light = (time * 4 - i) % 12
      if (light >= 0 && light < 1) box(c, 12 + i * 40, y + 4, 6, 1, '#fffacb')
    }
    return
  }
  if (p.type === SOLID || w === ledgeWidth.post || w === ledgeWidth.rest) {
    drawPlatform(c, x, y, w, false, 'mossy')
    if (p.type === SOLID) {
      // 栈桥下是谷底的急流。水面贴图拉高到画面底部，不留空隙。
      c.translate(0, waterSurface)
      c.scale(1, 1.6)
      c.translate(0, -waterSurface)
      drawWater(c, x, w, time * 2.4)
    }
    return
  }
  const layer = (groundY - y) / rise
  const variant = (layer * 7 + Math.floor(layer / 5)) % 4
  const h = 20 + ((layer * 13) % 7)
  c.save()
  c.translate(x, y)
  if (layer % 3 === 0) {
    c.translate(w, 0)
    c.scale(-1, 1)
  }
  c.drawImage(terrain, variant % 2 ? 780 : 14, variant < 2 ? 72 : 263, 739, 173, 0, -1.8, w, h)
  c.restore()
}
// 护盖向左右滑开，裁在插座内圈，外圈铆接环始终露在外面。
function drawHatch(c: Pen, x: number, y: number, open: number) {
  if (open === 1) return
  const gap = open * socket
  c.save()
  c.translate(x, y)
  c.beginPath()
  c.arc(0, 0, socket, 0, Math.PI * 2)
  c.clip()
  const w = doors.width / 2
  c.drawImage(doors, 0, 0, w, doors.height, -socket - gap, -socket, socket, socket * 2)
  c.drawImage(doors, w, 0, w, doors.height, gap, -socket, socket, socket * 2)
  const shade = c.createRadialGradient(0, 1, socket * 0.5, 0, 0, socket)
  shade.addColorStop(0, '#0a0c0e00')
  shade.addColorStop(1, '#07090bd0')
  c.fillStyle = shade
  c.fillRect(-socket, -socket, socket * 2, socket * 2)
  c.restore()
}
export function drawOwl(c: Pen, x: number, y: number, time: number, wait: number, flash: number, guns: BossGun[] = [], hatch = 1, sway = time) {
  for (const [i, side] of owlSides.entries()) {
    // 炮口击毁后这一侧的尾焰熄灭，只剩断口冒火。
    if (guns[i]?.life <= 0) continue
    const at = x + side * 42
    const flame = 10 + Math.sin(time * 38 + side) * 2 + 6 * Math.abs(Math.cos(sway))
    const jet = c.createLinearGradient(0, y, 0, y + flame + 10)
    jet.addColorStop(0, '#fff7bd')
    jet.addColorStop(1, '#ff623100')
    c.fillStyle = jet
    c.fillRect(at - 6, y - 5, 12, flame + 15)
  }
  c.drawImage(owls[wreckIndex(guns)], x - 88, y - 45, 176, 58)
  guns.forEach((gun, i) => drawGlare(c, gun, () => c.drawImage(struckPods[i], x - 88, y - 45, 176, 58)))
  drawHatch(c, x, y, hatch)
  // 两侧进气口上的扇叶反向转动，按俯视角压缩成椭圆。
  for (const side of [-1, 1]) {
    c.save()
    c.translate(x + side * 44, y - 34.5)
    c.scale(1, 0.31)
    c.rotate(side * time * 13)
    for (let blade = 0; blade < 8; blade++) {
      c.rotate(Math.PI / 4)
      box(c, 1, -1, 9, 1.65, '#b4b9c970')
    }
    c.restore()
  }
  if (flash > 0) coreFlash(c, x, y, 13)
  for (const [i, gun] of guns.entries()) {
    const at = x + owlSides[i] * owlGuns.x
    drawGunDamage(c, gun, time, [at, y + owlGuns.y - 2], [at, y - 1])
    if (gun.life > 0 && wait < muzzleWarning)
      box(c, at - 3, y + 5, 6, 3, Math.floor(wait * 16) % 2 ? '#fff999' : '#ff2828')
    }
}
// 火圈下落时两层火环以不同转速反向翻卷，忽大忽小，落地后余火沿地面铺开。
function drawRings(c: Pen, g: CanyonRun) {
  for (const ring of g.rings) {
    c.save()
    c.translate(ring.x, ring.y)
    if (ring.burn > 0) {
      const life = ring.burn / ringBurn
      c.globalAlpha = Math.min(1, life * 2)
      for (let i = -4; i <= 4; i++) {
        c.save()
        c.translate(i * 5.5, summit - ring.y - 1)
        flames(c, g.time + i * 0.37, 3 + life * 2)
        c.restore()
      }
    } else {
      const size = (ringRadius(ring.age) / ringSize) * ringSpan
      heatGlow(c, 0, 0, size * 0.5, g.time, false, 0.35)
      c.globalCompositeOperation = 'lighter'
      for (const [spin, stretch, alpha] of [[2.3, 1, 1], [-1.5, 0.93, 0.6]] as const) {
        const lick = 1 + Math.sin(g.time * 19 * stretch) * 0.045
        c.save()
        c.globalAlpha = alpha * (0.88 + 0.12 * Math.sin(g.time * 31 + spin))
        c.rotate(g.time * spin)
        c.scale(stretch * lick * Math.sign(spin), stretch * (2 - lick))
        c.drawImage(ringTile, -size / 2, -size / 2, size, size)
        c.restore()
      }
    }
    c.restore()
  }
}
// 喷出火圈前机腹聚火，火星向核心收拢。
function drawCharge(c: Pen, t: number, time: number) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  const r = 5 + t * 8 + Math.sin(time * 40)
  c.globalAlpha = 0.45 + 0.55 * t
  c.drawImage(ember, -r, -r, r * 2, r * 2)
  for (let i = 0; i < 9; i++) {
    const near = (time * 2.2 + i / 9) % 1
    const d = 18 * (1 - near)
    const a = i * 2.4
    c.drawImage(ember, Math.cos(a) * d - 2.5, Math.sin(a) * d - 2.5, 5, 5)
  }
  c.restore()
}
export function drawCanyon(c: Pen, g: CanyonRun) {
  if (g.incoming) drawIncoming(c, g.incoming.dir > 0 ? 6 : W - 6, g.incoming.dir, g.time, Math.max(g.camY + 58, heightAt(g.incoming.layer) - 30))
  for (const r of g.rocks) {
    // 落下前悬在上方抖动，越临近幅度越大，不画红色提示。
    const hanging = r.wait > 0
    const power = hanging ? 0.6 + 1.3 * (1 - r.wait) : 0
    c.save()
    c.globalAlpha = hanging ? clamp01((1 - r.wait) * 8) : 1
    c.translate(r.x + power * Math.sin(g.time * 93), r.y + power * 0.6 * Math.sin(g.time * 71))
    const variant = Math.abs(Math.floor(r.stop / rise)) % 3
    const [sx, sy, sw, sh] = [
      [178, 450, 276, 233],
      [619, 444, 284, 252],
      [1060, 445, 262, 246],
    ][variant]
    for (let i = 0; i < 4 && !hanging; i++) {
      const t = (g.time * 3 + i * 0.25) % 1
      const size = 3 - t * 2
      c.drawImage(terrain, sx, sy, sw, sh, Math.sin(i * 4 + g.time) * 13, -8 - t * 22, size, size)
    }
    c.rotate(r.spin * (variant === 1 ? -0.8 : 1))
    c.drawImage(terrain, sx, sy, sw, sh, -13, -12, 26, 24)
    c.restore()
  }
  drawCrumbles(c, g)
  for (const e of g.eagles) drawEagle(c, e)
  if (g.inFort) {
    const fall = fortSink(g.finale)
    if (!g.finale) drawRings(c, g)
    c.save()
    c.translate(g.owl.x, g.owl.y + fall * 110)
    c.rotate(fall * 0.8)
    c.globalAlpha = 1 - fall
    drawOwl(c, 0, 0, g.owl.time, g.bossWait, g.flash, g.guns, g.hatch, g.owl.sway)
    if (!g.finale && g.ringWait < ringCharge) drawCharge(c, 1 - g.ringWait / ringCharge, g.time)
    if (g.phase) breach(c, -46, -24, g.time, 6)
    if (g.phase === 2) breach(c, 39, -23, g.time, 5)
    if (g.cannonFlash > 0 && !g.finale)
      for (const [i, side] of owlSides.entries())
        if (g.guns[i].life > 0) box(c, side * owlGuns.x - 2, 7, 4, 60 * g.cannonFlash, '#ffda77')
    c.restore()
  }
}

// 半沉的低温罐，水线、碎浪和倒影都在素材里，随波起伏。
const canisters = [[136, 56, 896, 296], [152, 380, 876, 300], [144, 708, 880, 296]] as const
function cylinder(c: Pen, i: number, x: number, y: number, size: number, t: number) {
  const [sx, sy, sw, sh] = canisters[i]
  const w = 92 * size
  const h = (w * sh) / sw
  c.save()
  c.translate(x, y + Math.sin(t * 1.7) * 1.1 * size)
  c.rotate(Math.sin(t * 1.2 + 1) * 0.022)
  c.imageSmoothingQuality = 'high'
  cut(c, salvage, sx, sy, sw, sh, -w / 2, -h * 0.72, w, h)
  c.restore()
}

// 战后演出的动态细节，motion 为已播放秒数。
export function canyonDebrief(c: Pen, motion: number) {
  plume(c, 80, 97, motion, 33)
  for (let i = 0; i < 48; i++)
    box(c, (i * 103 + motion * 21) % 510, 147 + ((i * 23) % 51), 3 + Math.sin(i + motion * 5) * 2, 0.55, '#dfecffaa')
  cylinder(c, 0, 155 + motion * 31, 157, 0.6, motion)
  cylinder(c, 1, 45 + motion * 44, 187, 1.15, motion + 1)
  cylinder(c, 2, 282 + motion * 26, 169, 0.8, motion + 3)
}
