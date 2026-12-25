import { lineCue, typeCue } from '../audio'
import type { Run } from '../game/run'
import type { Ending } from '../stages/types'
import { characters, script, stageName, type Chapter, type Line } from '../story'
import { el, replay } from './dom'
import { avatar } from './portraits'

// 关前剧情页：台词逐字打出，空格或点击对话框先补全当前句，再进入下一句。
// 只操作 DOM，不触发画布重绘；离开页面时停止计时。
const pace = 0.034
// 标点后稍作停顿，读起来更像对话。
const pauses: Record<string, number> = { '，': 0.12, '、': 0.1, '。': 0.26, '！': 0.26, '？': 0.26, '…': 0.14, '—': 0.1, '：': 0.14 }
const history = 3

let lines: Line[] = []
let index = -1
let shown = 0
let wait = 0
let frame = 0
let last = 0
let typing = false
// 对白之后还有最后一幕没放。
let pending = false

const text = () => el('story-text')
function speaker(line: Line) {
  const who = characters[line.who]
  return who.code ? `${who.name}<small>「${who.code}」${who.role}</small>` : `${who.name}<small>${who.role}</small>`
}

function render(line: Line) {
  const box = el('story-line')
  box.dataset.who = line.who
  box.classList.toggle('record', !!line.record)
  box.querySelector('.avatar')?.remove()
  box.prepend(avatar(line.who))
  el('story-who').innerHTML = speaker(line)
  el('story-count').textContent = String(index + 1).padStart(2, '0') + ' / ' + String(lines.length).padStart(2, '0')
  box.style.setProperty('--progress', String((index + 1) / lines.length))
  text().textContent = ''
}

// 已读台词移到上方的通讯记录，只保留最近几句。
function archive(line: Line) {
  const log = el('story-log')
  const row = document.createElement('p')
  row.dataset.who = line.who
  row.innerHTML = `<b>${characters[line.who].name}</b>${line.text}`
  log.append(row)
  while (log.children.length > history) log.firstElementChild!.remove()
}

function step(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  const line = lines[index]
  wait -= dt
  while (wait <= 0 && shown < line.text.length) {
    const char = line.text[shown++]
    wait += pace + (pauses[char] ?? 0)
    if (shown % 2 && char.trim()) typeCue()
  }
  text().textContent = line.text.slice(0, shown)
  if (shown < line.text.length) frame = requestAnimationFrame(step)
  else done()
}

function done() {
  typing = false
  el('story').classList.add('ready')
  el('story').classList.toggle('finished', index === lines.length - 1)
}

function play(i: number) {
  if (index >= 0) archive(lines[index])
  index = i
  shown = 0
  wait = 0.12
  typing = true
  el('story').classList.remove('ready')
  render(lines[i])
  last = performance.now()
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(step)
}

// 空格、点击对话框：正在打字时直接补全整句，否则进入下一句。最后一句之后提示进入关卡。
export function advance() {
  if (index < 0) return
  if (typing) {
    cancelAnimationFrame(frame)
    shown = lines[index].text.length
    text().textContent = lines[index].text
    done()
    return
  }
  if (index < lines.length - 1) {
    lineCue()
    play(index + 1)
    return
  }
  if (!drawCurtain()) replay(el('story-go'), 'nudge')
}

// 尾声的最后一幕：收起对白，整幅画面淡入。没有或已经放过时返回 false。
export function drawCurtain() {
  if (!pending) return false
  pending = false
  cancelAnimationFrame(frame)
  typing = false
  index = lines.length - 1
  el('story').classList.add('ready', 'finished', 'closing')
  setAction('查看战绩')
  lineCue()
  return true
}

function roster(run: Run, duo: boolean) {
  el('story-roster').replaceChildren(
    ...run.players.map((p, i) => {
      const who = p.partner ? 'partner' : 'hero'
      const card = document.createElement('div')
      card.className = 'pilot ' + who
      card.append(avatar(who))
      const info = document.createElement('dl')
      info.innerHTML =
        `<dt>${duo ? i + 1 + 'P' : '1P'}<b>${characters[who].code}</b></dt>` +
        `<dd><span>命数</span><em>×${p.lives}</em></dd>` +
        `<dd><span>分数</span><em>${String(Math.round(p.score)).padStart(6, '0')}</em></dd>`
      card.append(info)
      return card
    }),
  )
}

// 主按钮的文字，等素材时显示载入状态。
export function setAction(text: string) {
  el('story-go').querySelector('b')!.textContent = text
}

// instant：重玩同一关时直接显示全部台词，不再逐字播放。
export function openBriefing(chapter: Chapter, run: Run, duo: boolean, instant = false) {
  open(chapter, stageName(chapter.stage), '进入' + stageName(chapter.stage), run, duo, instant)
}
// 通关后的尾声，与剧情页共用版式。
export function openEnding(ending: Ending, run: Run, duo: boolean) {
  open(ending, '终章', '最后一幕', run, duo, false)
  pending = true
  // 对白期间就开始加载，淡入时画面已就绪。
  el('story').style.setProperty('--curtain', `url("${ending.curtain}")`)
}
function open(chapter: Omit<Ending, 'curtain'>, label: string, action: string, run: Run, duo: boolean, instant: boolean) {
  lines = script(chapter, duo)
  index = -1
  el('story-log').replaceChildren()
  const page = el('story')
  pending = false
  page.classList.remove('closing', 'finished')
  page.style.setProperty('--backdrop', chapter.backdrop ? `url("${chapter.backdrop}")` : 'none')
  page.style.setProperty('--tint', chapter.tint)
  el('story-stage').textContent = label
  el('story-title').textContent = chapter.title
  el('story-name').textContent = chapter.name
  el('story-en').textContent = chapter.en
  el('story-area').textContent = chapter.area
  el('story-goal').textContent = chapter.goal
  setAction(action)
  roster(run, duo)
  page.hidden = false
  replay(page, 'enter')
  if (instant) {
    for (let i = 0; i < lines.length - 1; i++) archive(lines[i])
    index = lines.length - 1
    render(lines[index])
    text().textContent = lines[index].text
    done()
  } else play(0)
}

export function closeBriefing() {
  cancelAnimationFrame(frame)
  typing = false
  pending = false
  index = -1
  el('story').hidden = true
}
