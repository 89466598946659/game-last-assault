import { H, W, collapseDelay } from '../game/constants'
import { barrelWidth } from '../game/geometry'
import { RouteRun } from '../game/route'
import type { Run } from '../game/run'
import { GuardKind } from '../game/units'
import { Gun, bulletRadius, enemyBulletRadius, spreadGrowth, spreadRadii } from '../game/weapons'
import { stageAt } from '../stages'
import type { StageDef } from '../stages/types'
import { soldier } from './actors'
import { drawAftermath } from './aftermath'
import { box, cover, type Pen } from './art'
import { bubble, drawBlast, laserBeam, projectile } from './effects'
import { grain, iceChips, puff, snowflakes } from './grains'
import { drawHud, drawIncoming, drawTag } from './hud'
import { drawBunker, drawDrone, drawTurret } from './machines'
import { drawBarrel, drawSupply, drawTransport } from './props'
import { danger, teamColors } from './theme'

// 每帧绘制：公共单位在这里按层次画，各关独有的部分由 StageDef 的绘制方法完成。
const enemyShot = projectile(teamColors.enemy.shot, teamColors.enemy.outline, enemyBulletRadius)
export const playerShots = ({ shot, outline }: { shot: string; outline: string }) => ({
  B: projectile(shot, outline, bulletRadius.B),
  M: bubble(shot, bulletRadius.M),
  S: spreadRadii.map(r => bubble(shot, r)),
  L: laserBeam(shot),
})
// S 的弹丸飞了 age 秒时的贴图。
export const spreadShot = (sizes: HTMLCanvasElement[], age: number) => sizes[Math.min(sizes.length - 1, Math.floor(age / spreadGrowth))]
const blue = playerShots(teamColors.hero)
const gold = playerShots(teamColors.partner)
// 战后演出盖住整个画面所需的时间，此后不再画战场。
const revealFade = 0.34

// 首页封面。人物小腿以下由底部的战线挡住。
export function drawTitle(c: Pen, g: Run) {
  c.save()
  c.drawImage(cover, 0, 0, W, H)
  c.scale(3.7, 3.7)
  if (g.players.length === 2) {
    soldier(c, 109, 60, 1, -0.28, { time: g.time + 1, partner: true, cover: true })
    soldier(c, 88, 61.5, 1, -0.1, { time: g.time, cover: true })
  } else soldier(c, 94, 60.5, 1, -0.15, { time: g.time, cover: true })
  c.restore()
}

// frozen 是暂停与结算的定格画面，不画 HUD（由菜单面板展示数据）。
export function drawFrame(c: Pen, g: Run, view: 'play' | 'frozen') {
  const stage = stageAt(g.stage)
  if (g.finale < g.revealAt + revealFade) {
    stage.background(c, g)
    drawBattle(c, g, stage)
    if (view === 'play' && !g.finale) {
      drawHurtEdge(c, g)
      drawHud(c, g, stage.hud)
    }
  }
  if (g.finale >= g.revealAt) drawAftermath(c, g, stage.debrief)
}

function drawBattle(c: Pen, g: Run, stage: StageDef) {
  const cam = g.cam
  c.save()
  const shake = g.finale ? g.tremor : g.shake > 0 ? Math.ceil(g.shake * 9) : 0
  c.translate(-cam + Math.round(Math.sin(g.time * 109) * shake), -g.camY + Math.round(Math.sin(g.time * 83) * shake))
  stage.scenery(c, g)
  drawPlatforms(c, g, stage)
  stage.machinery?.(c, g)
  if (g instanceof RouteRun && !g.inFort && g.reinforcementWait <= 1) {
    // 屏幕边缘的双箭头朝向来兵的冲锋方向。
    const dir = g.reinforcementDir
    drawIncoming(c, cam + (dir > 0 ? 6 : W - 6), dir, g.time)
    if (g.flanked) drawIncoming(c, cam + (dir > 0 ? W - 6 : 6), -dir, g.time)
  }
  drawUnits(c, g, stage)
  if (g instanceof RouteRun && g.flight) {
    const { x, y, age, cargo } = g.flight
    drawTransport(c, x, y, age, cargo)
  }
  if (stage.showsSupplies?.(g) ?? true) drawSupplies(c, g)
  stage.boss?.(c, g)
  drawGuards(c, g)
  drawPlayers(c, g)
  stage.veil?.(c, g)
  drawBlasts(c, g)
  drawBullets(c, g)
  stage.foreground?.(c, g)
  c.restore()
}

