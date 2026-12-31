import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  affixDefs, BOSS_EVERY, depthPower, entrances, floorAt, floorSand, forecast, isBossFloor, keepers, LOSS, milestone, omenDefs, openingPicks, rerollCost, type Omen,
} from '../src/core/abyss'
import { boonDefs, boonIds, boonMax, rollOffer, type BoonId } from '../src/core/boons'
import { enemyDefs, spawnEnemy, type EnemyKind } from '../src/core/enemies'
import { BAG_SIZE, forge, newBag } from '../src/core/gear'
import { skillIds } from '../src/core/skills'
import { home } from '../src/core/stage'
import { defaultTuning } from '../src/core/tuning'
import { hurtbox, SINK_FRAMES, World, type GameEvent } from '../src/core/world'
import { loadAbyss, loadBag, loadBest, onSaveFail, saveAbyss, saveBag, saveBest, saveDive, takeLostDive } from '../src/ui/storage'
import { careful, frame, masher, skilled, type Bot } from './bots'

const seeds = Array.from({ length: 40 }, (_, i) => i * 977 + 5)
const ranks = (n: number) => Object.fromEntries(skillIds.map((id) => [id, n])) as Record<(typeof skillIds)[number], number>

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

/** 下到洞里，开场不挑机缘，直接站在第 from 层 */
function dive(from = 1, seed = 5, best = 0) {
  const w = new World(undefined, undefined, [])
  w.startDive(from, seed, best)
  w.dive!.picks = 0
  const events = run(w, 100)
  return { w, events }
}

const clear = (w: World) => {
  for (const e of w.enemies) Object.assign(e, { state: 'dead', deadTimer: 0 })
}

/** 把这一层的几波全部清掉，走到三选一 */
function clearFloor(w: World) {
  const events: GameEvent[] = []
  for (let i = 0; i < 1200 && w.dive!.phase !== 'pick'; i++) {
    clear(w)
    events.push(...run(w, 1))
  }
  return events
}

/** 一间空石室，带上指定的机缘，方便单独检验 */
function room(boons: Partial<Record<BoonId, number>>, kinds: EnemyKind[] = ['shroom'], gap = 70) {
  const { w } = dive()
  w.enemies = kinds.map((kind, i) => spawnEnemy(900 + i, { kind, x: w.player.x + gap + i * 40 }))
  w.dive!.boons = boons
  w.run!.timer = 0
  w.aggro = false
  w.player.facing = 1
  return w
}

