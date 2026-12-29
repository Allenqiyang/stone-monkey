import type { AttackId } from './attacks'
import type { Hitbox } from './moves'

export type EnemyKind = 'dummy' | 'shroom' | 'jar' | 'vine' | 'brute' | 'bell' | 'heron' | 'puffer' | 'catfish' | 'lotus' | 'clam'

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
}

export const enemyDefs: Record<EnemyKind, EnemyDef> = {
  dummy: { name: '木桩', hp: Infinity, weight: 1, xp: 0, speed: 0, poise: 0, turnFrames: 0, body: { x: -24, y: -92, w: 48, h: 92 } },
  shroom: { name: '菇伞童', hp: 150, weight: 0.88, xp: 14, speed: 2.3, poise: 0, turnFrames: 0, body: { x: -28, y: -66, w: 56, h: 66 } },
  jar: { name: '瓮中灵', hp: 170, weight: 1, xp: 20, speed: 1.7, poise: 0, turnFrames: 6, body: { x: -30, y: -84, w: 60, h: 84 } },
  vine: { name: '缠根藤', hp: 210, weight: 1.15, xp: 26, speed: 0.5, poise: 0, turnFrames: 10, body: { x: -27, y: -98, w: 54, h: 98 } },
  brute: { name: '苔石魈', hp: 640, weight: 1.4, xp: 60, speed: 1, poise: 95, turnFrames: 46, body: { x: -44, y: -116, w: 88, h: 116 } },
  bell: { name: '哑钟', hp: 1700, weight: 2.6, xp: 160, speed: 1.3, poise: 190, turnFrames: 18, boss: true, body: { x: -58, y: -150, w: 116, h: 150 } },
  // ---- 第二关 ----
  heron: { name: '蓑衣鹭', hp: 230, weight: 1, xp: 34, speed: 2.5, poise: 0, turnFrames: 16, body: { x: -25, y: -106, w: 50, h: 106 } },
  puffer: { name: '鼓灯鲀', hp: 130, weight: 0.72, xp: 26, speed: 2.1, poise: 0, turnFrames: 0, hover: 98, body: { x: -30, y: -56, w: 60, h: 56 } },
  catfish: { name: '拖锚鲶', hp: 700, weight: 1.5, xp: 72, speed: 1.15, poise: 115, turnFrames: 40, body: { x: -48, y: -112, w: 96, h: 112 } },
  lotus: { name: '莲灯婆', hp: 180, weight: 0.92, xp: 40, speed: 1.9, poise: 0, turnFrames: 6, body: { x: -28, y: -88, w: 56, h: 88 } },
  clam: { name: '吞灯老蜃', hp: 2600, weight: 3, xp: 320, speed: 1.4, poise: 380, turnFrames: 20, boss: true, body: { x: -76, y: -124, w: 152, h: 124 } },
}

export type EnemyState = 'idle' | 'stun' | 'down' | 'dead'

/** 妖将的词条：疾、甲、爆、分 */
export type Affix = 'swift' | 'shell' | 'blast' | 'split'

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
  /** 老蜃已经闯过几道体力关口，以及刚醒来时韧性更稳的剩余帧 */
  gate: number
  steady: number
  /** 妖将的词条和体型。普通小怪体型为 1 */
  elite: Affix | null
  size: number
  /** 三昧真火：还要烧多少帧 */
  burn: number
}

export interface Spawn {
  kind: EnemyKind
  x: number
  /** 出生高度，站在平台上时为负数 */
  y?: number
  elite?: Affix
}

/** 妖将的体力和体型倍率。Boss 带词条时体型不变 */
const ELITE_HP = 2.1
const ELITE_SIZE = 1.24
/** 「甲」：开场就罩着的厚壳，占体力的比例 */
const SHELL = 0.35

export function spawnEnemy(id: number, s: Spawn, tough = 1): Enemy {
  const def = enemyDefs[s.kind]
  const leader = !!s.elite && !def.boss
  const hp = Math.round(def.hp * tough * (leader ? ELITE_HP : 1))
  return {
    id, kind: s.kind, home: s.x, x: s.x, y: s.y ?? -(def.hover ?? 0), vx: 0, vy: 0, walk: 0, facing: -1, grounded: !def.hover,
    state: 'idle', stun: 0, hitstop: 0, juggle: 0, bounced: false,
    hp, maxHp: hp, dying: false, deadTimer: 0, bound: 0, storedX: 0, storedY: 0,
    alert: false, act: null, actFrame: 0, windup: 0, cooldown: 0, count: 0, struck: false, trampled: [],
    aimX: s.x, turning: 0, poise: def.poise, calm: 0, dizzy: 0, safe: 0,
    rage: false, summons: 0, snag: 0, shield: s.elite === 'shell' ? Math.round(hp * SHELL) : 0, blocks: 0, ally: 0, reeling: false, phantom: false, veil: 0, tug: 0, gate: 0, steady: 0,
    elite: s.elite ?? null, size: leader ? ELITE_SIZE : 1, burn: 0,
  }
}
