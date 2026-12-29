import type { EnemyKind } from './enemies'

export type Slot = 'weapon' | 'crown' | 'armor' | 'wrist' | 'boots' | 'charm'
export type Theme = 'shroom' | 'jar' | 'vine' | 'brute' | 'bell' | 'heron' | 'puffer' | 'catfish' | 'lotus' | 'clam'
/** 0 凡品，1 良品，2 灵品，3 仙品 */
export type Rarity = 0 | 1 | 2 | 3
export type StatId = 'attack' | 'crit' | 'critDamage' | 'hp' | 'guard' | 'speed' | 'spirit' | 'rage' | 'haste' | 'leech'
export type Stats = Record<StatId, number>

export const slots: Slot[] = ['weapon', 'crown', 'armor', 'wrist', 'boots', 'charm']
export const slotNames: Record<Slot, string> = { weapon: '兵器', crown: '头冠', armor: '衣甲', wrist: '护腕', boots: '步履', charm: '佩饰' }
export const rarityNames = ['凡品', '良品', '灵品', '仙品'] as const
export const themes: Theme[] = ['shroom', 'jar', 'vine', 'brute', 'bell', 'heron', 'puffer', 'catfish', 'lotus', 'clam']

/** 属性名称与显示方式。hp 是整数，其余都是百分比 */
export const statNames: Record<StatId, string> = {
  attack: '伤害', crit: '会心', critDamage: '会心伤害', hp: '体力', guard: '减伤',
  speed: '身法', spirit: '灵力恢复', rage: '怒气获取', haste: '冷却缩减', leech: '伤害回复',
}
export const formatStat = (id: StatId, value: number) => (id === 'hp' ? `+${Math.round(value)}` : `+${(value * 100).toFixed(1).replace(/\.0$/, '')}%`)

interface ThemeDef {
  name: string
  two: string
  four: string
  items: Record<Slot, string>
}

/** 每套装备对应一种敌人，效果取自它们各自的本事 */
export const themeDefs: Record<Theme, ThemeDef> = {
  shroom: {
    name: '菇林', two: '闪身冷却缩短四分之一', four: '看破后四秒内伤害提高四成',
    items: { weapon: '伞骨棍', crown: '菌环', armor: '苔绒短打', wrist: '菌丝护腕', boots: '软伞履', charm: '荧孢坠' },
  },
  jar: {
    name: '窑火', two: '打回鬼火的伤害提高八成', four: '如意砸和坠石会甩出一团窑火',
    items: { weapon: '火钳棍', crown: '陶片额饰', armor: '釉鳞甲', wrist: '炭纹护腕', boots: '踏窑履', charm: '余烬坠' },
  },
  vine: {
    name: '缠藤', two: '定身时间延长三成', four: '挑山会把目标缠在半空片刻',
    items: { weapon: '老藤棍', crown: '夜瓣冠', armor: '藤编软甲', wrist: '缠丝护腕', boots: '盘根履', charm: '萤灯坠' },
  },
  brute: {
    name: '镇石', two: '受到的伤害减少一成二', four: '轻击打不断动作，体力过半以下再减伤三成',
    items: { weapon: '断碑棍', crown: '石角冠', armor: '苔岩重甲', wrist: '镇石护腕', boots: '负山履', charm: '碑心坠' },
  },
  bell: {
    name: '鸣钟', two: '怒气获取提高三成', four: '擎天柱落地荡开钟浪，震飞四周敌人',
    items: { weapon: '沉钟杵', crown: '钟纽冠', armor: '青铜钟甲', wrist: '绳缚护腕', boots: '踏声履', charm: '裂钟坠' },
  },
  heron: {
    name: '鹭羽', two: '会心伤害提高三成', four: '闪身时甩出一道羽刃，飞向身前的敌人',
    items: { weapon: '长喙棍', crown: '翎羽冠', armor: '蓑羽短衣', wrist: '缚羽护腕', boots: '点水履', charm: '断翎坠' },
  },
  puffer: {
    name: '河灯', two: '对浮空的敌人伤害提高两成', four: '打倒的敌人会炸开，波及四周',
    items: { weapon: '挑灯棍', crown: '灯穗冠', armor: '纸灯软甲', wrist: '灯绳护腕', boots: '浮灯履', charm: '灯芯坠' },
  },
  catfish: {
    name: '沉锚', two: '被击退的距离减半，体力提高四十', four: '挑山出手时，把前方远处的敌人拽到身前',
    items: { weapon: '铁锚棍', crown: '船钉冠', armor: '锚链重甲', wrist: '缆绳护腕', boots: '压舱履', charm: '锈锚坠' },
  },
  lotus: {
    name: '莲灯', two: '山桃和收服小怪回复的体力提高六成', four: '每隔九秒撑起一层灯罩，挡下一次伤害',
    items: { weapon: '莲茎棍', crown: '并蒂冠', armor: '荷叶轻甲', wrist: '藕丝护腕', boots: '踏莲履', charm: '莲心坠' },
  },
  clam: {
    name: '蜃楼', two: '冷却缩短一成', four: '筋斗云在原地留下蜃影，片刻后炸开；身外身多两个分身',
    items: { weapon: '吐雾棍', crown: '蜃珠冠', armor: '螺钿宝甲', wrist: '含珠护腕', boots: '踏雾履', charm: '蜃楼坠' },
  },
}

