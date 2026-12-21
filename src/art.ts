// 像素画工具与背景、地块、士兵的绘制。所有图形都在 Canvas 上由代码生成，没有图片素材。
export type Pen = CanvasRenderingContext2D
// 逻辑分辨率。显示时按窗口等比缩放，保持像素锐利。
export const W = 480,
  H = 270
export function box(c: Pen, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}
function line(c: Pen, x: number, y: number, u: number, v: number, color: string, size = 1) {
  const n = Math.max(Math.abs(u - x), Math.abs(v - y), 1)
  for (let i = 0; i <= n; i++) box(c, x + ((u - x) * i) / n, y + ((v - y) * i) / n, size, size, color)
}
function disk(c: Pen, x: number, y: number, r: number, col: string) {
  for (let i = -r; i <= r; i++) {
    const a = Math.round(Math.sqrt(r * r - i * i))
    box(c, x - a, y + i, 2 * a + 1, 1, col)
  }
}
// 带种子的线性同余随机数，保证每次生成的背景和地块一致。
function random(seed: number) {
  return (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * max)
  }
}
function palm(c: Pen, x: number, y: number, h: number, col: string, light: string) {
  const r = random(x + 411),
    a = x + Math.round(h * 0.16)
  for (let j = 0; j < h; j++) {
    const t = x + h * 0.16 * (1 - (j / h) ** 2)
    box(c, t, y - h + j, Math.max(2, h / 20), 1, col)
    if (j % 6 < 4) box(c, t, y - h + j, 1, 1, light)
  }
  for (const dir of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const length = h * (0.21 + k * 0.09),
        rise = h * (0.28 - k * 0.067)
      for (let i = 0; i < length; i++) {
        const f = i / length,
          b = y - h - rise * Math.sin(f * 2.6) + f * f * h * 0.18
        const z = (1 - f) * h * 0.12 + r(4)
        if (i % 6 !== 2) line(c, a + i * dir, b, a + (i + z * 0.5) * dir, b + z, col, 2)
        box(c, a + i * dir, b, 2, 2, light)
      }
    }
}
// 预先画到离屏 Canvas 上，每帧只需贴图。
function layer(width: number, paint: (c: Pen) => void) {
  const tile = document.createElement('canvas')
  tile.width = width
  tile.height = H
  paint(tile.getContext('2d')!)
  return tile
}
// 生成多层视差背景，返回每帧调用的绘制函数。
export function landscape() {
  const r = random(731)
  const sky = layer(W, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 168)
    g.addColorStop(0, '#305e79')
    g.addColorStop(0.38, '#ef9274')
    g.addColorStop(0.74, '#ffce80')
    g.addColorStop(1, '#ffdf98')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    disk(c, 339, 77, 42, '#ffbf76')
    disk(c, 339, 77, 36, '#fff2ad')
    for (let i = 0; i < 50; i++) {
      const x = r(W),
        y = 15 + r(87)
      box(c, x, y, r(80) + 10, 1 + r(3), '#ffd49488')
      box(c, x + 6, y - 3, r(40), 3, '#feb78977')
    }
    for (let i = 0; i < 8; i++) {
      const x = 237 + r(74),
        y = 42 + r(45)
      line(c, x - 3, y, x, y + 2, '#644349')
      line(c, x, y + 2, x + 4, y - 1, '#644349')
    }
  })
  const ridges = [0, 1, 2].map((k) =>
    layer(1300, (c) => {
      const col = ['#ac7066', '#66566a', '#294959'][k]
      for (let x = 0; x < 1300; x += 2) {
        const y =
          109 +
          k * 23 +
          18 * Math.sin(x * 0.024 + k * 3) +
          9 * Math.cos(x * 0.057) +
          5 * Math.sin(x * 0.11) -
          r(5 + k * 4)
        box(c, x, y, 2, H, col)
        if (k > 0 && r(17) === 0) palm(c, x, y + 7, 13 + r(23), col, col)
      }
      if (k === 1)
        for (let x = 380; x < 1300; x += 395) {
          box(c, x, 80, 45, 95, col)
          box(c, x - 5, 76, 55, 7, col)
          box(c, x + 5, 65, 34, 12, col)
          box(c, x + 1, 62, 43, 4, col)
          for (let j = 0; j < 4; j++) box(c, x + 8 + j * 7, 68, 4, 3, '#ffa866')
          for (const u of [x + 8, x + 23, x + 37]) box(c, u, 32 + r(20), 1, 32, col)
          line(c, x + 8, 32, x - 15, 82, col)
          line(c, x + 8, 32, x + 33, 72, col)
          box(c, x + 8, 32, 2, 2, '#ff4d43')
          for (let i = 0; i < 90; i++) box(c, x + 45 + i, 77 + i * (90 - i) * 0.007, 1, 1, col)
        }
    }),
  )
  const jungle = layer(2710, (c) => {
    for (let x = 0; x < 2710; x += 4) {
      const y = 187 + Math.sin(x * 0.036) * 13 - r(16)
      box(c, x, y, 4, 100, '#103339')
      for (let j = 0; j < 7; j++) box(c, x + r(9), y + r(14), 2 + r(6), 3, '#24504a')
    }
    for (let x = 12; x < 2710; x += 90 + r(150)) palm(c, x, 204, 45 + r(73), '#0b2c34', '#396553')
    for (let x = 0; x < 2710; x += 3) {
      const y = 208 - r(13)
      box(c, x, y, 3, 80, '#081f2b')
      line(c, x, y, x + r(14) - 7, y - 7, '#103238', 2)
    }
    for (let x = 0; x < 2710; x += 470) {
      for (let j = 0; j < 120; j++) {
        const u = x + r(210) - 86
        disk(c, u, 15 - Math.abs(u - x) * 0.4 + r(17), 6 + r(14), '#103038')
      }
      for (let j = 0; j < 14; j++) {
        const u = x + r(140) - 56
        for (let i = 0; i < 20 + r(3) + j * 4; i++) {
          box(c, u + Math.sin(i * 0.14) * 2, i, 1, 1, '#102e32')
          if (i % 6 === 0) box(c, u + Math.sin(i * 0.14) * 2 - 1, i, 4, 3, '#214537')
        }
      }
    }
  })
  return (c: Pen, cam: number, t: number) => {
    c.drawImage(sky, 0, 0)
    ridges.forEach((l, i) => c.drawImage(l, -Math.floor(cam * [0.06, 0.14, 0.26][i]), 0))
    for (let i = 0; i < 5; i++) {
      const x = Math.round(302 + i * 315 - cam * 0.45)
      if (x > W || x < -50) continue
      for (let j = 0; j < 32; j++) {
        const y = 151 + Math.sin(j * 1.8) * 3
        box(c, x + j, y, 1, 90, j % 7 < 4 ? '#699b97' : '#457979')
        box(c, x + j, y + ((j * 31 + t * 85) % 66), 1, 11, '#a4c9aa')
      }
    }
    c.drawImage(jungle, -Math.floor(cam * 0.75), 0)
    for (let i = 0; i < 28; i++)
      box(c, (i * 103 + t * 8) % W, 110 + Math.sin(i + t) * 9 + i * 4, 1, 1, '#ffd778')
  }
}
// 地块贴图：metal 为钢架平台，否则是带草皮的土石。
export function ground(width: number, metal: boolean) {
  return layer(width, (c) => {
    const r = random(width)
    if (metal) {
      box(c, 0, 0, width, 8, '#182028')
      box(c, 0, 0, width, 2, '#ffc255')
      for (let x = 0; x < width; x += 12) {
        line(c, x + 3, 1, x, 5, '#63372a', 3)
        line(c, x, 7, x + 7, 15, '#5f5250', 2)
        line(c, x + 7, 15, x + 12, 7, '#423f42', 2)
      }
      return
    }
    box(c, 0, 0, width, 72, '#0c1a23')
    for (let y = 4; y < 72; y += 10)
      for (let x = -r(20); x < width;) {
        const w = 8 + r(26)
        box(c, x, y, w - 1, 9, ['#2c3540', '#222d37', '#182432'][r(3)])
        box(c, x, y, w - 3, 2, '#414549')
        box(c, x, y + 2, 2, 5, '#354149')
        x += w
      }
    for (let x = 0; x < width; x += 2) {
      box(c, x, 0, 2, 6 + r(9), '#194033')
      box(c, x, 0, 2, 3 + r(5), '#44843c')
      box(c, x, 0, 2, 1 + r(3), '#a7bb4f')
      if (!r(7)) box(c, x, 0, 2, 20 + r(18), '#236046')
    }
  })
}
const ink = '#081925'
// 膝盖和靴子相对落脚线的位置，每半个步态周期对应一条腿。
const stride = [
  [5, -9, 7, -4],
  [3, -8, 3, -4],
  [1, -8, -1, -4],
  [-2, -8, -6, -4],
  [-3, -9, -10, -6],
  [-1, -9, -9, -10],
  [4, -12, -4, -10],
  [7, -11, 3, -7],
]
type Pose = {
  time: number
  step?: number
  air?: number
  low?: boolean
  partner?: boolean
  enemy?: boolean
  kick?: number
  gun?: string
  landing?: number
  hit?: boolean
}
// 绘制士兵。(x, y) 为脚底中点，dir 为朝向，angle 为瞄准角度，玩家和守卫共用。
export function soldier(c: Pen, x: number, y: number, dir: number, angle: number, p: Pose) {
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(dir, 1)
  const { time, low, enemy, step, air, kick = 0, gun = 'R' } = p
  const cloth = enemy ? '#953f38' : p.partner ? '#905293' : '#116785',
    light = enemy ? '#ff8649' : p.partner ? '#ffc86b' : '#59e3df',
    shadow = enemy ? '#552533' : p.partner ? '#4b315b' : '#123b55'
  const skin = '#ffbc75',
    shade = '#bc5939',
    steel = '#899b9c'
  const b = (x: number, y: number, w: number, h: number, col: string) =>
    box(c, x, y, w, h, p.hit ? '#fffac9' : col)
  const limb = (x: number, y: number, a: number, d: number, col: string) => {
    line(c, x - 2, y - 2, a - 2, d - 2, ink, 5)
    line(c, x - 1, y - 1, a - 1, d - 1, p.hit ? '#fff' : col, 3)
  }
  const frame = Math.floor(step ?? 0) % 8
  const bob = low
    ? 0
    : p.landing
      ? 3
      : air !== undefined
        ? 0
        : step !== undefined
          ? [0, 1, 1, 0, -1, 0, 1, 0][frame]
          : Math.round(Math.sin(time * 3) * 0.6)
  if (low) {
    limb(-7, -5, -17, -3, cloth)
    b(-21, -7, 5, 7, ink)
    b(-21, -6, 2, 5, steel)
    b(-13, -10, 21, 10, ink)
    b(-11, -9, 17, 6, cloth)
    b(-10, -10, 11, 2, light)
    b(-7, -10, 3, 9, '#bd8041')
    b(-4, -13, 9, 5, shadow)
    b(-4, -13, 8, 1, '#a4a96a')
  } else {
    for (let i = 0; i < 2; i++) {
      const [kx, ky, fx, fy] =
        air !== undefined
          ? i
            ? air < 0
              ? [7, -14, 4, -9]
              : [6, -10, 8, -5]
            : air < 0
              ? [-2, -9, -8, -6]
              : [-3, -9, -7, -9]
          : step !== undefined
            ? stride[(frame + 4 * i) % 8]
            : i
              ? [4, -8, 5, -4]
              : [-3, -8, -6, -4]
      const color = i ? cloth : shadow
      limb(-1, -12 + bob, kx, ky + bob, color)
      limb(kx, ky + bob, fx, fy, color)
      b(kx - 1, ky + bob - 1, 4, 3, i ? light : cloth)
      b(fx - 2, fy, 5, 4, ink)
      b(fx, fy + 1, 5, 3, ink)
      b(fx - 1, fy, 4, 1, '#b77e51')
      b(fx, fy + 2, 4, 1, '#425768')
    }
    c.translate(0, bob)
    b(-7, -23, 13, 14, ink)
    b(-5, -22, 9, 9, cloth)
    b(-4, -22, 7, 2, light)
    b(-9, -22, 5, 11, ink)
    b(-8, -21, 4, 9, '#525441')
    b(-8, -21, 4, 2, '#bec078')
    b(-6, -13, 11, 2, '#c07a38')
    b(-1, -13, 3, 2, '#fff0a0')
    b(-4, -16, 3, 3, shadow)
    b(2, -16, 3, 3, shadow)
  }
  c.save()
  c.translate(low ? 6 : step !== undefined ? 2 : 0, low ? 17 : 0)
  if (!enemy) {
    for (let i = 0; i < 12; i++)
      b(-5 - i, -28 + Math.sin(time * 11 - i * 0.6) * 1.5 + i * 0.18, 2, 2, i < 6 ? '#ff5030' : '#bb3126')
  }
  b(-5, -31, 11, 10, ink)
  b(-3, -30, 8, 8, skin)
  b(-4, -27, 3, 5, '#442f30')
  b(-5, -31, 10, 4, cloth)
  b(-3, -32, 7, 2, light)
  b(-6, -29, 14, 2, enemy ? '#343947' : p.partner ? '#ffcf4c' : '#ff573b')
  b(-3, -28, 3, 1, enemy ? steel : '#ffad59')
  b(1, -27, 4, 1, '#512d28')
  b(2, -26, 2, 1, '#fff2c5')
  b(4, -26, 1, 1, ink)
  b(0, -23, 5, 1, shade)
  b(3, -24, 3, 1, '#71322b')
  if (enemy) {
    b(-1, -25, 7, 4, ink)
    b(2, -25, 4, 1, steel)
  }
  c.restore()
  c.translate(0, low ? -8 : -18)
  c.rotate(angle)
  c.translate(-Math.round(kick * (gun === 'S' ? 4 : 2)), 0)
  const trim = gun === 'L' ? '#56ffff' : gun === 'S' ? '#ff8138' : gun === 'M' ? '#ffcf50' : steel
  b(-3, -3, 17, 6, ink)
  b(10, -2, 10, 3, ink)
  b(17, -3, 3, 5, ink)
  b(4, 1, 4, 5, ink)
  b(2, -2, 11, 2, trim)
  b(12, -2, 6, 1, '#fff1b3')
  if (gun === 'M') b(6, 3, 5, 4, shadow)
  if (gun === 'L') b(13, 1, 7, 1, trim)
  if (gun === 'S') b(10, 1, 10, 2, '#714336')
  b(-5, -2, 6, 5, shade)
  b(-4, -2, 5, 3, skin)
  b(-2, 1, 8, 3, skin)
  b(9, 0, 3, 3, skin)
  if (kick > 0.53) {
    const len = gun === 'S' ? 14 : 9
    b(20, -2, len, 4, gun === 'L' ? trim : '#ff7729')
    b(22, -4, 3, 8, gun === 'L' ? trim : '#ffd44a')
    b(20, -1, len - 2, 2, '#fffac2')
  }
  c.restore()
}
