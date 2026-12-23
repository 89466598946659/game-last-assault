import { H, W, clamp01, groundY, waterSurface } from '../../game/constants'
import { fortSink, owlGuns, owlSides } from '../../game/geometry'
import { SOLID, type Platform } from '../../game/layout'
import { muzzleWarning, type BossGun } from '../../game/units'
import { box, picture, texture, type Pen } from '../../render/art'
import { ember, drawWater } from '../../render/effects'
import { flames } from '../../render/grains'
import { drawIncoming } from '../../render/hud'
import { drawPlatform } from '../../render/props'
import { breach, drawGunDamage, drawSites, mist, plume, shearGun, wreckIndex, type Site } from '../../render/sites'
import { heightAt, last, ledgeWidth, movers, rise, summit, viewAt } from './layout'
import { ringBurn, ringCharge, ringRadius, ringSize, type CanyonRun } from './run'

const gorge = picture(new URL('../../../assets/scenery/canyon.webp', import.meta.url))
const aircraft = picture(new URL('../../../assets/actors/owl.webp', import.meta.url))
const terrain = picture(new URL('../../../assets/scenery/ledges.webp', import.meta.url))
const sites: readonly Site[] = [
  ['tower', -6, heightAt(19) + 2, 103],
  ['station', -28, heightAt(39) + 4, 135],
  ['tower', 382, heightAt(59) + 2, 101],
  ['station', -28, heightAt(64) + 4, 135],
  ['station', -28, heightAt(84) + 4, 135],
  ['tower', -6, heightAt(99) + 2, 105],
  ['station', 374, heightAt(109) + 4, 135],
  ['cold', 373, heightAt(114), 93],
]

// 夜枭贴图，按双炮的击毁情况各备一张。原点在机身中心，即贴图的 (88, 45)。
let owls: HTMLCanvasElement[]
// 火环贴图，火团沿圆周错落分布。半径 ringSize，四周留出焰尾的余量。
let ringTile: HTMLCanvasElement
const ringSpan = ringSize * 2 + 36
export async function prepareCanyon() {
  await Promise.all([gorge, aircraft, terrain].map(image => image.decode()))
  ringTile = texture(ringSpan, ringSpan, paintRing)
  owls = [0, 1, 2, 3].map(wreck =>
    texture(176, 58, c => {
      c.imageSmoothingQuality = 'high'
      c.drawImage(aircraft, 0, 0, 176, 58)
      // 切掉吊舱下方的枪管，保留吊舱。
      const edge = [[-10, 1.5], [-6, -0.5], [-4, 2], [-1.5, -0.5], [1, 2.5], [3.5, 0], [6, 1.5], [10, -0.5]]
      owlSides.forEach((side, i) => {
        if (!(wreck & (1 << i))) return
        const x = 88 + side * owlGuns.x
        shearGun(c, [[x - 10, 58], ...edge.map(([ex, ey]) => [x + ex, 45 + ey] as const), [x + 10, 58]], x, 44, 9)
      })
    }),
  )
}

