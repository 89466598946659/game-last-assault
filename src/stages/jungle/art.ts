import { H, W, groundY, scale } from '../../game/constants'
import { SOLID, BRIDGE, type Platform } from '../../game/layout'
import { box, picture, texture, type Pen } from '../../render/art'
import { drawWater } from '../../render/effects'
import { drawFort } from '../../render/machines'
import { drawBridge, drawPlatform } from '../../render/props'
import { drawSites, plume, type Site } from '../../render/sites'
import { rivers } from './layout'
import type { JungleRun } from './run'

const jungle = picture(new URL('../../../assets/scenery/jungle.webp', import.meta.url))
const rock = picture(new URL('../../../assets/scenery/rock.webp', import.meta.url))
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
export async function prepareJungle() {
  await Promise.all([jungle.decode(), rock.decode()])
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
export function jungleBackground(c: Pen, { cam, camEnd, time }: JungleRun) {
  const offset = Math.round((96 * scale * cam) / camEnd)
  c.drawImage(backdrop, offset, 0, W * scale, H * scale, 0, 0, W, H)
  for (let i = 0; i < 35; i++) {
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
