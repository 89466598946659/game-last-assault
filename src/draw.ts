import { drawSites } from './battlefield'
import { cliffPlatform, drawCanyon } from './canyonArt'
import { deck, grinder, millLine } from './mill'
import { drawBarrel, drawSupply, drawTransport, drawBridge, drawPlatform } from './props'
import { drawDrone, drawTurret, drawFort } from './machines'
// 每帧绘制场景物体与 HUD：平台、角色、子弹、粒子、堡垒和提示文字。
import { type Pen, box, ground, W, H, cover } from './art'
import { soldier } from './actors'
import { drawWater, drawBlast, laserBeam, projectile, teamColors, ember } from './effects'
import { barrelWidth, fortX, fortY, rivers } from './level'
import { enemyBulletRadius, type Run } from './game'
import { drawHud, drawIncoming, drawTag, danger } from './hud'
const enemyShot = projectile(teamColors.enemy.shot, enemyBulletRadius, true)
function playerColors(color: string) {
  return {
    B: projectile(color, 1.7),
    M: projectile(color, 3.1),
    S: projectile(color, 2.4),
    L: laserBeam(color),
  }
}
const blue = playerColors(teamColors.hero.shot)
const gold = playerColors(teamColors.partner.shot)

// title 是封面，只画场景；frozen 是暂停与结算的定格画面，不画 HUD（由菜单面板展示数据）。
export function draw(c: Pen, g: Run, view: 'title' | 'play' | 'frozen') {
  if (view === 'title') {
    c.save()
    c.drawImage(cover, 0, 0, W, H)
    c.scale(3, 3)
    if (g.players.length === 2) {
      soldier(c, 139, 78, 1, -0.28, { time: g.time + 1, partner: true })
      soldier(c, 111, 78, -1, -0.1, { time: g.time })
    } else soldier(c, 121, 78, 1, -0.15, { time: g.time })
    c.restore()
    return
  }
  const cam = g.cam
  c.save()
  const shake = g.shake > 0 && g.finale === 0 ? Math.ceil(g.shake * 9) : 0
  c.translate(-cam + Math.round(Math.sin(g.time * 109) * shake), -g.camY + Math.round(Math.sin(g.time * 83) * shake))
  drawSites(c, g)
  for (const [x, w, y] of g.stage === 1 ? rivers : []) {
    if (x <= cam + W && x + w >= cam) drawBridge(c, x, y, w, g.time)
  }
  for (const p of g.platforms) {
    if (p.x > cam + W || p.x + p.w < cam || p.timer >= 0.53) continue
    if (g.canyon && (p.y<g.camY-50 || p.y>g.camY+270)) continue
    if (g.canyon) cliffPlatform(c,p,g.time)
    else if (p.type) drawPlatform(c, p.x, p.y, p.w, p.type === 2)
    else if (g.factory) deck(c, p.x, p.y, p.w, cam)
    else ground(c, p.x, p.y, p.w)
    if (p.timer > 0 && Math.floor(p.timer * 14) % 2) box(c, p.x, p.y, p.w, 4, danger)
  }
  if (g.canyon) drawCanyon(c,g)
  if (g.factory) millLine(c,g)
  if (!g.inFort && g.reinforcementWait <= 1) {
    // 屏幕边缘的双箭头朝向来兵的冲锋方向。
    const dir = g.reinforcementDir
    drawIncoming(c, cam + (dir > 0 ? 6 : W - 6), dir, g.time)
  }
  for (const barrel of g.barrels) {
    if (!barrel.active || barrel.x < cam - barrelWidth / 2 || barrel.x > cam + W + barrelWidth / 2) continue
    drawBarrel(c, barrel.x, barrel.y)
  }
  for (const t of g.turrets) {
    if (t.life <= 0 || t.x < cam - 26 || t.x > cam + W + 26) continue
    drawTurret(c, t)
  }
  for (const d of g.drones) {
    if (d.life <= 0 || d.x < cam - 26 || d.x > cam + W + 26) continue
    drawDrone(c, d, g.time)
  }
  const plane = g.flight
  if (plane) drawTransport(c, plane.x, plane.y, plane.age, plane.cargo)
  const bob = Math.sin(g.time * 4) * 3
  for (const p of g.items) {
    if (g.canyon && g.inFort) break
    if (p.y < g.camY-20 || p.y > g.camY+290 || p.taken || p.x < cam - 13 || p.x > cam + W + 13) continue
    // 只有预置补给浮动，空投始终按实际位置绘制。
    const y = p.vy === undefined ? p.y + bob : p.y
    drawSupply(c, p.x, y, p.gun)
  }
  if (cam + W > fortX) {
    if (g.factory) grinder(c,g)
    else drawFort(c, fortX, fortY, g)
  }
  for (const e of g.enemies)
    if (e.life > 0 && e.y >= g.camY && e.y < g.camY+315 && e.x >= cam - 10 && e.x <= cam + 495) {
      const target = g.target(e.x)
      // 行走时面朝行走方向，背对目标时枪口放平；准备开火时转身瞄准目标。
      const toward = Math.sign(target.x - e.x) || 1
      const walking = e.kind !== 'kneel' && e.wait > 0.5
      const dir = e.runDir || (walking || e.kind === 'kneel' ? e.face : toward)
      soldier(
        c,
        e.x,
        e.y,
        dir,
        dir !== toward || (e.runDir && walking) ? 0 : Math.atan2(target.aimY - e.y + 18, Math.abs(target.x - e.x)),
        {
          kind: e.kind,
          aimDown: e.aimDown,
          time: g.time,
          step: walking ? e.travel : undefined,
          air: e.vy || undefined,
          kick: e.kick,
        },
      )
    }
  const coop = g.players.length === 2
  g.players.forEach((p, i) => {
    if (!p.active) return
    c.save()
    if (p.protection > 0 && Math.floor(g.time * 14) % 2) c.globalAlpha = 0.78
    // 姿势与枪口、受击判定共用 Player.pose，避免画的和算的不是同一帧。
    soldier(c, p.x, p.y, p.dir, p.angle, p.pose(g.time))
    c.restore()
    if (coop) drawTag(c, p.x, p.y - (p.low ? 20 : 42), p.partner)
  })
  for (const b of g.blasts) {
    if (b.x + b.size / 2 < cam || b.x - b.size / 2 > cam + W) continue
    drawBlast(c, b.x, b.y, b.size, b.progress)
  }
  for (const p of g.sparks) {
    if (p.x < cam - 5 || p.x > cam + W + 5) continue
    if (!p.kind) {
      const r = Math.min(4, p.life * 16)
      c.drawImage(ember, p.x - r, p.y - r, 2 * r, 2 * r)
      continue
    }
    c.fillStyle = p.kind === 'water' ? '#c6f8ff' : p.kind === 'dust' ? '#c8a563' : '#ffdf92'
    c.beginPath()
    c.ellipse(p.x, p.y, p.kind === 'dust' ? 1 : 1.8, 0.6, Math.atan2(p.vy, p.vx), 0, Math.PI * 2)
    c.fill()
  }
  // 弹芯在爆炸烟尘前绘制，避免敌弹被遮住。
  for (const b of g.bullets) {
    // 刚出膛、还在枪口火光范围内的玩家子弹先不画，看起来像从火光里飞出来。
    if (!b.enemy && Math.hypot(b.x - b.ox, b.y - b.oy) < 12) continue
    if (b.enemy) {
      c.drawImage(enemyShot, b.x - 8, b.y - 8, 16, 16)
      continue
    }
    const palette = b.partner ? gold : blue
    if (b.gun === 'L') {
      const length = Math.min(42, Math.hypot(b.x - b.ox, b.y - b.oy))
      c.save()
      c.translate(b.x, b.y)
      c.rotate(Math.atan2(b.vy, b.vx))
      c.drawImage(palette.L, -length, -5, length, 10)
      c.restore()
    } else c.drawImage(palette[b.gun], b.x - 8, b.y - 8, 16, 16)
  }
  for (const [x, w] of g.stage === 1 ? rivers : []) {
    if (x <= cam + W && x + w >= cam) drawWater(c, x, w, g.time)
  }
  c.restore()
  if (view === 'play' && !g.finale) {
    if (g.hurt > 0) {
      const edge = g.hurtX < W / 2 ? 0 : W
      const tint = c.createLinearGradient(edge, 0, edge === 0 ? 78 : W-78, 0)
      tint.addColorStop(0, `rgba(245,57,30,${g.hurt*2.2})`)
      tint.addColorStop(1, '#df2d1400')
      c.fillStyle=tint
      c.fillRect(0,0,W,H)
    }
    drawHud(c, g)
  }
}
