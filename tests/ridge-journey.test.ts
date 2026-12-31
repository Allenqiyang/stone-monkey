import { describe, expect, it } from 'vitest'
import { BELL_SAND, CHASE_FADE, ENGULF, FENCE, FLOCK, FRONT_SPEED, FRONT_WAIT, GOAL } from '../src/core/chase'
import { enemyDefs } from '../src/core/enemies'
import { quarries, dwellers } from '../src/core/feats'
import { forge } from '../src/core/gear'
import type { Button } from '../src/core/input'
import { kiteRidge as ridge, journey, lanternMural, pathOf, stages, stepOf, wavesOf, type Route } from '../src/core/stage'
import { DAWN_FRAMES, SINK_FRAMES, untouchable, World, type GameEvent } from '../src/core/world'
import { reachedPart, tuneFor } from '../src/render/music'
import { dice } from '../src/render/scenery/paint'
import { careful, frame, human, masher, outrun, skilled, spendSand, trek, veteran, type Bot } from './bots'

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

/** 一帧帧往下走，直到 cond 成立 */
function until(w: World, cond: () => boolean, bot: Bot = () => frame(), max = 1200) {
  const events: GameEvent[] = []
  for (let t = 0; t < max; t++) {
    if (cond()) return events
    w.step(bot(w, t))
    events.push(...w.events)
  }
  throw new Error('条件在限定帧数内没有成立')
}
const count = (events: GameEvent[], type: GameEvent['type']) => events.filter((e) => e.type === type).length
const hold = (...held: Button[]): Bot => () => frame([], held)

/** 进了纸鸢岭，站在第几段的门口 */
function enter(section = 0, route: Route | null = null, level = 32) {
  const w = veteran(level, 2, 6)
  w.enterStage(ridge)
  Object.assign(w.run!, { section, route })
  w.reset()
  return w
}
const at = (title: string) => ridge.sections.findIndex((s) => s.title === title)
/** 把这一段的妖怪全部放倒，不用真打 */
function sweep(w: World) {
  const from = w.run!.section
  const events: GameEvent[] = []
  for (let i = 0; i < 4000 && w.run!.section === from; i++) {
    for (const e of w.enemies) if (e.state !== 'dead') Object.assign(e, { state: 'dead', deadTimer: 1 })
    w.step(frame([], w.run!.phase === 'travel' ? ['right'] : []))
    events.push(...w.events)
  }
  expect(w.run!.section).not.toBe(from)
  return events
}

