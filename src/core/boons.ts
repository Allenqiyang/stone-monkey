import type { SkillId } from './skills'
import { count, numeral, percent, seconds, share, tenths } from './words'

export type BoonId =
  | 'feint' | 'thunder' | 'burn' | 'long' | 'quake' | 'volley' | 'reap' | 'eyes' | 'brink'
  | 'gale' | 'leap' | 'thorns' | 'dome' | 'drain' | 'life' | 'undying'
  | 'shatter' | 'hair' | 'embers' | 'echo' | 'pill' | 'ease' | 'giant' | 'greed'

export type Boons = Partial<Record<BoonId, number>>

export interface BoonDef {
  /** 符上写的那个大字 */
  glyph: string
  name: string
  /** 第 n 重的效果。最多几重由数组长度决定 */
  levels: string[]
  /** 稀罕的少见，Boss 层更容易碰上 */
  rare?: boolean
  /** 学会这门本事才会出现 */
  needs?: SkillId
}

/**
 * 机缘的数值。下面的说明文字由它们写成，改这里两边一起变。
 * 写成数组的按第几重取；单个数字是每一重都再加一份
 */
export const boonPower = {
  feint: { damage: 0.6 },
  thunder: { damage: 70, more: 0.6 },
  burn: { chance: 0.3, damage: 6 },
  long: { reach: 0.24 },
  reap: { life: [0.18, 0.3] },
  eyes: { crit: 0.15, cooldown: 20 },
  brink: { damage: 0.45 },
  gale: { damage: 55 },
  thorns: { damage: 24, back: 2 },
  drain: { every: 15, heal: [0.03, 0.05] },
  life: { hp: 0.25 },
  undying: { heal: 0.5 },
  shatter: { damage: 55 },
  hair: { clones: [2, 3] },
  embers: { more: 0.8 },
  echo: { chance: [0.25, 0.45] },
  pill: { save: [0.3, 0.5], regen: 0.5 },
  ease: { fury: 0.65 },
  giant: { size: 0.28, damage: 0.3 },
  greed: { sand: 0.5, drop: 0.3 },
}
const P = boonPower

/** 按第几重取数值，没有这道机缘时是 0 */
export const atLevel = (list: readonly number[], level: number) => (level > 0 ? list[level - 1] : 0)