describe('楼层', () => {
  it('同一趟里每层都能单独算出来，预告和真正下去看到的一致', () => {
    for (const seed of seeds) for (const depth of [1, 4, 5, 12, 33]) expect(floorAt(seed, depth)).toEqual(floorAt(seed, depth))
    const { w } = dive()
    const { next } = w.dive!
    clearFloor(w)
    w.takeBreath()
    w.sink()
    run(w, SINK_FRAMES + 5)
    expect(w.dive!.floor).toEqual(next)
    expect(w.stage).toEqual(next.stage)
  })

  it('每五层一位 Boss 轮流守洞，其余四层异象不重样，头一层总是寻常', () => {
    for (const seed of seeds) {
      expect(floorAt(seed, 1).omen).toBe('calm')
      for (let band = 0; band < 7; band++) {
        const omens = [1, 2, 3, 4].map((i) => floorAt(seed, band * BOSS_EVERY + i).omen)
        expect(new Set(omens).size).toBe(4)
        expect(omens).not.toContain('boss')
        const guard = floorAt(seed, (band + 1) * BOSS_EVERY)
        expect(guard.omen).toBe('boss')
        expect(guard.stage.sections[0].waves).toEqual([[expect.objectContaining({ kind: keepers[band % keepers.length] })]])
      }
    }
  })

  it('妖怪都在石室里，站高台的确实有台子，每波不超过五只，头几层不出难缠的', () => {
    const met = new Set<EnemyKind>()
    const seen = new Set<Omen>()
    for (const seed of seeds) {
      for (let depth = 1; depth <= 30; depth++) {
        const { stage, omen } = floorAt(seed, depth)
        const [section] = stage.sections
        seen.add(omen)
        expect(section.waves.length).toBeGreaterThan(0)
        for (const wave of section.waves) {
          expect(wave.length).toBeGreaterThan(0)
          expect(wave.length).toBeLessThanOrEqual(5)
          // 大块头一波里只出一个，成对的门神算一个
          expect(wave.filter((s) => ['brute', 'catfish', 'bamboo'].includes(s.kind)).length + wave.filter((s) => s.kind === 'guard').length / 2).toBeLessThanOrEqual(1)
          if (wave.some((s) => s.kind === 'lotus')) expect(wave.length).toBeGreaterThan(1)
          for (const s of wave) {
            met.add(s.kind)
            expect(s.x).toBeGreaterThan(60)
            expect(s.x).toBeLessThan(stage.width - 60)
            if (s.y) expect(stage.platforms.some((f) => f.y === s.y && s.x > f.x && s.x < f.x + f.w)).toBe(true)
            if (depth < 4) expect(['brute', 'catfish', 'lotus', 'guard', 'copycat', 'bamboo']).not.toContain(s.kind)
          }
        }
        for (const f of stage.platforms) {
          expect(-f.y).toBeLessThan(defaultTuning.jump.height)
          expect(f.x).toBeGreaterThan(0)
          expect(f.x + f.w).toBeLessThan(stage.width)
        }
        for (const s of stage.stations!) expect(s.x).toBeGreaterThan(100)
      }
    }
    // 能进队伍的都见过，再加上守洞的几位
    expect(met.size).toBe(Object.values(enemyDefs).filter((d) => d.squad).length + keepers.length)
    expect([...seen].sort()).toEqual(Object.keys(omenDefs).sort())
  })

  it('越深越硬越疼，灵砂越多；预告写得出下一层是什么', () => {
    for (let d = 1; d < 40; d++) {
      expect(depthPower(d + 1).hp).toBeGreaterThan(depthPower(d).hp)
      expect(depthPower(d + 1).damage).toBeGreaterThan(depthPower(d).damage)
      expect(floorSand(d + 1, 'calm')).toBeGreaterThanOrEqual(floorSand(d, 'calm'))
    }
    expect([5, 10, 15, 20, 25, 40].map((d) => forecast(floorAt(5, d)))).toEqual(['哑钟', '老蜃', '秃笔翁', '断线鸢', '哑钟', '断线鸢'].map((n) => expect.stringContaining(n)))
    expect(forecast(floorAt(5, 1))).toBe('寻常')
    const elite = Array.from({ length: 4 }, (_, i) => floorAt(5, i + 1)).find((f) => f.omen === 'elite')!
    expect(forecast(elite)).toContain(affixDefs[elite.affix!].glyph)
  })

  it('打通过的每五层之后都能直接下去，还会补几次挑机缘的机会', () => {
    expect(entrances(0)).toEqual([1])
    expect(entrances(4)).toEqual([1])
    expect(entrances(12)).toEqual([1, 6, 11])
    expect(openingPicks(1)).toBe(1)
    expect(openingPicks(11)).toBeGreaterThan(openingPicks(6))
  })
})

