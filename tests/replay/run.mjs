// 七关回放基准：pnpm replay 对比，pnpm replay --update 重写基准。
//   --only 3,7   只跑这几关
//   --frames     另外核对画面，结果与显卡和浏览器有关，只存在本机的 output/ 里
// 需要本机装有 Chrome，路径不同时用环境变量 CHROME 指定。
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../..')
const args = process.argv.slice(2)
const update = args.includes('--update')
const frames = args.includes('--frames')
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const files = { marks: join(root, 'tests/replay/baseline.json'), frames: join(root, 'output/replay-frames.json') }

// 声音只记录调用，输入改由回放脚本提供。
function stubs() {
  const folder = join(root, 'src/audio')
  const names = new Set(
    readdirSync(folder).flatMap(file => [...readFileSync(join(folder, file), 'utf8').matchAll(/^export (?:const|let|function|async function) (\w+)/gm)].map(m => m[1])),
  )
  return {
    name: 'replay-stubs',
    enforce: 'pre',
    load(id) {
      if (id === join(folder, 'index.ts')) return [...names].map(n => `export const ${n} = (...a) => globalThis.replay.sound('${n}', a)`).join('\n')
      if (id === join(root, 'src/input.ts'))
        return `export const idle = { x: 0, y: 0, jump: false, jumpHeld: false, fire: false, firePressed: false }
export const read = index => globalThis.replay.read(index)`
    },
  }
}

let settle
const finished = new Promise(done => (settle = done))
const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  server: { port: 5290, hmr: false, watch: null },
  plugins: [
    stubs(),
    {
      name: 'replay-report',
      configureServer({ middlewares }) {
        middlewares.use('/replay', (req, res) => {
          let body = ''
          req.on('data', chunk => (body += chunk))
          req.on('end', () => {
            res.end()
            settle(JSON.parse(body))
          })
        })
      },
    },
  ],
})
await server.listen()
const query = new URLSearchParams()
if (only) query.set('only', only)
if (frames) query.set('frames', '1')
const profile = mkdtempSync(join(tmpdir(), 'replay-'))
const browser = spawn(
  chrome,
  ['--headless=new', '--no-first-run', '--disable-gpu', `--user-data-dir=${profile}`, `${server.resolvedUrls.local[0]}tests/replay/index.html?${query}`],
  { stdio: 'ignore' },
)
browser.on('error', error => settle({ error: `无法启动 Chrome：${error.message}` }))
const timer = setTimeout(() => settle({ error: '10 分钟内没有跑完' }), 600_000)
const { scenarios, error } = await finished
clearTimeout(timer)
const closed = new Promise(done => (browser.exitCode === null && browser.pid ? browser.once('exit', done) : done()))
browser.kill()
await closed
await server.close()
rmSync(profile, { recursive: true, force: true, maxRetries: 5 })

if (error) {
  console.error(error)
  process.exit(1)
}
const saved = file => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {})
let failed = 0
for (const kind of frames ? ['marks', 'frames'] : ['marks']) {
  const base = saved(files[kind])
  const next = { ...base }
  for (const s of scenarios) {
    const list = s[kind]
    next[s.name] = kind === 'marks' ? { result: s.result, marks: list.join(' ') } : { marks: list.join(' ') }
    if (update) continue
    const old = base[s.name]
    const from = old?.marks.split(' ') ?? []
    if (old && old.marks === list.join(' ')) continue
    failed++
    const at = list.findIndex((mark, i) => mark !== from[i])
    const seconds = (at < 0 ? list.length : at) * (kind === 'marks' ? 2 : 4)
    console.log(`✗ ${s.name}（${kind === 'marks' ? '规则' : '画面'}）${old ? `从第 ${seconds} 至 ${seconds + (kind === 'marks' ? 2 : 4)} 秒起不同` : '没有基准'}`)
    if (kind === 'marks') console.log(`    原：${old?.result ?? '—'}\n    现：${s.result}`)
  }
  if (!update) continue
  mkdirSync(join(files[kind], '..'), { recursive: true })
  writeFileSync(files[kind], JSON.stringify(next, null, 1) + '\n')
}
if (update) {
  for (const s of scenarios) console.log(`${s.name.padEnd(22)}${s.result}`)
  console.log(`已更新 ${scenarios.length} 段基准`)
} else console.log(failed ? `${failed} 处与基准不同` : `${scenarios.length} 段全部与基准一致`)
process.exit(failed ? 1 : 0)
