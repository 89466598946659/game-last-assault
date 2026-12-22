import { texture, W, H, type Pen } from './art'
import { portrait } from './actors'
import { teamColors } from './effects'
import { end, rivers, belts } from './level'
import { bossBars, spawnProtection, type Run } from './game'

// 战斗 HUD：深色金属铭牌 + 细线描边，与写实场景统一。
// 文字只在数值变化时重绘到小画布，每帧只做贴图和少量色块，避免每帧排版文字。
export const fonts = {
  digits: '"DIN Condensed", "DIN Alternate", Bahnschrift, "Arial Narrow", "PingFang SC", sans-serif',
  text: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
}
export const ink = '#f1ead8',
  muted = '#a59d8a',
  amber = '#e8a23e',
  danger = '#e5533b'
const hairline = 'rgba(241, 234, 216, 0.16)'
const guns: Record<string, string> = { B: '突击步枪', S: '散射枪', M: '速射机枪', L: '激光枪' }

// 带金属渐变、细描边和四角卡口的底板。
function plate(c: Pen, x: number, y: number, w: number, h: number) {
  const fill = c.createLinearGradient(0, y, 0, y + h)
  fill.addColorStop(0, '#50594df5')
  fill.addColorStop(0.12, '#303932f5')
  fill.addColorStop(0.6, '#17201df2')
  fill.addColorStop(1, '#080d0bf7')
  c.fillStyle = fill
  c.fillRect(x, y, w, h)
  c.strokeStyle = hairline
  c.lineWidth = 0.25
  c.strokeRect(x + 0.125, y + 0.125, w - 0.25, h - 0.25)
  c.fillStyle = 'rgba(255, 255, 255, 0.07)'
  c.fillRect(x, y, w, 0.75)
  c.fillStyle = '#020504'
  c.fillRect(x, y + h - 1, w, 1)
  c.strokeStyle = 'rgba(241, 226, 196, 0.55)'
  c.lineWidth = 0.5
  c.beginPath()
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    c.moveTo(cx + sx * 0.25, cy + sy * 3)
    c.lineTo(cx + sx * 0.25, cy + sy * 0.25)
    c.lineTo(cx + sx * 3, cy + sy * 0.25)
  }
  c.stroke()
}

function text(c: Pen, s: string, x: number, y: number, size: number, color: string, font = fonts.digits, weight = 700) {
  c.font = `${weight} ${size}px ${font}`
  c.fillStyle = color
  c.fillText(s, x, y)
}

// 一块可重复使用的小画布：key 不变时直接复用，变化时清空重画。
type Slot = { key: string; canvas: HTMLCanvasElement; ctx: Pen; w: number; h: number }
function slot(w: number, h: number): Slot {
  const canvas = texture(w, h, () => {})
  return { key: '', canvas, ctx: canvas.getContext('2d')!, w, h }
}
function refresh(s: Slot, key: string, paint: (c: Pen) => void) {
  if (s.key === key) return s.canvas
  s.key = key
  const c = s.ctx
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, s.canvas.width, s.canvas.height)
  c.restore()
  c.save()
  // shadowBlur 不随变换缩放，按 4 倍画布换算成约 1 个逻辑像素。
  c.shadowColor = '#000c'
  paint(c)
  c.restore()
  return s.canvas
}

const card = { w: 136, h: 26, gap: 4 }
const cards = [slot(card.w, card.h), slot(card.w, card.h)]


