import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyHit, kill } from '../src/core/combat'
import { spawnEnemy, type EnemyKind, type Spawn } from '../src/core/enemies'
import { credit, featPoints, featPower, hunt, quarries } from '../src/core/feats'
import { innerBlock, innerCosts, innerDefs, innerIds, innerPower, LEECH_CAP, MAX_INNER, type InnerId } from '../src/core/inner'
import { defaultMoves } from '../src/core/moves'
import { dewPower, dropDew, shedDew } from '../src/core/rewards'
import { MAX_MP, MAX_RANK, newHero, skillIds } from '../src/core/skills'
import { cloudTerrace, dojo, stages, type StageDef } from '../src/core/stage'
import { World, type GameEvent } from '../src/core/world'
import { loadFeats, loadHero, saveAbyss, saveBest, saveHero, saveHunts } from '../src/ui/storage'
import { frame, train } from './bots'

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

/** 一段没有妖怪来打扰的关卡，用来看灵力和体力自己会不会变 */
const quiet: StageDef = { ...dojo, id: 'cloud', name: '静室', width: 4000, start: 1000, spawns: [], sections: [{ title: '', tip: '', left: 2500, right: 3800, waves: [[{ kind: 'shroom', x: 3400 }]] }] }

function calm(inner: Partial<Record<InnerId, number>> = {}) {
  const w = new World(undefined, undefined, [])
  Object.assign(w.hero.inner, inner)
  w.enterStage(quiet)
  return w
}

/** 面前站一只，不会自己动手 */
function facing(kind: EnemyKind, inner: Partial<Record<InnerId, number>> = {}, extra: Spawn[] = []) {
  const w = new World(undefined, undefined, [{ kind, x: 1060 }, ...extra])
  w.player.x = 1000
  Object.assign(w.hero.inner, inner)
  for (const e of w.enemies) Object.assign(e, { cooldown: 9999, facing: -1, safe: 0 })
  return { w, e: w.enemies[0] }
}

const box = { x: 1030, y: -80, w: 60, h: 60 }
/** 结结实实打中一下，返回伤害 */
function strike(w: World, damage = 100) {
  w.events = []
  applyHit(w, w.enemies[0], { ...defaultMoves.light1, damage }, 1, 'light1', box, true)
  const hit = w.events.find((e) => e.type === 'hit')
  return hit?.type === 'hit' ? hit.damage : 0
}

describe('恢复规则', () => {
  it('闯关时灵力不会自己回，主页和练武场照旧', () => {
    const w = calm()
    w.hero.mp = 10
    run(w, 120)
    expect(w.hero.mp).toBe(10)
    for (const stage of [stages.home, stages.dojo]) {
      w.enterStage(stage)
      w.hero.mp = 10
      run(w, 120)
      expect(w.hero.mp).toBeGreaterThan(20)
    }
  })

  it('玉露：小怪不一定掉，连着没掉的话到第六只必掉；无底洞里到第十二只', () => {
    const w = calm()
    w.lucky = () => 0.999
    const e = spawnEnemy(1, { kind: 'shroom', x: 1200 })
    const until = () => {
      for (let n = 1; ; n++) {
        const { length } = w.dews
        shedDew(w, e)
        if (w.dews.length > length) return n
      }
    }
    expect([until(), until()]).toEqual([dewPower.pity, dewPower.pity])
    w.startDive(1, 5)
    expect(until()).toBe(dewPower.pity / dewPower.deep)
    w.lucky = () => 0
    expect(until()).toBe(1)
  })

  it('玉露走过去才捡得到，灵力满着就留在地上；装备的灵力恢复让它回得更多', () => {
    const w = calm()
    dropDew(w, w.player.x + 300, -40)
    w.hero.mp = 10
    run(w, 60)
    expect(w.dews).toHaveLength(1)
    w.player.x += 300
    expect(run(w, 1)).toContainEqual(expect.objectContaining({ type: 'dew', amount: dewPower.mp }))
    expect(w.hero.mp).toBe(10 + dewPower.mp)

    w.hero.mp = w.maxMp
    dropDew(w, w.player.x, -40)
    run(w, 60)
    expect(w.dews).toHaveLength(1)
    w.stats.spirit = 0.4
    w.hero.mp = 10
    run(w, 1)
    expect(w.hero.mp).toBeCloseTo(10 + dewPower.mp * 1.4)
  })

  it('练武场不掉玉露；打破 Boss 架势掉一颗', () => {
    const { w } = facing('shroom')
    w.lucky = () => 0
    kill(w, w.enemies[0], 1)
    expect(w.dews).toHaveLength(0)

    const b = calm()
    b.enemies = [{ ...spawnEnemy(1, { kind: 'bell', x: 1060 }), poise: 1 }]
    strike(b, 20)
    expect(b.enemies[0].dizzy).toBeGreaterThan(0)
    expect(b.dews).toHaveLength(1)
  })

  it('装备和嗜血一起吸血，每秒最多回体力上限的百分之一', () => {
    const { w } = facing('dummy', { thirst: MAX_INNER })
    w.stats.leech = 0.05
    w.player.hp = 1
    for (let i = 0; i < 60; i++) {
      strike(w, 500)
      run(w, 1)
    }
    // 一开始攒着一秒的量，之后边打边补
    expect(w.player.hp - 1).toBeGreaterThan(w.maxHp * LEECH_CAP)
    expect(w.player.hp - 1).toBeLessThanOrEqual(w.maxHp * LEECH_CAP * 2 + 0.01)
  })
})

