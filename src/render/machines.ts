import { bunkerDepth, bunkerReach, coreX, coreHeight, coreRadius, fortGuns, fortPortHeights, fortPorts, fortSink, turretPivot, turretReach } from '../game/geometry'
import { bunkerSpec, muzzleWarning, turretSpec, type BossGun, type Bunker } from '../game/units'
import { brighten, cut, dusk, glare, load, picture, texture, tint, type Pen } from './art'
import { drawFlash } from './effects'
import { breach, drawGlare, drawGunDamage, hitGlow, shearGun, wreckIndex } from './sites'
import { teamColors } from './theme'

// 机械单位只接收世界坐标与动画状态，不依赖关卡地图。

function variants(w: number, h: number, paint: (c: Pen) => void) {
  const normal = texture(w, h, c => {
    c.imageSmoothingQuality = 'high'
    paint(c)
  })
  const hit = texture(w, h, c => {
    c.drawImage(normal, 0, 0, w, h)
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = '#fff6d875'
    c.fillRect(0, 0, w, h)
  })
  return { normal, hit }
}

async function loadDrone() {
  const image = picture(new URL('../../assets/actors/drone.webp', import.meta.url), 1774)
  await load(image)
  return variants(40, 16, c => {
    cut(c, image, 0, 98, 1774, 680, 0, 0, 40, 16)
    brighten(c, 1.3)
  })
}
async function loadTurret() {
  const image = picture(new URL('../../assets/actors/turret.webp', import.meta.url), 1254)
  await load(image)
  // 只取炮台上半部的装甲炮座，装在首领机体上。
  const mount = (c: Pen) => cut(c, image, 210, 0, 810, 600, 0, 0, 28, 21)
  const barrel = texture(25, 6, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, image, 16, 1040, 1224, 208, 0, 0, 25, 6)
    brighten(c, 1.3)
  })
  const mounts = variants(28, 21, mount)
  return {
    body: variants(36, 32, c => {
      cut(c, image, 68, 0, 1118, 928, 0, 0, 36, 32)
      brighten(c, 1.3)
    }),
    barrel,
    mount: mounts,
    struck: { barrel: glare(barrel), mount: glare(mounts.normal) },
    burnt: texture(28, 21, c => {
      mount(c)
      tint(c, 28, 21, dusk(0.4))
    }),
  }
}
// 堡垒上下两门炮的轮廓，按机体贴图的坐标描出。
const fortGunOutlines = [
  [
    [0.3, 90], [1.5, 88.6], [4, 88.4], [4.5, 89], [11, 88.6], [14, 87.8], [15.5, 86.6], [16.5, 84.5], [20.5, 82.6], [22, 84.5], [25.5, 82],
    [32, 82], [33.2, 83.5], [33.5, 94.5], [29.5, 98], [25, 99.5], [21.5, 100], [18, 101.5], [15.5, 100], [14.5, 98.5], [11.5, 98], [10.5, 97],
    [4.5, 97], [1.5, 97.5], [0.3, 95.5],
  ],
  [
    [0.3, 159], [1.5, 157.5], [4, 157.2], [4.5, 157.8], [11, 157], [14, 156.6], [15.5, 155.5], [16, 153.5], [19.5, 150.5], [21, 153.5], [25, 150],
    [32, 150], [33.5, 151.5], [33.5, 165.5], [29, 169.5], [24, 169.5], [21.5, 168], [17, 168.3], [15, 167.5], [11, 166], [4.5, 166], [1.5, 166.4],
    [0.3, 164.5],
  ],
] as const
// 炮管断口到堡垒左边缘的距离。
const fortStump = 14
async function loadFort() {
  const image = picture(new URL('../../assets/actors/fortress.webp', import.meta.url))
  await load(image)
  const intact = texture(120, 180, c => {
    c.imageSmoothingQuality = 'high'
    // 原图纵坐标 → 距基座的高度。保留炮管和反应堆比例，伸缩中间的装甲。
    const bands = [
      [0, 180], [700, 97], [820, 82], [860, 67],
      [1030, 45], [1160, 24], [1260, 12], [1439, 0],
    ]
    for (let i = 1; i < bands.length; i++) {
      const [top, a] = bands[i - 1], [bottom, b] = bands[i]
      c.drawImage(image, 0, top, 1086, bottom - top, 0, 180 - a, 120, a - b)
    }
    // 核心使用原图等比裁片，避免两层炮台之间的钢板拉伸波及圆环。
    c.save()
    c.beginPath()
    c.arc(coreX, 180 - coreHeight, 15, 0, Math.PI * 2)
    c.clip()
    c.drawImage(image, 230, 806, 276, 276, coreX - 15, 180 - coreHeight - 15, 30, 30)
    c.restore()
    // 只给核心着色，装甲和炮管保留原图。红色圆盘同时标出有效命中区。
    c.save()
    c.globalCompositeOperation = 'color'
    c.fillStyle = '#ff0012'
    c.beginPath()
    c.arc(coreX, 180 - coreHeight, coreRadius, 0, Math.PI * 2)
    c.fill()
    c.restore()
  })
  const ruins = texture(120, 38, c => {
    c.filter = 'brightness(0.55) saturate(0.5)'
    c.drawImage(image, 90, 1270, 996, 169, 0, 20, 120, 18)
    for (let i = 0; i < 6; i++) {
      c.save()
      c.translate(10 + i * 20, 23)
      c.rotate(Math.sin(i * 7) * 0.55)
      c.drawImage(image, 220 + i * 100, 480, 150, 180, -12, -10 - (i * 7 % 10), 24, 22)
      c.restore()
    }
  })
  // 炮管伸在墙外，切掉后露出背景，不会在墙上留洞。
  const bodies = [0, 1, 2, 3].map(wreck =>
    !wreck
      ? intact
      : texture(120, 180, c => {
          c.drawImage(intact, 0, 0, 120, 180)
          fortPortHeights.forEach((port, i) => {
            if (!(wreck & (1 << i))) return
            const y = 180 + port
            const edge = [[11, -9], [13, -5], [10, -3.5], [12.5, -1], [9.5, 1], [13, 3], [11, 5], [13, 9]]
            shearGun(c, [[-1, y - 9], ...edge.map(([ex, ey]) => [ex, y + ey] as const), [-1, y + 9]], fortStump, y, 12)
          })
        }),
  )
  return { bodies, ruins, struck: fortGunOutlines.map(outline => glare(intact, outline)) }
}