describe('第四关：纸鸢岭', () => {
  it('接在千灯画壁后面，是最难的一关；四种小怪和断线鸢都住在这里', () => {
    expect(journey.at(-1)).toBe('ridge')
    expect(stages.ridge).toBe(ridge)
    expect(dwellers.ridge).toEqual(['swallow', 'weasel', 'flyer', 'bamboo', 'kite'])
    expect(quarries).toHaveLength(20)
    expect(ridge.power!.hp).toBeGreaterThan(lanternMural.power!.hp)
    expect(ridge.power!.damage).toBeGreaterThan(lanternMural.power!.damage)
    expect(ridge.fierce).toBeDefined()
    // 前三关的节奏不动
    for (const id of ['cloud', 'ferry', 'mural'] as const) expect(stages[id].fierce).toBeUndefined()
  })

  it('难度是固定的：同一份存档不论几级进来，妖怪的体力和伤害都一样', () => {
    const facts = [1, 20, 60].map((level) => {
      const w = enter(0, null, level)
      until(w, () => w.enemies.length > 0, hold('right'), 600)
      const hp = w.enemies.map((e) => e.maxHp)
      Object.assign(w.stats, { guard: 0 })
      w.hero.inner.husk = 0
      const before = w.run!.damageTaken
      w.enemies = []
      w.hurtPlayer({ damage: 10, stun: 1, knockX: 0, knockY: 0 }, 1)
      return { hp, damage: w.run!.damageTaken - before }
    })
    expect(facts[0].hp).toEqual([1200, 1200, 1200])
    expect(facts[0].damage).toBe(250)
    expect(facts[1]).toEqual(facts[0])
    expect(facts[2]).toEqual(facts[0])
  })

  it('不管走哪条路都是五段；进度和乐器按实际走的那条数', () => {
    for (const route of ['low', 'high'] as const) expect(pathOf(ridge, route).map((s) => s.title)).toEqual(['放鸢坡', route === 'low' ? '竹骨谷' : '悬索栈道', '晒鸢场', '追风脊', '摘星台'])
    for (const [route, title, step] of [['low', '竹骨谷', 1], ['high', '悬索栈道', 1], ['low', '晒鸢场', 2], ['high', '晒鸢场', 2], ['high', '摘星台', 4]] as const) {
      const w = enter(at(title), route)
      expect(stepOf(ridge, w.run!)).toBe(step)
      w.player.x = w.section!.left + 10
      expect(reachedPart(w)).toBe(step + 1)
    }
    const w = enter(1)
    expect(w.fork).toBe(true)
    expect(reachedPart(w)).toBe(1)
    // 遭遇战不换曲子，打 Boss 才换
    const field = enter(at('晒鸢场'), 'low')
    field.run!.phase = 'fight'
    expect(tuneFor(field)).not.toBe('boss')
    const top = enter(at('摘星台'), 'low')
    top.run!.phase = 'fight'
    expect(tuneFor(top)).toBe('boss')
  })

  it('每一段都整个落在一块地界里，地界之间不重叠', () => {
    const zones = ridge.zones!
    zones.forEach((z, i) => { if (i > 0) expect(z.left).toBeGreaterThan(zones[i - 1].right) })
    for (const s of ridge.sections) expect(zones.filter((z) => s.left > z.left && s.right < z.right)).toHaveLength(1)
    for (const s of ridge.stations!) expect(s.x).toBeGreaterThan(ridge.sections[0].right)
    // 打 Boss 和追逐的地方没有平台
    for (const title of ['追风脊', '摘星台']) {
      const { left, right } = ridge.sections[at(title)]
      expect(ridge.platforms.some((f) => f.x + f.w > left && f.x < right)).toBe(false)
    }
  })
})

