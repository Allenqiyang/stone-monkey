import { describe, expect, it } from 'vitest'
import { floorAt } from '../src/core/abyss'
import { enemyDefs, spawnEnemy, type EnemyKind, type Spawn } from '../src/core/enemies'
import { ascendCost, forge, plusCaps, rarityNames, sandValue, type Rarity } from '../src/core/gear'
import { dropLoot, dropOdds, dropScale, keepsake } from '../src/core/rewards'
import { journey, pathOf, stages, wavesOf, type Route, type StageDef } from '../src/core/stage'
import { World } from '../src/core/world'

type Yield = [number, number, number, number]
const plus = (a: Yield, b: Yield) => a.map((v, i) => v + b[i]) as Yield
const none: Yield = [0, 0, 0, 0]

/** 打倒这一批，四档品质平均各掉几件。Boss 召来的帮手不算，实际会略高一点 */
function yieldOf(spawns: Spawn[], scale: number, fortune?: number, deep = false): Yield {
  return spawns.map((s): Yield => {
    // 打跑为止的那一只只抖落一件，不走平常的掉落
    if (s.flees) return keepsake.map((n) => n / keepsake.reduce((a, b) => a + b)) as Yield
    const odds = dropOdds(s, scale, fortune, deep)
    if (!odds) return none
    const total = odds.weights.reduce((a, b) => a + b, 0)
    return odds.weights.map((w) => (w / total) * odds.chance * enemyDefs[s.kind].drop!.count) as Yield
  }).reduce(plus, none)
}
/** 照实际走的那条路数，另一条路上的不算 */
const crowd = (stage: StageDef, route: Route, boss: boolean) => pathOf(stage, route).filter((s) => !!s.boss === boss).flatMap((s) => wavesOf(s, route).flat())
const haul = (id: (typeof journey)[number], route: Route) => {
  const { name, fortune } = stages[id]
  const [mobs, boss] = [false, true].map((b) => yieldOf(crowd(stages[id], route, b), dropScale.run, fortune))
  return { id, name, mobs, boss, all: plus(mobs, boss) }
}

const levels = journey.map((id) => haul(id, 'low'))
const ridgeHigh = haul('ridge', 'high')
const levelOf = (id: (typeof journey)[number]) => levels.find((l) => l.id === id)!

/** 无底洞每五层的产出，许多趟取平均。第 0 段是第 1 到 5 层 */
const SEEDS = 120
const bands = Array.from({ length: 8 }, (_, band) => {
  let sum = none
  for (let s = 0; s < SEEDS; s++) {
    for (let i = 1; i <= 5; i++) {
      const { stage } = floorAt(s * 977 + 5, band * 5 + i)
      sum = plus(sum, yieldOf(stage.sections[0].waves.flat(), dropScale.abyss, stage.fortune, true))
    }
  }
  return sum.map((v) => v / SEEDS) as Yield
})

if (process.env.BALANCE) {
  const row = (y: Yield) => ({ ...Object.fromEntries(rarityNames.map((n, i) => [n, +y[i].toFixed(i === 3 ? 3 : 1)])), 合计: +y.reduce((a, b) => a + b).toFixed(1) })
  console.table(Object.fromEntries([...levels.map((l) => [l.name, row(l.all)]), ['纸鸢岭，走上路', row(ridgeHigh.all)], ...bands.map((b, i) => [`无底洞 ${i * 5 + 1}～${i * 5 + 5} 层`, row(b)])]))
}

