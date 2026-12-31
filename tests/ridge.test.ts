import { describe, expect, it } from 'vitest'
import { floorAt } from '../src/core/abyss'
import { attackPhase, interrupt } from '../src/core/ai'
import { attacks, BELLOW_REACH, FOLD_NEAR, HAWK_HEIGHT, SKIM_GAP, SKIM_LOCK, SKIM_SPAN, STOOP_HALF, STOOP_LOCK, type AttackId } from '../src/core/attacks'
import { BRACE_FRAMES, STAKE_GAP, STAKE_HALF, STAKES } from '../src/core/bamboo'
import { applyHit } from '../src/core/combat'
import { enemyDefs, type Enemy, type EnemyKind, type Spawn } from '../src/core/enemies'
import { CRY_FRAMES, handOf, STRING_SAFE, stringOf, TWINE_FRAMES } from '../src/core/flyer'
import { crossing, type Facing } from '../src/core/geometry'
import type { Button } from '../src/core/input'
import { cloudTerrace, dojo, lanternMural, sunkenFerry, type StageDef } from '../src/core/stage'
import { skimAt } from '../src/core/swallow'
import { BELLOW_GUST, LOOSE_DAZE, LOOSE_FRAMES } from '../src/core/weasel'
import { blowing, DRIFT, GUST_BLOW, GUST_WARN, LEND_DAMAGE, raiseGust, VENT_HALF, VENT_HEIGHT, VENT_RISE, VENT_SINK, ventAt } from '../src/core/wind'
import { World, type GameEvent, type Shot } from '../src/core/world'
import { frame } from './bots'

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

function until(w: World, cond: () => boolean, max = 600, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < max; i++) {
    if (cond()) return events
    w.step(input)
    events.push(...w.events)
  }
  throw new Error('条件在限定帧数内没有成立')
}

const count = (events: GameEvent[], type: GameEvent['type']) => events.filter((e) => e.type === type).length

/** 石猴站在 1000 面朝右，妖怪都不会自己出手 */
function yard(spawns: Spawn[] = [], over: Partial<StageDef> = {}) {
  const w = new World(undefined, undefined, spawns)
  Object.assign(w.stage, { vents: undefined, steles: [], ...over })
  w.player.x = 1000
  for (const e of w.enemies) Object.assign(e, { cooldown: 9999, alert: true, facing: e.x >= 1000 ? -1 : 1 })
  return w
}

/** 已经吹起来的一阵风 */
const blow = (w: World, dir: Facing) => {
  raiseGust(w, dir)
  w.wind!.age = GUST_WARN + 1
}

/** 打飞在半空 */
const fling = (e: Enemy, vy = -15, vx = 0) => Object.assign(e, { state: 'stun', stun: 60, grounded: false, vx, vy, lent: false })

const shot = (over: Partial<Shot>): Shot => ({ id: 900, owner: 0, act: 'orb', x: 1400, y: -400, vx: 0, vy: 0, lob: false, wave: false, reflected: false, power: 1, age: 0, ...over })

/** 只有一段、按设定刮风的场地 */
const gusty = (gust: number | undefined, over: Partial<StageDef> = {}): StageDef => ({
  ...dojo, width: 1400, start: 700, steles: [], vents: undefined, spawns: [], ...over,
  sections: [{ title: '', tip: '', left: 0, right: 1400, gust, waves: [[{ kind: 'dummy', x: 1200 }]] }],
})

