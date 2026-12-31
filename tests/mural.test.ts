import { describe, expect, it } from 'vitest'
import { floorAt } from '../src/core/abyss'
import { attackPhase, begin, isExposed } from '../src/core/ai'
import { attacks, DIG_FRAMES, LURK_CREEP, LURK_LOCK, SHUT_DAZE, type AttackId } from '../src/core/attacks'
import { BRUSH_POOL, glyphs, glyphSpan, HENG, INK_FULL, PARCH_DAZE, PARCH_WAIT, SHU, STROKE_LOCK, strokesLocked, type GlyphId } from '../src/core/brush'
import { BAFFLE_DAZE, BAFFLE_REST, copies, copySpan, LEAP_FRAMES, MEMO_FRAMES, WATCH_RANGE, type CopyId } from '../src/core/copying'
import { enemyDefs, type Enemy, type EnemyKind, type Spawn } from '../src/core/enemies'
import { PINCH, REFUND_TIMES } from '../src/core/foe-attacks'
import { credit } from '../src/core/feats'
import { forge, newBag, setPower, slots, themeDefs, themes, totalStats, type Theme } from '../src/core/gear'
import { MEND_HP, OUTLINE_FRAMES } from '../src/core/guards'
import type { Button } from '../src/core/input'
import { defaultMoves } from '../src/core/moves'
import {
  INK_DODGE, INK_WALK, inkAt, LEAK_FRAMES, mired, pour, PUDDLE_HALF, PUDDLE_LIFE, PUDDLE_MAX, PUDDLE_MERGE, SLAM_REACH, SPLASH_DAMAGE, SPLASH_REACH, SWAT_REACH,
} from '../src/core/puddles'
import { maxHp, type SkillId } from '../src/core/skills'
import { cloudTerrace, dojo, gradeRun, journey, lanternMural, stages, sunkenFerry, type StageDef } from '../src/core/stage'
import { isBrewing, isFlat, isSunk, RESPAWN_FRAMES, untouchable, World, type GameEvent } from '../src/core/world'
import { BITE, BITE_DAZE, CROSSED_LIFE, DOT_HEIGHT, HIGH_BAND, isRinged, LOW_BAND, PASS_WARN, PASSES, RING_AT, WYRM_FUSE, wyrmBox } from '../src/core/wyrm'
import { careful, frame, masher, skilled, veteran, stroll, train, type Bot } from './bots'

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

const has = (events: GameEvent[], type: GameEvent['type']) => events.some((e) => e.type === type)
const count = (events: GameEvent[], type: GameEvent['type']) => events.filter((e) => e.type === type).length

/** 玩家站在 1000 面朝右，小怪在指定距离外，暂时不会自己出手 */
function face(kind: EnemyKind, gap: number, extra: Spawn[] = []) {
  const w = new World(undefined, undefined, [{ kind, x: 1000 + gap }, ...extra])
  w.player.x = 1000
  for (const e of w.enemies) Object.assign(e, { cooldown: 9999, alert: true, facing: e.x >= 1000 ? -1 : 1 })
  return { w, e: w.enemies[0] }
}

/** 空场地 */
function yard(x = 1000) {
  const w = new World(undefined, undefined, [])
  w.player.x = x
  return w
}

const use = (e: Enemy, act: AttackId, windup = 20) => Object.assign(e, { act, actFrame: 0, windup, struck: false, aimX: e.x })
const pools = (w: World) => w.puddles.map((n) => Math.round(n.x))

/** 从地上跳起来，在空中下砸，直到落地 */
function slamDown(w: World) {
  const events = run(w, 1, frame(['jump'])).concat(run(w, 14, frame([], ['jump'])))
  events.push(...run(w, 1, frame(['attack'], ['attack', 'down'])))
  return events.concat(until(w, () => w.player.grounded, 90))
}

describe('墨洼', () => {
  it('场上最多六洼，再多就先挤掉最早的一洼', () => {
    const w = yard()
    for (let i = 0; i < PUDDLE_MAX + 2; i++) pour(w, 1500 + i * 150)
    expect(w.puddles).toHaveLength(PUDDLE_MAX)
    expect(pools(w)[0]).toBe(1800)
  })

  it('挨得近的并成一洼，只续时间，也不会马上被挤掉', () => {
    const w = yard()
    pour(w, 1500)
    pour(w, 1800)
    run(w, 200)
    pour(w, 1500 + PUDDLE_MERGE)
    expect(pools(w)).toEqual([1800, 1500])
    expect(inkAt(w, 1500)!.left).toBe(PUDDLE_LIFE)
    pour(w, 1500 + PUDDLE_MERGE + 1)
    expect(w.puddles).toHaveLength(3)
  })

  it('过一阵自己就干了', () => {
    const w = yard()
    pour(w, 1500)
    run(w, PUDDLE_LIFE - 1)
    expect(w.puddles).toHaveLength(1)
    run(w, 1)
    expect(w.puddles).toHaveLength(0)
  })

  it('踩进去走不快、闪不远，但不掉血，也不影响跳跃；离开立刻恢复', () => {
    const w = yard()
    const top = (ink: boolean, input = frame([], ['right'])) => {
      const v = yard()
      if (ink) for (const x of [1000, 1061, 1122, 1183, 1244]) pour(v, x)
      run(v, 12, input)
      return v
    }
    expect(top(true).player.vx).toBeCloseTo(top(false).player.vx * INK_WALK)

    const slide = (ink: boolean) => {
      const v = yard()
      if (ink) pour(v, 1000)
      run(v, 1, frame(['dodge'], ['right']))
      until(v, () => v.player.dodge === 0)
      return v.player.x - 1000
    }
    expect(slide(true) / slide(false)).toBeCloseTo(INK_DODGE, 1)

    const apex = (ink: boolean) => {
      const v = yard()
      if (ink) pour(v, 1000)
      let top = 0
      run(v, 1, frame(['jump']))
      for (let i = 0; i < 40; i++) {
        v.step(frame([], ['jump']))
        top = Math.min(top, v.player.y)
      }
      return top
    }
    expect(apex(true)).toBe(apex(false))

    pour(w, 1000)
    run(w, 120)
    expect(mired(w)).toBe(true)
    expect(w.player.hp).toBe(maxHp(1))
    run(w, 60, frame([], ['right']))
    expect(mired(w)).toBe(false)
    expect(w.player.vx).toBeCloseTo(top(false).player.vx)
  })

  it('筋斗云照冲不误，变成苔石魈也不怕墨', () => {
    const w = yard()
    pour(w, 1000)
    w.freeCast = true
    w.hero.ranks.cloud = 1
    run(w, 1, frame(['cloud']))
    run(w, 6)
    expect(w.player.vx).toBeGreaterThan(15)
    const s = yard()
    pour(s, 1000)
    run(s, 1, frame(['shift']))
    expect(s.form).not.toBeNull()
    expect(mired(s)).toBe(false)
  })

  it('头一次踩进去提点一句，一趟只说一次', () => {
    const w = yard()
    pour(w, 1000)
    const [first] = run(w, 1).filter((e) => e.type === 'mire')
    expect(first).toMatchObject({ first: true })
    w.player.x = 1300
    run(w, 1)
    w.player.x = 1000
    expect(run(w, 1).find((e) => e.type === 'mire')).toMatchObject({ first: false })
    w.enterStage(dojo)
    expect(w.puddles).toHaveLength(0)
    pour(w, w.player.x)
    expect(run(w, 1).find((e) => e.type === 'mire')).toMatchObject({ first: true })
  })

  it('从空中砸在墨上，墨溅干净，附近的敌人被打翻', () => {
    const w = new World(undefined, undefined, [{ kind: 'shroom', x: 1000 + SPLASH_REACH }, { kind: 'shroom', x: 1000 + SPLASH_REACH + 80 }])
    w.player.x = 1000
    w.aggro = false
    pour(w, 1000 + SLAM_REACH - 4)
    w.puddles[0].x = 1000 + 20
    const events = slamDown(w)
    expect(has(events, 'splash')).toBe(true)
    expect(w.puddles).toHaveLength(0)
    const [near, far] = w.enemies
    expect(near.maxHp - near.hp).toBeGreaterThanOrEqual(SPLASH_DAMAGE)
    expect(near.grounded).toBe(false)
    expect(far.hp).toBe(far.maxHp)
  })

  it('离得太远砸不着；站在平台上砸平台也不算', () => {
    const w = yard()
    pour(w, 1000 + SLAM_REACH + 10)
    slamDown(w)
    expect(w.puddles).toHaveLength(1)
    const v = yard()
    v.stage = { ...v.stage, platforms: [{ x: 940, y: -110, w: 120 }] }
    pour(v, 1000)
    Object.assign(v.player, { y: -110 })
    slamDown(v)
    expect(v.player.y).toBe(-110)
    expect(v.puddles).toHaveLength(1)
  })

  it('擎天柱和苔石魈的震地也能清墨', () => {
    const w = yard()
    pour(w, 1150)
    w.freeCast = true
    w.hero.ranks.pillar = 1
    run(w, 1, frame(['pillar']))
    run(w, 60)
    expect(w.puddles).toHaveLength(0)
    const s = yard()
    pour(s, 1100)
    run(s, 1, frame(['shift']))
    run(s, 40)
    for (let i = 0; i < 3; i++) {
      run(s, 1, frame(['attack']))
      run(s, 20)
    }
    expect(s.puddles).toHaveLength(0)
  })

  it('渗墨只在写明的段落里有：先淌一阵再落地，不伤人', () => {
    const stage: StageDef = { ...dojo, width: 1200, start: 300, spawns: [], sections: [{ title: '', tip: '', left: 0, right: 1200, waves: [[{ kind: 'dummy', x: 1000 }]], leak: 120 }] }
    const w = new World(undefined, undefined, [])
    w.enterStage(stage)
    until(w, () => w.enemies.length > 0, 300)
    const events = until(w, () => w.leaks.length > 0, 200)
    expect(has(events, 'leak')).toBe(true)
    run(w, LEAK_FRAMES - 2)
    expect(w.puddles).toHaveLength(0)
    run(w, 3)
    expect(w.puddles).toHaveLength(1)
    expect(w.player.hp).toBe(w.maxHp)
    w.enterStage({ ...stage, sections: [{ ...stage.sections[0], leak: undefined }] })
    until(w, () => w.enemies.length > 0, 300)
    run(w, 400)
    expect(w.puddles).toHaveLength(0)
  })
})

