import { describe, expect, it } from 'vitest'
import type { EnemyKind } from '../src/core/enemies'
import { AMBUSH, FORM_FURY, FORM_INTRO, formDefs } from '../src/core/forms'
import type { Button } from '../src/core/input'
import { cloudTerrace, home } from '../src/core/stage'
import { World, type GameEvent } from '../src/core/world'
import { careful, frame, skilled, type Bot } from './bots'

const brute = formDefs.brute

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

const tap = (w: World, button: Button, held: Button[] = [button]) => run(w, 1, frame([button], held))

/** 练武场里变好身、站稳，敌人放在前方指定距离 */
function stone(foes: [EnemyKind, number][] = [], aggro = false) {
  const w = new World(undefined, undefined, foes.map(([kind, gap]) => ({ kind, x: 820 + gap })))
  w.aggro = aggro
  tap(w, 'shift')
  // 亮相之后还有一小段无敌，等它过去
  run(w, FORM_INTRO + 16)
  expect(w.form).not.toBeNull()
  return w
}

const strike = { damage: 10, stun: 20, knockX: 6, knockY: -5 }
const has = (events: GameEvent[], type: GameEvent['type']) => events.some((e) => e.type === type)

describe('变身与变回', () => {
  it('关卡里要攒满怒气才能变，变完怒气清空；听瀑崖和练武场里随便变', () => {
    const w = new World(undefined, undefined, [])
    w.enterStage(cloudTerrace)
    w.hero.fury = FORM_FURY - 1
    expect(tap(w, 'shift')).toContainEqual({ type: 'formDeny', reason: 'fury' })
    expect(w.form).toBeNull()
    w.hero.fury = FORM_FURY
    expect(has(tap(w, 'shift'), 'transform')).toBe(true)
    expect(w.form?.kind).toBe('brute')
    expect(w.hero.fury).toBe(0)
    const h = new World(undefined, undefined, [])
    h.enterStage(home)
    tap(h, 'shift')
    expect(h.form).not.toBeNull()
  })

  it('亮相时定住不动、谁也打不到；再按一次变回来', () => {
    const w = new World(undefined, undefined, [])
    tap(w, 'shift')
    const { x } = w.player
    run(w, FORM_INTRO - 2, frame([], ['right']))
    expect(w.player.x).toBeCloseTo(x, 0)
    expect(w.hurtPlayer(strike, 1)).toBe('immune')
    // 手抖连按两下不会立刻变回去
    tap(w, 'shift')
    expect(w.form).not.toBeNull()
    run(w, 20)
    expect(tap(w, 'shift').find((e) => e.type === 'formEnd')).toMatchObject({ reason: 'key' })
    expect(w.form).toBeNull()
  })

  it('时间到了自动变回来，但会让手里这一招打完', () => {
    const w = stone()
    w.form!.left = 3
    tap(w, 'attack')
    run(w, 8)
    expect(w.form).not.toBeNull()
    expect(run(w, 40).find((e) => e.type === 'formEnd')).toMatchObject({ reason: 'time' })
  })

  it('重来、换关都会变回本来面目', () => {
    const w = stone()
    w.reset()
    expect(w.form).toBeNull()
  })
})

describe('皮囊', () => {
  it('伤害由皮囊扛，本体不掉血；比本体耐打', () => {
    const w = stone()
    const { hp } = w.player
    expect(w.form!.maxHp).toBe(Math.round(w.maxHp * brute.skin))
    expect(w.hurtPlayer(strike, 1)).toBe('hit')
    expect(w.player.hp).toBe(hp)
    expect(w.form!.maxHp - w.form!.hp).toBe(Math.round(strike.damage * brute.guard))
  })

  it('小招打不断出拳，也缠不住、钩不走；重招会打断', () => {
    const w = stone()
    tap(w, 'attack')
    run(w, 3)
    w.hurtPlayer({ ...strike, root: 95 }, 1)
    expect(w.player.move).toBe('stone1')
    expect(w.player.rooted).toBe(0)
    expect(w.player.hurt).toBe(0)
    w.player.invuln = 0
    w.hurtPlayer({ ...strike, damage: 22 }, 1)
    expect(w.player.move).toBeNull()
    expect(w.player.hurt).toBeGreaterThan(0)
  })

  it('皮囊打破就变回来，本体没事，碎石崩开身边的敌人', () => {
    const w = stone([['shroom', 60]])
    const { hp } = w.player
    w.form!.hp = 1
    w.hurtPlayer(strike, 1)
    expect(w.form).toBeNull()
    expect(w.player.hp).toBe(hp)
    expect(w.player.dead).toBe(0)
    expect(w.player.invuln).toBeGreaterThan(40)
    expect(w.enemies[0].hp).toBeLessThan(w.enemies[0].maxHp)
  })
})