function paintRing(c: Pen) {
  c.translate(ringSpan / 2, ringSpan / 2)
  c.globalCompositeOperation = 'lighter'
  // 黄金分割取样，火团大小和内外偏移都均匀散开，不出现成段的疏密。
  const spread = (i: number, k: number) => (i * k) % 1
  for (let i = 0; i < 220; i++) {
    const a = spread(i, 0.618034) * Math.PI * 2
    const d = ringSize + (spread(i, 0.754878) - 0.5) * 9
    const r = 3.5 + 5 * spread(i, 0.56984)
    const x = Math.cos(a) * d
    const y = Math.sin(a) * d
    const heat = c.createRadialGradient(x, y, 0, x, y, r)
    heat.addColorStop(0, '#ffb84a4a')
    heat.addColorStop(0.4, '#ff6a1838')
    heat.addColorStop(1, '#e0280000')
    c.fillStyle = heat
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
}
export function canyonBackground(c: Pen, g: CanyonRun) {
  const h = (W * gorge.height) / gorge.width
  const offset = (h - H) * (1 - g.progress)
  c.drawImage(gorge, 0, -offset, W, h)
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
  paintPlatform(c, p, g.time)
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
  drawPlatform(c, x, y, w, false)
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
    drawPlatform(c, x, y, w, false)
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
export function drawOwl(c: Pen, x: number, y: number, time: number, wait: number, flash: number, guns: BossGun[] = []) {
  for (const [i, side] of owlSides.entries()) {
    // 炮口击毁后这一侧的尾焰熄灭，只剩断口冒火。
    if (guns[i]?.life <= 0) continue
    const at = x + side * 42
    const flame = 10 + Math.sin(time * 38 + side) * 2 + 6 * Math.abs(Math.cos(time * 0.93))
    const jet = c.createLinearGradient(0, y, 0, y + flame + 10)
    jet.addColorStop(0, '#fff7bd')
    jet.addColorStop(1, '#ff623100')
    c.fillStyle = jet
    c.fillRect(at - 6, y - 5, 12, flame + 15)
  }
  c.drawImage(owls[wreckIndex(guns)], x - 88, y - 45, 176, 58)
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
  if (flash > 0) {
    c.fillStyle = '#fff7cc'
    c.beginPath()
    c.arc(x, y, 6, 0, Math.PI * 2)
    c.fill()
  }
  for (const [i, gun] of guns.entries()) {
    const at = x + owlSides[i] * owlGuns.x
    drawGunDamage(c, gun, time, [at, y + owlGuns.y - 2], [at, y - 1])
    if (gun.life > 0 && wait < muzzleWarning)
      box(c, at - 3, y + 5, 6, 3, Math.floor(wait * 16) % 2 ? '#fff999' : '#ff2828')
    }
}
// 火圈下落时两层火环反向旋转，落地后余火沿地面铺开。
function drawRings(c: Pen, g: CanyonRun) {
  for (const ring of g.rings) {
    c.save()
    c.translate(ring.x, ring.y)
    if (ring.burn > 0) {
      const life = ring.burn / ringBurn
      c.globalAlpha = Math.min(1, life * 2)
      for (let i = -4; i <= 4; i++) {
        c.save()
        c.translate(i * 11, summit - ring.y - 2)
        flames(c, g.time + i * 0.37, 6 + life * 4)
        c.restore()
      }
    } else {
      const size = (ringRadius(ring.age) / ringSize) * ringSpan
      c.globalCompositeOperation = 'lighter'
      for (const spin of [3.1, -4.3]) {
        c.save()
        c.rotate(g.time * spin)
        c.drawImage(ringTile, -size / 2, -size / 2, size, size)
        c.restore()
      }
      for (let i = 0; i < 14; i++) {
        const a = i * 0.449 + g.time * 2.4
        const d = ringRadius(ring.age) + Math.sin(g.time * 17 + i * 2.3) * 5
        const r = 3 + 2 * Math.abs(Math.sin(g.time * 11 + i))
        c.drawImage(ember, Math.cos(a) * d - r, Math.sin(a) * d - r, r * 2, r * 2)
      }
    }
    c.restore()
  }
}
// 喷出火圈前机腹聚火，火星向核心收拢。
function drawCharge(c: Pen, t: number, time: number) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  const r = 9 + t * 15 + Math.sin(time * 40) * 1.5
  c.globalAlpha = 0.45 + 0.55 * t
  c.drawImage(ember, -r, -r, r * 2, r * 2)
  for (let i = 0; i < 9; i++) {
    const near = (time * 2.2 + i / 9) % 1
    const d = 30 * (1 - near)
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
  if (g.inFort) {
    const fall = fortSink(g.finale)
    if (g.lockX !== undefined && !g.finale) {
      const aim = g.lockX
      c.save()
      c.strokeStyle = '#ff775dcc'
      c.lineWidth = 0.9
      c.setLineDash([4, 4])
      c.beginPath()
      c.moveTo(g.owl.x, g.owl.y)
      c.lineTo(aim, summit - 12)
      c.stroke()
      c.setLineDash([])
      c.beginPath()
      c.ellipse(aim, summit - 3, 14 + g.bossWait * 18, 4, 0, 0, Math.PI * 2)
      c.stroke()
      box(c, aim - 1, summit - 20, 2, 18, '#ff4937')
      c.restore()
    }
    if (!g.finale) drawRings(c, g)
    c.save()
    c.translate(g.owl.x, g.owl.y + fall * 110)
    c.rotate(fall * 0.8)
    c.globalAlpha = 1 - fall
    drawOwl(c, 0, 0, g.owl.time, g.bossWait, g.flash, g.guns)
    if (!g.finale && g.ringWait < ringCharge) drawCharge(c, 1 - g.ringWait / ringCharge, g.time)
    if (g.phase) breach(c, -46, -24, g.time, 6)
    if (g.phase === 2) breach(c, 39, -23, g.time, 5)
    if (g.cannonFlash > 0 && !g.finale)
      for (const [i, side] of owlSides.entries())
        if (g.guns[i].life > 0) box(c, side * owlGuns.x - 2, 7, 4, 60 * g.cannonFlash, '#ffda77')
    c.restore()
  }
}

function cylinder(c: Pen, x: number, y: number, size: number, t: number) {
  c.save()
  c.translate(x, y + Math.sin(t * 3) * 1.4)
  c.scale(size, size)
  for (let i = 0; i < 6; i++) box(c, -38 - i * 6 + Math.sin(t * 4 + i) * 4, i % 4, 14, 0.6, '#cee7ef88')
  c.beginPath()
  c.rect(-40, -32, 80, 33)
  c.clip()
  c.rotate(-0.12 + Math.sin(t * 2) * 0.07)
  const metal = c.createLinearGradient(0, -15, 0, 5)
  for (const [pos, color] of [
    [0, '#475965'],
    [0.2, '#f9deb1'],
    [0.42, '#93a8b6'],
    [0.85, '#354853'],
    [1, '#1b2328'],
  ] as const)
    metal.addColorStop(pos, color)
  c.fillStyle = metal
  c.fillRect(-28, -15, 55, 20)
  for (const at of [-26, 20]) {
    box(c, at, -15, 5, 19, '#134f74')
    box(c, at, -12, 5, 2, '#82bad3')
  }
  c.beginPath()
  c.ellipse(27, -5, 5, 10, 0, 0, Math.PI * 2)
  c.fillStyle = '#172631'
  c.fill()
  c.strokeStyle = '#889396'
  c.lineWidth = 1.3
  c.stroke()
  c.fillStyle = '#13212a'
  c.font = '900 7px monospace'
  c.fillText('ORIGIN', -16, -5)
  c.beginPath()
  c.moveTo(12, -15)
  c.lineTo(7, -10)
  c.lineTo(13, -8)
  c.lineTo(9, -2)
  c.strokeStyle = '#19202a'
  c.stroke()
  c.restore()
}


// 战后演出的动态细节，motion 为已播放秒数。
export function canyonDebrief(c: Pen, motion: number) {
  plume(c, 80, 97, motion, 33)
  for (let i = 0; i < 48; i++)
    box(c, (i * 103 + motion * 21) % 510, 147 + ((i * 23) % 51), 3 + Math.sin(i + motion * 5) * 2, 0.55, '#dfecffaa')
  cylinder(c, 155 + motion * 31, 157, 0.6, motion)
  cylinder(c, 45 + motion * 44, 187, 1.15, motion + 1)
  cylinder(c, 282 + motion * 26, 169, 0.8, motion + 3)
}
