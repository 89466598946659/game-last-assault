import { H, W, groundY, maxLives, pickupPoints } from '../game/constants'
import {
  GuardKind,
  beastSpec,
  bossHp,
  bossGun,
  bossGunLife,
  bossPoints,
  climberSpec,
  crawlerSpec,
  droneSpec,
  eagleSpec,
  bunker,
  bunkerSpec,
  flamerSpec,
  guardSpec,
  gulperSpec,
  huskSpec,
  infectedSpec,
  larvaSpec,
  maxReinforcements,
  phageSpec,
  sacLife,
  spikeWallSpec,
  spitterSpec,
  splitterSpec,
  stalkerSpec,
  turretSpec,
  wardenSpec,
} from '../game/units'
import { SOLID } from '../game/layout'
import { Gun, Supply, baseBulletSpeed, boostedBulletSpeed, spread, weapons } from '../game/weapons'
import { muzzle, soldier, type Pose } from '../render/actors'
import type { Pen } from '../render/art'
import { playerShots } from '../render/draw'
import { drawBunker, drawDrone, drawFort, drawTurret } from '../render/machines'
import { drawBarrel, drawPlatform, drawSupply, drawTransport } from '../render/props'
import { teamColors } from '../render/theme'
import { isPlayable } from '../stages'
import { drawEagle, drawOwl } from '../stages/canyon/art'
import { drawStalker } from '../stages/jungle/art'
import { jungleLayout, stalkers } from '../stages/jungle/layout'
import { drawCrawler, drawFlamer, drawSpikeWall, grinder } from '../stages/mill/art'
import { eagleGates, outposts, patrols as canyonPatrols, turretPosts } from '../stages/canyon/layout'
import { crawlerStarts, flamers, millLayout, spikeWalls } from '../stages/mill/layout'
import { drawClimber, drawColossus, drawSpitter } from '../stages/city/art'
import { colossus, colossusPose } from '../stages/city/colossus'
import { cityLayout, climbers, hordeLimit, hordes, spitters } from '../stages/city/layout'
import { corePlatform, drawCage, drawGulper, drawHusk, drawPhage, drawVisage } from '../stages/core/art'
import { eyeLife, newCage } from '../stages/core/cage'
import { cageX, gulpers, husks, phages } from '../stages/core/layout'
import { Pulse } from '../stages/core/pulse'
import { drawLarva, drawNest, drawSplitter, drawTentacle, drawWarden } from '../stages/lab/art'
import { floorY, nestWidth, nestX, sacSpots } from '../stages/lab/brood'
import { bunkers as labBunkers, drones as labDrones, waves as liftWaves, splitters, turrets as labTurrets, vats, wardens } from '../stages/lab/layout'
import { drawBeast, drawMammoth } from '../stages/tundra/art'
import { blizzard, mounds, tundraLayout } from '../stages/tundra/layout'
import { mammoth } from '../stages/tundra/mammoth'
import {
  chapters,
  characters,
  epilogue,
  factions,
  prologue,
  stageLabel,
  stageName,
  stageNumber,
  type Line,
  type Speaker,
} from '../story'
import { avatar } from './portraits'

// 作战图谱的条目：武器、敌军、首领、物资、人物和完整剧情。数值栏直接取自战斗常量，不在这里重复填写。
export type Entry = {
  name: string
  en: string
  tag: string
  art: () => HTMLElement
  // 第三项为 0 到 1 的比例，画成横条，方便同类之间比较。
  stats?: [label: string, value: string, share?: number][]
  text: string
  tips?: string[]
  // 详情主视觉的背景图。剧情直接展示它，其余条目站在它前面，缺省时取所属关卡的背景，没有所属关卡的取第一关。
  backdrop?: string
  // 详情里的站位：room 本身是一整间房，铺满右侧；wall 靠右墙而立，贴住画面右缘。缺省时居中。
  stand?: 'room' | 'wall'
  // 尚未开放的条目，tag 显示锁定原因。
  locked?: boolean
  more?: () => HTMLElement[]
}
// advice 为打法提示的小标题。
type Section = { key: string; name: string; advice?: string; entries: Entry[] }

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
  frame.style.setProperty('--h', String(h))
  frame.append(canvas)
  return frame
}

// 靠右墙而立的首领只画到画面边界，右侧渐隐，不留直切的边。edge 为画面边界的横坐标。
function fadeRight(c: Pen, edge: number, width: number) {
  c.setTransform(c.getTransform().a, 0, 0, c.getTransform().d, 0, 0)
  const fade = c.createLinearGradient(edge - width, 0, edge, 0)
  fade.addColorStop(0, '#000')
  fade.addColorStop(0.6, '#0009')
  fade.addColorStop(1, '#0000')
  c.globalCompositeOperation = 'destination-in'
  c.fillStyle = fade
  c.fillRect(0, 0, 1000, 1000)
}