describe('阵风', () => {
  it('先预告再吹，吹完就停；预告的时候谁也不动', () => {
    const w = yard([{ kind: 'dummy', x: 1300 }])
    raiseGust(w, 1)
    const [e] = w.enemies
    fling(e, -20)
    run(w, 20)
    expect(blowing(w)).toBe(0)
    expect(e.x).toBe(1300)
    const events = until(w, () => blowing(w) === 1, GUST_WARN)
    expect(count(events, 'gustBlow')).toBe(1)
    run(w, GUST_BLOW)
    expect(w.wind).toBeNull()
  })

  it('站在地上的谁也吹不动：石猴和每一种妖怪，一帧都不动', () => {
    for (const dir of [1, -1] as const) {
      for (const kind of Object.keys(enemyDefs) as EnemyKind[]) {
        if (enemyDefs[kind].hover) continue
        const w = yard([{ kind, x: 1400 }])
        w.aggro = false
        w.player.x = 1000
        // 不进攻的妖怪会慢慢走回老家，先让它在家里
        const [e] = w.enemies
        blow(w, dir)
        for (let i = 0; i < GUST_BLOW; i++) {
          w.step(frame())
          expect(w.player.x, kind).toBe(1000)
          expect(e.x, kind).toBe(1400)
        }
      }
    }
  })

  it('走着、挨了打的石猴只要脚还在地上，也不受影响', () => {
    const walk = (windy: boolean) => {
      const w = yard()
      if (windy) blow(w, -1)
      run(w, 40, frame([], ['right']))
      return w.player.x
    }
    expect(walk(true)).toBe(walk(false))
  })

  it('跳起来的石猴顺着风漂，一次普通跳漂七十上下，两边一样远', () => {
    for (const dir of [1, -1] as const) {
      const w = yard()
      blow(w, dir)
      run(w, 1, frame(['jump']))
      until(w, () => w.player.grounded, 90, frame([], ['jump']))
      const drift = (w.player.x - 1000) * dir
      expect(drift).toBeGreaterThan(64)
      expect(drift).toBeLessThan(82)
    }
  })

  it('闪身、筋斗云、下砸自己稳得住', () => {
    const fly = (windy: boolean, tap: Button[], hold: Button[], n: number) => {
      const w = yard()
      w.freeCast = true
      Object.assign(w.hero.ranks, { cloud: 1 })
      run(w, 1, frame(['jump']))
      run(w, 16, frame([], ['jump']))
      const from = w.player.x
      if (windy) blow(w, -1)
      run(w, 1, frame(tap, hold))
      run(w, n)
      return w.player.x - from
    }
    // 按下的那一帧风已经停不下来，之后一步都不能偏
    for (const [tap, hold, n] of [[['dodge'], ['dodge'], 17], [['cloud'], ['cloud'], 10], [['attack'], ['attack', 'down'], 8]] as [Button[], Button[], number][]) {
      expect(Math.abs(fly(true, tap, hold, n) - fly(false, tap, hold, n)), tap[0]).toBeLessThanOrEqual(DRIFT.hero)
    }
  })

  it('被打飞的妖怪漂得多远看体重：轻的最远，重的最近；Boss 不动', () => {
    const drift = (kind: EnemyKind) => {
      const w = yard([{ kind, x: 1400 }])
      const [e] = w.enemies
      blow(w, 1)
      fling(e)
      for (let i = 0; i < 60; i++) w.step(frame())
      return e.x - 1400
    }
    const [light, medium, heavy] = [drift('swallow'), drift('dummy'), drift('catfish')]
    expect(light).toBeGreaterThan(medium)
    expect(medium).toBeGreaterThan(heavy)
    expect(medium).toBeGreaterThan(120)
    expect(medium).toBeLessThan(170)
    expect(heavy).toBeGreaterThan(60)
    expect(drift('bell')).toBe(0)
  })

  it('平时悬着的漂得慢些；定住的不动', () => {
    const w = yard([{ kind: 'puffer', x: 1400 }, { kind: 'dummy', x: 1700 }])
    w.aggro = false
    const [puffer, held] = w.enemies
    puffer.home = 1400
    fling(held)
    held.bound = 60
    blow(w, 1)
    w.step(frame())
    expect(puffer.x - 1400).toBeCloseTo(DRIFT.hover / enemyDefs.puffer.weight, 5)
    run(w, 30)
    expect(held.x).toBe(1700)
  })

  it('妖怪射来的东西顺风快、逆风慢；钟浪和已经打回去的照旧', () => {
    const w = yard()
    w.shots = [shot({ id: 1, vx: 4 }), shot({ id: 2, vx: -4 }), shot({ id: 3, vx: 4, reflected: true }), shot({ id: 4, y: -16, vx: 4, wave: true })]
    blow(w, 1)
    run(w, 10)
    const vx = (id: number) => w.shots.find((s) => s.id === id)!.vx
    expect(vx(1)).toBeCloseTo(4 + 10 * DRIFT.shot, 5)
    expect(vx(2)).toBeCloseTo(-4 + 10 * DRIFT.shot, 5)
    expect(vx(3)).toBe(4)
    expect(vx(4)).toBe(4)
  })

  it('段落写了 gust 才刮，按间隔来，方向不连着三次一样；只提点一回', () => {
    const quiet = new World(undefined, undefined, [])
    quiet.enterStage(gusty(undefined))
    expect(count(run(quiet, 1500), 'gust')).toBe(0)

    const w = new World(undefined, undefined, [])
    w.enterStage(gusty(300))
    const gusts = run(w, 300 * 40).filter((e) => e.type === 'gust')
    expect(gusts.length).toBeGreaterThanOrEqual(38)
    expect(gusts.filter((e) => e.first)).toHaveLength(1)
    const dirs = gusts.map((e) => e.dir)
    expect(new Set(dirs).size).toBe(2)
    for (let i = 2; i < dirs.length; i++) expect(dirs[i] === dirs[i - 1] && dirs[i] === dirs[i - 2]).toBe(false)
  })

  it('子弹时间里，风也跟着慢下来', () => {
    const w = yard()
    raiseGust(w, 1)
    w.slow = 30
    run(w, 30)
    expect(w.wind!.age).toBe(10)
  })
})

describe('借风', () => {
  const pair = (kind: EnemyKind, over: Partial<StageDef> = {}) => {
    const w = yard([{ kind: 'dummy', x: 1400 }, { kind, x: 1490 }], over)
    blow(w, 1)
    fling(w.enemies[0], -9)
    return w
  }
  const lentHits = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'hit' ? [e] : []))

  it('半空的妖怪被风送去撞上同伙：两边都受伤，被撞的也掀起来，撞人的接着漂', () => {
    const w = pair('shroom')
    const [a, b] = w.enemies
    const events = until(w, () => a.lent, 60)
    expect(count(events, 'lend')).toBe(1)
    expect(lentHits(events).map((h) => h.enemy).sort()).toEqual([a.id, b.id].sort())
    for (const h of lentHits(events)) expect(h).toMatchObject({ damage: LEND_DAMAGE, foe: false })
    expect(b).toMatchObject({ grounded: false, state: 'stun' })
    expect(b.vy).toBeLessThan(-5)
    const { x } = a
    run(w, 10)
    expect(a.x).toBeGreaterThan(x + 8)
  })

  it('每次浮空只撞一回，落了地下一次才能再撞', () => {
    const w = yard([{ kind: 'dummy', x: 1400 }, { kind: 'dummy', x: 1480 }, { kind: 'dummy', x: 1560 }])
    blow(w, 1)
    const [a] = w.enemies
    fling(a, -12)
    const first = until(w, () => a.grounded, 120)
    expect(first.filter((e) => e.type === 'lend').length).toBeGreaterThan(0)
    // 由 a 撞出来的只有一回：a 自己只挨了一下
    expect(lentHits(first).filter((h) => h.enemy === a.id)).toHaveLength(1)
    expect(a.lent).toBe(false)
  })

  it('没有风就撞不出来；一起被挑飞的两只也不互相撞', () => {
    const still = pair('shroom')
    still.wind = null
    still.enemies[1].x = 1410
    expect(count(run(still, 40), 'lend')).toBe(0)

    const both = pair('shroom')
    both.enemies[1].x = 1410
    fling(both.enemies[1], -9)
    expect(count(run(both, 12), 'lend')).toBe(0)
  })

  it('Boss 只掉血，不会被掀；蓑衣鹭架不住', () => {
    const w = pair('bell')
    const [a, boss] = w.enemies
    until(w, () => a.lent, 60)
    expect(boss.hp).toBe(enemyDefs.bell.hp - LEND_DAMAGE)
    expect(boss).toMatchObject({ grounded: true, state: 'idle', vx: 0 })

    const h = pair('heron')
    expect(count(until(h, () => h.enemies[0].lent, 60), 'block')).toBe(0)
    expect(h.enemies[1].hp).toBeLessThan(enemyDefs.heron.hp)
  })

  it('体力翻了几倍的关里，伤害跟着补一截；石猴的伤害加成也算', () => {
    const lent = (hp: number, attack: number) => {
      const w = pair('shroom', { power: { hp, damage: 1 } })
      w.stats = { ...w.stats, attack }
      return lentHits(until(w, () => w.enemies[0].lent, 60))[0].damage
    }
    expect(lent(9, 0)).toBe(LEND_DAMAGE * 3)
    expect(lent(1, 0.5)).toBe(LEND_DAMAGE * 1.5)
  })
})

