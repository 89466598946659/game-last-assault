import { loadTrack } from './audio'
import { hero, partnerBody, prepareActors, prepareCover } from './render/actors'
import { prepareAftermath } from './render/aftermath'
import { cover, load, once } from './render/art'
import { prepareEffects } from './render/effects'
import { prepareMachines } from './render/machines'
import { prepareProps } from './render/props'
import { frontline } from './render/sites'
import { stageAt, stages } from './stages'

// 素材分三批载入：首页、各关共用、单独一关。每批只做一次，失败后再次调用会重新载入。

// 首页只需要封面和两名主角，剧情页的头像也取自这两张图集。
export const prepareTitle = once(async () => {
  await load(cover, hero.image, partnerBody.image)
  prepareCover()
})

let sharedReady = false
// 人物、机械、道具、特效和战后演出。平台和桥的贴图很小，一次备齐七关用到的宽度。
export const prepareShared = once(async () => {
  await Promise.all([
    prepareActors(),
    prepareMachines(),
    prepareEffects(),
    prepareProps(
      stages.flatMap(stage => stage.platforms),
      stages.flatMap(stage => stage.rivers ?? []),
    ),
    prepareAftermath(),
    load(frontline),
  ])
  sharedReady = true
})

const ready = new Set<number>()
const jobs = stages.map((stage, i) =>
  once(async () => {
    await Promise.all([prepareShared(), stage.prepare()])
    ready.add(i + 1)
  }),
)
// 载入一关所需的全部素材，含共用部分。配乐同时下载，但不必等它。
export function prepareStage(stage: number) {
  stageAt(stage)
  loadTrack(stage)
  return jobs[stage - 1]()
}
// 不传关卡时只看共用素材。
export const isReady = (stage?: number) => (stage === undefined ? sharedReady : ready.has(stage))

// 提前载入，不等结果。失败时先不提示，真正要用时会重试并报错。
export function preload(stage: number) {
  prepareStage(stage).catch(error => console.warn(error))
}
