import { W, H, clamp01 } from '../game/constants'
import type { Run } from '../game/run'
import { hitFlash, type BossGun } from '../game/units'
import { box, load, picture, texture, tint, type Pen } from './art'
import { flames } from './grains'

export const frontline = picture(new URL('../../assets/scenery/frontline.webp', import.meta.url))
// 各关共用的场景摆件，新关卡可直接按名称复用。裁切框为原图坐标，
// 第五项是着地深度：车轮、碎石底部参差不齐，按它下沉后由地面盖住，不留缝隙。
const parts = {
  carrier: [12, 65, 494, 252, 14],
  nest: [518, 1, 480, 317, 11],
  truck: [1023, 76, 505, 243, 14],
  checkpoint: [0, 330, 535, 337, 7],
  tower: [612, 330, 310, 344, 7],
  furnace: [1022, 342, 503, 326, 7],
  line: [6, 732, 535, 265, 7],
  cold: [564, 701, 432, 296, 7],
  station: [1009, 679, 516, 333, 11],
}
export type Site = readonly [part: keyof typeof parts, x: number, bottom: number, width: number]

function haze(color: string) {
  return texture(40, 40, c => {
    const light = c.createRadialGradient(20, 20, 0, 20, 20, 20)
    light.addColorStop(0, color)
    light.addColorStop(1, 'transparent')
    c.fillStyle = light
    c.fillRect(0, 0, 40, 40)
  })
}
const smoke = haze('#161c23ec')
export const mist = haze('#d0eaffac')
const fire = haze('#ff731afa')
export function plume(c: Pen, x: number, y: number, time: number, size: number, cold = false) {
  c.save()
  const opacity = c.globalAlpha
  for (let i = 0; i < 10; i++) {
    const t = (time * (cold ? 0.43 : 0.76) + i / 10) % 1
    const w = size * (0.44 + 1.7 * t)
    c.globalAlpha = opacity * (1 - t)
    c.drawImage(
      cold ? mist : smoke,
      x - w / 2 + size * (t * 0.64 + Math.sin(5 * i + time * 4) * 0.16),
      y - size * t * 1.8 - w / 2,
      w,
      w,
    )
  }
  c.restore()
}

// 燃烧破口锚定在受损部件上，随机体移动；仅按模拟时间播放。
export function breach(c: Pen, x: number, y: number, t: number, r: number) {
  c.save()
  c.translate(x, y)
  c.fillStyle = '#151413e6'
  c.strokeStyle = '#9c7351'
  c.lineWidth = 0.65
  c.beginPath()
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      d = r * (i % 2 ? 0.6 : 1.1 + 0.22 * Math.sin(i * 7))
    c.lineTo(d * Math.cos(a), d * Math.sin(a) * 0.77)
  }
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
  burn(c, x, y, t, r)
}
// 只有火焰和烟，不画破口。
function burn(c: Pen, x: number, y: number, t: number, r: number) {
  c.save()
  c.translate(x, y)
  plume(c, 0, -2, t, r * 2.6)
  c.drawImage(fire, -r, -r * 1.4, r * 2, r * 2)
  flames(c, t, r)
  c.restore()
}

// 从机体贴图上切掉炮管并熏黑断口，只在预生成贴图时调用。cut 为切除范围，断口一侧带锯齿。
export function shearGun(c: Pen, cut: readonly (readonly [x: number, y: number])[], x: number, y: number, r: number) {
  c.save()
  c.globalCompositeOperation = 'destination-out'
  c.fillStyle = '#000'
  c.beginPath()
  for (const [px, py] of cut) c.lineTo(px, py)
  c.closePath()
  c.fill()
  c.globalCompositeOperation = 'source-atop'
  const soot = c.createRadialGradient(x, y, r * 0.2, x, y, r)
  soot.addColorStop(0, '#080605f5')
  soot.addColorStop(0.45, '#0c0908c8')
  soot.addColorStop(1, '#0c090800')
  c.fillStyle = soot
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}
// 按两门炮是否击毁挑选对应的机体贴图：0 完好，1 第一门毁，2 第二门毁，3 全毁。
export const wreckIndex = (guns: readonly BossGun[]) =>
  guns.reduce((index, gun, i) => index + (gun.life <= 0 ? 1 << i : 0), 0)