/** 目标节奏：夜渡云台约 20 趟一件仙品，沉灯古渡约 10 趟一件，全身仙品约 40 趟 */
describe('掉落产出', () => {
  it('夜渡云台的小怪不掉仙品，哑钟约二十趟一件', () => {
    const { mobs, boss } = levelOf('cloud')
    expect(mobs[3]).toBe(0)
    expect(boss[3]).toBeGreaterThan(0.04)
    expect(boss[3]).toBeLessThan(0.065)
  })

  it('沉灯古渡约十趟一件仙品', () => {
    const { all } = levelOf('ferry')
    expect(all[3]).toBeGreaterThan(0.085)
    expect(all[3]).toBeLessThan(0.13)
  })

  it('千灯画壁约八趟一件仙品，比沉灯古渡略多', () => {
    const { all } = levelOf('mural')
    expect(all[3]).toBeGreaterThan(levelOf('ferry').all[3])
    expect(all[3]).toBeGreaterThan(0.11)
    expect(all[3]).toBeLessThan(0.13)
    expect(all.reduce((a, b) => a + b)).toBeCloseTo(13.8, 0)
  })

  it('纸鸢岭约五趟半一件仙品，两条路一样多', () => {
    const [low, high] = [levelOf('ridge').all, ridgeHigh.all]
    expect(Math.abs(low[3] - high[3])).toBeLessThan(0.005)
    for (const all of [low, high]) {
      expect(all[3]).toBeGreaterThan(0.17)
      expect(all[3]).toBeLessThan(0.2)
      // 件数比第三关少，好的多
      expect(all.reduce((a, b) => a + b)).toBeLessThan(levelOf('mural').all.reduce((a, b) => a + b))
    }
  })

  it.each(levels)('$name 的产出不超过上限', ({ id, all }) => {
    // 纸鸢岭难了一大截，仙品的上限单独放宽
    expect(all[3]).toBeLessThan(id === 'ridge' ? 0.2 : 0.13)
    expect(all[2]).toBeLessThan(4)
    expect(all.reduce((a, b) => a + b)).toBeLessThan(15)
  })

  it('无底洞越深越容易出仙品：前十层很少，十五层往后每五层都比打一趟沉灯古渡多得多', () => {
    const rare = bands.map((b) => b[3])
    for (let i = 1; i < rare.length; i++) expect(rare[i], `第 ${i * 5 + 1} 层起`).toBeGreaterThan(rare[i - 1])
    expect(rare[0] + rare[1]).toBeLessThan(0.25)
    expect(rare[3]).toBeGreaterThan(levelOf('ferry').all[3] * 2)
    expect(Math.max(...rare)).toBeLessThan(0.6)
  })

  it('每种敌人单看也不会太松：仙品的权重，小怪不过百分之一，Boss 不过百分之三', () => {
    for (const [kind, { drop, boss }] of Object.entries(enemyDefs)) {
      if (drop) expect(drop.weights[3] / drop.weights.reduce((a, b) => a + b), kind).toBeLessThanOrEqual(boss ? 0.03 : 0.01)
    }
  })

  it('实际掉出来的和算出来的对得上', () => {
    const drops = (kind: EnemyKind, rounds: number) => {
      const w = new World(undefined, undefined, [])
      w.enterStage(stages.ferry)
      const e = spawnEnemy(1, { kind, x: 500 })
      for (let i = 0; i < rounds; i++) dropLoot(w, e)
      const got = w.loot.reduce((sum, n) => plus(sum, none.map((_, i) => +(i === n.item.rarity)) as Yield), none)
      return { got, want: yieldOf([{ kind, x: 0 }], dropScale.run, stages.ferry.fortune).map((v) => v * rounds) }
    }
    for (const kind of ['clam', 'catfish'] as const) {
      const { got, want } = drops(kind, 8000)
      got.forEach((n, i) => expect(Math.abs(n - want[i]), `${kind} ${rarityNames[i]}`).toBeLessThanOrEqual(5 * Math.sqrt(want[i])))
    }
  })
})

describe('升品和熔炼', () => {
  it('升品的花费盖得过熔炼多出来的灵砂，每一档都刷不出来', () => {
    for (const rarity of [0, 1, 2] as Rarity[]) {
      const item = { ...forge(1, 'heron', rarity, () => 0.5), plus: plusCaps[rarity] }
      expect(sandValue({ ...item, rarity: (rarity + 1) as Rarity }) - sandValue(item), rarityNames[rarity]).toBeLessThan(ascendCost(item))
    }
  })
})
