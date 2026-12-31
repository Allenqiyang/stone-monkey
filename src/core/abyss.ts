import type { Boons, BoonId } from './boons'
import { enemyDefs, type Affix, type EnemyKind, type Spawn, type SquadRule } from './enemies'
import type { Platform, StageDef } from './stage'
import { VENT_HALF } from './wind'

/** 每一层的异象，决定这一层怎么打 */
export type Omen = 'calm' | 'rocks' | 'dark' | 'swarm' | 'elite' | 'gale' | 'boss'

export const omenDefs: Record<Omen, { name: string; tip: string; /** 清完这层的灵砂倍率 */ sand: number }> = {
  calm: { name: '寻常', tip: '没什么特别的，放手打', sand: 1 },
  rocks: { name: '落石', tip: '头顶的钟乳石会往下掉，引它去砸妖怪', sand: 1.3 },
  dark: { name: '灯灭', tip: '只看得清身边一圈，灵砂也多些', sand: 1.6 },
  swarm: { name: '妖潮', tip: '小妖成群，正好练连击', sand: 1.3 },
  elite: { name: '妖将', tip: '带头的格外难缠，打赢必掉装备', sand: 1.5 },
  gale: { name: '大风', tip: '阵风不停，把妖怪挑起来，让风送走', sand: 1.3 },
  boss: { name: '守洞', tip: '打赢了才算站稳这五层', sand: 2.5 },
}

export const affixDefs: Record<Affix, { glyph: string; tip: string }> = {
  swift: { glyph: '疾', tip: '走得快，出手也勤' },
  shell: { glyph: '甲', tip: '罩着一层厚壳，先打碎它' },
  blast: { glyph: '爆', tip: '倒地就炸，打完快躲开' },
  split: { glyph: '分', tip: '倒下会分出两只菇伞童' },
}

export interface Floor {
  depth: number
  omen: Omen
  affix: Affix | null
  stage: StageDef
}

/** 每五层一位守洞的 Boss，按这个顺序轮换。以后加 Boss 只在这里加一项 */
export const keepers: EnemyKind[] = ['bell', 'clam', 'brush', 'kite']
export const BOSS_EVERY = 5
export const isBossFloor = (depth: number) => depth % BOSS_EVERY === 0

