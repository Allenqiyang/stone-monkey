import type { AttackId } from './attacks'
import type { GlyphId } from './brush'
import type { CopyId } from './copying'
import type { DropRule } from './gear'
import type { Facing } from './geometry'
import type { Hitbox } from './moves'

export type EnemyKind = 'dummy' | 'shroom' | 'jar' | 'vine' | 'brute' | 'bell' | 'heron' | 'puffer' | 'catfish' | 'lotus' | 'clam' | 'tadpole' | 'rat' | 'guard' | 'copycat' | 'brush' | 'swallow' | 'weasel' | 'flyer' | 'bamboo' | 'kite'

export interface EnemyDef {
  name: string
  /** Infinity 表示打不死，用来练连招 */
  hp: number
  /** 体重，越重越难击退 */
  weight: number
  xp: number
  speed: number
  /** 韧性：打空之前不会被打断，0 表示没有霸体 */
  poise: number
  /** 转身需要的帧数，越大越笨 */
  turnFrames: number
  body: Hitbox
  boss?: boolean
  /** 平时悬浮在多高的位置，被打中才会掉下来 */
  hover?: number
  /** 打倒直接得到的灵砂 */
  bounty: number
  /** 掉哪套装备，不写就什么也不掉。仙品的权重要压得很低，tests/loot.test.ts 会算产出并卡住上限 */
  drop?: DropRule
  /** 在无底洞的小怪队伍里怎么出场，不写就不会混在队伍里 */
  squad?: SquadRule
  /** Boss 召来的帮手，第二次的搭配更难缠 */
  helpers?: [first: EnemyKind[], second: EnemyKind[]]
  /**
   * 身形太重的 Boss 才有的体力关口：跌破时强行挣脱眩晕，放出对应的招。保证每一局都能见到。
   * 有关口的都打不出硬直，关口没闯完之前也不会倒下
   */
  gates?: [life: number, act: AttackId][]
}

export interface SquadRule {
  /** 占一波预算的多少，以及从第几层开始出现 */
  cost: number
  from: number
  /** 同一波最多几只 */
  most: number
  /** 大块头，一波里只出一只 */
  heavy?: boolean
  /** 当不了妖将 */
  meek?: boolean
  /** 要有同伙可照应，不会单独出现 */
  escort?: boolean
  /** 成对出场：cost 是一对的价钱，占两个位置，most 也按对数算 */
  pair?: boolean
}