function drawPlatforms(c: Pen, g: Run, stage: StageDef) {
  for (const p of g.platforms) {
    if (p.x > g.cam + W || p.x + p.w < g.cam || p.timer >= collapseDelay) continue
    if (p.y < g.camY - 50 || p.y > g.camY + H) continue
    stage.platform(c, p, g)
    if (p.timer > 0 && Math.floor(p.timer * 14) % 2) box(c, p.x, p.y, p.w, 4, danger)
  }
}
function drawUnits(c: Pen, g: Run, stage: StageDef) {
  const { cam } = g
  for (const barrel of g.barrels) {
    if (!barrel.active || barrel.x < cam - barrelWidth / 2 || barrel.x > cam + W + barrelWidth / 2) continue
    drawBarrel(c, barrel.x, barrel.y)
  }
  for (const t of g.turrets) {
    if (t.life <= 0 || t.x < cam - 26 || t.x > cam + W + 26 || t.y < g.camY || t.y > g.camY + H + 40) continue
    drawTurret(c, t)
  }
  for (const t of g.bunkers) {
    if (t.x < cam - 26 || t.x > cam + W + 26 || t.y < g.camY || t.y > g.camY + H) continue
    drawBunker(c, t, stage.hatch)
  }
  for (const d of g.drones) {
    if (d.life <= 0 || d.x < cam - 26 || d.x > cam + W + 26) continue
    drawDrone(c, d, g.time)
  }
}
function drawSupplies(c: Pen, g: Run) {
  const { cam } = g
  const bob = Math.sin(g.time * 4) * 3
  for (const p of g.items) {
    if (p.y < g.camY - 20 || p.y > g.camY + H + 20 || p.taken || p.x < cam - 13 || p.x > cam + W + 13) continue
    // 只有预置补给浮动，空投始终按实际位置绘制。
    const y = p.vy === undefined ? p.y + bob : p.y
    drawSupply(c, p.x, y, p.gun)
  }
}
function drawGuards(c: Pen, g: Run) {
  const { cam } = g
  for (const e of g.enemies)
    if (e.life > 0 && e.y >= g.camY && e.y < g.camY + H + 45 && e.x >= cam - 10 && e.x <= cam + 495) {
      const target = g.target(e.x)
      // 行走时面朝行走方向，背对目标时枪口放平；准备开火时转身瞄准目标。
      const toward = Math.sign(target.x - e.x) || 1
      const walking = e.kind !== GuardKind.kneel && e.wait > 0.5
      const dir = e.runDir || (walking || e.kind === GuardKind.kneel ? e.face : toward)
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
          step: walking && e.moving && e.rest <= 0 ? e.travel : undefined,
          air: e.vy || undefined,
          kick: e.kick,
          coil: e.coil > 0,
          look: e.look,
        },
      )
    }
}
function drawPlayers(c: Pen, g: Run) {
  const coop = g.players.length === 2
  g.players.forEach(p => {
    if (!p.active || p.entered === 1) return
    c.save()
    if (g.doorway && p.entered) {
      // 朝门内的消失点缩小，后半程没入暗处。
      const { x, y } = g.doorway
      const size = 1 - 0.55 * p.entered
      c.translate(x, y)
      c.scale(size, size)
      c.translate(-x, -y)
      c.globalAlpha = Math.min(1, (1 - p.entered) * 2)
    }
    if (p.faded(g.time)) c.globalAlpha = 0.15
    // 姿势与枪口、受击判定共用 Player.pose，避免画的和算的不是同一帧。
    soldier(c, p.x, p.y, p.dir, p.angle, p.pose(g.time))
    c.restore()
    if (coop && !p.entered) drawTag(c, p.x, p.y - p.height(20, 42), p.partner)
  })
}
function drawBlasts(c: Pen, g: Run) {
  const { cam } = g
  for (const b of g.blasts) {
    if (b.x + b.size / 2 < cam || b.x - b.size / 2 > cam + W) continue
    drawBlast(c, b.x, b.y, b.size, b.progress)
  }
  for (const p of g.sparks) {
    if (p.x < cam - 5 || p.x > cam + W + 5) continue
    // 尘土、雪沫和碎冰用不规则颗粒，按初速度区分大小和转向。
    if (p.kind !== 'water') {
      const seed = Math.abs(p.vx)
      c.save()
      c.globalAlpha = Math.min(1, p.life * 9)
      if (p.kind === 'ice') grain(c, iceChips, seed, p.x, p.y, 2.6 + (seed % 7) * 0.5, seed + p.life * 14)
      else if (p.kind === 'snow') grain(c, snowflakes, seed, p.x, p.y, 1.8 + (seed % 5) * 0.6)
      else puff(c, seed, p.x, p.y, 3.4 + (seed % 5) * 0.7)
      c.restore()
      continue
    }
    c.fillStyle = '#c6f8ff'
    c.beginPath()
    c.ellipse(p.x, p.y, 1.8, 0.6, Math.atan2(p.vy, p.vx), 0, Math.PI * 2)
    c.fill()
  }
}
// 弹芯在爆炸烟尘前绘制，避免敌弹被遮住。
function drawBullets(c: Pen, g: Run) {
  for (const b of g.bullets) {
    // 刚出膛、还在枪口火光范围内的玩家子弹先不画，看起来像从火光里飞出来。
    const flown = Math.hypot(b.x - b.ox, b.y - b.oy)
    // 激光从枪口直接长出来，按住连发时枪口才不会一闪一闪地空着。
    if (!b.enemy && b.gun !== Gun.laser && flown < 12) continue
    if (b.enemy) {
      c.drawImage(enemyShot, b.x - 8, b.y - 8, 16, 16)
      continue
    }
    const palette = b.partner ? gold : blue
    if (b.gun === Gun.laser) {
      const length = Math.min(42, flown)
      c.save()
      c.translate(b.x, b.y)
      c.rotate(Math.atan2(b.vy, b.vx))
      c.drawImage(palette.L, -length, -5, length, 10)
      c.restore()
    } else {
      const image = b.gun === Gun.spread ? spreadShot(palette.S, flown / Math.hypot(b.vx, b.vy)) : palette[b.gun]
      c.drawImage(image, b.x - 8, b.y - 8, 16, 16)
    }
  }
}
// 受击一侧的屏幕边缘泛红。
function drawHurtEdge(c: Pen, g: Run) {
  if (g.hurt <= 0) return
  const edge = g.hurtX < W / 2 ? 0 : W
  const tint = c.createLinearGradient(edge, 0, edge === 0 ? 56 : W - 56, 0)
  tint.addColorStop(0, `rgba(245,57,30,${g.hurt * 1.6})`)
  tint.addColorStop(1, '#df2d1400')
  c.fillStyle = tint
  c.fillRect(0, 0, W, H)
}
