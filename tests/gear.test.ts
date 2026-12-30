import { describe, expect, it } from 'vitest'
import { boonDefs } from '../src/core/boons'
import { BAG_SIZE, enhanceCost, forge, itemStats, mainValue, newBag, plusCap, readBag, rarityNames, rollRarity, sandValue, slots, themeDefs, totalStats, type Item, type Rarity, type Theme } from '../src/core/gear'
import { gainXp } from '../src/core/rewards'
import { freeRank, maxHp, skillIds, skills, xpToNext } from '../src/core/skills'
import { count, numeral, percent, seconds, share, tenths } from '../src/core/words'
import { SHOT_REFLECT_DAMAGE, World, type GameEvent } from '../src/core/world'
import { frame } from './bots'

/** 固定随机数为中间值，得到可预期的装备 */
const make = (id: number, theme: Theme, slot: Item['slot'], rarity: Rarity = 0) => forge(id, theme, rarity, () => 0.5, slot)

function dress(theme: Theme, count: number, spawns = [{ kind: 'dummy' as const, x: 1000 }]) {
  const w = new World(undefined, undefined, spawns)
  w.aggro = false
  const bag = newBag()
  slots.slice(0, count).forEach((slot, i) => (bag.worn[slot] = make(i + 1, theme, slot)))
  w.useBag(bag)
  // 会心带随机，逻辑测试里关掉
  w.stats.crit = 0
  w.player.x = 940
  return w
}

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

const firstHit = (w: World, key: 'attack' | 'launcher' = 'attack') => {
  const hit = run(w, 1, frame([key])).concat(run(w, 20)).find((e) => e.type === 'hit')
  if (!hit || hit.type !== 'hit') throw new Error('没有命中')
  return hit
}

describe('装备生成', () => {
  it('品质越高词条越多、主属性越强，词条不重复', () => {
    const items = ([0, 1, 2, 3] as Rarity[]).map((r) => make(1, 'bell', 'weapon', r))
    items.forEach((item, r) => {
      expect(item.extra).toHaveLength(r)
      expect(new Set(itemStats(item, 1).map(([s]) => s)).size).toBe(r + 1)
      if (r > 0) expect(item.main).toBeGreaterThan(items[r - 1].main)
    })
  })

  it('品质概率符合权重', () => {
    expect(rollRarity([60, 29, 9, 2], 0)).toBe(0)
    expect(rollRarity([60, 29, 9, 2], 0.7)).toBe(1)
    expect(rollRarity([60, 29, 9, 2], 0.999)).toBe(3)
    expect(rollRarity([0, 40, 42, 18], 0)).toBe(1)
  })
})

describe('装备跟着人物等级走', () => {
  it('哪一级都是品质高的强，早拿到的仙品不会被后来的灵品比下去', () => {
    for (const level of [1, 7, 28, 60]) {
      for (const slot of slots) {
        // 手气最差的高一档，也不输手气平平的低一档
        for (const rarity of [1, 2, 3] as Rarity[]) {
          const [better, worse] = [forge(1, 'bell', rarity, () => 0, slot), make(2, 'catfish', slot, (rarity - 1) as Rarity)]
          expect(mainValue(better, level), `${level} 级 ${slot} ${rarityNames[rarity]}`).toBeGreaterThan(mainValue(worse, level))
        }
      }
    }
  })

  it('升一级，身上的主、副属性立刻跟着涨，体力回满到新的上限', () => {
    const w = dress('jar', 0)
    w.bag.items = [make(1, 'jar', 'armor', 3)]
    w.equip(1)
    const before = { ...w.stats }
    w.player.hp = 1
    gainXp(w, xpToNext(1))
    expect(w.hero.level).toBe(2)
    for (const [stat, value] of itemStats(w.bag.worn.armor!, 1)) expect(w.stats[stat] / before[stat], `${stat} ${value}`).toBeCloseTo(1.07, 6)
    expect(w.maxHp).toBe(Math.round(maxHp(2) + mainValue(w.bag.worn.armor!, 2)))
    expect(w.player.hp).toBe(w.maxHp)
  })
})

