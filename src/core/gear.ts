import { count, numeral, seconds, share, tenths } from './words'

export type Slot = 'weapon' | 'crown' | 'armor' | 'wrist' | 'boots' | 'charm'
export type Theme = 'shroom' | 'jar' | 'vine' | 'brute' | 'bell' | 'heron' | 'puffer' | 'catfish' | 'lotus' | 'clam' | 'tadpole' | 'rat' | 'guard' | 'copycat' | 'brush' | 'swallow' | 'weasel' | 'flyer' | 'bamboo' | 'kite'
/** 0 凡品，1 良品，2 灵品，3 仙品 */
export type Rarity = 0 | 1 | 2 | 3
export type StatId = 'attack' | 'crit' | 'critDamage' | 'hp' | 'guard' | 'speed' | 'spirit' | 'rage' | 'haste' | 'leech'
export type Stats = Record<StatId, number>

export const slots: Slot[] = ['weapon', 'crown', 'armor', 'wrist', 'boots', 'charm']
export const slotNames: Record<Slot, string> = { weapon: '兵器', crown: '头冠', armor: '衣甲', wrist: '护腕', boots: '步履', charm: '佩饰' }
export const rarityNames = ['凡品', '良品', '灵品', '仙品'] as const
export const themes: Theme[] = ['shroom', 'jar', 'vine', 'brute', 'bell', 'heron', 'puffer', 'catfish', 'lotus', 'clam', 'tadpole', 'rat', 'guard', 'copycat', 'brush', 'swallow', 'weasel', 'flyer', 'bamboo', 'kite']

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

/** 套装效果的数值。说明文字由它们写成，改这里两边一起变 */
export const setPower = {
  shroom: { dodge: 0.25, edge: 0.4, edgeFrames: 240 },
  jar: { reflect: 0.8 },
  vine: { bind: 0.3 },
  brute: { guard: 0.12, low: 0.3 },
  bell: { rage: 0.3 },
  heron: { critDamage: 0.3 },
  puffer: { air: 0.2 },
  catfish: { knock: 0.5, hp: 40 },
  lotus: { mend: 0.6, ward: 540 },
  clam: { haste: 0.1, clones: 2 },
  /** 金墨留多久、最多几洼、敌人踩着受伤多几成、慢几成 */
  tadpole: { slam: 0.4, pool: 240, pools: 2, hurt: 0.15, slow: 0.5 },
  /** 打倒一只回多少灵力，几点怒气抵 1 点灵力 */
  rat: { mp: 3, fury: 2 },
  /** 重影过多少帧打出来，有几成力 */
  guard: { light: 0.2, echo: 0.6, delay: 14 },
  /** 墨影有几成力，等多少帧才动手，三门本事共用多少帧冷却 */
  copycat: { skill: 0.15, shade: 0.4, wait: 60, rest: 180 },
  /** 连击每满几下来一条墨龙，扫左右各多远，之后多少帧不再触发 */
  brush: { crit: 0.1, every: 30, damage: 110, reach: 560, rest: 120 },
  /** 二段跳后头一击多几成，闪身划一下多少伤害 */
  swallow: { hop: 0.4, graze: 40 },
  /** 突刺多几成；那阵风多少伤害、吹多远、之后多少帧不再刮 */
  weasel: { thrust: 0.4, gale: 45, reach: 260, rest: 90 },
  /** 连击多等多少帧；纸鹰多少伤害、扑多远、隔多少帧扑一次 */
  flyer: { linger: 60, hawk: 70, reach: 420, every: 360 },
  /** 撼岳多几成；竹刺多少伤害、左右各多远、过几帧蹿出来、之后多少帧不再触发 */
  bamboo: { cleave: 0.3, spikes: 90, reach: 160, delay: 6, rest: 120 },
  /** 怒气满时多几成；第二轮多几成，末一下多少伤害、左右各卷多远 */
  kite: { fury: 0.15, encore: 0.5, lift: 24, reach: 130 },
}
const S = setPower