describe('墨蝌蚪：潜在地下追人', () => {
  it('潜下去留一洼墨，一路追到脚下，停一停再蹿出来', () => {
    const { w, e } = face('tadpole', 260)
    use(e, 'lurk')
    until(w, () => isSunk(e))
    expect(pools(w)).toEqual([1260])
    expect(untouchable(e)).toBe(true)
    until(w, () => isBrewing(e))
    expect(Math.abs(e.x - 1000)).toBeLessThan(30)
    expect(w.player.hp).toBe(maxHp(1))
    const events = until(w, () => !isSunk(e), LURK_LOCK + 2).concat(run(w, 10))
    expect(has(events, 'surface')).toBe(true)
    expect(maxHp(1) - w.player.hp).toBe(attacks.lurk.damage)
  })

  it('墨包停住后走开就扑空，趴在地上随便打', () => {
    const { w, e } = face('tadpole', 200)
    use(e, 'lurk')
    until(w, () => isBrewing(e))
    until(w, () => attackPhase(e)?.phase === 'recovery', 60, frame([], ['left']))
    expect(w.player.hp).toBe(maxHp(1))
    until(w, () => e.grounded)
    expect(e.y).toBe(0)
    expect(e.act).toBe('lurk')
    expect(untouchable(e)).toBe(false)
  })

  it('潜着的时候打不到，站到平台上也够不着', () => {
    const { w, e } = face('tadpole', 90)
    use(e, 'lurk', 8)
    until(w, () => isSunk(e))
    for (let i = 0; i < 3; i++) run(w, 1, frame(['attack'])).concat(run(w, 12))
    expect(e.hp).toBe(e.maxHp)
    const v = face('tadpole', 60)
    v.w.stage = { ...v.w.stage, platforms: [{ x: 900, y: -100, w: 200 }] }
    Object.assign(v.w.player, { y: -100 })
    use(v.e, 'lurk', 8)
    run(v.w, 160)
    expect(v.w.player.hp).toBe(maxHp(1))
  })

  it('下砸能把它从地下拍出来，晕上好一阵', () => {
    const swat = (gap: number) => {
      const { w, e } = face('tadpole', gap)
      Object.assign(use(e, 'lurk', 8), { actFrame: 8 + LURK_CREEP })
      // 停在原地冒泡，等着挨这一下
      const hold = () => Object.assign(e, { act: 'lurk', actFrame: 8 + LURK_CREEP + 1 })
      run(w, 1, frame(['jump']))
      for (let i = 0; i < 14; i++, hold()) w.step(frame([], ['jump']))
      w.step(frame(['attack'], ['attack', 'down']))
      const events: GameEvent[] = []
      for (let i = 0; i < 60 && !w.player.grounded; i++) {
        hold()
        w.step(frame())
        events.push(...w.events)
      }
      return { e, events }
    }
    const { e, events } = swat(SWAT_REACH - 10)
    expect(has(events, 'swatted')).toBe(true)
    expect(e.dizzy).toBeGreaterThan(90)
    expect(e.hp).toBeLessThan(e.maxHp)
    expect(isSunk(e)).toBe(false)
    expect(has(swat(SWAT_REACH + 15).events, 'swatted')).toBe(false)
  })

  it('一群里同时最多两只潜下去，而且一前一后', () => {
    const w = new World(undefined, undefined, [1200, 1260, 1320, 1380].map((x) => ({ kind: 'tadpole', x })))
    w.player.x = 1000
    w.immortal = true
    let most = 0
    let last = -Infinity
    for (let i = 0; i < 1500; i++) {
      w.step(frame())
      most = Math.max(most, w.enemies.filter((e) => e.act === 'lurk').length)
      if (!w.events.some((e) => e.type === 'windup' && e.attack === 'lurk')) continue
      // 前后脚错开，不会叠在一起冒出来
      expect(i - last).toBeGreaterThan(attacks.lurk.windup)
      last = i
    }
    expect(most).toBe(2)
  })

  it('倒地起身化成墨溜开', () => {
    const { w, e } = face('tadpole', 60)
    run(w, 1, frame(['launcher']))
    until(w, () => e.state === 'down', 200)
    const events = until(w, () => e.state === 'idle', 100)
    expect(events.find((n) => n.type === 'escape')).toMatchObject({ kind: 'tadpole' })
    expect(Math.abs(e.x - w.player.x)).toBeGreaterThan(150)
  })
})

describe('偷油鼠：偷了就跑', () => {
  /** 让它当场得手 */
  function robbed(gap = 80, fury = 60) {
    const { w, e } = face('rat', gap)
    w.hero.fury = fury
    use(e, 'pilfer', 8)
    const events = until(w, () => e.loot !== null)
    return { w, e, events }
  }

  it('碰到就偷走怒气，自己带着赃物逃开', () => {
    const { w, e, events } = robbed()
    expect(w.hero.fury).toBeCloseTo(60 - PINCH.fury)
    expect(e.loot).toEqual({ what: 'fury', amount: PINCH.fury })
    expect(events.find((n) => n.type === 'pinch')).toMatchObject({ what: 'fury' })
    expect(maxHp(1) - w.player.hp).toBe(attacks.pilfer.damage)
    const before = Math.abs(e.x - w.player.x)
    run(w, 60)
    expect(Math.abs(e.x - w.player.x)).toBeGreaterThan(before + 150)
  })

  it('没怒气可偷，就改偷灵力', () => {
    const { w, e } = robbed(80, 0)
    expect(e.loot).toEqual({ what: 'mp', amount: PINCH.mp })
    expect(w.hero.mp).toBeLessThan(100 - PINCH.mp + 5)
  })

  it.each([['迎面穿过去', 'right'], ['往后撤', 'left']] as const)('等它窜到跟前再闪，%s都偷不着', (_name, dir) => {
    const { w, e } = face('rat', 240)
    w.hero.fury = 60
    use(e, 'pilfer', 8)
    until(w, () => e.x - w.player.x < 75)
    run(w, 1, frame(['dodge'], [dir]))
    until(w, () => e.act === null, 120)
    expect(w.player.hp).toBe(maxHp(1))
    expect(e.loot).toBeNull()
    expect(w.hero.fury).toBeGreaterThanOrEqual(60)
  })

  it('追上打倒，偷走的加倍奉还', () => {
    const { w, e } = robbed()
    const { fury } = w.hero
    until(w, () => w.player.hurt === 0)
    e.hp = 1
    e.x = w.player.x + 60
    w.player.facing = 1
    const events = run(w, 1, frame(['attack'])).concat(run(w, 10))
    expect(events.find((n) => n.type === 'refund')).toMatchObject({ what: 'fury', amount: PINCH.fury * REFUND_TIMES })
    expect(w.hero.fury).toBeGreaterThanOrEqual(fury + PINCH.fury * REFUND_TIMES)
    expect(count(events, 'refund')).toBe(1)
  })

  it('有墨洼就往里钻，钻进去就没了，不给经验', () => {
    const { w, e } = robbed()
    pour(w, e.x + 260)
    const events = until(w, () => e.state === 'dead', 400)
    expect(has(events, 'slip')).toBe(true)
    expect(has(events, 'kill')).toBe(false)
    expect(w.hero.xp).toBe(0)
    expect(Math.abs(e.x - pools(w)[0])).toBeLessThan(15)
  })

  it('正钻着，墨被溅干净就得另想办法；没墨可钻，跑远了原地掏洞', () => {
    const { w, e } = robbed()
    pour(w, e.x + 200)
    until(w, () => e.act === 'burrow', 300)
    expect(e.windup).toBe(attacks.burrow.windup)
    w.puddles = []
    run(w, 1)
    expect(e.act).toBeNull()
    until(w, () => e.act === 'burrow', 600)
    expect(Math.abs(e.x - w.player.x)).toBeGreaterThan(400)
    expect(e.windup).toBe(DIG_FRAMES)
    until(w, () => e.state === 'dead', DIG_FRAMES + 5)
  })

  it('掏洞时挨一下就断了，接着逃', () => {
    const { w, e } = robbed()
    until(w, () => e.act === 'burrow', 600)
    w.player.x = e.x - 60
    w.player.facing = 1
    run(w, 1, frame(['attack']))
    run(w, 8)
    expect(e.act).toBeNull()
    expect(e.loot).not.toBeNull()
  })

  it('被堵在场边跑不远，过几秒也会掏洞', () => {
    const { w, e } = robbed()
    e.x = 200
    w.player.x = 400
    run(w, 250)
    expect(e.act).toBeNull()
    expect(e.x).toBeLessThan(60)
    until(w, () => e.act === 'burrow', 200)
  })
})

