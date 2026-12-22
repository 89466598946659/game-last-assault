import { drawRaider, drawOwl } from './canyonArt'
import { drawCrawler, grinder } from './mill'
import { fortX } from './level'
import { el } from './input'
import type { Pen } from './art'
import { muzzle, soldier, type Pose } from './actors'
import { drawDrone, drawFort, drawTurret } from './machines'
import { drawBarrel, drawPlatform, drawSupply, drawTransport } from './props'
import { laserBeam, projectile, teamColors } from './effects'
import { avatar } from './portraits'
import { chapters, characters, epilogue, factions, prologue, stageLabel, stageName, type Line, type Speaker } from './story'
import { pageCue } from './audio'

// 作战图谱：武器、敌军、首领、物资、人物和完整剧情。首次打开时才生成插图，之后复用。
type Entry = {
  name: string
  en: string
  tag: string
  art: () => HTMLElement
  stats?: [string, string][]
  text: string
  tips?: string[]
  // 尚未开放的条目，tag 显示锁定原因。
  locked?: boolean
  more?: () => HTMLElement[]
}
type Section = { key: string; name: string; en: string; entries: Entry[] }

// 插图按逻辑坐标绘制，画布按 resolution 倍放大，和战场共用同一套绘制函数。
function scene(w: number, h: number, paint: (c: Pen) => void, resolution = 6) {
  const canvas = document.createElement('canvas')
  canvas.width = w * resolution
  canvas.height = h * resolution
  const c = canvas.getContext('2d')!
  c.imageSmoothingQuality = 'high'
  c.scale(resolution, resolution)
  paint(c)
  const frame = document.createElement('div')
  frame.className = 'art'
  frame.style.aspectRatio = `${w} / ${h}`
  frame.append(canvas)
  return frame
}

const shots = {
  B: projectile(teamColors.hero.shot, 1.7),
  M: projectile(teamColors.hero.shot, 3.1),
  S: projectile(teamColors.hero.shot, 2.4),
  L: laserBeam(teamColors.hero.shot),
}
// 主角站立开火，按各武器的弹道画出几发子弹。只示意弹形与扇面，不画拖尾。
function firing(gun: 'B' | 'M' | 'S' | 'L' | 'R') {
  return () =>
    scene(150, 64, c => {
      const pose: Pose = { time: 0, kick: 1 }
      soldier(c, 18, 58, 1, 0, pose)
      const m = muzzle(18, 58, 1, 0, pose)
      const dot = (image: HTMLCanvasElement, d: number, angle = 0) =>
        c.drawImage(image, m.x + d * Math.cos(angle) - 8, m.y + d * Math.sin(angle) - 8, 16, 16)
      if (gun === 'B') for (const d of [22, 50, 78, 106]) dot(shots.B, d)
      if (gun === 'R') for (const d of [22, 56, 90, 124]) dot(shots.B, d)
      if (gun === 'M') for (const d of [20, 38, 56, 74, 92, 110]) dot(shots.M, d)
      if (gun === 'S') for (const a of [-0.3, -0.15, -0.04, 0.04, 0.15, 0.3]) for (const d of [30, 62, 94]) dot(shots.S, d, a)
      if (gun === 'L')
        for (const d of [64, 124]) c.drawImage(shots.L, m.x + d - 42, m.y - 5, 42, 10)
    })
}
const enemy = (kind: Pose['kind'], extra: Partial<Pose> = {}) => () =>
  scene(56, 50, c => soldier(c, 30, 46, -1, 0, { kind, time: 0, ...extra }))
function crate(letter: 'R' | 'S' | 'M' | 'L') {
  return () => scene(36, 28, c => drawSupply(c, 18, 14, letter))
}
// 未开放的首领用剪影占位。
function silhouette(tint: string, mark = '?') {
  return () => {
    const frame = document.createElement('div')
    frame.className = 'art locked'
    frame.style.setProperty('--tint', tint)
    frame.innerHTML = `<span>${mark}</span>`
    return frame
  }
}
function portrait(who: Speaker) {
  return () => {
    const frame = document.createElement('div')
    frame.className = 'art person'
    frame.append(avatar(who))
    return frame
  }
}
// 章节卡片用关卡背景；尚未制作的关卡用色调渐变代替。
function cover(backdrop: string | undefined, tint: string, label: string) {
  return () => {
    const frame = document.createElement('div')
    frame.className = 'art cover'
    frame.style.setProperty('--tint', tint)
    if (backdrop) frame.style.backgroundImage = `url("${backdrop}")`
    frame.innerHTML = `<span>${label}</span>`
    return frame
  }
}

