import { H, W, groundY, scale } from '../../game/constants'
import { SOLID, BRIDGE, type Platform } from '../../game/layout'
import { stalkerSpec } from '../../game/units'
import { soldier } from '../../render/actors'
import { box, cut, oval, pave, picture, poseSheet, seamless, texture, type Pen } from '../../render/art'
import { drawWater } from '../../render/effects'
import { drawFort } from '../../render/machines'
import { drawBridge, drawPlatform } from '../../render/props'
import { drawSites, plume, type Site } from '../../render/sites'
import { inMeadow, meadows, rivers } from './layout'
import type { JungleRun, Stalker } from './run'

const jungle = picture(new URL('../../../assets/scenery/jungle.webp', import.meta.url))
const rock = picture(new URL('../../../assets/scenery/rock.webp', import.meta.url))
const meadow = picture(new URL('../../../assets/scenery/meadow.webp', import.meta.url), 1536)
const ghillie = picture(new URL('../../../assets/actors/stalker.webp', import.meta.url), 1254)
const sites: readonly Site[] = [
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

let backdrop: HTMLCanvasElement
// 高草贴图。前排盖住人物下半身，后排在人物身后；底边略低于地面。
const grassTile = 112
const front = 25
const back = 33
let blades: HTMLCanvasElement
let thicket: HTMLCanvasElement
// 雨云，压在天空上方。
let clouds: HTMLCanvasElement
// 伏兵抖动时单独摇晃的一丛草。
const tuftWidth = 44
let tuft: HTMLCanvasElement
let bush: HTMLCanvasElement
// 雨丝贴图，纵向可循环。
const rainW = 240
const rainH = 270
let rainTile: HTMLCanvasElement
let pose: Awaited<ReturnType<typeof poseSheet<keyof typeof stances>>>
const stances = {
  prone: [4, 328, 456, 172, 240, 498],
  coil: [488, 220, 300, 284, 640, 498],
  leap: [860, 108, 388, 368, 1040, 476],
  run0: [16, 720, 416, 460, 235, 1176],
  run1: [476, 716, 280, 432, 610, 1146],
  run2: [792, 720, 444, 460, 1020, 1176],
} as const
export async function prepareJungle() {
  await Promise.all([jungle, rock, meadow].map(image => image.decode()))
  pose = await poseSheet(ghillie, stances, 0.082, 1.55)
  const row = (y: number, h: number, height: number) =>
    seamless(grassTile, height, 14, c => {
      c.imageSmoothingQuality = 'high'
      cut(c, meadow, 0, y, 1536, h, 0, 0, grassTile + 14, height)
    })
  blades = row(56, 390, front)
  thicket = row(644, 334, back)
  clouds = texture(W, 150, c => {
    const shade = c.createLinearGradient(0, 0, 0, 150)
    shade.addColorStop(0, '#111a27f4')
    shade.addColorStop(0.45, '#1a2634d8')
    shade.addColorStop(1, '#1a263400')
    c.fillStyle = shade
    c.fillRect(0, 0, W, 150)
  })
  const clump = (y: number, h: number, height: number) => texture(tuftWidth, height, c => {
    cut(c, meadow, 300, y, 540, h, 0, 0, tuftWidth, height)
    // 两侧渐隐，融进整片草里。
    c.globalCompositeOperation = 'destination-in'
    const fade = c.createLinearGradient(0, 0, tuftWidth, 0)
    for (const [at, color] of [[0, '#0000'], [0.25, '#000'], [0.75, '#000'], [1, '#0000']] as const) fade.addColorStop(at, color)
    c.fillStyle = fade
    c.fillRect(0, 0, tuftWidth, height)
  })
  tuft = clump(56, 390, front)
  bush = clump(644, 334, back)
  rainTile = texture(rainW, rainH, c => {
    c.lineCap = 'round'
    for (let i = 0; i < 90; i++) {
      const x = (i * 97.3) % rainW
      const y = (i * 61.7) % rainH
      const l = 9 + (i % 5) * 3
      c.strokeStyle = i % 3 ? '#b9d2e638' : '#d4e6f25c'
      c.lineWidth = i % 3 ? 0.35 : 0.5
      // 越界的雨丝在对侧补画，循环时不断开。
      for (const dx of [0, -rainW]) for (const dy of [0, -rainH]) {
        c.beginPath()
        c.moveTo(x + dx + l * 0.22, y + dy)
        c.lineTo(x + dx, y + dy + l)
        c.stroke()
      }
    }
  })
  backdrop = texture(576, H, (c) => {
    c.drawImage(jungle, 0, -10, 576, 384)
    const haze = c.createLinearGradient(0, 45, 0, H)
    haze.addColorStop(0, '#13232c08')
    haze.addColorStop(0.6, '#10272942')
    haze.addColorStop(1, '#04192399')
    c.fillStyle = haze
    c.fillRect(0, 0, 576, H)
  })
}
export function jungleBackground(c: Pen, { cam, camEnd, time, rain, bolt }: JungleRun) {
  const offset = Math.round((96 * scale * cam) / camEnd)
  c.drawImage(backdrop, offset, 0, W * scale, H * scale, 0, 0, W, H)
  if (rain) {
    box(c, 0, 0, W, H, `rgba(6,13,28,${rain * 0.4})`)
    c.globalAlpha = rain
    c.drawImage(clouds, 0, 0, W, 150)
    c.globalAlpha = 1
  }
  // 闪电只照亮远景，不闪全屏。
  if (bolt) box(c, 0, 0, W, H, `rgba(176,205,240,${bolt * 0.26})`)
  // 下雨后萤火虫隐去。
  for (let i = 0; i < 35 * (1 - rain); i++) {
    const x = (((i * 137 + time * 5 - cam * 0.55) % W) + W) % W
    const y = 92 + ((i * 47) % 129) + Math.sin(time + i) * 5
    c.fillStyle = '#ffdf9180'
    c.beginPath()
    c.arc(x, y, 0.24 + (i % 3) * 0.12, 0, Math.PI * 2)
    c.fill()
  }
}

const tiles = new Map<number, HTMLCanvasElement>()
function ground(c: Pen, x: number, y: number, w: number) {
  let tile = tiles.get(w)
  if (!tile) {
    tile = texture(w, 154, ctx => paintRock(ctx, w))
    tiles.set(w, tile)
  }
  c.drawImage(tile, x, y, w, 154)
}

function paintRock(c: Pen, w: number) {
  const width = 242
  for (let left = 0; left < w; left += width) {
    const span = Math.min(width, w - left)
    c.drawImage(rock, 0, 0, (rock.width * span) / width, rock.height, left, 0, span, 154)
  }
  const shade = c.createLinearGradient(0, 0, 0, 84)
  shade.addColorStop(0, '#1e301612')
  shade.addColorStop(1, '#06181bdd')
  c.fillStyle = shade
  c.fillRect(0, 0, w, 154)
}

const visible = (g: JungleRun, x: number, w: number) => x + w >= g.cam && x <= g.cam + W

export function jungleScenery(c: Pen, g: JungleRun) {
  const t = g.time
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
  drawSites(c, g, sites, 0.88)
  for (const [x, w, y] of rivers) if (visible(g, x, w)) drawBridge(c, x, y, w, t)
  for (const [x, y, w] of meadows) if (visible(g, x, w)) grass(c, g, thicket, x, y, w, back, 0.5)
}
// 整片草以根部为轴随风摆动，雨越大摆得越开。
function grass(c: Pen, g: JungleRun, tile: HTMLCanvasElement, x: number, y: number, w: number, height: number, phase: number) {
  const lean = Math.sin(g.time * (1.3 + g.rain) + x + phase) * (0.05 + g.rain * 0.07) - g.rain * 0.08
  c.save()
  c.translate(x, y + 2)
  c.transform(1, 0, -lean, 1, 0, 0)
  pave(c, tile, 10, -height, w - 20, Math.max(0, g.cam - x - 8), Math.min(w, g.cam + W - x + 8))
  // 两端用渐低的草丛收尾，不留竖直切口。
  for (const [at, size] of [[8, 0.72], [18, 0.95], [w - 18, 0.95], [w - 8, 0.72]]) {
    const wide = tuftWidth * 0.8 * size
    c.drawImage(tile === blades ? tuft : bush, at - wide / 2, -height * size, wide, height * size)
  }
  c.restore()
}
export function drawStalker(c: Pen, s: Pick<Stalker, 'x' | 'y' | 'state' | 'face' | 'hit' | 'travel'>, lit = 0) {
  const name =
    s.state === 'hide' ? 'prone' : s.state === 'rustle' || s.state === 'rest' ? 'coil' : s.state === 'leap' ? 'leap'
    : (['run0', 'run1', 'run2', 'run1'] as const)[Math.floor(s.travel * 0.09) % 4]
  c.save()
  c.translate(s.x, s.y)
  if (s.state === 'run' || s.state === 'rest') oval(c, 0, 0, 11, 1.7, '#07131588')
  c.scale(s.face, 1)
  pose(c, name, s.hit > 0)
  if (lit) {
    c.globalAlpha = lit * 0.75
    pose(c, name, true)
  }
  c.restore()
}
export function jungleMachinery(c: Pen, g: JungleRun) {
  for (const s of g.stalkers) if (s.life > 0 && visible(g, s.x - 30, 60)) drawStalker(c, s, s.state === 'hide' ? g.bolt : 0)
}
// 前排草和雨在人物之前、子弹之后。
export function jungleVeil(c: Pen, g: JungleRun) {
  for (const [x, y, w] of meadows) if (visible(g, x, w)) grass(c, g, blades, x, y, w, front, 0)
  // 趴在草里的玩家透出身形，免得找不到自己。
  for (const p of g.players) {
    if (!p.active || !p.low || !inMeadow(p.x, p.floor)) continue
    c.save()
    c.globalAlpha = 0.8
    soldier(c, p.x, p.y, p.dir, p.angle, p.pose(g.time))
    c.restore()
  }
  for (const s of g.stalkers) {
    if (s.life <= 0 || s.state !== 'rustle' || !visible(g, s.x - 30, 60)) continue
    const t = 1 - s.wait / stalkerSpec.rustle
    c.save()
    c.translate(s.x, s.y + 2)
    c.transform(1, 0, Math.sin(g.time * 38) * (0.2 + t * 0.25), 1, 0, 0)
    c.drawImage(tuft, -tuftWidth / 2, -front - 5, tuftWidth, front + 5)
    c.restore()
  }
  if (!g.rain) return
  c.save()
  c.globalAlpha = g.rain
  for (const [speed, depth, size] of [[430, 0.7, 1], [560, 1, 1.5]] as const) {
    const w = rainW * size
    const h = rainH * size
    const left = -((((g.cam * depth + g.time * speed * 0.22) % w) + w) % w)
    const top = ((g.time * speed) % h) - h
    for (let x = left; x < W; x += w) for (let y = top; y < H; y += h) c.drawImage(rainTile, g.cam + x, y, w, h)
  }
  c.restore()
}
export function junglePlatform(c: Pen, p: Platform) {
  if (p.type === SOLID) ground(c, p.x, p.y, p.w)
  else drawPlatform(c, p.x, p.y, p.w, p.type === BRIDGE)
}
export function jungleWater(c: Pen, g: JungleRun) {
  for (const [x, w] of rivers) if (visible(g, x, w)) drawWater(c, x, w, g.time)
}
export function jungleBoss(c: Pen, g: JungleRun) {
  if (g.cam + W <= g.layout.bossX) return
  drawFort(c, g.layout.bossX, groundY, g)
}

// 战后演出的动态细节，motion 为已播放秒数。
export function jungleDebrief(c: Pen, motion: number) {
  plume(c, 244, 129, motion, 19)
  for (let i = 0; i < 22; i++) {
    const a = (motion * 0.47 + i / 22) % 1
    box(c, 365 + Math.sin(i * 3 + motion) * 18 + a * 15, 100 - a * 68, 0.8, 1.3, '#ffb045ca')
  }
}
