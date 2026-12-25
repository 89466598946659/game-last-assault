import { H, W } from '../game/constants'
import { revealAt, sceneLength } from '../game/geometry'
import type { Run } from '../game/run'
import type { Debrief } from '../stages/types'
import { pauses, stageNumber } from '../story'
import { aftermath, box, load, type Pen } from './art'

// 首领击破后的现场演出：背景图缓慢平移，各关叠加自己的烟雾、余烬等细节。
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// 整张背景预先解码成位图。直接画图片时，解码结果可能已被浏览器回收，切入演出的那一帧会卡顿。
let sheet: ImageBitmap
export async function prepareAftermath() {
  await load(aftermath)
  sheet = await createImageBitmap(aftermath)
}

// 画面淡入后台词逐字打出，返回演出进行到 t 秒时已打出的字数。最长的一句约 3 秒打完，留足时间读完。
const typeStart = 0.4
const pace = 0.09
export function typedLength(line: string, t: number) {
  let at = typeStart,
    count = 0
  while (count < line.length && at <= t) at += pace + (pauses[line[count++]] ?? 0)
  return count
}

export function drawAftermath(c: Pen, g: Run, { place, speaker, line, sheetY, paint }: Debrief) {
  const t = g.finale - revealAt
  const motion = reduced.matches ? 2.7 : t
  c.save()
  c.globalAlpha = Math.min(1, t * 3)
  box(c, 0, 0, W, H, '#080e12')
  c.beginPath()
  c.rect(0, 40, W, 158)
  c.clip()
  const pan = motion * 3
  c.drawImage(sheet, 0, sheetY, 1254, 413, -pan, 35, 502, 166)
  c.translate(-pan, 0)
  paint(c, motion)
  c.restore()
  c.save()
  c.globalAlpha = Math.min(1, t * 3)
  c.fillStyle = '#ffbe58'
  c.font = 'bold 10px monospace'
  c.fillText(stageNumber(g.stage) + '   //   ' + place, 17, 24)
  box(c, 16, 211, 2, 12, '#ffae34')
  c.fillText(speaker, 24, 221)
  c.font = 'bold 12px sans-serif'
  c.fillStyle = '#fff4e0'
  c.fillText(line.slice(0, typedLength(line, t)), 16, 244, 398)
  box(c, 16, 257, 448, 1, '#31404a')
  box(c, 16, 257, 448 * Math.min(1, t / sceneLength), 1, '#e7aa46')
  c.restore()
}
