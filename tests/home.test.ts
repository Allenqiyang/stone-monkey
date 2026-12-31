import { describe, expect, it } from 'vitest'
import { enemyDefs } from '../src/core/enemies'
import {
  ascendCost, canAscend, enhanceCost, extraBoost, forge, itemStats, mainStat, newBag, plusCap, plusCaps, readBag, refineCost, sandValue, slots, type Item, type Rarity,
} from '../src/core/gear'
import { cloudTerrace, gradeRun, home, journey as levels, STATION_REACH, stages, lanternMural, sunkenFerry, type Grade, type StageDef } from '../src/core/stage'
import { defaultTuning } from '../src/core/tuning'
import { World, type GameEvent } from '../src/core/world'
import { slips } from '../src/render/slips'
import { careful, frame, masher, skilled, stroll, train, type Bot } from './bots'

const make = (id: number, rarity: Rarity, slot: Item['slot'] = 'weapon') => forge(id, 'heron', rarity, () => 0.5, slot)

function smithy(items: Item[], sand = 9999) {
  const w = new World(undefined, undefined, [])
  w.enterStage(home)
  w.useBag({ ...newBag(), items, sand, nextId: 100 })
  return w
}

describe('锻打', () => {
  it('上限由品质决定，锻到顶就不能再锻，也不会白扣灵砂', () => {
    ;([0, 1, 2, 3] as Rarity[]).forEach((rarity) => {
      const w = smithy([make(1, rarity)])
      for (let i = 0; i < 12; i++) w.enhance(1)
      expect(w.itemOf(1)!.plus).toBe(plusCaps[rarity])
      const { sand } = w.bag
      expect(w.enhance(1)).toBe(false)
      expect(w.bag.sand).toBe(sand)
    })
  })

  it('每次提升主属性，每满三次副属性涨一成', () => {
    const w = smithy([make(1, 2)])
    const item = w.itemOf(1)!
    const [main, extra] = itemStats(item, 1).map(([, v]) => v)
    w.enhance(1)
    expect(itemStats(item, 1)[0][1]).toBeGreaterThan(main)
    expect(itemStats(item, 1)[1][1]).toBeCloseTo(extra)
    w.enhance(1)
    w.enhance(1)
    expect(itemStats(item, 1)[1][1]).toBeCloseTo(extra * 1.1)
    expect(extraBoost(9)).toBeCloseTo(1.3)
  })

  it('锻的是身上穿的，属性立刻生效；灵砂不够就锻不了', () => {
    const w = smithy([make(1, 1)], enhanceCost(make(1, 1)))
    w.equip(1)
    const before = w.stats.attack
    expect(w.enhance(1)).toBe(true)
    expect(w.stats.attack).toBeGreaterThan(before)
    expect(w.bag.sand).toBe(0)
    expect(w.enhance(1)).toBe(false)
  })
})

describe('淬炼', () => {
  it('结果先放在一边，换上才生效，作罢则原样保留', () => {
    const w = smithy([make(1, 2)])
    const item = w.itemOf(1)!
    const old = structuredClone(item.extra)
    expect(w.refine(1, 0)).toBe(true)
    expect(w.bag.sand).toBe(9999 - refineCost(item))
    expect(item.extra).toEqual(old)
    w.settle(false)
    expect(item.extra).toEqual(old)
    w.refine(1, 1)
    const { extra } = w.trial!
    expect(w.settle(true)).toBe(true)
    expect(item.extra).toEqual([old[0], extra])
    expect(w.trial).toBeNull()
  })

  it('反复淬炼也不会出现重复的属性', () => {
    const w = smithy([make(1, 3)])
    const item = w.itemOf(1)!
    for (let i = 0; i < 200; i++) {
      w.refine(1, i % 3)
      w.settle(true)
      const ids = [mainStat[item.slot][0], ...item.extra.map(([s]) => s)]
      expect(new Set(ids).size).toBe(4)
    }
  })

  it('凡品没有副属性可淬', () => {
    const w = smithy([make(1, 0)])
    expect(w.refine(1, 0)).toBe(false)
    expect(w.bag.sand).toBe(9999)
  })
})