/** 每套装备对应一种敌人，效果取自它们各自的本事 */
export const themeDefs: Record<Theme, ThemeDef> = {
  shroom: {
    name: '菇林', two: `闪身冷却缩短${tenths(S.shroom.dodge)}`, four: `看破后${seconds(S.shroom.edgeFrames)}内伤害提高${tenths(S.shroom.edge)}`,
    items: { weapon: '伞骨棍', crown: '菌环', armor: '苔绒短打', wrist: '菌丝护腕', boots: '软伞履', charm: '荧孢坠' },
  },
  jar: {
    name: '窑火', two: `打回鬼火的伤害提高${tenths(S.jar.reflect)}`, four: '如意砸和坠石会甩出一团窑火',
    items: { weapon: '火钳棍', crown: '陶片额饰', armor: '釉鳞甲', wrist: '炭纹护腕', boots: '踏窑履', charm: '余烬坠' },
  },
  vine: {
    name: '缠藤', two: `定身时间延长${tenths(S.vine.bind)}`, four: '挑山会把目标缠在半空片刻',
    items: { weapon: '老藤棍', crown: '夜瓣冠', armor: '藤编软甲', wrist: '缠丝护腕', boots: '盘根履', charm: '萤灯坠' },
  },
  brute: {
    name: '镇石', two: `受到的伤害减少${tenths(S.brute.guard)}`, four: `轻击打不断动作，体力过半以下再减伤${tenths(S.brute.low)}`,
    items: { weapon: '断碑棍', crown: '石角冠', armor: '苔岩重甲', wrist: '镇石护腕', boots: '负山履', charm: '碑心坠' },
  },
  bell: {
    name: '鸣钟', two: `怒气获取提高${tenths(S.bell.rage)}`, four: '擎天柱落地荡开钟浪，震飞四周敌人',
    items: { weapon: '沉钟杵', crown: '钟纽冠', armor: '青铜钟甲', wrist: '绳缚护腕', boots: '踏声履', charm: '裂钟坠' },
  },
  heron: {
    name: '鹭羽', two: `会心伤害提高${tenths(S.heron.critDamage)}`, four: '闪身时甩出一道羽刃，飞向身前的敌人',
    items: { weapon: '长喙棍', crown: '翎羽冠', armor: '蓑羽短衣', wrist: '缚羽护腕', boots: '点水履', charm: '断翎坠' },
  },
  puffer: {
    name: '河灯', two: `对浮空的敌人伤害提高${tenths(S.puffer.air)}`, four: '打倒的敌人会炸开，波及四周',
    items: { weapon: '挑灯棍', crown: '灯穗冠', armor: '纸灯软甲', wrist: '灯绳护腕', boots: '浮灯履', charm: '灯芯坠' },
  },
  catfish: {
    name: '沉锚', two: `被击退的距离减少${share(S.catfish.knock)}，体力提高${numeral(S.catfish.hp)}`, four: '挑山出手时，把前方远处的敌人拽到身前',
    items: { weapon: '铁锚棍', crown: '船钉冠', armor: '锚链重甲', wrist: '缆绳护腕', boots: '压舱履', charm: '锈锚坠' },
  },
  lotus: {
    name: '莲灯', two: `仙桃和无底洞里回复的体力提高${tenths(S.lotus.mend)}`, four: `每隔${seconds(S.lotus.ward)}撑起一层灯罩，挡下一次伤害`,
    items: { weapon: '莲茎棍', crown: '并蒂冠', armor: '荷叶轻甲', wrist: '藕丝护腕', boots: '踏莲履', charm: '莲心坠' },
  },
  clam: {
    name: '蜃楼', two: `冷却缩短${tenths(S.clam.haste)}`, four: `筋斗云在原地留下蜃影，片刻后炸开；身外身多${count(S.clam.clones)}个分身`,
    items: { weapon: '吐雾棍', crown: '蜃珠冠', armor: '螺钿宝甲', wrist: '含珠护腕', boots: '踏雾履', charm: '蜃楼坠' },
  },
  tadpole: {
    name: '砚池', two: `空中下砸的伤害提高${tenths(S.tadpole.slam)}`, four: `下砸落地留下一洼金墨，敌人踩进去走不快，受伤多${tenths(S.tadpole.hurt)}`,
    items: { weapon: '墨尾棍', crown: '砚心冠', armor: '池墨短衫', wrist: '蝌纹护腕', boots: '涉墨履', charm: '墨滴坠' },
  },
  rat: {
    name: '灯油', two: `打倒敌人回复 ${S.rat.mp} 点灵力`, four: `灵力不够时，拿怒气垫上，${count(S.rat.fury)}点怒气抵一点灵力`,
    items: { weapon: '灯台棍', crown: '灯盏冠', armor: '油布短打', wrist: '鼠尾护腕', boots: '蹑油履', charm: '油灯坠' },
  },
  guard: {
    name: '门神', two: `普攻伤害提高${tenths(S.guard.light)}`, four: `如意砸落下后，紧跟一记重影，再打${tenths(S.guard.echo)}伤害`,
    items: { weapon: '门闩棍', crown: '将军盔', armor: '朱漆铠', wrist: '铆钉护腕', boots: '踏阶履', charm: '门环坠' },
  },
  copycat: {
    name: '临摹', two: `技能伤害提高${tenths(S.copycat.skill)}`, four: `挑山、风火棍、筋斗云用过${seconds(S.copycat.wait)}后，墨影在原地照样再使一遍，伤害${tenths(S.copycat.shade)}`,
    items: { weapon: '描影棍', crown: '纸面冠', armor: '宣纸长衫', wrist: '袖墨护腕', boots: '临帖履', charm: '印泥坠' },
  },
  brush: {
    name: '画龙', two: `会心提高${tenths(S.brush.crit)}`, four: `连击每满${numeral(S.brush.every)}下，腾起一条墨龙横扫全场`,
    items: { weapon: '秃毫棍', crown: '龙角冠', armor: '龙鳞墨甲', wrist: '云爪护腕', boots: '腾云履', charm: '点睛坠' },
  },
  swallow: {
    name: '沙燕', two: `二段跳之后的头一击，伤害提高${tenths(S.swallow.hop)}`, four: '离地时可以多闪一次身；闪身穿过的敌人都被划伤',
    items: { weapon: '燕尾棍', crown: '燕翎冠', armor: '剪纸短打', wrist: '缚翅护腕', boots: '掠地履', charm: '鸢哨坠' },
  },
  weasel: {
    name: '风囊', two: `奔跑突刺的伤害提高${tenths(S.weasel.thrust)}`, four: '奔跑突刺刺出一阵风，把身前的敌人吹飞，撞到同伙两边都受伤',
    items: { weapon: '风箱棍', crown: '鼓腮冠', armor: '百衲皮甲', wrist: '扎口护腕', boots: '追风履', charm: '风嘴坠' },
  },
  flyer: {
    name: '牵线', two: `连击断得慢，多等${seconds(S.flyer.linger)}`, four: `一只纸鹰跟着你，每隔${seconds(S.flyer.every)}扑一次最近的敌人`,
    items: { weapon: '线拐棍', crown: '总角巾', armor: '红绫短褂', wrist: '绕线护腕', boots: '放鸢履', charm: '鹰眼坠' },
  },
  bamboo: {
    name: '竹骨', two: `撼岳的伤害提高${tenths(S.bamboo.cleave)}`, four: '打破敌人的霸体时，四周蹿出一圈竹刺',
    items: { weapon: '撑天竹', crown: '篾圈冠', armor: '竹骨甲', wrist: '扎绳护腕', boots: '高跷履', charm: '竹节坠' },
  },
  kite: {
    name: '龙鸢', two: `怒气满时，伤害提高${tenths(S.kite.fury)}`, four: `空中普攻打完三下还能再来一轮，伤害提高${tenths(S.kite.encore)}，末一下把身边的敌人卷上天`,
    items: { weapon: '断线棍', crown: '龙鸢冠', armor: '百节鳞衣', wrist: '飘带护腕', boots: '登云履', charm: '线轴坠' },
  },
}

