import { readBag, type Bag } from '../core/gear'
import { defaultMoves, type MoveDef, type MoveId } from '../core/moves'
import { newFeats, type Feats } from '../core/feats'
import type { Hero } from '../core/skills'
import { journey, type Grade, type LevelId } from '../core/stage'
import { defaultTuning, type Tuning } from '../core/tuning'
import type { Volumes } from '../render/scene'

/** 浏览器存不进去时（空间满了，或者禁用了存储）先记在这里，至少这次玩的时候不会丢 */
const memory = new Map<string, unknown>()
let failed = false
let tell: (() => void) | null = null

const complain = () => {
  if (!failed || !tell) return
  tell()
  tell = null
}

/** 登记存不进去时怎么告诉玩家，只说一次 */
export function onSaveFail(listener: () => void) {
  tell = listener
  complain()
}

/** 读出一份存档。没有、损坏或读不了都返回 null */
function read(key: string): unknown {
  if (memory.has(key)) return memory.get(key)
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

/** 有没有这份存档，损坏的也算有 */
function has(key: string) {
  if (memory.has(key)) return memory.get(key) !== null
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return false
  }
}

/** 写入一份存档，null 表示删掉。存不进去也不能让游戏停下来 */
function write(key: string, value: object | null) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value))
    else localStorage.removeItem(key)
    memory.delete(key)
  } catch {
    // 之后还会接着改的对象要复制一份
    memory.set(key, structuredClone(value))
    failed = true
    complain()
  }
}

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

/** 存档损坏时使用默认值 */
const load = (key: string, target: object) => assignNumbers(target, read(key))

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
export const saveHero = ({ level, xp, points, ranks, inner, bonus }: Hero) =>
  write(HERO_KEY, { level, xp, points, ranks, inner, bonus })

export const saveFeel = ({ tuning, moves }: Feel) =>
  write(KEY, changedNumbers({ tuning, moves }, { tuning: defaultTuning, moves: defaultMoves }))

export function resetFeel(feel: Feel) {
  assignNumbers(feel, { tuning: defaultTuning, moves: defaultMoves })
  write(KEY, null)
}

const VOLUME_KEY = 'stone-monkey:volume:v1'

/** 读出音乐和音效的音量。没存过的用默认值，超出范围的拉回来 */
export function loadVolumes(): Volumes {
  const volumes = { music: 0.5, sound: 0.5 }
  load(VOLUME_KEY, volumes)
  const clamp = (v: number) => Math.max(0, Math.min(1, v))
  return { music: clamp(volumes.music), sound: clamp(volumes.sound) }
}

export const saveVolumes = (volumes: Volumes) => write(VOLUME_KEY, volumes)

/** 第一关沿用最早的键名，旧纪录不会丢 */
const bestKey = (id: LevelId) => (id === 'cloud' ? 'stone-monkey:best:v1' : `stone-monkey:best:v1:${id}`)

export interface Best {
  frames: number
  grade: Grade
}

const order: Grade[] = ['甲', '乙', '丙']

/** 看不懂的纪录当作没有 */
export function loadBest(id: LevelId): Best | null {
  const best = read(bestKey(id)) as Partial<Best> | null
  if (typeof best?.frames !== 'number' || !order.includes(best.grade as Grade)) return null
  return best as Best
}

/** 先比评价，再比用时。刷新纪录时返回 true */
export function saveBest(id: LevelId, next: Best): boolean {
  const old = loadBest(id)
  const better = !old || order.indexOf(next.grade) < order.indexOf(old.grade) || (next.grade === old.grade && next.frames < old.frames)
  if (better) write(bestKey(id), next)
  return better
}

const BAG_KEY = 'stone-monkey:gear:v1'

export const loadBag = (): Bag => readBag(read(BAG_KEY))

export const saveBag = (bag: Bag) => write(BAG_KEY, bag)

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
  write(ABYSS_KEY, { best: Math.max(best, cleared), runs: runs + 1 })
  return cleared > best
}

const HUNT_KEY = 'stone-monkey:hunts:v1'

/** 换得来技能点的战绩。通关评价和最深层数就用各自的纪录，只有图谱另存一份 */
export function loadFeats(): Feats {
  const feats = newFeats()
  load(HUNT_KEY, feats.hunts)
  for (const id of journey) {
    const best = loadBest(id)
    if (best) feats.grades[id] = best.grade
  }
  feats.depth = loadAbyss().best
  return feats
}

export const saveHunts = ({ hunts }: Feats) => write(HUNT_KEY, hunts)

/** 还没走完的一趟。页面被关掉时，下次打开按此刻离开来结算 */
export function saveDive(dive: { sand: number; cleared: number } | null) {
  write(DIVE_KEY, dive)
}

export function takeLostDive() {
  const lost = { sand: 0, cleared: 0 }
  if (!has(DIVE_KEY)) return null
  load(DIVE_KEY, lost)
  saveDive(null)
  return { sand: Math.max(0, Math.floor(lost.sand)), cleared: Math.max(0, Math.floor(lost.cleared)) }
}