describe('内功', () => {
  it('越练越贵，等级和点数不够就练不了，练满为止', () => {
    const w = new World(undefined, undefined, [])
    expect(innerBlock(w.hero, 'vigor')).toBe('points')
    w.hero.points = 100
    expect(innerBlock(w.hero, 'insight')).toBe('level')
    for (const cost of innerCosts) {
      const before = w.hero.points
      expect(w.upgradeInner('vigor')).toBe(true)
      expect(before - w.hero.points).toBe(cost)
    }
    expect(innerBlock(w.hero, 'vigor')).toBe('max')
    expect(w.upgradeInner('vigor')).toBe(false)
    expect(innerCosts).toHaveLength(MAX_INNER)
  })

  it('每一门每一重都写得出效果，而且各不相同', () => {
    for (const id of innerIds) {
      const lines = innerCosts.map((_, i) => innerDefs[id].effect(i + 1))
      expect(new Set(lines).size, innerDefs[id].name).toBe(MAX_INNER)
      expect(lines.join(), innerDefs[id].name).not.toMatch(/NaN|undefined|\d\.\d{3,}/)
    }
  })

  it('散功把内功的点数一起返还，反复散功重修回不了血', () => {
    const w = calm()
    Object.assign(w.hero, { level: 21, points: 20 })
    w.player.hp = 30
    w.hero.mp = 40
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 3; k++) expect(w.upgradeInner('vigor') && w.upgradeInner('sea')).toBe(true)
      expect(w.player.hp).toBe(30)
      expect(w.hero.mp).toBe(40)
      w.resetSkills()
      expect(w.hero.points).toBe(20)
      expect(w.hero.inner).toEqual(newHero().inner)
    }
  })

  it('固本、纳海加上限；散功后多出来的部分收回去', () => {
    const w = calm()
    const life = w.maxHp
    Object.assign(w.hero.inner, { vigor: 5, sea: 5 })
    expect(w.maxHp).toBe(Math.round(life * (1 + 5 * innerPower.vigor.hp)))
    expect(w.maxMp).toBe(MAX_MP + 5 * innerPower.sea.mp)
    w.player.hp = w.maxHp
    w.hero.mp = w.maxMp
    w.resetSkills()
    expect([w.player.hp, w.hero.mp]).toEqual([life, MAX_MP])
  })

  it('生息、吐纳：每秒回一点，一直回到满', () => {
    const w = calm({ renew: 5, breath: 5 })
    w.player.hp = w.maxHp - 0.2
    w.hero.mp = 80
    run(w, 60)
    expect(w.player.hp).toBe(w.maxHp)
    expect(w.hero.mp).toBeCloseTo(80 + 5 * innerPower.breath.mp)
    w.player.hp = 10
    run(w, 60)
    expect(w.player.hp).toBeCloseTo(10 + w.maxHp * 5 * innerPower.renew.hp)
  })

  it('嗜血：伤害化成体力', () => {
    const { w } = facing('dummy', { thirst: 1 })
    w.player.hp = 50
    const damage = strike(w, 60)
    expect(w.player.hp).toBeCloseTo(50 + damage * innerPower.thirst.leech[0])
  })

  it('护体：体力高于七成时少受伤，低了就不管用', () => {
    const hurt = (rank: number, life: number) => {
      const w = calm({ husk: rank })
      w.player.hp = w.maxHp * life
      const before = w.player.hp
      w.hurtPlayer({ damage: 40, stun: 1, knockX: 0, knockY: 0 }, 1)
      return before - w.player.hp
    }
    expect(hurt(0, 1)).toBe(40)
    expect(hurt(5, 1)).toBe(Math.round(40 * (1 - 5 * innerPower.husk.guard)))
    expect(hurt(5, 0.6)).toBe(40)
  })

  it('化劲、心眼：看破多回灵力，时机放宽；心眼练满后能立刻再闪', () => {
    const dodge = (inner: Partial<Record<InnerId, number>>, at: number) => {
      const w = calm(inner)
      w.hero.mp = 0
      run(w, 1, frame(['dodge']))
      while (w.player.dodge < at) run(w, 1)
      w.events = []
      w.hurtPlayer({ damage: 10, stun: 1, knockX: 0, knockY: 0 }, 1)
      return { perfect: w.events.some((e) => e.type === 'perfect'), mp: w.hero.mp, wait: w.player.dodgeCooldown }
    }
    expect(dodge({}, 5)).toMatchObject({ perfect: true, mp: 10 })
    expect(dodge({ yield: 3 }, 5).mp).toBe(10 + 3 * innerPower.yield.mp)
    expect(dodge({ insight: 4 }, 14).perfect).toBe(false)
    expect(dodge({}, 13).perfect).toBe(false)
    expect(dodge({ insight: 4 }, 13)).toMatchObject({ perfect: true, wait: expect.any(Number) })
    expect(dodge({ insight: 4 }, 13).wait).toBeGreaterThan(0)
    expect(dodge({ insight: 5 }, 14)).toMatchObject({ perfect: true, wait: 0 })
  })

  it('凝露：小怪更容易掉玉露', () => {
    const drops = (rank: number, roll: number) => {
      const w = calm({ dew: rank })
      w.lucky = () => roll
      shedDew(w, spawnEnemy(1, { kind: 'shroom', x: 1200 }))
      return w.dews.length
    }
    const between = dewPower.chance + 4.5 * innerPower.dew.chance
    expect([drops(0, between), drops(4, between), drops(5, between)]).toEqual([0, 0, 1])
  })

  it('千钧：更快打破架势，练满后 Boss 晕得更久', () => {
    const broken = (rank: number) => {
      const w = calm({ weight: rank })
      w.enemies = [{ ...spawnEnemy(1, { kind: 'bell', x: 1060 }), poise: 140 }]
      strike(w, 100)
      return w.enemies[0].dizzy
    }
    expect(broken(3)).toBe(0)
    expect(broken(4)).toBe(200)
    expect(broken(5)).toBe(200 * (1 + innerPower.weight.daze))
  })

  it('乘隙只加在露出破绽的敌人身上，叠浪跟着连击涨到顶', () => {
    const { w, e } = facing('brute', { gap: 5 })
    e.poise = 9999
    expect(strike(w)).toBe(100)
    Object.assign(e, { act: 'slam', windup: 10, actFrame: 12 })
    expect(strike(w)).toBe(100)
    e.actFrame = 60
    expect(strike(w)).toBe(100 * (1 + 5 * innerPower.gap.damage))

    const s = facing('dummy', { surge: 5 }).w
    const at = (hits: number) => {
      s.combo.hits = hits
      return strike(s, 1000)
    }
    expect([at(0), at(9), at(10), at(49), at(50), at(500)]).toEqual([1000, 1000, 1050, 1200, 1250, 1250])
  })
})