describe('上升气流', () => {
  const vented = (spawns: Spawn[] = []) => yard(spawns, { vents: [{ x: 1000, w: VENT_HALF * 2 }] })

  it('按住跳乘着风往上，一秒左右到顶，比两段跳还高；松手就落', () => {
    const w = vented()
    run(w, 1, frame(['jump']))
    let t = 1
    for (; w.player.y > -VENT_HEIGHT && t < 200; t++) w.step(frame([], ['jump']))
    expect(t).toBeGreaterThan(35)
    expect(t).toBeLessThan(60)
    expect(w.player.vy).toBeGreaterThanOrEqual(-VENT_RISE)
    // 到顶之后悬着，不会一直往天上飞
    run(w, 120, frame([], ['jump']))
    expect(w.player.y).toBeLessThan(-VENT_HEIGHT + 60)
    expect(w.player.y).toBeGreaterThan(-VENT_HEIGHT - 60)
    until(w, () => w.player.grounded, 90)
  })

  it('不按跳就不会被带走：站着不动，掉进来也照常落地', () => {
    const w = vented()
    run(w, 60)
    expect(w.player).toMatchObject({ y: 0, grounded: true })
    // 一直按着跳却没起跳，脚还在地上
    run(w, 30, frame([], ['jump']))
    expect(w.player).toMatchObject({ y: 0, grounded: true })

    const fall = (inside: boolean) => {
      const v = vented()
      Object.assign(v.player, { x: inside ? 1000 : 1300, y: -300, grounded: false })
      let n = 0
      while (!v.player.grounded) {
        v.step(frame())
        n++
      }
      return n
    }
    expect(fall(true)).toBe(fall(false))
  })

  it('进到气流里，二段跳就补回来', () => {
    const w = vented()
    Object.assign(w.player, { x: 1000 - VENT_HALF - 30, y: -200, grounded: false, airJumpsLeft: 0 })
    until(w, () => !!ventAt(w, w.player.x, w.player.y), 40, frame([], ['right']))
    expect(w.player.airJumpsLeft).toBe(w.airJumps)
  })

  it('下砸穿过去不受影响', () => {
    const slam = (x: number) => {
      const w = vented()
      Object.assign(w.player, { x, y: -280, grounded: false })
      run(w, 1, frame(['attack'], ['attack', 'down', 'jump']))
      let n = 0
      while (!w.player.grounded) {
        w.step(frame([], ['jump']))
        n++
      }
      return n
    }
    expect(slam(1000)).toBe(slam(1300))
  })

  it('被打飞的妖怪在里面落得慢，滞空多出六成以上；被赶月砸下来的照样往下掉', () => {
    const hang = (x: number, plunge = false) => {
      const w = vented([{ kind: 'dummy', x }])
      const [e] = w.enemies
      fling(e, plunge ? 12 : -15)
      if (plunge) Object.assign(e, { y: -200, plunge })
      // 只算到头一回着地，弹起来的不算
      for (let n = 1; ; n++) {
        w.step(frame())
        if (w.events.some((o) => o.type === 'enemyLand')) return n
        if (!plunge && e.vy > 0 && x === 1000) expect(e.vy).toBeLessThanOrEqual(VENT_SINK)
      }
    }
    expect(hang(1000)).toBeGreaterThan(hang(1400) * 1.6)
    expect(hang(1000, true)).toBe(hang(1400, true))
  })

  it('头一次走近提点一句，一趟只说一次', () => {
    const w = vented()
    w.player.x = 600
    expect(count(run(w, 20), 'ventNear')).toBe(0)
    w.player.x = 900
    expect(count(run(w, 20), 'ventNear')).toBe(1)
    w.player.x = 600
    run(w, 5)
    w.player.x = 900
    expect(count(run(w, 20), 'ventNear')).toBe(0)
  })
})