/** 加一种敌人：数据写在这里，招式在 attacks.ts，脾气在 brains.ts，长相在 render/enemy.ts 和 render/looks.ts。漏了哪处都过不了类型检查 */
export const enemyDefs: Record<EnemyKind, EnemyDef> = {
  dummy: { name: '木桩', hp: Infinity, weight: 1, xp: 0, speed: 0, poise: 0, turnFrames: 0, body: { x: -24, y: -92, w: 48, h: 92 }, bounty: 0 },
  shroom: {
    name: '菇伞童', hp: 150, weight: 0.88, xp: 14, speed: 2.3, poise: 0, turnFrames: 0, body: { x: -28, y: -66, w: 56, h: 66 },
    bounty: 1, drop: { theme: 'shroom', chance: 0.2, count: 1, weights: [62, 29, 9, 0] }, squad: { cost: 1, from: 1, most: 4 },
  },
  jar: {
    name: '瓮中灵', hp: 170, weight: 1, xp: 20, speed: 1.7, poise: 0, turnFrames: 6, body: { x: -30, y: -84, w: 60, h: 84 },
    bounty: 2, drop: { theme: 'jar', chance: 0.3, count: 1, weights: [54, 34, 12, 0] }, squad: { cost: 1.5, from: 1, most: 2 },
  },
  vine: {
    name: '缠根藤', hp: 210, weight: 1.15, xp: 26, speed: 0.5, poise: 0, turnFrames: 10, body: { x: -27, y: -98, w: 54, h: 98 },
    bounty: 2, drop: { theme: 'vine', chance: 0.32, count: 1, weights: [52, 35, 13, 0] }, squad: { cost: 1.8, from: 2, most: 2 },
  },
  brute: {
    name: '苔石魈', hp: 640, weight: 1.4, xp: 60, speed: 1, poise: 95, turnFrames: 46, body: { x: -44, y: -116, w: 88, h: 116 },
    bounty: 4, drop: { theme: 'brute', chance: 0.75, count: 1, weights: [30, 45, 25, 0] }, squad: { cost: 3.8, from: 4, most: 1, heavy: true },
  },
  bell: {
    name: '哑钟', hp: 1700, weight: 2.6, xp: 160, speed: 1.3, poise: 190, turnFrames: 18, boss: true, body: { x: -58, y: -150, w: 116, h: 150 },
    bounty: 20, drop: { theme: 'bell', chance: 1, count: 3, weights: [0, 58, 40.2, 1.8] }, helpers: [['shroom', 'shroom'], ['jar', 'shroom']],
  },
  // ---- 第二关，敌人更难缠，掉落也更好 ----
  heron: {
    name: '蓑衣鹭', hp: 230, weight: 1, xp: 34, speed: 2.5, poise: 0, turnFrames: 16, body: { x: -25, y: -106, w: 50, h: 106 },
    bounty: 3, drop: { theme: 'heron', chance: 0.38, count: 1, weights: [42, 44, 13.8, 0.2] }, squad: { cost: 2.1, from: 3, most: 2 },
  },
  puffer: {
    name: '鼓灯鲀', hp: 130, weight: 0.72, xp: 26, speed: 2.1, poise: 0, turnFrames: 0, hover: 98, body: { x: -30, y: -56, w: 60, h: 56 },
    bounty: 2, drop: { theme: 'puffer', chance: 0.3, count: 1, weights: [46, 41, 12.8, 0.2] }, squad: { cost: 1.3, from: 3, most: 3, meek: true },
  },
  catfish: {
    name: '拖锚鲶', hp: 700, weight: 1.5, xp: 72, speed: 1.15, poise: 115, turnFrames: 40, body: { x: -48, y: -112, w: 96, h: 112 },
    bounty: 6, drop: { theme: 'catfish', chance: 0.85, count: 1, weights: [22, 54, 23.5, 0.5] }, squad: { cost: 4.2, from: 6, most: 1, heavy: true },
  },
  lotus: {
    name: '莲灯婆', hp: 180, weight: 0.92, xp: 40, speed: 1.9, poise: 0, turnFrames: 6, body: { x: -28, y: -88, w: 56, h: 88 },
    bounty: 3, drop: { theme: 'lotus', chance: 0.45, count: 1, weights: [38, 45, 16.7, 0.3] }, squad: { cost: 1.9, from: 6, most: 1, meek: true, escort: true },
  },
  clam: {
    name: '吞灯老蜃', hp: 2600, weight: 3, xp: 320, speed: 1.4, poise: 380, turnFrames: 20, boss: true, body: { x: -76, y: -124, w: 152, h: 124 },
    bounty: 45, drop: { theme: 'clam', chance: 1, count: 3, weights: [0, 58, 40.2, 1.8] }, helpers: [['puffer', 'puffer'], ['lotus', 'heron']],
    gates: [[0.72, 'summon'], [0.5, 'mirage'], [0.35, 'summon']],
  },
  // ---- 第三关的墨妖 ----
  tadpole: {
    name: '墨蝌蚪', hp: 140, weight: 0.8, xp: 24, speed: 2.4, poise: 0, turnFrames: 0, body: { x: -26, y: -54, w: 52, h: 54 },
    bounty: 2, drop: { theme: 'tadpole', chance: 0.26, count: 1, weights: [44, 43, 12.8, 0.2] }, squad: { cost: 1.3, from: 7, most: 3 },
  },
  rat: {
    name: '偷油鼠', hp: 170, weight: 0.85, xp: 40, speed: 3.4, poise: 0, turnFrames: 0, body: { x: -26, y: -60, w: 52, h: 60 },
    bounty: 4, drop: { theme: 'rat', chance: 0.42, count: 1, weights: [40, 45, 14.7, 0.3] }, squad: { cost: 1.8, from: 8, most: 1, meek: true },
  },
  guard: {
    name: '门神', hp: 330, weight: 1.2, xp: 48, speed: 1.5, poise: 60, turnFrames: 22, body: { x: -32, y: -112, w: 64, h: 112 },
    bounty: 4, drop: { theme: 'guard', chance: 0.4, count: 1, weights: [36, 47, 16.7, 0.3] }, squad: { cost: 4.4, from: 10, most: 1, heavy: true, meek: true, pair: true },
  },
  copycat: {
    name: '临摹生', hp: 420, weight: 1, xp: 70, speed: 3.2, poise: 70, turnFrames: 8, body: { x: -20, y: -82, w: 40, h: 82 },
    bounty: 6, drop: { theme: 'copycat', chance: 0.75, count: 1, weights: [22, 54, 23.5, 0.5] }, squad: { cost: 2.6, from: 12, most: 1 },
  },
  brush: {
    name: '秃笔翁', hp: 3000, weight: 3.2, xp: 480, speed: 1.5, poise: 300, turnFrames: 18, boss: true, body: { x: -52, y: -168, w: 104, h: 168 },
    bounty: 50, drop: { theme: 'brush', chance: 1, count: 3, weights: [0, 58, 40.2, 1.8] }, helpers: [['tadpole', 'tadpole'], ['rat', 'tadpole']],
    gates: [[0.75, 'summon'], [0.5, 'dragon'], [0.35, 'summon'], [0.2, 'dragon']],
  },
  // ---- 第四关，难度从这里陡增 ----
  swallow: {
    name: '沙燕', hp: 120, weight: 0.7, xp: 40, speed: 3, poise: 0, turnFrames: 0, hover: 150, body: { x: -28, y: -40, w: 56, h: 40 },
    bounty: 3, drop: { theme: 'swallow', chance: 0.12, count: 1, weights: [44, 43, 12.8, 0.2] }, squad: { cost: 1.3, from: 13, most: 3 },
  },
  weasel: {
    name: '风囊鼬', hp: 200, weight: 0.9, xp: 60, speed: 2.6, poise: 0, turnFrames: 8, body: { x: -27, y: -66, w: 54, h: 66 },
    bounty: 5, drop: { theme: 'weasel', chance: 0.26, count: 1, weights: [40, 45, 14.7, 0.3] }, squad: { cost: 1.7, from: 14, most: 1 },
  },
  flyer: {
    name: '牵线童', hp: 190, weight: 0.9, xp: 75, speed: 2.4, poise: 0, turnFrames: 6, body: { x: -22, y: -72, w: 44, h: 72 },
    bounty: 6, drop: { theme: 'flyer', chance: 0.3, count: 1, weights: [36, 47, 16.7, 0.3] }, squad: { cost: 2.3, from: 16, most: 1, meek: true },
  },
  bamboo: {
    name: '篾骨将', hp: 720, weight: 1.3, xp: 120, speed: 1.1, poise: 110, turnFrames: 34, body: { x: -42, y: -124, w: 84, h: 124 },
    bounty: 9, drop: { theme: 'bamboo', chance: 0.55, count: 1, weights: [22, 54, 23.5, 0.5] }, squad: { cost: 4.3, from: 18, most: 1, heavy: true },
  },
  kite: {
    // 身体只算龙头。悬着的时候普攻一到四够不着，如意砸、挑山、撼岳站在地上就够得着
    name: '断线鸢', hp: 2800, weight: 3, xp: 900, speed: 2.2, poise: 320, turnFrames: 14, boss: true, hover: 124, body: { x: -55, y: -96, w: 110, h: 96 },
    bounty: 80, drop: { theme: 'kite', chance: 1, count: 3, weights: [0, 54, 43, 3], deep: [0, 58, 40.2, 1.8] }, helpers: [['swallow', 'swallow'], ['weasel', 'swallow', 'swallow']],
    gates: [[0.75, 'summon'], [0.5, 'soar'], [0.35, 'summon'], [0.2, 'soar']],
  },
}