describe('岔路', () => {
  it('没清完第一段，路牌不理人，也走不到别的地界；清完才亮', () => {
    const w = enter()
    w.player.x = 1640
    w.run!.phase = 'travel'
    expect(w.station).toBeNull()
    expect(w.takeRoute('low')).toBe(false)
    w.player.x = 700
    const events = sweep(w)
    expect(count(events, 'fork')).toBe(1)
    expect(w.fork).toBe(true)
    // 站着不选，走到头也过不去
    run(w, 400, frame([], ['right']))
    expect(w.player.x).toBeLessThanOrEqual(ridge.zones![0].right)
    expect(w.crossing).toBeNull()
    w.player.x = 1640
    expect(w.station!.id).toBe('low')
    w.player.x = 1820
    expect(w.station!.id).toBe('high')
  })

  it.each([['low', '竹骨谷'], ['high', '悬索栈道']] as const)('选 %s 就黑场一下，到了%s；体力、灵力和地上的装备都带过去', (route, title) => {
    const w = enter(1)
    w.player.x = 1700
    Object.assign(w.player, { hp: 123 })
    w.hero.mp = 40
    w.loot = [{ id: 9, item: forge(9, 'kite', 2, () => 0.5, 'weapon'), x: 900, y: 0, vx: 0, vy: 0, age: 0 }]
    expect(w.takeRoute(route)).toBe(true)
    expect(w.station).toBeNull()
    // 黑场里按什么都没用，也不能重来
    run(w, 10, frame(['attack'], ['left', 'attack']))
    expect(w.player.move).toBeNull()
    w.retry()
    expect(w.crossing).not.toBeNull()
    const events = run(w, SINK_FRAMES)
    expect(count(events, 'crossed')).toBe(1)
    expect(w.section!.title).toBe(title)
    expect(w.player.x).toBeGreaterThan(w.zone.left)
    expect(w.section!.left).toBeGreaterThan(w.zone.left)
    expect(Math.abs(w.player.hp - 123)).toBeLessThan(2)
    expect(Math.abs(w.hero.mp - 40)).toBeLessThan(2)
    expect(w.bag.items.some((i) => i.id === 9)).toBe(true)
    run(w, DAWN_FRAMES)
    expect(w.crossing).toBeNull()
    // 选了就不能反悔
    expect(w.takeRoute(route === 'low' ? 'high' : 'low')).toBe(false)
  })

  it('倒下重来还是这条路；离开再进来才能重新选', () => {
    const w = enter(1)
    w.takeRoute('high')
    run(w, SINK_FRAMES + DAWN_FRAMES)
    until(w, () => w.run!.phase === 'fight', hold('right'))
    w.retry()
    expect(w.run).toMatchObject({ route: 'high', phase: 'travel', deaths: 1 })
    expect(w.section!.title).toBe('悬索栈道')
    expect(w.zone).toEqual(ridge.zones![2])
    w.enterStage(ridge)
    expect(w.run!.route).toBeNull()
    expect(w.run!.section).toBe(0)
  })

  it('在路牌跟前重来，还站在路牌跟前，不会掉回起点，也不算倒下', () => {
    const w = enter(1)
    w.player.x = 1800
    w.retry()
    expect(w.fork).toBe(true)
    expect(w.run!.deaths).toBe(0)
    expect(w.player.x).toBe(ridge.sections[0].right)
  })

  it.each(['low', 'high'] as const)('走 %s：清完这一段，走到头换到岭上，不会走进没选的那条路', (route) => {
    const w = enter(route === 'low' ? 1 : 2, route)
    const seen = new Set<string>([w.section!.title])
    sweep(w)
    expect(w.section!.title).toBe('晒鸢场')
    until(w, () => { if (w.section) seen.add(w.section.title); return w.run!.phase === 'fight' }, hold('right'), 3000)
    expect(w.zone).toEqual(ridge.zones![3])
    expect(seen.has(route === 'low' ? '悬索栈道' : '竹骨谷')).toBe(false)
  })

  it('没走的那条路上的小怪，在晒鸢场头一波先见一面', () => {
    const field = ridge.sections[at('晒鸢场')]
    const [low, high] = (['low', 'high'] as const).map((route) => {
      const w = enter(at('晒鸢场'), route)
      w.player.x = field.left + 240
      until(w, () => w.enemies.length > 0)
      return w.enemies.map((e) => e.kind)
    })
    expect(low).toContain('flyer')
    expect(low).not.toContain('bamboo')
    expect(high).toContain('bamboo')
    expect(high).not.toContain('flyer')
    expect(wavesOf(field, 'high').slice(1)).toEqual(wavesOf(field, 'low').slice(1))
  })

  it('栈道的两块高台上各放一颗玉露，不会掉到地上；要借气流才上得去', () => {
    const w = enter(at('悬索栈道'), 'high')
    w.player.x = w.section!.left + 240
    until(w, () => w.dews.length > 0)
    w.enemies = []
    w.run!.timer = 9999
    run(w, 200)
    expect(w.dews.map((n) => n.y)).toEqual([-270, -270])
    for (const { x, y } of w.section!.dews!) {
      const platform = ridge.platforms.find((f) => f.y === y && x > f.x && x < f.x + f.w)!
      expect(platform).toBeDefined()
      // 从旁边的气流里按住跳，飘上去再走到玉露跟前
      const vent = ridge.vents!.find((v) => Math.abs(v.x - platform.x) < 120)!
      Object.assign(w.player, { x: vent.x, y: 0, vx: 0, vy: 0, grounded: true })
      w.hero.mp = 0
      const before = w.dews.length
      until(w, () => w.dews.length < before, (_, t) => (w.player.y < -290 && !w.player.grounded) || (w.player.grounded && w.player.y < -200) ? frame([], ['right']) : frame(t === 0 ? ['jump'] : [], ['jump']), 400)
    }
  })

  it('断线鸢在晒鸢场露一面：打空就跑，掉一件龙鸢，然后接着走', () => {
    const w = enter(at('晒鸢场'), 'low')
    w.player.x = w.section!.left + 300
    Object.assign(w.run!, { phase: 'fight', wave: 2, timer: 1 })
    run(w, 130)
    const kite = w.enemies.find((e) => e.kind === 'kite')!
    expect(kite.flees).toBe(true)
    expect(kite.maxHp).toBe(Math.round(enemyDefs.kite.hp * 10 * 0.3))
    w.immortal = true
    kite.hp = 1
    const events = until(w, () => w.run!.section === at('追风脊'), skilled(careful), 6000)
    expect(count(events, 'fled')).toBe(1)
    expect(count(events, 'bossDown')).toBe(0)
    expect(w.feats.hunts.kite).toBe(0)
  })
})