describe('伪装', () => {
  it('刚变身时小怪不出手，自己先动手才露馅，那一下伤害更高', () => {
    const w = new World(undefined, undefined, [{ kind: 'shroom', x: 900 }, { kind: 'jar', x: 1010 }])
    tap(w, 'shift')
    run(w, FORM_INTRO)
    expect(w.disguised).toBe(true)
    const calm = run(w, 150)
    expect(has(calm, 'windup')).toBe(false)
    w.enemies[0].x = w.player.x + 80
    const [first] = [...tap(w, 'attack'), ...run(w, 14)].filter((e) => e.type === 'hit')
    expect(first.damage).toBe(Math.round(w.moves.stone1.damage * AMBUSH))
    expect(w.disguised).toBe(false)
    expect(has(run(w, 200), 'windup')).toBe(true)
  })

  it('只有第一下算偷袭；被误伤到也会露馅', () => {
    const w = stone([['brute', 80]])
    const [a, b] = [...tap(w, 'attack'), ...run(w, 22), ...tap(w, 'attack'), ...run(w, 30)].filter((e) => e.type === 'hit')
    expect(a.damage / w.moves.stone1.damage).toBeCloseTo(AMBUSH, 1)
    expect(b.damage).toBe(w.moves.stone2.damage)
    const c = stone()
    c.player.invuln = 0
    c.hurtPlayer(strike, 1)
    expect(c.disguised).toBe(false)
  })

  it('骗不过 Boss', () => {
    const w = new World(undefined, undefined, [{ kind: 'bell', x: 1000 }])
    tap(w, 'shift')
    expect(has(run(w, 200), 'windup')).toBe(true)
  })
})

describe('招式', () => {
  it('J 三连：抡拳、劈拳、震地，最后一下震开四周', () => {
    const w = stone([['dummy', 90], ['shroom', 215]])
    const seen: string[] = []
    const events: GameEvent[] = []
    for (let i = 0; i < 130; i++) {
      events.push(...run(w, 1, i % 6 ? frame() : frame(['attack'])))
      if (w.player.move && seen.at(-1) !== w.player.move) seen.push(w.player.move)
    }
    expect(seen.slice(0, 3)).toEqual(['stone1', 'stone2', 'stone3'])
    expect(has(events, 'stomp')).toBe(true)
    expect(w.enemies[1].hp).toBeLessThan(w.enemies[1].maxHp)
  })

  it('按得快、按得慢都接得上三连', () => {
    for (const gap of [5, 9, 13, 18, 24]) {
      const w = stone([['dummy', 90]])
      const seen: string[] = []
      for (let i = 0; i < 140; i++) {
        run(w, 1, i % gap ? frame() : frame(['attack']))
        if (w.player.move && seen.at(-1) !== w.player.move) seen.push(w.player.move)
      }
      expect(seen.slice(0, 3), `每 ${gap} 帧按一次`).toEqual(['stone1', 'stone2', 'stone3'])
    }
  })

  it('U 蛮冲：一路撞飞一排，冷却好之前不能再冲', () => {
    const w = stone([['shroom', 120], ['shroom', 230], ['jar', 340]])
    const from = w.player.x
    const events = [...tap(w, 'launcher'), ...run(w, 90)]
    const ids = events.filter((e) => e.type === 'hit').map((e) => e.enemy)
    expect(new Set(ids).size).toBe(3)
    expect(ids).toHaveLength(3)
    expect(w.player.x - from).toBeGreaterThan(280)
    expect(tap(w, 'launcher')).toContainEqual({ type: 'formDeny', reason: 'cooldown' })
    run(w, brute.artCooldown)
    tap(w, 'launcher')
    expect(w.player.move).toBe('stoneRush')
  })

  it('蛮冲途中按 J 直接接震地；撞到墙会震塌一片', () => {
    const w = stone()
    tap(w, 'launcher')
    run(w, 24)
    tap(w, 'attack')
    expect(w.player.move).toBe('stone3')
    const v = stone()
    v.player.x = v.maxX - 120
    v.enemies = []
    const events = [...tap(v, 'launcher'), ...run(v, 40)]
    expect(has(events, 'crash')).toBe(true)
    expect(has(events, 'stomp')).toBe(true)
    expect(v.player.hurt).toBe(0)
  })

  it('跳得低、没有二段跳；空中 J 坠山，落地震开一片', () => {
    const w = stone([['shroom', 150]])
    const events = tap(w, 'jump')
    let top = 0
    for (let i = 0; i < 16; i++) {
      events.push(...run(w, 1, frame(i === 10 ? ['jump'] : [], ['jump'])))
      top = Math.min(top, w.player.y)
    }
    expect(events.filter((e) => e.type === 'jump')).toHaveLength(1)
    expect(-top).toBeLessThan(w.tuning.jump.height)
    events.push(...tap(w, 'attack'), ...run(w, 40))
    expect(has(events, 'stomp')).toBe(true)
    expect(w.player.grounded).toBe(true)
    expect(w.enemies[0].hp).toBeLessThan(w.enemies[0].maxHp)
  })

  it('走得比石猴慢；闪身和别的技能用不了，会给提示', () => {
    const w = stone()
    run(w, 40, frame([], ['right']))
    expect(w.player.vx).toBeCloseTo(brute.walk, 1)
    expect(brute.walk).toBeLessThan(w.tuning.move.walkSpeed)
    expect(tap(w, 'dodge')).toContainEqual({ type: 'formDeny', reason: 'dodge' })
    expect(tap(w, 'whirl')).toContainEqual({ type: 'formDeny', reason: 'skill' })
    expect(w.player.dodge).toBe(0)
    expect(w.player.move).toBeNull()
  })

  it('石拳破得开蓑衣鹭的架势；变身期间不攒怒气', () => {
    const w = stone([['heron', 90]], true)
    w.form!.veil = 0
    run(w, 40)
    Object.assign(w.enemies[0], { x: w.player.x + 80, facing: -1, act: null, state: 'idle' })
    w.hero.fury = 0
    expect(has([...tap(w, 'attack'), ...run(w, 14)], 'hit')).toBe(true)
    expect(w.hero.fury).toBe(0)
  })
})

