import { barrelHeight, barrelWidth } from '../game/geometry'
import { BRIDGE, STEEL } from '../game/layout'
import { Supply } from '../game/weapons'
import { cut, picture, texture, type Pen } from './art'

type Tile = HTMLCanvasElement

// 道具和桥梁只在加载时读取原图。按关卡用到的宽度预绘，共用同尺寸贴图。
function crop(image: HTMLImageElement, x: number, y: number, w: number, h: number, width: number, height: number) {
  return texture(width, height, c => {
    c.imageSmoothingQuality = 'high'
    cut(c, image, x, y, w, h, 0, 0, width, height)
  })
}

function weaponCase(base: Tile, letter: string) {
  return texture(26, 19, c => {
    c.drawImage(base, 0, 0, 26, 19)
    c.fillStyle = '#fff3bf'
    c.font = '900 13px monospace'
    c.textAlign = 'center'
    c.fillText(letter, 13, 14)
  })
}

const transport = picture(new URL('../../assets/actors/transport.webp', import.meta.url))
let barrel: Tile
let supplies: Record<Supply, Tile>
const platforms = new Map<number, Tile>()
const decks = new Map<number, Tile>()
const towers = new Map<number, Tile>()
// 桥塔压在两岸上，即使端部踏板坍塌也有支撑。原图塔身约占全宽的 5%。
const towerWidth = (span: number) => Math.round(span / 0.9)

export async function prepareProps(
  terrain: readonly { type: number; w: number }[],
  rivers: readonly (readonly [number, number, number])[],
) {
  const drum = picture(new URL('../../assets/props/barrel.webp', import.meta.url), 1086)
  const ammo = picture(new URL('../../assets/props/weapon.webp', import.meta.url), 1457)
  const kit = picture(new URL('../../assets/props/medkit.webp', import.meta.url), 1402)
  const steel = picture(new URL('../../assets/props/platform.webp', import.meta.url), 2172)
  const bridge = picture(new URL('../../assets/props/bridge.webp', import.meta.url))
  await Promise.all([drum, ammo, kit, steel, bridge, transport].map(image => image.decode()))
  barrel = crop(drum, 124, 32, 836, 1387, barrelWidth, barrelHeight)
  const base = crop(ammo, 26, 80, 1404, 920, 26, 19)
  supplies = {
    R: weaponCase(base, 'R'),
    S: weaponCase(base, 'S'),
    M: weaponCase(base, 'M'),
    L: weaponCase(base, 'L'),
    H: crop(kit, 10, 28, 1388, 1070, 25, 20),
  }
  for (const { type, w } of terrain) {
    if (type === STEEL && !platforms.has(w)) platforms.set(w, crop(steel, 10, 240, 2152, 266, w, 15))
    // 取桥面两个铆接点之间的重复单元，踏板倒计时互相独立。
    if (type === BRIDGE && !decks.has(w)) decks.set(w, crop(bridge, 305, 632, 467, 58, w, 11))
  }
  for (const [, w] of rivers) {
    if (!towers.has(w)) towers.set(w, crop(bridge, 15, 54, 1990, 578, towerWidth(w), 98))
  }
}

const beacon = texture(12, 12, c => {
  const glow = c.createRadialGradient(6, 6, 0, 6, 6, 6)
  glow.addColorStop(0, '#fff8bf')
  glow.addColorStop(0.28, '#ff361b')
  glow.addColorStop(1, '#ff260000')
  c.fillStyle = glow
  c.fillRect(0, 0, 12, 12)
})

export function drawBridge(c: Pen, x: number, y: number, w: number, time: number) {
  const width = towerWidth(w)
  const left = x - (width - w) / 2
  c.drawImage(towers.get(w)!, left, y - 98, width, 98)
  if (Math.floor(time * 3) % 2) {
    const inset = width * 0.028
    c.drawImage(beacon, left + inset - 6, y - 98, 12, 12)
    c.drawImage(beacon, left + width - inset - 6, y - 98, 12, 12)
  }
}

export function drawPlatform(c: Pen, x: number, y: number, w: number, bridge: boolean) {
  if (bridge) c.drawImage(decks.get(w)!, x, y, w, 11)
  else c.drawImage(platforms.get(w)!, x, y, w, 15)
}

export function drawBarrel(c: Pen, x: number, y: number) {
  c.drawImage(barrel, x - barrelWidth / 2, y - barrelHeight, barrelWidth, barrelHeight)
}

export function drawSupply(c: Pen, x: number, y: number, gun: Supply) {
  if (gun === Supply.medkit) c.drawImage(supplies.H, x - 12.5, y - 10, 25, 20)
  else c.drawImage(supplies[gun], x - 13, y - 9.5, 26, 19)
}

// 坐标原点在吊箱中心，机身与吊索随箱体一起升降。
export function drawTransport(c: Pen, x: number, y: number, age: number, cargo?: Supply) {
  c.save()
  c.translate(Math.round(x), Math.round(y))
  if (cargo) {
    c.strokeStyle = '#918773'
    c.lineWidth = 0.8
    c.beginPath()
    for (const side of [-1, 1]) {
      c.moveTo(side * 10, -23)
      c.lineTo(side * 11, -8)
    }
    c.stroke()
    drawSupply(c, 0, 0, cargo)
    c.fillStyle = '#75ffda'
    for (const side of [-1, 1]) {
      const edge = side * (16 + Math.sin(age * 6))
      c.fillRect(edge, -4, side, 8)
      c.fillRect(edge, -4, -3 * side, 1)
      c.fillRect(edge, 3, -3 * side, 1)
    }
  }
  c.drawImage(transport, -39, -45, 78, 26)
  // 前后桨毂位于原图宽度的 14% 和 91%，三叶旋翼反向旋转。
  rotor(c, -28, -40, age * 21)
  rotor(c, 32, -44, -age * 21 + Math.PI / 3)
  c.restore()
}

function rotor(c: Pen, x: number, y: number, phase: number) {
  c.save()
  c.translate(x, y)
  c.fillStyle = '#20252444'
  c.beginPath()
  c.ellipse(0, 0, 31, 1.7, 0, 0, Math.PI * 2)
  c.fill()
  for (let i = 0; i < 3; i++) {
    const angle = phase + i * 2 * Math.PI / 3
    const dx = 31 * Math.cos(angle)
    const dy = 1.7 * Math.sin(angle)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(dx, dy)
    c.strokeStyle = '#242624'
    c.lineWidth = 1.1
    c.stroke()
    c.beginPath()
    c.moveTo(dx * 0.89, dy * 0.89)
    c.lineTo(dx, dy)
    c.strokeStyle = '#e4b45a'
    c.stroke()
  }
  c.restore()
}