const shots = playerShots(teamColors.hero.shot)
// 主角站立开火，按各武器的弹道画出几发子弹。只示意弹形与扇面，不画拖尾。
function firing(gun: Gun | typeof Supply.rapid) {
  return () =>
    scene(150, 64, c => {
      const pose: Pose = { time: 0, kick: 1 }
      soldier(c, 18, 58, 1, 0, pose)
      const m = muzzle(18, 58, 1, 0, pose)
      const dot = (image: HTMLCanvasElement, d: number, angle = 0) =>
        c.drawImage(image, m.x + d * Math.cos(angle) - 8, m.y + d * Math.sin(angle) - 8, 16, 16)
      if (gun === Gun.rifle) for (const d of [22, 50, 78, 106]) dot(shots.B, d)
      if (gun === Supply.rapid) for (const d of [22, 56, 90, 124]) dot(shots.B, d)
      if (gun === Gun.machine) for (const d of [20, 38, 56, 74, 92, 110]) dot(shots.M, d)
      if (gun === Gun.spread) for (const a of spread) for (const d of [26, 50, 74]) dot(shots.S, d, a)
      if (gun === Gun.laser)
        for (const d of [64, 124]) c.drawImage(shots.L, m.x + d - 42, m.y - 5, 42, 10)
    })
}
const enemy = (kind: GuardKind, extra: Partial<Pose> = {}) => () =>
  scene(56, 50, c => soldier(c, 30, 46, -1, 0, { kind, time: 0, ...extra }))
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

// 数值的显示格式。
const secs = (n: number, digits?: number) => `${digits === undefined ? n : n.toFixed(digits)} 秒`
const every = (n: number) => `每 ${n} 秒`
const speed = String(baseBulletSpeed)
// 武器和首领的数值横条，以同类最高值为满格。
const harm = (gun: Gun): [string, string, number] => ['单发伤害', String(weapons[gun].damage), weapons[gun].damage / weapons.L.damage]
const pace = (gun: Gun): [string, string, number] => ['射速', `${secs(weapons[gun].interval)}一发`, weapons.M.interval / weapons[gun].interval]
const flight: [string, string, number] = ['弹速', speed, baseBulletSpeed / boostedBulletSpeed]
const vitality = (hp: { solo: number; duo: number }): [string, string, number][] => [
  ['单人血量', String(hp.solo), hp.solo / bossHp.eve.duo],
  ['双人血量', String(hp.duo), hp.duo / bossHp.eve.duo],
]
// 第一关的布防数量。
const { patrols, rooftop = [], drops, flights = [] } = jungleLayout
const outpost = {
  patrols: patrols.filter(([, , post]) => !post).length,
  marksmen: patrols.filter(([, , post]) => post).length,
  rooftop: rooftop.length,
  crates: drops.filter(([, , gun]) => gun !== Supply.medkit).length,
  ammoFlights: flights.filter(f => f.gun !== Supply.medkit).length,
  medFlights: flights.filter(f => f.gun === Supply.medkit).length,
}

// 武器和我方人物用首页的丛林河岸作背景。
const frontier = new URL('../../assets/scenery/assault.webp', import.meta.url).href
const homeward = new URL('../../assets/scenery/epilogue.webp', import.meta.url).href

