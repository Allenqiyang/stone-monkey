import { describe, expect, it } from 'vitest'
import { floorAt } from '../src/core/abyss'
import { attackPhase, begin, interrupt } from '../src/core/ai'
import { attacks, BELLOW_REACH, FOLD_NEAR, HAWK_HEIGHT, SKIM_GAP, SKIM_LOCK, SKIM_SPAN, STOOP_HALF, STOOP_LOCK, type AttackId } from '../src/core/attacks'
import { BRACE_FRAMES, STAKE_GAP, STAKE_HALF, STAKES } from '../src/core/bamboo'
import { staunch } from '../src/core/brains'
import { applyHit, kill } from '../src/core/combat'
import { enemyDefs, type Enemy, type EnemyKind, type Spawn } from '../src/core/enemies'
import { credit } from '../src/core/feats'
import { CRY_FRAMES, handOf, STRING_SAFE, stringOf, TWINE_FRAMES } from '../src/core/flyer'
import { addEnemy } from '../src/core/foes'
import { forge, newBag, setPower, slots, themeDefs, themes, type Theme } from '../src/core/gear'
import { crossing, overlaps, placeBox, type Facing } from '../src/core/geometry'
import type { Button } from '../src/core/input'
import { ARCH_GAP, DISC_FALL, DISC_GAP, DISCS, DISCS_ON_BODY, GLIDE_BACK, GLIDE_HIGH, GLIDE_LOCK, GLIDE_SPEED, glideAt, jointAt, LASH_FAR, PULL_DAZE, pullSpool, spoolBox, STUCK_FRAMES, WEAVE_LOCK } from '../src/core/kite'
import { defaultMoves, type MoveId } from '../src/core/moves'
import { dropKeepsake } from '../src/core/rewards'
import { newCraft } from '../src/core/ridge-gear'
import { MAX_FURY } from '../src/core/skills'
import { AWAY_FRAMES, GAP_FAR, REEL_DAZE, REEL_HURT, ROW_DIVE, ROW_EVERY, ROW_GAP, ROW_WARN, ROWS, TUG_FROM, TUG_HIGH, TUG_PULL, TUG_REST } from '../src/core/soar'
import { cloudTerrace, dojo, lanternMural, sunkenFerry, type StageDef } from '../src/core/stage'
import { skimAt } from '../src/core/swallow'
import { BELLOW_GUST, LOOSE_DAZE, LOOSE_FRAMES } from '../src/core/weasel'
import { blowing, DRIFT, driftTo, GUST_BLOW, GUST_WARN, LEND_DAMAGE, raiseGust, VENT_HALF, VENT_HEIGHT, VENT_RISE, VENT_SINK, ventAt } from '../src/core/wind'
import { hurtbox, untouchable, World, type GameEvent, type Shot } from '../src/core/world'
import { careful, frame, masher, skilled, train, veteran, type Bot } from './bots'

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