describe('双门神：两边夹过来', () => {
  /** 玩家站在 1000，两扇门一左一右，都歇着不出手 */
  function gate(left = 150, right = 150, extra: Spawn[] = []) {
    const w = new World(undefined, undefined, [{ kind: 'guard', x: 1000 - left }, { kind: 'guard', x: 1000 + right }, ...extra])
    w.player.x = 1000
    const [a, b] = w.enemies
    for (const e of w.enemies) Object.assign(e, { cooldown: 9999, alert: true, facing: e.x > 1000 ? -1 : 1 })
    return { w, a, b }
  }
  const ready = (...list: Enemy[]) => list.forEach((e) => (e.cooldown = 0))
  /** 起手到判定开始前几帧 */
  const windup = (w: World, e: Enemy, before: number) => until(w, () => e.act === 'shut' && e.windup - e.actFrame <= before, 80)
  /** 一扇被打到只剩轮廓 */
  function felled(left = 150, right = 150) {
    const g = gate(left, right)
    g.a.hp = 1
    g.w.player.x = g.a.x + 60
    g.w.player.facing = -1
    const events = run(g.w, 1, frame(['attack'])).concat(until(g.w, () => isFlat(g.a), 20))
    return { ...g, events }
  }

  it('开场和重生后都是一对；单独一扇没有伴', () => {
    const { w, a, b } = gate()
    expect([a.mate, b.mate]).toEqual([b.id, a.id])
    w.aggro = false
    Object.assign(a, { state: 'dead', deadTimer: 3 })
    run(w, 5)
    expect(a.state).toBe('idle')
    expect([a.mate, b.mate]).toEqual([b.id, a.id])
    expect(face('guard', 200).e.mate).toBe(0)
  })

  it('同一波里先后登场的两扇配成一对', () => {
    const stage: StageDef = { ...dojo, width: 1300, start: 300, spawns: [], sections: [{ title: '', tip: '', left: 0, right: 1300, waves: [[{ kind: 'guard', x: 1000 }, { kind: 'tadpole', x: 900 }, { kind: 'guard', x: 200 }]] }] }
    const w = new World(undefined, undefined, [])
    w.enterStage(stage)
    until(w, () => w.enemies.length > 0, 300)
    const [a, , b] = w.enemies
    expect([a.mate, b.mate]).toEqual([b.id, a.id])
  })

  it('玩家夹在中间，两扇一起亮一起冲；站着不动挨一下，它们就不晕', () => {
    const { w, a, b } = gate(120, 190)
    ready(a, b)
    windup(w, a, 0)
    expect(b.act).toBe('shut')
    expect(Math.abs(a.actFrame - b.actFrame)).toBeLessThanOrEqual(1)
    expect(Math.abs(a.aimX - 1035)).toBeLessThan(3)
    const events = until(w, () => attackPhase(a)?.phase === 'recovery' && attackPhase(b)?.phase === 'recovery', 60)
    expect(count(events, 'playerHit')).toBe(1)
    expect(maxHp(1) - w.player.hp).toBe(attacks.shut.damage)
    expect(has(events, 'doorSlam')).toBe(false)
    expect([a.dizzy, b.dizzy]).toEqual([0, 0])
  })

  it.each([90, 150, 228])('各离玩家 %i 时跳起来：正好在中间合上，两扇都撞晕', (gap) => {
    const { w, a, b } = gate(gap, gap)
    ready(a, b)
    windup(w, a, 5)
    const events = run(w, 1, frame(['jump'])).concat(until(w, () => a.dizzy > 0, 60, frame([], ['jump'])))
    expect(has(events, 'doorSlam')).toBe(true)
    expect(w.player.hp).toBe(maxHp(1))
    for (const e of [a, b]) expect(e.dizzy).toBeGreaterThanOrEqual(SHUT_DAZE - 1)
    expect(b.x - a.x).toBeGreaterThan(50)
    expect(b.x - a.x).toBeLessThan(80)
  })

  it('往外闪身穿过去，也让它们撞在一起', () => {
    const { w, a, b } = gate()
    ready(a, b)
    until(w, () => a.act === 'shut' && b.x - w.player.x < 105, 90)
    const events = run(w, 1, frame(['dodge'], ['right'])).concat(until(w, () => a.dizzy > 0, 40))
    expect(w.player.hp).toBe(maxHp(1))
    expect(w.player.x).toBeGreaterThan(b.x)
    expect(has(events, 'doorSlam')).toBe(true)
    expect(b.dizzy).toBeGreaterThanOrEqual(SHUT_DAZE - 1)
  })

  it('夹不住人的时候不关门：离得太远、另一扇晕着、只剩一扇，靠近了只会劈锏', () => {
    const acts = (left: number, right: number, setup: (w: World, b: Enemy) => void = () => {}) => {
      const { w, a, b } = gate(left, right)
      ready(a, b)
      setup(w, b)
      const seen = new Set<string>()
      for (let i = 0; i < 50; i++) {
        // 钉在原地，只看它们怎么选
        Object.assign(a, { x: 1000 - left })
        Object.assign(b, { x: 1000 + right })
        w.step(frame())
        for (const e of w.enemies) if (e.act) seen.add(e.act)
      }
      return [...seen]
    }
    expect(acts(100, 300)).toEqual(['swat'])
    expect(acts(300, 300)).toEqual([])
    expect(acts(110, 150, (_w, b) => (b.dizzy = 999))).toEqual(['swat'])
    expect(acts(110, 150, (w) => void w.enemies.splice(1, 1))).toEqual(['swat'])
    expect(acts(110, 150)).toEqual(['shut'])
  })

  it.each([['被人贴着打，先往后飘开', 70, 150], ['两扇挤在一边，近的那扇从头顶翻到背后', -90, 170]])('%s，腾出地方再关门', (_name, left, right) => {
    const { w, a, b } = gate(left, right)
    ready(a, b)
    const events = until(w, () => a.act !== null, 90)
    expect(count(events, 'drift')).toBe(1)
    expect(a.act).toBe('shut')
    expect(b.act).toBe('shut')
    expect(Math.abs(1000 - a.x - 150)).toBeLessThan(35)
  })

  it('刚腾挪过一回还凑不成，就老老实实劈锏，不会一直躲', () => {
    const { w, a, b } = gate(70, 150)
    ready(a, b)
    a.count = 1
    until(w, () => a.act !== null, 30)
    expect(a.act).toBe('swat')
  })

  it('一扇倒地起身，另一扇正守在对面：不等歇够，趁势就关门', () => {
    const { w, a, b } = gate(140, 150)
    b.cooldown = 70
    Object.assign(a, { state: 'down', stun: 2 })
    const events = until(w, () => a.act !== null, 40)
    expect(events.filter((e) => e.type === 'windup' && e.attack === 'shut')).toHaveLength(2)
  })

  it('前摇里打断一扇，另一扇也收手；一扇挨打停顿，另一扇就等它', () => {
    const { w, a, b } = gate()
    ready(a, b)
    windup(w, a, 20)
    a.hitstop = 9
    run(w, 9)
    expect(Math.abs(a.actFrame - b.actFrame)).toBeLessThanOrEqual(1)
    Object.assign(a, { act: null, state: 'stun', stun: 60 })
    run(w, 2)
    expect(b.act).toBeNull()
    expect(b.dizzy).toBe(0)
  })

  it('劈锏打得到身前，闪开就没事', () => {
    const { w, e } = face('guard', 100)
    use(e, 'swat')
    run(w, 26)
    expect(maxHp(1) - w.player.hp).toBe(attacks.swat.damage)
    const v = face('guard', 135)
    use(v.e, 'swat')
    run(v.w, 40)
    expect(v.w.player.hp).toBe(maxHp(1))
  })

  it('倒下先变成一圈轮廓：打不到，不给经验，也不算清掉；一趟只提点一次', () => {
    const { w, a, events } = felled()
    expect(events.find((e) => e.type === 'outline')).toMatchObject({ first: true })
    expect(has(events, 'kill')).toBe(false)
    expect(w.hero.xp).toBe(0)
    expect(untouchable(a)).toBe(true)
    expect(a.state).not.toBe('dead')
    const { hp } = a
    run(w, 1, frame(['attack']))
    run(w, 12)
    expect(a.hp).toBe(hp)
    expect(w.told.has('pair')).toBe(true)
  })

  it('另一扇走过来把它描回去，回复四成半体力；补过一次，再倒就是真倒', () => {
    const { w, a, b } = felled(150, 260)
    w.player.x = 1700
    w.immortal = true
    const events = until(w, () => a.state === 'idle', OUTLINE_FRAMES)
    expect(events.find((e) => e.type === 'mended')).toMatchObject({ enemy: a.id })
    expect(a.hp).toBe(Math.round(a.maxHp * MEND_HP))
    expect(b.act).toBe('repaint')
    run(w, 40)
    b.cooldown = 9999
    Object.assign(a, { hp: 1, act: null, state: 'idle', cooldown: 9999 })
    w.player.x = a.x - 60
    w.player.facing = 1
    const fall = run(w, 1, frame(['attack'])).concat(run(w, 10))
    expect(count(fall, 'kill')).toBe(1)
    expect(has(fall, 'outline')).toBe(false)
    expect(w.hero.xp).toBe(enemyDefs.guard.xp)
  })

  it.each<[string, (w: World, b: Enemy) => void]>([
    ['挑山挑飞', (w) => void run(w, 1, frame(['launcher']))],
    ['定身', (w) => {
      Object.assign(w.hero.ranks, { bind: 1 })
      run(w, 1, frame(['bind']))
    }],
    ['打空韧性', (w, b) => {
      b.poise = 1
      run(w, 1, frame(['attack']))
    }],
  ])('补画的时候%s，就断了', (_name, act) => {
    const { w, a, b } = felled()
    w.player.x = 1600
    until(w, () => b.act === 'repaint' && b.actFrame > 30, 300)
    w.player.x = b.x + 60
    w.player.facing = -1
    act(w, b)
    run(w, 14)
    expect(b.act).toBeNull()
    expect(isFlat(a)).toBe(true)
    expect(b.hp).toBeGreaterThan(0)
  })

  it('等到最后也没补成，这才真正倒下，经验只给一次', () => {
    const { w, a, b } = felled()
    b.bound = 9999
    const events = run(w, OUTLINE_FRAMES + 20)
    expect(a.state).toBe('dead')
    expect(count(events, 'kill')).toBe(1)
    expect(count(events, 'vanish')).toBe(1)
    expect(w.hero.xp).toBe(enemyDefs.guard.xp)
  })

  it('两扇都归零就一起倒下：经验、灵砂各给两份，不多给，这一波跟着结束', () => {
    const stage: StageDef = { ...dojo, width: 1300, start: 300, spawns: [], sections: [{ title: '', tip: '', left: 0, right: 1300, waves: [[{ kind: 'guard', x: 900 }, { kind: 'guard', x: 1100 }]] }] }
    const w = new World(undefined, undefined, [])
    w.enterStage(stage)
    until(w, () => w.enemies.length > 0, 300)
    const events: GameEvent[] = []
    const finish = (e: Enemy) => {
      Object.assign(e, { hp: 1, safe: 0, cooldown: 9999 })
      w.player.x = e.x - 60
      w.player.facing = 1
      events.push(...run(w, 1, frame(['attack'])), ...run(w, 25))
    }
    const [a, b] = w.enemies
    finish(a)
    expect(isFlat(a)).toBe(true)
    expect(w.run!.phase).toBe('fight')
    expect(w.run!.kills).toBe(0)
    finish(b)
    events.push(...until(w, () => w.run!.section > 0, 200))
    expect(count(events, 'kill')).toBe(2)
    expect(w.run!.kills).toBe(2)
    expect(w.run!.sand).toBe(enemyDefs.guard.bounty * 2)
    expect(events.filter((e) => e.type === 'kill').reduce((sum, e) => sum + (e.type === 'kill' ? e.xp : 0), 0)).toBe(enemyDefs.guard.xp * 2)
  })

  it('三昧真火烧倒的、收妖葫芦收走的，也先变成轮廓', () => {
    const inPit = () => {
      const { w, a, b } = gate()
      w.startDive(1, 5)
      w.dive!.phase = 'fight'
      w.enemies = [a, b]
      Object.assign(w.player, { x: a.x + 60, y: 0, grounded: true, facing: -1 })
      return { w, a }
    }
    const fire = inPit()
    fire.w.dive!.boons = { burn: 1 }
    Object.assign(fire.a, { hp: 1, burn: 26 })
    run(fire.w, 3)
    expect(isFlat(fire.a)).toBe(true)
    run(fire.w, 60)
    expect(isFlat(fire.a)).toBe(true)
    const reap = inPit()
    reap.w.dive!.boons = { reap: 1 }
    reap.a.hp = 20
    const events = run(reap.w, 1, frame(['attack'])).concat(run(reap.w, 10))
    expect(has(events, 'reap')).toBe(true)
    expect(isFlat(reap.a)).toBe(true)
  })

  it('练武场里倒光了会重生，还是一对，又能再补一次', () => {
    const { w, a, b } = felled()
    b.hp = 1
    b.cooldown = 9999
    w.player.x = b.x - 60
    w.player.facing = 1
    run(w, 1, frame(['attack']))
    until(w, () => b.state === 'dead', 120)
    expect(a.state).toBe('dead')
    w.player.x = 3000
    run(w, RESPAWN_FRAMES + 5)
    expect([a.state, b.state]).toEqual(['idle', 'idle'])
    expect([a.mate, b.mate]).toEqual([b.id, a.id])
    expect(a.mended).toBe(false)
  })
})