function playerCard(c: Pen, label: string, partner: boolean, lives: number, gun: string, boosted: boolean, score: number) {
  const team = partner ? teamColors.partner.label : teamColors.hero.label
  plate(c, 0, 0, card.w, card.h)
  c.fillStyle = team
  c.fillRect(0, 1, 1.5, card.h - 2)
  c.fillStyle = '#050806'
  c.fillRect(4, 3, 20, 20)
  portrait(c, 6, 5, partner)
  c.strokeStyle = team
  c.lineWidth = 0.5
  c.strokeRect(4.25, 3.25, 19.5, 19.5)
  c.shadowBlur = 3
  text(c, label, 27, 10, 8, team)
  text(c, '×', 27, 21, 7, muted)
  text(c, String(lives).padStart(2, '0'), 33, 22, 12, lives <= 3 ? danger : ink)
  c.fillStyle = hairline
  c.fillRect(50, 4, 0.5, 17)
  if (lives) {
    text(c, guns[gun] ?? gun, 54, 10, 5.6, ink, fonts.text, 500)
    text(c, gun, 54, 22, 12, team)
    text(c, boosted ? '+R' : '∞', 64, 21, 8, boosted ? amber : muted)
  } else text(c, '阵亡', 55, 16, 7, danger, fonts.text, 600)
  // 内嵌计分窗，阵亡后仍保留个人战绩。
  c.shadowBlur = 0
  c.fillStyle = '#080d0c'
  c.fillRect(81, 3, 52, 20)
  c.fillStyle = '#ffffff38'
  c.fillRect(81, 23, 52, 0.5)
  c.letterSpacing = '0.6px'
  text(c, 'SCORE', 84, 10, 6.5, team)
  c.fillStyle = team
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(121 + i * 3, 6)
    c.transform(1, 0, -0.4, 1, 0, 0)
    c.fillRect(0, 0, 1.6, 4)
    c.restore()
  }
  c.letterSpacing = '0.3px'
  c.font = '700 13px ' + fonts.digits
  c.fillStyle = ink
  c.fillText(String(score).padStart(6, '0'), 84, 21.5, 46)
}

// 推进进度轨道：桥梁位置标刻度，终点标堡垒。
// 单人和双人宽度不同，各缓存一条。
const tracks = new Map<number, HTMLCanvasElement>()
function track(w: number, stage: number) {
  const key = stage*1000+w
  let tile = tracks.get(key)
  if (!tile) {
    tile = texture(w, 6, c => {
      c.fillStyle = '#050a0cb0'
      c.fillRect(0, 2, w, 2)
      // 峡谷按六段等分标记高度，横向关卡标记桥或传送带。
      c.fillStyle = 'rgba(241, 234, 216, 0.4)'
      const ticks = stage === 3 ? [1,2,3,4,5].map(i => i / 6)
        : (stage === 2 ? belts : rivers).map(([x]) => (x - 155) / (end - W))
      for (const fraction of ticks) c.fillRect(w * fraction - 0.25, 1, 0.5, 4)
      c.fillStyle = danger
      c.beginPath()
      c.moveTo(w - 2.5, 0.5)
      c.lineTo(w, 3)
      c.lineTo(w - 2.5, 5.5)
      c.lineTo(w - 5, 3)
      c.fill()
    })
    tracks.set(key, tile)
  }
  return tile
}

// 堡垒血条的外框、标题与分段刻度预先画好，只有血量是动态色块。
const barColors = ['#ba1727', '#ee4140', '#ff8975']
const boss = { x: 128, y: 46, w: 224, h: 17, barX: 52, barY: 6.5, barW: 132, barH: 4 }
const bossFrames = ['装甲堡垒', '绞肉机', '夜枭'].map(name => texture(boss.w, boss.h, c => {
  plate(c, 0, 0, boss.w, boss.h)
  c.shadowColor = '#000c'
  c.shadowBlur = 3
  c.letterSpacing = '0.6px'
  text(c, name, 7, 11.6, 7, ink, fonts.text, 600)
  c.shadowBlur = 0
  c.fillStyle = '#000000b0'
  c.fillRect(boss.barX - 0.5, boss.barY - 0.5, boss.barW + 1, boss.barH + 1)
  c.strokeStyle = hairline
  c.lineWidth = 0.25
  c.strokeRect(boss.barX - 0.5, boss.barY - 0.5, boss.barW + 1, boss.barH + 1)
}))
let trail = 0,
  trailTime = 0