describe('断线鸢', () => {
  const HOVER = enemyDefs.kite.hover!
  /** 断线鸢悬在石猴右边 gap 远。场地默认 1120 宽，和守洞那层差不多，石猴在正中 */
  const kite = (gap = 200, over: Partial<StageDef> = {}, x = 560) => {
    const w = yard([{ kind: 'kite', x: x + gap }], { width: 1120, ...over })
    w.player.x = x
    const [e] = w.enemies
    e.facing = gap >= 0 ? -1 : 1
    return { w, e }
  }
  const use = (w: World, e: Enemy, id: AttackId) => {
    begin(w, e, id)
    e.cooldown = 0
  }
  const hurt = (events: GameEvent[]) => count(events, 'playerHit')
  /** 从出招打到收招，每一帧按 play 给的输入走 */
  const through = (w: World, e: Enemy, id: AttackId, play: (t: number) => ReturnType<typeof frame> = () => frame()) => {
    use(w, e, id)
    const events: GameEvent[] = []
    for (let t = 1; t < 400 && e.act === id; t++) {
      w.step(play(t))
      events.push(...w.events)
    }
    return events
  }
  /** 第 at 帧起跳，一直按住 */
  const hop = (at: number) => (t: number) => frame(t === at ? ['jump'] : [], t >= at && t < at + 40 ? ['jump'] : [])

  it('悬着的时候，普攻一到四站在地上够不着，如意砸、挑山、撼岳够得着；跳起来都打得到', () => {
    const reaches = (move: 'light1' | 'light2' | 'light3' | 'light4' | 'light5' | 'launcher' | 'cleave' | 'air1', y = 0) => {
      const { w, e } = kite(60)
      // 上下浮动 9，两头都算
      return [HOVER - 9, HOVER + 9].map((h) => {
        e.y = -h
        return overlaps(placeBox(w.moves[move].hitbox, w.player.x, y, 1), hurtbox(e))
      })
    }
    for (const move of ['light1', 'light2', 'light3', 'light4'] as const) expect(reaches(move), move).toEqual([false, false])
    for (const move of ['light5', 'launcher', 'cleave'] as const) expect(reaches(move), move).toEqual([true, true])
    expect(reaches('air1', -100)).toEqual([true, true])
  })

  it('四招都不沾地面的规矩：悬空出招，不会被重力拉下来，收招后飘回原来的高度', () => {
    for (const id of ['glide', 'rattle', 'weave', 'lash'] as const) {
      const { w, e } = kite()
      w.immortal = true
      through(w, e, id)
      e.cooldown = 9999
      e.kite!.vexed = false
      run(w, 90)
      expect(Math.abs(e.y + HOVER), id).toBeLessThan(12)
      expect(e.grounded, id).toBe(false)
    }
  })

  describe('俯冲', () => {
    it('退开拉高再冲过来，最低点在玩家脚下，站着不动会挨打', () => {
      const { w, e } = kite()
      use(w, e, 'glide')
      run(w, attacks.glide.windup)
      expect(Math.abs(e.x - w.player.x)).toBeGreaterThan(GLIDE_BACK - 10)
      expect(e.y).toBeCloseTo(-GLIDE_HIGH, 0)
      expect(e.span!.active).toBeCloseTo(attacks.glide.active, -1)
      const lowest = Array.from({ length: 101 }, (_, i) => glideAt(e, i / 100)).sort((a, b) => b.y - a.y)[0]
      expect(Math.abs(lowest.x - w.player.x)).toBeLessThan(90)
      expect(lowest.y).toBeCloseTo(-20, 0)
      expect(hurt(run(w, 60))).toBe(1)
    })

    it('看准了普通跳一下就躲过，前后有一段余地；顺风逆风也跳得过', () => {
      const safe = (dir: Facing | 0, at: number) => {
        const { w, e } = kite()
        const play = hop(at)
        use(w, e, 'glide')
        const events: GameEvent[] = []
        for (let t = 1; t < 130; t++) {
          // 只在出手的一瞬看风向；风里跳起来也会漂，一起算进去
          if (dir && t === 30) blow(w, dir)
          w.step(play(t))
          events.push(...w.events)
        }
        return hurt(events) === 0
      }
      for (const dir of [0, 1, -1] as const) {
        const good = Array.from({ length: 60 }, (_, i) => i + 20).filter((at) => safe(dir, at))
        expect(good.length, `风向 ${dir}`).toBeGreaterThanOrEqual(6)
      }
    })

    it('锁死之后，一路跑开或者迎着闪过去，也躲得过', () => {
      for (const dir of ['left', 'right'] as const) {
        const { w, e } = kite()
        w.player.running = true
        const from = attacks.glide.windup - GLIDE_LOCK
        expect(hurt(through(w, e, 'glide', (t) => (t < from ? frame() : frame([], [dir])))), dir).toBeLessThanOrEqual(1)
      }
      const away = kite()
      expect(hurt(through(away.w, away.e, 'glide', (t) => (t < 28 ? frame() : frame(t === 28 || t === 32 ? ['left'] : [], ['left']))))).toBe(0)
      const { w, e } = kite()
      use(w, e, 'glide')
      const events = until(w, () => e.actFrame > e.windup && Math.abs(e.x - w.player.x) < 110, 90)
      events.push(...run(w, 1, frame(['dodge'], ['right'])), ...run(w, 50))
      expect(hurt(events)).toBe(0)
    })

    it('顺风快，逆风慢', () => {
      const long = (dir: Facing | 0) => {
        const { w, e } = kite()
        w.immortal = true
        use(w, e, 'glide')
        run(w, attacks.glide.windup - 1)
        if (dir) blow(w, dir)
        run(w, 1)
        return e.span!.active
      }
      expect(long(-1)).toBeLessThan(long(0) * 0.85)
      expect(long(1)).toBeGreaterThan(long(0) * 1.2)
    })

    it('玩家贴着场边时，从宽敞的那一边冲过来', () => {
      for (const [x, gap] of [[50, -10], [50, 60], [1070, 10], [1070, -60]]) {
        const { w, e } = kite(gap, {}, x)
        w.immortal = true
        use(w, e, 'glide')
        run(w, attacks.glide.windup)
        expect(Math.abs(e.x - x), `${x}`).toBeGreaterThan(GLIDE_BACK - 20)
      }
    })
  })

  describe('抖节', () => {
    it('五片从头顶飘下来，间隔一样宽，当中一片在玩家头上；站着不动挨打，往旁边半步的空当里没事', () => {
      const { w, e } = kite()
      const events = through(w, e, 'rattle')
      const xs = events.flatMap((n) => (n.type === 'shed' ? [n.x] : [])).sort((a, b) => a - b)
      expect(xs).toHaveLength(DISCS)
      xs.forEach((x, i) => expect(x).toBeCloseTo(560 + (i - 2) * DISC_GAP))
      expect(hurt(events.concat(run(w, DISC_FALL)))).toBe(1)

      for (const side of [1, -1]) {
        for (const off of [40, DISC_GAP / 2, DISC_GAP - 40]) {
          const s = kite()
          use(s.w, s.e, 'rattle')
          const seen = run(s.w, s.e.windup)
          s.w.player.x += side * off
          expect(hurt(seen.concat(run(s.w, 150))), `${side * off}`).toBe(0)
        }
      }
    })

    it('能打回去，飞向龙头，打得它掉血', () => {
      const { w, e } = kite()
      use(w, e, 'rattle')
      run(w, e.windup)
      // 退开半步，当中那片正落在棍子跟前
      w.player.x -= 50
      until(w, () => w.shots.some((s) => Math.abs(s.x - w.player.x - 50) < 5 && s.y > -90), 160)
      const hp = e.hp
      const events = run(w, 1, frame(['attack'])).concat(run(w, 40))
      expect(count(events, 'reflect')).toBe(1)
      expect(hurt(events)).toBe(0)
      expect(e.hp).toBeLessThan(hp)
    })

    it('刮着风时五片一起往下风偏，影子一直画在真正的落点上', () => {
      const { w, e } = kite()
      w.immortal = true
      use(w, e, 'rattle')
      run(w, e.windup)
      // 人走开，别把落下来的接住了
      w.player.x = 80
      raiseGust(w, 1)
      const guess = new Map<number, number>()
      const real = new Map<number, number>()
      const at = new Map<number, number>()
      for (let t = 0; t < 120; t++) {
        for (const s of w.shots) at.set(s.id, s.x)
        const before = w.shots.map((s) => s.id)
        w.step(frame())
        for (const s of w.shots) if (!guess.has(s.id)) guess.set(s.id, driftTo(w, s))
        for (const id of before) if (!w.shots.some((s) => s.id === id)) real.set(id, at.get(id)!)
      }
      expect(guess.size).toBeGreaterThanOrEqual(4)
      const drifts = [...guess].map(([id, x]) => {
        // 最后一帧飘到地上就散了，差那一帧
        expect(Math.abs(x - (real.get(id) ?? x))).toBeLessThan(6)
        return x
      })
      expect(Math.max(...drifts)).toBeGreaterThan(560 + DISC_GAP * 2)
    })
  })

  describe('穿拱', () => {
    it('站在拱洞里从头到尾没事，每个拱洞至少有 128 宽站得住；站在低谷上会挨打', () => {
      const hit = (off: number, x = 560) => {
        const { w, e } = kite(200, {}, x)
        use(w, e, 'weave')
        const events = run(w, attacks.weave.windup)
        w.player.x = x + off
        return hurt(events.concat(run(w, 160)))
      }
      for (const side of [1, -1]) {
        for (let off = -64; off <= 64; off += 16) expect(hit(side * (ARCH_GAP / 2) + off), `${side} ${off}`).toBe(0)
      }
      for (const low of [-ARCH_GAP, 0, ARCH_GAP]) expect(hit(low), `${low}`).toBe(1)
    })

    it('锁死之后，从脚下走进拱洞来得及；贴着场边也一样', () => {
      for (const [x, dir] of [[560, 'left'], [560, 'right'], [50, 'right'], [1070, 'left']] as const) {
        const { w, e } = kite(200 * (x > 800 ? -1 : 1), {}, x)
        const away = dir === 'left' ? -1 : 1
        const goal = x + (away * ARCH_GAP) / 2
        const events = through(w, e, 'weave', (t) => (t > attacks.weave.windup - WEAVE_LOCK && (goal - w.player.x) * away > 0 ? frame([], [dir]) : frame()))
        expect(hurt(events), `${x} ${dir}`).toBe(0)
      }
    })

    it('身子跟着龙头钻完三个低谷才算完，龙头和身子一直在场子里', () => {
      for (const x of [560, 300, 60, 1060]) {
        const { w, e } = kite(200, {}, x)
        w.immortal = true
        use(w, e, 'weave')
        run(w, e.windup)
        const last = e.span!.active
        expect(last).toBeLessThanOrEqual(attacks.weave.active + 4)
        let low = 0
        for (let t = 1; t <= last; t++) {
          w.step(frame())
          if (w.player.hitstop || e.hitstop) t--
          if (t > last) break
          expect(e.x).toBeGreaterThanOrEqual(w.minX)
          expect(e.x).toBeLessThanOrEqual(w.maxX)
          const tail = jointAt(e, DISCS_ON_BODY - 1)
          if (tail && tail.y > -60) low = t
        }
        // 收招之前，尾巴已经离开最后一个低谷
        expect(low, `${x}`).toBeGreaterThan(0)
        expect(last - low, `${x}`).toBeGreaterThanOrEqual(3)
      }
    })
  })

  describe('甩线', () => {
    /** 跳过甩线，让线轴卡在地上 */
    const stuck = (over: Partial<Enemy> = {}, x = 560) => {
      const s = kite(200, {}, x)
      Object.assign(s.e, over)
      use(s.w, s.e, 'lash')
      const events = until(s.w, () => s.w.spool?.phase === 'stuck', 90, frame())
      return { ...s, events }
    }
    /** 站到线轴边上给它一下 */
    const grab = (w: World) => {
      Object.assign(w.player, { x: w.spool!.x + 60, y: 0, vy: 0, grounded: true, facing: -1, hurt: 0, move: null, hitstop: 0 })
      return run(w, 1, frame(['attack'])).concat(until(w, () => w.spool?.phase !== 'stuck', 20))
    }

    it('贴地扫过来，站着挨打，跳起来躲得过；线轴落在玩家身后，最远 420', () => {
      const stand = kite()
      expect(hurt(through(stand.w, stand.e, 'lash'))).toBe(1)
      const good = Array.from({ length: 50 }, (_, i) => i + 8).filter((at) => {
        const { w, e } = kite()
        return hurt(through(w, e, 'lash', hop(at))) === 0
      })
      expect(good.length).toBeGreaterThanOrEqual(20)
      const { w, e } = kite()
      use(w, e, 'lash')
      run(w, 36)
      const { from, to } = w.spool!
      expect(from).toBeGreaterThan(560 + 100)
      expect(to).toBe(560 - LASH_FAR)
    })

    it('卡住 150 帧，发怒后 110 帧，这段时间不出招也不挪窝；跑过去打来得及', () => {
      for (const rage of [false, true]) {
        const { w, e } = stuck({ rage })
        w.immortal = true
        const x = e.x
        let n = 0
        for (; w.spool?.phase === 'stuck'; n++) {
          w.step(frame())
          if (w.spool) expect([e.act, e.x]).toEqual(['lash', x])
        }
        expect(n).toBe(STUCK_FRAMES[+rage])
      }
      const { w, e } = kite()
      const events = through(w, e, 'lash', (t) => {
        if (t < 64) return hop(36)(t)
        const gap = w.spool ? w.player.x - w.spool.x : 0
        if (gap > 70) return frame(t % 8 === 0 && !w.player.running ? ['left'] : [], ['left'])
        return frame(t % 4 === 0 ? ['attack'] : [], ['left'])
      })
      expect(hurt(events)).toBe(0)
      expect(count(events, 'caught')).toBe(1)
    })

    it('打中线轴就拽住了：栽到线轴跟前，躺满 220 帧不会飘回去，受伤加重；醒来再飘上去', () => {
      const { w, e } = stuck()
      const spool = w.spool!.x
      expect(count(grab(w), 'caught')).toBe(1)
      expect(e).toMatchObject({ act: null, dizzy: PULL_DAZE })
      const events = until(w, () => e.grounded, 40)
      expect(count(events, 'felled')).toBe(1)
      expect(Math.abs(e.x - spool)).toBeLessThan(150)
      const from = e.x
      w.player.x = 1000
      let lying = 0
      while (e.dizzy > 1) {
        w.step(frame())
        expect([e.y, e.x, e.grounded, e.act]).toEqual([0, from, true, null])
        lying++
      }
      expect(lying).toBeGreaterThan(180)
      const blow = (dizzy: number) => {
        const s = kite(60)
        Object.assign(s.e, { dizzy, y: 0, grounded: true })
        const hp = s.e.hp
        applyHit(s.w, s.e, s.w.moves.light1, 1, 'light1', hurtbox(s.e), true)
        return hp - s.e.hp
      }
      expect(blow(100)).toBe(Math.round(blow(0) * 1.5))
      e.cooldown = 9999
      run(w, 80)
      expect(Math.abs(e.y + HOVER)).toBeLessThan(12)
      expect(w.spool).toBeNull()
    })

    it('身外身、擎天柱、打回去的飞行物碰到线轴也算；没卡住之前打不中', () => {
      const clone = stuck()
      clone.w.entities.push({ id: 700, kind: 'clone', x: clone.w.spool!.x - 60, y: 0, facing: 1, age: 1, life: 60, scale: 1, hit: new Set() })
      expect(count(run(clone.w, 12), 'caught')).toBe(1)
      const pillar = stuck()
      pillar.w.entities.push({ id: 700, kind: 'pillar', x: pillar.w.spool!.x, y: 0, facing: 1, age: 1, life: 60, scale: 1, hit: new Set() })
      expect(count(run(pillar.w, 20), 'caught')).toBe(1)
      const fire = stuck()
      fire.w.shots.push(shot({ x: fire.w.spool!.x + 80, y: -20, vx: -8, reflected: true }))
      expect(count(run(fire.w, 12), 'caught')).toBe(1)

      const { w, e } = kite()
      use(w, e, 'lash')
      run(w, 30)
      const events = run(w, 1, frame(['attack'], ['attack', 'right'])).concat(run(w, 14))
      expect(count(events, 'caught')).toBe(0)
    })

    it('没人去打，它把线抽回去，下一招立刻俯冲', () => {
      const { w, e } = stuck()
      w.immortal = true
      const events = until(w, () => e.act !== 'lash', 200)
      expect(count(events, 'spoolBack')).toBe(1)
      expect(w.spool).toBeNull()
      const next = until(w, () => e.act !== null, 60)
      expect(next.length).toBeLessThan(60)
      expect(e.act).toBe('glide')
    })

    it('贴着墙角站没便宜占：它飞到靠墙的那一头甩，线轴照样落得远远的', () => {
      for (const x of [50, 130, 250, 870, 990, 1070]) {
        for (const gap of [200, -200]) {
          const { w, e } = kite(gap, {}, x)
          w.immortal = true
          e.x = Math.max(w.minX, Math.min(w.maxX, e.x))
          use(w, e, 'lash')
          until(w, () => w.spool?.phase === 'stuck', 90)
          expect(Math.abs(w.spool!.x - x), `${x} ${gap}`).toBeGreaterThan(200)
          expect(Math.abs(w.spool!.x - x), `${x} ${gap}`).toBeLessThanOrEqual(LASH_FAR)
        }
      }
    })

    it('它被打断了，线轴跟着没了，也不会憋着俯冲', () => {
      const { w, e } = stuck()
      e.poise = 1
      applyHit(w, e, w.moves.light5, 1, 'light5', hurtbox(e), true)
      expect(e.dizzy).toBeGreaterThan(0)
      run(w, 2)
      expect(w.spool).toBeNull()
      expect(e.kite!.vexed).toBe(false)
    })
  })

  it('韧性打空也会掉下来躺满 160 帧；醒来后有一阵韧性掉得慢', () => {
    const { w, e } = kite(60)
    e.poise = 1
    applyHit(w, e, w.moves.light5, 1, 'light5', hurtbox(e), true)
    expect(e.dizzy).toBe(160)
    until(w, () => e.grounded, 40)
    w.player.x = 200
    while (e.dizzy > 1) {
      w.step(frame())
      expect(e.y).toBe(0)
    }
    run(w, 1)
    expect(e.steady).toBeGreaterThan(200)
  })

  it('每三招必有一次甩线，发怒后每四招一次；其余的不和上一次重样', () => {
    for (const rage of [false, true]) {
      const { w, e } = kite()
      w.immortal = true
      Object.assign(e, { rage, cooldown: 0 })
      const moves: AttackId[] = []
      for (let t = 0; t < 60 * 90; t++) {
        w.step(frame())
        // 俯冲的第二趟不另算一招
        for (const n of w.events) if (n.type === 'windup' && n.enemy === e.id && !e.kite!.again) moves.push(n.attack)
      }
      const every = rage ? 4 : 3
      expect(moves.length).toBeGreaterThan(20)
      for (let i = 0; i + every <= moves.length; i++) expect(moves.slice(i, i + every).filter((m) => m === 'lash'), moves.join(' ')).toHaveLength(1)
      for (let i = 1; i < moves.length; i++) {
        expect(moves[i], moves.join(' ')).not.toBe(moves[i - 1])
        if (moves[i - 1] === 'lash') expect(moves[i]).toBe('glide')
      }
      expect(new Set(moves)).toEqual(new Set(['glide', 'rattle', 'weave', 'lash']))
    }
  })

  it('甩线甩到一半被打断的不算数，醒来接着甩', () => {
    const { w, e } = kite()
    w.immortal = true
    e.kite!.since = 2
    use(w, e, 'lash')
    run(w, 20)
    e.poise = 1
    applyHit(w, e, w.moves.light5, 1, 'light5', hurtbox(e), true)
    w.player.x = 200
    until(w, () => e.act !== null, 500)
    expect(e.act).toBe('lash')
  })

  it('跌破七成五抖下两只沙燕，只有一次；晕着的时候不喊，等醒了再说', () => {
    const { w, e } = kite(60)
    w.immortal = true
    const poke = () => applyHit(w, e, w.moves.light1, 1, 'light1', hurtbox(e), true)
    Object.assign(e, { hp: Math.ceil(e.maxHp * 0.75) + 1, dizzy: 60 })
    poke()
    expect(e).toMatchObject({ act: null, gate: 0 })
    expect(e.dizzy).toBe(60)
    e.dizzy = 0
    poke()
    expect(e).toMatchObject({ act: 'summon', gate: 1 })
    const events = until(w, () => e.act !== 'summon', 120)
    expect(count(events, 'spawn')).toBe(2)
    expect(w.enemies.filter((o) => o.kind === 'swallow')).toHaveLength(2)
    Object.assign(e, { hp: 5, gate: 4, act: null })
    poke()
    expect(e.dying).toBe(true)
    // 倒下时帮手散去，线轴也没了
    expect(w.enemies.filter((o) => o.kind === 'swallow').every((o) => o.state === 'dead')).toBe(true)
  })

  it('关口没闯完，伤害再高也打不倒；晕着的时候被打倒，照样散得干净', () => {
    const { w, e } = kite(60)
    applyHit(w, e, { ...w.moves.light1, damage: 99999 }, 1, 'light1', hurtbox(e), true)
    expect(e).toMatchObject({ hp: 1, dying: false })
    const s = kite(60)
    Object.assign(s.e, { gate: 4, hp: 5, dizzy: 200, y: 0, grounded: true })
    applyHit(s.w, s.e, s.w.moves.light1, 1, 'light1', hurtbox(s.e), true)
    expect(s.e.dying).toBe(true)
    until(s.w, () => s.e.state === 'dead', 200)
  })

  /** 一块平地，没有台子也没有气流，从头打到尾 */
  const duel = (bot: Bot, seed: number) => {
    const w = veteran(17)
    w.luck = seed * 7919
    w.immortal = true
    w.enterStage({ ...dojo, width: 1180, start: 260, spawns: [], steles: [], platforms: [], vents: undefined, power: { hp: 2, damage: 1.8 }, sections: [{ title: '', tip: '', left: 0, right: 1180, boss: true, waves: [[{ kind: 'kite', x: 800 }]] }] })
    let [caught, back] = [0, 0]
    for (let t = 0; t < 60 * 400 && w.run!.phase !== 'won'; t++) {
      w.step(bot(w, t))
      caught += count(w.events, 'caught')
      back += count(w.events, 'spoolBack')
    }
    return { won: w.run!.phase === 'won', caught, back, hurt: w.run!.damageTaken }
  }

  it('没有台子和气流也打得完；会躲的多半拽得住线轴，挨的打远比乱按少', () => {
    for (const seed of [1, 2, 3]) {
      const smart = duel(skilled(careful), seed)
      expect(smart.won).toBe(true)
      expect(smart.caught).toBeGreaterThan(smart.back * 2)
      expect(smart.hurt).toBeLessThan(duel(masher, seed).hurt * 0.4)
    }
  })

  it('拽下来一次掉一颗玉露，灵力从这里来；练武场里不掉', () => {
    for (const real of [true, false]) {
      const w = veteran(17)
      w.immortal = true
      w.enterStage({ ...dojo, width: 1180, start: 260, spawns: real ? [] : [{ kind: 'kite', x: 460 }], steles: [], vents: undefined, sections: real ? [{ title: '', tip: '', left: 0, right: 1180, boss: true, waves: [[{ kind: 'kite', x: 800 }]] }] : [] })
      until(w, () => !!w.boss && w.boss.safe === 0, 300, frame([], ['right']))
      begin(w, w.boss!, 'lash')
      until(w, () => w.spool?.phase === 'stuck', 90)
      w.dews = []
      Object.assign(w.player, { x: w.spool!.x + 60, y: 0, vy: 0, grounded: true, hurt: 0, move: null, hitstop: 0 })
      until(w, () => w.spool?.phase === 'caught', 20, frame(['attack'], ['attack', 'left']))
      expect(w.dews).toHaveLength(+real)
    }
  })

  it('守在无底洞第二十层，会躲会放技能的多半打得过，不会磨太久', () => {
    const times = Array.from({ length: 10 }, (_, i) => i + 1).flatMap((s) => {
      const w = veteran(28, 2, 5)
      Object.assign(w.feats, { grades: { cloud: '乙', ferry: '乙', mural: '乙' }, depth: 15 })
      credit(w)
      train(w)
      w.luck = s * 7919
      w.startDive(20, s * 37)
      expect(w.dive!.floor.stage.sections[0].waves[0][0].kind).toBe('kite')
      w.dive!.picks = 10
      let t = 0
      for (; t < 60 * 300 && !['clear', 'done'].includes(w.dive!.phase); t++) {
        if (w.dive!.phase === 'pick') w.takeBoon(w.dive!.offer[0]) || w.takeBreath()
        w.step(skilled(careful)(w, t))
      }
      return w.dive!.phase === 'clear' ? [t / 60] : []
    })
    // 二十四场里赢二十二场，留足余地
    expect(times.length).toBeGreaterThanOrEqual(7)
    // 赢下来的里头，一半在三分钟以内
    expect(times.sort((a, b) => a - b)[Math.floor(times.length / 2)]).toBeLessThan(180)
  })
})