describe('行囊', () => {
  it('穿上后属性生效，换下的装备回到行囊', () => {
    const w = dress('jar', 0)
    w.bag.items = [make(1, 'jar', 'armor'), make(2, 'vine', 'armor', 2)]
    expect(w.equip(1)).toBe(true)
    expect(w.maxHp).toBe(Math.round(maxHp(1) + mainValue(w.bag.worn.armor!, 1)))
    w.equip(2)
    expect(w.bag.items.map((i) => i.id)).toEqual([1])
    expect(w.unequip('armor')).toBe(true)
    expect(w.bag.items).toHaveLength(2)
    expect(w.maxHp).toBe(maxHp(1))
  })

  it('卸下加体力的装备时，当前体力不会超过上限', () => {
    const w = dress('jar', 3)
    w.player.hp = w.maxHp
    w.unequip('armor')
    expect(w.player.hp).toBe(w.maxHp)
  })

  it('熔炼得灵砂，强化消耗灵砂并提升主属性，有次数上限', () => {
    const w = dress('jar', 1)
    const item = w.bag.worn.weapon!
    w.bag.items = [make(9, 'vine', 'boots', 3)]
    expect(w.enhance(item.id)).toBe(false)
    const spare = w.bag.items[0]
    expect(w.smelt(9)).toBe(sandValue(spare))
    const before = w.stats.attack
    const cost = enhanceCost(item)
    expect(w.enhance(item.id)).toBe(true)
    expect(w.bag.sand).toBe(sandValue(spare) - cost)
    expect(w.stats.attack).toBeGreaterThan(before)
    w.bag.sand = 9999
    for (let i = 0; i < 10; i++) w.enhance(item.id)
    expect(item.plus).toBe(plusCap(item))
  })

  it('Boss 必掉三件且不出凡品，走近自动拾取；行囊满了熔成灵砂', () => {
    const w = new World(undefined, undefined, [{ kind: 'bell', x: 1000 }])
    w.aggro = false
    w.enemies[0].hp = 1
    w.player.x = 900
    w.bag.items = Array.from({ length: BAG_SIZE - 1 }, (_, i) => make(i + 1, 'shroom', 'boots'))
    w.bag.nextId = 100
    // 练武场掉率减半，挑一个必定触发的随机种子
    w.luck = 0
    const events = run(w, 1, frame(['attack'])).concat(run(w, 200))
    const dropped = events.flatMap((e) => (e.type === 'drop' ? [e.item] : []))
    expect(dropped).toHaveLength(3)
    for (const item of dropped) expect(item.rarity).toBeGreaterThan(0)
    expect(events.filter((e) => e.type === 'loot')).toHaveLength(3)
    expect(w.bag.items).toHaveLength(BAG_SIZE)
    expect(w.bag.sand).toBeGreaterThan(0)
  })
})

describe('存档', () => {
  it('能原样读回，损坏的装备被丢弃', () => {
    const bag = newBag()
    bag.items = [make(3, 'vine', 'charm', 2)]
    bag.worn.weapon = make(7, 'bell', 'weapon', 3)
    bag.sand = 12
    const back = readBag(JSON.parse(JSON.stringify(bag)))
    expect(back).toMatchObject({ items: bag.items, worn: bag.worn, sand: 12, nextId: 8 })
    const broken = readBag({ items: [{ slot: 'wings' }, null, 5], worn: { weapon: bag.items[0] }, sand: 'x' })
    expect(broken).toEqual(newBag())
    expect(readBag('oops')).toEqual(newBag())
  })

  it('旧存档里带等级的装备折算一次：在掉落时的等级上数值不变，往后跟着人物涨', () => {
    // 7 级掉的仙品和 28 级掉的灵品，照以前的存法
    const old = {
      items: [{ id: 2, slot: 'armor', theme: 'catfish', rarity: 2, level: 28, plus: 0, main: 92, extra: [['guard', 0.124], ['leech', 0.024]] }],
      worn: { armor: { id: 1, slot: 'armor', theme: 'bell', rarity: 3, level: 7, plus: 2, main: 54, extra: [['speed', 0.048], ['leech', 0.017], ['haste', 0.095]] } },
      sand: 63, nextId: 3,
    }
    const bag = readBag(old)
    const [bell, anchor] = [bag.worn.armor!, bag.items[0]]
    const values = (item: Item, level: number) => itemStats(item, level).map(([, v]) => v)
    values(bell, 7).forEach((v, i) => expect(v).toBeCloseTo([54 * 1.24, 0.048, 0.017, 0.095][i], 6))
    values(anchor, 28).forEach((v, i) => expect(v).toBeCloseTo([92, 0.124, 0.024][i], 6))
    expect(mainValue(bell, 28)).toBeGreaterThan(mainValue(anchor, 28))
    expect(bell).not.toHaveProperty('level')
    // 存了再读，不会又折一遍
    expect(readBag(JSON.parse(JSON.stringify(bag)))).toEqual(bag)
  })
})

