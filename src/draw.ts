// 每帧绘制场景物体与 HUD：平台、角色、子弹、粒子、堡垒和提示文字。
import { type Pen, box, ground, texture, W } from './art'
import { soldier, portrait, teamColors } from './actors'
import { end, fortX, rivers } from './level'
import { enemyBulletRadius, bossBarHp, spawnProtection, type Run } from './game'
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
  const b = (x: number, y: number, w: number, h: number, s: string) => box(c, x + fortX, y, w, h, s)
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
  label(c, '07', fortX + 65, 170, 26, '#c1bd91')
}
// 堡垒每管血的颜色，从最后一管（红）到第一管（蓝）。
const barColors = ['#ff3b30', '#ff8a1f', '#ffd23f', '#6be36b', '#4fc3ff']
// 敌弹保留圆形判定，深色边框使它在天空和爆炸上也清晰可见。
const enemyShot = texture(16, 16, (c) => {
  c.translate(8, 8)
  c.shadowColor = '#ffb000'
  c.shadowBlur = 7
  c.fillStyle = '#ffdf00'
  c.beginPath()
  c.arc(0, 0, enemyBulletRadius, 0, Math.PI * 2)
  c.fill()
  c.shadowBlur = 0
  c.strokeStyle = '#391c06'
  c.lineWidth = 0.8
  c.stroke()
  c.fillStyle = '#ffffcc'
  c.beginPath()
  c.arc(0, 0, 1.3, 0, Math.PI * 2)
  c.fill()
})

// 玩家弹是圆点：白色弹芯加同色光晕。不画拖尾（用户明确要求），激光只是更大一些。
function round(color: string, radius: number) {
  return texture(12, 12, (c) => {
    c.translate(6, 6)
    c.shadowColor = color
    c.shadowBlur = 6
    c.fillStyle = color
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.fill()
    c.shadowBlur = 0
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(0, 0, radius * 0.5, 0, Math.PI * 2)
    c.fill()
  })
}
function playerColors(label: string, color: string) {
  return { label, rifle: round(color, 2.4), laser: round(color, 3) }
}
const blue = playerColors(teamColors.hero.label, teamColors.hero.shot)
const scarlet = playerColors(teamColors.partner.label, teamColors.partner.shot)