/** flat 是门神倒下后剩的那圈白描轮廓：打不到，也还不算倒下 */
export type EnemyState = 'idle' | 'stun' | 'down' | 'flat' | 'dead'

/** 妖将的词条：疾、甲、爆、分 */
export type Affix = 'swift' | 'shell' | 'blast' | 'split'

/** 偷油鼠能偷走的东西 */
export type Booty = 'fury' | 'mp'

export interface Enemy {
  id: number
  kind: EnemyKind
  home: number
  x: number
  y: number
  vx: number
  vy: number
  /** 自主行走速度，与击退速度分开计算 */
  walk: number
  facing: 1 | -1
  grounded: boolean
  state: EnemyState
  stun: number
  hitstop: number
  juggle: number
  bounced: boolean
  /** 正被赶月的最后一棍往下砸 */
  plunge: boolean
  hp: number
  /** 体力上限，受关卡强度影响 */
  maxHp: number
  /** 体力归零后等落地才消散 */
  dying: boolean
  deadTimer: number
  /** 定身剩余帧数，以及定身期间积攒的击退 */
  bound: number
  storedX: number
  storedY: number

  /** 是否已经发现玩家 */
  alert: boolean
  act: AttackId | null
  actFrame: number
  /** 本次出招的实际前摇，受难度影响 */
  windup: number
  cooldown: number
  /** 已出招次数，用来轮换招式 */
  count: number
  /** 本次出招是否已经碰到玩家，以及误伤过的同伙 */
  struck: boolean
  trampled: number[]
  aimX: number
  turning: number
  poise: number
  /** 距离上次挨打的帧数，久了韧性会恢复 */
  calm: number
  dizzy: number
  /** 起身后的短暂无敌，避免被一直压着打 */
  safe: number
  /** Boss 进入第二阶段，以及已召唤的次数 */
  rage: boolean
  summons: number
  /** 缠藤套装：再过多少帧被缠在半空 */
  snag: number
  /** 灯罩剩余的耐久，打碎之前不掉体力也不会被打断 */
  shield: number
  /** 蓑衣鹭连续架住的次数，攒够就反击 */
  blocks: number
  /** 莲灯婆正在给谁撑灯 */
  ally: number
  /** 抛锚已经勾住玩家，正在往回拽 */
  reeling: boolean
  /** 蜃景中的幻身，一碰就散 */
  phantom: boolean
  /** 蜃景剩余帧，真身和幻身都会计时 */
  veil: number
  /** 沉锚套装：正被玩家拽过去的剩余帧 */
  tug: number
  /** 已经闯过几道体力关口，以及刚从眩晕里醒来、韧性更稳的剩余帧 */
  gate: number
  steady: number
  /** 妖将的词条和体型。普通小怪体型为 1 */
  elite: Affix | null
  size: number
  /** 三昧真火：还要烧多少帧 */
  burn: number
  /** 偷油鼠：偷到了什么。有赃物就只顾着逃 */
  loot: { what: Booty; amount: number } | null
  /** 偷油鼠正往哪一洼墨里钻，0 是自己掏洞；秃笔翁正蘸哪一洼。以及老鼠被堵在场边多少帧了 */
  hole: number
  cornered: number
  /** 门神：另一扇的编号；自己成了轮廓的话还能留多少帧；以及补没补过 */
  mate: number
  outline: number
  mended: boolean
  /** 临摹生：刚看来的一招和多久后忘掉、正抄着的一招、多久之内不会再傻眼 */
  memo: CopyId | null
  memoLeft: number
  copy: CopyId | null
  wise: number
  /** 抄来的招和写字，判定和收招的时长随内容变。不写就按招式表 */
  span: { active: number; recovery: number } | null
  /** 秃笔翁：笔里还有几格墨、断墨之后找了多少帧、上一次写的（或正在写的）是哪个字 */
  ink: number
  thirst: number
  glyph: GlyphId | null
  /** 沙燕掠地、断线鸢俯冲的弯弧：从哪飞到哪，两头和最低处各在多高 */
  arc: { from: number; to: number; top: number; low: number } | null
  /** 这一次浮空已经被风送去撞过同伙 */
  lent: boolean
  /** 被石猴带的风掀飞，正往哪边去。不用刮阵风也撞得疼同伙 */
  gusted: Facing | 0
  /** 风囊鼬破了皮囊正在乱窜：还窜多久、往哪边、从哪里窜起 */
  loose: { left: number; dir: Facing; from: number } | null
  /** 牵线童放着的纸鹰；断了线的话，还要多久才扎得好下一只 */
  hawk: Hawk | null
  twine: number
  /** 篾骨将落地后还扎稳多少帧，这段时间挑不动 */
  braced: number
  /** 断线鸢出招的盘算和穿拱的路线 */
  kite: Kite | null
  /** 打跑为止的那一只；正在飞走的话，还有多少帧飞出去 */
  flees: boolean
  away: number
}