function drawBoss(c: Pen, g: Run) {
  const bossBarHp = g.barHp
  const hp = Math.max(0, g.boss)
  if (hp > trail || g.time < trailTime) trail = hp
  // 受击后白色残影条以固定速度追上当前血量。
  trail = Math.max(hp, trail - (g.time - trailTime) * bossBarHp * 0.4)
  trailTime = g.time
  const bars = Math.ceil(hp / bossBarHp)
  const rest = hp - (bars - 1) * bossBarHp
  const { x, barX, barY, barW, barH } = boss
  const y = g.factory ? 233 : boss.y
  c.drawImage(bossFrames[g.stage-1], x, y, boss.w, boss.h)
  const bx = x + barX,
    by = y + barY
  if (bars > 1) {
    c.fillStyle = barColors[bars - 2]
    c.globalAlpha = 0.45
    c.fillRect(bx, by, barW, barH)
    c.globalAlpha = 1
  }
  if (bars) {
    const ghost = Math.min(bossBarHp, trail - (bars - 1) * bossBarHp)
    c.fillStyle = '#f6ead0cc'
    c.fillRect(bx, by, (barW * ghost) / bossBarHp, barH)
    c.fillStyle = g.flash > 0 ? '#fff4dc' : barColors[bars - 1]
    c.fillRect(bx, by, (barW * rest) / bossBarHp, barH)
    c.fillStyle = 'rgba(255, 255, 255, 0.28)'
    c.fillRect(bx, by, (barW * rest) / bossBarHp, 1)
  }
  // 右侧剩余管数指示灯。
  for (let i = 0; i < bossBars; i++) {
    const px = x + barX + barW + 13 + i * 6
    c.fillStyle = i < bars ? barColors[i] : '#f1ead824'
    c.fillRect(px, by - 0.5, 4, barH + 1)
  }
}

// 关卡提示：两端渐隐的暗色横条，上下各一条琥珀细线。开场显示大号关卡卡片。
const notices = new Map<string, HTMLCanvasElement>()
function noticeCard(message: string) {
  let tile = notices.get(message)
  if (tile) return tile
  const stage = /^(\d+)\s+\/\s+(.+)$/.exec(message)
  const h = stage ? 40 : 20
  tile = texture(260, h, c => {
    const band = c.createLinearGradient(0, 0, 260, 0)
    band.addColorStop(0, '#05090c00')
    band.addColorStop(0.28, '#05090cc8')
    band.addColorStop(0.72, '#05090cc8')
    band.addColorStop(1, '#05090c00')
    c.fillStyle = band
    c.fillRect(0, 0, 260, h)
    const line = c.createLinearGradient(0, 0, 260, 0)
    line.addColorStop(0, '#e8a23e00')
    line.addColorStop(0.5, '#e8a23ecc')
    line.addColorStop(1, '#e8a23e00')
    c.fillStyle = line
    c.fillRect(0, 0, 260, 0.4)
    c.fillRect(0, h - 0.4, 260, 0.4)
    c.textAlign = 'center'
    c.shadowColor = '#000'
    c.shadowBlur = 4
    if (stage) {
      c.letterSpacing = '2.4px'
      text(c, 'STAGE ' + stage[1], 131, 13, 8, amber)
      c.letterSpacing = '3px'
      text(c, stage[2], 131.5, 32, 15, ink, fonts.text, 600)
    } else {
      c.letterSpacing = '1px'
      text(c, message, 130.5, 13.6, 8.5, ink, fonts.text, 600)
    }
  })
  notices.set(message, tile)
  return tile
}

