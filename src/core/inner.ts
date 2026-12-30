import type { Hero, UpgradeBlock } from './skills'

/** 内功：不用按键、一直生效的本事。分精、气、神三组 */
export type InnerId =
  | 'vigor' | 'thirst' | 'renew' | 'husk'
  | 'sea' | 'yield' | 'breath' | 'dew'
  | 'weight' | 'gap' | 'surge' | 'insight'
export type Branch = 'essence' | 'breath' | 'spirit'

export interface InnerDef {
  /** 印上刻的那个字 */
  glyph: string
  name: string
  branch: Branch
  desc: string
  unlockLevel: number
  /** 练到第 rank 重是什么效果 */
  effect: (rank: number) => string
  /** 第 5 重另外多出来的效果 */
  perk?: string
}

export const MAX_INNER = 5
/** 每一重要花几点技能点，越往后越贵 */
export const innerCosts = [1, 1, 2, 2, 3]

/** 内功的数值，除了写成数组的，都是每重加一份。说明文字由它们写成，改这里两边一起变 */
export const innerPower = {
  vigor: { hp: 0.04 },
  thirst: { leech: [0.01, 0.015, 0.02, 0.025, 0.03] },
  /** 每秒回体力上限的几成 */
  renew: { hp: 0.0006 },
  /** 体力高于几成时才护得住 */
  husk: { above: 0.7, guard: 0.04 },
  sea: { mp: 10 },
  yield: { mp: 2 },
  /** 每秒回多少灵力 */
  breath: { mp: 0.15 },
  dew: { chance: 0.04 },
  weight: { poise: 0.1, daze: 0.3 },
  gap: { damage: 0.05 },
  /** 连击每满几下算一层，每层加多少，最多几层 */
  surge: { every: 10, damage: 0.01, most: 5 },
  insight: { frames: 1 },
}
const P = innerPower

/** 吸血每秒最多回体力上限的几成。装备的「伤害回复」和嗜血合在一起算 */
export const LEECH_CAP = 0.01

const pct = (value: number) => `${Number((value * 100).toFixed(2))}%`

export const branchNames: Record<Branch, string> = { essence: '精', breath: '气', spirit: '神' }

export const innerDefs: Record<InnerId, InnerDef> = {
  // ---- 精：体力 ----
  vigor: { glyph: '固', name: '固本', branch: 'essence', unlockLevel: 1, desc: '打熬筋骨，体力上限更高。', effect: (r) => `体力上限 +${pct(P.vigor.hp * r)}` },
  thirst: {
    glyph: '血', name: '嗜血', branch: 'essence', unlockLevel: 5, desc: `打出的伤害化成体力。和装备的伤害回复合在一起，每秒最多回体力上限的 ${pct(LEECH_CAP)}。`,
    effect: (r) => `伤害的 ${pct(P.thirst.leech[r - 1])} 化为体力`,
  },
  renew: { glyph: '生', name: '生息', branch: 'essence', unlockLevel: 10, desc: '气血绵绵不绝，体力自己慢慢往回长。', effect: (r) => `每秒回 ${pct(P.renew.hp * r)} 体力` },
  husk: { glyph: '护', name: '护体', branch: 'essence', unlockLevel: 15, desc: `体力高于 ${pct(P.husk.above)} 时，一口真气护住全身。`, effect: (r) => `受到的伤害 -${pct(P.husk.guard * r)}` },
  // ---- 气：灵力 ----
  sea: { glyph: '海', name: '纳海', branch: 'breath', unlockLevel: 1, desc: '气海扩开，装得下更多灵力。', effect: (r) => `灵力上限 +${P.sea.mp * r}` },
  yield: { glyph: '化', name: '化劲', branch: 'breath', unlockLevel: 5, desc: '看破时借来对方的力道，多回一些灵力。', effect: (r) => `看破多回 ${P.yield.mp * r} 点灵力` },
  breath: { glyph: '吐', name: '吐纳', branch: 'breath', unlockLevel: 10, desc: '一呼一吸之间，灵力自己慢慢往回涨。', effect: (r) => `每秒回 ${Number((P.breath.mp * r).toFixed(2))} 点灵力` },
  dew: { glyph: '露', name: '凝露', branch: 'breath', unlockLevel: 15, desc: '打倒小怪时，更容易凝出玉露。无底洞里效果减半。', effect: (r) => `玉露掉率 +${pct(P.dew.chance * r)}` },
  // ---- 神：招式 ----
  weight: { glyph: '钧', name: '千钧', branch: 'spirit', unlockLevel: 1, desc: '棍上分量更足，更快打破苔石魈、拖锚鲶和 Boss 这类硬骨头的架势。', effect: (r) => `削韧 +${pct(P.weight.poise * r)}`, perk: `Boss 被打破架势后，多晕 ${pct(P.weight.daze)}` },
  gap: { glyph: '隙', name: '乘隙', branch: 'spirit', unlockLevel: 5, desc: '敌人收招不及，或者正在晕眩时，下手更重。', effect: (r) => `对露出破绽的敌人伤害 +${pct(P.gap.damage * r)}` },
  surge: {
    glyph: '浪', name: '叠浪', branch: 'spirit', unlockLevel: 10, desc: `连击每满 ${P.surge.every} 下叠一层，最多 ${P.surge.most} 层。连击断了就从头来。`,
    effect: (r) => `每层伤害 +${pct(P.surge.damage * r)}`,
  },
  insight: { glyph: '眼', name: '心眼', branch: 'spirit', unlockLevel: 15, desc: '看得更真切，闪身早一点也能看破。', effect: (r) => `看破时机放宽 ${P.insight.frames * r} 帧`, perk: '看破之后，立刻就能再闪' },
}

export const innerIds = Object.keys(innerDefs) as InnerId[]

export const noInner = () => Object.fromEntries(innerIds.map((id) => [id, 0])) as Record<InnerId, number>

/** 下一重要花几点 */
export const innerCost = (rank: number) => innerCosts[rank] ?? 0

/** 不能再练时返回原因，能练时返回 null */
export function innerBlock(hero: Hero, id: InnerId): UpgradeBlock | null {
  const rank = hero.inner[id]
  if (rank >= MAX_INNER) return 'max'
  if (hero.level < innerDefs[id].unlockLevel) return 'level'
  return hero.points >= innerCost(rank) ? null : 'points'
}
