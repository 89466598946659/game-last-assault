import { W, maxLives } from '../../src/game/constants'
import type { Platform } from '../../src/game/layout'
import type { Player } from '../../src/game/player'
import type { Run } from '../../src/game/run'
import { Gun } from '../../src/game/weapons'
import type { Input } from '../../src/input'
import { prepareStage } from '../../src/preload'
import { prepareActors } from '../../src/render/actors'
import { drawFrame } from '../../src/render/draw'
import { stages } from '../../src/stages'

// 用固定的随机数和自动操作跑完七关，把沿途状态与声音压成摘要，由 run.mjs 与基准对比。
// 重构共用规则后摘要应当一个不差；有意改变手感或关卡数据时才更新基准。
const dt = 1 / 60
// 每隔多少步记一次状态。
const every = 120
const frameEvery = 240
const routeSteps = 270 / dt
const bossSteps = 180 / dt

type Loose = Record<string, any>
export type Scenario = { name: string; marks: string[]; frames: string[]; result: string }

function generator(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function hash(text: string | Uint8ClampedArray, from = 0x811c9dc5) {
  let h = from
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ (typeof text === 'string' ? text.charCodeAt(i) : text[i]), 0x01000193)
  return h >>> 0
}
const short = (h: number) => h.toString(36)

// 只影响内部记账、不影响玩法的字段，重构时可以改名或搬家。
const bookkeeping = new Set(['hinted', 'announced', 'layout'])
function digest(run: Run) {
  return hash(
    JSON.stringify(run, (key, value) => {
      if (bookkeeping.has(key)) return undefined
      if (typeof value === 'number' && !Number.isFinite(value)) return String(value)
      if (value instanceof Map) return [...value.values()]
      if (value instanceof Set) return [...value]
      // 字段声明的先后不算差异。
      if (value && typeof value === 'object' && !Array.isArray(value))
        return Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]]))
      return value
    }),
  )
}

// 自动操作：大体向目标方向跑，随机跳、趴、瞄准，2P 时常停下，让镜头被拖住。
function pilot(random: () => number, lazy: boolean) {
  let until = 0
  let x = 0
  let y = 0
  let fire = true
  return (time: number, dir: number): Input => {
    if (time >= until) {
      until = time + 0.2 + random() * 0.7
      const roll = random()
      x = roll < (lazy ? 0.5 : 0.72) ? dir : roll < 0.82 ? -dir : 0
      const aim = random()
      y = aim < 0.62 ? 0 : aim < 0.8 ? -1 : 1
      fire = random() < 0.85
    }
    const jump = random() < 0.025
    return { x, y, jump, jumpHeld: jump || random() < 0.5, fire, firePressed: fire && random() < 0.08 }
  }
}

const climbing = (run: Loose) => run.stage === 3 || run.leg === 'well' || run.leg === 'escape'
// 卡住时把人往前挪一段：横向路段右移，上下推进的路段换到下一层。
function nudge(run: Loose, p: Player, random: () => number) {
  if (!p.active) return
  const up = climbing(run)
  if (!up && run.leg !== 'shaft') {
    p.x += 70
    p.y = run.camY + 50
    p.vy = p.floor = 0
    return
  }
  // 以镜头的跟随线为准找下一层，人在半空时也不会选回原来那层。
  const line = run.camY + (up ? 165 : run.players.length > 1 ? 178 : 106)
  const decks = (run.platforms as Platform[]).filter(d => (up ? d.y < line && d.y > line - 130 : d.y > line) && d.timer < 0 && d.x < run.cam + W && d.x + d.w > run.cam)
  if (!decks.length) {
    // 到了井口，跳起来抓吊索。
    if (run.leg === 'escape' && p.floor) {
      p.x = run.cam + W / 2
      p.vy = -311
      p.floor = 0
    }
    return
  }
  const next = decks.reduce((a, b) => ((up ? b.y > a.y : b.y < a.y) ? b : a))
  p.x = next.x + next.w * (0.25 + random() * 0.5)
  p.y = p.floor = next.y
  p.vy = 0
}
const progress = (run: Loose) => run.cam * 3 + (climbing(run) ? -run.camY : run.camY) + (run.ride ?? 0) * 100

const guns = [Gun.rifle, Gun.spread, Gun.machine, Gun.laser]
let canvas: CanvasRenderingContext2D | undefined

