import type { Spawn } from './enemies'

/** 单向平台：可以从下方跳上来，按住下再跳可以落下去 */
export interface Platform {
  x: number
  y: number
  w: number
}

export interface Section {
  title: string
  tip: string
  /** 开战后镜头和活动范围锁定在这一段 */
  left: number
  right: number
  waves: Spawn[][]
  boss?: boolean
  /** 雷雨：每隔多少帧落一道雷 */
  storm?: number
  /** 落的不是雷，是洞顶的钟乳石 */
  rocks?: boolean
  /** 渗墨：每隔多少帧从墙上淌下一滴，落地成一洼 */
  leak?: number
  /** 阵风：每隔多少帧来一阵，见 wind.ts */
  gust?: number
  /** 只有选了这条岔路才会走到 */
  route?: Route
  /** 走上路来的人在这一段碰上的另一份波次 */
  alt?: Spawn[][]
  /** 追逐：不走波次，一口气跑到右边。路上有什么见 chase.ts */
  chase?: Course
  /** 开打时摆在平台上的玉露 */
  dews?: { x: number; y: number }[]
}

/** 岔路的两条：下路和上路 */
export type Route = 'low' | 'high'

/** 一块地界。人和镜头平时只能待在里面，走到头才换到下一块 */
export interface Zone {
  left: number
  right: number
}

/** 追逐路上的东西，写的都是一路跑时迎面碰上的地方 */
export interface Course {
  /** 竹篱、散鸢、断线鸢回头俯冲的最低点 */
  fences: number[]
  flocks: number[]
  swoops: number[]
  /** 风铃，y 是离地多高 */
  bells: { x: number; y: number }[]
}

/** 上升气流：正中在哪，多宽。一直在吹，按住跳就能乘着往上 */
export interface Vent {
  x: number
  w: number
}

/** 更凶的关卡：出招间隔和前摇的倍率，以及同时近身出手的名额 */
export interface Fierce {
  pace: number
  windup: number
  melee: number
}

/** 评价标准：甲和乙各自允许受到的伤害，以及甲的限时（帧） */
export interface Par {
  hurt: [number, number]
  frames: number
}

export type Grade = '甲' | '乙' | '丙'

export type StationId = 'cave' | 'chest' | 'stone' | 'forge' | 'bell' | 'pond' | 'easel' | 'kite' | 'gate' | 'rope' | 'hole' | 'low' | 'high'

/** 可以打交道的地方：主页里的陈设，无底洞的绳子和洞口，还有纸鸢岭的两块路牌 */
export interface Station {
  id: StationId
  x: number
  name: string
  /** 走近后提示能做什么 */
  prompt: string
  /** 打通哪一关之后才会摆出来，以及在那之前的说法 */
  needs?: 'cloud' | 'ferry' | 'mural' | 'ridge'
  vacant?: { name: string; prompt: string }
}

export interface StageDef {
  id: 'home' | 'dojo' | 'cloud' | 'ferry' | 'mural' | 'ridge' | 'abyss'
  name: string
  /** 无底洞的第几层 */
  depth?: number
  /** 建议等级，只作提示，不做限制 */
  advice?: number
  /** 小怪体力和伤害的倍率 */
  power?: { hp: number; damage: number }
  /** 不写就是平常的节奏。难度是固定的，不随人物强弱变 */
  fierce?: Fierce
  /** 福缘：越高越容易掉好品质 */
  fortune?: number
  par?: Par
  /** 通关按评价给的灵砂 */
  reward?: Record<Grade, number>
  stations?: Station[]
  width: number
  start: number
  steles: number[]
  platforms: Platform[]
  vents?: Vent[]
  /** 不写就是一整块，从头走到尾 */
  zones?: Zone[]
  /** 练武场常驻的小怪，会不断重生 */
  spawns: Spawn[]
  sections: Section[]
}