describe('沙燕', () => {
  const use = (e: Enemy, act: AttackId, windup = 30) => Object.assign(e, { act, actFrame: 0, windup, struck: false, aimX: 1000, span: null, facing: e.x > 1000 ? -1 : 1 })
  const bird = (gap = 200) => {
    const w = yard([{ kind: 'swallow', x: 1000 + gap }])
    use(w.enemies[0], 'skim')
    return { w, e: w.enemies[0] }
  }

  it('平时悬在高处；掠下来最低贴着脚面，再从另一边飞回高处', () => {
    const { w, e } = bird()
    expect(e.y).toBe(-150)
    run(w, 30)
    w.immortal = true
    let low = -999
    let at = 0
    until(w, () => {
      if (e.y > low) [low, at] = [e.y, e.x]
      return attackPhase(e)?.phase === 'recovery'
    }, 80)
    expect(low).toBeGreaterThan(-14)
    expect(Math.abs(at - 1000)).toBeLessThan(16)
    expect(e.x).toBeLessThan(1000 - SKIM_SPAN + 20)
    expect(e.y).toBeLessThan(-130)
  })

  it('最低处盯着脚下，快出手时锁死；画出来的弯弧就是飞的路', () => {
    const { w, e } = bird()
    run(w, 30 - SKIM_LOCK - 1, frame([], ['left']))
    expect(e.aimX).toBeCloseTo(w.player.x, 5)
    const locked = until(w, () => e.actFrame === 30 - SKIM_LOCK + 1, 5, frame([], ['left'])) && e.aimX
    run(w, SKIM_LOCK - 1, frame([], ['left']))
    expect(e.aimX).toBe(locked)
    w.player.x = 400
    run(w, 1)
    run(w, 10)
    expect({ x: e.x, y: e.y }).toEqual(skimAt(e, ((e.actFrame - e.windup) / e.span!.active) * 2 - 1))
  })

  it('站着不动会挨打，跳过去就没事', () => {
    const hurt = (jumpAt: number | null) => {
      const { w } = bird()
      let events: GameEvent[] = []
      for (let t = 0; t < 90; t++) {
        w.step(jumpAt !== null && t >= jumpAt ? frame(t === jumpAt ? ['jump'] : [], ['jump']) : frame())
        events = events.concat(w.events)
      }
      return count(events, 'playerHit')
    }
    expect(hurt(null)).toBe(1)
    expect(hurt(38)).toBe(0)
  })

  it('掠到跟前时一棍打下来：摔在地上，起身后飞回高处，歇一会儿再来', () => {
    const { w, e } = bird()
    let t = 0
    const events: GameEvent[] = []
    while (e.state === 'idle' && t < 90) {
      w.step(frame(t === 36 ? ['attack'] : [], t === 36 ? ['attack', 'right'] : []))
      events.push(...w.events)
      t++
    }
    expect(count(events, 'playerHit')).toBe(0)
    expect(e).toMatchObject({ act: null, state: 'stun' })
    until(w, () => e.state === 'down', 90)
    expect(e.y).toBe(0)
    until(w, () => e.state === 'idle', 120)
    e.cooldown = 0
    until(w, () => e.act === 'skim', 200)
    expect(e.y).toBeLessThan(-110)
  })

  it('顺风滑得快三成，逆风慢两成半', () => {
    const glide = (dir: Facing | 0) => {
      const { w, e } = bird()
      if (dir) blow(w, dir)
      until(w, () => attackPhase(e)?.phase === 'active', 60)
      return e.span!.active
    }
    // 从右边往左飞
    expect(glide(0)).toBe(attacks.skim.active)
    expect(glide(-1)).toBe(Math.round(attacks.skim.active / 1.3))
    expect(glide(1)).toBe(Math.round(attacks.skim.active / 0.75))
  })

  it('一群里依次起飞，前后隔开；同时最多两只', () => {
    const w = new World(undefined, undefined, [1200, 1260, 1320].map((x) => ({ kind: 'swallow', x })))
    w.player.x = 1000
    w.immortal = true
    const starts: number[] = []
    let most = 0
    for (let t = 0; t < 1500; t++) {
      w.step(frame())
      if (w.events.some((e) => e.type === 'windup')) starts.push(t)
      most = Math.max(most, w.enemies.filter((e) => e.act === 'skim').length)
    }
    expect(starts.length).toBeGreaterThan(12)
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(SKIM_GAP - 1)
    expect(most).toBe(2)
  })

  it('三只在场时，第三只守在另外两只的对面', () => {
    const w = yard([1200, 1240, 1280].map((x) => ({ kind: 'swallow', x })))
    run(w, 240)
    const sides = w.enemies.map((e) => Math.sign(e.x - 1000))
    expect(sides).toEqual([1, 1, -1])
  })

  it('石猴贴着场边时，从宽敞的那一边飞下来', () => {
    const w = new World(undefined, undefined, [{ kind: 'swallow', x: 60 }])
    w.player.x = 70
    w.immortal = true
    const [e] = w.enemies
    until(w, () => e.act === 'skim' && e.actFrame === e.windup, 600)
    expect(e.x).toBeGreaterThan(70 + 120)
    expect(e.facing).toBe(-1)
  })

  it('石猴站在台子上，弯弧就低到台面', () => {
    const w = yard([{ kind: 'swallow', x: 1200 }], { platforms: [{ x: 900, y: -112, w: 200 }] })
    Object.assign(w.player, { y: -112 })
    use(w.enemies[0], 'skim')
    run(w, 20)
    expect(w.enemies[0].arc!.low).toBe(-120)
  })
})

