import { box, picture, W, H, type Pen } from './art'
import { plume } from './battlefield'
import type { Run } from './game'
import { sinkStart, sinkDuration } from './machineGeometry'

export const aftermath = picture(new URL('../assets/scenery/aftermath.webp', import.meta.url))
export const revealAt = sinkStart + sinkDuration
export const sceneLength = 5.8
const reports = [
  ['河谷三桥    /    堡垒调度室', '灯塔', '货运单上还有一行字。冷藏车的目的地是北岭钢铁厂。'],
  ['北岭钢铁厂    /    地下冷库', '苍狼', '罐子全空了。日志上最后一班车，去了鹰巢机场。'],
  ['峡谷出口    /    卡兰河下游', '战报', '夜枭坠毁后，几只破裂的低温罐随河水漂向新塔城。'],
]
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
function cylinder(c: Pen, x: number, y: number, size: number, t: number) {
  c.save()
  c.translate(x, y + Math.sin(t * 3) * 1.4)
  c.scale(size, size)
  for (let i = 0; i < 6; i++) box(c, -38 - i * 6 + Math.sin(t * 4 + i) * 4, i % 4, 14, 0.6, '#cee7ef88')
  c.beginPath()
  c.rect(-40, -32, 80, 33)
  c.clip()
  c.rotate(-0.12 + Math.sin(t * 2) * 0.07)
  const metal = c.createLinearGradient(0, -15, 0, 5)
  for (const [pos, color] of [
    [0, '#475965'],
    [0.2, '#f9deb1'],
    [0.42, '#93a8b6'],
    [0.85, '#354853'],
    [1, '#1b2328'],
  ] as const)
    metal.addColorStop(pos, color)
  c.fillStyle = metal
  c.fillRect(-28, -15, 55, 20)
  for (const at of [-26, 20]) {
    box(c, at, -15, 5, 19, '#134f74')
    box(c, at, -12, 5, 2, '#82bad3')
  }
  c.beginPath()
  c.ellipse(27, -5, 5, 10, 0, 0, Math.PI * 2)
  c.fillStyle = '#172631'
  c.fill()
  c.strokeStyle = '#889396'
  c.lineWidth = 1.3
  c.stroke()
  c.fillStyle = '#13212a'
  c.font = '900 7px monospace'
  c.fillText('ORIGIN', -16, -5)
  c.beginPath()
  c.moveTo(12, -15)
  c.lineTo(7, -10)
  c.lineTo(13, -8)
  c.lineTo(9, -2)
  c.strokeStyle = '#19202a'
  c.stroke()
  c.restore()
}

export function drawAftermath(c: Pen, g: Run) {
  const t = g.finale - revealAt
  const [place, who, line] = reports[g.stage - 1]
  const motion = reduced.matches ? 2.7 : t
  c.save()
  c.globalAlpha = Math.min(1, t * 3)
  box(c, 0, 0, W, H, '#080e12')
  c.beginPath()
  c.rect(0, 40, W, 158)
  c.clip()
  const pan = motion * 3
  c.drawImage(aftermath, 0, [2, 419, 838][g.stage - 1], 1254, 413, -pan, 35, 502, 166)
  c.translate(-pan, 0)
  if (g.stage === 1) {
    plume(c, 244, 129, motion, 19)
    for (let i = 0; i < 22; i++) {
      const a = (motion * 0.47 + i / 22) % 1
      box(c, 365 + Math.sin(i * 3 + motion) * 18 + a * 15, 100 - a * 68, 0.8, 1.3, '#ffb045ca')
    }
  } else if (g.factory) {
    for (let i = 0; i < 5; i++) plume(c, 70 + i * 83, 183, motion + i, 28, true)
    c.fillStyle = '#1c313e'
    c.font = 'bold 7px monospace'
    c.fillText('ORIGIN', 405, 125)
  } else {
    plume(c, 80, 97, motion, 33)
    for (let i = 0; i < 48; i++)
      box(c, (i * 103 + motion * 21) % 510, 147 + ((i * 23) % 51), 3 + Math.sin(i + motion * 5) * 2, 0.55, '#dfecffaa')
    cylinder(c, 155 + motion * 31, 157, 0.6, motion)
    cylinder(c, 45 + motion * 44, 187, 1.15, motion + 1)
    cylinder(c, 282 + motion * 26, 169, 0.8, motion + 3)
  }
  c.restore()
  c.save()
  c.globalAlpha = Math.min(1, t * 3)
  c.fillStyle = '#ffbe58'
  c.font = 'bold 10px monospace'
  c.fillText('0' + g.stage + '   //   ' + place, 17, 24)
  box(c, 16, 211, 2, 12, '#ffae34')
  c.fillText(who, 24, 221)
  c.font = 'bold 12px sans-serif'
  c.fillStyle = '#fff4e0'
  c.fillText(line, 16, 244, 398)
  box(c, 16, 257, 448, 1, '#31404a')
  box(c, 16, 257, 448 * Math.min(1, t / sceneLength), 1, '#e7aa46')
  c.restore()
}