describe('一趟无底洞', () => {
  it('从洞顶掉下来，先挑一次机缘再开打', () => {
    const w = new World(undefined, undefined, [])
    w.startDive(1, 5)
    expect(w.player.y).toBeLessThan(-400)
    expect(run(w, 100).some((e) => e.type === 'offer')).toBe(true)
    expect(w.player.grounded).toBe(true)
    expect(w.dive!.phase).toBe('pick')
    expect(w.dive!.offer).toHaveLength(3)
    expect(w.enemies).toHaveLength(0)
    const id = w.dive!.offer[1]
    expect(w.takeBoon('undying' === id ? 'life' : id)).toBe(true)
    expect(w.dive!.boons[id]).toBe(1)
    expect(run(w, 60).some((e) => e.type === 'spawn')).toBe(true)
  })

  it('没摆出来的机缘挑不了；还没清完，洞口和绳子都用不了', () => {
    const w = new World(undefined, undefined, [])
    w.startDive(1, 5)
    run(w, 100)
    const other = boonIds.find((id) => !w.dive!.offer.includes(id))!
    expect(w.takeBoon(other)).toBe(false)
    w.takeBreath()
    run(w, 10)
    expect(w.station).toBeNull()
    expect(w.sink()).toBe(false)
    expect(w.climb()).toBe(false)
  })

  it('清完一层：给灵砂、回一点体力、挑机缘，之后洞口和绳子才出现', () => {
    const { w } = dive()
    w.player.hp = 20
    const events = clearFloor(w)
    expect(events.filter((e) => e.type === 'floorClear')).toMatchObject([{ depth: 1, sand: floorSand(1, 'calm'), first: false }])
    expect(w.dive!.haul).toBe(floorSand(1, 'calm'))
    expect(w.bag.sand).toBe(0)
    expect(w.player.hp).toBeGreaterThan(20)
    w.takeBreath()
    expect(w.dive!.phase).toBe('rest')
    w.player.x = w.stage.stations![1].x
    expect(w.station?.id).toBe('hole')
    w.player.x = w.stage.stations![0].x
    expect(w.station?.id).toBe('rope')
  })

  it('往下走时体力、灵力、怒气和冷却都原样带下去', () => {
    const { w } = dive()
    clearFloor(w)
    w.takeBreath()
    w.player.hp = 37
    w.hero.fury = 61
    w.hero.cooldowns.whirl = 200
    expect(w.sink()).toBe(true)
    // 跳下去的途中不再听使唤
    const { x } = w.player
    run(w, 10, frame([], ['left']))
    expect(w.player.x).toBe(x)
    run(w, SINK_FRAMES - 9)
    expect(w.dive!.floor.depth).toBe(2)
    expect(w.player.hp).toBe(37)
    expect(w.hero.fury).toBe(61)
    expect(w.hero.cooldowns.whirl).toBeGreaterThan(100)
    expect(w.player.y).toBeLessThan(-300)
  })

  it('下到新的一层，同样的妖怪照样给灵砂', () => {
    const { w } = dive()
    const gains = () => {
      w.enemies = [spawnEnemy(900, { kind: 'jar', x: w.player.x + 60 })]
      Object.assign(w.enemies[0], { hp: 1, act: null, cooldown: 99 })
      w.player.facing = 1
      return run(w, 30, frame(['attack'], [])).filter((e) => e.type === 'sand').length
    }
    expect(gains()).toBe(1)
    clearFloor(w)
    w.takeBreath()
    w.sink()
    run(w, SINK_FRAMES + 100)
    expect(w.dive!.floor.depth).toBe(2)
    expect(gains()).toBe(1)
  })

  it('攀绳回去，灵砂全数带走', () => {
    const { w } = dive()
    clearFloor(w)
    w.takeBreath()
    const { haul } = w.dive!
    expect(w.takeHome).toBe(haul)
    w.climb()
    const events = run(w, SINK_FRAMES + 2)
    expect(events.filter((e) => e.type === 'diveOver')).toEqual([{ type: 'diveOver', safe: true }])
    expect(w.bag.sand).toBe(haul)
    expect(w.dive).toMatchObject({ phase: 'done', safe: true, kept: haul, cleared: 1 })
    // 结束之后不会重复入账
    run(w, 60)
    w.endDive()
    expect(w.bag.sand).toBe(haul)
  })

  it('倒下就到此为止，只带回一半，不会原地复活', () => {
    const { w } = dive()
    w.dive!.haul = 101
    w.player.hp = 1
    w.hurtPlayer({ damage: 50, stun: 10, knockX: 0, knockY: 0 }, 1)
    const events = run(w, 200)
    expect(events.some((e) => e.type === 'revive')).toBe(false)
    expect(w.dive).toMatchObject({ phase: 'done', safe: false, kept: Math.floor(101 * (1 - LOSS)) })
    expect(w.bag.sand).toBe(50)
  })

  it('打到一半溜走也只剩一半；捡到的装备一直都在', () => {
    const { w } = dive()
    w.dive!.haul = 40
    w.loot.push({ id: 1, item: forge(1, 'jar', 1, () => 0.5), x: w.player.x, y: -20, vx: 0, vy: 0, age: 40 })
    run(w, 30)
    expect(w.bag.items).toHaveLength(1)
    expect(w.takeHome).toBe(20)
    w.endDive()
    expect(w.bag.sand).toBe(20)
    expect(w.bag.items).toHaveLength(1)
    w.enterStage(home)
    expect(w.dive).toBeNull()
    expect(w.maxHp).toBe(100)
  })

  it('行囊满了，熔出来的灵砂也算此行所得', () => {
    const { w } = dive()
    w.useBag({ ...newBag(), items: Array.from({ length: BAG_SIZE }, (_, i) => forge(i + 1, 'jar', 0, () => 0.5)), nextId: 99 })
    w.loot.push({ id: 90, item: forge(90, 'jar', 2, () => 0.5), x: w.player.x, y: -20, vx: 0, vy: 0, age: 40 })
    run(w, 30)
    expect(w.bag.sand).toBe(0)
    expect(w.dive!.haul).toBeGreaterThan(0)
  })

  it('头一回打通 Boss 层有彩头，之后就没有了', () => {
    const first = (best: number) => clearFloor(dive(5, 5, best).w).find((e) => e.type === 'floorClear')
    expect(first(4)).toMatchObject({ first: true, sand: floorSand(5, 'boss') + milestone(5) })
    expect(first(5)).toMatchObject({ first: false, sand: floorSand(5, 'boss') })
    expect(milestone(6)).toBe(0)
  })

  it('换一批机缘要花此行的灵砂，越换越贵', () => {
    const { w } = dive()
    clearFloor(w)
    w.dive!.haul = 20
    const [cost, before] = [rerollCost(w.dive!), w.dive!.offer]
    expect(w.reroll()).toBe(true)
    expect(w.dive!.haul).toBe(20 - cost)
    expect(w.dive!.offer).not.toEqual(before)
    expect(rerollCost(w.dive!)).toBeGreaterThan(cost)
    w.dive!.haul = 1
    expect(w.reroll()).toBe(false)
  })
})

