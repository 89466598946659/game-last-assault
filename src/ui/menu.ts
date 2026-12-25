import type { Run } from '../game/run'
import { isPlayable, stageAt, stages } from '../stages'
import { chapters, stageName } from '../story'
import { el, replay, show } from './dom'

// 首页、暂停和结算共用的菜单面板。只操作 DOM，流程由 scene.ts 控制。
export type PanelState = 'pause' | 'win' | 'lost'

const keys = (...names: string[]) => names.map(n => `<kbd>${n}</kbd>`).join('')
const hint = (k: string, action: string) => `<i>${k}${action}</i>`
const help = {
  solo: [
    hint(keys('WASD', '方向键'), '移动 · 瞄准'),
    hint(keys('J'), '射击'),
    hint(keys('K'), '跳跃'),
    hint(keys('下', '跳'), '下穿'),
    hint(keys('ESC', '空格'), '暂停'),
  ].join(''),
  duo: [
    hint('<em>1P</em>' + keys('WASD'), '移动 · 瞄准'),
    hint(keys('J'), '射击'),
    hint(keys('K'), '跳跃'),
    // 逗号、句号单独显示时只有一个小点，像没画全的空按键，因此写出名称。
    hint('<em class="p2">2P</em>' + keys('方向键'), '移动 · 瞄准'),
    hint(keys('， 逗号'), '射击'),
    hint(keys('。 句号'), '跳跃'),
    hint(keys('下', '跳'), '下穿'),
    hint(keys('ESC', '空格'), '暂停'),
  ].join(''),
}
const touchHelp = '左侧移动瞄准　·　右侧跳跃射击　·　下＋跳穿过钢架'
const headings = {
  pause: { title: '暂停行动', subtitle: 'OPERATION PAUSED' },
  lost: { title: '突击失败', subtitle: 'MISSION FAILED' },
}

const clock = (seconds: number) =>
  String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
const scoreText = (score: number) => String(score).padStart(6, '0')
const stat = (name: string, en: string, value: string, id = '') =>
  `<div><dt>${name}<small>${en}</small></dt><dd${id ? ` id="${id}"` : ''}>${value}</dd></div>`
const tallyId = (i: number) => 'tally' + i

let counting = 0
export const stopCounting = () => cancelAnimationFrame(counting)
// 结算时分数从 0 滚动到最终值，只改一段文字，不触发画布重绘。
function countUp(scores: number[]) {
  const nodes = scores.map((_, i) => document.getElementById(tallyId(i))!)
  stopCounting()
  const begin = performance.now()
  const frame = (now: number) => {
    const t = Math.min(1, (now - begin) / 900)
    nodes.forEach((node, i) => {
      node.textContent = scoreText(Math.round(scores[i] * (1 - (1 - t) ** 3)))
    })
    if (t < 1) counting = requestAnimationFrame(frame)
  }
  counting = requestAnimationFrame(frame)
}

// 切换菜单状态并重新播放面板入场动画。
function enter(state: 'title' | PanelState) {
  const menu = el('menu')
  menu.dataset.state = state
  replay(menu, 'enter')
}
export const setStart = (text: string) => {
  el('start').querySelector('b')!.textContent = text
}
const setHeading = (title: string, subtitle: string, start: string) => {
  el('title').textContent = title
  el('sub').textContent = subtitle
  setStart(start)
}

export function showHelp(duo: boolean) {
  el('solo').setAttribute('aria-pressed', String(!duo))
  el('duo').setAttribute('aria-pressed', String(duo))
  el('help').querySelector('span')!.innerHTML = duo ? help.duo : help.solo
  el('help').querySelector('b')!.textContent = touchHelp
}
// 首页底部的战线：每关一格，取该关的真实场景。
export function buildLevels(pick: (stage: number) => void) {
  el('levels').replaceChildren(
    ...stages.map((_, i) => {
      const button = document.createElement('button')
      button.innerHTML = `<i></i><span>${i + 1}</span><b>${chapters[i].name}</b><em>存档处</em>`
      button.querySelector('i')!.style.backgroundImage = `url("${chapters[i].backdrop}")`
      button.onclick = () => pick(i + 1)
      return button
    }),
  )
}
// saved 为存档的关卡，卡片上标「存档处」。resume 表示主按钮接着存档打，显示「继续游戏」。
export function showLevel(stage: number, saved?: number, resume = false) {
  ;[...el('levels').children].forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i + 1 === stage))
    button.classList.toggle('saved', i + 1 === saved)
  })
  // 竖屏时战线可横向滑动，选中的一格要露出来。
  el('levels').children[stage - 1]?.scrollIntoView({ block: 'nearest', inline: 'center' })
  const { name, area, goal } = chapters[stage - 1]
  el('brief-stage').textContent = stageName(stage)
  el('brief-name').textContent = name
  el('brief-area').textContent = area
  el('brief-goal').textContent = goal
  setStart(resume ? '继续游戏' : '进行游戏')
}
export function openTitle() {
  enter('title')
  setHeading('绝境突击', 'LAST ASSAULT', '进行游戏')
  show(false, 'home', 'stats', 'skip-scene', 'pad', 'pause')
  show(true, 'modes', 'levels', 'brief', 'archive', 'menu', 'help')
}
// campaign 为此前各关的累计用时和击毁数，只在通关全部关卡时传入。
export function openPanel(state: PanelState, g: Run, campaign?: { time: number; kills: number }) {
  const won = state === 'win'
  const duo = g.players.length === 2
  const chapter = chapters[g.stage - 1]
  const { title, subtitle } = won ? stageAt(g.stage).debrief : headings[state]
  enter(state)
  setHeading(
    title,
    subtitle,
    state === 'pause' ? '继续突击' : won && isPlayable(g.stage + 1) ? '下一关' : '重玩本关',
  )
  el('label').innerHTML = `<b>${stageName(chapter.stage)}</b><i></i>${chapter.name}`
  setConfirm(false)
  show(false, 'modes', 'levels', 'brief', 'archive', 'skip-scene', 'pad', 'pause')
  show(true, 'home', 'stats', 'menu', 'help')
  const progress = Math.round(Math.min(1, g.progress) * 100) + '%'
  const lives = g.players.reduce((sum, p) => sum + p.lives, 0)
  el('stats').innerHTML = [
    ...g.players.map((p, i) => stat(duo ? i + 1 + 'P 得分' : '得分', 'SCORE', scoreText(p.score), tallyId(i))),
    stat('用时', 'TIME', clock(g.combatTime)),
    stat('击毁', 'KILLS', String(g.kills)),
    won ? stat('剩余命数', 'LIVES', String(lives)) : stat('推进', 'PROGRESS', progress),
    ...(won && campaign
      ? [stat('全程用时', 'TOTAL', clock(campaign.time + g.combatTime)), stat('全程击毁', 'TOTAL', String(campaign.kills + g.kills))]
      : []),
  ].join('')
  if (state !== 'pause' && !matchMedia('(prefers-reduced-motion: reduce)').matches) countUp(g.players.map(p => p.score))
}
// 暂停中的一局无法恢复，返回首页前先提示。
export function setConfirm(on: boolean) {
  el('home').textContent = on ? '确认返回？\n本关进度不保留' : '返回首页'
  el('home').classList.toggle('confirm', on)
}
export function setToggle(id: 'sound' | 'music', name: string, on: boolean) {
  el(id).textContent = name + (on ? ' 开' : ' 关')
  el(id).setAttribute('aria-pressed', String(on))
}