/** 由种子推出的随机数。同一趟里，每一层都能单独算出来，所以下一层可以提前预告 */
export function dice(...seeds: number[]) {
  let a = seeds.reduce((sum, n) => (Math.imul(sum ^ (n + 0x9e3779b9), 0x85ebca6b) ^ (sum >>> 13)) >>> 0, 0x1f123bb5)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pickFrom = <T>(list: readonly T[], roll: () => number) => list[Math.min(list.length - 1, Math.floor(roll() * list.length))]

function shuffled<T>(list: readonly T[], roll: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * 越往下越硬、越疼，而且涨得越来越快：机缘会互相叠乘，得压得住。
 * 深处主要靠疼来为难人，体力涨得慢些，免得一层打太久
 */
const steep = (depth: number, a: number, b: number) => Math.exp(a * (depth - 1) + b * (depth - 1) ** 2)
export const depthPower = (depth: number) => ({ hp: steep(depth, 0.115, 0.0022), damage: steep(depth, 0.12, 0.003) })
/** Boss 本来就耐打，倍率收着一点 */
const bossPower = (depth: number) => {
  const { hp, damage } = depthPower(depth)
  return { hp: hp * 0.68, damage: damage ** 0.82 * 0.86 }
}
/** 头几层没有福缘，往后越深越容易出好东西：仙品主要靠往深处走 */
export const depthFortune = (depth: number) => Math.min(3, Math.max(0, depth - 4) * 0.1)

/** 清完一层给的灵砂，不含打怪掉的 */
export const floorSand = (depth: number, omen: Omen) => Math.round((3 + depth * 0.95) * omenDefs[omen].sand)
/** 头一回打通第 5、10、15……层的彩头 */
export const milestone = (depth: number) => (isBossFloor(depth) ? 40 * (depth / BOSS_EVERY) : 0)

interface Member extends SquadRule {
  kind: EnemyKind
}

/** 能混进队伍的小怪，浅处的、便宜的排在前面 */
const roster: Member[] = (Object.keys(enemyDefs) as EnemyKind[])
  .flatMap((kind) => enemyDefs[kind].squad ? [{ kind, ...enemyDefs[kind].squad }] : [])
  .sort((a, b) => a.from - b.from || a.cost - b.cost)
const MAX_WAVE = 5

/** 用一波的预算凑出一队妖怪 */
function squad(depth: number, budget: number, roll: () => number, only?: EnemyKind[]): EnemyKind[] {
  const out: EnemyKind[] = []
  const size = (m: Member) => (m.pair ? 2 : 1)
  const count = (m: Member) => out.filter((k) => k === m.kind).length / size(m)
  for (let left = budget; out.length < MAX_WAVE; ) {
    const fits = roster.filter((m) => {
      if (m.from > depth || m.cost > left + 0.3 || count(m) >= m.most || out.length + size(m) > MAX_WAVE) return false
      if (only) return only.includes(m.kind)
      if (m.heavy && out.some((k) => enemyDefs[k].squad?.heavy)) return false
      return !m.escort || out.length > 0
    })
    if (fits.length === 0) break
    const next = pickFrom(fits, roll)
    // 成对的紧挨着排，摆位置时正好一左一右
    for (let i = 0; i < size(next); i++) out.push(next.kind)
    left -= next.cost
  }
  return out.length > 0 ? out : ['shroom']
}

/** 石室的几种高台布局，横坐标以中线为准 */
const ledges: Platform[][] = [
  [],
  [{ x: -430, y: -112, w: 180 }, { x: 250, y: -112, w: 180 }],
  [{ x: -100, y: -120, w: 200 }],
  [{ x: -470, y: -106, w: 170 }, { x: 170, y: -122, w: 190 }],
  [{ x: -300, y: -118, w: 170 }, { x: 330, y: -104, w: 170 }],
]

/** 大风里每隔多久来一阵 */
const GALE_EVERY = 300

/** 每五层里异象不重样，头一层总是寻常。头五层不刮大风 */
function omenAt(seed: number, depth: number): Omen {
  if (isBossFloor(depth)) return 'boss'
  const band = Math.floor((depth - 1) / BOSS_EVERY)
  const at = (depth - 1) % BOSS_EVERY
  const roll = dice(seed, band, 77)
  if (band === 0) return at === 0 ? 'calm' : shuffled<Omen>(['rocks', 'dark', 'swarm', 'elite'], roll)[at - 1]
  return shuffled<Omen>(['calm', 'rocks', 'dark', 'swarm', 'elite', 'gale'], roll)[at]
}

const affixes = Object.keys(affixDefs) as Affix[]

export function floorAt(seed: number, depth: number): Floor {
  const roll = dice(seed, depth)
  const omen = omenAt(seed, depth)
  const boss = omen === 'boss'
  const width = boss ? 1180 : 1240 + Math.floor(roll() * 3) * 60
  const mid = width / 2
  // 正中间有气流，就不在那里搭台子
  const halls = omen === 'gale' ? ledges.filter((hall) => hall.every((f) => f.x > VENT_HALF || f.x + f.w < -VENT_HALF)) : ledges
  const platforms = (boss ? [] : pickFrom(halls, roll)).map((f) => ({ ...f, x: f.x + mid }))
  const place = (kind: EnemyKind, i: number): Spawn => {
    // 一左一右交替着冒出来
    const side = i % 2 ? -1 : 1
    const x = mid + side * (230 + roll() * (mid - 330))
    const perch = kind === 'jar' && platforms.length > 0 && roll() < 0.5 ? pickFrom(platforms, roll) : null
    return perch ? { kind, x: perch.x + perch.w / 2, y: perch.y } : { kind, x: Math.round(x) }
  }
  const crew = (kinds: EnemyKind[]) => kinds.map(place)

  let affix: Affix | null = null
  let waves: Spawn[][]
  const budget = Math.min(7.6, 2.3 + depth * 0.34)
  if (boss) {
    // 十五层往后，守洞的也带上词条
    if (depth > 10) affix = pickFrom(['swift', 'shell'] as const, roll)
    waves = [[{ kind: keepers[(depth / BOSS_EVERY - 1) % keepers.length], x: mid + 320, ...(affix && { elite: affix }) }]]
  } else if (omen === 'swarm') waves = [0.8, 0.95, 1.1].map((k) => crew(squad(depth, Math.min(6, budget * k), roll, ['shroom', 'puffer', 'tadpole', 'swallow'])))
  else if (omen === 'elite') {
    affix = pickFrom(affixes, roll)
    const leader = pickFrom(roster.filter((m) => m.from <= depth && !m.meek), roll)
    const lead: Spawn = { ...place(leader.kind, 0), elite: affix }
    waves = [crew(squad(depth, budget * 0.8, roll)), [lead, ...squad(depth, Math.max(1, budget - leader.cost * 1.5), roll, ['shroom', 'jar', 'puffer']).slice(0, 3).map((kind, i) => place(kind, i + 1))]]
  } else {
    const count = depth > 2 && roll() < 0.35 ? 3 : 2
    waves = Array.from({ length: count }, (_, i) => crew(squad(depth, budget * (count === 3 ? 0.78 : 0.9 + i * 0.2), roll)))
  }

  const { name, tip } = omenDefs[omen]
  return {
    depth, omen, affix,
    stage: {
      id: 'abyss', name: '无底洞', width, start: mid, depth,
      power: boss ? bossPower(depth) : depthPower(depth), fortune: depthFortune(depth),
      steles: [], platforms, spawns: [],
      ...(omen === 'gale' && { vents: [{ x: mid, w: VENT_HALF * 2 }] }),
      sections: [{
        title: `第 ${depth} 层`, left: 0, right: width, waves, boss,
        tip: boss ? `${enemyDefs[waves[0][0].kind].name}守在这里${affix ? `，${affixDefs[affix].tip}` : ''}` : affix ? `${name}「${affixDefs[affix].glyph}」：${affixDefs[affix].tip}` : `${name}：${tip}`,
        ...(omen === 'rocks' && { storm: Math.max(110, 190 - depth * 4), rocks: true }),
        ...(omen === 'gale' && { gust: GALE_EVERY }),
      }],
      // 清完这层才会出现：往下的洞口和往上的绳子
      stations: [
        { id: 'rope', x: mid - 130, name: '垂绳', prompt: '见好就收' },
        { id: 'hole', x: mid + 105, name: `第 ${depth + 1} 层`, prompt: '跳下去' },
      ],
    },
  }
}

/** 下一层的预告，写在洞口的名牌上 */
export function forecast({ omen, affix, stage }: Floor) {
  if (omen === 'boss') return `守洞：${enemyDefs[stage.sections[0].waves[0][0].kind].name}`
  return affix ? `妖将「${affixDefs[affix].glyph}」` : omenDefs[omen].name
}

/** 可以从哪些层下去：打通过的每五层之后都能直接到 */
export const entrances = (best: number) => Array.from({ length: Math.floor(best / BOSS_EVERY) + 1 }, (_, i) => i * BOSS_EVERY + 1)
/** 直接下到深处的人，补几次挑机缘的机会 */
export const openingPicks = (from: number) => 1 + Math.floor((from - 1) / BOSS_EVERY) * 3

export type DivePhase = 'drop' | 'pick' | 'fight' | 'clear' | 'rest' | 'sink' | 'climb' | 'done'

/** 一趟无底洞 */
export interface Dive {
  seed: number
  from: number
  floor: Floor
  next: Floor
  phase: DivePhase
  timer: number
  boons: Boons
  spent: BoonId[]
  offer: BoonId[]
  /** 还能挑几次，以及这一趟总共挑过、摇过几次 */
  picks: number
  drawn: number
  rerolls: number
  /** 还没带出洞的灵砂 */
  haul: number
  /** 清完的最深一层，以及下洞之前的纪录 */
  cleared: number
  best: number
  /** 结束时：是否平安上来，实际带回多少 */
  safe: boolean
  kept: number
}

/** 不挑机缘，歇一口气回复的体力 */
export const BREATH = 0.35
/** 倒下或半路溜走，灵砂要丢掉这么多 */
export const LOSS = 0.5
export const rerollCost = (dive: Dive) => 6 + dive.rerolls * 6