describe('机缘', () => {
  it('每一重都写明了效果，符上的字不重样', () => {
    expect(new Set(boonIds.map((id) => boonDefs[id].glyph)).size).toBe(boonIds.length)
    for (const id of boonIds) for (const text of boonDefs[id].levels) expect(text.length).toBeGreaterThan(3)
  })

  it('三个不重样；满重的、用掉的、没学会对应本事的不出现', () => {
    for (let i = 0; i < 300; i++) {
      const offer = rollOffer({ boons: { long: boonMax('long') }, ranks: { ...ranks(1), bind: 0 }, spent: ['undying'], lucky: true }, Math.random)
      expect(new Set(offer).size).toBe(3)
      for (const id of ['long', 'undying', 'shatter']) expect(offer).not.toContain(id)
    }
  })

  it('打赢 Boss 之后，稀罕的机缘更常见', () => {
    const rares = (lucky: boolean) => Array.from({ length: 800 }, () => rollOffer({ boons: {}, ranks: ranks(1), spent: [], lucky }, Math.random)).flat().filter((id) => boonDefs[id].rare).length
    expect(rares(true)).toBeGreaterThan(rares(false) * 2)
  })

  it('全部拿满之后也不会卡住', () => {
    const { w } = dive()
    w.dive!.boons = Object.fromEntries(boonIds.map((id) => [id, boonMax(id)]))
    clearFloor(w)
    expect(w.dive!.offer).toEqual([])
    expect(w.takeBreath()).toBe(true)
    expect(w.dive!.phase).toBe('rest')
  })

  const hits = (events: GameEvent[]) => events.filter((e) => e.type === 'hit')

  it('回马枪：闪身后的下一棍必定会心，只管一棍', () => {
    const w = room({ feint: 1 }, ['brute'], 60)
    run(w, 1, frame(['dodge'], ['dodge', 'right']))
    run(w, 24)
    w.enemies[0].x = w.player.x + 60 * w.player.facing
    const events = [...run(w, 1, frame(['attack'])), ...run(w, 12), ...run(w, 1, frame(['attack'])), ...run(w, 16)]
    const [a, b] = hits(events)
    expect(a.crit).toBe(true)
    expect(a.damage).toBeGreaterThan(b.damage * 1.8)
    expect(b.crit).toBe(false)
  })

  it('如意随心与法天象地：棍子够得更远，后者也更容易挨打', () => {
    const far = (boons: Partial<Record<BoonId, number>>) => {
      const w = room(boons, ['shroom'], 155)
      return hits([...run(w, 1, frame(['attack'])), ...run(w, 12)]).length
    }
    expect(far({})).toBe(0)
    expect(far({ long: 2 })).toBeGreaterThan(0)
    expect(room({ giant: 1 }).playerHurtbox.h).toBeGreaterThan(room({}).playerHurtbox.h)
  })

  it('踏云步：多跳一次，空中起跳会伤到身边的敌人', () => {
    const w = room({ leap: 1 }, ['shroom'], 40)
    run(w, 1)
    const jump = () => run(w, 1, frame(['jump']))
    run(w, 2)
    const events = [...jump(), ...run(w, 6), ...jump(), ...run(w, 6), ...jump()]
    // 第一次落地前的次数还是旧的，落地之后才算上机缘
    run(w, 90)
    const again = [...jump(), ...run(w, 6), ...jump(), ...run(w, 6), ...jump()]
    expect(events.some((e) => e.type === 'nova')).toBe(true)
    expect(again.filter((e) => e.type === 'jump')).toHaveLength(3)
  })

  it('三昧真火：点着之后一跳一跳地烧，能烧死', () => {
    const w = room({ burn: 2 })
    Object.assign(w.enemies[0], { burn: 60, hp: 20 })
    const events = run(w, 80)
    expect(events.filter((e) => e.type === 'burn').length).toBeGreaterThan(1)
    expect(events.some((e) => e.type === 'kill')).toBe(true)
  })

  it('收妖葫芦：剩一口气的小怪一棍收走，Boss 不行', () => {
    const w = room({ reap: 1 })
    w.enemies[0].hp = w.enemies[0].maxHp * 0.2
    expect([...run(w, 1, frame(['attack'])), ...run(w, 12)].some((e) => e.type === 'reap')).toBe(true)
    const b = room({ reap: 2 }, ['bell'], 90)
    b.enemies[0].hp = b.enemies[0].maxHp * 0.1
    expect([...run(b, 1, frame(['attack'])), ...run(b, 12)].some((e) => e.type === 'reap')).toBe(false)
  })

  it('破定：定身解除时炸开；引雷诀：第五棍劈下一道雷', () => {
    const w = room({ shatter: 1 }, ['shroom', 'shroom'])
    w.enemies[0].bound = 2
    expect(run(w, 4).some((e) => e.type === 'blast')).toBe(true)
    expect(w.enemies[1].hp).toBeLessThan(w.enemies[1].maxHp)
    const t = room({ thunder: 1 }, ['brute'], 80)
    t.player.move = 'light5'
    t.player.moveFrame = 12
    expect(run(t, 4).some((e) => e.type === 'bolt')).toBe(true)
  })

  it('一还三：打回去的鬼火变成三发', () => {
    const w = room({ volley: 1 }, [])
    w.enemies = [spawnEnemy(1, { kind: 'jar', x: w.player.x + 420 })]
    w.shots.push({ id: 7, owner: 1, act: 'orb', x: w.player.x + 70, y: -50, vx: -4, vy: 0, lob: false, wave: false, reflected: false, power: 1, age: 0 })
    run(w, 1, frame(['attack']))
    run(w, 9)
    expect(w.shots.filter((s) => s.reflected)).toHaveLength(3)
  })

  it('满把毫毛、九转金丹、定海、念念不忘', () => {
    const w = room({ hair: 1, pill: 1, ease: 1, echo: 2 })
    w.hero.mp = 100
    w.hero.ranks.pillar = 1
    w.hero.fury = 66
    expect(w.castBlock('pillar')).toBeNull()
    run(w, 1, frame(['whirl']))
    expect(100 - w.hero.mp).toBeCloseTo(25 * 0.7, 0)
    expect(w.entities.filter((n) => n.kind === 'clone')).toHaveLength(2)
    let free = 0
    for (let i = 0; i < 200; i++) {
      const r = room({ echo: 2 })
      r.luck = i * 7919
      run(r, 1, frame(['whirl']))
      if (r.hero.cooldowns.whirl === 0) free++
    }
    expect(free / 200).toBeGreaterThan(0.3)
    expect(free / 200).toBeLessThan(0.6)
  })

  it('勾销生死簿：倒下时原地站起来，只灵一次', () => {
    const w = room({ undying: 1 })
    const blow = () => {
      w.player.invuln = 0
      w.player.hp = 1
      return w.hurtPlayer({ damage: 99, stun: 10, knockX: 0, knockY: 0 }, 1)
    }
    blow()
    expect(w.player.dead).toBe(0)
    expect(w.player.hp).toBe(Math.round(w.maxHp / 2))
    expect(w.dive!.spent).toEqual(['undying'])
    blow()
    expect(w.player.dead).toBeGreaterThan(0)
  })

  it('以牙还牙、芭蕉风、蟠桃宴、背水、聚宝盆', () => {
    const w = room({ thorns: 1 }, ['shroom'], 50)
    w.hurtPlayer({ damage: 10, stun: 4, knockX: 0, knockY: 0 }, 1)
    expect(w.enemies[0].hp).toBeLessThan(w.enemies[0].maxHp)

    const g = room({ gale: 1 }, ['shroom'], 120)
    run(g, 1, frame(['dodge']))
    g.hurtPlayer({ damage: 10, stun: 4, knockX: 0, knockY: 0 }, 1)
    expect(g.enemies[0].hp).toBeLessThan(g.enemies[0].maxHp)

    const { w: l } = dive()
    clearFloor(l)
    l.dive!.offer = ['life']
    l.player.hp = 50
    l.takeBoon('life')
    expect(l.maxHp).toBe(125)
    expect(l.player.hp).toBe(75)

    const strike = (hp: number) => {
      const b = room({ brink: 1 }, ['brute'], 60)
      b.player.hp = hp
      return hits([...run(b, 1, frame(['attack'])), ...run(b, 10)])[0].damage
    }
    expect(strike(40)).toBeGreaterThan(strike(100) * 1.3)

    const rich = dive().w
    rich.dive!.boons = { greed: 2 }
    clearFloor(rich)
    expect(rich.dive!.haul).toBe(floorSand(1, 'calm') * 2)
  })

  it('金光罩：每一波开战都重新罩上', () => {
    const { w } = dive(3)
    expect(w.ward).toBe(false)
    w.dive!.boons = { dome: 1 }
    clear(w)
    expect(run(w, 50).some((e) => e.type === 'ward')).toBe(true)
    expect(w.hurtPlayer({ damage: 10, stun: 4, knockX: 0, knockY: 0 }, 1)).toBe('dodged')
    expect(w.ward).toBe(false)
  })

  it('痛饮和火眼金睛', () => {
    const w = room({ drain: 1 }, ['brute'], 60)
    w.player.hp = 50
    w.combo = { hits: 14, damage: 0, linger: 99 }
    expect([...run(w, 1, frame(['attack'])), ...run(w, 8)].some((e) => e.type === 'heal')).toBe(true)
    let crits = 0
    for (let i = 0; i < 200; i++) {
      const c = room({ eyes: 2 }, ['brute'], 60)
      c.luck = i * 104729
      crits += hits([...run(c, 1, frame(['attack'])), ...run(c, 8)])[0].crit ? 1 : 0
    }
    expect(crits / 200).toBeGreaterThan(0.2)
    expect(crits / 200).toBeLessThan(0.4)
  })
})