export interface Item {
  id: number
  slot: Slot
  theme: Theme
  rarity: Rarity
  /** 锻打次数。每次提升主属性，每满三次副属性也跟着涨一截 */
  plus: number
  /** 主、副属性都存 1 级时的数，用的时候再按人物等级放大。装备自己没有等级，免得早拿到的好装备越放越没用 */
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

/** 装备的数值跟着人物等级涨，每级多 7% */
export const levelPower = (level: number) => 1 + (level - 1) * 0.07

export const mainValue = (item: Item, level: number) => item.main * levelPower(level) * (1 + item.plus * 0.12)
/** 锻打次数对副属性的加成：每满几次，涨多少 */
export const EXTRA_EVERY = 3
export const EXTRA_STEP = 0.1
export const extraBoost = (plus: number) => 1 + Math.floor(plus / EXTRA_EVERY) * EXTRA_STEP

/** 装备在 level 级的人物身上有多少属性 */
export function itemStats(item: Item, level: number): [StatId, number][] {
  const boost = extraBoost(item.plus) * levelPower(level)
  return [[mainStat[item.slot][0], mainValue(item, level)], ...item.extra.map(([stat, value]): [StatId, number] => [stat, value * boost])]
}

/** 抽一条副属性，避开已经有的 */
function rollExtra(rarity: Rarity, taken: StatId[], roll: () => number): [StatId, number] {
  const pool = (Object.keys(extras) as StatId[]).filter((s) => !taken.includes(s))
  const stat = pool[Math.min(pool.length - 1, Math.floor(roll() * pool.length))]
  return [stat, extras[stat] * rarityPower[rarity] * (0.8 + roll() * 0.4)]
}

/** 生成一件装备。roll 返回 0 到 1 的随机数，便于测试复现 */
export function forge(id: number, theme: Theme, rarity: Rarity, roll: () => number, slot?: Slot): Item {
  const at = slot ?? slots[Math.min(slots.length - 1, Math.floor(roll() * slots.length))]
  const [mainId, base] = mainStat[at]
  const extra: [StatId, number][] = []
  for (let i = 0; i < rarity; i++) extra.push(rollExtra(rarity, [mainId, ...extra.map(([s]) => s)], roll))
  return { id, slot: at, theme, rarity, plus: 0, main: base * rarityPower[rarity] * (0.9 + roll() * 0.2), extra }
}

/** 掉落规则。各种敌人掉什么写在 enemyDefs 里 */
export interface DropRule {
  theme: Theme
  chance: number
  count: number
  /** 四档品质的权重 */
  weights: [number, number, number, number]
  /** 在无底洞里另算的权重。守洞的轮着来，谁给得太多，越深越好这条就乱了 */
  deep?: [number, number, number, number]
}

/** 关卡的福缘：品质每高一档，权重就多乘一次，福缘越高越往好的挪。权重是 0 的怎么也不会掉 */
export const blessed = (weights: readonly number[], fortune: number) => weights.map((w, i) => w * (1 + fortune) ** i)

export function rollRarity(weights: readonly number[], roll: number): Rarity {
  let left = roll * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    left -= weights[i]
    if (left < 0) return i as Rarity
  }
  return 3
}