describe('风囊鼬', () => {
  const use = (e: Enemy, act: AttackId, windup = 20) => Object.assign(e, { act, actFrame: 0, windup, struck: false, span: null })
  /** 风囊鼬在 1000 右边 gap 远，面朝石猴，正要鼓风 */
  const blower = (gap = 200, extra: Spawn[] = []) => {
    const w = yard([{ kind: 'weasel', x: 1000 + gap }, ...extra])
    const [e] = w.enemies
    use(e, 'bellow')
    return { w, e }
  }
  /** 绕到背后给一棍 */
  const stab = (w: World, e: Enemy) => {
    w.player.x = e.x - e.facing * 50
    w.player.facing = e.facing
    return until(w, () => !!e.loose, 20, frame(['attack']))
  }

  it('朝身前吹，站在地上也推得动，空中推得更远；身后、太远、太高的吹不着', () => {
    const pushed = (gap: number, y = 0) => {
      const { w, e } = blower(gap)
      run(w, 20)
      if (y) Object.assign(w.player, { y, vy: 0, grounded: false })
      const { x } = w.player
      for (let i = 0; i < 6; i++) {
        if (y) Object.assign(w.player, { y, vy: 0 })
        w.step(frame())
      }
      expect(e.act).toBe('bellow')
      return x - w.player.x
    }
    expect(pushed(200)).toBeCloseTo(6 * 3.4, 5)
    expect(pushed(200, -60)).toBeCloseTo(6 * 5, 5)
    expect(pushed(BELLOW_REACH + 10)).toBe(0)
    expect(pushed(200, -180)).toBe(0)
    const { w } = blower(-200)
    w.enemies[0].facing = -1
    run(w, 30)
    expect(w.player.x).toBe(1000)
  })

  it('不掉血，跑起来顶得住；闪身和突刺不受影响', () => {
    const { w } = blower(330)
    w.player.running = true
    const { hp } = w.player
    run(w, 20, frame([], ['right']))
    const { x } = w.player
    run(w, 14, frame([], ['right']))
    expect(w.player.x).toBeGreaterThan(x + 40)
    expect(w.player.hp).toBe(hp)

    const slip = (windy: boolean) => {
      const { w: v, e } = blower(300)
      if (!windy) e.act = null
      run(v, 21)
      const from = v.player.x
      run(v, 1, frame(['dodge'], ['right']))
      run(v, 14)
      return v.player.x - from
    }
    expect(slip(true)).toBeCloseTo(slip(false), 5)
  })

  it('吹完在场上留一阵同方向的风，不用预告；同一时间只有一只在吹', () => {
    const { w } = blower()
    const events = until(w, () => w.wind !== null, 90)
    expect(events.find((e) => e.type === 'gust')).toMatchObject({ dir: -1, sudden: true })
    run(w, 2)
    expect(blowing(w)).toBe(-1)
    run(w, BELLOW_GUST)
    expect(w.wind).toBeNull()

    const two = new World(undefined, undefined, [1200, 1260].map((x) => ({ kind: 'weasel', x })))
    two.player.x = 1000
    two.immortal = true
    let blows = 0
    for (let t = 0; t < 1500; t++) {
      two.step(frame())
      const now = two.enemies.filter((e) => e.act === 'bellow').length
      expect(now).toBeLessThanOrEqual(1)
      blows += count(two.events, 'gustBlow')
    }
    expect(blows).toBeGreaterThan(3)
  })

  it('皮囊只能从背后打破：正面打它只是打断，歇着的时候从背后打也不破', () => {
    const front = blower(60)
    front.w.player.facing = 1
    const events = until(front.w, () => front.e.act === null, 30, frame(['attack']))
    expect(count(events, 'bagBurst')).toBe(0)
    expect(front.e).toMatchObject({ loose: null, state: 'stun' })

    const idle = blower(60)
    idle.e.act = null
    idle.w.player.x = 1110
    idle.w.player.facing = -1
    expect(count(run(idle.w, 12, frame(['attack'])), 'bagBurst')).toBe(0)

    const back = blower(60)
    expect(count(stab(back.w, back.e), 'bagBurst')).toBe(1)
    expect(back.e.hp).toBeLessThan(enemyDefs.weasel.hp)
  })

  it('破囊后乱窜，撞到的同伙各挨一下并掀起来，石猴没事；停下来晕好一阵', () => {
    const { w, e } = blower(200, [{ kind: 'dummy', x: 1080 }, { kind: 'dummy', x: 960 }, { kind: 'bell', x: 880 }])
    const events = stab(w, e)
    w.player.x = 1040
    const { hp } = w.player
    events.push(...until(w, () => !e.loose, LOOSE_FRAMES + 20))
    expect(w.player.hp).toBe(hp)
    expect(count(events, 'playerHit')).toBe(0)
    const hits = events.flatMap((n) => (n.type === 'hit' && n.move === 'air3' ? [n] : []))
    expect(hits.map((n) => n.kind).sort()).toEqual(['bell', 'dummy', 'dummy'])
    for (const n of hits) expect(n).toMatchObject({ damage: LEND_DAMAGE, foe: false })
    expect(w.enemies[3].grounded).toBe(true)
    expect(e.dizzy).toBe(LOOSE_DAZE)
    until(w, () => e.grounded, 60)
    expect(e.y).toBe(0)
    until(w, () => e.dizzy === 0, LOOSE_DAZE)
    e.cooldown = 0
    until(w, () => e.act === 'bellow' || e.act === 'nip', 400)
  })

  it('窜不出场子，也不会一去不回', () => {
    const near = yard([{ kind: 'weasel', x: 120 }], { width: 700 })
    use(near.enemies[0], 'bellow')
    near.enemies[0].facing = -1
    stab(near, near.enemies[0])
    let [lo, hi] = [Infinity, -Infinity]
    while (near.enemies[0].loose) {
      near.step(frame())
      lo = Math.min(lo, near.enemies[0].x)
      hi = Math.max(hi, near.enemies[0].x)
    }
    expect(lo).toBe(near.minX)
    expect(hi).toBeGreaterThan(200)

    const { w, e } = blower()
    stab(w, e)
    const from = e.x
    while (e.loose) {
      w.step(frame())
      expect(Math.abs(e.x - from)).toBeLessThan(400)
    }
  })

  it('乱窜时被定住就停下来，不会接着窜；一棍打死也照常倒下', () => {
    const { w, e } = blower()
    stab(w, e)
    run(w, 10)
    // 定身法会先打断它手里的事
    interrupt(e, 40)
    e.bound = 60
    expect(e.loose).toBeNull()
    until(w, () => e.grounded, 300)
    expect(e).toMatchObject({ y: 0, loose: null })

    const last = blower(60)
    last.e.hp = 1
    last.w.player.x = 1110
    last.w.player.facing = -1
    run(last.w, 12, frame(['attack']))
    expect(last.e.dying || last.e.state === 'dead').toBe(true)
    expect(last.e.loose).toBeNull()
  })
})