describe('临摹生：抄你刚使的那一招', () => {
  const learnt = (gap = 200) => {
    const { w, e } = face('copycat', gap)
    w.freeCast = true
    for (const id of ['cloud', 'clones', 'bind', 'pillar'] as const) w.hero.ranks[id] = 1
    return { w, e }
  }
  const press = (w: World, buttons: Button[], held = buttons) => run(w, 1, frame(buttons, held))
  /** 让它当场抄这一招 */
  const copy = (id: CopyId, gap: number) => {
    const { w, e } = face('copycat', gap)
    e.memo = id
    e.memoLeft = MEMO_FRAMES
    begin(w, e, 'copy')
    return { w, e }
  }

  it.each<[string, CopyId, (w: World) => void]>([
    ['普攻', 'chain', (w) => void press(w, ['attack'])],
    ['空中普攻', 'chain', (w) => {
      press(w, ['jump'])
      run(w, 8, frame([], ['jump']))
      press(w, ['attack'])
    }],
    ['如意砸', 'smash', (w) => {
      for (let i = 0; i < 200 && w.player.move !== 'light5'; i++) w.step(frame(i % 5 ? [] : ['attack']))
    }],
    ['突刺', 'stab', (w) => {
      press(w, ['right'])
      run(w, 3)
      press(w, ['right'])
      press(w, ['attack'], ['attack', 'right'])
    }],
    ['下砸', 'plunge', (w) => {
      press(w, ['jump'])
      run(w, 10, frame([], ['jump']))
      press(w, ['attack'], ['attack', 'down'])
    }],
    ['挑山', 'lift', (w) => void press(w, ['launcher'])],
    ['风火棍', 'spin', (w) => void press(w, ['whirl'])],
    ['筋斗云', 'cloud', (w) => void press(w, ['cloud'], ['cloud', 'left'])],
  ])('看见%s就记下来，过一阵才忘；离得太远看不清', (_name, id, act) => {
    const near = learnt()
    act(near.w)
    expect(near.e.memo).toBe(id)
    run(near.w, MEMO_FRAMES + 40)
    expect(near.e.memo).toBeNull()
    const far = learnt(WATCH_RANGE + 400)
    act(far.w)
    expect(far.e.memo).toBeNull()
  })

  it('举起画稿再使出来；没得抄时使普攻前三棍', () => {
    const { w, e } = face('copycat', 90)
    e.cooldown = 0
    until(w, () => e.act === 'copy', 10)
    expect(e.copy).toBe('chain')
    expect(e.windup).toBe(attacks.copy.windup)
    expect(copies.chain.glyph).toBe('连')
  })

  it.each<[CopyId, number, number]>([
    ['chain', 80, 21], ['smash', 120, 16], ['stab', 200, 14], ['plunge', 150, 15], ['lift', 70, 13], ['spin', 100, 20], ['cloud', 200, 12],
  ])('抄来的「%s」打得实：隔着 %i 共伤 %i，不吃玩家的加成', (id, gap, damage) => {
    const { w, e } = copy(id, gap)
    w.stats.attack = 5
    const events = until(w, () => attackPhase(e)?.phase === 'recovery', 160)
    expect(maxHp(1) - w.player.hp).toBe(damage)
    expect(events.some((n) => n.type === 'mimic' && copies[id].moves.includes(n.move))).toBe(true)
    expect(count(events, 'playerHit')).toBe(Math.round(damage / copies[id].damage))
  })

  it.each(Object.keys(copies) as CopyId[])('抄「%s」时起势就闪开，一下也挨不着', (id) => {
    const { w, e } = copy(id, id === 'stab' || id === 'cloud' ? 160 : 80)
    until(w, () => e.windup - e.actFrame <= (id === 'plunge' ? LEAP_FRAMES - 4 : 2), 60)
    run(w, 1, frame(['dodge'], ['left']))
    until(w, () => attackPhase(e)?.phase === 'recovery', 160, frame([], ['left']))
    expect(w.player.hp).toBe(maxHp(1))
  })

  it('判定照搬原招，收招慢上一大截，这时候打它', () => {
    const smash = copySpan(defaultMoves, 'smash')
    expect(smash).toEqual({ active: defaultMoves.light5.active, recovery: Math.round(defaultMoves.light5.recovery * 1.6) + 10 })
    // 三棍连着使，每一棍从前一棍能接招的那一帧接上
    const { light1, light2, light3 } = defaultMoves
    expect(copySpan(defaultMoves, 'chain').active).toBe(light1.cancelFrom - 1 - light1.startup + light2.cancelFrom - 1 + light3.startup + light3.active)
    const { w, e } = copy('smash', 300)
    until(w, () => attackPhase(e)?.phase === 'recovery', 80)
    let frames = 1
    while (e.act) {
      run(w, 1)
      frames++
    }
    expect(Math.abs(frames - smash.recovery)).toBeLessThanOrEqual(2)
  })

  it.each<[string, Button]>([['身外身', 'clones'], ['定身法', 'bind'], ['擎天柱', 'pillar'], ['变身', 'shift']])('看见%s就傻眼，醒来一阵子之内不会再傻', (_name, button) => {
    const { w, e } = learnt(300)
    const events = press(w, [button])
    expect(has(events, 'baffled')).toBe(true)
    expect(e.dizzy).toBeGreaterThanOrEqual(BAFFLE_DAZE - 1)
    const again = () => {
      Object.assign(e, { dizzy: 0, bound: 0, state: 'idle', x: w.player.x + 300, y: 0, cooldown: 9999 })
      w.form = null
      Object.assign(w.player, { move: null, hurt: 0 })
      return press(w, [button])
    }
    run(w, BAFFLE_DAZE + BAFFLE_REST - 60)
    expect(has(again(), 'baffled')).toBe(false)
    run(w, 100)
    expect(has(again(), 'baffled')).toBe(true)
  })

  it('傻眼会打断它手里的招', () => {
    const { w, e } = copy('smash', 200)
    w.freeCast = true
    w.hero.ranks.clones = 1
    run(w, 20)
    press(w, ['clones'])
    expect(e.act).toBeNull()
    expect(e.dizzy).toBeGreaterThan(100)
  })

  it('变身后的招式抄不会，接着用刚才记下的', () => {
    const { w, e } = learnt(300)
    press(w, ['launcher'])
    run(w, 40)
    press(w, ['shift'])
    run(w, 40)
    e.memoLeft = MEMO_FRAMES
    press(w, ['attack'])
    expect(w.player.move).toBe('stone1')
    expect(e.memo).toBe('lift')
  })

  it('抄来的下砸也能把墨溅干净，但墨浪不伤人', () => {
    const { w, e } = copy('plunge', 180)
    until(w, () => e.windup - e.actFrame < LEAP_FRAMES, 60)
    pour(w, e.aimX)
    // 让开落点，但还在墨浪的范围里
    w.player.x = e.aimX - 90
    const events = until(w, () => e.grounded && attackPhase(e)?.phase === 'recovery', 60)
    expect(has(events, 'splash')).toBe(true)
    expect(w.puddles).toHaveLength(0)
    expect(w.player.hp).toBe(maxHp(1))
    expect(e.y).toBe(0)
  })

  it('跃到半空时能打下来', () => {
    const { w, e } = copy('plunge', 60)
    until(w, () => e.y < -90, 60)
    Object.assign(e, { x: 1050 })
    Object.assign(w.player, { y: -90, grounded: false, vy: 0, facing: 1 })
    run(w, 1, frame(['attack']))
    run(w, 8)
    expect(e.act).toBeNull()
    until(w, () => e.grounded, 120)
  })
})