describe('功果', () => {
  it('头一回通关、头一回拿甲、无底洞每五层，都换技能点，再来一遍不重复给', () => {
    const w = calm()
    w.feats.grades.cloud = '乙'
    expect(credit(w)).toBe(featPower.clear)
    expect(credit(w)).toBe(0)
    w.feats.grades.cloud = '甲'
    expect(credit(w)).toBe(featPower.ace)
    w.feats.depth = 14
    expect(credit(w)).toBe(2 * featPower.floors)
    expect(w.hero.points).toBe(w.hero.bonus)
    expect(w.run!.insight).toBe(w.hero.bonus)
    Object.assign(w.hero, { level: 3 })
    w.resetSkills()
    expect(w.hero.points).toBe(2 + w.hero.bonus)
  })

  it('打通一关时当场结算', () => {
    const w = new World(undefined, undefined, [])
    w.enterStage(cloudTerrace)
    Object.assign(w.run!, { phase: 'ending', timer: 1, section: cloudTerrace.sections.length - 1 })
    w.step(frame())
    expect(w.run!.phase).toBe('won')
    expect(w.feats.grades.cloud).toBe('甲')
    expect(w.hero.bonus).toBe(featPower.clear + featPower.ace)
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'feat', points: featPower.clear + featPower.ace }))
  })

  it('图谱：小怪和 Boss 各有各的数；练武场的不算，同一段重来的也不重复算', () => {
    const w = calm()
    for (let i = 0; i < 100; i++) hunt(w, 'shroom')
    expect(w.hero.bonus).toBe(2)
    for (let i = 0; i < 3; i++) hunt(w, 'bell')
    expect(w.hero.bonus).toBe(3)
    expect(quarries).toHaveLength(18)

    const d = facing('shroom').w
    kill(d, d.enemies[0], 1)
    expect(d.feats.hunts.shroom).toBe(0)

    const again = calm()
    for (let round = 0; round < 3; round++) {
      again.enemies = [spawnEnemy(round + 1, { kind: 'jar', x: 1200 })]
      kill(again, again.enemies[0], 1)
      again.restart()
    }
    expect(again.feats.hunts.jar).toBe(1)
  })

  it('四十趟的点数花不完：全部点满要的比升级给的多', () => {
    const free = skillIds.filter((id) => newHero().ranks[id] > 0).length
    const all = skillIds.length * MAX_RANK - free + innerIds.length * innerCosts.reduce((a, b) => a + b, 0)
    expect(all).toBe(146)
    const w = new World(undefined, undefined, [])
    Object.assign(w.hero, { level: all + 1, points: all })
    train(w)
    expect(w.hero.points).toBe(0)
    expect(innerIds.every((id) => w.hero.inner[id] === MAX_INNER) && skillIds.every((id) => w.hero.ranks[id] === MAX_RANK)).toBe(true)
  })
})

