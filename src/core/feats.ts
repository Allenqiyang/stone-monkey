import { BOSS_EVERY } from './abyss'
import { enemyDefs, type EnemyKind } from './enemies'
import { formDefs, formKinds } from './forms'
import type { Grade, LevelId } from './stage'
import type { World } from './world'

/** 图谱上有名字的妖怪，木桩不算 */
export type Quarry = Exclude<EnemyKind, 'dummy'>
export const quarries = (Object.keys(enemyDefs) as EnemyKind[]).filter((k): k is Quarry => k !== 'dummy')

/** 每一关里住着哪几种妖怪，Boss 压轴 */
export const dwellers: Record<LevelId, Quarry[]> = {
  cloud: ['shroom', 'jar', 'vine', 'brute', 'bell'],
  ferry: ['heron', 'puffer', 'catfish', 'lotus', 'clam'],
  mural: ['tadpole', 'rat', 'guard', 'copycat', 'brush'],
  ridge: ['swallow', 'weasel', 'flyer', 'bamboo', 'kite'],
}

/** 功果：换得来技能点的战绩 */
export interface Feats {
  /** 每一关拿过的最好评价，没通关过就没有 */
  grades: Partial<Record<LevelId, Grade>>
  /** 无底洞打通过的最深一层 */
  depth: number
  /** 图谱：每种妖怪收服过几只 */
  hunts: Record<Quarry, number>
}

/** 各样战绩给几点。图谱上每到一个数给 1 点 */
export const featPower = { clear: 3, ace: 2, floors: 2, hunts: [30, 100], bosses: [3, 10] }

export const newFeats = (): Feats => ({ grades: {}, depth: 0, hunts: Object.fromEntries(quarries.map((k) => [k, 0])) as Record<Quarry, number> })

/** 这种妖怪收服到几只能得技能点 */
export const huntGoals = (kind: Quarry) => (enemyDefs[kind].boss ? featPower.bosses : featPower.hunts)

/** 这些战绩一共值几点 */
export function featPoints({ grades, depth, hunts }: Feats): number {
  const stages = Object.values(grades).reduce((sum, grade) => sum + featPower.clear + (grade === '甲' ? featPower.ace : 0), 0)
  const goals = quarries.reduce((sum, k) => sum + huntGoals(k).filter((n) => hunts[k] >= n).length, 0)
  return stages + Math.floor(depth / BOSS_EVERY) * featPower.floors + goals
}

/** 把还没兑过的战绩换成技能点，返回这次换了几点。旧存档头一回打开时，会把以前的一次补齐 */
export function credit(w: World, why = ''): number {
  const { hero } = w
  const due = featPoints(w.feats)
  const points = due - hero.bonus
  if (points <= 0) return 0
  hero.points += points
  hero.bonus = due
  if (w.run) w.run.insight += points
  w.emit({ type: 'feat', why, points })
  return points
}

/** 图谱记上一只 */
export function hunt(w: World, kind: EnemyKind) {
  if (kind === 'dummy') return
  const n = ++w.feats.hunts[kind]
  if (huntGoals(kind).includes(n)) credit(w, `收服${enemyDefs[kind].name}满 ${n} 只`)
  for (const form of formKinds) {
    const { learn } = formDefs[form]
    if (learn?.from === kind && learn.count === n) w.emit({ type: 'formLearn', kind: form })
  }
}

const order: Grade[] = ['甲', '乙', '丙']

/** 通关一次。头一回通关、头一回拿甲都有技能点 */
export function conquer(w: World, id: LevelId, grade: Grade) {
  const { grades } = w.feats
  const old = grades[id]
  if (old && order.indexOf(old) <= order.indexOf(grade)) return
  grades[id] = grade
  credit(w, old ? `${w.stage.name}头一回拿甲` : `头一回打通${w.stage.name}`)
}

/** 无底洞打通了第 depth 层 */
export function delve(w: World, depth: number) {
  if (depth <= w.feats.depth) return
  w.feats.depth = depth
  credit(w, `头一回打通无底洞第 ${depth} 层`)
}
