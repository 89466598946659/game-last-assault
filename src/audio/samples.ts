// 录音加载。assets/audio/ 下的 MP3 随项目打包，按文件名取用。
const files = import.meta.glob<string>('../../assets/audio/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
})

// 循环音（文件名以 -loop 结尾）首尾各补了一段循环内容，用来掩盖 MP3 编码延迟造成的接缝。
export const loopPadding = 0.25

export interface Sample {
  buffer: AudioBuffer
  // 声音真正开始的位置（秒）。
  start: number
  // 有声部分的均方根响度，用于把各录音拉到同一响度。
  rms: number
}

async function read(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.arrayBuffer()
}

// 有些解码器会保留编码延迟，因此需要找到声音真正开始和结束的位置。
function measure(buffer: AudioBuffer, loop: boolean): Sample {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
  let peak = 0
  for (const data of channels) for (const value of data) peak = Math.max(peak, Math.abs(value))
  const loud = (i: number) => channels.some((data) => Math.abs(data[i]) > peak * 0.01)
  let first = 0,
    last = buffer.length - 1
  if (!loop) {
    while (first < last && !loud(first)) first++
    while (last > first && !loud(last)) last--
  }
  let sum = 0
  for (const data of channels) for (let i = first; i <= last; i++) sum += data[i] * data[i]
  return {
    buffer,
    start: loop ? 0 : Math.max(0, first / buffer.sampleRate - 0.002),
    rms: Math.sqrt(sum / ((last - first + 1) * channels.length)) || 1,
  }
}

// 录音按文件名分组：explosion-1.mp3 和 explosion-2.mp3 都是 explosion 的变体。
const groups = new Map<string, Sample[]>()
const last = new Map<string, Sample>()

const requested = new Set<string>()
// 载入选中的录音，已载入或正在载入的跳过，失败的下次可以重试。
export async function loadSamples(wanted: (name: string) => boolean, onLoaded: (group: string) => void) {
  // 离线音频上下文可以在首次点击解锁声音之前完成解码。
  const decoder = new OfflineAudioContext(1, 1, 44100)
  await Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      const name = path.slice(path.lastIndexOf('/') + 1, -'.mp3'.length)
      if (requested.has(name) || !wanted(name)) return
      requested.add(name)
      try {
        const buffer = await decoder.decodeAudioData(await read(url))
        const group = name.replace(/-\d+$/, '')
        groups.set(group, [...(groups.get(group) ?? []), measure(buffer, name.endsWith('-loop'))])
        onLoaded(group)
      } catch (error) {
        requested.delete(name)
        console.warn(`录音 ${name} 加载失败`, error)
      }
    }),
  )
}

// 录音已载入，可以播放。
export const ready = (name: string) => groups.has(name)

// 随机返回一个变体，避免连续重复。返回 undefined 时由调用方合成声音。
export function pick(name: string) {
  const group = groups.get(name)
  if (!group) return
  const choices = group.length > 1 ? group.filter((sample) => sample !== last.get(name)) : group
  const sample = choices[Math.floor(Math.random() * choices.length)]
  last.set(name, sample)
  return sample
}
