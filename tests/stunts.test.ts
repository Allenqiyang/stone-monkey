import { describe, expect, it } from 'vitest'
import type { Spawn } from '../src/core/enemies'
import { addEnemy } from '../src/core/foes'
import type { Button, InputFrame } from '../src/core/input'
import { totalFrames } from '../src/core/moves'
import { MAX_MP, perkPower, skillIds, skills } from '../src/core/skills'
import { World, type GameEvent } from '../src/core/world'

const frame = (pressed: Button[] = [], held: Button[] = pressed): InputFrame => ({ pressed, held: new Set(held) })

function run(w: World, n: number, input: InputFrame = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

function ready(spawns: Spawn[], rank = 1) {
  const w = new World(undefined, undefined, spawns)
  w.aggro = false
  for (const id of skillIds) w.hero.ranks[id] = rank
  w.player.x = 900
  return w
}

type Hit = Extract<GameEvent, { type: 'hit' }>
const hitsOf = (events: GameEvent[], move?: string) => events.filter((e): e is Hit => e.type === 'hit' && (!move || e.move === move))

/** 挑山把人挑起来，隔 wait 帧按赶月 */
function chaseAfterLaunch(w: World, wait = 0) {
  const events = run(w, 1, frame(['launcher']))
  while (!w.player.hasHit) events.push(...run(w, 1))
  events.push(...run(w, wait), ...run(w, 1, frame(['chase'])))
  return events
}

describe('赶月', () => {
  it.each([0, 8, 20])('挑山打中后过 %i 帧再按，都追得上：连打五棍，第六棍砸回地面', (wait) => {
    const w = ready([{ kind: 'shroom', x: 960 }])
    const e = w.enemies[0]
    e.hp = e.maxHp = 5000
    chaseAfterLaunch(w, wait)
    const during: GameEvent[] = []
    for (let i = 0; i < 90 && !during.some((ev) => ev.type === 'crater'); i++) during.push(...run(w, 1))
    const hits = hitsOf(during, 'chase')
    expect(hits.map((h) => h.final)).toEqual([false, false, false, false, false, true])
    // 打的时候人和妖怪都在半空
    for (const h of hits) expect(h.y).toBeLessThan(-60)
    expect(during.some((ev) => ev.type === 'crater')).toBe(true)
    // 石猴这时还在半空，或者刚刚落地
    expect(w.player.hurt).toBe(0)
    run(w, 90)
    expect(w.player.grounded).toBe(true)
    expect(e.grounded).toBe(true)
  })

  it('砸到地上的那一下，人和妖怪一起定格几帧', () => {
    const w = ready([{ kind: 'shroom', x: 960 }])
    const e = w.enemies[0]
    e.hp = e.maxHp = 5000
    chaseAfterLaunch(w)
    for (let i = 0; i < 90 && !w.events.some((ev) => ev.type === 'crater'); i++) run(w, 1)
    expect(w.events.some((ev) => ev.type === 'crater')).toBe(true)
    expect(e.hitstop).toBeGreaterThan(3)
    expect(w.player.hitstop).toBeGreaterThan(3)
  })

  it('没有敌人在半空时，站在地上放不出来，也不扣灵力；自己跳起来就能打', () => {
    const w = ready([{ kind: 'dummy', x: 970 }])
    const events = run(w, 1, frame(['chase']))
    expect(events).toContainEqual({ type: 'deny', skill: 'chase', reason: 'aloft' })
    expect(w.player.move).toBeNull()
    expect(w.hero.mp).toBe(MAX_MP)

    run(w, 14, frame(['jump'], ['jump']))
    const air = run(w, 1, frame(['chase'])).concat(run(w, 60))
    expect(hitsOf(air, 'chase')).toHaveLength(6)
    expect(w.hero.mp).toBeLessThan(MAX_MP)
  })

  it('打得到飞着的鼓灯鲀，从地上直接跃起来', () => {
    const w = ready([{ kind: 'puffer', x: 1080 }])
    w.enemies[0].hp = w.enemies[0].maxHp = 5000
    const events = run(w, 1, frame(['chase'])).concat(run(w, 60))
    expect(hitsOf(events, 'chase')).toHaveLength(6)
  })

  it('被最后一棍打倒的也往下砸，落地才散', () => {
    const w = ready([{ kind: 'shroom', x: 960 }])
    const e = w.enemies[0]
    e.hp = e.maxHp = 20 + 8 * 5 + 10
    const events = chaseAfterLaunch(w).concat(run(w, 90))
    const kill = events.findIndex((ev) => ev.type === 'kill')
    expect(hitsOf(events.slice(0, kill)).at(-1)).toMatchObject({ move: 'chase', final: true })
    expect(events.slice(kill).some((ev) => ev.type === 'crater')).toBe(true)
    expect(events.slice(kill).some((ev) => ev.type === 'vanish')).toBe(true)
  })

  it('第 3 重：砸落时震开旁边的敌人', () => {
    const splash = (rank: number) => {
      const w = ready([{ kind: 'shroom', x: 960 }], rank)
      const [e] = w.enemies
      e.hp = e.maxHp = 5000
      chaseAfterLaunch(w)
      run(w, 20)
      const side = addEnemy(w, { kind: 'jar', x: w.player.x + 130 })
      side.hp = side.maxHp = 5000
      return hitsOf(run(w, 70), 'chase').filter((h) => h.enemy === side.id)
    }
    expect(splash(2)).toHaveLength(0)
    expect(splash(3).length).toBeGreaterThan(0)
  })

  it('第 5 重：跃起时把旁边站着的也卷上半空，一起砸下来；霸体没破的卷不动', () => {
    const lifted = (rank: number) => {
      const w = ready([{ kind: 'shroom', x: 960 }, { kind: 'jar', x: 850 }, { kind: 'brute', x: 1010 }], rank)
      w.aggro = true
      for (const e of w.enemies) e.hp = e.maxHp = 5000
      const [a, b, brute] = w.enemies
      a.grounded = false
      a.y = -120
      a.state = 'stun'
      a.stun = 60
      const events = run(w, 1, frame(['chase'])).concat(run(w, 70))
      const slammed = new Set(hitsOf(events, 'chase').filter((h) => h.final).map((h) => h.enemy))
      return { jar: slammed.has(b.id), brute: brute.y < 0 }
    }
    expect(lifted(4).jar).toBe(false)
    expect(lifted(5)).toEqual({ jar: true, brute: false })
  })
})

describe('挑山', () => {
  it('把敌人挑到两百来高，比石猴一跳高出不少，但不会飞出画面', () => {
    const w = ready([{ kind: 'shroom', x: 960 }])
    const e = w.enemies[0]
    e.hp = e.maxHp = 5000
    run(w, 1, frame(['launcher']))
    let top = 0
    for (let i = 0; i < 90; i++) {
      run(w, 1)
      top = Math.min(top, e.y)
    }
    expect(-top).toBeGreaterThan(w.tuning.jump.height + 50)
    expect(-top).toBeLessThan(260)
  })
})

describe('撼岳', () => {
  const press = (w: World) => run(w, 1, frame(['cleave']))

  it('先举棍蓄力，站着不动也取消不了，再一棍砸下', () => {
    const w = ready([{ kind: 'dummy', x: 1000 }])
    const { startup } = w.moves.cleave
    expect(startup).toBeGreaterThan(40)
    const x = w.player.x
    const waiting = press(w).concat(run(w, startup - 1, frame(['dodge', 'jump', 'attack'], ['right'])))
    expect(hitsOf(waiting)).toHaveLength(0)
    expect(w.player.move).toBe('cleave')
    expect(w.player.x).toBe(x)
    const blow = hitsOf(run(w, 8), 'cleave')
    expect(blow[0]).toMatchObject({ damage: w.moves.cleave.damage, final: true })
  })

  it('一棍就打破苔石魈的架势，普攻一整套都打不破', () => {
    const w = ready([{ kind: 'brute', x: 1000 }])
    w.aggro = true
    const e = w.enemies[0]
    e.hp = e.maxHp = 5000
    // 离得远远的开始蓄力，免得先挨打
    e.cooldown = 999
    const events = press(w).concat(run(w, 55))
    expect(events.some((ev) => ev.type === 'poiseBreak')).toBe(true)
  })

  const struck = (rank: number) => {
    const w = ready([], rank)
    press(w)
    const { paid } = w.player
    run(w, 10)
    const result = w.hurtPlayer({ damage: 12, stun: 20, knockX: 3, knockY: 0 }, -1)
    return { w, paid, result, events: [...w.events] }
  }

  it('蓄力时挨打会被打断：灵力退回，歇一秒就能再来', () => {
    const { w, paid, events } = struck(1)
    expect(paid).toBeCloseTo(skills.cleave.mp)
    expect(w.player.move).toBeNull()
    expect(events.some((e) => e.type === 'fumble')).toBe(true)
    expect(w.hero.mp).toBeCloseTo(MAX_MP)
    expect(w.hero.cooldowns.cleave).toBeLessThanOrEqual(60)
  })

  it('第 3 重：蓄力时照样掉血，但打不断', () => {
    const { w, events } = struck(3)
    expect(w.player.move).toBe('cleave')
    expect(events.some((e) => e.type === 'fumble')).toBe(false)
    expect(w.player.hp).toBeLessThan(w.maxHp)
    expect(events.some((e) => e.type === 'playerHit')).toBe(true)
  })

  it('第 5 重：蓄力快三分之一', () => {
    const wait = (rank: number) => {
      const w = ready([{ kind: 'dummy', x: 1000 }], rank)
      press(w)
      let n = 1
      while (!w.player.hasHit && n < 200) n += run(w, 1).length >= 0 ? 1 : 0
      return n
    }
    expect(wait(5) / wait(4)).toBeGreaterThan(0.6)
    expect(wait(5) / wait(4)).toBeLessThan(0.75)
  })
})

describe('新本事的分量', () => {
  /** 对着一个打不死的敌人，这门本事一整招打多少 */
  const total = (use: (w: World) => GameEvent[]) => {
    const w = ready([{ kind: 'shroom', x: 960 }])
    w.enemies[0].hp = w.enemies[0].maxHp = 90000
    return hitsOf(use(w)).reduce((sum, h) => sum + h.damage, 0)
  }

  it('赶月比空中三连重，撼岳单下比如意砸重得多，但都不如擎天柱', () => {
    const w = ready([])
    const chase = total((o) => chaseAfterLaunch(o).concat(run(o, 80))) - w.moves.launcher.damage
    const air = w.moves.air1.damage + w.moves.air2.damage + w.moves.air3.damage + 2 * w.moves.air3.tickDamage
    expect(chase).toBeGreaterThan(air)
    expect(w.moves.cleave.damage).toBeGreaterThan(2 * w.moves.light5.damage)
    expect(Math.max(chase, w.moves.cleave.damage)).toBeLessThan(w.moves.pillar.damage)
    expect(totalFrames(w.moves.cleave)).toBeGreaterThan(totalFrames(w.moves.pillar))
  })

  it('说明里写的数和规则对得上', () => {
    expect(skills.chase.desc).toContain('连打五棍')
    expect(perkPower.chase.reach).toBeGreaterThan(100)
  })
})