describe('秃笔翁：写字和墨量', () => {
  /** 他站在玩家右边 gap 远，暂时不会自己出手 */
  const boss = (gap = 300) => {
    const { w, e } = face('brush', gap)
    w.immortal = true
    return { w, e }
  }
  /** 让他当场写这个字，走到前摇还剩 before 帧。负数是已经写了多少帧 */
  const write = (w: World, e: Enemy, id: GlyphId, before: number) => {
    begin(w, e, 'glyph')
    Object.assign(e, { glyph: id, span: glyphSpan(id) })
    return until(w, () => e.windup - e.actFrame <= before, 200)
  }
  const hurt = (events: GameEvent[]) => events.filter((e) => e.type === 'playerHit').length
  const rest = (w: World, e: Enemy, input = frame()) => until(w, () => attackPhase(e)?.phase === 'recovery', 200, input)

  it('扫须、泼墨、写字各用掉一格墨，被打断在前摇里的不算', () => {
    for (const act of ['swab', 'splash', 'glyph'] as const) {
      const { w, e } = boss(act === 'swab' ? 120 : 300)
      begin(w, e, act)
      run(w, attacks[act].windup - 1)
      expect(e.ink).toBe(INK_FULL)
      run(w, 1)
      expect(e.ink).toBe(INK_FULL - 1)
      until(w, () => w.puddles.length > 0, 120)
      expect(w.puddles[0].left).toBeLessThanOrEqual(BRUSH_POOL)
    }
  })

  it('扫须打得到身前，身后和远处没事', () => {
    const swab = (gap: number) => {
      const { w, e } = boss(gap)
      begin(w, e, 'swab')
      return hurt(run(w, 45))
    }
    expect(swab(140)).toBe(1)
    expect(swab(230)).toBe(0)
    const { w, e } = boss(100)
    begin(w, e, 'swab')
    w.player.x = e.x + 80
    expect(hurt(run(w, 45))).toBe(0)
  })

  it('泼墨能打回去；没打回去的三团远近错开，落地成一洼洼墨', () => {
    const { w, e } = boss(400)
    begin(w, e, 'splash')
    until(w, () => w.shots.length === 3, 80)
    // 让开正中间那一团
    w.player.x = 1240
    until(w, () => w.shots.length === 0, 200)
    expect(w.puddles).toHaveLength(3)
    const v = boss(300)
    begin(v.w, v.e, 'splash')
    until(v.w, () => v.w.shots.length === 1, 60)
    Object.assign(v.w.shots[0], { x: 1060, y: -50, vx: -4, vy: 0 })
    const events = run(v.w, 1, frame(['attack'])).concat(run(v.w, 30))
    expect(has(events, 'reflect')).toBe(true)
    expect(v.e.hp).toBeLessThan(v.e.maxHp)
  })

  it('「一」：贴地扫过来，站着要挨，跳起来就过去了；站在背后也打不到；远端留一洼墨', () => {
    const { w, e } = boss()
    write(w, e, 'yi', 0)
    expect(hurt(rest(w, e))).toBe(1)
    expect(maxHp(1)).toBe(w.player.hp)
    expect(pools(w)).toEqual([e.x - HENG.far])

    const up = boss()
    write(up.w, up.e, 'yi', 6)
    expect(hurt(run(up.w, 1, frame(['jump'])).concat(rest(up.w, up.e, frame([], ['jump']))))).toBe(0)

    const back = boss()
    write(back.w, back.e, 'yi', 5)
    back.w.player.x = back.e.x + 90
    expect(hurt(rest(back.w, back.e))).toBe(0)
    const far = boss(HENG.far + 60)
    write(far.w, far.e, 'yi', 0)
    expect(hurt(rest(far.w, far.e))).toBe(0)
  })

  it('「十」：先跳过横，落地走开，竖就落空；原地不动两下都挨', () => {
    const { w, e } = boss()
    write(w, e, 'shi', 6)
    const events = run(w, 1, frame(['jump'])).concat(until(w, () => strokesLocked(e), 40, frame([], ['jump'])))
    expect(Math.abs(e.aimX - w.player.x)).toBeLessThan(2)
    events.push(...rest(w, e, frame([], ['jump', 'left'])))
    expect(hurt(events)).toBe(0)

    // 竖落在锁死那一刻玩家的脚下
    const v = boss()
    write(v.w, v.e, 'shi', 6)
    const stay = run(v.w, 1, frame(['jump'])).concat(rest(v.w, v.e, frame([], ['jump'])))
    expect(hurt(stay)).toBe(1)
    expect(stay.filter((n) => n.type === 'stroke').map((n) => n.type === 'stroke' && n.kind)).toEqual(['heng', 'shu'])
  })

  it.each([-75, 75])('「川」：站到两笔中间的空当（%i），三笔都落在旁边', (off) => {
    const { w, e } = boss()
    write(w, e, 'chuan', STROKE_LOCK - 1)
    expect(strokesLocked(e)).toBe(true)
    const center = e.aimX
    w.player.x = center + off
    const events = rest(w, e)
    expect(e.aimX).toBe(center)
    expect(hurt(events)).toBe(0)
    expect(events.filter((n) => n.type === 'stroke').map((n) => n.type === 'stroke' && Math.round(n.x - center))).toEqual([-150, 0, 150])
    const v = boss()
    write(v.w, v.e, 'chuan', STROKE_LOCK - 1)
    expect(hurt(rest(v.w, v.e))).toBe(1)
  })

  it('竖的位置在落笔前二十四帧锁死，来得及走开', () => {
    for (const id of ['shi', 'chuan'] as const) {
      const { w, e } = boss()
      write(w, e, id, 60)
      const first = glyphs[id].strokes.find((s) => s.kind === 'shu')!.at
      until(w, () => strokesLocked(e), 120)
      expect(first - (e.actFrame - e.windup)).toBe(STROKE_LOCK)
      const at = e.aimX
      w.player.x += 200
      run(w, 5)
      expect(e.aimX).toBe(at)
    }
    // 走着就躲得开：二十四帧够走出竖的范围
    expect(STROKE_LOCK * 4 * INK_WALK).toBeGreaterThan(SHU.half + 16)
  })

  it('连着写两次，不会是同一个字；写完收招时受伤更重', () => {
    const { w, e } = boss()
    let last: GlyphId | null = null
    for (let i = 0; i < 40; i++) {
      begin(w, e, 'glyph')
      expect(e.glyph).not.toBe(last)
      last = e.glyph
    }
    write(w, e, 'yi', 10)
    expect(isExposed(e)).toBe(false)
    rest(w, e)
    expect(isExposed(e)).toBe(true)
  })

  it('墨用完就去最近的墨洼蘸，蘸满三格，那一洼也没了；蘸墨时受伤更重', () => {
    const { w, e } = boss(400)
    Object.assign(e, { ink: 0, cooldown: 0 })
    pour(w, e.x + 150)
    pour(w, e.x - 260)
    const events = until(w, () => e.act === 'dip', 200)
    expect(has(events, 'parched')).toBe(false)
    expect(Math.abs(e.x - 1550)).toBeLessThan(30)
    expect(isExposed(e)).toBe(true)
    until(w, () => e.ink === INK_FULL, 60)
    expect(pools(w)).toEqual([1140])
  })

  it('正蘸着，墨被砸干净就断了；一洼都不剩，找一阵就炸毛晕倒，醒来啐一口又有墨', () => {
    const { w, e } = boss(400)
    Object.assign(e, { ink: 0, cooldown: 0 })
    pour(w, e.x)
    until(w, () => e.act === 'dip', 30)
    w.puddles = []
    run(w, 1)
    expect(e.act).toBeNull()
    const events = until(w, () => e.dizzy > 0, PARCH_WAIT + 5)
    expect(has(events, 'parched')).toBe(true)
    expect(e.dizzy).toBeGreaterThanOrEqual(PARCH_DAZE - 1)
    expect(e.ink).toBe(0)
    const woke = until(w, () => e.dizzy === 0, PARCH_DAZE + 5)
    expect(has(woke, 'spit')).toBe(true)
    expect(e.ink).toBe(INK_FULL)
    // 醒来后有一阵韧性掉得慢
    expect(e.steady).toBeGreaterThan(200)
  })

  it('一直给他把墨清干净，他就一直写不出来：每三招必定断墨一次', () => {
    const { w, e } = boss(260)
    e.cooldown = 0
    let used = 0
    const events: GameEvent[] = []
    for (let i = 0; i < 1500 && !has(events, 'parched'); i++) {
      w.step(frame())
      w.puddles = []
      for (const n of w.events) if (n.type === 'windup') used++
      events.push(...w.events)
    }
    expect(has(events, 'parched')).toBe(true)
    expect(has(events, 'dip')).toBe(false)
    expect(used).toBe(INK_FULL)
  })

  it('身形太重打不出硬直；跌破七成半唤来两只墨蝌蚪，关口没闯完打不死', () => {
    const { w, e } = boss(80)
    e.hp = Math.ceil(e.maxHp * 0.75) + 2
    e.dizzy = 200
    run(w, 1, frame(['attack']))
    run(w, 8)
    expect(e.state).toBe('idle')
    expect(e.act).toBe('summon')
    expect(e.dizzy).toBe(0)
    until(w, () => w.enemies.filter((o) => o.kind === 'tadpole').length === 2, attacks.summon.windup + 20)
    const v = boss(80)
    Object.assign(v.e, { hp: 3, dizzy: 200 })
    run(v.w, 1, frame(['attack']))
    run(v.w, 8)
    expect(v.e.hp).toBe(1)
    expect(v.e.dying).toBe(false)
  })

  it('断墨晕着的时候跌破关口，醒过来照样有墨', () => {
    const { w, e } = boss(80)
    Object.assign(e, { ink: 0, thirst: PARCH_WAIT, dizzy: 200, hp: Math.ceil(e.maxHp * 0.75) + 2 })
    run(w, 1, frame(['attack']))
    run(w, 8)
    expect(e.act).toBe('summon')
    expect(e.ink).toBe(INK_FULL)
  })

  it('「三」和「井」要等发怒之后才会写', () => {
    const seen = (rage: boolean) => {
      const { w, e } = boss()
      e.rage = rage
      return new Set(Array.from({ length: 60 }, () => {
        begin(w, e, 'glyph')
        return e.glyph
      }))
    }
    expect([...seen(false)].sort()).toEqual(['chuan', 'shi', 'yi'])
    expect(seen(true).size).toBe(Object.keys(glyphs).length)
  })

  it('「三」：踩着节拍跳三下，一下也挨不着', () => {
    const { w, e } = boss()
    write(w, e, 'san', 6)
    const events: GameEvent[] = []
    for (const s of glyphs.san.strokes) {
      events.push(...until(w, () => w.player.grounded && s.at - (e.actFrame - e.windup) <= 6, 60))
      events.push(...run(w, 1, frame(['jump'])), ...run(w, 12, frame([], ['jump'])))
    }
    events.push(...rest(w, e))
    expect(count(events, 'stroke')).toBe(3)
    expect(hurt(events)).toBe(0)
    const v = boss()
    write(v.w, v.e, 'san', 0)
    expect(hurt(rest(v.w, v.e))).toBeGreaterThanOrEqual(2)
  })

  it('「井」：待在原地跳两下，两竖正好落在两旁；乱跑反而挨砸', () => {
    const play = (after: Button[]) => {
      const { w, e } = boss()
      write(w, e, 'jing', 6)
      const events = run(w, 1, frame(['jump'])).concat(until(w, () => w.player.grounded, 60, frame([], ['jump'])))
      events.push(...run(w, 1, frame(['jump'])), ...until(w, () => w.player.grounded, 150, frame([], ['jump', ...after])))
      return hurt(events.concat(rest(w, e)))
    }
    expect(play([])).toBe(0)
    expect(play(['left'])).toBeGreaterThan(0)
  })

  it('守在无底洞第十五层，会躲会放技能的多半打得过', () => {
    const won = [1, 2, 3, 4, 5, 6].filter((s) => {
      const w = veteran(14, 1, 5)
      // 能走到这儿的，三关都通过，前十层也打穿了，战绩换来的点数一起花掉
      Object.assign(w.feats, { grades: { cloud: '乙', ferry: '乙', mural: '乙' }, depth: 10 })
      credit(w)
      train(w)
      w.luck = s * 7919
      w.startDive(15, s * 37)
      w.dive!.picks = 7
      for (let t = 0; t < 60 * 300 && !['clear', 'done'].includes(w.dive!.phase); t++) {
        if (w.dive!.phase === 'pick') w.takeBoon(w.dive!.offer[0]) || w.takeBreath()
        w.step(skilled(careful)(w, t))
      }
      return w.dive!.phase === 'clear'
    })
    expect(won.length).toBeGreaterThanOrEqual(3)
  })
})

