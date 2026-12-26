import { H, scale, waterSurface } from '../game/constants'
import { SOLID, type Platform } from '../game/layout'
import { texture, type Pen } from './art'

// 地台和坑岸的岩壁：用本关地面贴图裁出参差的轮廓，越往下越向外扩，不留笔直的切口。
// 只影响画面，碰撞仍按平台的矩形。

// 一侧岩壁：从台沿向下 drop 像素内外扩到 flare。
// ledge 表示这一侧挨着另一级地台，岩脚落不到地面。
type Side = { drop: number; flare: number; ledge?: boolean }
type Outcrop = { x: number; y: number; width: number; tile: HTMLCanvasElement }

const step = 3.5
// 地台岩壁埋进地面线以下的高度，在这一段里渐隐。
const buried = 44
// 与横坐标绑定的固定起伏，同一处每次相同，各处不重样。
const jag = (seed: number, i: number) => {
  const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
  return (v - Math.floor(v)) * 2 - 1
}
// 返回自上而下的外扩量，台沿处为 0，与碰撞面对齐。
function profile({ drop, flare }: Side, height: number, seed: number) {
  const points: [out: number, y: number][] = [[-0.8, 0]]
  for (let y = 1.6, i = 0; y < height + step; y += step, i++) {
    const t = Math.min(1, y / drop)
    points.push([Math.max(0, flare * t ** 1.3 + jag(seed, i) * (0.7 + 1.5 * t)), y + jag(seed + 7, i) * 1.1])
  }
  return points
}

// paint 用世界坐标铺满地面贴图，(x, y) 为台沿左端。fade 为底部渐隐的高度，融进前方的地面。
function carve(x: number, y: number, w: number, height: number, left: Side | undefined, right: Side | undefined, fade: number, paint: (c: Pen) => void): Outcrop {
  const pad = 14
  const width = w + pad * 2
  const edges = [left && profile(left, height, x), right && profile(right, height, x + w)]
  const at = (side: number, out: number) => (side ? pad + w + out : pad - out)
  // 沿轮廓由外向里渐淡的一圈，从 from 到 to 的高度逐渐显现。
  const rim = (color: string, reach: number, from: number, to: number, sides: boolean[]) =>
    texture(width, height, s => {
      s.lineJoin = 'round'
      s.strokeStyle = color
      edges.forEach((edge, side) => {
        if (!edge || !sides[side]) return
        s.beginPath()
        for (const [out, py] of edge) s.lineTo(at(side, out), py)
        for (let size = 1.5; size <= reach; size += 1.5) {
          s.lineWidth = size
          s.stroke()
        }
      })
      s.globalCompositeOperation = 'destination-in'
      const rise = s.createLinearGradient(0, from, 0, to)
      rise.addColorStop(0, '#0000')
      rise.addColorStop(1, '#000')
      s.fillStyle = rise
      s.fillRect(0, 0, width, height)
    })
  const foot = height - buried
  const tile = texture(width, height, c => {
    c.save()
    c.beginPath()
    const [a, b] = edges.map((edge, side) => (edge ?? [[0, 0], [0, height]]).map(([out, py]) => [at(side, out), py]))
    for (const [px, py] of a) c.lineTo(px, py)
    for (const [px, py] of b.reverse()) c.lineTo(px, py)
    c.clip()
    c.translate(pad - x, -y)
    paint(c)
    c.restore()
    // 沿轮廓由外向里逐渐压暗，岩壁显出转折。
    // 台沿附近渐显，站人的表面保持原色。
    c.globalCompositeOperation = 'source-atop'
    c.drawImage(rim('#04060a05', 24, 2, 16, [true, true]), 0, 0, width, height)
    if (!fade) return
    // 地面线以下边缘柔化，岩脚融进旁边的草皮和积雪，不留黑边。
    c.globalCompositeOperation = 'destination-out'
    c.drawImage(rim('#00000038', 22, foot - 3, foot + 9, [!left?.ledge, !right?.ledge]), 0, 0, width, height)
    c.globalCompositeOperation = 'destination-in'
    const melt = c.createLinearGradient(0, height - fade, 0, height)
    melt.addColorStop(0, '#000')
    melt.addColorStop(1, '#0000')
    c.fillStyle = melt
    c.fillRect(0, 0, width, height)
  })
  return { x: x - pad, y, width, tile }
}
// from 为起画的高度，只画岩壁的下半截时传入。
const show = (c: Pen, o: Outcrop, cam: number, span: number, from = o.y) => {
  if (o.x >= cam + span || o.x + o.width <= cam) return
  const skip = (from - o.y) * scale
  c.drawImage(o.tile, 0, skip, o.tile.width, o.tile.height - skip, o.x, from, o.width, (o.tile.height - skip) / scale)
}