describe('断线鸢：冲天', () => {
  /** 体力停在 life 成，下一棍就跌破关口。石猴站在正中，没有台子也没有气流 */
  const boss = (gate = 1, life = 0.5, over: Partial<StageDef> = {}) => {
    const w = yard([{ kind: 'kite', x: 640 }], { width: 1120, ...over })
    w.player.x = 560
    w.immortal = true
    const [e] = w.enemies
    Object.assign(e, { gate, hp: Math.ceil(e.maxHp * life) + 1, facing: -1 })
    return { w, e }
  }
  const poke = (w: World, e: Enemy, damage = 12) => applyHit(w, e, { ...w.moves.light1, damage }, 1, 'light1', hurtbox(e), true)
  /** 一棍打下去，等它冲进云里、线轴提到半空 */
  const tug = (gate = 1, life = 0.5, over: Partial<StageDef> = {}) => {
    const s = boss(gate, life, over)
    poke(s.w, s.e)
    expect(s.e.act).toBe('soar')
    const events = until(s.w, () => s.e.actFrame > s.e.windup, 80)
    return { ...s, events }
  }
  /** 让线轴那一片挨一下 */
  const hit = (w: World, heft = 1) => pullSpool(w, spoolBox(w.spool!), heft)
  /** 不停地拽，直到分出胜负 */
  const win = (w: World) => {
    const events: GameEvent[] = []
    for (let i = 0; i < 200 && w.spool?.phase === 'tug'; i++) {
      w.events = []
      hit(w)
      events.push(...w.events, ...run(w, 1))
    }
    return events
  }

  it('跌破五成时强行挣脱眩晕，扎进云里打不到；线轴提到离地 150，体力再低也不会倒下', () => {
    const { w, e } = boss()
    Object.assign(e, { dizzy: 200, y: 0, grounded: true })
    poke(w, e)
    expect(e).toMatchObject({ act: 'soar', dizzy: 0, gate: 2, rage: true })
    const events = until(w, () => e.actFrame > e.windup, 80)
    expect(count(events, 'soaring')).toBe(1)
    expect(e.y).toBeLessThan(-400)
    expect(untouchable(e)).toBe(true)
    expect(w.spool).toMatchObject({ phase: 'tug' })
    expect(-w.spool!.y).toBeCloseTo(TUG_FROM, -1)
    e.gate = 4
    expect(staunch(w, e)).toBe(true)
  })

  it('没人去打，两百多帧后脱手；打中一下往下拽 24，八帧里只算一下', () => {
    const { w } = tug()
    const n = until(w, () => !w.spool, 400).length && w.enemies[0].kite!.rain
    expect(n).toBeTruthy()

    const t = tug()
    let frames = 0
    for (; t.w.spool; frames++) t.w.step(frame())
    expect(frames).toBeGreaterThan(205)
    expect(frames).toBeLessThan(225)

    const s = tug()
    const y = s.w.spool!.y
    expect(hit(s.w)).toBe(true)
    expect(hit(s.w)).toBe(false)
    expect(s.w.spool!.y).toBe(y + TUG_PULL)
    run(s.w, TUG_REST - 1)
    expect(hit(s.w)).toBe(false)
    run(s.w, 1)
    expect(hit(s.w)).toBe(true)
    // 天降巨棍一下顶三下
    run(s.w, TUG_REST)
    const before = s.w.spool!.y
    hit(s.w, 3)
    expect(s.w.spool!.y).toBeCloseTo(before + TUG_PULL * 3)
  })

  it('一开始站在地上够不着，要跳起来打；空中普攻一轮打得中三下；拽低了站着就够得着', () => {
    const { w } = tug()
    const reach = (move: 'light1' | 'light2' | 'air1', y: number) => overlaps(placeBox(w.moves[move].hitbox, w.spool!.x - 50, y, 1), spoolBox(w.spool!))
    expect(reach('light1', 0)).toBe(false)
    expect(reach('light2', 0)).toBe(false)
    expect(reach('air1', -90)).toBe(true)
    // 真的跳起来打一轮
    w.player.x = w.spool!.x - 50
    const events = run(w, 1, frame(['jump']))
    events.push(...until(w, () => w.player.y < -80, 30, frame([], ['jump'])))
    for (let t = 0; t < 60 && !w.player.grounded; t++) events.push(...run(w, 1, frame(t % 4 ? [] : ['attack'], ['attack', 'jump', 'right'])))
    expect(count(events, 'heaved')).toBeGreaterThanOrEqual(3)
    w.spool!.y = -80
    expect(reach('light1', 0)).toBe(true)
  })

  it('拽到地上：它从天上摔到线轴跟前，掉一成不到的体力，躺满 240 帧，掉一颗玉露', () => {
    const { w, e } = tug()
    const hp = e.hp
    const events = win(w)
    expect(count(events, 'reeled')).toBe(1)
    expect(e.hp).toBe(hp - Math.round(e.maxHp * REEL_HURT))
    expect(e.act).toBeNull()
    expect(w.spool!.phase).toBe('caught')
    until(w, () => e.grounded, 60)
    expect(Math.abs(e.x - w.spool!.x)).toBeLessThan(130)
    expect(untouchable(e)).toBe(false)
    let lying = 0
    for (; e.dizzy > 1; lying++) {
      w.step(frame())
      expect(e.y).toBe(0)
    }
    expect(lying).toBeGreaterThanOrEqual(REEL_DAZE - 10)
    run(w, 3)
    expect(w.spool).toBeNull()
  })

  it('拽赢的这一下打不死它；躺着时跌破下一道关口，等醒了再说', () => {
    const last = tug(3, 0.2)
    last.e.hp = 5
    win(last.w)
    expect(last.e).toMatchObject({ hp: 1, dying: false })
    expect(last.e.dizzy).toBeGreaterThan(200)

    // 躺着时把体力打穿三成五和两成：帮手和第二次冲天都等它醒来
    const { w, e } = tug()
    win(w)
    until(w, () => e.grounded, 60)
    poke(w, e, 99999)
    expect(e).toMatchObject({ hp: 1, act: null, gate: 2 })
    expect(e.dizzy).toBeGreaterThan(0)
    e.gate = 3
    poke(w, e)
    expect(e).toMatchObject({ act: null, gate: 3 })
    e.dizzy = 0
    poke(w, e)
    expect(e).toMatchObject({ act: 'soar', gate: 4 })
  })

  it('普通的眩晕留不住它：打空韧性躺着时跌破关口，照样挣脱了往天上冲', () => {
    const { w, e } = boss(3, 0.2)
    Object.assign(e, { dizzy: 120, y: 0, grounded: true })
    poke(w, e)
    expect(e).toMatchObject({ act: 'soar', dizzy: 0 })
  })

  /** 脱手，等纸鸢雨下起来 */
  const slip = (over: Partial<StageDef> = {}) => {
    const s = tug(1, 0.5, over)
    s.w.spool!.y = -TUG_HIGH
    const events = until(s.w, () => !!s.e.kite!.rain, 5)
    expect(count(events, 'slipped')).toBe(1)
    return s
  }

  it('脱手：四排小纸鸢往下扎，站着不动总要挨几下，跳起来也躲不过', () => {
    let hurts = 0
    for (const jump of [false, true]) {
      const { w, e } = slip()
      const events = until(w, () => !e.kite!.rain, 400, jump ? frame([], ['jump']) : frame())
      expect(count(events, 'rowDive')).toBe(ROWS)
      hurts += count(events, 'playerHit')
    }
    expect(hurts).toBeGreaterThanOrEqual(2)
    // 正扎下来的时候人在半空也一样
    const { w, e } = slip()
    run(w, ROW_WARN - 14)
    w.player.x = e.kite!.rain!.gaps[0] + 140
    const events = run(w, 1, frame(['jump'])).concat(run(w, 26, frame([], ['jump'])))
    expect(count(events, 'playerHit')).toBe(1)
  })

  it('每排的缺口离上一个不远不近，都在场子里；看着缺口走过去，一下都不挨', () => {
    for (const x of [60, 300, 560, 800, 1060]) {
      const { w, e } = slip()
      w.player.x = x
      let prev = x
      let hurt = 0
      const seen: number[] = []
      for (let t = 0; t < 400 && e.kite!.rain; t++) {
        const { gaps, t: age } = e.kite!.rain!
        const row = Math.min(gaps.length - 1, Math.floor(Math.max(0, age - ROW_WARN - ROW_DIVE - 1) / ROW_EVERY) + (age > ROW_WARN + ROW_DIVE ? 1 : 0))
        const gap = gaps[row]
        // 只用走的，不跑不闪
        const to = gap === undefined || Math.abs(gap - w.player.x) < 10 ? [] : [gap > w.player.x ? 'right' : 'left'] as Button[]
        w.step(frame([], to))
        hurt += count(w.events, 'playerHit')
        if (e.kite!.rain && e.kite!.rain.gaps.length > seen.length) {
          const at = e.kite!.rain.gaps[seen.length]
          expect(Math.abs(at - prev), `${x}`).toBeLessThanOrEqual(GAP_FAR)
          expect(Math.abs(at - prev), `${x}`).toBeGreaterThan(30)
          expect(at).toBeGreaterThanOrEqual(w.minX + ROW_GAP / 2)
          expect(at).toBeLessThanOrEqual(w.maxX - ROW_GAP / 2)
          seen.push(at)
          prev = at
        }
      }
      expect(seen, `${x}`).toHaveLength(ROWS)
      expect(hurt, `${x}`).toBe(0)
    }
  })

  it('扎完它落回原来的高度，照常打', () => {
    const { w, e } = slip()
    until(w, () => e.act !== 'soar', 500)
    e.cooldown = 9999
    run(w, 40)
    expect(Math.abs(e.y + enemyDefs.kite.hover!)).toBeLessThan(12)
    expect(untouchable(e)).toBe(false)
    expect(w.spool).toBeNull()
  })

  it('阵风把线轴吹得左右晃，最远偏四十；它发怒后阵风来得更勤，没有风的场地照样没风', () => {
    const { w } = tug()
    const { from } = w.spool!
    blow(w, 1)
    run(w, 60)
    expect(w.spool!.x - from).toBeGreaterThan(30)
    expect(w.spool!.x - from).toBeLessThan(50)

    const gusts = (rage: boolean, gust?: number) => {
      const s = new World(undefined, undefined, [])
      s.enterStage({ ...gusty(gust), sections: [{ title: '', tip: '', left: 0, right: 1400, gust, waves: [[{ kind: 'kite', x: 1200 }]] }] })
      s.immortal = true
      until(s, () => !!s.boss, 300, frame([], ['right']))
      Object.assign(s.boss!, { rage, gate: 4 })
      return count(run(s, 1850), 'gust')
    }
    expect(gusts(false, 480)).toBe(3)
    expect(gusts(true, 480)).toBe(6)
    expect(gusts(true)).toBe(0)
  })

  it('跌破三成五抖下一只风囊鼬和两只沙燕，各站各的，不叠在一起', () => {
    const { w, e } = boss(2, 0.35)
    poke(w, e)
    expect(e.act).toBe('summon')
    e.summons = 2
    until(w, () => w.enemies.length > 1, 90)
    const crew = w.enemies.slice(1)
    expect(crew.map((o) => o.kind).sort()).toEqual(['swallow', 'swallow', 'weasel'])
    const xs = crew.map((o) => o.x).sort((a, b) => a - b)
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(60)
  })

  it('正在抖帮手、正往天上冲的时候又跌破一道，先把手上这招做完', () => {
    const { w, e } = boss(0, 0.75)
    poke(w, e)
    expect(e.act).toBe('summon')
    Object.assign(e, { safe: 0, poise: 99999 })
    poke(w, e, 1200)
    expect(e.act).toBe('summon')
    until(w, () => e.act !== 'summon', 120)
    expect(w.enemies).toHaveLength(3)
  })

  it('俯冲撞到人的那一下，被荆棘反震得跌破关口，也接得上', () => {
    const w = veteran(20)
    w.startDive(20, 37)
    w.dive!.picks = 0
    until(w, () => !!w.boss && w.boss.safe === 0, 600)
    const e = w.boss!
    w.immortal = true
    w.dive!.boons.thorns = 3
    Object.assign(e, { gate: 1, hp: Math.ceil(e.maxHp * 0.5) + 1, shield: 0 })
    begin(w, e, 'glide')
    until(w, () => e.act === 'soar', 200)
    expect(until(w, () => e.actFrame > e.windup, 80).some((n) => n.type === 'soaring')).toBe(true)
  })

  describe('发怒之后', () => {
    const angry = (id: AttackId) => {
      const w = yard([{ kind: 'kite', x: 760 }], { width: 1120 })
      w.player.x = 560
      const [e] = w.enemies
      Object.assign(e, { rage: true, gate: 4, facing: -1 })
      begin(w, e, id)
      return { w, e }
    }

    it('俯冲一去一回两趟，第二趟从另一边来，锁死之后留的时间一样长；两趟都跳得过', () => {
      const { w, e } = angry('glide')
      const first = e.facing
      w.immortal = true
      until(w, () => e.kite!.again, 200)
      expect(e.facing).toBe(-first)
      expect(e.windup).toBeGreaterThanOrEqual(GLIDE_LOCK + 4)
      const events = until(w, () => e.act !== 'glide', 200)
      expect(count(events, 'foeSwing')).toBe(1)

      // 每一趟都在它冲到头顶之前二十帧上下起跳
      const s = angry('glide')
      const seen: GameEvent[] = []
      for (let t = 0; t < 300 && s.e.act === 'glide'; t++) {
        const wait = Math.max(0, s.e.windup - s.e.actFrame) + ((s.w.player.x - s.e.x) * s.e.facing) / GLIDE_SPEED
        const up = !s.w.player.grounded || (wait <= 20 && wait > 12)
        s.w.step(frame(up && s.w.player.grounded ? ['jump'] : [], up ? ['jump'] : []))
        seen.push(...s.w.events)
      }
      expect(count(seen, 'foeSwing')).toBe(2)
      expect(count(seen, 'playerHit')).toBe(0)
    })

    it('没发怒时俯冲只有一趟，穿拱也不抖纸鸢', () => {
      for (const id of ['glide', 'weave'] as const) {
        const { w, e } = angry(id)
        e.rage = false
        w.immortal = true
        const events = until(w, () => e.act !== id, 300)
        expect(count(events, 'foeSwing')).toBe(1)
        expect(count(events, 'shed')).toBe(0)
      }
    })

    it('穿拱钻到一半往拱洞里抖下一片：站着不动躲不掉，让半步或者打回去就没事', () => {
      const play = (move: (w: World) => ReturnType<typeof frame>) => {
        const { w, e } = angry('weave')
        run(w, e.windup)
        w.player.x = e.aimX + ARCH_GAP / 2
        const events: GameEvent[] = []
        for (let t = 0; t < 200; t++) {
          w.step(move(w))
          events.push(...w.events)
          if (e.act !== 'weave') e.cooldown = 9999
        }
        return events
      }
      const still = play(() => frame())
      expect(count(still, 'shed')).toBe(1)
      expect(count(still, 'playerHit')).toBe(1)
      const aside = play((w) => {
        const s = w.shots[0]
        return s && Math.abs(s.x - w.player.x) < 42 ? frame([], ['right']) : frame()
      })
      expect(count(aside, 'playerHit')).toBe(0)
      // 让开半步，再转身一棍
      const back = play((w) => {
        const s = w.shots[0]
        if (!s || s.reflected) return frame()
        const gap = w.player.x - s.x
        if (gap < 42) return frame([], ['right'])
        return s.y > -110 ? frame(['attack'], ['attack', 'left']) : frame()
      })
      expect(count(back, 'reflect')).toBe(1)
      expect(count(back, 'playerHit')).toBe(0)
    })
  })

  /** 在一块平地上从头打到尾，数一数冲天几次、结果如何 */
  const duel = (bot: Bot, seed: number, boost = 1) => {
    const w = veteran(17)
    w.luck = seed * 7919
    w.immortal = true
    w.stats.attack = (1 + w.stats.attack) * boost - 1
    w.enterStage({ ...dojo, width: 1180, start: 260, spawns: [], steles: [], platforms: [], vents: undefined, power: { hp: 2, damage: 1.8 }, sections: [{ title: '', tip: '', left: 0, right: 1180, boss: true, waves: [[{ kind: 'kite', x: 800 }]] }] })
    const all: GameEvent[] = []
    for (let t = 0; t < 60 * 400 && w.run!.phase !== 'won'; t++) {
      w.step(bot(w, t))
      all.push(...w.events.filter((e) => e.type === 'soaring' || e.type === 'reeled'))
    }
    expect(w.run!.phase).toBe('won')
    return { soared: count(all, 'soaring'), reeled: count(all, 'reeled') }
  }

  it('正常打见到两次冲天，会躲的多半拽得赢；伤害高得离谱，也至少见到一次', () => {
    let reeled = 0
    for (const seed of [1, 2, 3]) {
      const smart = duel(skilled(careful), seed)
      expect(smart.soared).toBe(2)
      reeled += smart.reeled
      expect(duel(masher, seed).soared).toBe(2)
      expect(duel(skilled(careful), seed, 60).soared).toBeGreaterThanOrEqual(1)
    }
    expect(reeled).toBeGreaterThanOrEqual(4)
  })
})