/**
 * 断线鸢：甩线之后又出了几招、上一招是什么；甩线落空，是不是憋着要立刻俯冲；穿拱的路线，等距的一串点。见 kite.ts。
 * again 是俯冲的第二趟；spent 是刚从天上被拽下来，躺到醒来为止；rain 是脱手后的纸鸢雨下了多久、每排缺口在哪。见 soar.ts
 */
export interface Kite {
  since: number
  last: AttackId | null
  vexed: boolean
  path: { x: number; y: number }[] | null
  again: boolean
  spent: boolean
  rain: { t: number; gaps: number[] } | null
  /** 追逐时飞在前头的那一只：不走脾气，怎么飞由 chase.ts 管，打不到 */
  lead: boolean
}

/** 牵线童放的纸鹰：此刻飞在哪、要扑的那片地面多高、这一回是不是已经扑过一次。怎么飞见 flyer.ts */
export interface Hawk {
  x: number
  y: number
  floor: number
  again: boolean
}
/** 纸鹰平时悬在他头顶多高 */
export const PERCH = 134
export const newHawk = (x: number, y: number): Hawk => ({ x, y: y - PERCH, floor: 0, again: false })

export interface Spawn {
  kind: EnemyKind
  x: number
  /** 出生高度，站在平台上时为负数 */
  y?: number
  elite?: Affix
  /** 体力打几折。本来就厚的再当妖将，翻上两倍就成磨血了 */
  frail?: number
  /** 只露一面：体力只有三成，没有关口也不发怒，打空了就飞走 */
  flees?: boolean
}

