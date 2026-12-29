import { describe, expect, it } from 'vitest'
import { floorAt } from '../src/core/abyss'
import { attackPhase } from '../src/core/ai'
import { attacks, DIG_FRAMES, LURK_CREEP, LURK_LOCK, type AttackId } from '../src/core/attacks'
import { enemyDefs, type Enemy, type EnemyKind, type Spawn } from '../src/core/enemies'
import { PINCH, REFUND_TIMES } from '../src/core/foe-attacks'
import {
  INK_DODGE, INK_WALK, inkAt, LEAK_FRAMES, mired, pour, PUDDLE_HALF, PUDDLE_LIFE, PUDDLE_MAX, PUDDLE_MERGE, SLAM_REACH, SPLASH_DAMAGE, SPLASH_REACH, SWAT_REACH,
} from '../src/core/puddles'
import { maxHp } from '../src/core/skills'
import { dojo, type StageDef } from '../src/core/stage'
import { isBrewing, isSunk, untouchable, World, type GameEvent } from '../src/core/world'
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

describe('墨妖出场', () => {
  it('无底洞里墨蝌蚪从第七层、偷油鼠从第八层起出现；还没有装备可掉，先不当妖将', () => {
    const first: Partial<Record<EnemyKind, number>> = {}
    for (let s = 0; s < 60; s++) {
      for (let d = 1; d <= 20; d++) {
        for (const { kind, elite } of floorAt(s * 977 + 5, d).stage.sections[0].waves.flat()) {
          first[kind] = Math.min(first[kind] ?? Infinity, d)
          if (elite) expect(enemyDefs[kind].drop, kind).toBeDefined()
        }
      }
    }
    expect(first.tadpole).toBe(7)
    expect(first.rat).toBe(8)
  })

  it('练武场里两种都有', () => {
    const kinds = dojo.spawns.map((s) => s.kind)
    expect(kinds).toContain('tadpole')
    expect(kinds).toContain('rat')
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
