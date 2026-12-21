// 每帧绘制场景物体与 HUD：平台、角色、子弹、粒子、堡垒和提示文字。
import { type Pen, box, soldier, W } from './art'
import { end, rivers } from './level'
import { spawnProtection, type Run } from './game'
const cream = '#fff2bf',
  yellow = '#ffcd58',
  red = '#ff5638',
  dark = '#061824'
// 带一像素投影的文字。
function label(c: Pen, s: string, x: number, y: number, size = 10, col = cream) {
  c.font = 'bold ' + size + 'px monospace'
  c.fillStyle = dark
  c.fillText(s, x + 1, y + 1)
  c.fillStyle = col
  c.fillText(s, x, y)
}
// 关底堡垒。炮口坐标在 game.ts 里，改位置时两边要同步。
function fort(c: Pen, g: Run) {
  const b = (x: number, y: number, w: number, h: number, s: string) => box(c, x + 2940, y, w, h, s)
  if (g.finale > 0.85) {
    for (let i = 0; i < 12; i++) {
      const h = 9 + ((i * 53) % 36)
      b(i * 10, 215 - h, 13, h, i % 2 ? '#272b31' : '#3f4040')
      b(i * 10, 215 - h, 9, 2, red)
    }
    return
  }
  b(14, 84, 109, 132, dark)
  b(39, 44, 2, 52, dark)
  b(77, 35, 2, 60, dark)
  b(76, 34, 4, 3, red)
  b(30, 65, 63, 24, '#475458')
  for (let i = 0; i < 5; i++) b(34 + i * 12, 70, 8, 6, '#ff994c')
  b(24, 60, 76, 6, dark)
  for (let j = 0; j < 3; j++) {
    const y = 91 + j * 41
    b(2, y, 120, 38, '#364249')
    b(4, y, 116, 3, '#8a9282')
    for (let i = 0; i < 4; i++) {
      b(7 + 29 * i, y + 6, 26, 30, '#56605c')
      b(8 + 29 * i, y + 8, 23, 24, '#414b4a')
      b(10 + 29 * i, y + 9, 3, 3, '#88907e')
    }
  }
  for (const y of [128, 197]) {
    b(-5, y - 7, 47, 14, dark)
    b(-5, y - 6, 45, 3, '#707d79')
    b(-6, y - 9, 9, 18, '#181e2a')
    if (g.bossWait < 0.45 && (g.volley % 2 ? 128 : 197) === y) b(-7, y - 6, 5, 12, red)
  }
  b(11, 136, 42, 45, dark)
  b(16, 141, 32, 35, '#a64332')
  b(21, 145, 22, 26, red)
  b(26, 149, 12, 18, g.flash > 0 ? '#fff' : yellow)
  if (g.flash > 0) {
    c.globalAlpha = 0.32
    b(0, 91, 120, 124, cream)
    c.globalAlpha = 1
  }
  label(c, '07', 3005, 170, 26, '#c1bd91')
}
// title 为 true 时是封面，只画场景不画 HUD。
export function draw(c: Pen, g: Run, title: boolean) {
  const cam = Math.floor(g.cam)
  c.save()
  const shake = g.shake > 0 && g.finale === 0 ? Math.ceil(g.shake * 9) : 0
  c.translate(-cam + Math.round(Math.sin(g.time * 109) * shake), Math.round(Math.sin(g.time * 83) * shake))
  if (!title) {
    // 用悬索和桥塔标出两座危桥的入口。
    for (const [x, w] of rivers) {
      if (x > cam + W || x + w < cam) continue
      const y = x === 540 ? 215 : 211
      for (const u of [x + 6, x + w - 12]) {
        box(c, u - 2, y - 91, 10, 91, '#13292f')
        box(c, u, y - 91, 3, 91, '#496160')
        box(c, u - 3, y - 95, 12, 5, dark)
        box(c, u, y - 98, 6, 3, Math.floor(g.time * 3) % 2 ? red : '#80302b')
        for (let i = 0; i < 5; i++) box(c, u - 2, y - 16 * i - 12, 10, 2, '#7e7760')
      }
      for (let i = 0; i < w - 17; i++) {
        const f = i / (w - 18),
          drop = Math.round(165 * f * (1 - f))
        box(c, x + 9 + i, y - 88 + drop, 1, 2, '#13272d')
        if (i % 28 === 0) box(c, x + 9 + i, y - 86 + drop, 1, 86 - drop, '#273933')
      }
    }
  }
  for (const p of g.platforms) {
    if (title && p.type) continue
    if (p.x > cam + W || p.x + p.w < cam || p.timer >= 0.53) continue
    c.drawImage(p.tile, p.x, p.y)
    if (p.type === 1) {
      box(c, p.x, p.y, p.w, 2, '#8ccac0')
      for (let j = 0; j < p.w - 5; j += 12) box(c, p.x + j, p.y + 2, 6, 3, '#356066')
    }
    if (p.timer > 0 && Math.floor(p.timer * 14) % 2) box(c, p.x, p.y, p.w, 4, red)
  }
  if (title) {
    c.save()
    c.scale(3, 3)
    if (g.players.length === 2) {
      soldier(c, 139, 72, 1, -0.28, { time: g.time + 1, partner: true })
      soldier(c, 111, 72, -1, -0.1, { time: g.time })
    } else soldier(c, 121, 72, 1, -0.15, { time: g.time })
    c.restore()
    c.restore()
    return
  }
  for (const barrel of g.barrels) {
    if (!barrel.active) continue
    const { x, y } = barrel
    box(c, x - 9, y - 24, 18, 24, dark)
    box(c, x - 7, y - 23, 14, 22, '#b03125')
    box(c, x - 5, y - 22, 3, 20, '#f86031')
    for (const n of [21, 6]) box(c, x - 8, y - n, 16, 2, '#887b61')
    box(c, x - 6, y - 17, 12, 10, dark)
    label(c, '!', x - 3, y - 8, 10, yellow)
  }
  for (const d of g.drones) {
    if (d.life <= 0 || d.x < cam - 20 || d.x > cam + 500) continue
    const x = Math.round(d.x),
      y = Math.round(d.y)
    const blade = 3 + Math.floor(Math.abs(Math.sin(g.time * 25)) * 7)
    for (const side of [-1, 1]) {
      box(c, x + side * 11 - 2, y - 6, 4, 8, dark)
      box(c, x + side * 11 - blade, y - 7, blade * 2, 1, cream)
      box(c, x + side * 10 - 3, y + 1, 6, 3, '#e8783b')
    }
    box(c, x - 11, y - 4, 22, 9, dark)
    box(c, x - 8, y - 6, 16, 3, d.hit > 0 ? cream : '#91a8a5')
    box(c, x - 5, y - 2, 10, 6, d.hit > 0 ? cream : '#9b3332')
    box(c, x - 2, y - 1, 4, 3, d.wait < 0.55 ? yellow : red)
    if (d.wait < 0.55) label(c, '!', x - 3, y - 11, 12, yellow)
  }
  for (const p of g.items)
    if (!p.taken) {
      const y = Math.round(p.y + Math.sin(g.time * 4) * 3)
      box(c, p.x - 10, y - 10, 20, 20, dark)
      box(c, p.x - 9, y - 9, 18, 18, yellow)
      box(c, p.x - 7, y - 7, 14, 14, '#973635')
      if (p.gun === 'H') {
        box(c, p.x - 8, y - 8, 16, 16, '#127765')
        box(c, p.x - 2, y - 6, 4, 12, cream)
        box(c, p.x - 6, y - 2, 12, 4, cream)
      } else label(c, p.gun, p.x - 4, y + 5, 14)
    }
  for (const e of g.enemies)
    if (e.life > 0 && e.x >= cam - 10 && e.x <= cam + 495) {
      const target = g.target(e.x)
      soldier(
        c,
        e.x,
        e.y,
        Math.sign(target.x - e.x) || 1,
        Math.atan2(target.aimY - e.y + 18, Math.abs(target.x - e.x)),
        {
          enemy: true,
          time: g.time,
          step: e.wait > 0.5 ? e.travel : undefined,
          hit: e.hit > 0,
          kick: e.kick,
        },
      )
      if (e.wait < 0.45) label(c, '!', e.x - 3, e.y - 35, 13, yellow)
    }
  if (cam > end - 600) fort(c, g)
  const coop = g.players.length === 2
  g.players.forEach((p, i) => {
    if (!p.active) return
    c.save()
    if (p.protection > 0 && Math.floor(g.time * 14) % 2) c.globalAlpha = 0.52
    soldier(c, p.x, p.y, p.dir, p.angle, {
      time: g.time,
      partner: i === 1,
      step: p.moving && p.floor ? p.stride : undefined,
      air: !p.floor ? p.vy : undefined,
      low: p.low,
      kick: p.kick,
      landing: p.landing,
      gun: p.gun,
    })
    c.restore()
    if (coop) label(c, i ? '2P' : '1P', p.x - 6, p.y - (p.low ? 18 : 36), 9, i ? yellow : '#6bf4de')
  })
  for (const b of g.bullets) {
    if (b.enemy) {
      for (let j = 3; j >= 1; j--)
        box(c, b.x - b.vx * j * 0.022 - 2, b.y - b.vy * j * 0.022 - 2, 4, 4, '#f2432855')
      box(c, b.x - 4, b.y - 4, 8, 8, '#98223c')
      box(c, b.x - 3, b.y - 3, 6, 6, red)
      box(c, b.x - 2, b.y - 2, 4, 4, cream)
    } else {
      if (g.players.some((p) => p.active && Math.hypot(p.x - b.x, p.aimY - b.y) < 17)) continue
      for (let i = 0; i < (b.laser ? 15 : 5); i++)
        box(c, b.x - (b.vx * i) / 380, b.y - (b.vy * i) / 380, 3, 3, b.laser ? '#64ffff' : yellow)
      box(c, b.x, b.y, 2, 2, '#fff')
    }
  }
  for (const p of g.sparks) {
    if (p.kind === 'shell') box(c, p.x, p.y, 3, 1, yellow)
    else if (p.kind)
      box(
        c,
        p.x,
        p.y,
        2,
        2,
        p.kind === 'water' ? '#b1ffff' : p.kind === 'dust' ? '#c8a563' : p.life > 0.13 ? cream : yellow,
      )
    else box(c, p.x, p.y, 3, 3, p.life > 0.25 ? cream : p.life > 0.1 ? yellow : red)
  }
  for (const [x, w] of rivers) {
    box(c, x, 230, w, 40, '#196479ac')
    box(c, x, 230, w, 2, '#86e5d8')
    for (let i = 0; i < 30; i++)
      box(c, x + ((i * 83 + g.time * 18) % (w - 15)), 232 + (i % 14) * 3, 15, 1, '#66b6b8')
  }
  c.restore()
  if (g.shake > 0 && g.players.some((p) => p.respawn > 0)) {
    c.globalAlpha = g.shake
    box(c, 0, 0, 480, 270, red)
    c.globalAlpha = 1
  }
  if (g.finale > 0) return
  const extra = coop ? 86 : 0
  box(c, 8, 8, 150 + extra, 20, '#05151ed9')
  g.players.forEach((p, i) => {
    const left = i * 86,
      color = i ? yellow : '#6bf4de'
    label(c, i ? '2P' : '1P', left + 13, 22, 11, color)
    // 像素头像与剩余命数。下方短线仅显示出生保护倒计时。
    const x = left + 31
    box(c, x, 12, 10, 11, color)
    box(c, x + 2, 15, 8, 6, '#ffb879')
    box(c, x + 6, 16, 3, 2, dark)
    box(c, x - 2, 14, 14, 2, i ? yellow : red)
    box(c, x + 1, 21, 10, 2, dark)
    label(c, '×' + String(p.lives).padStart(2, '0'), left + 46, 23, 13, p.lives <= 3 ? red : cream)
    label(c, p.lives ? p.gun : '–', left + 80, 23, 13, color)
    if (p.protection > 0) box(c, left + 13, 25, (72 * p.protection) / spawnProtection, 2, color)
  })
  label(c, String(g.score).padStart(6, '0'), 99 + extra, 23, 13)
  const bar = coop ? 8 : 166,
    top = coop ? 28 : 16,
    width = coop ? 236 : 100
  box(c, bar, top, width, 3, dark)
  box(c, bar, top, (width * g.cam) / (end - W), 3, yellow)
  if (g.cam >= end - W) {
    box(c, 158, 34, 163, 17, dark)
    label(c, '堡垒', 162, 46, 10)
    box(c, 189, 39, 126, 7, '#4e2330')
    box(c, 189, 39, Math.max(0, g.boss) * 2.3, 7, red)
  } else if (g.notice > 0) {
    c.textAlign = 'center'
    label(c, g.message, 240, 56, 12)
    c.textAlign = 'left'
  }
}