describe('秃笔翁：画龙点睛', () => {
  /** 体力停在 life 成，下一棍就跌破关口。没有平台 */
  const boss = (gate = 1, life = 0.5, gap = 80) => {
    const { w, e } = face('brush', gap)
    w.immortal = true
    Object.assign(e, { gate, rage: true, hp: Math.ceil(e.maxHp * life) + 2 })
    return { w, e }
  }
  const poke = (w: World, e: Enemy) => {
    Object.assign(w.player, { x: e.x - 80, y: 0, vy: 0, grounded: true, facing: 1, move: null, hitstop: 0 })
    return run(w, 1, frame(['attack'])).concat(run(w, 7))
  }
  /** 画完了龙，接下来随时可以去点睛 */
  const drawn = (gate = 1, life = 0.5) => {
    const { w, e } = boss(gate, life)
    poke(w, e)
    until(w, () => w.wyrm?.drawn === 1, 120)
    until(w, () => e.act === null, 60)
    e.cooldown = 9999
    return { w, e }
  }
  /** 正点着睛，走到金环刚亮 */
  const dotting = () => {
    const { w, e } = drawn()
    w.wyrm!.fuse = 0
    until(w, () => e.act === 'dot', 60)
    until(w, () => isRinged(e), 80)
    return { w, e }
  }
  /** 站到他脚下跳起来打一棍。lead 是起跳前还等多少帧 */
  const leapAt = (w: World, e: Enemy) => {
    Object.assign(w.player, { x: e.x - 40, facing: 1 })
    const events = run(w, 1, frame(['jump'])).concat(until(w, () => w.player.y < -100, 40, frame([], ['jump'])))
    return events.concat(run(w, 1, frame(['attack'], ['attack', 'jump'])), run(w, 8, frame([], ['jump'])))
  }

  it('跌破一半就跃到墙前画龙：挣脱眩晕，画的时候打不到，画完落回地上；龙还没有眼睛', () => {
    const { w, e } = boss()
    e.dizzy = 200
    const events = poke(w, e)
    expect(e.act).toBe('dragon')
    expect(e.dizzy).toBe(0)
    until(w, () => e.y < -60, 40)
    expect(untouchable(e)).toBe(true)
    expect(e.state).not.toBe('dead')
    const { hp } = e
    events.push(...run(w, 1, frame(['pillar'])), ...until(w, () => w.wyrm!.drawn === 1, 120))
    expect(e.hp).toBe(hp)
    expect(has(events, 'sketch')).toBe(true)
    events.push(...until(w, () => e.grounded, 60))
    expect(has(events, 'sketched')).toBe(true)
    expect(e.state).toBe('idle')
    expect(untouchable(e)).toBe(false)
    expect(w.wyrm!.phase).toBe('sketch')
  })

  it('照常打一阵再去点睛；正晕着就等醒了再去', () => {
    const { w, e } = drawn()
    const left = w.wyrm!.fuse
    expect(left).toBeGreaterThan(WYRM_FUSE - 40)
    until(w, () => w.wyrm!.fuse === 0, WYRM_FUSE)
    expect(e.act).toBeNull()
    e.dizzy = 60
    run(w, 40)
    expect(e.act).toBeNull()
    until(w, () => e.act === 'dot', 30)
  })

  it('悬在龙头前，地面的普攻够不着；不靠平台，跳起来就打得到', () => {
    const { w, e } = dotting()
    expect(w.stage.platforms).toHaveLength(0)
    expect(e.y).toBe(-DOT_HEIGHT)
    expect(Math.abs(e.x - w.wyrm!.x)).toBeLessThan(1)
    const { hp } = e
    Object.assign(w.player, { x: e.x - 40, facing: 1 })
    for (let i = 0; i < 5; i++) run(w, 1, frame(['attack'])).concat(run(w, 9))
    expect(e.hp).toBe(hp)
    expect(e.act).toBe('dot')
    const v = dotting()
    expect(has(leapAt(v.w, v.e), 'crosseyed')).toBe(true)
  })

  it('金环亮着时打中：龙成了斗鸡眼，掉头咬他，晕上好一阵', () => {
    const { w, e } = dotting()
    const { hp } = e
    leapAt(w, e)
    expect(e.act).toBeNull()
    expect(e.dizzy).toBeGreaterThan(BITE_DAZE - 20)
    expect(hp - e.hp).toBeGreaterThanOrEqual(e.maxHp * BITE)
    expect(w.wyrm!.phase).toBe('crossed')
    until(w, () => e.grounded, 60)
    // 晕着的时候再怎么打，也不会急着闯下一道关口
    e.hp = Math.floor(e.maxHp * 0.3)
    poke(w, e)
    expect(e.act).toBeNull()
    expect(e.dizzy).toBeGreaterThan(100)
    run(w, CROSSED_LIFE)
    until(w, () => e.dizzy === 0, BITE_DAZE)
    until(w, () => w.wyrm === null, 5)
    poke(w, e)
    expect(e.act).toBe('summon')
  })

  it.each<[string, (w: World, e: Enemy) => void]>([
    ['擎天柱', (w, e) => {
      Object.assign(w.player, { x: e.x - 150, facing: 1 })
      run(w, 1, frame(['pillar']))
    }],
    ['半空的风火棍', (w, e) => {
      Object.assign(w.player, { x: e.x - 30, y: -110, grounded: false, vy: 0 })
      run(w, 1, frame(['whirl']))
    }],
  ])('%s够得着也算', (_name, act) => {
    const { w, e } = dotting()
    w.freeCast = true
    w.hero.ranks.pillar = 1
    act(w, e)
    expect(has(until(w, () => e.act === null, 40), 'crosseyed')).toBe(true)
  })

  it('金环还没亮就打中不算，只是普通的一棍', () => {
    const { w, e } = drawn()
    w.wyrm!.fuse = 0
    until(w, () => e.act === 'dot' && e.y < -DOT_HEIGHT + 1, 60)
    expect(isRinged(e)).toBe(false)
    e.windup = 400
    const events = leapAt(w, e)
    expect(e.actFrame).toBeLessThan(e.windup * RING_AT)
    expect(has(events, 'hit')).toBe(true)
    expect(has(events, 'crosseyed')).toBe(false)
    expect(e.act).toBe('dot')
  })

  it('没拦住：墨龙飞三趟，头一趟低飞，每趟都先预警；飞完散成三洼墨', () => {
    const { w, e } = dotting()
    // 场地太宽，挪到一间石室那么大的地方
    const events = until(w, () => w.wyrm?.phase === 'alive', 120)
    expect(has(events, 'awaken')).toBe(true)
    expect(e.act).toBe('dot')
    w.puddles = []
    w.player.x = 3000
    const rest = until(w, () => w.wyrm === null, 3000)
    const dives = [...events, ...rest].filter((n) => n.type === 'swoop')
    expect(dives).toHaveLength(PASSES)
    expect(dives[0]).toMatchObject({ high: false })
    expect(dives.map((n) => n.type === 'swoop' && n.dir)).toEqual([dives[0], dives[1], dives[2]].map((_, i) => (i % 2 ? -1 : 1) * (dives[0].type === 'swoop' ? dives[0].dir : 1)))
    expect(w.puddles).toHaveLength(3)
  })

  it('低飞跳过去，高飞站着别跳', () => {
    const pass = (high: boolean, jump: boolean) => {
      const { w } = face('dummy', 2000)
      w.wyrm = { x: 1000 - 28 * 9, y: 0, facing: 1, phase: 'alive', age: PASS_WARN, drawn: 1, fuse: 0, pass: 1, high }
      const events = jump ? run(w, 1, frame(['jump'])) : []
      return count(events.concat(run(w, 22, frame([], jump ? ['jump'] : []))), 'playerHit')
    }
    expect([pass(false, true), pass(false, false)]).toEqual([0, 1])
    expect([pass(true, false), pass(true, true)]).toEqual([0, 1])
    // 站着的石猴正好矮高飞的一截
    expect(HIGH_BAND.bottom).toBeLessThan(new World().playerHurtbox.y)
    expect(LOW_BAND.top).toBeGreaterThan(-100)
    // 预警的时候碰不到人
    const { w } = face('dummy', 2000)
    w.wyrm = { x: 1000, y: 0, facing: 1, phase: 'alive', age: 0, drawn: 1, fuse: 0, pass: 0, high: false }
    expect(wyrmBox(w.wyrm)).toBeNull()
    expect(has(run(w, PASS_WARN - 1), 'playerHit')).toBe(false)
  })

  it('龙还没点睛就打不死；这时跌破两成立刻去点睛，不再另画一条', () => {
    const { w, e } = drawn()
    Object.assign(e, { gate: 3, hp: 4 })
    const events = poke(w, e)
    expect(e.dying).toBe(false)
    expect(e.act).toBe('dot')
    expect(events.filter((n) => n.type === 'sketch')).toHaveLength(0)
    expect(e.gate).toBe(enemyDefs.brush.gates!.length)
    // 关口都闯完了，龙没点睛照样倒不下
    e.act = null
    Object.assign(e, { hp: 2, safe: 0, y: 0, grounded: true })
    w.wyrm!.fuse = 999
    poke(w, e)
    expect(e.hp).toBe(1)
    w.wyrm = null
    e.safe = 0
    poke(w, e)
    expect(e.dying).toBe(true)
  })

  it('墨龙在场时，他歇得久一倍', () => {
    const idle = (alive: boolean) => {
      const { w, e } = boss(4, 0.9, 300)
      if (alive) w.wyrm = { x: 0, y: 0, facing: 1, phase: 'alive', age: 0, drawn: 1, fuse: 0, pass: 0, high: false }
      e.cooldown = 0
      begin(w, e, 'dip')
      e.hole = 0
      Object.assign(e, { actFrame: e.windup + attacks.dip.active + attacks.dip.recovery })
      run(w, 1)
      return e.cooldown
    }
    expect(idle(true) / idle(false)).toBeCloseTo(2, 0)
  })

  /** 在一块平地上从头打到尾，数一数见到几次点睛 */
  const duel = (bot: Bot, seed: number, boost = 1) => {
    const w = veteran(12)
    w.luck = seed * 7919
    w.stats.attack = (1 + w.stats.attack) * boost - 1
    w.immortal = true
    const arena: StageDef = { ...dojo, width: 1120, start: 260, spawns: [], steles: [], power: { hp: 2, damage: 1.8 }, sections: [{ title: '', tip: '', left: 0, right: 1120, boss: true, waves: [[{ kind: 'brush', x: 800 }]] }] }
    w.enterStage(arena)
    let dots = 0
    for (let t = 0; t < 60 * 400 && w.run!.phase !== 'won'; t++) {
      w.step(bot(w, t))
      dots += w.events.filter((e) => e.type === 'windup' && e.attack === 'dot').length
    }
    expect(w.run!.phase).toBe('won')
    return dots
  }

  it('正常打见到两次点睛；伤害高得离谱，也至少见到一次', () => {
    for (const seed of [1, 2, 3]) {
      expect(duel(skilled(careful), seed)).toBeGreaterThanOrEqual(2)
      expect(duel(masher, seed)).toBeGreaterThanOrEqual(2)
      expect(duel(skilled(careful), seed, 60)).toBeGreaterThanOrEqual(1)
    }
  })
})