describe('牵线童', () => {
  /** 牵线童在 1000 右边 gap 远，正要放鹰扑过来 */
  const flying = (gap = 300, over: Partial<StageDef> = {}) => {
    const w = yard([{ kind: 'flyer', x: 1000 + gap }], over)
    const [e] = w.enemies
    Object.assign(e, { act: 'stoop', actFrame: 0, windup: 48, struck: false, aimX: 1000 })
    return { w, e }
  }

  it('影子跟着人走，最后一小段锁死，扑下来只打影子那一片', () => {
    const { w, e } = flying()
    run(w, 48 - STOOP_LOCK - 1, frame([], ['left']))
    expect(e.aimX).toBeLessThan(1000 - 60)
    run(w, 1, frame([], ['left']))
    const locked = e.aimX
    run(w, STOOP_LOCK, frame([], ['left']))
    expect(e.aimX).toBe(locked)
    expect(e.hawk!.y).toBeCloseTo(-HAWK_HEIGHT, 0)

    const hurt = (offset: number) => {
      const v = flying()
      run(v.w, 48 - STOOP_LOCK + 1)
      v.w.player.x = v.e.aimX + offset
      return count(run(v.w, STOOP_LOCK + 9), 'playerHit')
    }
    expect(hurt(0)).toBe(1)
    expect(hurt(STOOP_HALF + 10)).toBe(1)
    expect(hurt(STOOP_HALF + 20)).toBe(0)
    expect(hurt(-STOOP_HALF - 20)).toBe(0)
  })

  it('影子一红就走开，走路也来得及', () => {
    const { w, e } = flying()
    run(w, 48 - STOOP_LOCK)
    expect(count(run(w, STOOP_LOCK + 10, frame([], ['left'])), 'playerHit')).toBe(0)
    // 扑空了马上再来一次，照样来得及走
    expect(e.hawk!.again).toBe(true)
    expect(e.windup).toBe(26)
    expect(count(run(w, 26 - STOOP_LOCK), 'playerHit')).toBe(0)
    expect(count(run(w, STOOP_LOCK + 10, frame([], ['left'])), 'playerHit')).toBe(0)
    // 第二下之后鹰嘴插在地里
    expect(attackPhase(e)?.phase).toBe('active')
    run(w, 2)
    expect(attackPhase(e)?.phase).toBe('recovery')
    expect(e.hawk!.y).toBe(0)
    run(w, attacks.stoop.recovery)
    expect(e.act).toBeNull()
    run(w, 60)
    expect(e.hawk!.y).toBeLessThan(-100)
  })

  it('头一下打中了就不再扑第二次', () => {
    const { w, e } = flying()
    until(w, () => attackPhase(e)?.phase === 'recovery', 90)
    expect(e.struck).toBe(true)
    expect(e.hawk!.again).toBe(false)
  })

  it('刮着风时，锁定的位置往下风偏', () => {
    const at = (dir: Facing | 0) => {
      const { w, e } = flying()
      if (dir) blow(w, dir)
      run(w, 48)
      return e.aimX
    }
    expect(at(0)).toBe(1000)
    expect(at(1)).toBe(1050)
    expect(at(-1)).toBe(950)
  })

  it('割断线：鹰飘走，他坐着哭；哭完好一阵才扎得好下一只，这段时间只会躲', () => {
    const { w, e } = flying(300)
    run(w, 40)
    // 跳到线底下挥一棍
    Object.assign(w.player, { x: 1090, y: -70, vy: 0, grounded: false, facing: 1 })
    const events = until(w, () => !e.hawk, 12, frame(['attack']))
    expect(count(events, 'cut')).toBe(1)
    expect(count(events, 'hawkLost')).toBe(1)
    expect(e).toMatchObject({ act: null, hp: enemyDefs.flyer.hp })
    expect(e.dizzy).toBeGreaterThan(CRY_FRAMES - 3)
    until(w, () => e.dizzy === 0, CRY_FRAMES + 10)
    e.cooldown = 0
    w.player.x = e.x - 200
    const { x } = e
    const quiet = run(w, TWINE_FRAMES - 10)
    expect(count(quiet, 'windup')).toBe(0)
    expect(e.x).toBeGreaterThan(x + 60)
    expect(count(run(w, 20), 'hawkMade')).toBe(1)
    expect(e.hawk).not.toBeNull()
  })

  it('线两头各 40 以内不算，贴着他打、贴着鹰打都不会误断', () => {
    const { w, e } = flying(300)
    run(w, 44)
    const s = stringOf(e)!
    const hand = handOf(e)
    expect(Math.hypot(s.from.x - hand.x, s.from.y - hand.y)).toBeCloseTo(STRING_SAFE, 5)
    expect(Math.hypot(s.to.x - e.hawk!.x, s.to.y - e.hawk!.y)).toBeCloseTo(STRING_SAFE, 5)
    const around = (x: number, y: number) => ({ x: x - 24, y: y - 24, w: 48, h: 48 })
    expect(crossing(around(hand.x, hand.y), s.from, s.to)).toBeNull()
    expect(crossing(around(e.hawk!.x, e.hawk!.y), s.from, s.to)).toBeNull()
    // 人离得太近，线短得没有能割的地方
    e.hawk!.x = hand.x + 30
    e.hawk!.y = hand.y - 60
    expect(stringOf(e)).toBeNull()
  })

  it('平时收在头顶、正扑下来的时候割不着', () => {
    const { w, e } = flying()
    e.act = null
    expect(stringOf(e)).toBeNull()
    const v = flying()
    run(v.w, 50)
    expect(attackPhase(v.e)?.phase).toBe('active')
    expect(stringOf(v.e)).toBeNull()
    expect(w.enemies[0].hawk).not.toBeNull()
  })

  it('打倒他，鹰跟着飘走；被打断、被定住，鹰收回头顶', () => {
    const dead = flying(60)
    run(dead.w, 30)
    dead.e.hp = 1
    dead.w.player.facing = 1
    const events = run(dead.w, 14, frame(['attack']))
    expect(count(events, 'hawkLost')).toBe(1)
    expect(dead.e.hawk).toBeNull()

    for (const stop of [(e: Enemy) => (e.bound = 90), (e: Enemy) => Object.assign(e, { state: 'stun', stun: 80 })]) {
      const { w, e } = flying()
      run(w, 44)
      expect(Math.abs(e.hawk!.x - e.x)).toBeGreaterThan(200)
      Object.assign(e, { act: null })
      stop(e)
      const { hp } = w.player
      run(w, 70)
      expect(Math.abs(e.hawk!.x - e.x)).toBeLessThan(40)
      expect(w.player.hp).toBe(hp)
    }
  })

  it('灼烧这类不经过棍子的倒下，也不会留下没人牵的鹰', () => {
    const { w, e } = flying()
    run(w, 30)
    e.dying = true
    run(w, 3)
    expect(e).toMatchObject({ hawk: null, act: null })
  })

  it('同时最多两只鹰在扑，他自己离得远远的', () => {
    const w = new World(undefined, undefined, [1200, 1300, 1400].map((x) => ({ kind: 'flyer', x })))
    w.player.x = 1000
    w.immortal = true
    let most = 0
    for (let t = 0; t < 1500; t++) {
      w.step(frame())
      most = Math.max(most, w.enemies.filter((e) => e.act === 'stoop').length)
    }
    expect(most).toBe(2)
    for (const e of w.enemies) expect(Math.abs(e.x - w.player.x)).toBeGreaterThan(200)
  })
})

