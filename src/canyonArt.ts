import { breach } from './battlefield'
import { box, picture, type Pen, W, H } from './art'
import { soldier } from './actors'
import { drawPlatform } from './props'
import { ledges, bankAngle, summit, rise } from './canyon'
import { fortSink } from './machineGeometry'
import type { Run } from './game'

const gorge = picture(new URL('../assets/scenery/canyon.webp', import.meta.url))
const aircraft = picture(new URL('../assets/actors/owl.webp', import.meta.url))
const terrain = picture(new URL('../assets/scenery/ledges.webp', import.meta.url))
export const canyonImages = [gorge, aircraft, terrain]

export function canyonBackground(c: Pen, g: Run) {
  const h = (W * gorge.height) / gorge.width
  const offset = (h - H) * (1 - g.progress)
  c.drawImage(gorge, 0, -offset, W, h)
  box(c, 0, 0, W, H, '#061c3080')
  // 货梯导轨固定在峡壁上，踏板独立运动。
  for (const lift of g.lifts) {
    const top = lift.top - g.camY,
      bottom = lift.bottom - g.camY
    if (bottom < -16 || top > H) continue
    for (const dx of [6, lift.w - 6]) {
      const x = lift.x + dx
      box(c, x - 1.5, top, 3, bottom - top + 13, '#122331')
      box(c, x - 0.7, top, 0.8, bottom - top + 13, '#77817c')
      for (let y = top; y <= bottom; y += 24) box(c, x - 2, y, 4, 2, '#554f42')
    }
  }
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

export function cliffPlatform(c: Pen, p: (typeof ledges)[number], time: number) {
  const { x, y, w } = p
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
  if (w === 64) {
    drawPlatform(c, x, y, w, false)
    for (const dx of [6, w - 6]) {
      box(c, x + dx - 3, y, 6, 12, '#352b22')
      box(c, x + dx - 2, y + 1, 4, 9, '#b9782d')
      box(c, x + dx - 1, y + 2, 2, 3, '#fff2af')
    }
    box(c, x + 19, y + 1, 26, 11, '#172028')
    for (let i = -1; i <= 1; i++) {
      const at = x + 32 + i * 8
      for (let j = -3; j <= 3; j++)
        box(c, at + j, y + 3 + Math.abs(j), 1, 2.5, Math.sin(time * 7) > 0 ? '#ffe291' : '#fdad3b')
    }
    return
  }
  if (!p.type || w === 96 || w === 160) {
    drawPlatform(c, x, y, w, false)
    if (!p.type) box(c, x, y + 14, w, 48, '#142e38')
    if (w === 160) {
      box(c, x + 5, y + 4, 38, 11, '#162b31')
      c.fillStyle = '#ffdf8a'
      c.font = 'bold 8px monospace'
      c.fillText('↑ ' + String(215 - y), x + 8, y + 12)
    }
    return
  }
  const layer = (215 - y) / rise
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
export function drawRaider(
  c: Pen,
  x: number,
  y: number,
  face: number,
  time: number,
  kick: number,
  top: number,
  tilt = 0,
) {
  const hook = y - 23
  c.save()
  c.strokeStyle = '#111822'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(x + Math.sin(time * 2) * 4, top)
  c.lineTo(x, hook)
  c.stroke()
  c.translate(x, hook)
  c.rotate(tilt)
  soldier(c, 0, 23, face, 0, { kind: 'patrol', air: 1, kick, time })
  c.scale(face, 1)
  // 安全背带和索降器复用空中姿势，绕同一挂点转动。
  box(c, -8, -1, 5, 10, '#252a28')
  box(c, -7, 0, 3, 6, '#67644e')
  c.strokeStyle = '#d19149'
  c.lineWidth = 1.4
  c.beginPath()
  c.moveTo(-6, 6)
  c.lineTo(0, 0)
  c.lineTo(4, 7)
  c.stroke()
  box(c, -2, -2, 4, 4, '#292e36')
  box(c, -1, -1, 2, 2, '#ffd279')
  c.restore()
}
export function drawOwl(c: Pen, x: number, y: number, time: number, wait: number, flash: number) {
  for (const side of [-1, 1]) {
    const at = x + side * 42
    const flame = 10 + Math.sin(time * 38 + side) * 2 + 6 * Math.abs(Math.cos(time * 0.93))
    const jet = c.createLinearGradient(0, y, 0, y + flame + 10)
    jet.addColorStop(0, '#fff7bd')
    jet.addColorStop(1, '#ff623100')
    c.fillStyle = jet
    c.fillRect(at - 6, y - 5, 12, flame + 15)
  }
  c.drawImage(aircraft, x - 88, y - 45, 176, 58)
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
  if (wait < 0.55)
    for (const side of [-1, 1]) {
      box(c, x + side * 42 - 3, y + 5, 6, 3, Math.floor(wait * 16) % 2 ? '#fff999' : '#ff2828')
    }
}
export function drawCanyon(c: Pen, g: Run) {
  for (const e of g.raiders)
    if (e.active && e.life > 0 && e.y > g.camY && e.y < g.camY + 300)
      drawRaider(c, e.x, e.y, e.face, g.time, e.kick, g.camY, e.tilt)
  for (const r of g.rocks) {
    if (r.wait > 0) {
      const y = g.camY + 46
      box(c, r.x - 12, y, 24, r.stop - y, '#e136262f')
      box(c, r.x - 1, y, 2, r.stop - y, '#ff5c4baf')
      for (let j = 0; j < 9; j++)
        box(c, r.x - 9 + j, y + j, 18 - j * 2, 1, Math.floor(g.time * 9) % 2 ? '#ff4735' : '#ffda74')
      continue
    }
    c.save()
    c.translate(r.x, r.y)
    const variant = Math.abs(Math.floor(r.stop / rise)) % 3
    const [sx, sy, sw, sh] = [
      [178, 450, 276, 233],
      [619, 444, 284, 252],
      [1060, 445, 262, 246],
    ][variant]
    for (let i = 0; i < 4; i++) {
      const t = (g.time * 3 + i * 0.25) % 1
      const size = 3 - t * 2
      c.drawImage(terrain, sx, sy, sw, sh, Math.sin(i * 4 + g.time) * 13, -8 - t * 22, size, size)
    }
    c.rotate(g.time * (variant === 1 ? -4 : 5))
    c.drawImage(terrain, sx, sy, sw, sh, -13, -12, 26, 24)
    c.restore()
  }
  if (g.inFort) {
    const fall = fortSink(g.finale)
    if (g.diveX !== undefined && !g.finale) {
      const aim = g.diveX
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
    c.save()
    c.translate(g.owl.x, g.owl.y + fall * 110)
    c.rotate(bankAngle(g.owl.time) + fall * 0.8)
    c.globalAlpha = 1 - fall
    drawOwl(c, 0, 0, g.owl.time, g.bossWait, g.flash)
    if (g.phase) breach(c, -46, -24, g.time, 6)
    if (g.phase === 2) breach(c, 39, -23, g.time, 5)
    if (g.cannonFlash > 0 && !g.finale)
      for (const side of [-1, 1]) box(c, side * 42 - 2, 7, 4, 60 * g.cannonFlash, '#ffda77')
    c.restore()
  }
}