// 屏幕边缘的来袭警示：暗底 + 双箭头，两种颜色交替闪烁。
const incoming = [teamColors.enemy.label, '#ac1d27'].map(color =>
  texture(24, 18, c => {
    c.fillStyle = '#05090cd0'
    c.beginPath()
    c.roundRect(0, 0, 24, 18, 2)
    c.fill()
    c.strokeStyle = color
    c.lineWidth = 2
    c.lineJoin = 'miter'
    c.beginPath()
    for (const x of [6, 13]) {
      c.moveTo(x, 4)
      c.lineTo(x + 5, 9)
      c.lineTo(x, 14)
    }
    c.stroke()
  }),
)
export function drawIncoming(c: Pen, x: number, dir: number, time: number) {
  c.save()
  c.translate(x, 90)
  c.scale(dir, 1)
  c.drawImage(incoming[Math.floor(time * 8) % 2], -2, 0, 24, 18)
  c.restore()
}

// 双人时角色头顶的 1P / 2P 小标签。
const tags = [false, true].map(partner =>
  texture(12, 9, c => {
    const team = partner ? teamColors.partner.label : teamColors.hero.label
    c.textAlign = 'center'
    c.shadowColor = '#000'
    c.shadowBlur = 3
    text(c, partner ? '2P' : '1P', 6, 6.5, 7, team)
    c.shadowBlur = 0
    c.fillStyle = team
    c.beginPath()
    c.moveTo(4.5, 7.2)
    c.lineTo(7.5, 7.2)
    c.lineTo(6, 8.8)
    c.fill()
  }),
)
export function drawTag(c: Pen, x: number, y: number, partner: boolean) {
  c.drawImage(tags[Number(partner)], x - 6, y - 9, 12, 9)
}

// 受击时的红色暗角。用低分辨率画布即可，放大后依旧平滑。
const wound = (() => {
  const canvas = document.createElement('canvas')
  canvas.width = 240
  canvas.height = 135
  const c = canvas.getContext('2d')!
  const glow = c.createRadialGradient(120, 67, 28, 120, 67, 128)
  glow.addColorStop(0, '#b0100000')
  glow.addColorStop(0.45, '#b010003a')
  glow.addColorStop(1, '#8a0800f0')
  c.fillStyle = glow
  c.fillRect(0, 0, 240, 135)
  return canvas
})()

export function drawHud(c: Pen, g: Run) {
  if (g.shake > 0 && g.players.some(p => p.respawn > 0)) {
    c.globalAlpha = Math.min(1, g.shake * 5)
    c.drawImage(wound, 0, 0, W, H)
    c.globalAlpha = 1
  }
  if (g.finale > 0) return
  g.players.forEach((p, i) => {
    const x = 8 + i * (card.w + card.gap)
    const label = i ? '2P' : '1P'
    const tile = refresh(cards[i], `${label}|${p.partner}|${p.lives}|${p.gun}|${p.boosted}|${p.score}`, c =>
      playerCard(c, label, p.partner, p.lives, p.gun, p.boosted, p.score),
    )
    c.drawImage(tile, x, 8, card.w, card.h)
    if (p.protection > 0 && p.lives) {
      c.fillStyle = p.partner ? teamColors.partner.label : teamColors.hero.label
      c.fillRect(x + 27, 8 + card.h - 2.5, 51 * Math.min(1, p.protection / spawnProtection), 0.75)
    }
  })
  const tw = g.players.length * (card.w + card.gap) - card.gap
  const progress = Math.min(1, g.progress)
  c.drawImage(track(tw, g.stage), 8, 36, tw, 6)
  c.fillStyle = amber
  c.fillRect(8, 38, tw * progress, 2)
  c.fillStyle = ink
  c.fillRect(8 + tw * progress - 0.5, 37, 1, 4)
  if (g.inFort) drawBoss(c, g)
  else if (g.notice > 0) {
    const tile = noticeCard(g.message)
    const h = tile.height / (tile.width / 260)
    c.globalAlpha = Math.min(1, g.notice / 0.3)
    c.drawImage(tile, 110, g.canyon && h < 30 ? 244 : 52, 260, h)
    c.globalAlpha = 1
  }
}