function transcript(lines: Line[]) {
  const box = document.createElement('div')
  box.className = 'transcript'
  for (const line of lines) {
    const row = document.createElement('p')
    row.dataset.who = line.who
    const who = characters[line.who]
    const tag = line.only ? `<i>${line.only === 'duo' ? '双人' : '单人'}</i>` : ''
    row.innerHTML = `<b>${who.name}${tag}</b><span${line.record ? ' class="record"' : ''}>${line.text}</span>`
    box.append(row)
  }
  return box
}
function heading(text: string) {
  const h = document.createElement('h4')
  h.textContent = text
  return h
}

const futureBosses: [string, string, string][] = [
  ['巨像', 'COLOSSUS', '在新塔城市中心游荡的变异巨人，残破的身躯上还挂着军服碎片。'],
  ['猛犸', 'MAMMOTH', '在永冬基地外围巡逻的重型战车，冰原上最坚硬的移动堡垒。'],
  ['寄生母体', 'BROOD MOTHER', '守在地下实验室底层入口的寄生生命体，培养舱里的怪物都由它孕育。'],
  ['伊芙', 'EVE', '原种与克莱恩博士融合后的最终进化体，每被打退一次都会变得更强。'],
]

const sections: Section[] = [
  {
    key: 'weapons',
    name: '武器',
    en: 'WEAPONS',
    entries: [
      {
        name: '突击步枪',
        en: 'B · ASSAULT RIFLE',
        tag: '初始武器',
        art: firing('B'),
        stats: [['单发伤害', '2'], ['连发间隔', '0.16 秒'], ['弹速', '300'], ['弹丸', '小号圆弹']],
        text: '破晓小队的制式步枪。按住射击键自动连发，八个方向都能瞄准。阵亡复活后会恢复为这把枪。',
        tips: ['斜上、斜下的弹道与水平线夹角 40°，适合打高台守卫和无人机。', '地面按住下可以趴射，空中按下可以俯射。'],
      },
      {
        name: '速射机枪',
        en: 'M · MACHINE GUN',
        tag: '武器箱 M',
        art: firing('M'),
        stats: [['单发伤害', '4'], ['连发间隔', '0.095 秒'], ['弹速', '300'], ['弹丸', '大号圆弹']],
        text: '射速最快的武器，大号弹丸的伤害是步枪的两倍。按住不放就是一道火线，正面压制和打堡垒核心都很可靠。',
        tips: ['拾取 R 后连发间隔延长到 0.10 秒，弹速提高到 360。'],
      },
      {
        name: '散射枪',
        en: 'S · SPREAD GUN',
        tag: '武器箱 S',
        art: firing('S'),
        stats: [['单发伤害', '3'], ['点射', '6 发扇面'], ['按住', '每 0.4 秒 3 发'], ['弹速', '300']],
        text: '点射一次打出 6 发大角度扇面，上下两路敌人都能照顾到。按住后收束成 3 发窄扇面，两轮之间交替补射 1 发或 2 发，补射正好穿过主弹道的空隙。',
        tips: ['贴近目标时多发同时命中，爆发伤害最高。'],
      },
      {
        name: '激光枪',
        en: 'L · LASER',
        tag: '武器箱 L',
        art: firing('L'),
        stats: [['单发伤害', '6'], ['特性', '贯穿守卫'], ['射击', '点按发射'], ['弹速', '300']],
        text: '发射一道能贯穿守卫的光束，单发伤害最高。按住不会连射：每次点按都会撤掉自己的上一束激光，从当前枪口沿新方向重新发射，不影响队友。',
        tips: ['固定炮台只要 2 发激光。点得越快，输出越高。'],
      },
      {
        name: '高速弹',
        en: 'R · RAPID ROUNDS',
        tag: '强化 R',
        art: firing('R'),
        stats: [['弹速', '300 → 360'], ['B 连发', '0.17 秒'], ['M 连发', '0.10 秒'], ['S 每轮', '0.42 秒']],
        text: '不是新武器，而是给当前武器换装的高速弹药。子弹飞得更快、更早命中，连发间隔略微延长。换枪时保留，重复拾取不叠加，阵亡后失效。',
      },
    ],
  },
  {
    key: 'enemies',
    name: '敌军',
    en: 'HOSTILES',
    entries: [
      {
        name: '巡逻兵',
        en: 'PATROL',
        tag: '黑蝎步兵',
        art: enemy('patrol'),
        stats: [['耐久', '一枪击倒'], ['分值', '200'], ['第一关', '33 名']],
        text: '黑蝎军团最常见的步兵，在固定区域来回巡逻，行走时面朝前进方向。一旦停下转身对准你，就是要开火了。碰到他们的身体同样会损失一条命。',
        tips: ['敌弹是带深色描边的红色圆点，比你的子弹慢，看准了可以跳过去。'],
      },
      {
        name: '突击增援兵',
        en: 'RUNNER',
        tag: '黑蝎步兵',
        art: enemy('runner', { step: 4 }),
        stats: [['耐久', '一枪击倒'], ['分值', '200'], ['同屏', '最多 3 名']],
        text: '开局约 4 秒后开始从屏幕边缘冲进战场。推进时从前方来，停下时改为左右交替包抄，途中最多停下射击一次。进入堡垒战后增援撤离。',
        tips: ['屏幕边缘闪烁的箭头提示来袭方向，提前转身或起跳。'],
      },
      {
        name: '蹲射兵',
        en: 'MARKSMAN',
        tag: '黑蝎步兵',
        art: enemy('kneel'),
        stats: [['耐久', '一枪击倒'], ['分值', '200'], ['第一关', '高台 4 名 · 堡垒 2 名']],
        text: '单膝跪地守在高台和堡垒顶部，会根据你的位置切换平射与俯射。堡垒顶上的两名交替开火。',
        tips: ['用斜上射击把他们逐个打下来。'],
      },
      {
        name: '侦察无人机',
        en: 'DRONE',
        tag: '黑蝎机械',
        art: () => scene(56, 34, c => drawDrone(c, { x: 28, y: 18, hit: 0, wait: 1 }, 0.1)),
        stats: [['生命', '8'], ['分值', '350'], ['开火', '每 2.5 秒'], ['第一关', '6 架']],
        text: '在空中画着 8 字巡航。开火前机腹亮起红灯，随后朝你所在的方向射出一发子弹。',
        tips: ['斜射或起跳射击都能打到。步枪 4 发、机枪 2 发即可击落。'],
      },
      {
        name: '索降突击兵',
        en: 'RAPPELLER',
        tag: '第三关 · 黑蝎山地部队',
        art: () => scene(48,68,c => drawRaider(c,24,64,-1,0,0,0)),
        stats: [['生命','4'],['分值','350'],['第三关','18 名']],
        text: '沿黑索从上方降入峡谷，悬停在岩台旁朝最近的队员连射两发。',
        tips: ['趁敌人还在下降时向上射击。两枪之间只有短暂间隔，保持移动。'],
      },
      {
        name: '履带巡检机',
        en: 'CRAWLER',
        tag: '第二关 · 黑蝎机械',
        art: () => scene(46,30,c => drawCrawler(c,23,26,0,0)),
        stats: [['生命', '6'], ['分值', '300'], ['第二关', '9 台']],
        text: '被改装成冲撞武器的低矮巡检机。红灯闪烁后沿生产线向左冲刺，撞上台阶就会报废。',
        tips: ['站射会越过机身。趴下用步枪打三发，或跳过它。'],
      },
      {
        name: '固定炮台',
        en: 'TURRET',
        tag: '黑蝎机械',
        art: () => scene(56, 40, c => drawTurret(c, { x: 30, y: 38, angle: Math.PI * 1.08, recoil: 0, hit: 0, wait: 2 })),
        stats: [['生命', '12'], ['分值', '500'], ['开火', '每 3 秒 · 3 发扇形'], ['第一关', '6 座']],
        text: '炮管持续转向瞄准你。炮口红灯亮起时方向锁定，0.6 秒后发射三发扇形炮弹。',
        tips: ['步枪 6 发或激光 2 发即可摧毁。看到红灯就换位置。'],
      },
    ],
  },
  {
    key: 'bosses',
    name: '首领',
    en: 'BOSSES',
    entries: [
      {
        name: '铁砧',
        en: 'IRON ANVIL',
        tag: '第一关 · 装甲堡垒',
        art: () =>
          scene(120, 184, c => drawFort(c, 0, 182, { cannonFlash: 0, finale: 0, flash: 0, bossWait: 1, volley: 0 }), 4),
        stats: [['血量', '3 管 × 55'], ['分值', '3000'], ['弱点', '中央红色核心'], ['护卫', '顶部蹲射兵 2 名']],
        text: '封锁河谷三桥的装甲堡垒。上下两门炮交替开火，炮口红光就是攻击预告。外壳免疫所有武器，包括激光，只有命中中央红色核心才会扣血。第二阶段下炮改为双发，最后一管血时双炮会同时亮灯并齐射。',
        tips: ['堡垒前最后一块平台与核心等高，站在上面平射就能打中核心。', '先用斜上射击清掉顶部守卫，再专心打核心。'],
      },
      {
        name: '绞肉机',
        en: 'THE GRINDER',
        tag: '第二关 · 巨型机械臂',
        art: () => scene(250,220,c => {
          c.translate(130-fortX,2)
          grinder(c,{ armX:fortX-69, armFrom:fortX-69, armAge:0.96, flash:0, finale:0 })
        },4),
        stats: [['血量','3 管 × 55'], ['通关奖励','3000'], ['弱点','机座红色核心']],
        text: '北岭钢铁厂的装配机械臂。红光锁定落点后重砸，冲击波沿地面向两侧扩散。第二阶段会重新锁定再砸一次。最后一管血时，第一锤会沿地面横推。',
        tips: ['红光标出落点，黄箭头标出横推方向。往反方向撤，再跳过冲击波。'],
      },
      {
        name: '夜枭',
        en: 'NIGHT OWL',
        tag: '第三关 · 武装飞行器',
        art: () => scene(190,78,c => drawOwl(c,95,50,0,1,0)),
        stats: [['单人','3 管 × 90'],['双人','3 管 × 120'],['通关奖励','3000'],['弱点','机腹红色核心']],
        text: '鹰巢机场的跑道被封锁后，黑蝎将最后一批低温罐装上了这架垂直起降的护航机。双炮亮灯后开火。左发动机起火后会间歇俯冲，双侧起火后每轮都俯冲齐射。',
        tips: ['追到机身下方向上射击，红色核心受到双倍伤害。红圈锁定后立即横移，避开扇形齐射。'],
      },
      ...futureBosses.map(([name, en, text], i): Entry => ({
        name,
        en,
        tag: stageName(i + 4) + ' · 未开放',
        art: silhouette(chapters[i + 3].tint),
        text,
        locked: true,
      })),
    ],
  },
  {
    key: 'supplies',
    name: '物资',
    en: 'SUPPLIES',
    entries: [
      {
        name: '武器箱',
        en: 'WEAPON CASE',
        tag: '预置补给',
        art: () => scene(116, 28, c => (['S', 'M', 'L', 'R'] as const).forEach((g, i) => drawSupply(c, 16 + i * 28, 14, g))),
        stats: [['种类', 'S · M · L · R'], ['分值', '100'], ['第一关', '10 个']],
        text: '战场上预置的弹药箱会上下浮动，碰到就能拾取。印着哪个字母就换成哪种武器，R 则为当前武器换装高速弹。换枪保留到阵亡为止。',
      },
      {
        name: '鹈鹕空投',
        en: 'PELICAN AIRDROP',
        tag: '友军支援',
        art: () => scene(130, 62, c => drawTransport(c, 64, 50, 0.35, 'M')),
        stats: [['第一关', '弹药 4 次 · 医疗 2 次'], ['分值', '100']],
        text: '友方双旋翼运输机「鹈鹕」会飞过战线，机腹下吊着补给箱。射中吊箱后，物资垂直落到最先碰到的平台、桥面、地面或水面上，落稳后保持静止。',
      },
      {
        name: '医疗包',
        en: 'MEDKIT',
        tag: '补命',
        art: () => scene(36, 28, c => drawSupply(c, 18, 14, 'H')),
        stats: [['效果', '命数 +1'], ['上限', '30 条命'], ['分值', '100']],
        text: '绿色医疗包能补回一条命。命数已满 30 条时只加分。第一关三座桥的上方各有一只。',
      },
      {
        name: '红色油桶',
        en: 'FUEL BARREL',
        tag: '战场设施',
        art: () => scene(36, 40, c => drawBarrel(c, 18, 38)),
        stats: [['效果', '爆炸清除附近守卫'], ['误伤', '不伤玩家'], ['第一关', '8 个']],
        text: '走低路时射击红色油桶，爆炸会炸死附近的守卫，击毁分归引爆者。爆炸不会伤到自己人。',
      },
      {
        name: '钢架平台',
        en: 'STEEL PLATFORM',
        tag: '地形',
        art: () => scene(112, 22, c => drawPlatform(c, 4, 4, 104, false)),
        stats: [['上平台', '从下方直接跃上'], ['下穿', '按住下 + 跳跃']],
        text: '单向通过的钢架，可以从下方跳上去，站在上面按住下再按跳跃就能穿到下一层。青色钢架连成的高路上往往有补给。',
      },
      {
        name: '危桥',
        en: 'RIGGED BRIDGE',
        tag: '地形',
        art: () => scene(150, 20, c => [0, 1].forEach(i => drawPlatform(c, 3 + i * 72, 5, 72, true))),
        stats: [['触发', '踩上后闪烁坍塌'], ['落水', '移动变慢'], ['水中', '按住下趴伏避弹']],
        text: '带黄黑条纹的桥面埋有炸药，踩上去会闪烁并坍塌。落水后行动变慢，原地按住下趴伏可以避开敌弹和敌兵的接触伤害，起身后再跳回岸上。',
      },
    ],
  },
  {
    key: 'people',
    name: '人物',
    en: 'PERSONNEL',
    entries: (['hero', 'partner', 'general', 'intel', 'voss', 'klein'] as const).map(who => {
      const c = characters[who]
      return {
        name: c.name,
        en: c.code ? `代号「${c.code}」` : c.role,
        tag: who === 'hero' ? '1P' : who === 'partner' ? '2P' : who === 'voss' || who === 'klein' ? '敌方' : '友军',
        art: portrait(who),
        stats: [['身份', c.role], ...(c.code ? [['代号', c.code] as [string, string]] : [])],
        text: c.bio,
      }
    }),
  },
  {
    key: 'story',
    name: '剧情',
    en: 'CHRONICLE',
    entries: [
      {
        name: '赤潮战争',
        en: 'PROLOGUE',
        tag: '序章',
        art: cover(new URL('../assets/scenery/assault.webp', import.meta.url).href, '#3a2418', '序'),
        text: prologue,
        more: () => [
          heading('阵营'),
          ...factions.map(f => {
            const row = document.createElement('div')
            row.className = 'faction'
            row.innerHTML = `<b>${f.name}<small>${f.en}</small></b><p>${f.text}</p>`
            return row
          }),
        ],
      },
      ...chapters.map(
        (ch): Entry => ({
          name: ch.title,
          en: `${stageLabel(ch.stage)} · ${ch.en}`,
          tag: stageName(ch.stage) + ' · ' + ch.name + (ch.ready ? '' : ' · 未开放'),
          art: cover(ch.backdrop, ch.tint, String(ch.stage).padStart(2, '0')),
          stats: [['区域', ch.area], ['目标', ch.goal], ['首领', ch.boss]],
          text: ch.synopsis,
          more: () => [heading('作战简报'), transcript(ch.lines)],
        }),
      ),
      {
        name: '最终黎明之后',
        en: 'EPILOGUE',
        tag: '尾声',
        art: cover(undefined, '#3a3020', '终'),
        text: '七个战区之后，破晓小队终于迎来了战争的终点。',
        more: () => [transcript(epilogue)],
      },
    ],
  },
]

