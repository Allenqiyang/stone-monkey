import { describe, expect, it } from 'vitest'
import type { Spawn } from '../src/core/enemies'
import type { Button, InputFrame } from '../src/core/input'
import { MAX_MP, MAX_RANK, skillIds, skills, xpToNext } from '../src/core/skills'
import { BIND_FRAMES, World, type GameEvent } from '../src/core/world'

const frame = (pressed: Button[] = [], held: Button[] = pressed): InputFrame => ({ pressed, held: new Set(held) })

function run(w: World, n: number, input: InputFrame = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

/** 所有技能都已学会、资源充足的世界 */
function ready(spawns: Spawn[] = [{ kind: 'dummy', x: 1000 }], rank = 1) {
  const w = new World(undefined, undefined, spawns)
  w.aggro = false
  for (const id of skillIds) w.hero.ranks[id] = rank
  w.hero.fury = 100
  w.player.x = 900
  return w
}

const hitsOf = (events: GameEvent[]) => events.filter((e) => e.type === 'hit')

describe('资源与冷却', () => {
  it('施放技能扣灵力并进入冷却，冷却中再按会提示原因', () => {
    const w = ready([])
    run(w, 1, frame(['whirl']))
    expect(w.hero.mp).toBeCloseTo(MAX_MP - skills.whirl.mp)
    expect(w.hero.cooldowns.whirl).toBe(skills.whirl.cooldown)
    run(w, 80)
    const events = run(w, 1, frame(['whirl']))
    expect(events).toContainEqual({ type: 'deny', skill: 'whirl', reason: 'cooldown' })
    run(w, skills.whirl.cooldown)
    expect(w.castBlock('whirl')).toBeNull()
  })

  it('灵力不足、怒气不足、未学会都不能施放', () => {
    const w = ready([])
    w.hero.mp = 5
    w.hero.fury = 50
    w.hero.ranks.bind = 0
    expect(w.castBlock('whirl')).toBe('mp')
    expect(w.castBlock('pillar')).toBe('fury')
    expect(w.castBlock('bind')).toBe('locked')
    run(w, 1, frame(['whirl']))
    expect(w.player.move).toBeNull()
  })

  it('普攻命中攒怒气，不回灵力', () => {
    const w = ready()
    w.hero.mp = 0
    w.hero.fury = 0
    w.player.x = 940
    run(w, 1, frame(['attack']))
    run(w, 20)
    const idle = ready()
    idle.hero.mp = 0
    run(idle, 21)
    expect(w.hero.mp).toBeCloseTo(idle.hero.mp)
    expect(w.hero.fury).toBeCloseTo(w.tuning.skill.furyOnHit)
  })
})

describe('技能效果', () => {
  it('风火棍多段命中，最后一击才震飞', () => {
    const w = ready()
    const hits = hitsOf(run(w, 1, frame(['whirl'])).concat(run(w, 120)))
    expect(hits.length).toBeGreaterThanOrEqual(7)
    expect(hits.filter((h) => h.final)).toHaveLength(1)
    expect(hits.at(-1)!.final).toBe(true)
  })

  it('风火棍同时打中两侧的敌人', () => {
    const w = ready([{ kind: 'dummy', x: 960 }, { kind: 'jar', x: 840 }])
    const hits = hitsOf(run(w, 1, frame(['whirl'])).concat(run(w, 60)))
    expect(new Set(hits.map((h) => h.enemy)).size).toBe(2)
  })

  it.each([[1, 3], [3, 5], [5, 7]])('身外身第 %i 重放出 %i 个分身', (rank, count) => {
    const w = ready([], rank)
    const events = run(w, 1, frame(['clones'])).concat(run(w, 100))
    expect(events.filter((e) => e.type === 'cloneSpawn')).toHaveLength(count)
    expect(w.entities).toHaveLength(0)
  })

  it('筋斗云穿过敌人，并且只命中一次', () => {
    const w = ready()
    const hits = hitsOf(run(w, 1, frame(['cloud'])).concat(run(w, 30)))
    expect(w.player.x).toBeGreaterThan(1080)
    expect(hits).toHaveLength(1)
  })

  it('空中能放筋斗云且不掉高度，但不能放挑山', () => {
    const w = ready([])
    w.player.y = -150
    w.player.grounded = false
    run(w, 1, frame(['launcher']))
    expect(w.player.move).toBeNull()
    run(w, 1, frame(['cloud']))
    const y = w.player.y
    run(w, 10)
    expect(w.player.move).toBe('cloud')
    expect(w.player.y).toBe(y)
  })

  it('定身时受伤更重且不动，解除时积攒的击退一次爆发', () => {
    const w = ready()
    const e = w.enemies[0]
    run(w, 1, frame(['bind']))
    run(w, 20)
    expect(e.bound).toBeGreaterThan(0)
    w.player.x = e.x - 60
    const x = e.x
    const events: GameEvent[] = []
    for (let i = 0; i < 80; i++) events.push(...run(w, 1, frame(i % 6 === 0 ? ['attack'] : [])))
    const hits = hitsOf(events)
    expect(hits[0].damage).toBe(Math.round(w.moves.light1.damage * w.tuning.skill.boundBonus))
    expect(e.x).toBe(x)
    const after = run(w, BIND_FRAMES * 2)
    const release = after.find((ev) => ev.type === 'unbound')
    expect(release && release.type === 'unbound' && release.power).toBeGreaterThan(3)
    expect(Math.abs(e.x - x)).toBeGreaterThan(10)
  })

  it('擎天柱清空怒气，且自身命中不会再攒怒气', () => {
    const w = ready([{ kind: 'brute', x: 1050 }])
    const events = run(w, 1, frame(['pillar'])).concat(run(w, 80))
    expect(hitsOf(events).some((h) => h.move === 'pillar')).toBe(true)
    expect(w.hero.fury).toBe(0)
  })

  it('普攻打中后可以立刻接技能', () => {
    const w = ready()
    w.player.x = 940
    run(w, 1, frame(['attack']))
    while (!w.player.hasHit) run(w, 1)
    run(w, 1, frame(['launcher']))
    run(w, 10)
    expect(w.player.move).toBe('launcher')
  })

  it('升级技能会提高伤害', () => {
    const damage = (rank: number) => {
      const w = ready(undefined, rank)
      w.player.x = 950
      return hitsOf(run(w, 1, frame(['launcher'])).concat(run(w, 20)))[0].damage
    }
    expect(damage(4)).toBeGreaterThan(damage(1))
  })
})

describe('成长', () => {
  it('打倒小怪得经验升级，技能点能解锁技能', () => {
    const w = new World(undefined, undefined, [{ kind: 'shroom', x: 1000 }])
    w.aggro = false
    w.hero.xp = xpToNext(1) - 1
    w.enemies[0].hp = 1
    w.player.x = 940
    const events = run(w, 1, frame(['attack'])).concat(run(w, 60))
    expect(events.some((e) => e.type === 'kill')).toBe(true)
    expect(events).toContainEqual({ type: 'levelUp', level: 2 })
    expect(w.upgradeSkill('bind')).toBe(false)
    expect(w.upgradeSkill('cloud')).toBe(true)
    expect(w.hero.points).toBe(0)
    expect(w.upgradeSkill('launcher')).toBe(false)
  })

  it('技能不能超过最高重数', () => {
    const w = ready([], MAX_RANK)
    w.hero.points = 3
    expect(w.upgradeSkill('launcher')).toBe(false)
    expect(w.hero.points).toBe(3)
  })

  it('小怪落地消散，过一会儿在原位满血重生', () => {
    const w = new World(undefined, undefined, [{ kind: 'jar', x: 1000 }])
    w.aggro = false
    w.enemies[0].hp = 1
    w.player.x = 940
    const events = run(w, 1, frame(['attack'])).concat(run(w, 100))
    expect(events.some((e) => e.type === 'vanish')).toBe(true)
    expect(w.enemies[0].state).toBe('dead')
    run(w, 200)
    expect(w.enemies[0]).toMatchObject({ state: 'idle', x: 1000, dying: false })
    expect(w.enemies[0].hp).toBeGreaterThan(1)
  })

  it('只给一次击杀经验，消散后不会再被打中', () => {
    const w = new World(undefined, undefined, [{ kind: 'shroom', x: 1000 }])
    w.aggro = false
    w.enemies[0].hp = 1
    w.player.x = 940
    const events: GameEvent[] = []
    for (let i = 0; i < 90; i++) events.push(...run(w, 1, frame(i % 5 === 0 ? ['attack'] : [])))
    expect(events.filter((e) => e.type === 'kill')).toHaveLength(1)
  })
})