/** 主页。不打怪，只留一个木桩试手感；四位 Boss 打赢后会请回来做客 */
export const home: StageDef = {
  id: 'home', name: '听瀑崖', width: 2760, start: 1130,
  steles: [],
  platforms: [{ x: 470, y: -104, w: 150 }],
  spawns: [{ kind: 'dummy', x: 290 }],
  sections: [],
  stations: [
    { id: 'cave', x: 132, name: '无底洞', prompt: '往下走走' },
    { id: 'chest', x: 700, name: '衣箱', prompt: '翻看行囊' },
    { id: 'stone', x: 960, name: '仙石', prompt: '打坐参悟' },
    { id: 'forge', x: 1300, name: '瓮爷的炉子', prompt: '锻造装备' },
    { id: 'bell', x: 1650, name: '哑钟', prompt: '敲一下', needs: 'cloud', vacant: { name: '空钟架', prompt: '打赢哑钟，请它来做客' } },
    { id: 'pond', x: 1870, name: '老蜃的池子', prompt: '逗逗老蜃', needs: 'ferry', vacant: { name: '空池子', prompt: '打赢老蜃，请它来做客' } },
    { id: 'easel', x: 2090, name: '秃笔翁的画案', prompt: '求幅字', needs: 'mural', vacant: { name: '空画案', prompt: '打赢秃笔翁，请他来做客' } },
    { id: 'kite', x: 2330, name: '断线鸢的线桩', prompt: '放放线', needs: 'ridge', vacant: { name: '空线桩', prompt: '打赢断线鸢，请它来做客' } },
    { id: 'gate', x: 2570, name: '山门', prompt: '出行' },
  ],
}
/** 离主页里的东西多近才能打交道 */
export const STATION_REACH = 84

export const dojo: StageDef = {
  id: 'dojo', name: '练武场', width: 7500, start: 820,
  steles: [2370],
  platforms: [],
  vents: [{ x: 6640, w: 120 }],
  spawns: [
    { kind: 'dummy', x: 1010 },
    { kind: 'shroom', x: 1430 }, { kind: 'shroom', x: 1510 },
    { kind: 'jar', x: 1800 },
    { kind: 'vine', x: 2130 }, { kind: 'shroom', x: 2220 },
    { kind: 'brute', x: 2620 }, { kind: 'jar', x: 2860 },
    { kind: 'shroom', x: 330 }, { kind: 'vine', x: 160 },
    { kind: 'heron', x: 3260 }, { kind: 'puffer', x: 3620 }, { kind: 'puffer', x: 3740 },
    { kind: 'lotus', x: 4140 }, { kind: 'shroom', x: 4020 }, { kind: 'catfish', x: 4640 },
    { kind: 'tadpole', x: 5060 }, { kind: 'tadpole', x: 5180 }, { kind: 'rat', x: 5480 },
    { kind: 'guard', x: 5700 }, { kind: 'guard', x: 5960 }, { kind: 'copycat', x: 6180 },
    { kind: 'swallow', x: 6480 }, { kind: 'swallow', x: 6580 }, { kind: 'weasel', x: 6800 }, { kind: 'flyer', x: 7060 }, { kind: 'bamboo', x: 7330 },
  ],
  sections: [],
}