export interface Item {
  id: number
  slot: Slot
  theme: Theme
  rarity: Rarity
  level: number
  /** 锻打次数。每次提升主属性，每满三次副属性也跟着涨一截 */
  plus: number
  main: number
  extra: [StatId, number][]
  /** 上了锁的不会被熔掉 */
  locked?: boolean
}

export interface Bag {
  items: Item[]
  worn: Partial<Record<Slot, Item>>
  /** 熔炼得到的灵砂，用来强化 */
  sand: number
  nextId: number
}

export const BAG_SIZE = 30
/** 各档品质能锻打几次。想继续往上，就得先升品 */
export const plusCaps = [3, 5, 7, 9] as const
export const plusCap = (item: Item) => plusCaps[item.rarity]

export const newBag = (): Bag => ({ items: [], worn: {}, sand: 0, nextId: 1 })
export const itemName = (item: Item) => themeDefs[item.theme].items[item.slot]

/** 每个部位的主属性和基础值 */
export const mainStat: Record<Slot, [StatId, number]> = {
  weapon: ['attack', 0.08], crown: ['crit', 0.04], armor: ['hp', 20], wrist: ['critDamage', 0.12], boots: ['speed', 0.03], charm: ['spirit', 0.14],
}
const extras: Record<StatId, number> = {
  attack: 0.04, crit: 0.025, critDamage: 0.08, hp: 11, guard: 0.025, speed: 0.015, spirit: 0.08, rage: 0.08, haste: 0.03, leech: 0.006,
}
const rarityPower = [1, 1.25, 1.6, 2.05]

const caps: Partial<Stats> = { crit: 0.6, guard: 0.45, speed: 0.25, haste: 0.4, leech: 0.05 }

export const mainValue = (item: Item) => item.main * (1 + item.plus * 0.12)
/** 锻打次数对副属性的加成，每满三次一成 */
export const extraBoost = (plus: number) => 1 + Math.floor(plus / 3) * 0.1

export function itemStats(item: Item): [StatId, number][] {
  const boost = extraBoost(item.plus)
  return [[mainStat[item.slot][0], mainValue(item)], ...item.extra.map(([stat, value]): [StatId, number] => [stat, value * boost])]
}

/** 数值随等级和品质成长 */
const growthOf = (level: number, rarity: Rarity) => (1 + (level - 1) * 0.07) * rarityPower[rarity]