// title 为 true 时是封面，只画场景不画 HUD。
export function draw(c: Pen, g: Run, title: boolean) {
  const cam = g.cam
  c.save()
  const shake = g.shake > 0 && g.finale === 0 ? Math.ceil(g.shake * 9) : 0
  c.translate(-cam + Math.round(Math.sin(g.time * 109) * shake), Math.round(Math.sin(g.time * 83) * shake))
  if (!title) {
    // 用悬索和桥塔标出危桥的入口。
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
      c.beginPath()
      c.moveTo(x + 9, y - 88)
      c.quadraticCurveTo(x + w / 2, y - 5.5, x + w - 9, y - 88)
      c.lineWidth = 1.6
      c.strokeStyle = '#13272d'
      c.stroke()
      for (let i = 0; i < w - 17; i += 28) {
        const f = i / (w - 18)
        const drop = 165 * f * (1 - f)
        box(c, x + 9 + i, y - 88 + drop, 0.75, 88 - drop, '#273933')
      }
    }
  }
  for (const p of g.platforms) {
    if (title && p.type) continue
    if (p.x > cam + W || p.x + p.w < cam || p.timer >= 0.53) continue
    ground(c, p.x, p.y, p.w, p.type)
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
  if (!g.inFort && g.reinforcementWait <= 1) {
    // 屏幕边缘的双箭头朝向来兵的冲锋方向。
    const dir = g.reinforcementDir
    const x = cam + (dir > 0 ? 6 : W - 6)
    const color = Math.floor(g.time * 8) % 2 ? yellow : red
    box(c, dir > 0 ? x - 6 : x - 17, 91, 23, 17, '#061824dd')
    for (const offset of [0, 7])
      for (let y = -5; y <= 5; y++) box(c, x + dir * (offset + 5 - Math.abs(y)) - 1, 99 + y, 3, 1, color)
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
  for (const t of g.turrets) {
    if (t.life <= 0 || t.x < cam - 26 || t.x > cam + W + 26) continue
    const locked = t.wait <= 0.6
    c.save()
    c.translate(t.x, t.y - 17)
    box(c, -17, 6, 34, 11, dark)
    box(c, -15, 8, 30, 6, '#53626a')
    for (let x = -12; x <= 12; x += 6) box(c, x - 2, 9, 3, 4, '#deb050')
    c.save()
    c.rotate(t.angle)
    c.translate(-Math.round(t.recoil * 4), 0)
    box(c, 5, -4, 18, 8, dark)
    box(c, 6, -2, 15, 4, '#92a8a8')
    box(c, 17, -5, 6, 10, dark)
    box(c, 19, -3, 3, 6, locked ? red : '#687a80')
    if (t.recoil > 0.6) box(c, 23, -3, 8, 6, cream)
    c.restore()
    box(c, -14, -8, 28, 16, dark)
    box(c, -10, -12, 20, 22, dark)
    box(c, -12, -6, 24, 12, t.hit > 0 ? cream : '#657d80')
    box(c, -9, -10, 18, 4, '#a4b7af')
    box(c, -7, -5, 14, 10, dark)
    box(c, -5, -3, 10, 6, locked ? red : '#86382f')
    if (locked) box(c, -3, -1, 6, 2, cream)
    c.restore()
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
      // 行走时面朝行走方向，背对目标时枪口放平；准备开火时转身瞄准目标。
      const toward = Math.sign(target.x - e.x) || 1
      const walking = e.wait > 0.5
      const dir = e.runDir || (walking ? e.face : toward)
      soldier(
        c,
        e.x,
        e.y,
        dir,
        dir !== toward || (e.runDir && walking) ? 0 : Math.atan2(target.aimY - e.y + 18, Math.abs(target.x - e.x)),
        {
          kind: e.runDir ? 'runner' : 'patrol',
          time: g.time,
          step: e.wait > 0.5 ? e.travel : undefined,
          air: e.vy || undefined,
          hit: e.hit > 0,
          kick: e.kick,
        },
      )
    }
  if (cam > end - 600) fort(c, g)
  const coop = g.players.length === 2
  g.players.forEach((p, i) => {
    if (!p.active) return
    c.save()
    if (p.protection > 0 && Math.floor(g.time * 14) % 2) c.globalAlpha = 0.78
    // 姿势与枪口、受击判定共用 Player.pose，避免画的和算的不是同一帧。
    soldier(c, p.x, p.y, p.dir, p.angle, p.pose(g.time))
    c.restore()
    if (coop) label(c, i ? '2P' : '1P', p.x - 6, p.y - (p.low ? 18 : 40), 9, p.partner ? scarlet.label : blue.label)
  })
  for (const b of g.bullets) {
    // 刚出膛、还在枪口火光范围内的玩家子弹先不画，看起来像从火光里飞出来。
    if (!b.enemy && Math.hypot(b.x - b.ox, b.y - b.oy) < 12) continue
    if (b.enemy) {
      c.drawImage(enemyShot, b.x - 8, b.y - 8, 16, 16)
      continue
    }
    const palette = b.partner ? scarlet : blue
    c.drawImage(b.laser ? palette.laser : palette.rifle, b.x - 6, b.y - 6, 12, 12)
  }
  for (const p of g.sparks) {
    const color =
      p.kind === 'water'
        ? '#b1ffff'
        : p.kind === 'dust'
          ? '#c8a563'
          : p.life > 0.25
            ? cream
            : p.life > 0.1
              ? yellow
              : red
    if (!p.kind) {
      const fire = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 6)
      fire.addColorStop(0, '#fff4c5dd')
      fire.addColorStop(0.35, '#ff81248a')
      fire.addColorStop(1, '#fb360000')
      c.fillStyle = fire
      c.fillRect(p.x - 6, p.y - 6, 12, 12)
    }
    c.fillStyle = color
    c.beginPath()
    c.ellipse(p.x, p.y, p.kind === 'dust' ? 1 : 1.8, 0.6, Math.atan2(p.vy, p.vx), 0, Math.PI * 2)
    c.fill()
  }
  for (const [x, w] of rivers) {
    if (x > cam + W || x + w < cam) continue
    const water = c.createLinearGradient(0, 230, 0, 270)
    water.addColorStop(0, '#a2d6c4bd')
    water.addColorStop(0.1, '#326f70b0')
    water.addColorStop(1, '#06293aef')
    c.fillStyle = water
    c.fillRect(x, 230, w, 40)
    for (let i = 0; i < 85; i++) {
      const u = x + 9 + ((i * 83 + g.time * 14) % (w - 18))
      c.beginPath()
      c.ellipse(u, 231 + (i % 36), 4 + Math.sin(i + g.time * 2) * 3, 0.3, 0, 0, Math.PI * 2)
      c.fillStyle = '#c3f4ec66'
      c.fill()
    }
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
      color = p.partner ? scarlet.label : blue.label
    label(c, i ? '2P' : '1P', left + 13, 22, 11, color)
    portrait(c, left + 28, 10, p.partner)
    label(c, '×' + String(p.lives).padStart(2, '0'), left + 46, 23, 13, p.lives <= 3 ? red : cream)
    label(c, p.lives ? p.gun : '–', left + 80, 23, 13, color)
    if (p.protection > 0) box(c, left + 13, 25, 72 * Math.min(1, p.protection / spawnProtection), 2, color)
  })
  label(c, String(g.score).padStart(6, '0'), 99 + extra, 23, 13)
  const bar = coop ? 8 : 166,
    top = coop ? 28 : 16,
    width = coop ? 236 : 100
  box(c, bar, top, width, 3, dark)
  box(c, bar, top, (width * g.cam) / (end - W), 3, yellow)
  if (g.cam >= end - W) {
    // 多管血条：当前这管画在上层，底下露出下一管的颜色，右侧显示剩余管数。
    const bars = Math.ceil(Math.max(0, g.boss) / bossBarHp)
    const rest = g.boss - (bars - 1) * bossBarHp
    box(c, 158, 34, 186, 17, dark)
    label(c, '堡垒', 162, 46, 10)
    box(c, 189, 39, 126, 7, bars > 1 ? barColors[bars - 2] : '#4e2330')
    if (bars) box(c, 189, 39, (126 * rest) / bossBarHp, 7, barColors[bars - 1])
    label(c, '×' + bars, 320, 46, 10, bars > 1 ? cream : red)
  } else if (g.notice > 0) {
    c.textAlign = 'center'
    label(c, g.message, 240, 56, 12)
    c.textAlign = 'left'
  }
}