/** 第一关。每一段主打一种敌人，先单独教会，再混编考验 */
export const cloudTerrace: StageDef = {
  id: 'cloud', name: '夜渡云台', width: 7000, start: 160,
  power: { hp: 1, damage: 1.15 },
  reward: { 甲: 40, 乙: 25, 丙: 15 },
  steles: [4830],
  platforms: [
    { x: 760, y: -112, w: 190 },
    { x: 1440, y: -100, w: 150 },
    { x: 1960, y: -118, w: 200 }, { x: 2360, y: -118, w: 210 },
    { x: 2750, y: -104, w: 150 },
    { x: 3260, y: -124, w: 190 }, { x: 3600, y: -124, w: 190 },
    { x: 4120, y: -100, w: 140 },
  ],
  spawns: [],
  sections: [
    {
      title: '菇林小径', tip: '菇伞童扑空会踉跄，按空格闪开再反击', left: 420, right: 1330,
      waves: [
        [{ kind: 'shroom', x: 1060 }, { kind: 'shroom', x: 1180 }],
        [{ kind: 'shroom', x: 1120 }, { kind: 'shroom', x: 1220 }, { kind: 'shroom', x: 500 }],
      ],
    },
    {
      title: '废窑', tip: '挥棍能把鬼火打回去，也可以跳上高台近身', left: 1720, right: 2680,
      waves: [
        [{ kind: 'jar', x: 2450, y: -118 }, { kind: 'shroom', x: 2300 }],
        [{ kind: 'jar', x: 2460, y: -118 }, { kind: 'jar', x: 1990, y: -118 }, { kind: 'shroom', x: 2560 }],
      ],
    },
    {
      title: '缠藤谷', tip: '地上红圈锁定时起跳，被缠住就连按左右', left: 3000, right: 4000,
      waves: [
        [{ kind: 'vine', x: 3760 }, { kind: 'shroom', x: 3560 }],
        [{ kind: 'vine', x: 3860 }, { kind: 'vine', x: 3080 }, { kind: 'shroom', x: 3640 }, { kind: 'shroom', x: 3720 }],
      ],
    },
    {
      title: '断碑坡', tip: '站在石碑另一侧，引苔石魈一头撞上去', left: 4360, right: 5380,
      waves: [
        [{ kind: 'brute', x: 5180 }],
        [{ kind: 'brute', x: 5240 }, { kind: 'jar', x: 5020 }],
      ],
    },
    {
      title: '观星台', tip: '哑钟砸地后会露出裂口，趁机猛攻', left: 5860, right: 6880, boss: true,
      waves: [[{ kind: 'bell', x: 6560 }]],
    },
  ],
}

/** 第二关。敌人更硬、更疼，掉落也更好。照旧先单独教会，再混编考验 */
export const sunkenFerry: StageDef = {
  id: 'ferry', name: '沉灯古渡', width: 7500, start: 160,
  advice: 6, power: { hp: 1.5, damage: 1.61 }, fortune: 0.2,
  par: { hurt: [190, 460], frames: 60 * 480 },
  reward: { 甲: 90, 乙: 60, 丙: 40 },
  steles: [],
  platforms: [
    { x: 700, y: -108, w: 180 },
    { x: 1960, y: -112, w: 200 }, { x: 2380, y: -112, w: 200 },
    { x: 3400, y: -116, w: 180 }, { x: 3860, y: -116, w: 180 },
    { x: 4860, y: -112, w: 190 }, { x: 5230, y: -112, w: 190 },
  ],
  spawns: [],
  sections: [
    {
      title: '雨巷渡口', tip: '蓑衣鹭会架住轻击，用技能或下砸破招，也可以绕背', left: 420, right: 1420,
      waves: [
        [{ kind: 'heron', x: 1160 }],
        [{ kind: 'heron', x: 1240 }, { kind: 'shroom', x: 1100 }, { kind: 'shroom', x: 520 }],
        [{ kind: 'heron', x: 1260 }, { kind: 'heron', x: 520 }],
      ],
    },
    {
      title: '浮灯河湾', tip: '鼓灯鲀最后一击会被打飞炸开，朝着它的同伙打', left: 1780, right: 2780,
      waves: [
        [{ kind: 'puffer', x: 2480 }, { kind: 'puffer', x: 2600 }],
        [{ kind: 'puffer', x: 2420 }, { kind: 'puffer', x: 2620 }, { kind: 'shroom', x: 2520 }, { kind: 'shroom', x: 1880 }],
        [{ kind: 'puffer', x: 1900 }, { kind: 'puffer', x: 2560 }, { kind: 'jar', x: 2480, y: -112 }, { kind: 'heron', x: 2660 }],
      ],
    },
    {
      title: '沉船滩', tip: '看准锚头挥棍打回去；雷光落点会锁定，引它去劈小怪', left: 3140, right: 4220, storm: 400,
      waves: [
        [{ kind: 'catfish', x: 3980 }],
        [{ kind: 'catfish', x: 4080 }, { kind: 'puffer', x: 3300 }, { kind: 'puffer', x: 3900 }],
      ],
    },
    {
      title: '莲灯水榭', tip: '先打撑灯的莲灯婆，她一倒，同伙的灯罩全碎', left: 4580, right: 5640,
      waves: [
        [{ kind: 'lotus', x: 5440 }, { kind: 'heron', x: 5200 }],
        [{ kind: 'lotus', x: 5480 }, { kind: 'brute', x: 5260 }],
        [{ kind: 'lotus', x: 5500 }, { kind: 'catfish', x: 5320 }, { kind: 'puffer', x: 4720 }],
      ],
    },
    {
      title: '蜃气楼台', tip: '老蜃合壳时很硬，等它张口再猛攻；落雷能把壳劈开', left: 6160, right: 7240, boss: true, storm: 540,
      waves: [[{ kind: 'clam', x: 6940 }]],
    },
  ],
}