describe('墨妖出场', () => {
  it('无底洞里墨蝌蚪从第七层、偷油鼠从第八层起出现；墨蝌蚪和临摹生能当妖将，老鼠和门神当不了', () => {
    const first: Partial<Record<EnemyKind, number>> = {}
    const leaders = new Set<EnemyKind>()
    for (let s = 0; s < 60; s++) {
      for (let d = 1; d <= 20; d++) {
        for (const { kind, elite } of floorAt(s * 977 + 5, d).stage.sections[0].waves.flat()) {
          first[kind] = Math.min(first[kind] ?? Infinity, d)
          if (elite) leaders.add(kind)
        }
      }
    }
    for (const kind of leaders) expect(enemyDefs[kind].drop, kind).toBeDefined()
    expect([...leaders]).toEqual(expect.arrayContaining(['tadpole', 'copycat']))
    for (const kind of ['rat', 'guard'] as const) expect(leaders).not.toContain(kind)
    expect(first.tadpole).toBe(7)
    expect(first.rat).toBe(8)
    expect(first.guard).toBeGreaterThanOrEqual(10)
    expect(first.guard).toBeLessThanOrEqual(11)
    expect(first.copycat).toBe(12)
  })

  it('无底洞里门神总是一次来两扇，一左一右；临摹生一波最多一个', () => {
    let pairs = 0
    for (let s = 0; s < 60; s++) {
      for (let d = 1; d <= 30; d++) {
        const { stage } = floorAt(s * 977 + 5, d)
        for (const wave of stage.sections[0].waves) {
          expect(wave.length).toBeLessThanOrEqual(5)
          expect(wave.filter((n) => n.kind === 'copycat').length).toBeLessThanOrEqual(1)
          const doors = wave.filter((n) => n.kind === 'guard')
          expect([0, 2]).toContain(doors.length)
          if (doors.length === 0) continue
          pairs++
          expect((doors[0].x - stage.width / 2) * (doors[1].x - stage.width / 2)).toBeLessThan(0)
        }
      }
    }
    expect(pairs).toBeGreaterThan(30)
  })

  it('练武场里四种都有，两扇门神开场就是一对', () => {
    const kinds = dojo.spawns.map((s) => s.kind)
    expect(kinds).toContain('tadpole')
    expect(kinds).toContain('rat')
    expect(kinds).toContain('copycat')
    const doors = new World().enemies.filter((e) => e.kind === 'guard')
    expect(doors.map((e) => e.mate)).toEqual([doors[1].id, doors[0].id])
    for (const s of dojo.spawns) expect(s.x).toBeLessThan(dojo.width - 100)
  })

  it('钻走的老鼠不算打倒，但不会卡住这一波', () => {
    const stage: StageDef = { ...dojo, width: 1300, start: 300, spawns: [], sections: [{ title: '', tip: '', left: 0, right: 1300, waves: [[{ kind: 'rat', x: 1000 }]] }] }
    const w = new World(undefined, undefined, [])
    w.enterStage(stage)
    until(w, () => w.enemies.length > 0, 300)
    const [e] = w.enemies
    e.loot = { what: 'mp', amount: 20 }
    pour(w, 1000)
    const events = until(w, () => w.run!.section > 0, 600)
    expect(has(events, 'sectionClear')).toBe(true)
    expect(w.run!.kills).toBe(0)
    expect(PUDDLE_HALF).toBeLessThan(SLAM_REACH)
  })
})