/** 抽一条副属性，避开已经有的 */
function rollExtra(level: number, rarity: Rarity, taken: StatId[], roll: () => number): [StatId, number] {
  const pool = (Object.keys(extras) as StatId[]).filter((s) => !taken.includes(s))
  const stat = pool[Math.min(pool.length - 1, Math.floor(roll() * pool.length))]
  return [stat, extras[stat] * growthOf(level, rarity) * (0.8 + roll() * 0.4)]
}

/** 生成一件装备。roll 返回 0 到 1 的随机数，便于测试复现 */
export function forge(id: number, theme: Theme, rarity: Rarity, level: number, roll: () => number, slot?: Slot): Item {
  const at = slot ?? slots[Math.min(slots.length - 1, Math.floor(roll() * slots.length))]
  const [mainId, base] = mainStat[at]
  const extra: [StatId, number][] = []
  for (let i = 0; i < rarity; i++) extra.push(rollExtra(level, rarity, [mainId, ...extra.map(([s]) => s)], roll))
  return { id, slot: at, theme, rarity, level, plus: 0, main: base * growthOf(level, rarity) * (0.9 + roll() * 0.2), extra }
}

interface DropRule {
  theme: Theme
  chance: number
  count: number
  /** 四档品质的权重 */
  weights: [number, number, number, number]
}

export const drops: Partial<Record<EnemyKind, DropRule>> = {
  shroom: { theme: 'shroom', chance: 0.2, count: 1, weights: [60, 29, 9, 2] },
  jar: { theme: 'jar', chance: 0.3, count: 1, weights: [52, 33, 12, 3] },
  vine: { theme: 'vine', chance: 0.32, count: 1, weights: [50, 34, 13, 3] },
  brute: { theme: 'brute', chance: 0.75, count: 1, weights: [26, 42, 25, 7] },
  bell: { theme: 'bell', chance: 1, count: 3, weights: [0, 40, 42, 18] },
  // 第二关的敌人更难缠，掉落也更好
  heron: { theme: 'heron', chance: 0.38, count: 1, weights: [30, 42, 22, 6] },
  puffer: { theme: 'puffer', chance: 0.3, count: 1, weights: [34, 40, 21, 5] },
  catfish: { theme: 'catfish', chance: 0.85, count: 1, weights: [10, 42, 35, 13] },
  lotus: { theme: 'lotus', chance: 0.45, count: 1, weights: [26, 42, 25, 7] },
  clam: { theme: 'clam', chance: 1, count: 4, weights: [0, 18, 50, 32] },
}

/** 关卡的福缘：按比例把权重往高品质挪 */
export const blessed = (weights: readonly number[], fortune: number) => weights.map((w, i) => w * (1 + fortune * i))

export function rollRarity(weights: readonly number[], roll: number): Rarity {
  let left = roll * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    left -= weights[i]
    if (left < 0) return i as Rarity
  }
  return 3
}

// ---------- 灵砂 ----------

const forgeRate = [3, 5, 8, 12]
/** 熔炼时返还多少锻打花掉的灵砂 */
const REFUND = 0.7

export const enhanceCost = (item: Item) => (item.plus + 1) * forgeRate[item.rarity]
export const sandValue = (item: Item) =>
  [2, 5, 12, 30][item.rarity] + Math.floor(((forgeRate[item.rarity] * item.plus * (item.plus + 1)) / 2) * REFUND)
/** 淬炼一条副属性 */
export const refineCost = (item: Item) => [0, 6, 10, 16][item.rarity]
/** 升到下一档品质 */
export const ascendCost = (item: Item) => [24, 55, 130, 0][item.rarity]
/** 锻到当前品质的顶，才能升品 */
export const canAscend = (item: Item) => item.rarity < 3 && item.plus >= plusCap(item)

/** 淬炼：重抽第 index 条副属性，得到的结果由玩家决定换不换 */
export function refineRoll(item: Item, index: number, roll: () => number): [StatId, number] {
  const taken = [mainStat[item.slot][0], ...item.extra.filter((_, i) => i !== index).map(([s]) => s)]
  return rollExtra(item.level, item.rarity, taken, roll)
}