/** 第三关。前四段各教一样，再和学过的混编；妖怪到处留墨，地形由双方一起打出来 */
export const lanternMural: StageDef = {
  id: 'mural', name: '千灯画壁', width: 7700, start: 160,
  advice: 12, power: { hp: 2, damage: 2.07 }, fortune: 0.25,
  par: { hurt: [240, 580], frames: 60 * 480 },
  reward: { 甲: 100, 乙: 65, 丙: 45 },
  steles: [],
  platforms: [
    { x: 760, y: -108, w: 180 },
    { x: 2020, y: -112, w: 190 }, { x: 2470, y: -112, w: 190 },
    { x: 3480, y: -116, w: 180 }, { x: 3920, y: -116, w: 180 },
    { x: 4950, y: -112, w: 190 }, { x: 5400, y: -112, w: 190 },
  ],
  spawns: [],
  sections: [
    {
      title: '白描长廊', tip: '墨包拱到脚下就快走开，跳起来往下砸能把它拍出来', left: 420, right: 1460,
      waves: [
        [{ kind: 'tadpole', x: 1080 }, { kind: 'tadpole', x: 1200 }],
        [{ kind: 'tadpole', x: 1100 }, { kind: 'tadpole', x: 1220 }, { kind: 'tadpole', x: 500 }],
        [{ kind: 'tadpole', x: 1120 }, { kind: 'tadpole', x: 1240 }, { kind: 'shroom', x: 1180 }, { kind: 'shroom', x: 520 }],
      ],
    },
    {
      title: '油灯龛', tip: '偷油鼠得手就往墨洼里钻，先把墨砸干净，它就没处跑', left: 1820, right: 2880,
      waves: [
        [{ kind: 'rat', x: 2560 }, { kind: 'shroom', x: 2440 }],
        [{ kind: 'rat', x: 2620 }, { kind: 'tadpole', x: 2480 }, { kind: 'tadpole', x: 1920 }],
        [{ kind: 'rat', x: 2640 }, { kind: 'rat', x: 1900 }, { kind: 'jar', x: 2560, y: -112 }],
      ],
    },
    {
      title: '朱漆门', tip: '两扇从两边夹过来时跳开，让它们自己撞上；要一起放倒', left: 3240, right: 4340,
      waves: [
        [{ kind: 'guard', x: 4060 }, { kind: 'guard', x: 3300 }],
        [{ kind: 'guard', x: 4120 }, { kind: 'guard', x: 3310 }, { kind: 'tadpole', x: 4000 }, { kind: 'tadpole', x: 3400 }],
      ],
    },
    {
      title: '临摹阁', tip: '它专抄你刚使的那一招。身外身、定身法这些太难，它一看就傻眼', left: 4700, right: 5840, leak: 420,
      waves: [
        [{ kind: 'copycat', x: 5500 }],
        [{ kind: 'copycat', x: 5560 }, { kind: 'rat', x: 5400 }, { kind: 'tadpole', x: 4800 }],
        [{ kind: 'guard', x: 5600 }, { kind: 'guard', x: 4770 }, { kind: 'copycat', x: 5480 }],
      ],
    },
    {
      // 不设平台：点睛要靠跳起来打，不能站在台子上等
      title: '点睛台', tip: '认得他写的字，就知道往哪躲。把墨洼砸干净，他就写不出来了', left: 6360, right: 7480, boss: true,
      waves: [[{ kind: 'brush', x: 7160 }]],
    },
  ],
}