/** 无底洞里的临时机缘。只在这一趟有效，回到地面就散了 */
export const boonDefs: Record<BoonId, BoonDef> = {
  // ---- 棍法 ----
  feint: { glyph: '影', name: '回马枪', levels: [`闪身后的下一棍必定会心，伤害提高${tenths(P.feint.damage)}`, `伤害提高到${tenths(P.feint.damage * 2)}`, `伤害提高到${tenths(P.feint.damage * 3)}`] },
  thunder: { glyph: '雷', name: '引雷诀', levels: ['普攻第五棍引一道天雷，劈中身前的敌人', `天雷的伤害提高${tenths(P.thunder.more)}`, `天雷的伤害再提高${tenths(P.thunder.more)}`] },
  burn: { glyph: '火', name: '三昧真火', levels: [`打中敌人有${tenths(P.burn.chance)}机会点着，持续灼烧`, '灼烧伤害翻倍', '灼烧伤害变成三倍'] },
  long: { glyph: '长', name: '如意随心', levels: ['金箍棒变长，棍子够得到的范围大一圈', '再长一截'] },
  quake: { glyph: '震', name: '踏地', levels: ['坠石的震波又宽又重，把四周的敌人都掀起来', '震波更宽，伤害更高'] },
  volley: { glyph: '返', name: '一还三', levels: ['打回去的飞行物，一发变三发'] },
  reap: { glyph: '收', name: '收妖葫芦', levels: [`小怪体力低于${tenths(P.reap.life[0])}，一棍收走`, `低于${tenths(P.reap.life[1])}就能收走`] },
  eyes: { glyph: '睛', name: '火眼金睛', levels: [`会心提高${tenths(P.eyes.crit)}；每次会心，所有技能少等${seconds(P.eyes.cooldown)}`, `会心再提高${tenths(P.eyes.crit)}`] },
  brink: { glyph: '怒', name: '背水', levels: [`体力不到一半时，伤害提高${tenths(P.brink.damage)}`, `伤害提高到${tenths(P.brink.damage * 2)}`] },
  // ---- 身法与保命 ----
  gale: { glyph: '风', name: '芭蕉风', levels: ['看破时卷起一阵狂风，把四周的敌人刮上天', '狂风的伤害翻倍'] },
  leap: { glyph: '跃', name: '踏云步', levels: ['空中多跳一次，每次空中起跳都踏出一圈气浪', '再多跳一次'] },
  thorns: { glyph: '刺', name: '以牙还牙', levels: ['挨打时震开四周，把受到的伤害加倍奉还', '奉还的伤害翻倍'] },
  dome: { glyph: '罩', name: '金光罩', levels: ['每一波开战都罩上一层金光，挡下一次伤害'], rare: true },
  drain: { glyph: '饮', name: '痛饮', levels: [`连击每满${numeral(P.drain.every)}下，回复${percent(P.drain.heal[0])}的体力`, `回复提高到${percent(P.drain.heal[1])}`] },
  life: { glyph: '寿', name: '蟠桃宴', levels: [`体力上限提高${tenths(P.life.hp)}，并回复同样多的体力`, `再提高${tenths(P.life.hp)}`, `再提高${tenths(P.life.hp)}`] },
  undying: { glyph: '命', name: '勾销生死簿', levels: [`倒下时原地站起来，回复${share(P.undying.heal)}体力。只灵一次`], rare: true },
  // ---- 本事 ----
  shatter: { glyph: '定', name: '破定', levels: ['定身解除时当场炸开，波及四周', '爆炸的伤害翻倍'], needs: 'bind' },
  hair: { glyph: '毫', name: '满把毫毛', levels: [`放任何技能，都会多化出${count(P.hair.clones[0])}个分身`, `多化出${count(P.hair.clones[1])}个分身`], rare: true },
  embers: { glyph: '轮', name: '火尖轮', levels: ['风火棍转动时四处甩出火团', `火团的伤害提高${tenths(P.embers.more)}`], needs: 'whirl' },
  echo: { glyph: '回', name: '念念不忘', levels: [`放技能时有${tenths(P.echo.chance[0])}的机会不进冷却`, `机会提高到${tenths(P.echo.chance[1])}`] },
  pill: { glyph: '丹', name: '九转金丹', levels: [`技能少耗${tenths(P.pill.save[0])}灵力，玉露和吐纳多回${share(P.pill.regen)}`, `少耗${tenths(P.pill.save[1])}灵力，玉露和吐纳再多回${share(P.pill.regen)}`] },
  ease: { glyph: '柱', name: '定海', levels: [`擎天柱只要${tenths(P.ease.fury)}的怒气就能放`], needs: 'pillar' },
  giant: { glyph: '法', name: '法天象地', levels: [`身子变大一圈，伤害提高${tenths(P.giant.damage)}，够得更远，也更容易挨打`], rare: true },
  greed: { glyph: '财', name: '聚宝盆', levels: [`此行得到的灵砂多${tenths(P.greed.sand)}，更容易掉装备`, `灵砂再多${tenths(P.greed.sand)}`] },
}

export const boonIds = Object.keys(boonDefs) as BoonId[]
export const boonMax = (id: BoonId) => boonDefs[id].levels.length

interface OfferContext {
  boons: Boons
  ranks: Record<SkillId, number>
  /** 用掉就不再出现的，比如生死簿 */
  spent: BoonId[]
  /** 刚打赢 Boss，稀罕的机缘更容易出现 */
  lucky: boolean
}

/** 三选一。已经满重的、还没学会对应本事的不会出现 */
export function rollOffer({ boons, ranks, spent, lucky }: OfferContext, roll: () => number, count = 3): BoonId[] {
  const weight = (id: BoonId) => (boonDefs[id].rare ? (lucky ? 16 : 4) : 10)
  const pool = boonIds.filter((id) => {
    const { needs } = boonDefs[id]
    return (boons[id] ?? 0) < boonMax(id) && !spent.includes(id) && (!needs || ranks[needs] > 0)
  })
  const out: BoonId[] = []
  while (out.length < count && pool.length > 0) {
    let left = roll() * pool.reduce((sum, id) => sum + weight(id), 0)
    const i = Math.max(0, pool.findIndex((id) => (left -= weight(id)) < 0))
    out.push(...pool.splice(i, 1))
  }
  return out
}
