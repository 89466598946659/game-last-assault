// 七关剧情、人物与阵营。剧情页和图谱共用这一份数据，后续关卡只需补充 backdrop，关卡本身登记在 stages/index.ts。

// 说话人。player 固定指 1P 雷夫，单双人模式下都是主角。
export type Speaker = 'narrator' | 'general' | 'intel' | 'hero' | 'partner' | 'voss' | 'klein'
export type Line = {
  who: Speaker
  text: string
  // 只在单人或双人模式下出现的台词。
  only?: 'solo' | 'duo'
  // 通讯录音等特殊语气，剧情页以斜体显示。
  record?: boolean
}
export type Chapter = {
  stage: number
  name: string
  en: string
  title: string
  area: string
  goal: string
  boss: string
  // 剧情页背景，取即将进入的关卡画面。尚未制作的关卡没有背景，用 tint 渐变代替。
  backdrop?: string
  tint: string
  synopsis: string
  lines: Line[]
}

// 逐字打出台词时，标点后稍作停顿，读起来更像对话。
export const pauses: Record<string, number> = { '，': 0.12, '、': 0.1, '。': 0.26, '！': 0.26, '？': 0.26, '…': 0.14, '—': 0.1, '：': 0.14 }

export const characters: Record<Speaker, { name: string; role: string; code?: string; bio: string }> = {
  narrator: { name: '战报', role: 'FIELD REPORT', bio: '' },
  general: {
    name: '马库斯·斯通',
    role: '上将 · 南方战区司令',
    bio: '联合防卫军南方战区司令，赤潮战争爆发后坐镇卡兰前线指挥部。作风强硬，从不在无线电里多说一句废话，却会记住每一个没能回来的士兵的名字。破晓小队是他一手组建的。',
  },
  intel: {
    name: '露西·莱特',
    role: '中尉 · 情报通讯官',
    code: '灯塔',
    bio: '破晓小队的情报与通讯官，代号「灯塔」。负责卫星侦察、破译敌方通讯和战场导航，是突击队员与指挥部之间的联络人。冷静、细致，能从一张烧焦的货运单里读出整条补给线。',
  },
  hero: {
    name: '雷夫·亨特',
    role: '上士 · 破晓小队突击手',
    code: '苍狼',
    bio: '破晓小队突击手，代号「苍狼」。第一突击营在河谷覆没后，他主动请缨重返三桥。擅长丛林渗透与近距离突击，嘴上不饶人，行动从不拖泥带水。',
  },
  partner: {
    name: '艾拉·霍克',
    role: '中士 · 破晓小队突击手',
    code: '金鹞',
    bio: '破晓小队突击手，代号「金鹞」。原山地侦察连的尖兵，攀爬与高点射击是她的拿手好戏。主动申请与雷夫搭档，理由是「总得有人盯着这头狼」。',
  },
  voss: {
    name: '赫克托·沃斯',
    role: '黑蝎军团司令',
    bio: '军阀武装「黑蝎军团」的司令。接受创世纪生命的资金与武器，席卷卡兰半岛，挑起了赤潮战争。他以为自己在利用财阀，最后才发现，自己和他的士兵都只是实验品。',
  },
  klein: {
    name: '伊芙琳·克莱恩',
    role: '博士 · 原种计划负责人',
    bio: '创世纪生命首席科学家，「原种计划」负责人。十年前在北境冰层下发现了沉睡的远古生命体，此后便不择手段地让它「苏醒」。她相信原种能终结战争与死亡，代价是终结人类本身。',
  },
}

export const factions = [
  {
    name: '联合防卫军',
    en: 'UNITED DEFENSE FORCE',
    text: '多国联合组建的维和部队，赤潮战争爆发后进驻卡兰半岛。破晓小队隶属南方战区，专门执行敌后突击任务；鹈鹕运输机负责为前线小队空投补给。',
  },
  {
    name: '黑蝎军团',
    en: 'BLACK SCORPION',
    text: '盘踞卡兰半岛的军阀武装。巡逻兵、增援兵、无人机与固定炮台构成了它的防线，装甲堡垒「铁砧」封锁着通往内陆的河谷三桥。',
  },
  {
    name: '创世纪生命',
    en: 'GENESIS LIFE SCIENCES',
    text: '跨国生物科技财阀，暗中资助黑蝎军团，以战争为掩护推进「原种计划」。它借北岭钢铁厂中转冷藏货物，货单上从不写明产地。',
  },
  {
    name: '原种',
    en: 'PROJECT ORIGIN',
    text: '在北境冰层下沉睡了数万年的远古生命体。它能寄生、感染并让宿主不断变异。创世纪把它当作武器，它却从不属于任何人。',
  },
]