const ridgeFences = [7200, 7960, 8440, 9200, 10360, 11100]

/** 第四关。站在地上谁也吹不动，离了地什么都吹得动。难度从这里陡增，而且是固定的，打不过就练了再来 */
export const kiteRidge: StageDef = {
  id: 'ridge', name: '纸鸢岭', width: 12720, start: 160,
  advice: 32, power: { hp: 10, damage: 25 }, fortune: 0.3,
  fierce: { pace: 0.6, windup: 0.9, melee: 3 },
  par: { hurt: [900, 2200], frames: 60 * 480 },
  reward: { 甲: 180, 乙: 120, 丙: 80 },
  steles: [],
  // 依次是山脚、竹骨谷、悬索栈道、岭上
  zones: [{ left: 0, right: 1960 }, { left: 2000, right: 3480 }, { left: 3520, right: 5000 }, { left: 5040, right: 12720 }],
  platforms: [
    { x: 760, y: -112, w: 180 },
    { x: 2480, y: -112, w: 190 }, { x: 2900, y: -112, w: 190 },
    // 后两块高的要借气流才上得去
    { x: 3900, y: -112, w: 180 }, { x: 4170, y: -270, w: 200 }, { x: 4570, y: -270, w: 200 },
    { x: 5480, y: -112, w: 190 }, { x: 6060, y: -112, w: 190 },
  ],
  vents: [1000, 4110, 4510, 5880, 9360, 11700, 12300].map((x) => ({ x, w: 120 })),
  spawns: [],
  stations: [
    { id: 'low', x: 1640, name: '竹骨谷', prompt: '走下路。背风，篾骨将守着，掉「竹骨」' },
    { id: 'high', x: 1820, name: '悬索栈道', prompt: '走上路。风大，牵线童守着，掉「牵线」' },
  ],
  sections: [
    {
      title: '放鸢坡', tip: '离了地才会被风吹走，等起风了再把妖怪挑起来', left: 420, right: 1520, gust: 420,
      waves: [
        [{ kind: 'swallow', x: 1160 }, { kind: 'swallow', x: 1280 }, { kind: 'swallow', x: 1400 }],
        [{ kind: 'weasel', x: 1300 }, { kind: 'heron', x: 1200 }, { kind: 'swallow', x: 1120 }, { kind: 'swallow', x: 520 }],
        [{ kind: 'weasel', x: 1320, elite: 'swift' }, { kind: 'swallow', x: 1100 }, { kind: 'swallow', x: 1200 }, { kind: 'swallow', x: 520 }],
      ],
    },
    {
      title: '竹骨谷', tip: '篾骨将站着硬，离了地就散架，挑山一挑就起', left: 2240, right: 3340, route: 'low',
      waves: [
        [{ kind: 'bamboo', x: 3060, frail: 0.75 }],
        [{ kind: 'bamboo', x: 3100, frail: 0.75 }, { kind: 'weasel', x: 3180 }, { kind: 'swallow', x: 2960 }, { kind: 'swallow', x: 2340 }],
        [{ kind: 'bamboo', x: 3100, elite: 'shell', frail: 0.5 }, { kind: 'weasel', x: 2350 }, { kind: 'swallow', x: 2960 }, { kind: 'swallow', x: 3040 }],
      ],
    },
    {
      title: '悬索栈道', tip: '纸鹰打不死，去割牵线童手里的线', left: 3760, right: 4860, route: 'high', gust: 300,
      dews: [{ x: 4270, y: -270 }, { x: 4670, y: -270 }],
      waves: [
        [{ kind: 'flyer', x: 4600 }, { kind: 'swallow', x: 4420 }, { kind: 'swallow', x: 4500 }],
        [{ kind: 'flyer', x: 4640 }, { kind: 'flyer', x: 3850 }, { kind: 'weasel', x: 4540 }, { kind: 'swallow', x: 4460 }],
        [{ kind: 'weasel', x: 4560, elite: 'blast' }, { kind: 'flyer', x: 4700 }, { kind: 'flyer', x: 3850 }, { kind: 'swallow', x: 4420 }, { kind: 'swallow', x: 4480 }],
      ],
    },
    {
      // 没走的那条路上的小怪，头一波先单独见一面。断线鸢只露一面，打跑为止，所以不写 boss
      title: '晒鸢场', tip: '先认认脸：跳过它甩来的线，回头打线轴', left: 5300, right: 6440, gust: 360,
      waves: [
        [{ kind: 'flyer', x: 6140 }, { kind: 'swallow', x: 6020 }, { kind: 'swallow', x: 5400 }],
        [{ kind: 'bamboo', x: 6160, frail: 0.75 }, { kind: 'flyer', x: 5410 }, { kind: 'weasel', x: 6240 }, { kind: 'swallow', x: 6040 }],
        [{ kind: 'kite', x: 6120, flees: true }],
      ],
      alt: [
        [{ kind: 'bamboo', x: 6140, frail: 0.75 }, { kind: 'swallow', x: 6000 }, { kind: 'swallow', x: 5400 }],
        [{ kind: 'bamboo', x: 6160, frail: 0.75 }, { kind: 'flyer', x: 5410 }, { kind: 'weasel', x: 6240 }, { kind: 'swallow', x: 6040 }],
        [{ kind: 'kite', x: 6120, flees: true }],
      ],
    },
    {
      title: '追风脊', tip: '别回头，跑！竹篱跳过去，纸鸢从底下钻', left: 6800, right: 11300,
      waves: [],
      chase: {
        // 竹篱要跳、散鸢不能跳，交替着来。顺风里跑着满跳一次，光脚约 360 远，穿了快鞋能到 435。
        // 跳过竹篱之后，下一群散鸢至少隔 400，下一道竹篱至少隔 480，落了地还来得及看清
        fences: ridgeFences,
        flocks: [7600, 8840, 10760],
        swoops: [9760],
        bells: [
          ...ridgeFences.map((x) => ({ x, y: 118 })),
          ...[70, 112, 154, 196, 238, 280].map((y) => ({ x: 9360, y })),
        ],
      },
    },
    {
      title: '摘星台', tip: '线轴落地就是机会。它要冲天，就把线拽回来', left: 11440, right: 12560, boss: true, gust: 480,
      waves: [[{ kind: 'kite', x: 12240 }]],
    },
  ],
}

