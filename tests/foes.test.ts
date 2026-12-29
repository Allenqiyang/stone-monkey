import { describe, expect, it } from 'vitest'
import { attackPhase } from '../src/core/ai'
import { attacks, ROOT_FRAMES } from '../src/core/attacks'
import { enemyDefs, type EnemyKind, type Spawn } from '../src/core/enemies'
import type { Button, InputFrame } from '../src/core/input'
import { maxHp } from '../src/core/skills'
import { DEATH_FRAMES, SHOT_REFLECT_DAMAGE, STAGE_WIDTH, STELES, World, type GameEvent } from '../src/core/world'

const frame = (pressed: Button[] = [], held: Button[] = pressed): InputFrame => ({ pressed, held: new Set(held) })

function run(w: World, n: number, input: InputFrame = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

function until(w: World, cond: () => boolean, input: InputFrame = frame(), max = 600) {
  const events: GameEvent[] = []
  for (let i = 0; i < max; i++) {
    if (cond()) return events
    w.step(input)
    events.push(...w.events)
  }
  throw new Error('条件在限定帧数内没有成立')
}

/** 玩家站在 1000，小怪放在指定距离外 */
function face(kind: EnemyKind, gap: number, extra: Spawn[] = []) {
  const w = new World(undefined, undefined, [{ kind, x: 1000 + gap }, ...extra])
  w.player.x = 1000
  return { w, e: w.enemies[0] }
}

const has = (events: GameEvent[], type: GameEvent['type']) => events.some((e) => e.type === type)

describe('菇伞童：近战', () => {
  it('会主动靠近，蓄力后飞扑打中站着不动的玩家', () => {
    const { w, e } = face('shroom', 320)
    until(w, () => e.act === 'butt')
    expect(Math.abs(e.x - w.player.x)).toBeLessThan(230)
    const events = run(w, 90)
    expect(has(events, 'playerHit')).toBe(true)
    expect(w.player.hp).toBe(maxHp(1) - attacks.butt.damage)
  })

  it('飞扑可以躲开，扑空后有踉跄破绽', () => {
    const { w, e } = face('shroom', 120)
    until(w, () => e.act === 'butt' && e.actFrame === e.windup + 2)
    w.player.x = 400
    until(w, () => e.grounded)
    w.step(frame())
    expect(attackPhase(e)?.phase).toBe('recovery')
    expect(w.player.hp).toBe(maxHp(1))
  })

  it('被打中会中断出招', () => {
    const { w, e } = face('shroom', 80)
    until(w, () => e.act === 'butt')
    w.step(frame(['attack']))
    until(w, () => w.player.hasHit, frame(), 20)
    expect(e.act).toBeNull()
  })

  it('一群菇伞童同时最多只有两只扑上来', () => {
    const { w } = face('shroom', 120, [90, 150, 180, -110, -140].map((d) => ({ kind: 'shroom' as const, x: 1000 + d })))
    w.immortal = true
    let peak = 0
    for (let i = 0; i < 900; i++) {
      w.step(frame())
      peak = Math.max(peak, w.enemies.filter((o) => o.act).length)
    }
    expect(peak).toBe(2)
  })
})

describe('瓮中灵：远程', () => {
  it('在远处吐鬼火，命中掉血', () => {
    const { w, e } = face('jar', 330)
    const events = until(w, () => w.player.hp < maxHp(1))
    expect(has(events, 'shoot')).toBe(true)
    expect(Math.abs(e.x - w.player.x)).toBeGreaterThan(180)
  })

  it('玩家贴近时会后撤', () => {
    const { w, e } = face('jar', 90)
    e.cooldown = 200
    const x = e.x
    run(w, 60)
    expect(e.x).toBeGreaterThan(x + 40)
  })

  it('挥棍能把鬼火打回去，反伤主人', () => {
    const { w, e } = face('jar', 330)
    until(w, () => w.shots.length > 0 && w.shots[0].x - w.player.x < 120)
    const events = run(w, 1, frame(['attack'])).concat(until(w, () => e.hp < enemyDefs.jar.hp, frame(), 80))
    expect(has(events, 'reflect')).toBe(true)
    expect(e.hp).toBe(enemyDefs.jar.hp - SHOT_REFLECT_DAMAGE)
    expect(w.player.hp).toBe(maxHp(1))
  })

  it('第三次出手换成三连抛火', () => {
    const { w, e } = face('jar', 330)
    w.immortal = true
    const used: string[] = []
    for (let i = 0; i < 1200 && used.length < 3; i++) {
      w.step(frame())
      for (const ev of w.events) if (ev.type === 'windup' && ev.enemy === e.id) used.push(ev.attack)
    }
    expect(used).toEqual(['orb', 'orb', 'volley'])
  })
})

describe('缠根藤：控制', () => {
  it('缠住站着的玩家：不能移动和跳跃，但能原地攻击', () => {
    const { w } = face('vine', 300)
    const events = until(w, () => w.player.rooted > 0)
    expect(has(events, 'erupt')).toBe(true)
    until(w, () => w.player.hurt === 0)
    const x = w.player.x
    run(w, 1, frame(['jump'], ['jump', 'right']))
    run(w, 8, frame([], ['right']))
    expect(w.player.x).toBe(x)
    expect(w.player.grounded).toBe(true)
    run(w, 1, frame(['attack']))
    expect(w.player.move).toBe('light1')
  })

  it('起跳能躲开缠根', () => {
    const { w, e } = face('vine', 300)
    until(w, () => e.act === 'snare' && e.actFrame === e.windup - 6)
    run(w, 1, frame(['jump']))
    run(w, 14, frame([], ['jump']))
    expect(w.player.rooted).toBe(0)
    expect(w.player.hp).toBe(maxHp(1))
  })

  it('连按左右能更快挣脱', () => {
    const escape = (mash: boolean) => {
      const { w } = face('vine', 300)
      until(w, () => w.player.rooted > 0)
      w.enemies = []
      let n = 0
      while (w.player.rooted > 0) {
        w.step(frame(mash && n % 5 === 0 ? [n % 10 ? 'left' : 'right'] : []))
        n++
      }
      return n
    }
    expect(escape(true)).toBeLessThan(escape(false) * 0.5)
    expect(escape(false)).toBeGreaterThanOrEqual(ROOT_FRAMES)
  })

  it('筋斗云可以直接挣脱', () => {
    const { w } = face('vine', 300)
    w.hero.ranks.cloud = 1
    until(w, () => w.player.rooted > 0 && w.player.hurt === 0)
    const events = run(w, 6, frame(['cloud']))
    expect(has(events, 'unrooted')).toBe(true)
    expect(w.player.move).toBe('cloud')
  })

  it('玩家贴身时改用藤鞭抽开', () => {
    const { w, e } = face('vine', 80)
    until(w, () => e.act !== null)
    expect(e.act).toBe('whip')
  })
})

describe('苔石魈：血厚但笨', () => {
  it('普通攻击打不断霸体，韧性打空后才会被击倒', () => {
    const { w, e } = face('brute', 90)
    w.immortal = true
    w.step(frame(['attack']))
    const first = until(w, () => e.hp < enemyDefs.brute.hp, frame(), 30)
    expect(first.some((ev) => ev.type === 'hit' && ev.armored)).toBe(true)
    expect(e.state).toBe('idle')
    e.poise = 1
    w.player.hurt = 0
    w.player.x = e.x - 80
    w.player.facing = 1
    until(w, () => w.player.move === null)
    w.step(frame(['attack']))
    const second = until(w, () => e.state === 'stun', frame(), 60)
    expect(has(second, 'poiseBreak')).toBe(true)
  })

  it('转身很慢，绕到背后有一段安全时间', () => {
    const { w, e } = face('brute', 100)
    until(w, () => e.alert)
    expect(e.facing).toBe(-1)
    w.player.x = e.x + 100
    run(w, enemyDefs.brute.turnFrames - 5)
    expect(e.facing).toBe(-1)
    expect(e.act).toBeNull()
    run(w, 10)
    expect(e.facing).toBe(1)
  })

  it('砸地会误伤同伙', () => {
    const { w, e } = face('brute', 100, [{ kind: 'dummy', x: 1030 }])
    w.immortal = true
    until(w, () => e.act === 'slam')
    const events = run(w, 80)
    expect(events.some((ev) => ev.type === 'hit' && ev.foe && ev.kind === 'dummy')).toBe(true)
    expect(w.combo.hits).toBe(0)
  })

  const charge = (e: World['enemies'][number]) => {
    e.act = 'charge'
    e.actFrame = 0
    e.windup = attacks.charge.windup
  }

  it('蛮冲撞上石碑会晕，期间受伤加重', () => {
    const w = new World(undefined, undefined, [{ kind: 'brute', x: STELES[0] + 300 }])
    const e = w.enemies[0]
    w.player.x = 200
    e.facing = -1
    charge(e)
    const events = until(w, () => e.dizzy > 0)
    expect(has(events, 'crash')).toBe(true)
    expect(e.x).toBeGreaterThan(STELES[0])
    w.player.x = e.x - 70
    w.player.facing = 1
    w.step(frame(['attack']))
    const hit = until(w, () => e.hp < enemyDefs.brute.hp, frame(), 30).find((ev) => ev.type === 'hit')
    expect(hit && hit.type === 'hit' && hit.damage).toBe(Math.round(w.moves.light1.damage * 1.5))
  })

  it('蛮冲撞上场地边缘也会晕', () => {
    const w = new World(undefined, undefined, [{ kind: 'brute', x: STAGE_WIDTH - 200 }])
    const e = w.enemies[0]
    w.player.x = 200
    e.facing = 1
    charge(e)
    expect(has(until(w, () => e.dizzy > 0), 'crash')).toBe(true)
  })
})

describe('起身应对', () => {
  const knockdown = (kind: EnemyKind) => {
    const { w, e } = face(kind, 60)
    w.immortal = true
    e.state = 'down'
    e.stun = 2
    const from = e.x
    const events = run(w, 3)
    return { w, e, from, events }
  }

  it('菇伞童起身后很快反扑，且短暂打不到', () => {
    const { w, e } = knockdown('shroom')
    expect(e.safe).toBeGreaterThan(0)
    const hp = e.hp
    w.step(frame(['attack']))
    run(w, 9)
    expect(e.hp).toBe(hp)
    expect(e.act).toBe('butt')
  })

  it('瓮中灵化烟遁到远处，缠根藤钻到玩家背后', () => {
    const jar = knockdown('jar')
    expect(has(jar.events, 'escape')).toBe(true)
    expect(jar.e.x - jar.w.player.x).toBeGreaterThan(280)
    const vine = knockdown('vine')
    expect(vine.e.x).toBeLessThan(vine.w.player.x - 200)
  })

  it('木桩和关闭还击的小怪起身后没有特殊行为', () => {
    const { w, e } = face('jar', 60)
    w.aggro = false
    e.state = 'down'
    e.stun = 2
    run(w, 3)
    expect(e.x).toBe(1060)
    expect(e.safe).toBe(0)
  })
})

describe('玩家防守', () => {
  it('抓准时机闪身触发看破：不掉血，小怪变慢，怒气上涨', () => {
    const { w, e } = face('brute', 90)
    until(w, () => e.act === 'slam' && e.actFrame === e.windup - 1)
    const events = run(w, 10, frame(['dodge']))
    expect(has(events, 'perfect')).toBe(true)
    expect(w.player.hp).toBe(maxHp(1))
    expect(w.hero.fury).toBeGreaterThanOrEqual(15)
    expect(w.slow).toBeGreaterThan(0)
  })

  it('闪身有冷却，不能一直无敌', () => {
    const w = new World(undefined, undefined, [])
    const events: GameEvent[] = []
    for (let i = 0; i < 68; i++) events.push(...run(w, 1, frame(['dodge'])))
    expect(events.filter((e) => e.type === 'dodge').length).toBeLessThanOrEqual(2)
  })

  it('受击后短暂无敌，不会被连到死', () => {
    const w = new World(undefined, undefined, [])
    const hit = { damage: 10, stun: 20, knockX: 3, knockY: 0 }
    expect(w.hurtPlayer(hit, 1)).toBe('hit')
    expect(w.hurtPlayer(hit, 1)).toBe('immune')
    run(w, 120)
    expect(w.hurtPlayer(hit, 1)).toBe('hit')
  })

  it('风火棍期间不会被打断，只受一半伤害', () => {
    const w = new World(undefined, undefined, [])
    run(w, 1, frame(['whirl']))
    run(w, 12)
    w.hurtPlayer({ damage: 20, stun: 20, knockX: 3, knockY: 0 }, 1)
    expect(w.player.move).toBe('whirl')
    expect(w.player.hp).toBe(maxHp(1) - 10)
  })

  it('倒下后自动满血复活，保留等级', () => {
    const { w } = face('shroom', 600)
    w.hero.level = 3
    w.hurtPlayer({ damage: 999, stun: 20, knockX: 3, knockY: -3 }, 1)
    expect(w.player.dead).toBeGreaterThan(0)
    const events = run(w, DEATH_FRAMES + 20)
    expect(has(events, 'revive')).toBe(true)
    expect(w.player.hp).toBe(maxHp(3))
    expect(w.hero.level).toBe(3)
  })

  it('练习模式下不会掉体力，关闭还击后小怪不出手', () => {
    const { w } = face('shroom', 120)
    w.immortal = true
    expect(has(run(w, 200), 'playerHit')).toBe(true)
    expect(w.player.hp).toBe(maxHp(1))
    w.reset()
    w.aggro = false
    w.player.x = 1000
    expect(has(run(w, 300), 'windup')).toBe(false)
  })
})