describe('第三关套装', () => {
  function dress(theme: Theme, pieces: number, spawns: Spawn[] = []) {
    const w = new World(undefined, undefined, spawns)
    w.aggro = false
    const bag = newBag()
    slots.slice(0, pieces).forEach((slot, i) => (bag.worn[slot] = forge(i + 1, theme, 0, () => 0.5, slot)))
    w.useBag(bag)
    Object.assign(w.stats, { crit: 0, attack: 0 })
    w.player.hp = w.maxHp
    w.player.x = 940
    return w
  }
  const hits = (events: GameEvent[]) => events.flatMap((e) => (e.type === 'hit' ? [e] : []))
  const swing = (w: World, n = 10) => run(w, 1, frame(['attack'])).concat(run(w, n))
  const cast = (w: World, id: SkillId, n = 0) => {
    w.hero.ranks[id] = Math.max(1, w.hero.ranks[id])
    return run(w, 1, frame([id])).concat(run(w, n))
  }

  it('砚池两件：空中下砸更疼，别的不变', () => {
    const slam = (pieces: number) => hits(slamDown(Object.assign(dress('tadpole', pieces, [{ kind: 'dummy', x: 950 }])))).find((e) => e.move === 'slam')!.damage
    expect(slam(2)).toBe(Math.round(slam(1) * (1 + setPower.tadpole.slam)))
    expect(hits(swing(dress('tadpole', 2, [{ kind: 'dummy', x: 1000 }])))[0].damage).toBe(defaultMoves.light1.damage)
  })

  it('砚池四件：下砸落地留一洼金墨，敌人踩着走得慢、受伤多，Boss 只多受伤；最多两洼，不占墨洼的名额', () => {
    const w = dress('tadpole', 4)
    slamDown(w)
    expect(w.gilt).toHaveLength(1)
    expect(w.puddles).toHaveLength(0)
    expect(mired(w)).toBe(false)
    for (const x of [1200, 1500]) {
      run(w, 40)
      Object.assign(w.player, { x })
      slamDown(w)
    }
    expect(w.gilt).toHaveLength(setPower.tadpole.pools)
    run(w, setPower.tadpole.pool)
    expect(w.gilt).toHaveLength(0)

    const walked = (kind: EnemyKind, gold: boolean) => {
      const v = new World(undefined, undefined, [{ kind, x: 1300 }])
      v.player.x = 1000
      Object.assign(v.enemies[0], { cooldown: 9999, alert: true, facing: -1 })
      if (gold) v.gilt = [1300, 1240, 1180].map((x, id) => ({ id, x, age: 0, left: 999 }))
      const { x } = v.enemies[0]
      run(v, 30)
      return x - v.enemies[0].x
    }
    expect(walked('brute', true) / walked('brute', false)).toBeCloseTo(setPower.tadpole.slow)
    expect(walked('bell', true)).toBeCloseTo(walked('bell', false))
    for (const kind of ['dummy', 'bell'] as const) {
      const v = dress('tadpole', 1, [{ kind, x: 1000 }])
      v.gilt = [{ id: 1, x: 1000, age: 0, left: 999 }]
      expect(hits(swing(v))[0].damage).toBe(Math.round(defaultMoves.light1.damage * (1 + setPower.tadpole.hurt)))
    }
  })

  it('灯油两件：打倒敌人回灵力', () => {
    const w = dress('rat', 2, [{ kind: 'shroom', x: 1000 }])
    w.enemies[0].hp = 1
    w.hero.mp = 20
    const plain = dress('rat', 1, [{ kind: 'shroom', x: 1000 }])
    plain.enemies[0].hp = 1
    plain.hero.mp = 20
    swing(w)
    swing(plain)
    expect(w.hero.mp - plain.hero.mp).toBeCloseTo(setPower.rat.mp)
  })

  it('灯油四件：灵力不够拿怒气垫，先扣灵力；怒气也不够就放不出来，擎天柱不受影响', () => {
    const w = dress('rat', 4)
    Object.assign(w.hero, { mp: 5, fury: 60 })
    expect(w.castBlock('whirl')).toBeNull()
    cast(w, 'whirl')
    expect(w.hero.mp).toBeLessThan(1)
    expect(w.hero.fury).toBeCloseTo(60 - 20 * setPower.rat.fury, 0)
    const poor = dress('rat', 4)
    Object.assign(poor.hero, { mp: 5, fury: 30 })
    expect(poor.castBlock('whirl')).toBe('mp')
    poor.hero.ranks.pillar = 1
    Object.assign(poor.hero, { mp: 100, fury: 60 })
    expect(poor.castBlock('pillar')).toBe('fury')
    const plain = dress('rat', 3)
    Object.assign(plain.hero, { mp: 5, fury: 60 })
    expect(plain.castBlock('whirl')).toBe('mp')
  })

  it('门神两件：普攻和突刺更疼，下砸和技能不算', () => {
    const w = dress('guard', 2, [{ kind: 'dummy', x: 1000 }])
    expect(hits(swing(w))[0].damage).toBe(Math.round(defaultMoves.light1.damage * (1 + setPower.guard.light)))
    const t = dress('guard', 2, [{ kind: 'dummy', x: 1010 }])
    t.player.running = true
    expect(hits(run(t, 1, frame(['attack'], ['attack', 'right'])).concat(run(t, 14)))[0]).toMatchObject({ move: 'thrust', damage: Math.round(defaultMoves.thrust.damage * (1 + setPower.guard.light)) })
    const s = dress('guard', 2, [{ kind: 'dummy', x: 950 }])
    expect(hits(slamDown(s)).find((e) => e.move === 'slam')!.damage).toBe(defaultMoves.slam.damage)
    const u = dress('guard', 2, [{ kind: 'dummy', x: 1000 }])
    expect(hits(cast(u, 'launcher', 12))[0].damage).toBe(defaultMoves.launcher.damage)
  })

  it('门神四件：如意砸后面紧跟一记重影，不再甩窑火', () => {
    const w = dress('guard', 4, [{ kind: 'dummy', x: 1020 }])
    w.sets.jar = 4
    Object.assign(w.player, { move: 'light5', moveFrame: defaultMoves.light5.startup })
    const events = run(w, 30)
    expect(events.filter((e) => e.type === 'doorEcho')).toHaveLength(1)
    const strikes = hits(events).filter((e) => e.move === 'light5')
    expect(strikes).toHaveLength(2)
    expect(strikes[1].damage / strikes[0].damage).toBeCloseTo(setPower.guard.echo, 1)
    expect(events.filter((e) => e.type === 'shotPop').length + w.shots.length).toBeLessThanOrEqual(1)
  })

  it('临摹两件：技能更疼，普攻不变', () => {
    const w = dress('copycat', 2, [{ kind: 'dummy', x: 1000 }])
    expect(hits(cast(w, 'launcher', 12))[0].damage).toBe(Math.round(defaultMoves.launcher.damage * (1 + setPower.copycat.skill)))
    expect(hits(swing(dress('copycat', 2, [{ kind: 'dummy', x: 1000 }])))[0].damage).toBe(defaultMoves.light1.damage)
  })

  it.each<[SkillId, number]>([['launcher', 990], ['whirl', 990], ['cloud', 1060]])('临摹四件：%s 用过一秒，墨影在原地照样再使一遍；三门本事共用冷却', (id, x) => {
    const w = dress('copycat', 4, [{ kind: 'dummy', x }])
    const first = hits(cast(w, id, setPower.copycat.wait - 2))
    w.player.x = 2000
    w.enemies[0].x = x
    Object.assign(w.enemies[0], { y: 0, vx: 0, vy: 0, state: 'idle', stun: 0, grounded: true, juggle: 0 })
    const events = run(w, 80)
    const again = hits(events)
    expect(events.filter((e) => e.type === 'shade')).toHaveLength(1)
    expect(again.length).toBeGreaterThan(0)
    expect(again[0].move).toBe(id)
    expect(again.at(-1)!.damage / first.at(-1)!.damage).toBeCloseTo(setPower.copycat.shade, 1)
    // 冷却没好，再放也不会有第二道影子
    expect(w.shadeRest).toBeGreaterThan(0)
    Object.assign(w.hero, { mp: 100 })
    for (const s of Object.keys(w.hero.cooldowns) as SkillId[]) w.hero.cooldowns[s] = 0
    until(w, () => w.player.move === null && w.player.grounded, 60)
    cast(w, 'launcher')
    expect(w.entities.filter((n) => n.kind === 'shade')).toHaveLength(0)
  })

  it('画龙两件：会心多一成', () => {
    expect(dress('brush', 2).sets.brush).toBe(2)
    const crit = (pieces: number) => totalStats(Object.fromEntries(slots.slice(0, pieces).map((slot, i) => [slot, forge(i + 1, 'brush', 0, () => 0.5, slot)])), 1).crit
    expect(crit(2) - crit(1)).toBeCloseTo(forge(2, 'brush', 0, () => 0.5, 'crown').main + setPower.brush.crit)
  })

  it('画龙四件：连击满三十下腾起墨龙，扫遍左右；它自己的命中不会接着触发', () => {
    const far = setPower.brush.reach - 60
    const w = dress('brush', 4, [{ kind: 'dummy', x: 1000 }, { kind: 'dummy', x: 940 + far }, { kind: 'dummy', x: 940 - far }, { kind: 'dummy', x: 940 + far + 200 }])
    w.combo = { hits: setPower.brush.every - 1, damage: 0, linger: 99 }
    const events = swing(w, 40)
    expect(events.filter((e) => e.type === 'wyrm')).toHaveLength(1)
    const swept = hits(events).filter((e) => e.damage === setPower.brush.damage)
    expect(swept.map((e) => w.enemies.findIndex((o) => o.id === e.enemy)).sort()).toEqual([0, 1, 2])
    expect(w.wyrmRest).toBeGreaterThan(0)
    w.combo.hits = setPower.brush.every * 2 - 1
    w.combo.linger = 99
    expect(has(swing(w, 10), 'wyrm')).toBe(false)
  })

  it('五种敌人各掉各的一套，名字不重样', () => {
    for (const kind of ['tadpole', 'rat', 'guard', 'copycat', 'brush'] as const) {
      expect(enemyDefs[kind].drop!.theme).toBe(kind)
      expect(themes).toContain(kind)
    }
    const names = themes.flatMap((t) => Object.values(themeDefs[t].items))
    expect(new Set(names).size).toBe(names.length)
    expect(new Set(themes.map((t) => themeDefs[t].name)).size).toBe(themes.length)
  })
})

describe('第三关：千灯画壁', () => {
  it('接在沉灯古渡后面；五段依次是各教一样，再打秃笔翁', () => {
    expect(journey.indexOf('mural')).toBe(journey.indexOf('ferry') + 1)
    expect(stages.mural).toBe(lanternMural)
    const { sections, power, par } = lanternMural
    expect(sections.map((s) => s.title)).toEqual(['白描长廊', '油灯龛', '朱漆门', '临摹阁', '点睛台'])
    expect(sections.map((s) => s.waves[0][0].kind)).toEqual(['tadpole', 'rat', 'guard', 'copycat', 'brush'])
    // 渗墨只用在第四段；打 Boss 的地方没有平台
    expect(sections.map((s) => !!s.leak)).toEqual([false, false, false, true, false])
    const arena = sections.at(-1)!
    expect(lanternMural.platforms.filter((f) => f.x + f.w > arena.left && f.x < arena.right)).toHaveLength(0)
    // 比第二关更硬更疼，评价也放得更宽
    expect(power!.hp).toBeGreaterThan(sunkenFerry.power!.hp)
    expect(power!.damage).toBeGreaterThan(sunkenFerry.power!.damage)
    expect(par!.hurt[0]).toBeGreaterThan(sunkenFerry.par!.hurt[0])
  })

  /** 从第一关按顺序打过来。ferries 是中间刷几趟沉灯古渡 */
  function trek(bot: Bot, geared: boolean, seed: number, ferries = 1) {
    const w = new World(undefined, undefined, [])
    w.luck = seed * 7919
    const go = (stage: StageDef, minutes: number) => {
      w.enterStage(stage)
      for (let t = 0; t < 3600 * minutes && w.run!.phase !== 'won'; t++) {
        const fighting = w.enemies.some((e) => e.state !== 'dead')
        w.step(fighting ? bot(w, t) : stroll(w, t))
        train(w)
      }
      if (geared) {
        for (const slot of slots) {
          const best = [...w.bag.items, w.bag.worn[slot]].filter((i) => i?.slot === slot).sort((a, b) => b!.rarity - a!.rarity || b!.main - a!.main)[0]
          if (best && best !== w.bag.worn[slot]) w.equip(best.id)
        }
      }
      return { ...w.run!, grade: gradeRun(w.run!, stage.par) }
    }
    go(cloudTerrace, 15)
    for (let i = 0; i < ferries; i++) go(sunkenFerry, 20)
    const { level } = w.hero
    return { ...go(lanternMural, 20), level }
  }
  const smart = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => trek(skilled(careful), true, seed))

  it('按顺序打过来正好十二级上下；会躲会放技能的都能过，几乎不倒下，拿甲要看发挥', () => {
    for (const r of smart) {
      expect(r.phase).toBe('won')
      expect(Math.abs(r.level - lanternMural.advice!)).toBeLessThanOrEqual(1)
    }
    expect(smart.reduce((sum, r) => sum + r.deaths, 0)).toBeLessThanOrEqual(2)
    const aces = smart.filter((r) => r.grade === '甲').length
    expect(aces).toBeGreaterThanOrEqual(2)
    expect(aces).toBeLessThan(smart.length)
  })

  it('只会躲、不穿装备的也能过，倒下不超过四次', () => {
    for (const seed of [1, 2]) {
      const r = trek(careful, false, seed)
      expect(r.phase).toBe('won')
      expect(r.deaths).toBeLessThanOrEqual(4)
    }
  })

  it('乱按的惨得多；多刷几趟沉灯古渡再来，就过得去', () => {
    const mean = smart.reduce((sum, r) => sum + r.damageTaken, 0) / smart.length
    expect(trek(masher, true, 3).damageTaken).toBeGreaterThan(mean * 3)
    expect(trek(masher, true, 1, 3).phase).toBe('won')
  })
})