describe('升品', () => {
  it('锻到顶才能升，升完品质加一档、多一条副属性，锻打次数保留', () => {
    const w = smithy([make(1, 0)])
    const item = w.itemOf(1)!
    expect(w.ascend(1)).toBe(false)
    while (w.enhance(1));
    const before = itemStats(item, 1)[0][1]
    const { sand } = w.bag
    expect(canAscend(item)).toBe(true)
    const cost = ascendCost(item)
    expect(w.ascend(1)).toBe(true)
    expect(w.bag.sand).toBe(sand - cost)
    expect(item).toMatchObject({ rarity: 1, plus: plusCaps[0] })
    expect(item.extra).toHaveLength(1)
    expect(itemStats(item, 1)[0][1]).toBeGreaterThan(before)
    expect(item.plus).toBeLessThan(plusCap(item))
  })

  it('升品只看品质，和人物几级时升的没关系', () => {
    const [low, high] = [2, 11].map((level) => {
      const w = smithy([{ ...make(1, 1), plus: 5 }])
      w.hero.level = level
      w.ascend(1)
      return w.itemOf(1)!
    })
    expect(low).toEqual(high)
  })

  it('仙品到顶为止', () => {
    const w = smithy([{ ...make(1, 3), plus: 9 }])
    expect(w.ascend(1)).toBe(false)
    expect(w.bag.sand).toBe(9999)
  })
})

describe('熔炼与上锁', () => {
  it('上了锁的熔不掉，开锁后可以；锁会存进存档', () => {
    const w = smithy([make(1, 0), make(2, 1)], 0)
    w.toggleLock(1)
    expect(w.smelt(1)).toBe(0)
    expect(readBag(JSON.parse(JSON.stringify(w.bag))).items[0].locked).toBe(true)
    w.toggleLock(1)
    expect(w.smelt(1)).toBe(sandValue(make(1, 0)))
  })

  it('一路锻到仙品再熔掉一定亏，刷不出灵砂', () => {
    const w = smithy([make(1, 0)])
    const item = w.itemOf(1)!
    const worth = sandValue(item)
    for (;;) {
      while (w.enhance(1)) expect(sandValue(item) - worth).toBeLessThan(9999 - w.bag.sand)
      if (!w.ascend(1)) break
      expect(sandValue(item) - worth).toBeLessThan(9999 - w.bag.sand)
    }
    expect(item).toMatchObject({ rarity: 3, plus: 9 })
    expect(9999 - w.bag.sand).toBeGreaterThan(400)
  })

  it('以前超过现在上限的锻打次数不会被收走', () => {
    expect(readBag({ items: [{ ...make(1, 0), plus: 5 }], worn: {}, sand: 0 }).items[0].plus).toBe(5)
  })
})

function play(w: World, bot: Bot, limit = 60 * 900) {
  const events: GameEvent[] = []
  for (let t = 0; t < limit && w.run!.phase !== 'won'; t++) {
    w.step(w.enemies.some((e) => e.state !== 'dead') ? bot(w, t) : stroll(w, t))
    train(w)
    events.push(...w.events.filter((e) => e.type === 'sand'))
  }
  return events
}

describe('灵砂来源', () => {
  it('闯关打怪得灵砂，通关再按评价给一笔', () => {
    const w = new World(undefined, undefined, [])
    w.enterStage(cloudTerrace)
    const events = play(w, skilled(careful))
    const { run, bag } = w
    const grade = gradeRun(run!, cloudTerrace.par)
    expect(run!.reward).toBe(cloudTerrace.reward![grade])
    expect(run!.sand).toBeGreaterThan(run!.reward + enemyDefs.bell.bounty)
    expect(bag.sand).toBe(run!.sand)
    expect(events.reduce((sum, e) => sum + (e.type === 'sand' ? e.amount : 0), 0)).toBe(run!.sand)
  })

  it('评价越高给得越多，第二关比第一关多', () => {
    for (const { reward } of [cloudTerrace, sunkenFerry]) expect(reward!['甲']).toBeGreaterThan(reward!['乙'])
    for (const grade of ['甲', '乙', '丙'] as Grade[]) expect(sunkenFerry.reward![grade]).toBeGreaterThan(cloudTerrace.reward![grade])
  })

  it('练武场的小怪会重生，不给灵砂，免得挂着刷', () => {
    const w = new World(undefined, undefined, [{ kind: 'shroom', x: 1000 }])
    w.player.x = 930
    w.enemies[0].hp = 1
    w.step(frame(['attack']))
    for (let i = 0; i < 40; i++) w.step(frame())
    expect(w.bag.sand).toBe(0)
  })
})