// 一关里高出邻近地面的地台。paint 从 (x, y) 起铺 w 宽的地面，横向花纹按世界坐标对齐。
export function mesas(terrain: readonly Platform[], paint: (c: Pen, x: number, y: number, w: number) => void) {
  const solid = terrain.filter(p => p.type === SOLID)
  const list = solid.flatMap(p => {
    const [before, after] = [p.x - 1, p.x + p.w + 1].map(x => solid.find(q => x >= q.x && x <= q.x + q.w)?.y)
    const base = Math.max(before ?? 0, after ?? 0)
    const side = (y?: number) => (y !== undefined && y - p.y > 10 ? { drop: y - p.y, flare: 3 + (y - p.y) * 0.13, ledge: base - y > 10 } : undefined)
    const left = side(before)
    const right = side(after)
    if (!left && !right) return []
    const lift = 2
    // 花纹与脚下的地面错开，渐隐处不会上下重复。
    const shift = 97
    const rock = carve(p.x, p.y - lift, p.w, base - p.y + lift + buried, left, right, 28, c => {
      c.translate(-shift, 0)
      paint(c, p.x - 20 + shift, p.y, p.w + 40)
    })
    return [{ ...p, base, rock }]
  })
  return {
    // 地台脚下的地面高度，不是地台时返回 undefined。
    base: (p: Platform) => list.find(m => m.x === p.x && m.y === p.y)?.base,
    // 在所有地面之后画，岩脚才盖得住两旁的地面。
    draw(c: Pen, cam: number, span: number) {
      for (const m of list) show(c, m.rock, cam, span)
    },
  }
}

// 坑口两侧的岩壁，伸进坑里盖住笔直的坑沿。
const inset = 8
type Lay = (c: Pen, x: number, y: number, w: number) => void
function shore(edge: number, side: 'left' | 'right', y: number, height: number, lay: Lay) {
  const slope = { drop: height * 0.7, flare: 9 }
  const paint = (c: Pen) => lay(c, edge - 24, y, 48)
  return side === 'left' ? carve(edge - inset, y, inset, height, undefined, slope, 0, paint) : carve(edge, y, inset, height, slope, undefined, 0, paint)
}

// 坑的两岸，在液面之后画。y 为岸沿高度。
export function shores(pits: readonly (readonly [x: number, w: number])[], y: number, height: number, lay: Lay) {
  const list = pits.flatMap(([x, w]) => [shore(x, 'left', y, height, lay), shore(x + w, 'right', y, height, lay)])
  return (c: Pen, cam: number, span: number) => {
    for (const o of list) show(c, o, cam, span)
  }
}

// 河的两岸，岸沿高度取自两侧的地面，lift 为贴图高出碰撞面的部分。
export function riverbanks(terrain: readonly Platform[], rivers: readonly (readonly [x: number, w: number, ...rest: number[]])[], lift: number, lay: Lay) {
  const top = (x: number) => terrain.find(p => p.type === SOLID && x >= p.x && x <= p.x + p.w)!.y - lift
  const list = rivers.flatMap(([x, w]) => {
    const [a, b] = [top(x - 1), top(x + w + 1)]
    return [shore(x, 'left', a, H - a, lay), shore(x + w, 'right', b, H - b, lay)]
  })
  return {
    // 在桥面和地面之后、人物之前画。
    draw(c: Pen, cam: number, span: number) {
      for (const o of list) show(c, o, cam, span)
    },
    // 河水盖在人物身上，水面以下的岸壁要在河水之后补画，否则又露出笔直的水边。
    submerged(c: Pen, cam: number, span: number) {
      for (const o of list) show(c, o, cam, span, waterSurface - 1)
    },
  }
}