// 刚中弹时为 1，随后很快降到 0。
export const hitGlow = (gun: BossGun) => (gun.life > 0 ? clamp01(gun.hit / hitFlash) : 0)
// 首领炮口和手臂受击：paint 在原图上叠画 glare() 生成的亮图，按轮廓亮起后淡出。用户不要圆形白光，新增首领时照用。
export function drawGlare(c: Pen, gun: BossGun, paint: () => void) {
  const glow = hitGlow(gun)
  if (!glow) return
  c.save()
  c.globalAlpha *= glow
  paint()
  c.restore()
}
// 首领炮口的受损状态：血量过半后起火，击毁后断口持续燃烧。stump 为断口位置。
export function drawGunDamage(
  c: Pen,
  gun: BossGun,
  t: number,
  [x, y]: readonly [number, number],
  stump: readonly [number, number],
) {
  if (gun.life <= 0) burn(c, stump[0], stump[1], t, 6)
  else if (gun.life <= gun.full / 2) breach(c, x, y, t, 4)
}

// 整张摆件图集罩一层颜色。用压暗代替半透明时，摆件退到远处，又不会透出后面的背景。
export async function shadeSites(color: string) {
  await load(frontline)
  const { naturalWidth: w, naturalHeight: h } = frontline
  const sheet = document.createElement('canvas')
  sheet.width = w
  sheet.height = h
  const c = sheet.getContext('2d')!
  c.drawImage(frontline, 0, 0)
  tint(c, w, h, color)
  return sheet
}
// 静态摆件及其附带的火光、烟雾和探照灯。传入 shadeSites 的图集时摆件不透明，opacity 只作用于火光和烟雾。
export function drawSites(c: Pen, g: Run, sites: readonly Site[], opacity: number, sheet?: HTMLCanvasElement) {
  const t = g.time
  c.save()
  for (const [name, x, bottom, w] of sites) {
    const [sx, sy, sw, sh, sink] = parts[name]
    const h = (w * sh) / sw
    const y = bottom + (w * sink) / sw
    if (x + w < g.cam - 36 || x > g.cam + W + 36 || y < g.camY - 8 || y - h > g.camY + H + 12) continue
    c.globalAlpha = sheet ? 1 : opacity
    c.drawImage(sheet ?? frontline, sx, sy, sw, sh, x, y - h, w, h)
    c.globalAlpha = opacity
    if (name === 'line') {
      for (let i = 0; i < 8; i++) {
        const phase = (t * 2 + i / 8) % 1
        if (Math.sin(t * 2 + x) < 0.3) continue
        const dx = phase * (i - 4) * 6
        box(c, x + w * 0.47 + dx, y - h * 0.43 + phase * phase * 31 - 13 * phase, 1, 1.8, '#ffd689')
      }
    }
    if (name === 'carrier') {
      plume(c, x + w * 0.55, y - h * 0.41, t + x, 26)
      c.drawImage(fire, x + w * 0.55 - 11, y - h * 0.41 - 12, 22, 22 + 4 * Math.sin(t * 13))
    }
    if (name === 'cold') plume(c, x + w * 0.77, y - 5, t + x, 26, true)
    if (name === 'furnace') c.drawImage(fire, x + w * 0.67 - 55, y - 74, 110, 105 + 9 * Math.sin(t * 7))
    if (name === 'tower') {
      const bx = x + w * 0.9,
        by = y - h * 0.74
      c.save()
      c.translate(bx, by)
      c.rotate(0.35 + Math.sin(t * 0.75) * 0.26)
      const beam = c.createLinearGradient(0, 0, 154, 0)
      beam.addColorStop(0, '#fff2af66')
      beam.addColorStop(1, '#fff2af00')
      c.fillStyle = beam
      c.beginPath()
      c.moveTo(0, -2)
      c.lineTo(154, -26)
      c.lineTo(154, 26)
      c.lineTo(0, 2)
      c.fill()
      c.restore()
    }
  }
  c.restore()
}