/** 升品：各项数值按新品质重算，补一条副属性；旧装备还会顺带提到当前等级 */
export function ascended(item: Item, heroLevel: number, roll: () => number): Item {
  const rarity = Math.min(3, item.rarity + 1) as Rarity
  const level = Math.max(item.level, heroLevel)
  const ratio = growthOf(level, rarity) / growthOf(item.level, item.rarity)
  const extra = item.extra.map(([stat, value]): [StatId, number] => [stat, value * ratio])
  extra.push(rollExtra(level, rarity, [mainStat[item.slot][0], ...extra.map(([s]) => s)], roll))
  return { ...item, rarity, level, main: item.main * ratio, extra }
}

/** 打倒小怪直接得到的灵砂 */
export const bounty: Partial<Record<EnemyKind, number>> = {
  shroom: 1, jar: 2, vine: 2, brute: 4, bell: 20, heron: 3, puffer: 2, catfish: 6, lotus: 3, clam: 45,
}

export const noStats = (): Stats => ({
  attack: 0, crit: 0, critDamage: 0, hp: 0, guard: 0, speed: 0, spirit: 0, rage: 0, haste: 0, leech: 0,
})

export type SetCounts = Record<Theme, number>

export function setCounts(worn: Bag['worn']): SetCounts {
  const out = Object.fromEntries(themes.map((t) => [t, 0])) as SetCounts
  for (const item of Object.values(worn)) if (item) out[item.theme]++
  return out
}

/** 汇总身上装备的属性，并计入两件套里的固定加成 */
export function totalStats(worn: Bag['worn']): Stats {
  const out = noStats()
  for (const item of Object.values(worn)) {
    if (!item) continue
    for (const [stat, value] of itemStats(item)) out[stat] += value
  }
  const sets = setCounts(worn)
  if (sets.brute >= 2) out.guard += 0.12
  if (sets.bell >= 2) out.rage += 0.3
  if (sets.heron >= 2) out.critDamage += 0.3
  if (sets.catfish >= 2) out.hp += 40
  if (sets.clam >= 2) out.haste += 0.1
  for (const [stat, cap] of Object.entries(caps) as [StatId, number][]) out[stat] = Math.min(cap, out[stat])
  return out
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 校验存档里的装备，损坏或看不懂的直接丢弃 */
export function readItem(raw: unknown): Item | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  if (!slots.includes(r.slot as Slot) || !themes.includes(r.theme as Theme)) return null
  if (![0, 1, 2, 3].includes(r.rarity as number) || ![r.id, r.level, r.plus, r.main].every(isNumber) || !Array.isArray(r.extra)) return null
  const extra = r.extra.filter((e): e is [StatId, number] => Array.isArray(e) && e[0] in statNames && isNumber(e[1]))
  return { ...(r as unknown as Item), plus: Math.max(0, Math.min(plusCaps[3], r.plus as number)), extra, ...(r.locked !== undefined && { locked: r.locked === true }) }
}

export function readBag(raw: unknown): Bag {
  const bag = newBag()
  if (typeof raw !== 'object' || raw === null) return bag
  const r = raw as Record<string, unknown>
  if (Array.isArray(r.items)) bag.items = r.items.map(readItem).filter((i): i is Item => i !== null).slice(0, BAG_SIZE)
  if (typeof r.worn === 'object' && r.worn !== null) {
    for (const slot of slots) {
      const item = readItem((r.worn as Record<string, unknown>)[slot])
      if (item && item.slot === slot) bag.worn[slot] = item
    }
  }
  if (isNumber(r.sand)) bag.sand = Math.max(0, Math.floor(r.sand))
  const ids = [...bag.items, ...Object.values(bag.worn)].map((i) => i!.id)
  bag.nextId = Math.max(0, ...ids) + 1
  return bag
}