describe('说明文字', () => {
  it('数值写成中文', () => {
    expect([0.6, 0.25, 0.18, 0.2, 1.2, 2].map(tenths)).toEqual(['六成', '两成五', '一成八', '两成', '一倍二', '两倍'])
    expect([share(0.5), share(0.3), percent(0.03), numeral(15), numeral(40), count(2)]).toEqual(['一半', '三成', '百分之三', '十五', '四十', '两'])
    expect([20, 240, 540, 90].map(seconds)).toEqual(['三分之一秒', '四秒', '九秒', '1.5 秒'])
  })

  it('机缘、套装和技能的说明里没有漏填的数值', () => {
    const texts = [
      ...Object.values(boonDefs).flatMap((d) => d.levels), ...Object.values(themeDefs).flatMap((d) => [d.two, d.four]), ...Object.values(skills).flatMap((d) => Object.values(d.perks)),
    ]
    for (const text of texts) expect(text).not.toMatch(/undefined|NaN|零成/)
  })
})

describe('套装效果', () => {
  it('伤害加成、会心都会体现在命中上', () => {
    const w = dress('shroom', 1)
    w.stats.attack = 0.5
    expect(firstHit(w).damage).toBe(18)
    const c = dress('shroom', 1)
    Object.assign(c.stats, { attack: 0, crit: 1, critDamage: 0.5 })
    expect(firstHit(c)).toMatchObject({ damage: 24, crit: true })
  })

  it('菇林：两件缩短闪身冷却，四件看破后增伤', () => {
    const w = dress('shroom', 4)
    run(w, 1, frame(['dodge']))
    expect(w.player.dodgeCooldown).toBeLessThan(w.tuning.dodge.cooldown * 0.8)
    run(w, 4)
    w.hurtPlayer({ damage: 5, stun: 5, knockX: 0, knockY: 0 }, 1)
    expect(w.edge).toBeGreaterThan(200)
  })

  it('窑火：四件时如意砸甩出火团', () => {
    const w = dress('jar', 4, [{ kind: 'dummy', x: 2000 }])
    Object.assign(w.player, { move: 'light5', moveFrame: 12 })
    run(w, 2)
    const ember = w.shots.find((s) => s.reflected)
    expect(ember?.power).toBeCloseTo(0.75)
    expect(SHOT_REFLECT_DAMAGE * ember!.power).toBe(24)
  })

  it('缠藤：四件时挑山把目标缠在半空', () => {
    const w = dress('vine', 4)
    firstHit(w, 'launcher')
    const events = run(w, 30)
    expect(events.some((e) => e.type === 'snag')).toBe(true)
    expect(w.enemies[0].bound).toBeGreaterThan(0)
    expect(w.enemies[0].y).toBeLessThan(-60)
  })

  it('镇石：四件时轻击打不断动作，重击照样打断', () => {
    const w = dress('brute', 4)
    run(w, 1, frame(['attack']))
    w.hurtPlayer({ damage: 9, stun: 20, knockX: 3, knockY: 0 }, 1)
    expect(w.player.move).toBe('light1')
    w.player.invuln = 0
    w.hurtPlayer({ damage: 22, stun: 20, knockX: 3, knockY: 0 }, 1)
    expect(w.player.move).toBeNull()
  })

  it('鸣钟：四件时擎天柱震到远处的敌人', () => {
    const w = dress('bell', 4, [{ kind: 'dummy', x: 1000 }])
    w.player.x = 600
    w.hero.ranks.pillar = 1
    w.hero.fury = 100
    const events = run(w, 1, frame(['pillar'])).concat(run(w, 60))
    expect(events.some((e) => e.type === 'chime')).toBe(true)
    expect(events.some((e) => e.type === 'hit')).toBe(true)
  })

  it('属性有上限，堆不出无敌', () => {
    const worn = Object.fromEntries(slots.map((slot, i) => [slot, { ...make(i, 'brute', slot), extra: [['guard', 0.5], ['speed', 0.5]] as Item['extra'] }]))
    const stats = totalStats(worn, 1)
    expect(stats.guard).toBeLessThanOrEqual(0.45)
    expect(stats.speed).toBeLessThanOrEqual(0.25)
  })
})

describe('散功重修', () => {
  it('返还全部技能点，保留初始技能，且不会凭空多出点数', () => {
    const w = new World(undefined, undefined, [])
    w.hero.level = 6
    w.hero.points = 5
    for (const id of ['cloud', 'cloud', 'whirl', 'bind'] as const) expect(w.upgradeSkill(id)).toBe(true)
    w.resetSkills()
    expect(w.hero.points).toBe(5)
    for (const id of skillIds) expect(w.hero.ranks[id]).toBe(freeRank(id))
    w.resetSkills()
    expect(w.hero.points).toBe(5)
  })
})