describe('妖将', () => {
  const elite = (affix: keyof typeof affixDefs, kind: EnemyKind = 'heron') => {
    const { w } = dive()
    w.enemies = [spawnEnemy(1, { kind, x: w.player.x + 80, elite: affix })]
    w.run!.timer = 0
    return w
  }

  it('体力更厚、块头更大，打赢必掉装备', () => {
    const [plain, lead] = [spawnEnemy(1, { kind: 'heron', x: 0 }), spawnEnemy(2, { kind: 'heron', x: 0, elite: 'swift' })]
    expect(lead.maxHp).toBeGreaterThan(plain.maxHp * 1.8)
    expect(hurtbox(lead).h).toBeGreaterThan(hurtbox(plain).h * 1.1)
    for (let i = 0; i < 12; i++) {
      const w = elite('swift')
      w.luck = i * 7919
      w.aggro = false
      w.enemies[0].hp = 1
      expect([...run(w, 1, frame(['attack'])), ...run(w, 10)].some((e) => e.type === 'drop')).toBe(true)
    }
  })

  it('疾：走得快；甲：开场就有厚壳', () => {
    const walked = (affix: 'swift' | 'split') => {
      const w = elite(affix, 'vine')
      w.enemies[0].x = 1100
      w.player.x = 100
      const { x } = w.enemies[0]
      run(w, 60)
      return Math.abs(w.enemies[0].x - x)
    }
    expect(walked('swift')).toBeGreaterThan(walked('split') * 1.3)
    expect(spawnEnemy(1, { kind: 'brute', x: 0, elite: 'shell' }).shield).toBeGreaterThan(0)
  })

  it('爆：倒地会炸到玩家；分：分出两只菇伞童，打完才算清场', () => {
    const fall = (affix: 'blast' | 'split') => {
      const w = elite(affix)
      w.aggro = false
      w.enemies[0].hp = 1
      run(w, 1, frame(['attack']))
      const events: GameEvent[] = []
      for (let i = 0; i < 90; i++) {
        w.player.x = w.enemies.find((e) => e.dying)?.x ?? w.player.x
        events.push(...run(w, 1))
      }
      return { w, events }
    }
    expect(fall('blast').events.some((e) => e.type === 'playerHit')).toBe(true)
    const { w } = fall('split')
    expect(w.enemies.filter((e) => e.state !== 'dead').map((e) => e.kind)).toEqual(['shroom', 'shroom'])
    expect(w.dive!.phase).toBe('fight')
  })
})