export const stages = { home, dojo, cloud: cloudTerrace, ferry: sunkenFerry, mural: lanternMural, ridge: kiteRidge }
export type StageId = keyof typeof stages
/** 闯关的先后顺序 */
export const journey = ['cloud', 'ferry', 'mural', 'ridge'] as const satisfies readonly StageId[]
export type LevelId = (typeof journey)[number]

/** 走某条路一共要过哪几段。没选路之前先按下路算，两条一样长 */
export const pathOf = (stage: StageDef, route: Route | null = null) => stage.sections.filter((s) => !s.route || s.route === (route ?? 'low'))

/** 照实际走的路数，已经走完几段了 */
export function stepOf(stage: StageDef, { section, route }: { section: number; route: Route | null }): number {
  const path = pathOf(stage, route)
  const at = path.indexOf(stage.sections[section])
  return at < 0 ? path.length : at
}

/** 这一段的波次，走上路来的可能是另一份 */
export const wavesOf = (section: Section, route: Route | null = null) => (route === 'high' && section.alt) || section.waves

const usualPar: Par = { hurt: [120, 320], frames: 60 * 300 }

/** 评价看三件事：用时、受伤、倒下次数（打到一半重来也算） */
export function gradeRun(run: { frames: number; damageTaken: number; deaths: number }, par = usualPar): Grade {
  if (run.deaths === 0 && run.damageTaken <= par.hurt[0] && run.frames <= par.frames) return '甲'
  return run.deaths <= 1 && run.damageTaken <= par.hurt[1] ? '乙' : '丙'
}