// chaos：到处撒玩家子弹、不时让人阵亡，覆盖命中与重生的各个分支。
function play(stage: number, duo: boolean, rush: boolean, chaos: boolean): Scenario {
  const name = `${stage}-${rush ? 'boss' : 'route'}-${duo ? 'duo' : 'solo'}${chaos ? '-chaos' : ''}`
  const seed = hash(name)
  const world = generator(seed)
  const own = generator(seed + 1)
  Math.random = world
  let sounds = 0
  let heard = 0
  replay.sound = (cue, args) => {
    heard++
    sounds = hash(cue + JSON.stringify(args), sounds)
  }
  const run = stages[stage - 1].create(duo) as Run
  const loose = run as Loose
  let i = 0
  let calm = 0
  const pilots = [pilot(own, false), pilot(own, true)]
  replay.read = index => {
    // 首领战中左右走动，不总贴着边界。
    const dir = run.inFort && Math.floor(run.time / 3 + index) % 2 ? -1 : 1
    const input = pilots[index](run.time, dir)
    return i < calm ? { ...input, x: 0, jump: false, jumpHeld: false } : input
  }
  if (rush) run.toBoss()
  const marks: string[] = []
  const frames: string[] = []
  let deaths = 0
  let best = -Infinity
  let idle = 0
  let boss = run.boss
  let stale = 0
  const steps = rush ? bossSteps : routeSteps
  for (; i < steps; i++) {
    if (run.boss > 0) {
      // 每 5 秒换一把枪。
      if (i % 300 === 0)
        for (const p of run.players) {
          p.gun = guns[(i / 300 + Number(p.partner)) % guns.length]
          p.boosted = i % 600 === 0
        }
      for (const p of run.players) {
        deaths += maxLives - p.lives
        p.lives = maxLives
      }
      if (chaos && i % 9 === 0)
        loose.shoot(run.cam + own() * W, run.camY + own() * 262, own() * Math.PI * 2, 300, false, guns[(i / 9) % 4], duo && i % 2 === 1, 1e6 + i)
      if (chaos && i % 130 === 129) {
        const p = run.players[Math.floor(own() * run.players.length)]
        p.protection = 0
        loose.damage(p)
      }
      // 首领血量 5 秒没动就直接扣一截，保证每个阶段都打到。
      stale = run.boss === boss ? stale + 1 : 0
      boss = run.boss
      if (run.inFort && stale > 300) loose.hitBoss(run.fullHp * 0.09, run.cam + 300, run.camY + 150)
      const at = progress(loose)
      idle = at > best + 0.5 ? 0 : idle + 1
      best = Math.max(best, at)
      const patience = climbing(loose) ? 35 : 80
      if (!run.inFort && idle > patience) {
        for (const p of run.players) nudge(loose, p, own)
        idle = patience - 40
        // 先站稳，再继续乱跑。
        calm = i + 8
      }
    } else if (run.finale > run.revealAt) break
    run.step(dt)
    if (i % every === every - 1) marks.push(short(hash(String(sounds), digest(run))))
    if (canvas && i % frameEvery === frameEvery - 1) {
      canvas.setTransform(4, 0, 0, 4, 0, 0)
      drawFrame(canvas, run, 'play')
      frames.push(short(hash(canvas.getImageData(0, 0, W * 4, canvas.canvas.height).data)))
    }
  }
  marks.push(short(hash(String(sounds), digest(run))))
  const kills = run.kills
  const left = run.boss > 0 ? `boss ${Math.round(run.boss)}` : 'clear'
  return { name, marks, frames, result: `${Math.round(i / 60)}s ${left} progress ${run.progress.toFixed(2)} deaths ${deaths} kills ${kills} sounds ${heard}` }
}

const query = new URLSearchParams(location.search)
const replay = ((globalThis as Loose).replay = { sound: (_cue: string, _args: unknown[]) => {}, read: (_index: number): Input => ({}) as Input })
const native = Math.random
const report = (body: unknown) => fetch('/replay', { method: 'POST', body: JSON.stringify(body) })

try {
  const only = query.get('only')
  if (query.has('frames')) {
    const node = document.createElement('canvas')
    node.width = W * 4
    node.height = 1080
    canvas = node.getContext('2d', { willReadFrequently: true })!
    await Promise.all(stages.map((_, i) => prepareStage(i + 1)))
  } else await prepareActors()
  const out: Scenario[] = []
  for (let stage = 1; stage <= stages.length; stage++)
    for (const rush of [false, true])
      for (const duo of [false, true])
        for (const chaos of [false, true]) {
          if (only && !only.split(',').includes(String(stage))) continue
          out.push(play(stage, duo, rush, chaos))
        }
  Math.random = native
  await report({ scenarios: out })
} catch (error) {
  await report({ error: error instanceof Error ? error.stack : String(error) })
}