describe('篾骨将', () => {
  const use = (e: Enemy, act: AttackId, windup = 20) => Object.assign(e, { act, actFrame: 0, windup, struck: false, span: null })
  const general = (gap = 60, extra: Spawn[] = []) => {
    const w = yard([{ kind: 'bamboo', x: 1000 + gap }, ...extra])
    w.freeCast = true
    w.player.facing = 1
    return { w, e: w.enemies[0] }
  }
  const strikes = (events: GameEvent[], id: number) => events.flatMap((n) => (n.type === 'hit' && n.enemy === id ? [n.damage] : []))
  /** 打一下 100 点的，看实际掉多少 */
  const poke = (w: World, e: Enemy, foe = false) => {
    const { hp } = e
    applyHit(w, e, { damage: 100, hitstop: 0, hitstun: 20, knockX: 0, knockY: 0, airKnockX: 0, airKnockY: 0, shake: 0 }, 1, 'light1', { x: e.x - 5, y: e.y - 40, w: 10, h: 10 }, false, foe)
    return hp - e.hp
  }

  it('站在地上只受七成伤，离了地受一倍六；同伙误伤也一样', () => {
    for (const foe of [false, true]) {
      const { w, e } = general()
      expect(poke(w, e, foe)).toBe(70)
      fling(e, -4)
      expect(poke(w, e, foe)).toBe(160)
    }
  })

  it('挑山一挑就起，不用先打空韧性；普攻照样要先打空', () => {
    const { w, e } = general()
    const events = until(w, () => !e.grounded, 30, frame(['launcher']))
    expect(count(events, 'splay')).toBe(1)
    expect(e.y < 0 || e.vy < 0).toBe(true)

    const hit = general()
    until(hit.w, () => hit.e.hp < enemyDefs.bamboo.hp, 20, frame(['attack']))
    expect(hit.e).toMatchObject({ grounded: true, state: 'idle' })
  })

  it('散了架子落得慢，每帧最多落 4；赶月砸下来的不算', () => {
    const { w, e } = general()
    until(w, () => !e.grounded, 30, frame(['launcher']))
    let air = 0
    while (!e.grounded) {
      w.step(frame())
      air++
      expect(e.vy).toBeLessThanOrEqual(4)
    }
    expect(air).toBeGreaterThan(60)

    const slam = general().w
    const [f] = slam.enemies
    fling(f, 14)
    Object.assign(f, { y: -200, plunge: true })
    run(slam, 3)
    expect(f.vy).toBeGreaterThan(10)
  })

  it('落地后扎稳四秒，这段时间挑不动，趴着的时候也一样；过了就又能挑', () => {
    const { w, e } = general()
    until(w, () => !e.grounded, 30, frame(['launcher']))
    until(w, () => e.grounded, 200)
    expect(e.braced).toBe(BRACE_FRAMES)
    let planted = 0
    for (let t = 0; e.braced > 6; t++) {
      e.poise = enemyDefs.bamboo.poise
      if (!w.player.move) Object.assign(w.player, { x: e.x - 60, facing: 1 })
      w.step(frame(t % 40 === 0 ? ['launcher'] : []))
      planted += count(w.events, 'planted')
      expect(e.grounded).toBe(true)
    }
    expect(planted).toBeGreaterThan(3)
    until(w, () => e.braced === 0 && !w.player.move, 60)
    Object.assign(w.player, { x: e.x - 60, facing: 1 })
    until(w, () => !e.grounded, 30, frame(['launcher']))
  })

  it('扎稳的时候，打空韧性照样挑得起来', () => {
    const { w, e } = general()
    e.braced = BRACE_FRAMES
    e.poise = 5
    until(w, () => e.state === 'stun', 20, frame(['attack']))
    expect(e.grounded).toBe(true)
    until(w, () => !w.player.move, 40)
    Object.assign(e, { state: 'stun', stun: 40 })
    Object.assign(w.player, { x: e.x - 60, facing: 1 })
    until(w, () => !e.grounded, 30, frame(['launcher']))
    expect(e.braced).toBeGreaterThan(100)
  })

  it('妖怪学来的挑山对它没有特殊效果', () => {
    const { w, e } = general()
    applyHit(w, e, w.moves.launcher, 1, 'launcher', { x: e.x - 5, y: -60, w: 10, h: 10 }, true, true)
    expect(e).toMatchObject({ grounded: true, state: 'idle' })
  })

  it('竹刺从脚边往前依次冒出来，离它越远冒得越晚', () => {
    const { w, e } = general(400)
    e.facing = -1
    use(e, 'stake')
    const at: number[] = []
    const xs: number[] = []
    for (let t = 1; t <= 20 + attacks.stake.active; t++) {
      w.step(frame())
      for (const n of w.events) if (n.type === 'stake') at.push(t), xs.push(n.x)
    }
    expect(xs).toEqual(STAKES.map((far) => 1400 - far))
    expect(at).toEqual([21, 21 + STAKE_GAP, 21 + STAKE_GAP * 2])
  })

  it('站在竹刺上会挨打；跳过去、站到两根中间都没事', () => {
    const hurt = (gap: number, jumpAt: number | null = null) => {
      const { w, e } = general(gap)
      use(e, 'stake', 50)
      let n = 0
      for (let t = 0; t < 100; t++) {
        w.step(jumpAt !== null && t >= jumpAt ? frame(t === jumpAt ? ['jump'] : [], ['jump']) : frame())
        n += count(w.events, 'playerHit')
      }
      return n
    }
    for (const far of STAKES) expect(hurt(far), String(far)).toBe(1)
    expect(hurt(135)).toBe(0)
    expect(hurt(225)).toBe(0)
    // 中间那块站得住的地方，左右至少有 16 像素宽
    expect(STAKES[1] - STAKES[0] - STAKE_HALF * 2 - 32).toBeGreaterThanOrEqual(16)
    STAKES.forEach((far, i) => expect(hurt(far, 42 + i * STAKE_GAP), String(far)).toBe(0))
  })

  it('合骨只打身前；落空而人退远了，马上接着出竹刺；绕到背后就只能干等收招', () => {
    const { w, e } = general(100)
    use(e, 'fold')
    expect(count(run(w, 26), 'playerHit')).toBe(1)

    const back = general(200)
    use(back.e, 'fold')
    run(back.w, 26)
    expect(back.e).toMatchObject({ act: 'stake', windup: 30 })
    expect(Math.abs(back.w.player.x - back.e.x)).toBeGreaterThan(FOLD_NEAR)

    const behind = general(-200)
    behind.e.facing = -1
    use(behind.e, 'fold')
    run(behind.w, 40)
    expect(behind.e.act).toBe('fold')
    expect(attackPhase(behind.e)?.phase).toBe('recovery')
    expect(e.act).not.toBe('stake')
  })

  it('越重的撞得越疼：把它送去借风，比普通妖怪多三成', () => {
    const lent = (kind: EnemyKind) => {
      const w = yard([{ kind, x: 1400 }, { kind: 'shroom', x: 1490 }])
      blow(w, 1)
      fling(w.enemies[0], -9)
      return strikes(until(w, () => w.enemies[0].lent, 80), w.enemies[1].id)[0]
    }
    expect(lent('dummy')).toBe(LEND_DAMAGE)
    expect(lent('bamboo')).toBe(LEND_DAMAGE * enemyDefs.bamboo.weight)
  })
})