describe('听瀑崖', () => {
  it('走到哪样东西跟前就认得哪样，彼此不打架', () => {
    const w = smithy([])
    const stations = home.stations!
    stations.forEach((s, i) => {
      w.player.x = s.x
      expect(w.station).toBe(s)
      if (i > 0) expect(s.x - stations[i - 1].x).toBeGreaterThan(STATION_REACH * 2)
      expect(s.x).toBeLessThan(home.width - 60)
      if (s.needs) expect(s.vacant).toBeDefined()
    })
    w.player.x = 400
    expect(w.station).toBeNull()
  })

  it('没有敌人，进来就回满体力；离开关卡后捡到的东西都还在', () => {
    const w = new World(undefined, undefined, [])
    w.enterStage(cloudTerrace)
    w.player.hp = 5
    w.bag.items = [make(1, 1)]
    w.bag.sand = 33
    w.enterStage(stages.home)
    expect(w.run).toBeNull()
    expect(w.player.hp).toBe(w.maxHp)
    expect(w.bag).toMatchObject({ sand: 33, items: [{ id: 1 }] })
    expect(w.enemies.every((e) => e.kind === 'dummy')).toBe(true)
    for (const f of home.platforms) expect(-f.y).toBeLessThan(defaultTuning.jump.height)
  })
})