describe('追逐', () => {
  /** 站在追风脊门口，再走几步就开跑 */
  const start = (level = 32) => {
    const w = enter(at('追风脊'), 'low', level)
    until(w, () => !!w.chase, hold('right'))
    return w
  }
  const { left, right, chase } = ridge.sections[at('追风脊')]

  it('路上的东西隔得开：跳过竹篱落了地，还有工夫看清下一样', () => {
    const list = [...chase!.fences.map((x) => ({ x, kind: 'fence' })), ...chase!.flocks.map((x) => ({ x, kind: 'flock' })), ...chase!.swoops.map((x) => ({ x, kind: 'swoop' }))].sort((a, b) => a.x - b.x)
    const least = (kind: string, last: string) => (last === 'fence' && kind === 'fence' ? 480 : last === 'fence' ? 400 : 340)
    list.forEach((n, i) => { if (i > 0) expect(n.x - list[i - 1].x, `${n.x}`).toBeGreaterThanOrEqual(least(n.kind, list[i - 1].kind)) })
    expect(list[0].x - left).toBeGreaterThanOrEqual(300)
    expect(right - GOAL).toBeGreaterThan(list.at(-1)!.x)
    expect(chase!.bells).toHaveLength(12)
  })

  it.each([0, 0.25])('移速加了 %s，起跳早一点晚一点都过得去，一下不挨', (speed) => {
    for (const ahead of [92, 110, 130, 150]) {
      const w = start()
      w.stats.speed = speed
      const events = until(w, () => !!w.chase?.over, (v, t) => outrun(v, t, ahead), 900)
      expect([ahead, count(events, 'trip'), count(events, 'playerHit'), count(events, 'engulfed')]).toEqual([ahead, 0, 0, 0])
    }
  })

  it('一路跑、该跳就跳：一下不挨，不到十一秒就到头，黑风追不上', () => {
    const w = start()
    const from = w.frame
    const events = until(w, () => !!w.chase?.over, outrun, 900)
    expect(count(events, 'playerHit')).toBe(0)
    expect(count(events, 'trip')).toBe(0)
    expect(count(events, 'engulfed')).toBe(0)
    expect((w.frame - from) / 60).toBeGreaterThan(6)
    expect((w.frame - from) / 60).toBeLessThan(11)
    expect(w.run!.phase).toBe('travel')
    expect(w.section!.title).toBe('摘星台')
    // 照常给仙桃和玉露；黑风和断线鸢退场，不留在场上
    expect(w.peaches.length + w.dews.length).toBe(2)
    run(w, CHASE_FADE)
    expect(w.chase).toBeNull()
    expect(w.enemies).toHaveLength(0)
    expect(w.wind).toBeNull()
  })

  it('绊两跤还来得及', () => {
    const w = start()
    let left = 2
    const clumsy: Bot = (v, t) => {
      const fence = v.chase!.fences.find((f) => f.broken === 0 && f.x > v.player.x - 10)
      if (left > 0 && fence && fence.x - v.player.x < 130 && v.player.grounded) return frame([], ['right'])
      return outrun(v, t)
    }
    const events = until(w, () => { left = 2 - w.chase!.fences.filter((f) => f.broken > 0).length; return !!w.chase?.over }, clumsy, 1200)
    expect(count(events, 'trip')).toBe(2)
    expect(count(events, 'playerHit')).toBe(0)
  })

  it('光走一定被追上，最后倒在黑风里；倒下算一次，从这一段的开头重来', () => {
    const w = start(17)
    const slow: Bot = (v) => (v.chase?.fences.some((f) => f.broken === 0 && f.x > v.player.x && f.x - v.player.x < 90) && v.player.grounded ? frame(['jump'], ['right', 'jump']) : frame([], ['right']))
    const events = until(w, () => w.player.dead > 0, slow, 1500)
    expect(count(events, 'engulfed')).toBeGreaterThan(0)
    until(w, () => w.player.dead === 0)
    expect(w.run!.deaths).toBe(1)
    expect(w.section!.title).toBe('追风脊')
    expect(w.player.x).toBe(left - 60)
    expect([w.chase, w.wind]).toEqual([null, null])
  })

  it('陷在黑风里：每三十帧掉一截，照关卡的倍率；被推着往前走，不会越陷越深', () => {
    const w = start()
    Object.assign(w.stats, { guard: 0 })
    w.hero.inner.renew = 0
    w.chase!.front = w.player.x + 100
    w.chase!.age = FRONT_WAIT + 1
    const { hp } = w.player
    const x = w.player.x
    const events = run(w, ENGULF.every * 2)
    expect(count(events, 'playerHit')).toBe(2)
    expect(hp - w.player.hp).toBe(ENGULF.damage * ridge.power!.damage * 2)
    expect(w.player.x).toBeGreaterThanOrEqual(x + ENGULF.push * ENGULF.every * 2 - 1)
    run(w, 60)
    expect(w.chase!.front - w.player.x).toBeLessThanOrEqual(ENGULF.deep)
    // 跑起来就挤得出去
    expect(7.3 + ENGULF.push).toBeGreaterThan(FRONT_SPEED)
  })

  it('撞上竹篱绊一跤，不掉血，绊完还在跑；一棍就能打散；跳过去什么事也没有', () => {
    const fence = chase!.fences[0]
    const trip = start()
    const events = until(trip, () => trip.chase!.fences[0].broken > 0, (_, t) => frame(t % 6 === 0 && !trip.player.running ? ['right'] : [], t % 6 < 4 || trip.player.running ? ['right'] : []), 400)
    expect(count(events, 'trip')).toBe(1)
    expect(trip.player.hp).toBe(trip.maxHp)
    expect(trip.player.hurt).toBe(FENCE.trip)
    until(trip, () => trip.player.hurt === 0, hold('right'))
    run(trip, 6, frame([], ['right']))
    expect(trip.player.running).toBe(true)

    const smash = start()
    Object.assign(smash.player, { x: fence - 70, facing: 1 })
    expect(count(run(smash, 1, frame(['attack'])).concat(run(smash, 20)), 'fenceBreak')).toBe(1)
    expect(smash.player.hurt).toBe(0)
  })

  it('散鸢从头顶擦过去：站着、跑着都碰不到，跳起来就撞上；打得散', () => {
    const meet = (input: ReturnType<typeof frame>, y = 0) => {
      const w = start()
      w.chase!.fences = []
      w.chase!.flocks = [{ x: w.player.x + 90, struck: 0 }]
      Object.assign(w.player, { y, grounded: y === 0 })
      return { w, events: run(w, 1, input).concat(run(w, 40, frame([], [...input.held].filter((b) => b !== 'attack')))) }
    }
    expect(count(meet(frame()).events, 'playerHit')).toBe(0)
    const { w, events } = meet(frame(['jump'], ['jump']))
    expect(count(events, 'playerHit')).toBe(1)
    expect(w.run!.damageTaken).toBeLessThanOrEqual(FLOCK.damage * ridge.power!.damage)
    expect(FLOCK.low).toBeGreaterThan(80)
  })

  it('十二只风铃各给一次灵砂，重来时拿过的不再给', () => {
    const w = start()
    const sand = w.run!.sand
    const events = until(w, () => !!w.chase?.over, outrun, 900)
    const got = count(events, 'windBell')
    expect(got).toBeGreaterThanOrEqual(6)
    expect(w.run!.sand - sand).toBe(got * BELL_SAND)
    Object.assign(w.run!, { section: at('追风脊') })
    w.reset()
    until(w, () => !!w.chase, hold('right'))
    const again = until(w, () => !!w.chase?.over, outrun, 900)
    expect(count(again, 'windBell')).toBeLessThan(got)
    expect(new Set(w.run!.bells).size).toBe(w.run!.bells.length)
  })

  it('领路的断线鸢打不到，不算 Boss，也不给经验；它回头俯冲一次', () => {
    const w = start()
    const { lead } = w.chase!
    expect(untouchable(lead)).toBe(true)
    expect(w.boss).toBeNull()
    const { xp, level } = w.hero
    const seen = until(w, () => !!w.chase?.over, (v, t) => { if (v.chase!.lead.act === 'glide') v.told.add('spool'); return outrun(v, t) }, 900)
    expect(seen.filter((e) => e.type === 'windup' && e.attack === 'glide')).toHaveLength(1)
    expect([w.hero.xp, w.hero.level]).toEqual([xp, level])
    expect(lead.hp).toBe(lead.maxHp)
  })

  it('跑到一半回家，什么也不留下', () => {
    const w = start()
    run(w, 100)
    w.enterStage(stages.home)
    expect([w.chase, w.wind, w.crossing, w.run]).toEqual([null, null, null, null])
    run(w, 60)
    expect(w.enemies.every((e) => e.kind === 'dummy')).toBe(true)
  })
})

