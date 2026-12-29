import type { SkillId } from './skills'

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

/** 无底洞里的临时机缘。只在这一趟有效，回到地面就散了 */
export const boonDefs: Record<BoonId, BoonDef> = {
  // ---- 棍法 ----
  feint: { glyph: '影', name: '回马枪', levels: ['闪身后的下一棍必定会心，伤害提高六成', '伤害提高到一倍二', '伤害提高到一倍八'] },
  thunder: { glyph: '雷', name: '引雷诀', levels: ['普攻第五棍引一道天雷，劈中身前的敌人', '天雷的伤害提高六成', '天雷的伤害再提高六成'] },
  burn: { glyph: '火', name: '三昧真火', levels: ['打中敌人有三成机会点着，持续灼烧', '灼烧伤害翻倍', '灼烧伤害变成三倍'] },
  long: { glyph: '长', name: '如意随心', levels: ['金箍棒变长，棍子够得到的范围大一圈', '再长一截'] },
  quake: { glyph: '震', name: '踏地', levels: ['坠石的震波又宽又重，把四周的敌人都掀起来', '震波更宽，伤害更高'] },
  volley: { glyph: '返', name: '一还三', levels: ['打回去的飞行物，一发变三发'] },
  reap: { glyph: '收', name: '收妖葫芦', levels: ['小怪体力低于一成八，一棍收走', '低于三成就能收走'] },
  eyes: { glyph: '睛', name: '火眼金睛', levels: ['会心提高一成五；每次会心，所有技能少等三分之一秒', '会心再提高一成五'] },
  brink: { glyph: '怒', name: '背水', levels: ['体力不到一半时，伤害提高四成五', '伤害提高到九成'] },
  // ---- 身法与保命 ----
  gale: { glyph: '风', name: '芭蕉风', levels: ['看破时卷起一阵狂风，把四周的敌人刮上天', '狂风的伤害翻倍'] },
  leap: { glyph: '跃', name: '踏云步', levels: ['空中多跳一次，每次空中起跳都踏出一圈气浪', '再多跳一次'] },
  thorns: { glyph: '刺', name: '以牙还牙', levels: ['挨打时震开四周，把受到的伤害加倍奉还', '奉还的伤害翻倍'] },
  dome: { glyph: '罩', name: '金光罩', levels: ['每一波开战都罩上一层金光，挡下一次伤害'], rare: true },
  drain: { glyph: '饮', name: '痛饮', levels: ['连击每满十五下，回复百分之三的体力', '回复提高到百分之五'] },
  life: { glyph: '寿', name: '蟠桃宴', levels: ['体力上限提高两成五，并回复同样多的体力', '再提高两成五', '再提高两成五'] },
  undying: { glyph: '命', name: '勾销生死簿', levels: ['倒下时原地站起来，回复一半体力。只灵一次'], rare: true },
  // ---- 本事 ----
  shatter: { glyph: '定', name: '破定', levels: ['定身解除时当场炸开，波及四周', '爆炸的伤害翻倍'], needs: 'bind' },
  hair: { glyph: '毫', name: '满把毫毛', levels: ['放任何技能，都会多化出两个分身', '多化出三个分身'], rare: true },
  embers: { glyph: '轮', name: '火尖轮', levels: ['风火棍转动时四处甩出火团', '火团的伤害提高八成'], needs: 'whirl' },
  echo: { glyph: '回', name: '念念不忘', levels: ['放技能时有两成五的机会不进冷却', '机会提高到四成五'] },
  pill: { glyph: '丹', name: '九转金丹', levels: ['技能少耗三成灵力，灵力恢复加快一半', '少耗五成灵力，恢复再加快一半'] },
  ease: { glyph: '柱', name: '定海', levels: ['擎天柱只要六成五的怒气就能放'], needs: 'pillar' },
  giant: { glyph: '法', name: '法天象地', levels: ['身子变大一圈，伤害提高三成，够得更远，也更容易挨打'], rare: true },
  greed: { glyph: '财', name: '聚宝盆', levels: ['此行得到的灵砂多五成，更容易掉装备', '灵砂再多五成'] },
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
