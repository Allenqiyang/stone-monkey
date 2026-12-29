import { readBag, type Bag } from '../core/gear'
import { defaultMoves, type MoveDef, type MoveId } from '../core/moves'
import type { Hero } from '../core/skills'
import type { Grade, LevelId } from '../core/stage'
import { defaultTuning, type Tuning } from '../core/tuning'

// 招式结构变过，旧版参数不再适用
const KEY = 'stone-monkey:feel:v2'
const HERO_KEY = 'stone-monkey:hero:v1'

export interface Feel {
  tuning: Tuning
  moves: Record<MoveId, MoveDef>
}

/** 只覆盖已有的数字字段。旧存档缺字段或多字段都不会出错 */
export function assignNumbers(target: object, source: unknown) {
  if (typeof source !== 'object' || source === null) return
  const to = target as Record<string, unknown>
  const from = source as Record<string, unknown>
  for (const key of Object.keys(to)) {
    const value = from[key]
    if (typeof to[key] === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) to[key] = value
    } else if (typeof to[key] === 'object' && to[key] !== null) assignNumbers(to[key], value)
  }
}

function load(key: string, target: object) {
  try {
    assignNumbers(target, JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    // 存档损坏时使用默认值
  }
}

/** 早期存档会把全部参数整份存下，这里把当时的默认移速换成新的 */
const oldSpeed = { walkSpeed: 3.4, runSpeed: 6.2, groundAccel: 1.1 }

export function loadFeel(feel: Feel) {
  load(KEY, feel)
  const { move } = feel.tuning
  for (const key of Object.keys(oldSpeed) as (keyof typeof oldSpeed)[]) {
    if (move[key] === oldSpeed[key]) move[key] = defaultTuning.move[key]
  }
}

/** 只保留与默认值不同的数字，这样以后调整默认手感时不会被旧存档盖住 */
export function changedNumbers(target: object, base: object): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(target)) {
    const origin = (base as Record<string, unknown>)[key]
    if (typeof value === 'number' && value !== origin) out[key] = value
    else if (typeof value === 'object' && value !== null && typeof origin === 'object' && origin !== null) {
      const inner = changedNumbers(value, origin)
      if (Object.keys(inner).length > 0) out[key] = inner
    }
  }
  return out
}

export const loadHero = (hero: Hero) => load(HERO_KEY, hero)

/** 只存成长进度，灵力、怒气和冷却每次重新开始 */
export const saveHero = ({ level, xp, points, ranks }: Hero) =>
  localStorage.setItem(HERO_KEY, JSON.stringify({ level, xp, points, ranks }))

export const saveFeel = ({ tuning, moves }: Feel) =>
  localStorage.setItem(KEY, JSON.stringify(changedNumbers({ tuning, moves }, { tuning: defaultTuning, moves: defaultMoves })))

export function resetFeel(feel: Feel) {
  assignNumbers(feel, { tuning: defaultTuning, moves: defaultMoves })
  localStorage.removeItem(KEY)
}

/** 第一关沿用最早的键名，旧纪录不会丢 */
const bestKey = (id: LevelId) => (id === 'cloud' ? 'stone-monkey:best:v1' : `stone-monkey:best:v1:${id}`)

export interface Best {
  frames: number
  grade: Grade
}

export function loadBest(id: LevelId): Best | null {
  try {
    return JSON.parse(localStorage.getItem(bestKey(id)) ?? 'null')
  } catch {
    return null
  }
}

const order: Grade[] = ['甲', '乙', '丙']

/** 先比评价，再比用时。刷新纪录时返回 true */
export function saveBest(id: LevelId, next: Best): boolean {
  const old = loadBest(id)
  const better = !old || order.indexOf(next.grade) < order.indexOf(old.grade) || (next.grade === old.grade && next.frames < old.frames)
  if (better) localStorage.setItem(bestKey(id), JSON.stringify(next))
  return better
}

const BAG_KEY = 'stone-monkey:gear:v1'

export function loadBag(): Bag {
  try {
    return readBag(JSON.parse(localStorage.getItem(BAG_KEY) ?? 'null'))
  } catch {
    return readBag(null)
  }
}

export const saveBag = (bag: Bag) => localStorage.setItem(BAG_KEY, JSON.stringify(bag))

const ABYSS_KEY = 'stone-monkey:abyss:v1'
const DIVE_KEY = 'stone-monkey:dive:v1'

/** 无底洞的纪录：打通过的最深一层，和下过几趟 */
export interface AbyssRecord {
  best: number
  runs: number
}

export function loadAbyss(): AbyssRecord {
  const record = { best: 0, runs: 0 }
  load(ABYSS_KEY, record)
  return record
}

/** 记下这一趟。刷新最深纪录时返回 true */
export function saveAbyss(cleared: number): boolean {
  const { best, runs } = loadAbyss()
  localStorage.setItem(ABYSS_KEY, JSON.stringify({ best: Math.max(best, cleared), runs: runs + 1 }))
  return cleared > best
}

/** 还没走完的一趟。页面被关掉时，下次打开按此刻离开来结算 */
export function saveDive(dive: { sand: number; cleared: number } | null) {
  if (dive) localStorage.setItem(DIVE_KEY, JSON.stringify(dive))
  else localStorage.removeItem(DIVE_KEY)
}

export function takeLostDive() {
  const lost = { sand: 0, cleared: 0 }
  if (localStorage.getItem(DIVE_KEY) === null) return null
  load(DIVE_KEY, lost)
  saveDive(null)
  return { sand: Math.max(0, Math.floor(lost.sand)), cleared: Math.max(0, Math.floor(lost.cleared)) }
}
