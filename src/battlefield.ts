import { box, picture, texture, type Pen, W, H } from './art'
import type { Run } from './game'
import { heightAt } from './canyon'
import { rivers } from './level'

export const frontline = picture(new URL('../assets/scenery/frontline.webp', import.meta.url))
const parts = {
  carrier: [12, 65, 494, 252],
  nest: [518, 1, 480, 317],
  truck: [1023, 76, 505, 243],
  checkpoint: [0, 330, 535, 337],
  tower: [612, 330, 310, 344],
  furnace: [1022, 342, 503, 326],
  line: [6, 732, 535, 265],
  cold: [564, 701, 432, 296],
  station: [1009, 679, 516, 333],
}
type Site = [keyof typeof parts, number, number, number]
const jungle: Site[] = [
  ['nest', 20, 215, 88],
  ['carrier', 332, 215, 149],
  ['tower', 840, 210, 100],
  ['truck', 1140, 210, 120],
  ['nest', 1460, 211, 107],
  ['checkpoint', 1900, 209, 152],
  ['truck', 2305, 215, 122],
  ['carrier', 2435, 215, 129],
  ['nest', 2810, 176, 94],
  ['tower', 3160, 211, 112],
  ['carrier', 3690, 215, 130],
  ['nest', 4030, 180, 95],
  ['tower', 4390, 211, 120],
  ['checkpoint', 4550, 211, 125],
  ['nest', 4840, 173, 77],
  ['truck', 5060, 215, 123],
  ['checkpoint', 5340, 215, 141],
]
const mill: Site[] = [
  ['truck', 170, 215, 162],
  ['line', 638, 215, 210],
  ['line', 1120, 215, 242],
  ['line', 1550, 215, 245],
  ['line', 1960, 176, 167],
  ['furnace', 2340, 215, 205],
  ['furnace', 2790, 215, 192],
  ['furnace', 3290, 180, 185],
  ['cold', 3520, 215, 113],
  ['cold', 3770, 215, 146],
  ['cold', 4080, 215, 144],
  ['cold', 4350, 175, 116],
  ['line', 4570, 215, 240],
  ['line', 4940, 215, 216],
]
const cliffs: Site[] = [
  ['tower', -6, heightAt(19) + 3, 103],
  ['station', -28, heightAt(39) + 6, 135],
  ['tower', 382, heightAt(59) + 3, 101],
  ['station', -28, heightAt(64) + 6, 135],
  ['station', -28, heightAt(84) + 6, 135],
  ['tower', -6, heightAt(99) + 3, 105],
  ['station', 374, heightAt(109) + 6, 135],
  ['cold', 373, heightAt(114), 93],
]

function haze(color: string) {
  return texture(40, 40, c => {
    const light = c.createRadialGradient(20, 20, 0, 20, 20, 20)
    light.addColorStop(0, color)
    light.addColorStop(1, 'transparent')
    c.fillStyle = light
    c.fillRect(0, 0, 40, 40)
  })
}
const smoke = haze('#161c23ec'),
  steam = haze('#d0eaffac'),
  fire = haze('#ff731afa')
export function plume(c: Pen, x: number, y: number, time: number, size: number, cold = false) {
  c.save()
  const opacity = c.globalAlpha
  for (let i = 0; i < 10; i++) {
    const t = (time * (cold ? 0.43 : 0.76) + i / 10) % 1
    const w = size * (0.44 + 1.7 * t)
    c.globalAlpha = opacity * (1 - t)
    c.drawImage(
      cold ? steam : smoke,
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
  plume(c, 0, -2, t, r * 2.6)
  c.drawImage(fire, -r, -r * 1.4, r * 2, r * 2)
  for (let i = 0; i < 6; i++) {
    const age = (t * 1.8 + i / 6) % 1
    const h = r * (0.45 + Math.sin(i * 3 + t * 12) * 0.17)
    box(c, Math.sin(i * 8 + t * 3) * r * 0.44, -age * r * 1.4, 1.45, h * (1 - age), i % 2 ? '#ff7924' : '#ffda72')
  }
  c.restore()
}

export function drawSites(c: Pen, g: Run) {
  const sites = g.canyon ? cliffs : g.factory ? mill : jungle
  const t = g.time
  c.save()
  if (g.canyon) {
    // 岩台下沿的水珠先聚集，随后加速坠落。
    for (const ledge of g.platforms) {
      if ((ledge.w !== 100 && ledge.w !== 116) || ledge.y < g.camY - 60 || ledge.y > g.camY + H) continue
      const age = (t * 0.68 + Math.abs(ledge.y) * 0.027) % 1
      const drop = Math.max(0, age - 0.6)
      const x = ledge.x + ledge.w * (ledge.x % 3 ? 0.32 : 0.68)
      box(c, x, ledge.y + 15 + drop * drop * 250, 0.8, 1 + drop * 7, '#bde5f5ac')
    }
    const fog = Math.max(0, Math.min(1, (g.tier - 31) / 9, (60 - g.tier) / 8))
    for (let i = 0; i < 5 && fog; i++) {
      c.globalAlpha = fog * 0.43
      c.drawImage(steam, ((t * 16 + i * 177) % 850) - 420, g.camY + 35 * i - 60, 460, 200)
    }
  } else if (g.factory) {
    // 生产线顶部排气阀间歇泄压。
    for (const x of [514, 1210, 1680, 2560, 3080, 3970, 4710, 5240]) {
      if (x < g.cam - 70 || x > g.cam + W + 60) continue
      const age = (t + x * 0.023) % 4
      if (age > 1.5) continue
      c.save()
      c.globalAlpha = Math.sin((age * Math.PI) / 1.5) * 0.5
      plume(c, x + age * 17, 126 - age * 12, t, 22, true)
      c.restore()
    }
  } else {
    for (const [x, w] of rivers) {
      if (x + w < g.cam || x > g.cam + W) continue
      for (let i = 0; i < 12; i++) {
        const age = (t * 0.6 + i * 0.23) % 1
        const px = x + ((i * 83 + t * 14) % w)
        box(c, px, 229 - Math.sin(age * Math.PI) * (2 + (i % 5)), 1, 1.5, '#c3e7f8ba')
      }
    }
    const dusk = Math.max(0, Math.min(1, (g.cam - 1800) / 1400))
    box(c, g.cam, 0, W, H, `rgba(36,22,37,${dusk * 0.2})`)
    for (let i = 0; i < 13; i++) {
      const a = t * 0.32 + i * 7
      const x = g.cam + ((i * 107 + t * 18 + Math.sin(a) * 15 + g.cam * 0.36) % 510) - 15
      const y = (i * 31 + t * 15) % 222
      c.save()
      c.translate(x, y)
      c.rotate(a * 3)
      box(c, -1.5, 0, 3, 1.1, i % 2 ? '#ad953cb8' : '#516021bf')
      c.restore()
    }
  }
  for (const [name, x, y, w] of sites) {
    const [sx, sy, sw, sh] = parts[name],
      h = (w * sh) / sw
    if (x + w < g.cam - 36 || x > g.cam + W + 36 || y < g.camY - 8 || y - h > g.camY + H + 12) continue
    c.globalAlpha = g.factory ? 0.66 : g.canyon ? 0.72 : 0.88
    c.drawImage(frontline, sx, sy, sw, sh, x, y - h + 1, w, h)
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
