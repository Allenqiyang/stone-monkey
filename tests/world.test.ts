import { describe, expect, it } from 'vitest'
import { FixedClock, TICK_MS } from '../src/core/clock'
import type { Button, InputFrame } from '../src/core/input'
import { totalFrames } from '../src/core/moves'
import { placeBox, World, type GameEvent } from '../src/core/world'

/** 只放一个木桩，招式测试不受其他小怪干扰 */
const solo = () => new World(undefined, undefined, [{ kind: 'dummy', x: 1010 }])

const frame = (pressed: Button[] = [], held: Button[] = pressed): InputFrame => ({ pressed, held: new Set(held) })

function run(w: World, n: number, input: InputFrame = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

/** 推进直到条件成立，超过上限则判定失败 */
function until(w: World, cond: () => boolean, input: InputFrame = frame(), max = 300) {
  const events: GameEvent[] = []
  for (let i = 0; i < max; i++) {
    if (cond()) return events
    w.step(input)
    events.push(...w.events)
  }
  throw new Error('条件在限定帧数内没有成立')
}

/** 没有任何小怪的空场地 */
const alone = () => new World(undefined, undefined, [])

describe('跳跃', () => {
  it('按住跳跃时，到顶高度和帧数与参数一致', () => {
    const w = alone()
    w.step(frame(['jump']))
    let top = w.player.y
    let n = 1
    while (w.player.vy < -1e-9) {
      w.step(frame([], ['jump']))
      top = Math.min(top, w.player.y)
      n++
    }
    expect(-top).toBeCloseTo(w.tuning.jump.height, 5)
    expect(n).toBe(w.tuning.jump.apexFrames)
  })

  it('点按比长按跳得低', () => {
    const w = alone()
    w.step(frame(['jump']))
    let top = 0
    until(w, () => ((top = Math.min(top, w.player.y)), w.player.grounded))
    expect(-top).toBeGreaterThan(20)
    expect(-top).toBeLessThan(w.tuning.jump.height * 0.6)
  })

  it('只能二段跳一次，落地后恢复', () => {
    const w = alone()
    const jumps = [
      ...run(w, 1, frame(['jump'])), ...run(w, 12),
      ...run(w, 1, frame(['jump'])), ...run(w, 12),
      ...run(w, 1, frame(['jump'])),
    ].filter((e) => e.type === 'jump')
    expect(jumps).toHaveLength(2)
    until(w, () => w.player.grounded)
    expect(w.player.airJumpsLeft).toBe(w.tuning.jump.airJumps)
  })

  it('落地前提前按跳，落地瞬间自动起跳', () => {
    const w = alone()
    w.tuning.jump.airJumps = 0
    w.player.airJumpsLeft = 0
    w.step(frame(['jump']))
    until(w, () => w.player.vy > 0 && w.player.y > -30)
    w.step(frame(['jump']))
    const events = until(w, () => w.player.vy < 0)
    expect(events.some((e) => e.type === 'land')).toBe(true)
    expect(events.some((e) => e.type === 'jump')).toBe(true)
  })
})

describe('移动', () => {
  it('双击方向键奔跑，单次按住是行走', () => {
    const w = alone()
    run(w, 1, frame(['right']))
    run(w, 20, frame([], ['right']))
    expect(w.player.vx).toBeCloseTo(w.tuning.move.walkSpeed)
    run(w, 30)
    run(w, 1, frame(['right']))
    run(w, 4)
    run(w, 1, frame(['right']))
    run(w, 20, frame([], ['right']))
    expect(w.player.vx).toBeCloseTo(w.tuning.move.runSpeed)
  })
})

describe('连招', () => {
  it('连点攻击打出完整五段，每段都能命中木桩', () => {
    const w = solo()
    w.player.x = w.enemies[0].x - 70
    const events: GameEvent[] = []
    for (let i = 0; i < 170; i++) events.push(...run(w, 1, frame(i % 6 === 0 && i < 100 ? ['attack'] : [])))
    const hits = events.filter((e) => e.type === 'hit')
    expect([...new Set(hits.map((e) => e.move))]).toEqual(['light1', 'light2', 'light3', 'light4', 'light5'])
    // 单段 1 + 1，回身扫 2，连环戳 3，收尾 1
    expect(hits).toHaveLength(8)
  })

  it('五段全中，如意砸落下时小怪还在身前', () => {
    for (const kind of ['tadpole', 'shroom', 'rat', 'jar', 'vine', 'lotus', 'guard', 'copycat'] as const) {
      for (const side of [1, -1] as const) for (const start of [45, 70, 110]) {
        const w = new World(undefined, undefined, [{ kind, x: 1500 }])
        const [e] = w.enemies
        // 只看走位：打不死，也还不了手
        e.hp = e.maxHp = 1e9
        w.aggro = false
        w.player.x = e.x - start * side
        w.player.facing = side
        const hits: string[] = []
        for (let i = 0; i < 200 && !hits.includes('light5'); i++) {
          for (const ev of run(w, 1, frame(i % 5 ? [] : ['attack']))) if (ev.type === 'hit') hits.push(ev.move)
        }
        expect(hits, `${kind} 从 ${start} 起手`).toHaveLength(8)
        expect((e.x - w.player.x) * side, `${kind} 从 ${start} 起手`).toBeGreaterThan(0)
      }
    }
  })

  it('打不退的霸体怪，如意砸也不会一步穿到它身后；没人挡着就照常冲出去', () => {
    const smash = (w: World) => {
      const from = w.player.x
      Object.assign(w.player, { move: 'light5', moveFrame: 1 })
      until(w, () => w.player.moveFrame > w.moves.light5.startup)
      return w.player.x - from
    }
    expect(smash(alone())).toBeGreaterThan(35)
    const w = new World(undefined, undefined, [{ kind: 'brute', x: 1500 }])
    w.aggro = false
    w.player.x = 1500 - 75
    expect(smash(w)).toBeLessThan(10)
    // 踩在头顶够不着的不挡路
    const high = new World(undefined, undefined, [{ kind: 'dummy', x: 1500 }])
    high.player.x = 1500 - 75
    Object.assign(high.enemies[0], { y: -400, vy: 0, grounded: false })
    expect(smash(high)).toBeGreaterThan(35)
  })

  it('后摇里提前输入，会在取消帧准时接上下一招', () => {
    const w = alone()
    w.step(frame(['attack']))
    until(w, () => w.player.moveFrame === 4)
    w.step(frame(['attack']))
    until(w, () => w.player.move === 'light2')
    // 第一招从第 1 帧开始，在 cancelFrom 帧被替换
    expect(w.frame).toBe(w.moves.light1.cancelFrom)
  })

  it('过早的输入会过期，不会凭空出招', () => {
    const w = alone()
    w.moves.light1.cancelFrom = 18
    w.step(frame(['attack']))
    w.step(frame(['attack']))
    const swings = run(w, 60).filter((e) => e.type === 'swing')
    expect(swings).toHaveLength(0)
  })

  it('空挥时整招帧数等于前摇 + 判定 + 后摇', () => {
    const w = alone()
    w.step(frame(['attack']))
    let n = 0
    while (w.player.move) {
      w.step(frame())
      n++
    }
    expect(n).toBe(totalFrames(w.moves.light1))
  })
})

describe('突刺', () => {
  /** 双击右方向跑起来，再按普攻 */
  const rush = (w: World) => {
    run(w, 1, frame(['right']))
    run(w, 3)
    run(w, 1, frame(['right']))
    run(w, 20, frame([], ['right']))
    expect(w.player.running).toBe(true)
    return run(w, 1, frame(['attack'], ['attack', 'right']))
  }

  it('奔跑中按普攻是突刺，站着和走着仍是普通第一棍', () => {
    const w = alone()
    rush(w)
    expect(w.player.move).toBe('thrust')
    const walk = alone()
    run(walk, 1, frame(['right']))
    run(walk, 20, frame([], ['right']))
    run(walk, 1, frame(['attack'], ['attack', 'right']))
    expect(walk.player.move).toBe('light1')
  })

  it('先猛地前冲，再越滑越慢，最后停住，松不松方向键都一样', () => {
    for (const held of [[], ['right'], ['left']] as Button[][]) {
      const w = alone()
      rush(w)
      const from = w.player.x
      const speeds: number[] = []
      while (w.player.move === 'thrust') {
        run(w, 1, frame([], held))
        if (w.player.move === 'thrust') speeds.push(w.player.vx)
      }
      const peak = Math.max(...speeds)
      expect(peak).toBeGreaterThan(w.tuning.move.runSpeed * 1.6)
      const after = speeds.slice(speeds.indexOf(peak))
      for (let i = 1; i < after.length; i++) expect(after[i]).toBeLessThan(after[i - 1])
      expect(after.at(-1)).toBeLessThan(1)
      expect(w.player.x - from).toBeGreaterThan(100)
      expect(w.player.x - from).toBeLessThan(190)
      expect(w.player.running).toBe(false)
    }
  })

  it('一路贯穿，每个敌人只挨一下，都被顶出去', () => {
    const w = new World(undefined, undefined, [{ kind: 'shroom', x: 1130 }, { kind: 'shroom', x: 1180 }, { kind: 'shroom', x: 1230 }])
    w.aggro = false
    const events = [...rush(w), ...run(w, 60)]
    const hits = events.filter((e) => e.type === 'hit')
    expect(hits.map((e) => e.enemy).sort()).toEqual(w.enemies.map((e) => e.id).sort())
    w.enemies.forEach((e, i) => expect(e.x).toBeGreaterThan([1130, 1180, 1230][i] + 60))
    expect(events.filter((e) => e.type === 'thrust')).toHaveLength(1)
  })

  it('打中后能接撩月，也能直接接技能', () => {
    const follow = (button: Button) => {
      const w = new World(undefined, undefined, [{ kind: 'dummy', x: 1150 }])
      rush(w)
      until(w, () => w.player.hasHit)
      until(w, () => w.player.move !== 'thrust', frame([button], [button, 'right']))
      return w.player.move
    }
    expect(follow('attack')).toBe('light2')
    expect(follow('launcher')).toBe('launcher')
  })

  it('双脚被缠住时冲不出去；在空中按还是空中招', () => {
    const w = alone()
    w.player.running = true
    w.player.rooted = 60
    run(w, 1, frame(['attack'], ['attack', 'right']))
    expect(w.player.move).toBe('light1')
    const air = alone()
    run(air, 1, frame(['right']))
    run(air, 1, frame(['right']))
    run(air, 6, frame(['jump'], ['jump', 'right']))
    run(air, 1, frame(['attack'], ['attack', 'right']))
    expect(air.player.move).toBe('air1')
  })
})

describe('命中', () => {
  it('判定只在 active 帧出现，同一招只命中一次', () => {
    const w = solo()
    w.player.x = w.enemies[0].x - 60
    const events = run(w, 1, frame(['attack']))
    expect(w.playerHitbox).toBeNull()
    events.push(...run(w, 60))
    expect(events.filter((e) => e.type === 'hit')).toHaveLength(1)
  })

  it('命中停顿让双方同时定格，且不消耗输入缓冲', () => {
    const w = solo()
    w.player.x = w.enemies[0].x - 60
    w.moves.light1.hitstop = 30
    w.step(frame(['attack']))
    until(w, () => w.player.hitstop > 0)
    const before = { p: w.player.x, d: w.enemies[0].x, f: w.player.moveFrame }
    w.step(frame(['attack']))
    run(w, 28)
    expect({ p: w.player.x, d: w.enemies[0].x, f: w.player.moveFrame }).toEqual(before)
    until(w, () => w.player.move === 'light2', frame(), 20)
  })

  it('挑飞后可以跳跃取消，并在空中追击', () => {
    const w = solo()
    w.player.x = w.enemies[0].x - 50
    w.step(frame(['launcher']))
    until(w, () => w.player.hasHit)
    w.step(frame(['jump']))
    until(w, () => !w.player.grounded, frame([], ['jump']), 30)
    expect(w.enemies[0].grounded).toBe(false)
    const events: GameEvent[] = []
    for (let i = 0; i < 100; i++) events.push(...run(w, 1, frame(i > 8 && i % 7 === 0 ? ['attack'] : [], ['jump', 'right'])))
    const hits = events.filter((e) => e.type === 'hit').map((e) => e.move)
    expect(hits).toContain('air1')
    expect(hits).toContain('air2')
    expect(hits).toContain('air3')
  })

  it('下砸落地立刻结束判定，并把浮空目标砸向地面', () => {
    const w = solo()
    w.player.x = w.enemies[0].x
    w.player.y = -180
    w.player.grounded = false
    w.enemies[0].y = -120
    w.enemies[0].grounded = false
    w.enemies[0].state = 'stun'
    w.step(frame(['attack'], ['attack', 'down']))
    until(w, () => w.player.hasHit)
    expect(w.enemies[0].vy).toBeGreaterThan(8)
    const events = until(w, () => w.player.grounded)
    expect(events.some((e) => e.type === 'slamLand')).toBe(true)
    w.step(frame())
    expect(w.playerHitbox).toBeNull()
  })

  it('木桩最终会起身，连击数随后清零', () => {
    const w = solo()
    w.player.x = w.enemies[0].x - 60
    w.step(frame(['launcher']))
    until(w, () => w.enemies[0].state === 'stun')
    until(w, () => w.enemies[0].state === 'idle', frame(), 400)
    until(w, () => w.combo.hits === 0, frame(), 100)
    expect(w.enemies[0].y).toBe(0)
  })

  it('朝左时判定框左右镜像', () => {
    const box = { x: 10, y: -50, w: 80, h: 30 }
    expect(placeBox(box, 100, 0, 1)).toEqual({ x: 110, y: -50, w: 80, h: 30 })
    expect(placeBox(box, 100, 0, -1)).toEqual({ x: 10, y: -50, w: 80, h: 30 })
  })
})

describe('固定步长时钟', () => {
  it.each([30, 60, 75, 120, 144, 240])('%i Hz 屏幕上逻辑都是每秒 60 帧', (hz) => {
    const clock = new FixedClock()
    let ticks = 0
    for (let i = 0; i < hz * 10; i++) ticks += clock.advance(1000 / hz)
    expect(Math.abs(ticks - 600)).toBeLessThanOrEqual(1)
  })

  it('60Hz 屏幕有抖动时仍然一帧对一帧，且不增加延迟', () => {
    const clock = new FixedClock()
    for (let i = 0; i < 120; i++) {
      expect(clock.advance(TICK_MS + (i % 2 ? 2.5 : -2.5) * (i > 20 ? 1 : 0))).toBe(1)
      expect(clock.alpha).toBe(1)
    }
  })

  it('切后台回来不会快进', () => {
    expect(new FixedClock().advance(60_000)).toBeLessThanOrEqual(Math.ceil(100 / TICK_MS))
  })
})