export const sections: Section[] = [
  {
    key: 'weapons',
    name: '武器',
    advice: '用法',
    entries: [
      {
        name: '突击步枪',
        en: 'B · ASSAULT RIFLE',
        tag: '初始武器',
        art: firing(Gun.rifle),
        backdrop: frontier,
        stats: [harm('B'), pace('B'), flight, ['弹丸', '小号圆弹']],
        text: '破晓小队的制式步枪。按住射击键自动连发，八个方向都能瞄准。阵亡复活后会恢复为这把枪。',
        tips: ['斜上、斜下的弹道与水平线夹角 40°，适合打高台守卫和无人机。', '地面按住下可以趴射，空中按下可以俯射。'],
      },
      {
        name: '速射机枪',
        en: 'M · MACHINE GUN',
        tag: '武器箱 M',
        art: firing(Gun.machine),
        backdrop: frontier,
        stats: [harm('M'), pace('M'), flight, ['弹丸', '大号圆弹']],
        text: '射速最快的武器，大号弹丸的伤害是步枪的两倍。按住不放就是一道火线，正面压制和打堡垒核心都很可靠。',
        tips: ['拾取 R 后连发间隔延长到 0.10 秒，弹速提高到 360。'],
      },
      {
        name: '散射枪',
        en: 'S · SPREAD GUN',
        tag: '武器箱 S',
        art: firing(Gun.spread),
        backdrop: frontier,
        stats: [harm('S'), ['点射', `${spread.length} 发扇面`], ['按住', `${every(weapons.S.interval)} 3 发`], flight],
        text: '点射一次打出 6 发大角度扇面，上下两路敌人都能照顾到。按住后收束成 3 发窄扇面，两轮之间交替补射 1 发或 2 发，补射正好穿过主弹道的空隙。',
        tips: ['贴近目标时多发同时命中，爆发伤害最高。'],
      },
      {
        name: '激光枪',
        en: 'L · LASER',
        tag: '武器箱 L',
        art: firing(Gun.laser),
        backdrop: frontier,
        stats: [harm('L'), ['特性', '贯穿守卫'], ['射击', '点按发射'], flight],
        text: '发射一道能贯穿守卫的光束，单发伤害最高。按住不会连射：每次点按都会撤掉自己的上一束激光，从当前枪口沿新方向重新发射，不影响队友。',
        tips: ['固定炮台只要 2 发激光。点得越快，输出越高。'],
      },
      {
        name: '高速弹',
        en: 'R · RAPID ROUNDS',
        tag: '强化 R',
        art: firing(Supply.rapid),
        backdrop: frontier,
        stats: [['弹速', `${speed} → ${boostedBulletSpeed}`, 1], ['B 连发', secs(weapons.B.boostedInterval, 2)], ['M 连发', secs(weapons.M.boostedInterval, 2)], ['S 每轮', secs(weapons.S.boostedInterval, 2)]],
        text: '不是新武器，而是给当前武器换装的高速弹药。子弹飞得更快、更早命中，连发间隔略微延长。换枪时保留，重复拾取不叠加，阵亡后失效。',
      },
    ],
  },
  {
    key: 'enemies',
    name: '敌军',
    advice: '打法',
    entries: [
      {
        name: '巡逻兵',
        en: 'PATROL',
        tag: '黑蝎步兵',
        art: enemy(GuardKind.patrol),
        stats: [['耐久', '一枪击倒'], ['分值', String(guardSpec.points)], ['第一关', `${outpost.patrols} 名`], ['第三关', `${canyonPatrols.length} 名`], ['第四关', `${cityLayout.patrols.filter(([, , post]) => !post).length} 名`]],
        text: '黑蝎军团最常见的步兵，在固定区域来回巡逻，行走时面朝前进方向。一旦停下转身对准你，就是要开火了。碰到他们的身体同样会损失一条命。',
        tips: ['敌弹是带深色描边的红色圆点，比你的子弹慢，看准了可以跳过去。'],
      },
      {
        name: '突击增援兵',
        en: 'RUNNER',
        tag: '黑蝎步兵',
        art: enemy(GuardKind.runner, { step: 4 }),
        stats: [['耐久', '一枪击倒'], ['分值', String(guardSpec.points)], ['同屏', `最多 ${maxReinforcements} 名`]],
        text: '开局约 4 秒后开始从屏幕边缘冲进战场。推进时从前方来，停下时改为左右交替包抄，途中最多停下射击一次。进入堡垒战后增援撤离。在瀑布峡谷，他们会从两侧崖壁跃上岩台，沿石阶一路往下追。',
        tips: ['屏幕边缘闪烁的箭头提示来袭方向，提前转身或起跳。'],
      },
      {
        name: '蹲射兵',
        en: 'MARKSMAN',
        tag: '黑蝎步兵',
        art: enemy(GuardKind.kneel),
        stats: [['耐久', '一枪击倒'], ['分值', String(guardSpec.points)], ['第一关', `高台 ${outpost.marksmen} 名 · 堡垒 ${outpost.rooftop} 名`], ['第三关', `${outposts.length} 名`], ['第四关', `${cityLayout.patrols.filter(([, , post]) => post).length} 名`]],
        text: '单膝跪地守在高台和堡垒顶部，会根据你的位置切换平射与俯射。堡垒顶上的两名交替开火。',
        tips: ['用斜上射击把他们逐个打下来。'],
      },
      {
        name: '侦察无人机',
        en: 'DRONE',
        tag: '黑蝎机械',
        art: () => scene(56, 34, c => drawDrone(c, { x: 28, y: 18, hit: 0, wait: 1 }, 0.1)),
        stats: [['生命', String(droneSpec.life)], ['分值', String(droneSpec.points)], ['开火', every(droneSpec.reload)], ['第一关', `${jungleLayout.drones.length} 架`], ['第六关', `${labDrones.length + liftWaves.filter(([, kind]) => kind === 'drone').length} 架`]],
        text: '在空中画着 8 字巡航。开火前机腹亮起红灯，随后朝你所在的方向射出一发子弹。',
        tips: ['斜射或起跳射击都能打到。步枪 4 发、机枪 2 发击落，散射至少 2 枪，激光 1 枪。'],
      },
      {
        name: '履带巡检机',
        en: 'CRAWLER',
        tag: '第二关 · 黑蝎机械',
        art: () => scene(46, 30, c => drawCrawler(c, 23, 26, 0, 0)),
        stats: [['生命', String(crawlerSpec.life)], ['分值', String(crawlerSpec.points)], ['第二关', `${crawlerStarts.length} 台`]],
        text: '被改装成冲撞武器的低矮巡检机。红灯闪烁后沿生产线向左冲刺，撞上台阶就会报废。',
        tips: ['站射会越过机身。趴下用步枪打三发，或跳过它。'],
      },
      {
        name: '尖刺墙',
        en: 'SPIKE WALL',
        tag: '第二关 · 工厂路障',
        art: () => scene(74, 62, c => [20, 52].forEach(x => drawSpikeWall(c, { x, y: 60, rows: 2, life: spikeWallSpec.life, hit: 0, fallen: 0 }))),
        stats: [['生命', String(spikeWallSpec.life)], ['分值', String(spikeWallSpec.points)], ['第二关', `${spikeWalls.length} 面`]],
        text: '黑蝎用报废的冲压机钢块焊成的路障，四面都是钢刺，碰到就会丧命。有的单独立着，有的两三面连成一排。',
        tips: ['跳不过去，站远一点开火打碎。步枪要打 10 发。', '附近有油桶时，一枪引爆能把墙一起炸碎。'],
      },
      {
        name: '固定炮台',
        en: 'TURRET',
        tag: '黑蝎机械',
        art: () => scene(56, 40, c => drawTurret(c, { x: 30, y: 38, angle: Math.PI * 1.08, recoil: 0, hit: 0, wait: 2 })),
        stats: [['生命', String(turretSpec.life)], ['分值', String(turretSpec.points)], ['开火', `${every(turretSpec.reload)} · 单发`], ['第一关', `${jungleLayout.turrets.length} 座`], ['第三关', `${turretPosts.length} 座`], ['第四关', `${cityLayout.turrets.length} 座`], ['第五关', `${tundraLayout.turrets.length} 座`], ['第六关', `${labTurrets.length} 座`]],
        text: '炮管持续转向瞄准你。炮口红灯亮起时方向锁定，0.6 秒后发射一发炮弹。',
        tips: ['步枪 6 发或激光 2 发即可摧毁。看到红灯就换位置。', '炮台挡路，人穿不过去。可以跳过去，也可以踩在它顶上。'],
      },
      {
        name: '地堡炮',
        en: 'BUNKER GUN',
        tag: '黑蝎机械',
        art: () => scene(56, 40, c => drawBunker(c, { ...bunker(28, -6), open: 1, angle: -Math.PI * 0.72, wait: 2 })),
        stats: [['生命', String(bunkerSpec.life)], ['分值', String(bunkerSpec.points)], ['开火', `${every(bunkerSpec.reload)} · 单发`], ['第一关', `${jungleLayout.bunkers!.length} 座`], ['第二关', `${millLayout.bunkers!.length} 座`], ['第五关', `${tundraLayout.bunkers!.length} 座`], ['第六关', `${labBunkers.length} 座`]],
        text: '嵌在地面下方的暗炮。有人走近时闸门升起，从脚下向上开火。炮口红灯亮起时方向锁定，0.6 秒后发射。',
        tips: ['在地面平射和趴射都打不到。边跑边按下斜射，或跳到它正上方往下打。', '闸门合着时子弹无效。不想纠缠就直接跑过去。'],
      },
      {
        name: '潜伏兵',
        en: 'STALKER',
        tag: '第一关 · 黑蝎步兵',
        art: () => scene(60, 50, c => drawStalker(c, { x: 30, y: 46, state: 'run', face: 1, travel: 0, hit: 0 })),
        stats: [['生命', String(stalkerSpec.life)], ['分值', String(stalkerSpec.points)], ['草动', `${stalkerSpec.rustle} 秒`], ['第一关', `${stalkers.length} 名`]],
        text: '披着伪装网趴在高草里的刀手，不开枪。有人走近时草丛先抖动，随后持刀跃出，落地后追着人跑。',
        tips: ['趴下射击可以提前打中草里的人，站着平射会从他头顶飞过。', '你也可以趴进高草，只要不开枪，步兵就不会向你开火。'],
      },
      {
        name: '喷火兵',
        en: 'FLAMER',
        tag: '第二关 · 黑蝎重装兵',
        art: () => scene(74, 50, c => drawFlamer(c, { x: 26, y: 46, face: 1, state: 'light', wait: 0.1, hit: 0, travel: 0 }, 0)),
        stats: [['生命', String(flamerSpec.life)], ['分值', String(flamerSpec.points)], ['点火', `${flamerSpec.light} 秒`], ['第二关', `${flamers.length} 名`]],
        text: '背着两只燃料罐的重装兵，慢步逼近，点燃火种后喷出一段短火舌。从点火到喷完歇气的这段时间，他不会转身。',
        tips: ['火舌在腰部高度，趴下或退开都能躲。', '跳到他身后，一枪打爆燃料罐，还能炸到旁边的敌人。'],
      },
      {
        name: '崖鹰',
        en: 'CLIFF EAGLE',
        tag: '第三关 · 野生猛禽',
        art: () => scene(74, 50, c => drawEagle(c, { x: 37, y: 28, face: 1, state: 'enter', age: 0.1, hit: 0, vx: 0, vy: 0 })),
        stats: [['生命', String(eagleSpec.life)], ['分值', String(eagleSpec.points)], ['悬停', `${eagleSpec.poise} 秒`], ['第三关', `${eagleGates.length} 只`]],
        text: '被枪声惊起的峡谷猛禽。鸣叫一声后从侧面飞入，在斜上方收翅悬停，随即俯冲扑人。扑空后会从另一侧再来一次，然后飞走。',
        tips: ['悬停时最好打。来不及开枪，就顺着它俯冲的方向跑开。'],
      },
      {
        name: '感染市民',
        en: 'INFECTED',
        tag: '第四关 · 原种感染者',
        art: () =>
          scene(84, 50, c => {
            soldier(c, 24, 46, 1, 0, { kind: GuardKind.infected, time: 0, step: 0 })
            soldier(c, 60, 46, 1, 0, { kind: GuardKind.infected, time: 0, step: 5, look: 1 })
          }),
        stats: [['耐久', '一枪击倒'], ['分值', String(infectedSpec.points)], ['尸潮', `${hordes.length} 波`], ['同屏', `最多 ${hordeLimit} 名`]],
        text: '被原种寄生的新塔城市民。他们不开枪，成群逼近，靠近后压低身体停顿片刻，随即前扑。碰到就会损失一条命。医院街区一带还有跑得更快的个体。',
        tips: ['停顿的瞬间最好打。来不及开枪就起跳，等他扑空。', '把他们引到油桶旁或正在坍塌的楼板下。'],
      },
      {
        name: '喷吐者',
        en: 'SPITTER',
        tag: '第四关 · 变异体',
        art: () => scene(60, 50, c => drawSpitter(c, { x: 28, y: 46, face: 1, wait: 0.1, kick: 0, hit: 0 }, 0)),
        stats: [['生命', String(spitterSpec.life)], ['分值', String(spitterSpec.points)], ['喷吐', every(spitterSpec.reload)], ['第四关', `${spitters.length} 只`]],
        text: '臃肿得无法移动的变异体。喉囊鼓起发亮后，朝你所在的位置吐出一团抛物线酸液。',
        tips: ['看到喉囊发亮就离开原地。酸液可以在空中打碎。'],
      },
      {
        name: '攀附者',
        en: 'CLINGER',
        tag: '第四关 · 变异体',
        art: () => scene(50, 50, c => drawClimber(c, { x: 25, y: 6, state: 'hang', face: 1, travel: 0, hit: 0, wait: 1 }, 0)),
        stats: [['生命', String(climberSpec.life)], ['分值', String(climberSpec.points)], ['第四关', `${climbers.length} 只`]],
        text: '倒挂在高处钢架下的变异体。有人经过时先抖落灰尘，随后扑下，落地后贴着地面追击。',
        tips: ['提前用斜上射击打下来。落地后趴射或跳过它。'],
      },
      {
        name: '雪地兵',
        en: 'SNOW TROOPER',
        tag: '第五关 · 黑蝎步兵',
        art: () =>
          scene(84, 50, c => {
            soldier(c, 28, 46, -1, 0, { kind: GuardKind.patrol, time: 0, look: 1 })
            soldier(c, 64, 46, -1, 0, { kind: GuardKind.kneel, time: 0, look: 1 })
          }),
        stats: [['耐久', '一枪击倒'], ['分值', String(guardSpec.points)], ['巡逻', `${tundraLayout.patrols.filter(([, , post]) => !post).length} 名`], ['蹲射', `${tundraLayout.patrols.filter(([, , post]) => post).length} 名`]],
        text: '换上灰白冬装的黑蝎残部，守着永冬基地的外围。巡逻、蹲射和增援的打法与其他战区相同，只是在雪地里不那么显眼。',
        tips: [`暴雪刮起后视野只剩身边一圈，圈外的敌人同样看不见你，不会开火。每次持续约 ${blizzard.blow} 秒。`],
      },
      {
        name: '冰原兽',
        en: 'FROST STALKER',
        tag: '第五关 · 变异体',
        art: () => scene(74, 50, c => drawBeast(c, { x: 38, y: 46, face: -1, state: 'dash', travel: 0, hit: 0 })),
        stats: [['生命', String(beastSpec.life)], ['分值', String(beastSpec.points)], ['第五关', `${mounds.length} 只`]],
        text: '被原种寄生的雪原猛兽，埋伏在雪堆里。雪堆隆起后跃出，落地伏低片刻，随即四足冲刺。有的会等你走过去，再从身后钻出来。',
        tips: ['雪堆开始抖动就退开。', '伏低后马上起跳，等它冲过头刹停时再开枪。'],
      },
      {
        name: '盾卫',
        en: 'WARDEN',
        tag: '第六关 · 创世纪安保',
        art: () =>
          scene(56, 50, c =>
            drawWarden(c, { x: 24, y: 46, vy: 0, travel: 0, face: 1, life: wardenSpec.life, hit: 0, wait: 1, lower: 0, turn: 0, kick: 0, moving: false }, 0)),
        stats: [['生命', String(wardenSpec.life)], ['分值', String(wardenSpec.points)], ['开火', every(wardenSpec.reload)], ['第六关', `${wardens.length} 名起`]],
        text: '实验室的重装安保。举着防弹盾牌缓步逼近，正面的子弹全部弹开，只在开枪时放低盾牌片刻。',
        tips: ['等他放低盾牌再打，或者跳到他身后，他转身很慢。', '从上方或下方以较陡的角度射击能绕过盾牌，激光可以直接穿透。'],
      },
      {
        name: '寄生幼体',
        en: 'LARVA',
        tag: '第六关 · 变异体',
        art: () => scene(50, 26, c => drawLarva(c, { x: 24, y: 22, vy: 0, face: 1, travel: 0, coil: 0, leap: false })),
        stats: [['耐久', '一枪击倒'], ['分值', String(larvaSpec.points)], ['培养舱', `${vats.length} 座`]],
        text: '养在培养舱里的原种幼体。有人靠近时舱体抖动开裂，随即破舱而出，贴着地面快速爬行，近身后弓起身体扑向面门。寄生母体也会不断孵出它们。',
        tips: ['身体很低，趴下射击最稳。', '培养舱没破之前就可以打碎，里面的幼体会一起死掉。'],
      },
      {
        name: '裂殖体',
        en: 'SPLITTER',
        tag: '第六关 · 变异体',
        art: () => scene(74, 40, c => drawSplitter(c, { x: 36, y: 36, vy: 0, face: 1, travel: 0, hit: 0, small: false, wait: 1 }, 0)),
        stats: [['生命', `${splitterSpec.life} · 分裂后各 ${splitterSpec.smallLife}`], ['分值', `${splitterSpec.points} · 小型 ${splitterSpec.smallPoints}`], ['第六关', `${splitters.length} 只起`]],
        text: '半透明的黏液团，缓慢爬向目标。被打散后分裂成两只会跳的小型个体。',
        tips: ['隔开一段距离再打，给分裂后的两只留出反应时间。', '用激光完成最后一击，它就来不及分裂。'],
      },
      {
        name: '白噬体',
        en: 'PHAGE',
        tag: '第七关 · 变异体',
        art: () => scene(56, 50, c => drawPhage(c, { x: 28, y: 25, vx: 0, vy: 0, face: -1, life: phageSpec.life, hit: 0, birth: 0 }, new Pulse(), 0)),
        stats: [['生命', String(phageSpec.life)], ['分值', String(phageSpec.points)], ['第七关', `${phages.length} 只`]],
        text: '巢穴的免疫细胞，把闯入者当成病菌清除。平时漂在半空不动，每次心跳朝人猛窜一段，然后停下。',
        tips: ['两次心跳之间不会移动，趁这时集中射击。', '身体收紧就是要扑过来，横向让开即可。'],
      },
      {
        name: '壁中兵',
        en: 'HUSK',
        tag: '第七关 · 黑蝎残兵',
        art: () => scene(60, 50, c => drawHusk(c, { x: 32, y: 28, face: -1, out: 1, up: true, kick: 0 }, new Pulse())),
        stats: [['耐久', '一枪击倒'], ['分值', String(huskSpec.points)], ['第七关', `${husks.length} 名`]],
        text: '被肉壁吞没的黑蝎士兵，只剩开枪的本能。心跳时探出上半身，下一次心跳开一枪，随后缩回茧里。',
        tips: ['缩在茧里时子弹打不到。', '探出后有整整一拍才会开枪，看到就打。'],
      },
      {
        name: '噬口',
        en: 'GULPER',
        tag: '第七关 · 变异体',
        art: () => scene(56, 44, c => drawGulper(c, { x: 28, y: -6, life: 1, out: 1, up: true, wait: 0, kick: 0, hit: 0 }, new Pulse())),
        stats: [['生命', String(gulperSpec.life)], ['分值', String(gulperSpec.points)], ['吐出', '白噬体 1 只'], ['第七关', `${gulpers.length} 只`]],
        text: '长在脚下肉壁里的一张嘴。有人走近就立刻张开，朝上吐出一只白噬体，敞口片刻后闭上。那只白噬体死后，过一会儿会再吐一只。',
        tips: ['闭着时打不到。张开后边跑边斜下射，或跳起往正下方打。', '喉底发亮就是要吐了，别站在它正上方。只打白噬体会吐个没完，先打掉噬口。'],
      },
    ],
  },
  {
    key: 'bosses',
    name: '首领',
    advice: '打法',
    entries: [
      {
        name: '铁砧',
        en: 'IRON ANVIL',
        tag: '第一关 · 装甲堡垒',
        art: () =>
          scene(120, 184, c => drawFort(c, 0, 182, { cannonFlash: 0, finale: 0, flash: 0, bossWait: 1, volley: 0 }), 4),
        stats: [...vitality(bossHp.fort), ['分值', String(bossPoints)], ['弱点', '中央红色核心'], ['炮口', `2 门 · 各 ${bossGunLife.fort.solo} / ${bossGunLife.fort.duo} 点`], ['护卫', `顶部蹲射兵 ${outpost.rooftop} 名`]],
        text: '封锁河谷三桥的装甲堡垒。上下两门炮交替开火，炮口红光就是攻击预告。外壳免疫所有武器，包括激光，只有命中中央红色核心才会扣血。上下炮口可以单独击毁，毁掉后不再开火。第二阶段下炮改为双发，最后阶段双炮会同时亮灯并齐射。',
        tips: ['堡垒前最后一块平台与核心等高，站在上面平射就能打中核心。', '站在地面平射可以打掉下炮，上炮从左侧较高的钢架上平射。炮口全毁后再专心打核心。', '顶部守卫用斜上射击清掉。'],
      },
      {
        name: '绞肉机',
        en: 'THE GRINDER',
        tag: '第二关 · 巨型机械臂',
        stand: 'wall',
        art: () => scene(250, 220, c => {
          c.translate(130, 2)
          grinder(c, 0, { armX: -69, armFrom: -69, armAge: 0.96, flash: 0, finale: 0, guns: [bossGun(), bossGun()] })
          fadeRight(c, 250, 60)
        }, 4),
        stats: [...vitality(bossHp.grinder), ['通关奖励', String(bossPoints)], ['弱点', '机座红色核心'], ['炮口', `2 门 · 各 ${bossGunLife.grinder.solo} / ${bossGunLife.grinder.duo} 点`]],
        text: '北岭钢铁厂的装配机械臂。警示灯照亮落点后重砸，冲击波沿地面向两侧扩散。第二阶段会重新锁定再砸一次。最后阶段，第一锤会沿地面横推。机座左侧上下两门炮与重锤交替进攻，炮口亮红灯后开火；第二阶段上炮改打扇面、下炮改为三连射，最后阶段每隔一轮双炮齐射。两门炮都可以击毁。炉顶冒烟发亮后会抛出炉渣，落地后烧成一滩火，阶段越靠后抛得越多。脚下的传送带一直把人往炉子方向带，越往后越快。',
        tips: ['灯光照亮的地面就是落点，地面导轨灯依次亮起的方向就是横推方向。往反方向撤，再跳过冲击波。', '先打掉双炮再专心打核心会轻松很多，但双炮全毁后重锤会加快。'],
      },
      {
        name: '夜枭',
        en: 'NIGHT OWL',
        tag: '第三关 · 武装飞行器',
        art: () => scene(190, 78, c => drawOwl(c, 95, 50, 0, 1, 0)),
        stats: [...vitality(bossHp.owl), ['通关奖励', String(bossPoints)], ['炮口', `2 门 · 各 ${bossGunLife.owl.solo} / ${bossGunLife.owl.duo} 点`], ['弱点', '机腹红色核心']],
        text: '鹰巢机场的跑道被封锁后，黑蝎将最后一批低温罐装上了这架垂直起降的护航机。双炮亮灯后开火。左发动机起火后会隔轮锁定落点齐射，双侧起火后每轮都锁定。机身能挡下所有子弹，只有命中机腹红色核心才会扣血，而护盖平时合着，只在引擎聚火喷出火圈、随后散热时打开。火圈朝正下方落下，余火还会烧一会儿；最后阶段连喷两圈。两侧炮口可以分别击毁，毁掉后不再开火。第二阶段起有两架无人机护航，全部击落后隔一阵会再来。',
        tips: ['机腹聚起火光时护盖就开了。跑到机身侧面，用斜上射击打核心，既躲开火圈又不错过机会。', '护盖合着时先拆炮口、清无人机。双炮全毁后火圈更频繁，但护盖每次多开 0.5 秒。炮口亮灯、警报响起后立即横移，避开扇形齐射。'],
      },
      {
        name: '巨像',
        en: 'COLOSSUS',
        tag: '第四关 · 变异巨人',
        art: () =>
          scene(150, 170, c => {
            c.translate(75, 164 - groundY)
            const giant = { ...colossus(0), dir: 1 }
            drawColossus(c, colossusPose(giant, 0), { guns: [bossGun(), bossGun()], flash: 0, time: 0 })
          }, 5),
        stats: [...vitality(bossHp.colossus), ['通关奖励', String(bossPoints)], ['双臂', `2 条 · 各 ${bossGunLife.colossus.solo} / ${bossGunLife.colossus.duo} 点`], ['弱点', '胸口红色核心']],
        text: '堵在新塔城医院门口的变异巨人，残破的身躯上还挂着军服碎片。它在整条街上来回走动，踩踏、投掷汽车、砸地。第二阶段加入横扫，还会锁定你的位置跃起重砸。末阶段动作更快，并引来零星感染者。身体能挡下所有子弹，只有命中胸口核心才会扣血。',
        tips: ['碰到身体就会受伤，保持距离。被逼到墙边时它会跃起重砸，趁它腾空从脚下冲过去。招式没有红区提示，看动作判断：举起双臂是砸地，下蹲是跃砸，单手抬起是投车。', '横扫时趴下，砸地后跳过冲击波。', '打残手臂后，对应的投掷或横扫就不再出现。站在较高的钢架上平射，正好打中核心，但砸地、跃砸和投来的汽车也打得到这里，看到它起手就跳下去。'],
      },
      {
        name: '猛犸',
        en: 'MAMMOTH',
        tag: '第五关 · 重型战车',
        art: () =>
          scene(282, 128, c => {
            c.translate(20, 124 - groundY)
            drawMammoth(c, { ...mammoth(), x: 0, move: 'burst', age: 1 }, { guns: [bossGun(), bossGun()], flash: 0, time: 0 })
          }, 4),
        stats: [...vitality(bossHp.mammoth), ['通关奖励', String(bossPoints)], ['主炮、机枪', `各 ${bossGunLife.mammoth.solo} / ${bossGunLife.mammoth.duo} 点`], ['弱点', '车首红色核心']],
        text: '守在永冬基地闸门前的重型战车。第一阶段用主炮锁定落点，用机枪贴地扫射。第二阶段加入冲撞，停下时会震落冰锥，随后熄火约 2 秒。末阶段连撞两次，三发迫击炮弹先悬在高处，约 2 秒后落下，其间还会刮起暴雪。平时护盖遮住核心，只在开火和熄火时打开，打开后才会受伤。',
        tips: ['站在左侧钢架上平射，正好对准核心。冲撞也到不了这里，但主炮、机枪和迫击炮打得到。', '机枪扫射时趴下。主炮瞄准没有提示，炮管一转过来就换位置，来不及就在炮弹快到脚下时跳起。冰面上要提前刹车。', '看到炮弹悬在头顶，先离开它的正下方。', '主炮和机枪可以单独击毁，毁掉后不再使用。冲撞后熄火是最好的输出机会。'],
      },
      {
        name: '寄生母体',
        en: 'BROOD MOTHER',
        tag: '第六关 · 巨型母巢',
        stand: 'wall',
        art: () =>
          scene(250, 224, c => {
            c.translate(66 - nestX, 222 - floorY)
            const act = { move: 'rest', age: 0, lock: { x: nestX, y: floorY } } as const
            drawNest(c, {
              act, time: 0, phase: 0, phaseAge: 0, gape: 2.5, shift: 0, flash: 0, finale: 0,
              sacs: sacSpots.map(p => ({ ...p, life: sacLife, hit: 0, grow: 1, wait: 2 })),
            })
            for (const i of [1, 0]) drawTentacle(c, i, act, 0, 0)
            fadeRight(c, 66 + nestWidth, 64)
          }, 4),
        stats: [...vitality(bossHp.brood), ['通关奖励', String(bossPoints)], ['触手', `2 条 · 各 ${bossGunLife.brood.solo} / ${bossGunLife.brood.duo} 点`], ['卵囊', `3 枚 · 各 ${sacLife} 点`], ['弱点', '红色心脏']],
        text: '长满井底半面墙的巨型母巢，培养舱里的怪物都由它孕育。起初肋骨紧闭，三枚卵囊全部打破后才会张开 6 秒。第二阶段张开巨口，把人拖过去，心脏只在吸气时外露。末阶段心脏脱出胸腔四处游走。',
        tips: ['站在地面、矮钢架和高钢架上平射，正好各对准一枚卵囊。', '触手高高卷起是要抽打，等它锁定后再挪开；下触手贴地绷紧是要横扫，起跳或站上钢架。', '巨口吸气时一边往左退一边找机会转身射击，别靠近巨口。'],
      },
      {
        name: '伊芙',
        en: 'EVE',
        tag: '第七关 · 最终进化体',
        stand: 'room',
        art: () =>
          scene(W, H - 20, c => {
            const cage = { ...newCage(2, eyeLife.solo), beats: 1 }
            const pulse = Object.assign(new Pulse(), { since: 0.3, age: 0.8 })
            c.translate(-cageX, 0)
            c.fillStyle = '#150a14'
            c.fillRect(cageX, 0, W, H)
            const view = { cage, phase: 2, pulse, time: 0, gaze: 1, biting: false, shift: 0, flash: 0 }
            drawVisage(c, view)
            drawCage(c, view)
            corePlatform(c, { x: cageX, y: groundY, w: W, type: SOLID, timer: -1 }, { cam: cageX, springs: [], swells: [], pulse })
          }, 3),
        stats: [...vitality(bossHp.eve), ['通关奖励', String(bossPoints)], ['眼睛', `各 ${eyeLife.solo} / ${eyeLife.duo} 点`], ['弱点', '睁开的眼睛']],
        text: '原种与克莱恩博士融合后的最终进化体，整个房间就是她的身体。第一阶段左右肉壁随心跳合拢，把人夹死。第二阶段顶壁变成长满利齿的上颚，每四拍咬合一次，抬起时再吐出两只白噬体。末阶段四面同时收紧，博士的脸从肉壁里浮出，神经束在两壁之间放电。',
        tips: ['眼睛只在心跳后睁开片刻，闭着时打不伤。打瞎一只，那一侧的肉壁就会退开，左右两边都要照顾。', '站在地面、低台和高台上平射，正好各对准一只眼。', '咬合前站进牙缝。打瞎上颚的眼睛会崩掉一颗牙，多出一条活路。上颚抬起时牙床上有两处发亮，随后各吐出一只白噬体，扑得比通道里的快，要在下次咬合前打掉或躲开。', '神经束亮起约两秒后放电：贴地的一道跳过去，齐腰的两道趴下，竖着的往旁边让。'],
      },
    ],
  },
  {
    key: 'supplies',
    name: '物资',
    entries: [
      {
        name: '武器箱',
        en: 'WEAPON CASE',
        tag: '预置补给',
        art: () => scene(116, 28, c => (['S', 'M', 'L', 'R'] as const).forEach((g, i) => drawSupply(c, 16 + i * 28, 14, g))),
        stats: [['种类', 'S · M · L · R'], ['分值', String(pickupPoints)], ['第一关', `${outpost.crates} 个`]],
        text: '战场上预置的弹药箱会上下浮动，碰到就能拾取。印着哪个字母就换成哪种武器，R 则为当前武器换装高速弹。换枪保留到阵亡为止。',
      },
      {
        name: '鹈鹕空投',
        en: 'PELICAN AIRDROP',
        tag: '友军支援',
        art: () => scene(130, 62, c => drawTransport(c, 64, 50, 0.35, 'M')),
        stats: [['第一关', `弹药 ${outpost.ammoFlights} 次 · 医疗 ${outpost.medFlights} 次`], ['分值', String(pickupPoints)]],
        text: '友方双旋翼运输机「鹈鹕」会飞过战线，机腹下吊着补给箱。射中吊箱后，物资垂直落到最先碰到的平台、桥面、地面或水面上，落稳后保持静止。',
      },
      {
        name: '医疗包',
        en: 'MEDKIT',
        tag: '补命',
        art: () => scene(36, 28, c => drawSupply(c, 18, 14, 'H')),
        stats: [['效果', '命数 +1'], ['上限', `${maxLives} 条命`], ['分值', String(pickupPoints)]],
        text: '绿色医疗包能补回一条命。命数已满 30 条时只加分。第一关三座桥的上方各有一只。',
      },
      {
        name: '红色油桶',
        en: 'FUEL BARREL',
        tag: '战场设施',
        art: () => scene(36, 40, c => drawBarrel(c, 18, 38)),
        stats: [['效果', '爆炸清除附近守卫'], ['误伤', '不伤玩家'], ['第一关', `${jungleLayout.fuel.length} 个`]],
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
    entries: (['hero', 'partner', 'general', 'intel', 'voss', 'klein'] as const).map(who => {
      const c = characters[who]
      return {
        name: c.name,
        en: c.role,
        tag: who === 'hero' ? '1P' : who === 'partner' ? '2P' : who === 'voss' || who === 'klein' ? '敌方' : '友军',
        art: portrait(who),
        stats: c.code ? [['代号', c.code]] : undefined,
        // 两名反派站在自己的地盘上：军工厂和实验室。
        backdrop: who === 'voss' ? chapters[1].backdrop : who === 'klein' ? chapters[5].backdrop : frontier,
        text: c.bio,
      }
    }),
  },
  {
    key: 'story',
    name: '剧情',
    entries: [
      {
        name: '赤潮战争',
        en: 'PROLOGUE',
        tag: '序章',
        art: cover(frontier, '#3a2418', '序'),
        backdrop: frontier,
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
          tag: stageName(ch.stage) + ' · ' + ch.name + (isPlayable(ch.stage) ? '' : ' · 未开放'),
          art: cover(ch.backdrop, ch.tint, stageNumber(ch.stage)),
          backdrop: ch.backdrop,
          stats: [['区域', ch.area], ['目标', ch.goal], ['首领', ch.boss]],
          text: ch.synopsis,
          more: () => [heading('作战简报'), transcript(ch.lines)],
        }),
      ),
      {
        name: '最终黎明之后',
        en: 'EPILOGUE',
        tag: '尾声',
        art: cover(homeward, '#3a3020', '终'),
        backdrop: homeward,
        text: '七个战区之后，破晓小队终于迎来了战争的终点。',
        more: () => [transcript(epilogue)],
      },
    ],
  },
]