describe('存档', () => {
  beforeEach(() => {
    const cells = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => cells.get(k) ?? null, setItem: (k: string, v: string) => cells.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('旧存档没有内功，等级和本事照旧；以前的战绩一次补成技能点，下次打开不再补', () => {
    localStorage.setItem('stone-monkey:hero:v1', JSON.stringify({ level: 17, xp: 5, points: 2, ranks: { launcher: 5, whirl: 4 } }))
    saveBest('cloud', { frames: 9000, grade: '甲' })
    saveBest('ferry', { frames: 9000, grade: '丙' })
    saveAbyss(12)
    const w = new World(undefined, undefined, [])
    loadHero(w.hero)
    w.feats = loadFeats()
    expect(w.hero).toMatchObject({ level: 17, points: 2, bonus: 0, inner: newHero().inner })
    expect(credit(w)).toBe(2 * featPower.clear + featPower.ace + 2 * featPower.floors)
    expect(featPoints(w.feats)).toBe(w.hero.bonus)

    expect(w.upgradeInner('vigor')).toBe(true)
    hunt(w, 'rat')
    saveHero(w.hero)
    saveHunts(w.feats)
    const next = new World(undefined, undefined, [])
    loadHero(next.hero)
    next.feats = loadFeats()
    expect(credit(next)).toBe(0)
    expect(next.hero.points).toBe(w.hero.points)
    expect(next.hero.inner.vigor).toBe(1)
    expect(next.feats.hunts.rat).toBe(1)
  })
})