let section = 0
let current = 0
let built = false

function detail(entry: Entry) {
  const box = el('codex-detail')
  box.classList.toggle('locked', !!entry.locked)
  const head = document.createElement('header')
  head.innerHTML = `<small>${entry.tag}</small><h3>${entry.name}</h3><em>${entry.en}</em>`
  const body: HTMLElement[] = [entry.art(), head]
  if (entry.stats) {
    const stats = document.createElement('dl')
    stats.innerHTML = entry.stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    body.push(stats)
  }
  const text = document.createElement('p')
  text.className = 'lead'
  text.textContent = entry.locked ? entry.text + ' 详细情报将在关卡开放后解锁。' : entry.text
  body.push(text)
  if (entry.tips) {
    const tips = document.createElement('ul')
    tips.innerHTML = entry.tips.map(t => `<li>${t}</li>`).join('')
    body.push(tips)
  }
  if (entry.more) body.push(...entry.more())
  box.replaceChildren(...body)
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
      card.append(entry.art())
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
      button.innerHTML = `<b>${s.name}</b><small>${s.en}</small>`
      button.onclick = () => tab(i)
      return button
    }),
  )
}

export function openCodex() {
  if (!built) build()
  el('codex').hidden = false
  el('codex').classList.remove('enter')
  void el('codex').offsetWidth
  el('codex').classList.add('enter')
  tab(section, false)
  pick(current, false)
}
export function closeCodex() {
  el('codex').hidden = true
}
// 方向键：左右切换分类，上下切换条目。
export function browse(code: string) {
  if (code === 'ArrowLeft') tab(section - 1)
  if (code === 'ArrowRight') tab(section + 1)
  if (code === 'ArrowUp') pick(current - 1)
  if (code === 'ArrowDown') pick(current + 1)
}