describe('更凶的关卡', () => {
  /** 一段时间里每次出招的前摇、收招后的间隔 */
  const rhythm = (stage: StageDef) => {
    const w = new World(undefined, undefined, [])
    w.enterStage({ ...stage, spawns: [{ kind: 'jar', x: 1300 }, { kind: 'shroom', x: 1200 }] })
    w.player.x = 1000
    w.immortal = true
    const log: number[] = []
    let most = 0
    for (let t = 0; t < 2400; t++) {
      w.step(frame())
      for (const e of w.events) if (e.type === 'windup') log.push(t, w.enemies.find((o) => o.id === e.enemy)!.windup)
      most = Math.max(most, w.enemies.filter((e) => e.act && attacks[e.act].token).length)
    }
    return { log, most }
  }
  const bare: StageDef = { ...dojo, vents: undefined, spawns: [], sections: [] }

  it('只有写了 fierce 的关卡才变，前三关、练武场和无底洞都没写', () => {
    for (const s of [cloudTerrace, sunkenFerry, lanternMural, dojo, ...[1, 6, 14, 23].map((d) => floorAt(5, d).stage)]) expect(s.fierce, s.name).toBeUndefined()
    // 全写成 1 和 2，跟没写一帧不差
    expect(rhythm({ ...bare, fierce: { pace: 1, windup: 1, melee: 2 } })).toEqual(rhythm(bare))
  })

  it('间隔更短，前摇更短，近身的名额更多', () => {
    const plain = rhythm(bare)
    const fierce = rhythm({ ...bare, fierce: { pace: 0.6, windup: 0.9, melee: 3 } })
    expect(fierce.log.length).toBeGreaterThan(plain.log.length * 1.15)
    expect(fierce.log[1]).toBe(Math.round(plain.log[1] * 0.9))

    const crowd = (melee: number) => {
      const w = new World(undefined, undefined, [])
      w.enterStage({ ...bare, fierce: { pace: 1, windup: 1, melee }, spawns: [900, 940, 1060, 1100, 1140].map((x) => ({ kind: 'shroom', x })) })
      w.player.x = 1000
      w.immortal = true
      let most = 0
      for (let t = 0; t < 900; t++) {
        w.step(frame())
        most = Math.max(most, w.enemies.filter((e) => e.act).length)
      }
      return most
    }
    expect(crowd(2)).toBe(2)
    expect(crowd(3)).toBe(3)
  })
})

describe('大风和出场', () => {
  const floors = Array.from({ length: 80 }, (_, s) => Array.from({ length: 30 }, (_, d) => floorAt(s * 977 + 5, d + 1))).flat()

  it('大风从第六层起才有，阵风不停，正中间有一股气流，没有台子挡着', () => {
    const gales = floors.filter((f) => f.omen === 'gale')
    expect(gales.length).toBeGreaterThan(100)
    expect(Math.min(...gales.map((f) => f.depth))).toBe(6)
    for (const { stage } of gales) {
      expect(stage.sections[0].gust).toBe(300)
      expect(stage.vents).toEqual([{ x: stage.width / 2, w: VENT_HALF * 2 }])
      for (const f of stage.platforms) expect(f.x > stage.width / 2 + VENT_HALF || f.x + f.w < stage.width / 2 - VENT_HALF).toBe(true)
    }
    for (const { omen, stage } of floors) if (omen !== 'gale') expect([stage.vents, stage.sections[0].gust]).toEqual([undefined, undefined])
  })

  it('沙燕从第十三层起出现，一波最多三只，当不了妖将', () => {
    const waves = floors.flatMap((f) => f.stage.sections[0].waves.map((wave) => ({ depth: f.depth, birds: wave.filter((s) => s.kind === 'swallow') }))).filter((n) => n.birds.length > 0)
    expect(Math.min(...waves.map((n) => n.depth))).toBe(13)
    expect(Math.max(...waves.map((n) => n.birds.length))).toBe(3)
    expect(waves.flatMap((n) => n.birds).some((s) => s.elite)).toBe(false)
  })

  it('风囊鼬从第十四层、牵线童从第十六层、篾骨将从第十八层起出现，一波各最多一只，当不了妖将；四种混着来也不超过五只', () => {
    const mixed = floors.flatMap((f) => f.stage.sections[0].waves).filter((wave) => new Set(wave.map((s) => s.kind).filter((k) => ['swallow', 'weasel', 'flyer', 'bamboo'].includes(k))).size >= 2)
    expect(mixed.length).toBeGreaterThan(50)
    for (const wave of mixed) expect(wave.length).toBeLessThanOrEqual(5)
    for (const [kind, from] of [['weasel', 14], ['flyer', 16], ['bamboo', 18]] as const) {
      const waves = floors.flatMap((f) => f.stage.sections[0].waves.map((wave) => ({ depth: f.depth, mine: wave.filter((s) => s.kind === kind) }))).filter((n) => n.mine.length > 0)
      expect(Math.min(...waves.map((n) => n.depth)), kind).toBe(from)
      expect(Math.max(...waves.map((n) => n.mine.length)), kind).toBe(1)
      expect(waves.flatMap((n) => n.mine).some((s) => s.elite), kind).toBe(false)
    }
  })

  it('练武场里都有，还有一股气流；没走近风囊鼬就不刮风', () => {
    const kinds = dojo.spawns.map((s) => s.kind)
    expect(kinds.filter((k) => k === 'swallow')).toHaveLength(2)
    expect(kinds).toContain('weasel')
    expect(kinds).toContain('flyer')
    expect(kinds).toContain('bamboo')
    for (const s of dojo.spawns) expect(s.x).toBeLessThan(dojo.width - 100)
    expect(dojo.vents).toHaveLength(1)
    const w = new World()
    expect(count(run(w, 1200), 'gust')).toBe(0)
  })
})