describe('断线鸢：岭上露一面', () => {
  const encounter: StageDef = {
    ...dojo, width: 2600, start: 260, spawns: [], steles: [], vents: undefined,
    sections: [
      { title: '', tip: '', left: 0, right: 1180, waves: [[{ kind: 'kite', x: 800, flees: true }]] },
      { title: '', tip: '', left: 1400, right: 2580, waves: [[{ kind: 'shroom', x: 2200 }]] },
    ],
  }
  const meet = (stage = encounter) => {
    const w = new World(undefined, undefined, [])
    w.enterStage(stage)
    w.immortal = true
    until(w, () => !!w.boss && w.boss.safe === 0, 400, frame([], ['right']))
    return { w, e: w.boss! }
  }
  const beat = (w: World, e: Enemy) => {
    w.events = []
    applyHit(w, e, { ...w.moves.light1, damage: 99999 }, 1, 'light1', hurtbox(e), true)
    return [...w.events]
  }

  it('体力只有三成，不发怒也没有关口，只会俯冲、抖节、甩线，每三招照样甩一次', () => {
    const { w, e } = meet()
    expect(e.maxHp).toBe(Math.round(enemyDefs.kite.hp * 0.3))
    applyHit(w, e, { ...w.moves.light1, damage: e.maxHp * 0.8 }, 1, 'light1', hurtbox(e), true)
    expect(e).toMatchObject({ rage: false, act: null, dying: false })
    const moves = run(w, 60 * 60).flatMap((n) => (n.type === 'windup' && n.enemy === e.id ? [n.attack] : []))
    expect(new Set(moves)).toEqual(new Set(['glide', 'rattle', 'lash']))
    for (let i = 0; i + 3 <= moves.length; i++) expect(moves.slice(i, i + 3)).toContain('lash')
  })

  it('体力打空就飞走：不给经验和灵砂，不记图谱和击杀，不清场也不放慢动作，抖落一件良品或灵品', () => {
    const { w, e } = meet()
    addEnemy(w, { kind: 'swallow', x: 500 })
    addEnemy(w, { kind: 'shroom', x: 600 })
    const { xp, level } = w.hero
    const sand = w.bag.sand
    const events = beat(w, e)
    expect(count(events, 'fled')).toBe(1)
    expect(count(events, 'kill') + count(events, 'bossDown') + count(events, 'sand')).toBe(0)
    expect(w.slow).toBe(0)
    expect(untouchable(e)).toBe(true)
    const y = e.y
    const rest = until(w, () => e.state === 'dead', AWAY_FRAMES + 12)
    expect(count(rest, 'felled')).toBe(0)
    expect(e.y).toBeLessThan(y - 200)
    // 沙燕跟着飞走，站在地上的留下来接着打
    expect(w.enemies.filter((o) => o.state !== 'dead').map((o) => o.kind)).toEqual(['shroom'])
    expect(w.hero).toMatchObject({ xp, level })
    expect(w.bag.sand).toBe(sand)
    expect(w.run!.kills).toBe(0)
    expect(w.feats.hunts.kite ?? 0).toBe(0)
    const got = [...w.loot.map((n) => n.item), ...w.bag.items]
    expect(got).toHaveLength(1)
    expect([1, 2]).toContain(got[0].rarity)
  })

  it('打跑了这一段才算清完，接着往前走；线轴和它抖下来的纸鸢一起没了', () => {
    const { w, e } = meet()
    begin(w, e, 'rattle')
    run(w, 60)
    expect(w.shots.length).toBeGreaterThan(0)
    beat(w, e)
    expect(w.shots).toHaveLength(0)
    expect(w.spool).toBeNull()
    run(w, 30)
    expect(w.run!.section).toBe(0)
    until(w, () => w.run!.section === 1, 200)
    expect(w.run!.phase).toBe('travel')
  })

  it('倒下重来，不会多掉一件；灼烧烧空体力也一样是飞走', () => {
    const { w, e } = meet()
    beat(w, e)
    run(w, 5)
    expect(w.loot).toHaveLength(1)
    w.restart()
    expect(w.bag.items).toHaveLength(1)
    until(w, () => !!w.boss && w.boss.safe === 0, 400, frame([], ['right']))
    beat(w, w.boss!)
    expect(w.loot).toHaveLength(0)

    const s = meet()
    s.e.hp = 1
    kill(s.w, s.e, 1)
    expect(s.e).toMatchObject({ away: AWAY_FRAMES })
  })

  it('露一面的品质：良品七成上下，不出凡品和仙品，关卡的福缘不算在内', () => {
    const { w, e } = meet({ ...encounter, fortune: 3 })
    for (let i = 0; i < 2000; i++) dropKeepsake(w, e)
    const share = [0, 1, 2, 3].map((r) => w.loot.filter((n) => n.item.rarity === r).length / 2000)
    expect(share[0] + share[3]).toBe(0)
    expect(share[1]).toBeGreaterThan(0.66)
    expect(share[1]).toBeLessThan(0.74)
  })
})