describe('落石', () => {
  it('石头也砸妖怪，深处照样砸得动', () => {
    const { w } = dive(1)
    for (const depth of [2, 20]) {
      w.stage = { ...w.stage, power: depthPower(depth) }
      const e = spawnEnemy(1, { kind: 'shroom', x: 300 }, depthPower(depth).hp)
      w.enemies = [e]
      w.aggro = false
      w.bolts = [{ id: 1, x: 300, age: 50, rock: true }]
      run(w, 14)
      expect(e.hp / e.maxHp).toBeLessThan(0.65)
    }
  })
})

describe('纪录与中途关页面', () => {
  beforeEach(() => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k),
    })
    return () => vi.unstubAllGlobals()
  })

  it('最深纪录只升不降，每趟都算一次', () => {
    expect(loadAbyss()).toEqual({ best: 0, runs: 0 })
    expect(saveAbyss(7)).toBe(true)
    expect(saveAbyss(3)).toBe(false)
    expect(loadAbyss()).toEqual({ best: 7, runs: 2 })
  })

  it('没走完的一趟只结算一次；存档坏了也不会出错', () => {
    expect(takeLostDive()).toBeNull()
    saveDive({ sand: 42, cleared: 6 })
    expect(takeLostDive()).toEqual({ sand: 42, cleared: 6 })
    expect(takeLostDive()).toBeNull()
    localStorage.setItem('stone-monkey:dive:v1', '{坏的')
    expect(takeLostDive()).toEqual({ sand: 0, cleared: 0 })
  })

  it('浏览器存不进去时游戏照常，只提醒一次，这次玩的进度还在', () => {
    const full = () => {
      throw new Error('存储已满')
    }
    vi.stubGlobal('localStorage', { getItem: full, setItem: full, removeItem: full })
    expect(takeLostDive()).toBeNull()
    expect(loadBag()).toEqual(newBag())
    const bag = { ...newBag(), sand: 5 }
    saveBag(bag)
    // 存下的是当时的样子，不会跟着后来的改动变
    bag.sand = 9
    let told = 0
    onSaveFail(() => told++)
    expect(saveAbyss(4)).toBe(true)
    expect(saveBest('cloud', { frames: 100, grade: '甲' })).toBe(true)
    expect(told).toBe(1)
    expect(loadAbyss()).toEqual({ best: 4, runs: 1 })
    expect(loadBest('cloud')).toEqual({ frames: 100, grade: '甲' })
    expect(loadBag().sand).toBe(5)
  })

  it('看不懂的通关纪录当作没有', () => {
    for (const bad of ['{坏的', '5', '{"frames":"快"}', '{"frames":9,"grade":"丁"}']) {
      localStorage.setItem('stone-monkey:best:v1:ferry', bad)
      expect(loadBest('ferry')).toBeNull()
    }
  })

  it('打到一半算一半，清完一层就全算', () => {
    const { w } = dive()
    w.dive!.haul = 40
    expect(w.takeHome).toBe(20)
    clearFloor(w)
    expect(w.takeHome).toBe(w.dive!.haul)
  })
})