export const prologue =
  '2041 年，赤潮战争进入第三年。军阀武装「黑蝎军团」在财阀「创世纪生命」的资助下席卷卡兰半岛，切断了通往内陆的所有道路。联合防卫军数次强攻河谷防线，均告失败。南方战区司令斯通上将决定启用最后的王牌——破晓小队。没有人想到，这场战争的终点不在半岛，而在北方冰原之下。'

export const epilogue: Line[] = [
  { who: 'narrator', text: '核心崩解。新塔城医院的样本和冰原上的孢子同时失去了活性。导弹落下前十分钟，鹈鹕接走了破晓小队。' },
  { who: 'narrator', text: '永冬基地被摧毁。天亮时，黑蝎残部在卡兰河三桥放下武器。赤潮战争结束了。' },
  { who: 'general', text: '欢迎回家，破晓。' },
]

export const chapters: Chapter[] = [
  {
    stage: 1,
    name: '丛林哨站',
    en: 'JUNGLE OUTPOST',
    title: '破晓行动',
    area: '卡兰河谷 · 河谷三桥',
    goal: '突破防线，摧毁装甲堡垒「铁砧」',
    boss: '装甲堡垒「铁砧」',
    backdrop: new URL('../assets/scenery/jungle.webp', import.meta.url).href,
    tint: '#1d3a2a',
    synopsis:
      '黑蝎军团在河谷三桥后筑起装甲堡垒「铁砧」，第一突击营在此全军覆没。斯通上将命令破晓小队穿过丛林、越过三座埋有炸药的危桥，拆掉铁砧，为装甲部队打开渡河通道。侦察机同时在堡垒附近拍到了创世纪生命的冷藏车队。',
    lines: [
      { who: 'narrator', text: '2041 年，赤潮战争第三年。黑蝎军团在财阀「创世纪生命」的资助下席卷卡兰半岛，切断了通往内陆的所有道路。' },
      { who: 'general', text: '雷夫，三天前，第一突击营在河谷全军覆没。黑蝎在三座桥后面修了一座装甲堡垒，代号「铁砧」。' },
      { who: 'general', text: '铁砧不倒，我们的装甲部队就过不了河。我需要有人从丛林里摸进去，把它拆掉。' },
      { who: 'hero', text: '一个人？将军，您还真看得起我。', only: 'solo' },
      { who: 'general', text: '你是「苍狼」，破晓小队最后一个还能上前线的人。这件事，我只信得过你。', only: 'solo' },
      { who: 'hero', text: '就我们两个？', only: 'duo' },
      { who: 'partner', text: '两个人足够了。总得有人盯着这头狼——金鹞申请同行。', only: 'duo' },
      { who: 'general', text: '准了。苍狼、金鹞，你们是破晓小队最后的火种。', only: 'duo' },
      { who: 'intel', text: '我是灯塔。卫星显示沿途有巡逻兵、无人机和六座固定炮台。炮口的红灯一亮，就是要开火了。' },
      { who: 'intel', text: '三座桥都埋了炸药，踩上去就会塌。落水别慌，趴下能躲子弹。鹈鹕运输机会给你们空投补给，打掉吊箱就能拿到。' },
      { who: 'intel', text: '铁砧的装甲连激光都打不穿。上下两个炮口可以敲掉，但要拆掉它，只能打中央的红色核心。' },
      { who: 'intel', text: '河谷午后有雷雨。高草里藏着披伪装网的潜伏兵，草一抖就是要扑出来。你也可以趴进草里，不开枪，步兵就看不见你。' },
      { who: 'general', text: '还有一件事。侦察机在堡垒附近拍到了创世纪的冷藏车队。拿到调度室的货运单。我要知道他们把货送去了哪儿。' },
      { who: 'hero', text: '明白。拆掉铁砧，拿到货运单。' },
      { who: 'general', text: '破晓行动，开始。活着回来，这是命令。' },
    ],
  },
  {
    stage: 2,
    name: '废弃工厂',
    en: 'ABANDONED FACTORY',
    title: '钢铁坟场',
    area: '卡兰河上游 · 北岭钢铁厂',
    goal: '摧毁巨型机械臂「绞肉机」，追查冷藏车队',
    boss: '巨型机械臂「绞肉机」',
    backdrop: new URL('../assets/scenery/factory.webp', import.meta.url).href,
    tint: '#3a2f22',
    synopsis:
      '铁砧废墟中的货运单指向上游早已关闭的北岭钢铁厂。高炉重新点火，传送带与冲压机日夜运转，黑蝎在这里成批制造武器。破晓小队要穿过机关密布的厂区，摧毁装配车间里的巨型机械臂「绞肉机」。',
    lines: [
      { who: 'narrator', text: '铁砧倒下的当晚，联合防卫军的装甲部队渡过了卡兰河。可在堡垒的废墟里，人们找到的东西比堡垒本身更让人不安。' },
      { who: 'intel', text: '苍狼，烧焦的货运单上还能辨出一个地址。创世纪的车队往上游去了，终点是废弃的北岭钢铁厂。' },
      { who: 'hero', text: '一座三十年前就关门的钢铁厂，要那么多冷藏车干什么？' },
      { who: 'general', text: '卫星热成像显示，那里的高炉又点火了。侦察机拍到了整排刚下线的炮塔。冷库就藏在装配线后面。' },
      { who: 'intel', text: '留意传送带的箭头。冲压机一开始抖动，马上离开。还有贴地冲过来的巡检机，趴下打。' },
      { who: 'intel', text: '高炉区的地面被挖成了钢水池，只能踩着天车吊板过去。喷火兵的火舌打不到趴着的人，他背后的燃料罐一枪就炸。' },
      { who: 'general', text: '冷库大门被一台机械臂堵住了。工人叫它「绞肉机」。打掉机座上的红色核心，门锁就会断电。' },
      { who: 'partner', text: '听名字就不是什么好东西。我守高处，你往前冲。', only: 'duo' },
      { who: 'hero', text: '老规矩。拆了它，然后找到那批货。' },
      { who: 'general', text: '第二阶段作战，开始。' },
    ],
  },
  {
    stage: 3,
    name: '瀑布峡谷',
    en: 'WATERFALL CANYON',
    title: '逆流而上',
    area: '北岭峡谷 · 鹰巢机场',
    goal: '攀上瀑布，击落武装飞行器「夜枭」',
    boss: '武装飞行器「夜枭」',
    backdrop: new URL('../assets/scenery/canyon.webp', import.meta.url).href,
    tint: '#1f3540',
    synopsis:
      '钢铁厂的冷库已被清空，只剩印着「ORIGIN」的低温罐空壳。航运日志指向峡谷顶端的鹰巢机场，跑道已被封锁，最后一批低温罐被转装到护航机「夜枭」上。破晓小队必须攀上瀑布，在它飞出峡谷前将其拦截。',
    lines: [
      { who: 'narrator', text: '钢铁厂的冷库已经空了，只留下几十个印着「ORIGIN」的低温罐空壳，和半本没烧尽的航运日志。' },
      { who: 'intel', text: 'ORIGIN，原种。日志上最后一班车去了峡谷顶端的「鹰巢」机场，货物准备空运出境。' },
      { who: 'hero', text: '走公路要绕两天。' },
      { who: 'general', text: '所以你们不走公路。顺着瀑布爬上去，那是最短的路，也是他们最想不到的路。' },
      { who: 'intel', text: '沿岩台一路往上跳。头顶的石块一抖动就让开，或者朝上开枪把它打碎。遇到往复平台，先跳上去，靠近对岸再起跳。' },
      { who: 'intel', text: '有些岩台已经开裂，踩上去就会塌，别停，接着往上跳。峡谷里还有受惊的崖鹰，它一收翅膀就是要俯冲，往远处躲。' },
      { who: 'partner', text: '我盯着崖边的机枪和炮台。苍狼，当心头顶的落石！', only: 'duo' },
      { who: 'intel', text: '黑蝎在崖边架了机枪，还装了固定炮台。红灯一亮就换位置。', only: 'solo' },
      { who: 'general', text: '我们封住了跑道。黑蝎把最后一批罐子搬上了护航机「夜枭」。它能垂直起飞。' },
      { who: 'hero', text: '灯塔，盯紧它。只要它还在峡谷里，我就能打下来。' },
      { who: 'general', text: '原种绝不能离开卡兰。行动。' },
    ],
  },
  {
    stage: 4,
    name: '感染都市',
    en: 'INFECTED CITY',
    title: '失落之城',
    area: '卡兰港 · 新塔城',
    goal: '击倒「巨像」，打通医院撤离通道',
    boss: '变异巨人「巨像」',
    backdrop: new URL('../assets/scenery/city.webp', import.meta.url).href,
    tint: '#3a2426',
    synopsis:
      '夜枭坠毁时，几只破裂的低温罐顺着河水漂到了下游的港口城市新塔城。原种在城中爆发，市民接连变异，黑蝎指挥链中断。市中心的变异巨人「巨像」堵住了医院唯一的撤离通道。',
    lines: [
      { who: 'narrator', text: '夜枭坠毁在峡谷出口，大火烧了一整夜。没有人注意到，几只破裂的低温罐顺着河水漂向了下游的港口——新塔城。' },
      { who: 'intel', text: '将军……新塔城的公共通讯六小时前就断了。最后一段画面里，市民在街上互相撕咬。' },
      { who: 'general', text: '原种不是武器。至少，不只是武器。它是活的，会感染，会变异。' },
      { who: 'partner', text: '城里还有幸存者吗？', only: 'duo' },
      { who: 'intel', text: '有一座医院还在发求救信号。但街上到处是被感染的人，楼体也在不断坍塌。' },
      { who: 'intel', text: '他们扑过来之前会停一下，趁那时开枪。头顶也要留意。头顶掉灰、地面发黑，马上离开。' },
      { who: 'intel', text: '热源追踪发现一个异常巨大的目标在市中心移动。体型……超过三层楼。' },
      { who: 'hero', text: '黑蝎的人呢？' },
      { who: 'general', text: '守军溃散了。沃斯最后一次发报就在医院门口，他的信标还在移动。' },
      { who: 'hero', text: '那就由我们来收拾残局。' },
      { who: 'general', text: '那个大家伙堵住了医院的出口。打通撤离路线，救援队在等你。' },
    ],
  },
  {
    stage: 5,
    name: '冰封基地',
    en: 'FROZEN BASE',
    title: '白色寂静',
    area: '北境冰原 · 永冬基地',
    goal: '突破暴雪防线，摧毁重型战车「猛犸」',
    boss: '重型战车「猛犸」',
    tint: '#25384a',
    backdrop: new URL('../assets/scenery/tundra.webp', import.meta.url).href,
    synopsis:
      '巨人倒下时，人们从它残破的军服上认出了黑蝎司令沃斯的肩章。他留下的录音揭开真相：创世纪把黑蝎当成了实验品，真正的源头在北方冰原。破晓小队冒着暴雪潜入早已「关闭」的永冬基地，正面迎上重型战车「猛犸」。',
    lines: [
      { who: 'narrator', text: '新塔城的巨人倒下时，人们从它残破的军服上认出了黑蝎军团司令赫克托·沃斯的肩章。' },
      { who: 'intel', text: '医院的人撤出来了。他们捡到了沃斯的终端。听听这段录音。' },
      { who: 'voss', text: '……创世纪说，这能让我的士兵永远不会倒下。他们骗了所有人。真正的怪物……在北方的冰底下。', record: true },
      { who: 'general', text: '终端里的发货坐标指向北境的永冬基地。那座科考站，创世纪十年前就宣布关闭了。鹈鹕送你们过去。' },
      { who: 'intel', text: '暴雪会让能见度降到十米以内。冰面很滑，起跳和刹车都要提前。基地外围有重型战车「猛犸」巡逻。' },
      { who: 'intel', text: '还有，留意会动的雪堆和头顶的冰锥。侦察队就是在那里失去联系的。' },
      { who: 'hero', text: '冰天雪地，还有坦克。真是度假的好地方。' },
      { who: 'partner', text: '少贫嘴，跟紧我的脚印。', only: 'duo' },
      { who: 'general', text: '进去，找到原种计划的负责人伊芙琳·克莱恩博士。我要活的。' },
    ],
  },
  {
    stage: 6,
    name: '地下实验室',
    en: 'UNDERGROUND LAB',
    title: '深渊回响',
    area: '永冬基地 · 冰层下实验区',
    goal: '闯过火焰陷阱，消灭寄生母体',
    boss: '寄生母体',
    tint: '#1d3a38',
    backdrop: new URL('../assets/scenery/lab.webp', import.meta.url).href,
    synopsis:
      '猛犸的残骸下是一道通往冰层深处的升降井。克莱恩博士通过实验室广播承认原种并非人造，而是被她唤醒的远古生命。最高指挥部批准对基地实施核打击，但核爆会把孢子掀进大气层。斯通为破晓小队争取到三小时深入实验区，必须先击败守在底层入口的寄生母体。',
    lines: [
      { who: 'narrator', text: '猛犸的残骸下方，是一道通往冰层深处的升降井。永冬基地真正的部分，全都建在地下。' },
      { who: 'klein', text: '欢迎，破晓的士兵们。一路追到这里，你们一定很想知道原种到底是什么。', record: true },
      { who: 'klein', text: '它不是我们造的。它在冰下沉睡了几万年，我们只是……把它叫醒了。', record: true },
      { who: 'intel', text: '别听她的！实验室布满了火焰陷阱，培养舱里的东西已经跑出来了！' },
      { who: 'intel', text: '升降机停了，你们得沿井道一层层往下跳。发射器的灯一亮就停下，等火焰熄灭再走。举盾的安保正面打不穿，绕到身后，或者等他放低盾牌。' },
      { who: 'intel', text: '走廊尽头是排液井，里面的培养液会往上涨，进去就别停。爬到顶有一部货梯，直通井底。' },
      { who: 'general', text: '苍狼，最高指挥部批准了对永冬基地的战术核打击，四小时后执行。立刻撤离。' },
      { who: 'hero', text: '等等。隔离门上写着「活性孢子，严禁爆破」。将军，这一炸，孢子会飞到哪儿去？' },
      { who: 'intel', text: '我找到了实验记录。核心一死，孢子就会失活。否则核爆会把活孢子送进大气层。底层入口有寄生母体把守。' },
      { who: 'hero', text: '给我们四个小时。' },
      { who: 'general', text: '给你三个小时打通入口，最后一小时留给核心和撤离。我去联系最高指挥部。' },
    ],
  },
  {
    stage: 7,
    name: '异变核心',
    en: 'MUTATION CORE',
    title: '最终黎明',
    area: '冰盖深处 · 原种巢穴',
    goal: '连续决战，摧毁最终进化体',
    boss: '最终进化体「伊芙」',
    tint: '#3b1f33',
    backdrop: new URL('../assets/scenery/core.webp', import.meta.url).href,
    synopsis:
      '寄生母体倒下，通往巢穴的通道打开。墙壁在呼吸，地面在跳动，这里已是原种的身体。克莱恩博士与原种融为一体，化身最终进化体「伊芙」。核弹落地前，破晓小队要一口气击穿它的每一次进化。',
    lines: [
      { who: 'narrator', text: '寄生母体倒下，通往巢穴的通道打开了。墙壁在呼吸，地面在跳动。这里已经不是基地，而是原种的身体。' },
      { who: 'klein', text: '你们来晚了。我已经和它融为一体。我看到了……一个不再有战争、不再有死亡的世界。', record: true },
      { who: 'hero', text: '新塔城医院里的人，也在你说的那个世界里吗？' },
      { who: 'intel', text: '核心在最深处。它会不断进化，每被打退一次就会变得更强。你们必须一口气打到底。' },
      { who: 'intel', text: '里面的一切都跟着心跳走。第一声是预兆，第二声才会动。跟准拍子，它的身体也能替你们开路。' },
      { who: 'intel', text: '克莱恩把整个巢穴变成了自己的身体，墙会朝你们合拢。她睁眼的时候就打眼睛，那是逼退她的唯一办法。' },
      { who: 'partner', text: '一起上。这次谁也不许掉队。', only: 'duo' },
      { who: 'general', text: '距离导弹落地还有四十分钟。苍狼，我说过的——活着回来，这是命令。' },
      { who: 'hero', text: '收到，将军。破晓小队，最后一次突击。' },
    ],
  },
]

export const stageNumber = (stage: number) => String(stage).padStart(2, '0')
export const stageLabel = (stage: number) => 'STAGE ' + stageNumber(stage)
// 开场提示。HUD 按「编号 / 名称」的格式识别并显示成大号关卡卡片。
export const openingNotice = (stage: number) => `${stageNumber(stage)}  /  ${chapters[stage - 1].name}`
const numerals = ['零', '一', '二', '三', '四', '五', '六', '七']
export const stageName = (stage: number) => `第${numerals[stage] ?? stage}关`
// 按人数筛出要播放的台词。
export const script = (chapter: Pick<Chapter, 'lines'>, duo: boolean) =>
  chapter.lines.filter(line => !line.only || line.only === (duo ? 'duo' : 'solo'))