/** 从第一关一路养上来，刷过 grind 趟第三关之后来打第四关 */
describe('难度曲线', () => {
  const grown = (seed: number, tiers: number[]) => {
    const w = new World(undefined, undefined, [])
    w.luck = seed * 7919 + 1
    const saves = new Map<number, World>()
    for (let i = 0, n = -1; n < Math.max(...tiers); i++) {
      w.enterStage([stages.cloud, stages.ferry, stages.mural][Math.min(i, 2)])
      trek(w, skilled(careful))
      spendSand(w)
      n = i - 2
      if (!tiers.includes(n)) continue
      const copy = new World(undefined, undefined, [])
      Object.assign(copy.hero, structuredClone(w.hero))
      copy.useBag(structuredClone(w.bag))
      saves.set(n, copy)
    }
    return saves
  }
  const attempt = (save: World, seed: number, route: Route, bot: Bot) => {
    const w = new World(undefined, undefined, [])
    Object.assign(w.hero, structuredClone(save.hero))
    w.useBag(structuredClone(save.bag))
    w.luck = seed * 31 + 7
    w.enterStage(ridge)
    return { won: trek(w, bot, route), deaths: w.run!.deaths }
  }

  it('刚打通前三关来是过不去的；刷过五趟第三关能过，但要倒下几次；刷十二趟回来就轻松了', () => {
    const rows = [1, 2, 3].flatMap((seed) => {
      const saves = grown(seed, [0, 5, 12])
      return [0, 5, 12].flatMap((n) => (['low', 'high'] as const).map((route) => ({ n, ...attempt(saves.get(n)!, seed + n, route, human(dice(seed * 97 + n))) })))
    })
    const tier = (n: number) => rows.filter((r) => r.n === n)
    const deaths = (n: number) => tier(n).reduce((sum, r) => sum + r.deaths, 0) / tier(n).length
    expect(tier(0).filter((r) => r.won)).toHaveLength(0)
    expect(tier(5).filter((r) => r.won).length).toBeGreaterThanOrEqual(5)
    expect(deaths(5)).toBeGreaterThan(0.8)
    expect(tier(12).every((r) => r.won)).toBe(true)
    expect(deaths(12)).toBeLessThan(1)
  }, 60000)

  it('只会乱按的，刷过五趟也过不去', () => {
    const save = grown(4, [5]).get(5)!
    expect(attempt(save, 4, 'low', masher).won).toBe(false)
  }, 60000)
})
