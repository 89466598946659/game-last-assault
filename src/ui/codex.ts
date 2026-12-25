import { pageCue } from '../audio'
import { Key } from '../input'
import { chapters, stageName } from '../story'
import { isReady, prepareShared, prepareStage } from '../preload'
import { sections, type Entry } from './codexEntries'
import { el, replay } from './dom'

// 作战图谱的页面交互。条目内容在 codexEntries.ts。首次打开时才生成插图，之后复用。
let section = 0
let current = 0
let built = false

const homeOf = (entry: Entry) => chapters.find(ch => entry.tag.startsWith(stageName(ch.stage)))
// 插图。所属关卡的素材还没载入时先放空白底板，载完再换上。人物和剧情不用战场素材。
function illustrate(entry: Entry) {
  const paint = () => {
    const art = entry.art()
    if (entry.stand) art.classList.add(entry.stand)
    return art
  }
  const { key } = sections[section]
  const stage = homeOf(entry)?.stage
  if (key === 'people' || key === 'story' || isReady(stage)) return paint()
  const blank = document.createElement('div')
  blank.className = 'art'
  ;(stage ? prepareStage(stage) : prepareShared()).then(
    // 已经翻到别的条目就不画了。
    () => blank.isConnected && blank.replaceWith(paint()),
    error => console.error(error),
  )
  return blank
}
// 主视觉：条目站在所属关卡的场景前，名称压在左下角。剧情没有主体，直接展示场景。
function plate(entry: Entry) {
  const { key } = sections[section]
  const home = homeOf(entry)
  const box = document.createElement('header')
  box.className = 'plate'
  box.style.setProperty('--backdrop', `url("${entry.backdrop ?? (home ?? chapters[0]).backdrop}")`)
  if (key !== 'story') box.append(illustrate(entry))
  const title = document.createElement('div')
  title.innerHTML = `<small>${entry.tag}</small><h3>${entry.name}</h3><em>${entry.en}</em>`
  box.append(title)
  return box
}
function specs(stats: NonNullable<Entry['stats']>) {
  const list = document.createElement('dl')
  for (const [label, value, share] of stats) {
    const row = document.createElement('div')
    if (label === '弱点') row.className = 'weak'
    row.innerHTML = `<dt>${label}</dt><dd>${value}</dd>`
    if (share !== undefined) {
      row.classList.add('metered')
      row.style.setProperty('--share', share.toFixed(3))
    }
    list.append(row)
  }
  return list
}
function detail(entry: Entry) {
  const box = el('codex-detail')
  box.dataset.section = sections[section].key
  const notes = document.createElement('div')
  notes.className = 'notes'
  const text = document.createElement('p')
  text.className = 'lead'
  text.textContent = entry.locked ? entry.text + ' 详细情报将在关卡开放后解锁。' : entry.text
  notes.append(text)
  if (entry.tips) {
    const title = document.createElement('h4')
    title.textContent = sections[section].advice ?? '提示'
    const tips = document.createElement('ul')
    tips.innerHTML = entry.tips.map(t => `<li>${t}</li>`).join('')
    notes.append(title, tips)
  }
  if (entry.more) notes.append(...entry.more())
  box.replaceChildren(plate(entry), notes, ...(entry.stats ? [specs(entry.stats)] : []))
  box.scrollTop = 0
}

function pick(index: number, sound = true) {
  const list = el('codex-list')
  const entries = sections[section].entries
  current = (index + entries.length) % entries.length
  list.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', String(i === current)))
  list.children[current]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  detail(entries[current])
  if (sound) pageCue()
}

function tab(index: number, sound = true) {
  section = (index + sections.length) % sections.length
  el('codex-tabs')
    .querySelectorAll('button')
    .forEach((b, i) => {
      b.setAttribute('aria-selected', String(i === section))
      if (i === section) b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  const list = el('codex-list')
  list.dataset.section = sections[section].key
  list.replaceChildren(
    ...sections[section].entries.map((entry, i) => {
      const card = document.createElement('button')
      card.className = 'entry' + (entry.locked ? ' locked' : '')
      card.setAttribute('role', 'tab')
      card.append(illustrate(entry))
      const label = document.createElement('span')
      label.innerHTML = `<b>${entry.name}</b><small>${entry.tag}</small>`
      card.append(label)
      card.onclick = () => pick(i)
      return card
    }),
  )
  list.scrollTop = list.scrollLeft = 0
  pick(0, false)
  if (sound) pageCue()
}

function build() {
  built = true
  el('codex-tabs').replaceChildren(
    ...sections.map((s, i) => {
      const button = document.createElement('button')
      button.setAttribute('role', 'tab')
      button.innerHTML = `<b>${s.name}</b><small>${s.entries.length}</small>`
      button.onclick = () => tab(i)
      return button
    }),
  )
}

export function openCodex() {
  if (!built) build()
  el('codex').hidden = false
  replay(el('codex'), 'enter')
  tab(section, false)
  pick(current, false)
}
export function closeCodex() {
  el('codex').hidden = true
}
// 方向键：左右切换分类，上下切换条目。
export function browse(code: string) {
  if (code === Key.left2) tab(section - 1)
  if (code === Key.right2) tab(section + 1)
  if (code === Key.up2) pick(current - 1)
  if (code === Key.down2) pick(current + 1)
}