describe('与别处的配合', () => {
  it('无底洞里带着变身下到下一层，挑机缘和跳洞时不计时', () => {
    const w = new World(undefined, undefined, [])
    w.startDive(1, 5)
    w.dive!.picks = 0
    run(w, 100)
    w.hero.fury = 100
    tap(w, 'shift')
    run(w, 40)
    for (let i = 0; i < 900 && w.dive!.phase !== 'pick'; i++) {
      for (const e of w.enemies) Object.assign(e, { state: 'dead', deadTimer: 0 })
      w.form!.left = Math.max(w.form!.left, 300)
      run(w, 1)
    }
    w.takeBreath()
    const { left, hp } = w.form!
    w.sink()
    run(w, 60)
    expect(w.dive!.floor.depth).toBe(2)
    expect(w.form).toMatchObject({ left, hp })
  })
})

describe('强度', () => {
  /** 冲上去一套三连，隔一阵蛮冲一次 */
  const rage: Bot = (w, t) => {
    const e = w.enemies.filter((n) => n.state !== 'dead').sort((a, b) => Math.abs(a.x - w.player.x) - Math.abs(b.x - w.player.x))[0]
    if (!e) return frame()
    const gap = e.x - w.player.x
    const dir = gap > 0 ? 'right' : 'left'
    if (w.form && t % 5 === 0 && Math.abs(gap) > 160 && w.form.art === 0) return frame(['launcher'], ['launcher', dir])
    if (t % 5 === 0 && Math.abs(gap) < 130) return frame(['attack'], ['attack', dir])
    return frame([], Math.abs(gap) > 80 ? [dir] : [])
  }
  const fight = (form: boolean, offset: number) => {
    const kinds: EnemyKind[] = ['shroom', 'jar', 'vine', 'shroom', 'brute']
    const w = new World(undefined, undefined, kinds.map((kind, i) => ({ kind, x: 1080 + offset + i * 70 })))
    // 体力给足，不然提前打光了比不出快慢
    for (const e of w.enemies) e.hp = e.maxHp = 9000
    if (form) tap(w, 'shift')
    let lost = 0
    let done = 0
    let t = 0
    for (; t < brute.frames && w.player.dead === 0; t++) {
      w.step((form ? rage : skilled(careful))(w, t))
      for (const e of w.events) {
        if (e.type === 'hit') done += e.damage
        if (e.type === 'playerHit') lost += e.damage
      }
    }
    return { done, lost }
  }
  const mean = (form: boolean, pick: (r: ReturnType<typeof fight>) => number) => [0, 13, 26, 39, 52, 65].reduce((sum, o) => sum + pick(fight(form, o)), 0) / 6

  it('同样一段时间里，变身打得更狠，本体也更安全，但不至于碾压', () => {
    const [stoneDone, heroDone] = [mean(true, (r) => r.done), mean(false, (r) => r.done)]
    if (process.env.BALANCE) console.table({ 变身: { 输出: stoneDone, 本体掉血: mean(true, (r) => r.lost) }, 石猴: { 输出: heroDone, 本体掉血: mean(false, (r) => r.lost) } })
    expect(stoneDone).toBeGreaterThan(heroDone * 1.15)
    expect(stoneDone).toBeLessThan(heroDone * 3.2)
    expect(mean(true, (r) => r.lost)).toBeLessThanOrEqual(mean(false, (r) => r.lost))
  })
})