describe('第四关套装', () => {
  function dress(theme: Theme, pieces: number, spawns: Spawn[] = []) {
    const w = new World(undefined, undefined, spawns)
    Object.assign(w.stage, { vents: undefined, steles: [] })
    w.aggro = false
    const bag = newBag()
    slots.slice(0, pieces).forEach((slot, i) => (bag.worn[slot] = forge(i + 1, theme, 0, () => 0.5, slot)))
    w.useBag(bag)
    // 会心带随机，装备自带的伤害也先去掉，只看套装
    Object.assign(w.stats, { crit: 0, attack: 0, critDamage: 0 })
    w.player.hp = w.maxHp
    w.player.x = 940
    return w
  }
  const hits = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'hit' ? [e] : []))
  const tap = (w: World, key: Button, n: number, hold: Button[] = []) => run(w, 1, frame([key], [key, ...hold])).concat(run(w, n, frame([], hold)))
  /** 停在半空，不让它落地 */
  const hang = (w: World, y = -300) => Object.assign(w.player, { y, vy: 0, grounded: false })

  it('五种敌人各掉各的一套，牵线童以外都能当妖将，名字不重样', () => {
    for (const kind of ['swallow', 'weasel', 'flyer', 'bamboo', 'kite'] as const) {
      expect(enemyDefs[kind].drop!.theme).toBe(kind)
      expect(themes).toContain(kind)
    }
    for (const kind of ['swallow', 'weasel', 'bamboo'] as const) expect(enemyDefs[kind].squad!.meek, kind).toBeUndefined()
    expect(enemyDefs.flyer.squad!.meek).toBe(true)
    const names = themes.flatMap((t) => Object.values(themeDefs[t].items))
    expect(new Set(names).size).toBe(names.length)
    expect(new Set(themes.map((t) => themeDefs[t].name)).size).toBe(themes.length)
  })

  describe('沙燕', () => {
    /** 跳起来，要不要二段跳，然后连打几下 */
    const strike = (pieces: number, double: boolean, blows = 1) => {
      const w = dress('swallow', pieces, [{ kind: 'dummy', x: 1000 }])
      tap(w, 'jump', 10, ['jump'])
      if (double) tap(w, 'jump', 4, ['jump'])
      Object.assign(w.enemies[0], { y: w.player.y, grounded: false, vy: 0, bound: 200 })
      const events: GameEvent[] = []
      for (let i = 0; i < blows; i++) events.push(...tap(w, 'attack', 13))
      return hits(events).map((e) => [e.move, e.damage])
    }

    it('两件：二段跳之后的头一击多四成，第二下、没二段跳的都不加', () => {
      const [plain] = strike(1, true)
      const [first, second] = strike(2, true, 2)
      expect(first[0]).toBe('air1')
      expect(Number(first[1]) / Number(plain[1])).toBeCloseTo(1 + setPower.swallow.hop, 1)
      const [, usual] = strike(1, true, 2)
      expect(second).toEqual(usual)
      expect(strike(2, false)).toEqual(strike(1, false))
    })

    it('两件：没出手就落了地，这一下就不算了', () => {
      const w = dress('swallow', 2, [{ kind: 'dummy', x: 1000 }])
      tap(w, 'jump', 10, ['jump'])
      tap(w, 'jump', 4, ['jump'])
      expect(w.craft.hop).toBe('ready')
      until(w, () => w.player.grounded, 120)
      expect(hits(tap(w, 'attack', 10))[0].damage).toBe(defaultMoves.light1.damage)
    })

    it('四件：离地可以闪两次，落地才补满；三件只有一次，地上照旧要等冷却', () => {
      const dashes = (pieces: number) => {
        const w = dress('swallow', pieces)
        // 一直吊在半空，不让它落地
        const events = [1, 2, 3].flatMap(() => {
          hang(w)
          return tap(w, 'dodge', 22)
        })
        return { w, n: count(events, 'dodge') }
      }
      expect(dashes(3).n).toBe(1)
      const { w, n } = dashes(4)
      expect(n).toBe(2)
      until(w, () => w.player.grounded, 200)
      run(w, 40)
      expect(w.player.grounded).toBe(true)
      hang(w)
      expect(count([...tap(w, 'dodge', 22), ...tap(w, 'dodge', 22)], 'dodge')).toBe(2)
      const g = dress('swallow', 4)
      expect(count([...tap(g, 'dodge', 22), ...tap(g, 'dodge', 5)], 'dodge')).toBe(1)
    })

    it('四件：闪身穿过的敌人各划一下，一次闪身只划一回；没穿过的不算', () => {
      const w = dress('swallow', 4, [{ kind: 'dummy', x: 1000 }, { kind: 'dummy', x: 1050 }, { kind: 'dummy', x: 1400 }])
      const events = tap(w, 'dodge', 22, ['right'])
      expect(hits(events).map((e) => e.damage)).toEqual([setPower.swallow.graze, setPower.swallow.graze])
      expect(count(events, 'graze')).toBe(2)
      expect(new Set(hits(events).map((e) => e.enemy)).size).toBe(2)
      expect(count(tap(dress('swallow', 3, [{ kind: 'dummy', x: 1000 }]), 'dodge', 22, ['right']), 'hit')).toBe(0)
    })
  })

  describe('风囊', () => {
    const stab = (w: World) => {
      w.player.running = true
      return run(w, 1, frame(['attack'], ['attack', 'right'])).concat(run(w, 14, frame([], ['right'])))
    }

    it('两件：奔跑突刺多四成，普攻不变', () => {
      const thrust = (pieces: number) => hits(stab(dress('weasel', pieces, [{ kind: 'dummy', x: 1060 }]))).find((e) => e.move === 'thrust')!.damage
      expect(thrust(2)).toBe(Math.round(thrust(1) * (1 + setPower.weasel.thrust)))
      expect(hits(tap(dress('weasel', 2, [{ kind: 'dummy', x: 1000 }]), 'attack', 10))[0].damage).toBe(defaultMoves.light1.damage)
    })

    it('四件：身前 260 以内的都被吹飞，身后和更远的没事；九十帧里只刮一回', () => {
      const s = dress('weasel', 4, [{ kind: 'dummy', x: 1150 }, { kind: 'dummy', x: 1190 }, { kind: 'dummy', x: 1330 }, { kind: 'dummy', x: 860 }])
      s.player.running = true
      const blown = run(s, 7, frame(['attack'], ['attack', 'right']))
      expect(count(blown, 'squall')).toBe(1)
      expect(s.enemies.map((e) => e.gusted)).toEqual([1, 1, 0, 0])
      expect(s.enemies.slice(0, 2).every((e) => !e.grounded && e.vx > 5)).toBe(true)
      expect(hits(blown).filter((e) => e.damage === setPower.weasel.gale)).toHaveLength(2)
      until(s, () => s.player.move === null, 60)
      s.player.running = true
      expect(count(stab(s), 'squall')).toBe(0)
      run(s, setPower.weasel.rest)
      s.player.running = true
      expect(count(stab(s), 'squall')).toBe(1)
    })

    it('四件：吹飞的撞上同伙，两边都受伤，不用等阵风；每次浮空只撞一回', () => {
      const w = dress('weasel', 4, [{ kind: 'shroom', x: 1190 }, { kind: 'shroom', x: 1300 }])
      w.player.running = true
      const events = run(w, 1, frame(['attack'], ['attack', 'right'])).concat(run(w, 40))
      expect(count(events, 'lend')).toBe(1)
      expect(hits(events).some((e) => e.enemy === w.enemies[1].id)).toBe(true)
      expect(blowing(w)).toBe(0)
      const s = dress('weasel', 3, [{ kind: 'shroom', x: 1190 }, { kind: 'shroom', x: 1300 }])
      s.player.running = true
      expect(count(run(s, 1, frame(['attack'], ['attack', 'right'])).concat(run(s, 40)), 'lend')).toBe(0)
    })

    it('四件：吹不动 Boss，只掉血', () => {
      const w = dress('weasel', 4, [{ kind: 'bell', x: 1150 }])
      w.aggro = true
      w.enemies[0].cooldown = 9999
      w.player.running = true
      run(w, 7, frame(['attack'], ['attack', 'right']))
      expect(w.enemies[0]).toMatchObject({ grounded: true, gusted: 0 })
      expect(w.enemies[0].hp).toBeLessThan(w.enemies[0].maxHp)
    })
  })

  describe('牵线', () => {
    it('两件：连击多等一秒才断', () => {
      const wait = (pieces: number) => {
        const w = dress('flyer', pieces, [{ kind: 'dummy', x: 1000 }])
        tap(w, 'attack', 8)
        expect(w.combo.hits).toBe(1)
        let n = 0
        for (; w.combo.hits > 0; n++) run(w, 1)
        return n
      }
      expect(wait(2) - wait(1)).toBe(setPower.flyer.linger)
    })

    it('四件：纸鹰跟在身后，每六秒扑一次最近的敌人，扑完飞回来；够不着的不扑', () => {
      const w = dress('flyer', 4, [{ kind: 'dummy', x: 1160 }, { kind: 'dummy', x: 1290 }])
      run(w, 60)
      const h = w.craft.hawk!
      expect(Math.hypot(h.x - w.player.x, h.y - w.player.y)).toBeLessThan(150)
      const events = run(w, setPower.flyer.every * 2 + 40)
      expect(count(events, 'petHit')).toBe(2)
      expect(hits(events).map((e) => [e.enemy, e.damage])).toEqual([[w.enemies[0].id, setPower.flyer.hawk], [w.enemies[0].id, setPower.flyer.hawk]])
      expect(Math.hypot(h.x - w.player.x, h.y - w.player.y)).toBeLessThan(200)
      const far = dress('flyer', 4, [{ kind: 'dummy', x: 940 + setPower.flyer.reach + 20 }])
      expect(count(run(far, setPower.flyer.every + 60), 'petDive')).toBe(0)
      expect(dress('flyer', 3).craft.hawk).toBeNull()
    })

    it('四件：牵线童的线割不到它；变身时飞走，变回来再跟上', () => {
      const w = dress('flyer', 4)
      run(w, 5)
      expect(w.craft.hawk).not.toBeNull()
      w.hero.fury = 100
      w.freeCast = true
      const events = run(w, 1, frame(['shift'])).concat(run(w, 4))
      expect(w.form).not.toBeNull()
      expect(w.craft.hawk).toBeNull()
      expect(count(events, 'hawkLost')).toBe(1)
      run(w, 60)
      run(w, 1, frame(['shift']))
      until(w, () => w.form === null, 1200)
      run(w, 2)
      expect(w.craft.hawk).not.toBeNull()
    })
  })

  describe('竹骨', () => {
    it('两件：撼岳多三成，别的不变', () => {
      const cleave = (pieces: number) => {
        const w = dress('bamboo', pieces, [{ kind: 'dummy', x: 1040 }])
        w.freeCast = true
        w.hero.ranks.cleave = 1
        return hits(tap(w, 'cleave', 60)).find((e) => e.move === 'cleave' && e.final)!.damage
      }
      expect(cleave(2) / cleave(1)).toBeCloseTo(1 + setPower.bamboo.cleave, 1)
      expect(hits(tap(dress('bamboo', 2, [{ kind: 'dummy', x: 1000 }]), 'attack', 10))[0].damage).toBe(defaultMoves.light1.damage)
    })

    /** 一棍打破苔石魈的霸体 */
    const crack = (pieces: number) => {
      const w = dress('bamboo', pieces, [{ kind: 'brute', x: 1000 }, { kind: 'brute', x: 1110 }, { kind: 'shroom', x: 860 }, { kind: 'shroom', x: 1230 }])
      w.aggro = true
      for (const e of w.enemies) Object.assign(e, { cooldown: 9999, alert: true })
      w.enemies[0].poise = 1
      return { w, events: tap(w, 'attack', 30) }
    }

    it('四件：打破霸体，左右一百六以内蹿出竹刺，刚破的那只也挨一下；三件没有', () => {
      const { w, events } = crack(4)
      expect(count(events, 'spikes')).toBe(1)
      const pricked = hits(events).filter((e) => e.damage === setPower.bamboo.spikes).map((e) => w.enemies.findIndex((o) => o.id === e.enemy))
      expect(pricked.sort()).toEqual([0, 1, 2])
      expect(count(crack(3).events, 'spikes')).toBe(0)
    })

    it('四件：竹刺自己把别的霸体扎破了，不会接着再蹿一圈；歇够了才有下一回', () => {
      const w = dress('bamboo', 4, [{ kind: 'brute', x: 1000 }, { kind: 'brute', x: 1110 }])
      w.aggro = true
      for (const e of w.enemies) Object.assign(e, { cooldown: 9999, alert: true, poise: 1 })
      const events = tap(w, 'attack', 60)
      expect(count(events, 'poiseBreak')).toBe(2)
      expect(count(events, 'spikes')).toBe(1)
      // 歇着的时候别让它们还手
      w.aggro = false
      run(w, setPower.bamboo.rest + 60)
      expect(w.craft.spikeRest).toBe(0)
      w.aggro = true
      const [e] = w.enemies
      Object.assign(e, { x: w.player.x + 60, poise: 1, state: 'idle', stun: 0, y: 0, vy: 0, grounded: true, safe: 0, act: null, cooldown: 9999, calm: 0 })
      w.player.facing = 1
      expect(count(tap(w, 'attack', 20), 'spikes')).toBe(1)
    })
  })

  describe('龙鸢', () => {
    it('两件：怒气攒满的时候多一成五，差一点都不算', () => {
      const hit = (pieces: number, fury: number) => {
        const w = dress('kite', pieces, [{ kind: 'dummy', x: 1000 }])
        w.moves.light1.damage = 100
        w.hero.fury = fury
        return hits(tap(w, 'attack', 8))[0].damage
      }
      expect(hit(2, MAX_FURY)).toBe(Math.round(100 * (1 + setPower.kite.fury)))
      expect(hit(2, MAX_FURY - 1)).toBe(100)
      expect(hit(1, MAX_FURY)).toBe(100)
    })

    /** 吊在半空一直按普攻，看看打出了哪几下 */
    const flurry = (pieces: number, frames = 150) => {
      const w = dress('kite', pieces, [{ kind: 'dummy', x: 1000 }, { kind: 'dummy', x: 860 }])
      const [e] = w.enemies
      const events: GameEvent[] = []
      hang(w, -200)
      for (let t = 0; t < frames; t++) {
        hang(w, -200)
        Object.assign(e, { x: 1000, y: -200, grounded: false, vy: 0, vx: 0, bound: 200 })
        events.push(...run(w, 1, frame(t % 4 ? [] : ['attack'], ['attack'])))
      }
      return { w, events, swings: events.flatMap((n) => (n.type === 'swing' ? [n.move] : [])), hits: hits(events).filter((n) => n.enemy === e.id) }
    }

    it('四件：打完三下还能再来一轮，第二轮多五成；每次离地只多一轮', () => {
      expect(flurry(3).swings).toEqual(['air1', 'air2', 'air3'])
      const { swings, hits: got } = flurry(4)
      expect(swings).toEqual(['air1', 'air2', 'air3', 'air1', 'air2', 'air3'])
      const of = (move: MoveId) => got.filter((n) => n.move === move && n.final).map((n) => n.damage)
      for (const move of ['air1', 'air2'] as const) {
        const [first, second] = of(move)
        expect(second / first, move).toBeCloseTo(1.5, 1)
      }
    })

    it('四件：第二轮末一下把左右一百三以内的卷上天，站在地上的也卷；头一轮不卷', () => {
      const { events } = flurry(4)
      expect(count(events, 'whirlUp')).toBe(1)
      expect(events.findIndex((n) => n.type === 'whirlUp')).toBeGreaterThan(events.map((n) => n.type === 'swing').lastIndexOf(true))
      const w = dress('kite', 4, [{ kind: 'dummy', x: 1000 }, { kind: 'dummy', x: 850 }, { kind: 'dummy', x: 1160 }])
      hang(w, -80)
      Object.assign(w.craft, { ready: true })
      Object.assign(w.player, { move: null })
      const seen: GameEvent[] = []
      for (let t = 0; t < 80 && !seen.some((n) => n.type === 'whirlUp'); t++) {
        hang(w, -80)
        seen.push(...run(w, 1, frame(t % 4 ? [] : ['attack'], ['attack'])))
      }
      expect(count(seen, 'whirlUp')).toBe(1)
      expect(w.enemies.slice(0, 2).every((e) => !e.grounded && e.vy < -5)).toBe(true)
      expect(w.enemies[2].grounded).toBe(true)
      expect(blowing(w)).toBe(0)
    })

    it('四件：落了地，下一次离地又有一轮；打到一半落地不会留到下回', () => {
      const w = dress('kite', 4)
      const round = () => {
        const swings: MoveId[] = []
        for (let t = 0; t < 150; t++) {
          hang(w, -200)
          for (const n of run(w, 1, frame(t % 4 ? [] : ['attack'], ['attack']))) if (n.type === 'swing') swings.push(n.move)
        }
        until(w, () => w.player.grounded, 200)
        run(w, 30)
        return swings.length
      }
      expect(round()).toBe(6)
      expect(round()).toBe(6)
      expect(w.craft).toMatchObject({ ready: false, spent: false, encore: false })
    })
  })

  it('重来、换场地，这些零碎都清干净', () => {
    const w = dress('flyer', 4)
    run(w, 5)
    Object.assign(w.craft, { hop: 'ready', dashed: true, ready: true, spikeRest: 50, spikes: [{ x: 1, age: 1 }] })
    w.reset()
    expect(w.craft).toEqual(newCraft())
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

  it('沙燕从第十三层起出现，一波最多三只，也能当妖将', () => {
    const waves = floors.flatMap((f) => f.stage.sections[0].waves.map((wave) => ({ depth: f.depth, birds: wave.filter((s) => s.kind === 'swallow') }))).filter((n) => n.birds.length > 0)
    expect(Math.min(...waves.map((n) => n.depth))).toBe(13)
    expect(Math.max(...waves.map((n) => n.birds.length))).toBe(3)
    expect(waves.flatMap((n) => n.birds).some((s) => s.elite)).toBe(true)
  })

  it('风囊鼬从第十四层、牵线童从第十六层、篾骨将从第十八层起出现，一波各最多一只，只有牵线童当不了妖将；四种混着来也不超过五只', () => {
    const mixed = floors.flatMap((f) => f.stage.sections[0].waves).filter((wave) => new Set(wave.map((s) => s.kind).filter((k) => ['swallow', 'weasel', 'flyer', 'bamboo'].includes(k))).size >= 2)
    expect(mixed.length).toBeGreaterThan(50)
    for (const wave of mixed) expect(wave.length).toBeLessThanOrEqual(5)
    for (const [kind, from] of [['weasel', 14], ['flyer', 16], ['bamboo', 18]] as const) {
      const waves = floors.flatMap((f) => f.stage.sections[0].waves.map((wave) => ({ depth: f.depth, mine: wave.filter((s) => s.kind === kind) }))).filter((n) => n.mine.length > 0)
      expect(Math.min(...waves.map((n) => n.depth)), kind).toBe(from)
      expect(Math.max(...waves.map((n) => n.mine.length)), kind).toBe(1)
      expect(waves.flatMap((n) => n.mine).some((s) => s.elite), kind).toBe(kind !== 'flyer')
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
