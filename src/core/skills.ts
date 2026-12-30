import { noInner, type InnerId } from './inner'
import { tenths } from './words'

export type SkillId = 'launcher' | 'chase' | 'whirl' | 'clones' | 'cloud' | 'cleave' | 'bind' | 'pillar'

export interface SkillDef {
  name: string
  key: string
  desc: string
  mp: number
  fury: number
  /** 冷却帧数（60 帧为 1 秒） */
  cooldown: number
  unlockLevel: number
  /** 空中能否施放 */
  air: boolean
  /** 第 3、5 重的质变效果 */
  perks: { 3: string; 5: string }
}

export const MAX_RANK = 5
/** 灵力上限的底子。练了纳海会更高，实际用 World.maxMp */
export const MAX_MP = 100
export const MAX_FURY = 100

/** 第 3、5 重质变的数值。说明文字由它们写成，改这里两边一起变 */
export const perkPower = {
  /** 只返还一半，不然挑山等于白放 */
  launcher: { mp: 4 },
  /** 砸落时震开多远、伤害多少；第 5 重卷起旁边敌人的那一下打多重 */
  chase: { reach: 150, damage: 24, lift: 8 },
  whirl: { range: 0.3, speed: 2 },
  cloud: { haste: 0.4, refund: 0.5 },
  /** 初始、第 3 重、第 5 重各有几个分身 */
  clones: { count: [3, 5, 7] },
  bind: { time: 0.4, damage: 0.3 },
  pillar: { range: 0.3 },
}
const K = perkPower

export const skills: Record<SkillId, SkillDef> = {
  launcher: {
    name: '挑山', key: 'U', desc: '自下而上撩棍，把敌人挑上半空，命中后可跳跃追击。',
    mp: 8, fury: 0, cooldown: 50, unlockLevel: 1, air: false,
    perks: { 3: `命中返还 ${K.launcher.mp} 点灵力`, 5: '附带向前的震地波' },
  },
  chase: {
    name: '赶月', key: 'Y', desc: '跃上半空，追着被挑飞的敌人连打五棍，最后一棍把它砸回地面。自己跳起来也能用。',
    mp: 18, fury: 0, cooldown: 200, unlockLevel: 2, air: true,
    perks: { 3: '敌人砸到地上时，震开旁边的敌人', 5: '跃起时把附近的敌人一起卷上半空' },
  },
  whirl: {
    name: '风火棍', key: 'I', desc: '舞棍成轮，边走边打，把周围敌人卷到身前，最后一击震飞。',
    mp: 25, fury: 0, cooldown: 240, unlockLevel: 1, air: true,
    perks: { 3: `卷吸范围扩大${tenths(K.whirl.range)}`, 5: '旋转时移动速度翻倍' },
  },
  cloud: {
    name: '筋斗云', key: 'L', desc: '驾云疾冲，穿过敌人并留下一击，空中也能用。',
    mp: 12, fury: 0, cooldown: 80, unlockLevel: 2, air: true,
    perks: { 3: `冷却缩短${tenths(K.cloud.haste)}`, 5: '命中敌人时冷却立即减半' },
  },
  clones: {
    name: '身外身', key: 'O', desc: '拔一把毫毛，化出分身持棍向前冲杀。',
    mp: 30, fury: 0, cooldown: 360, unlockLevel: 3, air: true,
    perks: { 3: `分身增至 ${K.clones.count[1]} 个`, 5: `分身增至 ${K.clones.count[2]} 个` },
  },
  cleave: {
    name: '撼岳', key: 'F', desc: '举棍过顶，站定蓄力，再一棍砸下，最能打破霸体。蓄力时挨打会被打断，灵力退回。',
    mp: 22, fury: 0, cooldown: 360, unlockLevel: 3, air: false,
    perks: { 3: '蓄力时挨打也不会被打断', 5: '蓄力快三分之一' },
  },
  bind: {
    name: '定身法', key: 'H', desc: '定住周围敌人。定身时受伤更重，积攒的击退会在解除时一次爆发。',
    mp: 35, fury: 0, cooldown: 600, unlockLevel: 4, air: true,
    perks: { 3: `定身时间延长${tenths(K.bind.time)}`, 5: `对定身目标的伤害再提高${tenths(K.bind.damage)}` },
  },
  pillar: {
    name: '擎天柱', key: 'P', desc: '怒气攒满后施放。巨棍从天而降，砸出一片震荡。',
    mp: 0, fury: 100, cooldown: 300, unlockLevel: 5, air: false,
    perks: { 3: `砸击范围扩大${tenths(K.pillar.range)}`, 5: '再落下第二根' },
  },
}

export const skillIds = Object.keys(skills) as SkillId[]

/** 每升一重提高 22% 伤害 */
export const rankPower = (rank: number) => 1 + 0.22 * Math.max(0, rank - 1)

export interface Hero {
  level: number
  xp: number
  points: number
  mp: number
  fury: number
  ranks: Record<SkillId, number>
  /** 内功各练到第几重 */
  inner: Record<InnerId, number>
  /** 靠战绩换来过几点技能点，见 feats.ts */
  bonus: number
  cooldowns: Record<SkillId, number>
}

const perSkill = (value: (id: SkillId) => number) =>
  Object.fromEntries(skillIds.map((id) => [id, value(id)])) as Record<SkillId, number>

export const newHero = (): Hero => ({
  level: 1, xp: 0, points: 0, mp: MAX_MP, fury: 0,
  ranks: perSkill(freeRank),
  inner: noInner(),
  bonus: 0,
  cooldowns: perSkill(() => 0),
})

export const maxHp = (level: number) => 100 + (level - 1) * 12

/** 初始就会的技能自带第 1 重，不占技能点 */
export const freeRank = (id: SkillId) => (skills[id].unlockLevel === 1 ? 1 : 0)

export const xpToNext = (level: number) => 30 + level * 20

export type UpgradeBlock = 'max' | 'level' | 'points'

/** 不能升级时返回原因，能升级时返回 null */
export function upgradeBlock(hero: Hero, id: SkillId): UpgradeBlock | null {
  if (hero.ranks[id] >= MAX_RANK) return 'max'
  if (hero.level < skills[id].unlockLevel) return 'level'
  return hero.points > 0 ? null : 'points'
}
