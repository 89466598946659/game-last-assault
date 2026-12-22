import { breach } from './battlefield'
import { box, picture, texture, W, H, type Pen } from './art'
import { belts, end, fortX, fortY, presses, pressAge, ram } from './level'
import { coreHeight, coreRadius, coreX, fortSink, armPose } from './machineGeometry'
import type { Run } from './game'

export const foundry = picture(new URL('../assets/scenery/factory.png', import.meta.url))
const black = '#101922',
  edge = '#abbac0'
function disc(c: Pen, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fill()
}
export function millBackground(c: Pen, cam: number, time: number) {
  const width = (H * foundry.width) / foundry.height
  c.drawImage(foundry, (-(width - W) * cam) / (end - W), 0, width, H)
  box(c, 0, 0, W, H, '#0e18294d')
  const cold = Math.max(0, Math.min(1, (cam - 3200) / 240, (4470 - cam) / 240))
  if (cold) box(c, 0, 0, W, H, `rgba(5,55,83,${cold * 0.42})`)
  const heat = Math.max(0, Math.min(1, (cam - 1900) / 280, (3350 - cam) / 300))
  if (heat) box(c, 0, 0, W, H, `rgba(205,68,12,${heat * 0.16})`)
  // 近景承重柱与工段编号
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
    box(c, x - 25, 77, 50, 23, black)
    box(c, x - 24, 78, 48, 21, i === 4 ? '#225675' : '#97441f')
    c.font = 'bold 14px monospace'
    c.fillStyle = '#ffe7b6'
    c.fillText(['A-01', 'B-02', 'B-03', 'C-04', 'COLD', 'D-06'][i], x - 17, 93)
  }
  for (let i = 0; i < 42; i++) {
    const x = (((i * 83 - cam * 0.65 + time * 9) % W) + W) % W
    box(c, x, 240 - ((i * 73 + time * (13 + (i % 9))) % 210), 0.8, 1.6, cold > 0.3 ? '#bceaff88' : '#ffc263a0')
  }
}
// 同一张图集的四个区域分别是机座、油缸、巡检机和检修地板。
const atlas = picture(new URL('../assets/actors/foundry.webp', import.meta.url))
let floor: HTMLCanvasElement, roller: HTMLCanvasElement, links: HTMLCanvasElement
export async function prepareMill() {
  await atlas.decode()
  floor = texture(152, 55, c => {
    c.drawImage(atlas, 611, 925, 632, 227, 0, 0, 152, 55)
    const shade = c.createLinearGradient(0, 0, 0, 55)
    shade.addColorStop(0, '#06132300')
    shade.addColorStop(0.25, '#06132355')
    shade.addColorStop(1, '#050d19cc')
    c.fillStyle = shade
    c.fillRect(0, 0, 152, 55)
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
export function deck(c: Pen, x: number, y: number, w: number, cam: number) {
  box(c, x, y, w, H - y, black)
  c.save()
  c.beginPath()
  c.rect(x, y, w, H - y)
  c.clip()
  for (let i = Math.max(0, Math.floor((cam - x) / 152)); i * 152 < w && x + i * 152 < cam + W; i++) {
    const at = x + i * 152
    for (let row = y; row < H; row += 55) c.drawImage(floor, at, row, 152, 55)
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
  c.drawImage(atlas, 4, 832, 583, 347, -17, -20, 34, 20)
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
  if (hit > 0) glow(c, 0, -10, (9 * hit) / 0.08, '#fff0a7')
  c.restore()
}

function conveyor(c: Pen, x: number, w: number, travel: number, cam: number, dir: number) {
  c.save()
  c.beginPath()
  c.rect(x, 215, w, 17)
  c.clip()
  box(c, x, 215, w, 17, '#100f12')
  const left = Math.max(0, cam - x),
    right = Math.min(w, cam + W - x)
  for (let i = Math.floor(left / 14) * 14; i < right; i += 14) wheel(c, x + i + 7, 224, 5.5, travel)
  // 滚筒轴承固定在机架上，带面和回程链反向运行。
  for (const side of [1, -1]) {
    const offset = (side * travel) % 96
    for (let i = Math.floor((left - offset) / 96) * 96 + offset; i < right; i += 96) {
      c.drawImage(links, x + i, side === 1 ? 215 : 229, 96, side === 1 ? 4 : 3)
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

// 缸座固定，锤头和活塞杆共用碰撞计算的下沿。只拉长镀铬杆的直线部分。
function piston(c: Pen, x: number, age: number, r: number, target = x, fall = 0, broken = false, impactAge = age) {
  const { warning, bottom } = ram(age)
  const y = bottom + (fortY - bottom) * fall
  const top = r === 29 ? 13 : 0
  const head = r === 29 ? 32 : 25
  if (warning && !broken) {
    const pulse = 0.55 + 0.25 * Math.sin(age * 29)
    box(c, target - r, 67, 2 * r, 148, '#fe28161f')
    for (const sign of [-1, 1]) {
      box(c, target + sign * r, 67, 0.75, 148, '#ff5d50bb')
      glow(c, target + sign * r, 213, 6, '#ff2200')
    }
    c.save()
    c.globalAlpha = pulse
    box(c, target - r, 212, 2 * r, 3, '#ff4b26')
    for (let dx = 2; dx < 2 * r - 2; dx += 6) box(c, target - r + dx, 210, 3, 2, '#ffcc82')
    c.restore()
  }
  const mount = top + 17
  c.drawImage(atlas, 721, 298, 490, 75, x - r, mount, 2 * r, y - head - mount + 1)
  c.drawImage(atlas, 721, 87, 490, 184, x - r, top, 2 * r, 19)
  c.drawImage(atlas, 721, 402, 490, 315, x - r, y - head, 2 * r, head)
  if (warning && !broken) glow(c, x, top + 7, 5 + Math.sin(age * 29), '#ff1900')
  // 触地瞬间向两侧喷出铁屑。
  const t = impactAge - 1.02
  if (t >= 0 && t < 0.32 && !broken) {
    for (let i = 0; i < 18; i++) {
      const dx = (i % 2 ? 1 : -1) * (r * 0.7 + t * (35 + i * 7))
      const dy = t * (30 + ((i * 17) % 83)) - 245 * t * t
      if (dy > 0) box(c, x + dx, 214 - dy, 1.4, 0.7, i % 3 ? '#ff9339' : '#fff8c6')
    }
  }
}
export function millLine(c: Pen, g: Run) {
  for (const [x, w, speed] of belts)
    if (x + w >= g.cam && x <= g.cam + W) conveyor(c, x, w, g.time * speed, g.cam, Math.sign(speed))
  presses.forEach((x, i) => {
    if (x >= g.cam - 25 && x <= g.cam + W + 25) piston(c, x, pressAge(g.time, i), 20)
  })
  for (const b of g.crawlers)
    if (b.life > 0 && b.x >= g.cam - 20 && b.x <= g.cam + 500) drawCrawler(c, b.x, b.y, b.wait, b.hit)
}

export function grinder(
  c: Pen,
  g: Pick<Run, 'armX' | 'armFrom' | 'armAge' | 'flash' | 'finale'> & Partial<Pick<Run, 'armSweep' | 'phase' | 'time'>>,
) {
  c.save()
  c.translate(fortX, 0)
  const sweep = g.armSweep ?? 0
  const pose = armPose(g.armFrom, g.armX, sweep, g.armAge)
  const hand = pose.x - fortX
  if (sweep && g.armAge < 1.83 && !g.finale) {
    const start = g.armX - fortX
    box(c, start + Math.sign(sweep) * 29, 67, sweep, 148, '#ff8c172d')
    for (let i = 1; i <= 5; i++) {
      const at = start + Math.sign(sweep) * (24 + i * 16)
      for (let j = -4; j <= 4; j++) box(c, at - Math.sign(sweep) * Math.abs(j), 209 + j, 2, 1, '#ffbd54')
    }
  }
  const collapse = fortSink(g.finale)
  const fall = Math.min(1, Math.max(0, (g.finale - 0.55) / 0.42)) ** 2
  // 冷库防火门在设备后方，断电后上卷。
  box(c, 12, 17, 108, 198, '#09131e')
  const open = Math.max(0, collapse * 2 - 1)
  for (let i = 0; i < 12; i++) {
    const y = 17 + i * 16 - open * 165
    if (y > 0) c.drawImage(atlas, 615, 926, 625, 48, 12, y, 108, 16)
  }
  box(c, 12, 17, 108, 198, '#07172477')
  if (open) {
    const fog = c.createLinearGradient(0, 215, 0, 215 - open * 85)
    fog.addColorStop(0, '#c2efffbc')
    fog.addColorStop(1, '#6dbdff00')
    c.fillStyle = fog
    c.fillRect(12, 215 - open * 85, 108, open * 85)
  }
  for (let i = -360; i < 120; i += 120) c.drawImage(atlas, 611, 924, 633, 75, i, 0, 120, 17)
  c.drawImage(atlas, 745, 91, 440, 68, hand - 32, 3, 64, 12)
  for (const dx of [-23, 23]) wheel(c, hand + dx, 9, 5, hand)
  piston(c, hand, pose.age, 29, g.armX - fortX, fall, g.finale > 0, g.armAge)
  // 核心在图集 (252,485)，下半部按受击圆心和地面锚点定标。
  const cx = coreX,
    cy = fortY - coreHeight
  const left = cx - ((252 - 15) * 120) / 675
  const scale = 120 / 675
  const seam = cy - (485 - 350) * scale
  const base = cy + (709 - 485) * scale
  c.drawImage(atlas, 611, 925, 632, 73, 0, base - 1, 120, fortY - base + 1)
  c.save()
  c.beginPath()
  c.rect(-2, 0, 124, fortY)
  c.clip()
  // 管路与反应炉分开破裂，残骸压在原位的钢底座上。
  c.save()
  c.translate(0, collapse * 126)
  c.translate(60, seam)
  c.rotate(-collapse * 0.48)
  c.globalAlpha = 1 - collapse * 0.8
  c.drawImage(atlas, 15, 0, 675, 350, left - 60, 35 - seam, 120, seam - 35 + 0.2)
  c.restore()
  c.save()
  c.translate(60, base + collapse * 57)
  c.rotate(collapse * 0.24)
  c.drawImage(atlas, 15, 350, 675, 359, left - 60, seam - base, 120, base - seam)
  c.restore()
  if (!g.finale) {
    glow(c, cx, cy, coreRadius * (1.3 + 0.12 * Math.sin(g.armAge * 9)), '#ff2600')
    if (g.phase) breach(c, 87, 139, g.time ?? 0, 9)
    if (g.phase === 2) breach(c, 32, 84, g.time ?? 0, 7)
    if (g.flash > 0) glow(c, cx, cy, 24, '#fffaba')
  }
  c.restore()
  c.restore()
}