// ---------- 灵砂 ----------

const forgeRate = [3, 5, 20, 40]
/** 熔炼时返还多少锻打花掉的灵砂 */
export const REFUND = 0.7

export const enhanceCost = (item: Item) => (item.plus + 1) * forgeRate[item.rarity]
export const sandValue = (item: Item) =>
  [2, 5, 14, 100][item.rarity] + Math.floor(((forgeRate[item.rarity] * item.plus * (item.plus + 1)) / 2) * REFUND)
/** 淬炼一条副属性 */
export const refineCost = (item: Item) => [0, 6, 10, 16][item.rarity]
/** 升到下一档品质。升品后，之前便宜锻的次数会按新品质的价钱返还，所以这笔花费必须盖过熔炼多出来的灵砂 */
export const ascendCost = (item: Item) => [24, 180, 900, 0][item.rarity]
/** 锻到当前品质的顶，才能升品 */
export const canAscend = (item: Item) => item.rarity < 3 && item.plus >= plusCap(item)

/** 淬炼：重抽第 index 条副属性，得到的结果由玩家决定换不换 */
export function refineRoll(item: Item, index: number, roll: () => number): [StatId, number] {
  const taken = [mainStat[item.slot][0], ...item.extra.filter((_, i) => i !== index).map(([s]) => s)]
  return rollExtra(item.rarity, taken, roll)
}

/** 升品：各项数值按新品质重算，补一条副属性 */
export function ascended(item: Item, roll: () => number): Item {
  const rarity = Math.min(3, item.rarity + 1) as Rarity
  const ratio = rarityPower[rarity] / rarityPower[item.rarity]
  const extra = item.extra.map(([stat, value]): [StatId, number] => [stat, value * ratio])
  extra.push(rollExtra(rarity, [mainStat[item.slot][0], ...extra.map(([s]) => s)], roll))
  return { ...item, rarity, main: item.main * ratio, extra }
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

/** 汇总 level 级的人物身上装备的属性，并计入两件套里的固定加成 */
export function totalStats(worn: Bag['worn'], level: number): Stats {
  const out = noStats()
  for (const item of Object.values(worn)) {
    if (!item) continue
    for (const [stat, value] of itemStats(item, level)) out[stat] += value
  }
  const sets = setCounts(worn)
  if (sets.brute >= 2) out.guard += S.brute.guard
  if (sets.bell >= 2) out.rage += S.bell.rage
  if (sets.heron >= 2) out.critDamage += S.heron.critDamage
  if (sets.catfish >= 2) out.hp += S.catfish.hp
  if (sets.clam >= 2) out.haste += S.clam.haste
  if (sets.brush >= 2) out.crit += S.brush.crit
  for (const [stat, cap] of Object.entries(caps) as [StatId, number][]) out[stat] = Math.min(cap, out[stat])
  return out
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 校验存档里的装备，损坏或看不懂的直接丢弃 */
export function readItem(raw: unknown): Item | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { level, ...r } = raw as Record<string, unknown>
  if (!slots.includes(r.slot as Slot) || !themes.includes(r.theme as Theme)) return null
  if (![0, 1, 2, 3].includes(r.rarity as number) || ![r.id, r.plus, r.main].every(isNumber) || !Array.isArray(r.extra)) return null
  // 早先的装备带着掉落时的等级，数值也按那个等级存。折回 1 级，等级不再留着，下次读档就不会再折一遍
  const grown = isNumber(level) ? levelPower(Math.max(1, level)) : 1
  const extra = r.extra.filter((e): e is [StatId, number] => Array.isArray(e) && e[0] in statNames && isNumber(e[1])).map(([stat, value]): [StatId, number] => [stat, value / grown])
  return { ...(r as unknown as Item), main: (r.main as number) / grown, plus: Math.max(0, Math.min(plusCaps[3], r.plus as number)), extra, ...(r.locked !== undefined && { locked: r.locked === true }) }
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