describe('难度', () => {
  function plunge(bot: Bot, level: number, seed: number) {
    const w = new World(undefined, undefined, [])
    w.hero.level = level
    w.hero.points = level - 1
    for (const id of skillIds) while (w.hero.ranks[id] < 2 && w.upgradeSkill(id));
    w.luck = seed * 7919
    w.startDive(1, seed)
    for (let t = 0; t < 60 * 60 * 6 && w.dive!.phase !== 'done'; t++) {
      if (w.dive!.phase === 'pick') w.takeBoon(w.dive!.offer[0]) || w.takeBreath()
      if (w.dive!.phase === 'rest') w.sink()
      w.step(bot(w, t))
      expect(Number.isFinite(w.player.hp) && Number.isFinite(w.player.x)).toBe(true)
      expect(w.player.x).toBeGreaterThan(0)
      expect(w.player.x).toBeLessThan(w.stage.width)
    }
    return w.dive!.cleared
  }
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length

  it('新手乱按也能走几层，但走不远；会应对的走得深得多', () => {
    const mash = [1, 2, 3, 4, 5, 6].map((s) => plunge(masher, 1, s * 37))
    const smart = [1, 2, 3, 4].map((s) => plunge(skilled(careful), 5, s * 37))
    expect(mean(mash)).toBeGreaterThan(1.5)
    expect(Math.max(...mash)).toBeLessThan(10)
    expect(mean(smart)).toBeGreaterThan(mean(mash) + 3)
  })

  it('守洞的 Boss 会按层数变硬', () => {
    const hp = (d: number) => floorAt(5, d).stage.power!.hp * enemyDefs[floorAt(5, d).stage.sections[0].waves[0][0].kind].hp
    expect(isBossFloor(5)).toBe(true)
    expect(hp(15)).toBeGreaterThan(hp(5) * 2)
  })
})