let drone: Awaited<ReturnType<typeof loadDrone>>
let turret: Awaited<ReturnType<typeof loadTurret>>
let fort: Awaited<ReturnType<typeof loadFort>>
// 开局前完成缩放和受击贴图，之后不再持有原图引用。
export async function prepareMachines() {
  ;[drone, turret, fort, hatches] = await Promise.all([loadDrone(), loadTurret(), loadFort(), loadHatches()])
}

function light(color: string) {
  return texture(16, 16, c => {
    const glow = c.createRadialGradient(8, 8, 0, 8, 8, 8)
    glow.addColorStop(0, '#fffde4')
    glow.addColorStop(0.24, color)
    glow.addColorStop(1, color + '00')
    c.fillStyle = glow
    c.fillRect(0, 0, 16, 16)
  })
}
const red = light(teamColors.enemy.shot)
// 首领核心受击时的闪动，各关共用。按用户要求是红光，不要用发白的贴图或白光。
export function coreFlash(c: Pen, x: number, y: number, r: number) {
  c.drawImage(red, x - r, y - r, r * 2, r * 2)
}
const rotor = texture(20, 2, c => {
  c.fillStyle = '#17202ad9'
  c.beginPath()
  c.ellipse(10, 1, 10, 0.9, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#fff3c5cb'
  c.fillRect(1, 0.5, 18, 0.45)
})

export function drawDrone(c: Pen, d: { x: number; y: number; hit: number; wait: number }, time: number) {
  c.drawImage(d.hit > 0 ? drone.hit : drone.normal, d.x - 20, d.y - 8, 40, 16)
  const span = 4 + 6 * Math.abs(Math.sin(time * 25))
  c.drawImage(rotor, d.x - 15.4 - span, d.y - 8.4, span * 2, 2)
  c.drawImage(rotor, d.x + 15.4 - span, d.y - 8.4, span * 2, 2)
  if (d.wait < muzzleWarning) c.drawImage(red, d.x - 6, d.y - 6, 12, 12)
}

export function drawTurret(c: Pen, t: { x: number; y: number; angle: number; recoil: number; hit: number; wait: number }) {
  c.save()
  c.translate(t.x, t.y - turretPivot)
  c.drawImage(t.hit > 0 ? turret.body.hit : turret.body.normal, -18, -15, 36, 32)
  c.save()
  c.rotate(t.angle)
  c.translate(-t.recoil * 4, 0)
  c.drawImage(turret.barrel, turretReach - 25, -3, 25, 6)
  if (t.wait <= turretSpec.lock) c.drawImage(red, turretReach - 6, -6, 12, 12)
  if (t.recoil > 0.6) {
    c.translate(turretReach, 0)
    drawFlash(c, 'enemy', 26 * t.recoil)
  }
  c.restore()
  c.restore()
}

// ───── 地堡炮 ─────
// 图集每格是一款合着闸门的地堡，外框和左右两扇闸门都从同一格裁出。坐标以 1072 宽的版面为准。
export type HatchStyle = 'jungle' | 'mill' | 'tundra' | 'lab'
const hatchCells: Record<HatchStyle, readonly [x: number, y: number]> = { jungle: [9, 28], mill: [545, 28], tundra: [9, 448], lab: [545, 448] }
const plate = { w: 46, h: 34 }
const port = { w: 32.4, h: 21.8 }
// 一逻辑像素对应的版面像素，外框上沿另留出积雪的高度。
const hatchUnit = 518 / plate.w
const snowCap = 2.4
let hatches: Record<HatchStyle, { frame: HTMLCanvasElement; doors: [left: HTMLCanvasElement, right: HTMLCanvasElement] }>
const chamfer = (c: Pen, x: number, y: number, w: number, h: number, cut: number) => {
  c.beginPath()
  for (const [px, py] of [[cut, 0], [w - cut, 0], [w, cut], [w, h - cut], [w - cut, h], [cut, h], [0, h - cut], [0, cut]]) c.lineTo(x + px, y + py)
  c.closePath()
}
async function loadHatches() {
  const image = picture(new URL('../../assets/actors/hatch.webp', import.meta.url), 1072)
  await load(image)
  const left = (plate.w - port.w) / 2
  const top = (plate.h - port.h) / 2
  const bake = ([x, y]: readonly [number, number]) => {
    // 取外框内 (px, py) 起的一块，坐标为逻辑像素。
    const piece = (px: number, py: number, w: number, h: number, finish?: (c: Pen) => void) =>
      texture(w, h, c => {
        c.imageSmoothingQuality = 'high'
        cut(c, image, x + px * hatchUnit, y + py * hatchUnit, w * hatchUnit, h * hatchUnit, 0, 0, w, h)
        finish?.(c)
      })
    const door = (side: number) => piece(left + (side * port.w) / 2, top, port.w / 2, port.h)
    return {
      frame: piece(0, -snowCap, plate.w, plate.h + snowCap, c => {
        // 闸门后的井口：上沿在外框的阴影里，越往下越亮。
        const well = c.createLinearGradient(0, top + snowCap, 0, top + snowCap + port.h)
        well.addColorStop(0, '#040405')
        well.addColorStop(0.3, '#0b0b0d')
        well.addColorStop(1, '#1c1a19')
        c.fillStyle = well
        chamfer(c, left, top + snowCap, port.w, port.h, 1.6)
        c.fill()
      }),
      doors: [door(0), door(1)] as [HTMLCanvasElement, HTMLCanvasElement],
    }
  }
  return { jungle: bake(hatchCells.jungle), mill: bake(hatchCells.mill), tundra: bake(hatchCells.tundra), lab: bake(hatchCells.lab) }
}
export function drawBunker(c: Pen, t: Pick<Bunker, 'x' | 'y' | 'life' | 'open' | 'angle' | 'wait' | 'hit' | 'recoil'>, style: HatchStyle = 'jungle') {
  const alive = t.life > 0
  const { frame, doors } = hatches[style]
  c.save()
  c.translate(t.x, t.y + bunkerDepth)
  c.drawImage(frame, -plate.w / 2, -plate.h / 2 - snowCap, plate.w, plate.h + snowCap)
  c.save()
  chamfer(c, -port.w / 2, -port.h / 2, port.w, port.h, 1.6)
  c.clip()
  // 闸门打开时炮座从下方升起。
  c.drawImage(!alive ? turret.burnt : t.hit > 0 ? turret.mount.hit : turret.mount.normal, -13, -9 + (1 - t.open) * 20, 26, 19.5)
  const slide = (t.open * port.w) / 2
  if (t.open < 1) {
    c.drawImage(doors[0], -port.w / 2 - slide, -port.h / 2, port.w / 2, port.h)
    c.drawImage(doors[1], slide, -port.h / 2, port.w / 2, port.h)
  }
  c.restore()
  if (alive && t.open > 0.7) {
    const reach = bunkerReach * ((t.open - 0.7) / 0.3)
    c.rotate(t.angle)
    c.translate(-t.recoil * 4, 0)
    c.drawImage(turret.barrel, reach - 23, -3, 23, 6)
    if (t.wait <= bunkerSpec.lock) c.drawImage(red, reach - 6, -6, 12, 12)
    if (t.recoil > 0.6) {
      c.translate(reach, 0)
      drawFlash(c, 'enemy', 26 * t.recoil)
    }
  }
  c.restore()
}

// 装在首领机体上的旋转炮。x、y 为炮耳位置，reach 为炮管长度，armed 表示炮口亮红灯。
export function drawCannon(
  c: Pen,
  x: number,
  y: number,
  s: { gun: BossGun; angle: number; reach: number; recoil: number; armed: boolean; time: number },
) {
  const alive = s.gun.life > 0
  if (alive) {
    c.save()
    c.translate(x, y)
    c.rotate(s.angle)
    c.translate(-s.recoil * 4 - hitGlow(s.gun) * 1.6, 0)
    c.drawImage(turret.barrel, s.reach - 36, -4.75, 36, 9.5)
    drawGlare(c, s.gun, () => c.drawImage(turret.struck.barrel, s.reach - 36, -4.75, 36, 9.5))
    if (s.armed) c.drawImage(red, s.reach - 9, -9, 18, 18)
    if (s.recoil > 0.6) {
      c.translate(s.reach, 0)
      drawFlash(c, 'enemy', 30 * s.recoil)
    }
    c.restore()
  }
  c.drawImage(alive ? turret.mount.normal : turret.burnt, x - 10, y - 11, 28, 21)
  drawGlare(c, s.gun, () => c.drawImage(turret.struck.mount, x - 10, y - 11, 28, 21))
  drawGunDamage(c, s.gun, s.time, [x, y], [x, y])
}

export function drawFort(c: Pen, x: number, y: number, state: { cannonFlash: number; finale: number; sinkDuration?: number; flash: number; bossWait: number; volley: number; guns?: BossGun[]; phase?: number; time?: number; firedPorts?: number[] }) {
  // 先让连环爆炸覆盖完整堡垒，再让塔身逐渐下沉，地面以下的部分裁掉。
  const progress = fortSink(state.finale, state.sinkDuration)
  const guns = state.guns ?? []
  const body = fort.bodies[wreckIndex(guns)]
  if (progress > 0) {
    if (progress < 1) {
      c.save()
      c.beginPath()
      c.rect(x, y - 180, 120, 180)
      c.clip()
      c.drawImage(body, x, y - 180 + 180 * progress, 120, 180)
      c.restore()
    }
    c.save()
    c.globalAlpha *= Math.min(1, progress * 3)
    c.drawImage(fort.ruins, x, y - 38, 120, 38)
    c.restore()
    return
  }
  c.drawImage(body, x, y - 180, 120, 180)
  guns.forEach((gun, i) => drawGlare(c, gun, () => c.drawImage(fort.struck[i], x, y - 180, 120, 180)))
  if (state.flash > 0) coreFlash(c, x + coreX, y - coreHeight, 16)
  const phase = state.phase ?? 0
  if (phase) breach(c,x+83,y-104,state.time ?? 0,10)
  if (phase===2) breach(c,x+30,y-128,state.time ?? 0,8)
  guns.forEach((gun, i) => {
    const port = y + fortPortHeights[i]
    drawGunDamage(c, gun, state.time ?? 0, [x + fortGuns.x + 6, port], [x + fortStump, port])
  })
  if (state.finale) return
  if (state.cannonFlash > 0) for (const port of state.firedPorts ?? []) {
    c.save()
    c.translate(x + fortGuns.x, y + port)
    c.scale(-1, 1)
    drawFlash(c, 'enemy', 22 + 110 * state.cannonFlash)
    c.restore()
  }
  if (guns.length && state.bossWait < muzzleWarning) for (const port of fortPorts(phase, state.volley, guns)) {
    c.drawImage(red, x + fortGuns.x - 11, y + port - 11, 22, 22)
  }
}