/** 妖将的体力和体型倍率。Boss 带词条时体型不变 */
const ELITE_HP = 2.1
const ELITE_SIZE = 1.24
/** 只露一面的那一只，体力是平时的几成 */
const FLEE_HP = 0.3
/** 「甲」：开场就罩着的厚壳，占体力的比例 */
const SHELL = 0.35

export function spawnEnemy(id: number, s: Spawn, tough = 1): Enemy {
  const def = enemyDefs[s.kind]
  const leader = !!s.elite && !def.boss
  const hp = Math.round(def.hp * tough * (leader ? ELITE_HP : 1) * (s.flees ? FLEE_HP : 1) * (s.frail ?? 1))
  return {
    id, kind: s.kind, home: s.x, x: s.x, y: s.y ?? -(def.hover ?? 0), vx: 0, vy: 0, walk: 0, facing: -1, grounded: !def.hover,
    state: 'idle', stun: 0, hitstop: 0, juggle: 0, bounced: false, plunge: false,
    hp, maxHp: hp, dying: false, deadTimer: 0, bound: 0, storedX: 0, storedY: 0,
    alert: false, act: null, actFrame: 0, windup: 0, cooldown: 0, count: 0, struck: false, trampled: [],
    aimX: s.x, turning: 0, poise: def.poise, calm: 0, dizzy: 0, safe: 0,
    rage: false, summons: 0, snag: 0, shield: s.elite === 'shell' ? Math.round(hp * SHELL) : 0, blocks: 0, ally: 0, reeling: false, phantom: false, veil: 0, tug: 0, gate: 0, steady: 0,
    elite: s.elite ?? null, size: leader ? ELITE_SIZE : 1, burn: 0, loot: null, hole: 0, cornered: 0,
    mate: 0, outline: 0, mended: false, memo: null, memoLeft: 0, copy: null, wise: 0, span: null, ink: 3, thirst: 0, glyph: null, arc: null, lent: false, gusted: 0, loose: null,
    hawk: s.kind === 'flyer' ? newHawk(s.x, s.y ?? 0) : null, twine: 0, braced: 0,
    kite: s.kind === 'kite' ? { since: 0, last: null, vexed: false, path: null, again: false, spent: false, rain: null, lead: false } : null,
    flees: !!s.flees, away: 0,
  }
}