/** 核算收支：刷几遍能把装备养起来 */
describe('灵砂收支', () => {
  const spend = (w: World) => {
    // 先换上更好的，其余全熔，再把灵砂平均花在身上。品质高的潜力大，哪怕眼下弱一点也换上
    for (const slot of slots) {
      const power = (i: Item) => i.rarity * 1000 + itemStats(i, 1)[0][1]
      const best = w.bag.items.filter((i) => i.slot === slot).sort((a, b) => power(b) - power(a))[0]
      if (best && (!w.bag.worn[slot] || power(best) > power(w.bag.worn[slot]!))) w.equip(best.id)
    }
    for (const i of [...w.bag.items]) w.smelt(i.id)
    for (let moved = true; moved; ) {
      moved = false
      const worn = Object.values(w.bag.worn).sort((a, b) => enhanceCost(a!) - enhanceCost(b!))
      for (const i of worn) if (w.ascend(i!.id) || w.enhance(i!.id)) moved = true
    }
  }

  const journey = (bot: Bot, rounds: number) => {
    const w = new World(undefined, undefined, [])
    const rows = [cloudTerrace, ...Array.from({ length: rounds }, () => sunkenFerry)].map((stage) => {
      w.enterStage(stage)
      const before = w.bag.items.length
      play(w, bot)
      const { sand, damageTaken, frames, deaths } = w.run!
      const loot = w.bag.items.slice(before)
      const melted = loot.reduce((sum, i) => sum + sandValue(i), 0)
      spend(w)
      const worn = Object.values(w.bag.worn)
      return { 关卡: stage.name, 灵砂: sand, 装备可熔: melted, 用时: Math.round(frames / 60), 受伤: damageTaken, 倒下: deaths, 身上: worn.map((i) => '凡良灵仙'[i!.rarity] + i!.plus).join(' '), 伤害: `${Math.round(w.stats.attack * 100)}%`, 体力: w.maxHp }
    })
    return rows
  }

  /** 前面的关各打一趟，再一直刷 last，记下第几趟头一回全身灵品、全身仙品 */
  const route = [cloudTerrace, sunkenFerry, lanternMural]
  const grind = (seed: number, last: StageDef = sunkenFerry, limit = 80) => {
    const w = new World(undefined, undefined, [])
    w.luck = seed
    const all = (rarity: Rarity) => slots.every((slot) => (w.bag.worn[slot]?.rarity ?? -1) >= rarity)
    let [runs, fine] = [0, 0]
    while (runs < limit && !all(3)) {
      w.enterStage(route[Math.min(runs++, route.indexOf(last))])
      play(w, skilled(careful))
      spend(w)
      if (!fine && all(2)) fine = runs
    }
    return { 全身灵品: fine, 全身仙品: runs }
  }

  const good = journey(skilled(careful), 7)
  const rough = journey(masher, 4)
  const pace = Array.from({ length: 8 }, (_, i) => grind(i * 7919 + 1))
  const muralPace = Array.from({ length: 8 }, (_, i) => grind(i * 7919 + 1, lanternMural))
  if (process.env.BALANCE) {
    console.table(good)
    console.table(rough)
    console.table(pace)
    console.table(muralPace)
  }

  it('每闯一关都够锻几锤，但养满一身要刷不少遍', () => {
    for (const row of good) expect(row.灵砂 + row.装备可熔).toBeGreaterThan(enhanceCost(make(1, 2)) * 3)
    expect(good.at(-1)!.身上).not.toMatch(/^(仙9 ?){6}$/)
  })

  it('全身灵品几趟就有，全身仙品平均要四十趟上下，运气再好也得二十趟', () => {
    const mean = (key: keyof (typeof pace)[number]) => pace.reduce((sum, r) => sum + r[key], 0) / pace.length
    expect(mean('全身灵品')).toBeLessThan(7)
    expect(mean('全身仙品')).toBeGreaterThan(33)
    expect(mean('全身仙品')).toBeLessThan(47)
    expect(Math.min(...pace.map((r) => r.全身仙品))).toBeGreaterThanOrEqual(20)
  })

  it('一直刷千灯画壁快一成左右：全身仙品平均三十一到四十一趟', () => {
    const mean = (list: typeof pace) => list.reduce((sum, r) => sum + r.全身仙品, 0) / list.length
    expect(mean(muralPace)).toBeGreaterThan(31)
    expect(mean(muralPace)).toBeLessThan(41)
    expect(Math.min(...muralPace.map((r) => r.全身仙品))).toBeGreaterThanOrEqual(20)
  })

  it('越养越轻松：同一关后面打得比第一次快', () => {
    const ferry = good.filter((r) => r.关卡 === sunkenFerry.name)
    expect(ferry.at(-1)!.用时).toBeLessThan(ferry[0].用时)
    const clumsy = rough.filter((r) => r.关卡 === sunkenFerry.name)
    expect(clumsy.at(-1)!.倒下).toBeLessThanOrEqual(clumsy[0].倒下)
  })
})

describe('断线鸢来做客', () => {
  it('打赢第四关之前是空线桩，打赢了才请得来；线桩在画案和山门之间', () => {
    const ids = home.stations!.map((s) => s.id)
    expect(ids.slice(-3)).toEqual(['easel', 'kite', 'gate'])
    const post = home.stations!.find((s) => s.id === 'kite')!
    expect(post.needs).toBe('ridge')
    expect(post.vacant).toEqual({ name: '空线桩', prompt: '打赢断线鸢，请它来做客' })
    // 每位 Boss 打赢了都有地方待：关卡和陈设一一对上
    expect(home.stations!.flatMap((s) => s.needs ?? [])).toEqual([...levels])
  })

  it('纸条竖着写得下，没有重样的', () => {
    expect(new Set(slips).size).toBe(slips.length)
    for (const words of slips) {
      expect(words.length).toBeGreaterThanOrEqual(4)
      expect(words.length).toBeLessThanOrEqual(7)
    }
  })
})
