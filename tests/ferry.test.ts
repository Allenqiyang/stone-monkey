import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anchorAt, attackPhase, isShut } from '../src/core/ai'
import { attacks, BLAST_RADIUS, BOLT_WARN, SHIELD_HP, VEIL_FRAMES, type AttackId } from '../src/core/attacks'
import { enemyDefs, type Enemy, type EnemyKind, type Spawn } from '../src/core/enemies'
import { shoot, summon } from '../src/core/foe-attacks'
import { blessed, forge, newBag, rollRarity, slots, type Theme } from '../src/core/gear'
import { maxHp } from '../src/core/skills'
import { cloudTerrace, gradeRun, journey, stages, sunkenFerry } from '../src/core/stage'
import { defaultTuning } from '../src/core/tuning'
import { SHOT_REFLECT_DAMAGE, WARD_FRAMES, World, type GameEvent } from '../src/core/world'
import { loadBest, saveBest } from '../src/ui/storage'
import { careful, frame, masher, skilled, stroll, train, type Bot } from './bots'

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

/** 玩家站在 1000 面朝右，小怪在指定距离外面朝玩家，暂时不会自己出手 */
function face(kind: EnemyKind, gap: number, extra: Spawn[] = []) {
  const w = new World(undefined, undefined, [{ kind, x: 1000 + gap }, ...extra])
  w.player.x = 1000
  for (const e of w.enemies) Object.assign(e, { cooldown: 9999, alert: true, facing: e.x >= 1000 ? -1 : 1 })
  return { w, e: w.enemies[0] }
}

const use = (e: Enemy, act: AttackId, windup = 20) => Object.assign(e, { act, actFrame: 0, windup, struck: false, aimX: e.x })

describe('蓑衣鹭：架招反击', () => {
  it('正面轻击被架住，不掉体力，架满三下立刻反击', () => {
    const { w, e } = face('heron', 70)
    const events: GameEvent[] = []
    for (let i = 0; i < 80 && e.act !== 'riposte'; i++) events.push(...run(w, 1, i % 9 ? frame() : frame(['attack'])))
    expect(count(events, 'block')).toBe(3)
    expect(has(events, 'hit')).toBe(false)
    expect(e.hp).toBe(e.maxHp)
    expect(e.act).toBe('riposte')
  })

  it('技能能破开架势，之后受伤加重', () => {
    const { w, e } = face('heron', 60)
    const events = run(w, 1, frame(['launcher'])).concat(run(w, 14))
    expect(has(events, 'guardBreak')).toBe(true)
    expect(events.find((x) => x.type === 'hit')).toMatchObject({ damage: Math.round(w.moves.launcher.damage * 1.5) })
    expect(e.dizzy).toBeGreaterThan(0)
  })

  it('奔跑突刺也能破开架势', () => {
    const { w, e } = face('heron', 90)
    w.player.running = true
    const events = run(w, 1, frame(['attack'], ['attack', 'right'])).concat(run(w, 12))
    expect(w.player.move).toBe('thrust')
    expect(has(events, 'guardBreak')).toBe(true)
    expect(e.dizzy).toBeGreaterThan(0)
  })

  it('绕到背后打就架不住', () => {
    const { w, e } = face('heron', 60)
    e.facing = 1
    const events = run(w, 1, frame(['attack'])).concat(run(w, 6))
    expect(has(events, 'block')).toBe(false)
    expect(has(events, 'hit')).toBe(true)
  })

  it('凌空啄扑空后长喙卡在地里，受伤加重', () => {
    const { w, e } = face('heron', 200)
    use(e, 'dive', 40)
    until(w, () => e.actFrame >= 36)
    expect(e.y).toBeLessThan(-180)
    w.player.x = e.x - 200
    until(w, () => attackPhase(e)?.phase === 'recovery')
    expect(w.player.hp).toBe(maxHp(1))
    expect(e.y).toBe(0)
    w.player.x = e.x - 70
    const events = run(w, 1, frame(['attack'])).concat(run(w, 6))
    expect(events.find((x) => x.type === 'hit')).toMatchObject({ damage: Math.round(w.moves.light1.damage * 1.35) })
  })
})

describe('鼓灯鲀：悬空与自爆', () => {
  it('平时悬在空中，被打中才掉下来，起身后重新浮起', () => {
    const { w, e } = face('puffer', 60)
    run(w, 60)
    expect(e.y).toBeLessThan(-80)
    run(w, 1, frame(['launcher']))
    until(w, () => e.state === 'down', 200)
    expect(e.y).toBe(0)
    until(w, () => e.state === 'idle' && e.y < -80, 300)
  })

  it('最后一击把它打飞，撞上同伙炸开；不伤玩家', () => {
    const { w, e } = face('puffer', 60, [{ kind: 'vine', x: 1190 }])
    const vine = w.enemies[1]
    e.hp = 1
    const events = run(w, 1, frame(['launcher'])).concat(run(w, 120))
    expect(has(events, 'blast')).toBe(true)
    expect(vine.hp).toBeLessThan(vine.maxHp)
    expect(w.player.hp).toBe(maxHp(1))
  })

  it('伤重后追着玩家自爆，跑开就没事，站着会挨炸', () => {
    const boom = (away: boolean) => {
      const { w, e } = face('puffer', 120)
      e.hp = e.maxHp * 0.3
      e.cooldown = 0
      until(w, () => e.act === 'burst')
      until(w, () => e.windup - e.actFrame < 4)
      if (away) w.player.x = e.x - BLAST_RADIUS * 2
      const events = run(w, 8)
      expect(has(events, 'blast')).toBe(true)
      expect(e.state).toBe('dead')
      return maxHp(1) - w.player.hp
    }
    expect(boom(false)).toBe(attacks.burst.damage)
    expect(boom(true)).toBe(0)
  })
})

describe('拖锚鲶：远处钩人', () => {
  it('勾住玩家拖到跟前，接着砸地，中间留有躲开的时间', () => {
    const { w, e } = face('catfish', 340)
    use(e, 'hook')
    const events = until(w, () => e.act === 'slam', 200)
    expect(has(events, 'hooked')).toBe(true)
    expect(Math.abs(w.player.x - e.x)).toBeLessThan(80)
    until(w, () => w.player.hurt === 0, 40)
    expect(e.windup - e.actFrame).toBeGreaterThan(18)
  })

  it('看准锚头挥棍能打回去，它自己晕住', () => {
    const { w, e } = face('catfish', 340)
    use(e, 'hook')
    until(w, () => (anchorAt(e)?.x ?? 9999) - 1000 < 150)
    const events = run(w, 1, frame(['attack'])).concat(run(w, 8))
    expect(has(events, 'reflect')).toBe(true)
    expect(e.dizzy).toBeGreaterThan(80)
    expect(w.player.hp).toBe(maxHp(1))
  })

  it('站到平台上就勾不着', () => {
    const { w, e } = face('catfish', 340)
    w.stage = { ...w.stage, platforms: [{ x: 900, y: -112, w: 200 }] }
    w.player.y = -112
    use(e, 'hook')
    expect(has(run(w, 100), 'playerHit')).toBe(false)
    e.cooldown = 0
    e.act = null
    run(w, 5)
    expect(e.act).toBeNull()
  })
})

describe('莲灯婆：撑灯护同伙', () => {
  const pair = () => {
    const { w, e } = face('lotus', 400, [{ kind: 'shroom', x: 1070 }])
    const ally = w.enemies[1]
    e.cooldown = 0
    until(w, () => ally.shield > 0)
    e.cooldown = 9999
    ally.cooldown = 9999
    ally.x = 1070
    return { w, e, ally }
  }

  it('给同伙罩上灯罩，罩碎之前不掉体力也打不断', () => {
    const { w, ally } = pair()
    expect(ally.shield).toBe(SHIELD_HP)
    const events = run(w, 1, frame(['attack'])).concat(run(w, 6))
    expect(events.find((x) => x.type === 'hit')).toMatchObject({ soak: 'shield', armored: true })
    expect(ally.hp).toBe(ally.maxHp)
    expect(ally.shield).toBeLessThan(SHIELD_HP)
    expect(ally.state).toBe('idle')
  })

  it('撑灯的一倒，灯罩全碎', () => {
    const { w, e, ally } = pair()
    e.hp = 1
    e.x = 930
    w.player.facing = -1
    const events = run(w, 1, frame(['attack'], ['attack', 'left'])).concat(run(w, 10))
    expect(has(events, 'kill')).toBe(true)
    expect(has(events, 'shieldBreak')).toBe(true)
    expect(ally.shield).toBe(0)
  })

  it('施法途中被打中就断了', () => {
    const { w, e } = face('lotus', 70, [{ kind: 'shroom', x: 1400 }])
    w.enemies[1].cooldown = 9999
    use(e, 'bless', 54)
    e.ally = w.enemies[1].id
    run(w, 1, frame(['attack']))
    run(w, 80)
    expect(w.enemies[1].shield).toBe(0)
  })

  it('没有同伙需要照应时才自己出手', () => {
    const { w, e } = face('lotus', 320)
    e.cooldown = 0
    const events = until(w, () => w.shots.length > 0)
    expect(count(events, 'shoot')).toBe(3)
  })
})

describe('落雷', () => {
  const storm = () => {
    const w = new World(undefined, undefined, [])
    w.enterStage(sunkenFerry)
    w.run!.section = 2
    w.reset()
    w.player.x = sunkenFerry.sections[2].left + 260
    run(w, 60)
    w.immortal = true
    for (const e of w.enemies) Object.assign(e, { cooldown: 9999, safe: 0 })
    return w
  }

  it('只在雷雨段落出现，先预警再劈下，锁定后走开就能躲', () => {
    const w = storm()
    until(w, () => w.bolts.length > 0, sunkenFerry.sections[2].storm! + 10)
    run(w, BOLT_WARN - 10)
    const { x } = w.bolts[0]
    w.player.x = x - 160
    const events = run(w, 14)
    expect(events.find((e) => e.type === 'bolt')).toMatchObject({ x })
    expect(has(events, 'playerHit')).toBe(false)

    const calm = new World(undefined, undefined, [])
    calm.enterStage(sunkenFerry)
    calm.player.x = sunkenFerry.sections[0].left + 260
    calm.immortal = true
    expect(has(run(calm, 1200), 'boltWarn')).toBe(false)
  })

  it('不躲会挨劈，小怪站在底下同样会被劈', () => {
    const w = storm()
    const e = w.enemies[0]
    e.x = w.player.x + 20
    w.bolts = [{ id: 999, x: w.player.x, age: BOLT_WARN - 2 }]
    const events = run(w, 4)
    expect(has(events, 'playerHit')).toBe(true)
    expect(e.hp).toBeLessThan(e.maxHp)
  })
})

describe('吞灯老蜃', () => {
  const boss = (gap = 90) => {
    const w = new World(undefined, undefined, [])
    w.enterStage(sunkenFerry)
    w.run!.section = 4
    w.reset()
    w.player.x = sunkenFerry.sections[4].left + 260
    run(w, 60)
    const e = w.enemies[0]
    Object.assign(e, { safe: 0, cooldown: 9999, facing: -1 })
    w.player.x = e.x - gap
    w.player.facing = 1
    w.immortal = true
    return { w, e }
  }
  const strike = (w: World) => {
    const hit = run(w, 1, frame(['attack'])).concat(run(w, 8)).find((x) => x.type === 'hit')
    if (hit?.type !== 'hit') throw new Error('没有命中')
    return hit
  }

  it('合壳时只受三成伤害，张口时受全额', () => {
    const { w, e } = boss()
    expect(isShut(e)).toBe(true)
    expect(strike(w)).toMatchObject({ soak: 'shell', damage: Math.round(w.moves.light1.damage * 0.3) })
    const open = boss()
    use(open.e, 'pearls', 40)
    open.e.actFrame = 30
    expect(isShut(open.e)).toBe(false)
    expect(strike(open.w)).toMatchObject({ soak: null, damage: open.w.moves.light1.damage })
  })

  it('鲸吞会把身前的玩家往嘴里拽，往外跑能跑掉，被咬到很疼', () => {
    const { w, e } = boss(260)
    use(e, 'gulp', 5)
    const x = w.player.x
    run(w, 40)
    expect(w.player.x).toBeGreaterThan(x + 50)
    expect(has(until(w, () => attackPhase(e)?.phase === 'recovery'), 'playerHit')).toBe(true)

    const far = boss(260)
    use(far.e, 'gulp', 5)
    const events = run(far.w, 100, frame([], ['left']))
    expect(has(events, 'playerHit')).toBe(false)
    expect(far.w.player.x).toBeLessThan(far.e.x - 260)
  })

  it('站在它背后不受吸力影响', () => {
    const { w, e } = boss(-200)
    use(e, 'gulp', 5)
    const x = w.player.x
    run(w, 60)
    expect(w.player.x).toBe(x)
  })

  it('把鼓灯鲀吸进嘴里会在肚里炸开，晕上好一阵', () => {
    const { w, e } = boss(420)
    use(e, 'gulp', 5)
    e.summons = 1
    summon(w, e)
    const puffers = w.enemies.filter((o) => o.kind === 'puffer')
    Object.assign(puffers[0], { x: e.x - 200, cooldown: 9999 })
    Object.assign(puffers[1], { x: e.x + 200, cooldown: 9999 })
    const events = until(w, () => e.dizzy > 0, 90)
    expect(has(events, 'choke')).toBe(true)
    expect(puffers[0].state).toBe('dead')
    expect(puffers[1].state).toBe('idle')
    expect(e.hp).toBeLessThan(e.maxHp)
  })

  it('趁它张口把珠子打回去，伤害接近翻倍', () => {
    const { w, e } = boss(300)
    use(e, 'pearls', 40)
    e.actFrame = 45
    shoot(w, e, -4, 0, 'pearls')
    Object.assign(w.shots[0], { x: w.player.x + 60, y: -50, vy: 0 })
    const events = run(w, 1, frame(['attack'])).concat(run(w, 40))
    const hit = events.find((x) => x.type === 'hit')
    expect(has(events, 'reflect')).toBe(true)
    expect(hit).toMatchObject({ damage: Math.round(SHOT_REFLECT_DAMAGE * 1.8) })
  })

  it('落雷能把合着的壳劈开', () => {
    const { w, e } = boss(400)
    w.bolts = [{ id: 999, x: e.x, age: BOLT_WARN - 1 }]
    const events = run(w, 2)
    expect(has(events, 'pry')).toBe(true)
    expect(e.dizzy).toBeGreaterThan(60)
    expect(isShut(e)).toBe(false)
  })

  it('体力跌破关口时强行挣脱眩晕放大招，不会被一路锁死', () => {
    const { w, e } = boss()
    const used: string[] = []
    for (const life of [0.73, 0.51, 0.36]) {
      Object.assign(e, { hp: Math.ceil(e.maxHp * life), dizzy: 200, act: null, safe: 0, veil: 0, hitstop: 0 })
      for (const o of w.enemies) if (o !== e) o.state = 'dead'
      w.enemies = [e]
      w.player.x = e.x - 90
      Object.assign(w.player, { facing: 1, move: null, hitstop: 0, hurt: 0, x: e.x - 90 })
      // 一棍打不到关口，就补足差额
      e.hp = Math.floor(e.maxHp * (life - 0.01)) + 5
      run(w, 1, frame(['attack']))
      run(w, 12)
      used.push(e.act ?? '')
      expect(e.dizzy).toBe(0)
      expect(e.safe).toBeGreaterThan(0)
      run(w, 40)
    }
    expect(used).toEqual(['summon', 'mirage', 'summon'])
  })

  it('关口没闯完之前，再重的一击也打不死', () => {
    const { w, e } = boss()
    Object.assign(e, { hp: 5, dizzy: 200 })
    run(w, 1, frame(['attack']))
    run(w, 8)
    expect(e.dying).toBe(false)
    expect(e.hp).toBe(1)
  })

  it('刚从眩晕里醒来时，韧性掉得慢', () => {
    const drain = (steady: number) => {
      const { w, e } = boss()
      use(e, 'pearls', 40)
      Object.assign(e, { actFrame: 30, steady })
      const before = e.poise
      strike(w)
      return before - e.poise
    }
    expect(drain(200)).toBeCloseTo(drain(0) / 4)
  })

  it('唤潮的潮头从两边夹过来，跳起来能躲', () => {
    const { w, e } = boss(400)
    use(e, 'surge', 4)
    run(w, 6)
    const tides = w.shots.filter((s) => s.act === 'surge')
    expect(tides).toHaveLength(2)
    expect(Math.sign(tides[0].vx)).toBe(-Math.sign(tides[1].vx))
    expect(tides.every((s) => (w.player.x - s.x) * s.vx > 0)).toBe(true)
  })

  describe('蜃景', () => {
    const veil = () => {
      const { w, e } = boss(500)
      e.count = 1
      use(e, 'mirage', 4)
      const events = run(w, 6)
      return { w, e, events, phantoms: w.enemies.filter((o) => o.phantom) }
    }

    it('留下两个幻身，血条只认真身', () => {
      const { w, e, events, phantoms } = veil()
      expect(has(events, 'mirage')).toBe(true)
      expect(phantoms).toHaveLength(2)
      expect(w.boss).toBe(e)
      expect(new Set([e.x, ...phantoms.map((o) => o.x)]).size).toBe(3)
    })

    it('幻身一碰就散，不给经验；打中真身则蜃景全破', () => {
      const { w, e, phantoms } = veil()
      const xp = w.hero.xp
      w.player.x = phantoms[0].x - 90
      w.player.facing = 1
      const first = run(w, 1, frame(['attack'])).concat(run(w, 8))
      expect(has(first, 'dispel')).toBe(true)
      expect(w.hero.xp).toBe(xp)
      expect(e.veil).toBeGreaterThan(0)
      run(w, 30)
      w.player.x = e.x - 90
      w.player.facing = 1
      const second = run(w, 1, frame(['attack'])).concat(run(w, 8))
      expect(has(second, 'veilBreak')).toBe(true)
      expect(phantoms.every((o) => o.state === 'dead')).toBe(true)
      expect(e.dizzy).toBeGreaterThan(100)
    })

    it('一直没识破，时间到了幻身自己散去', () => {
      const { w, e, phantoms } = veil()
      for (const o of [e, ...phantoms]) o.cooldown = 9999
      run(w, VEIL_FRAMES + 5)
      expect(phantoms.every((o) => o.state === 'dead')).toBe(true)
      expect(e.veil).toBe(0)
      expect(e.dizzy).toBe(0)
    })
  })
})

describe('第二关套装', () => {
  function dress(theme: Theme, pieces: number, spawns: Spawn[]) {
    const w = new World(undefined, undefined, spawns)
    w.aggro = false
    const bag = newBag()
    slots.slice(0, pieces).forEach((slot, i) => (bag.worn[slot] = forge(i + 1, theme, 0, () => 0.5, slot)))
    w.useBag(bag)
    w.stats.crit = 0
    w.stats.attack = 0
    w.player.hp = w.maxHp
    w.player.x = 940
    return w
  }

  it('鹭羽：闪身甩出羽刃，自动飞向敌人', () => {
    const w = dress('heron', 4, [{ kind: 'dummy', x: 1200 }])
    const events = run(w, 1, frame(['dodge'])).concat(run(w, 40))
    expect(events.find((e) => e.type === 'hit')).toMatchObject({ damage: Math.round(SHOT_REFLECT_DAMAGE * 0.6) })
  })

  it('河灯：两件对浮空敌人增伤，四件击倒后炸到旁边的敌人', () => {
    const w = dress('puffer', 4, [{ kind: 'shroom', x: 1000 }, { kind: 'dummy', x: 1080 }])
    w.enemies[0].hp = 1
    expect(has(run(w, 1, frame(['attack'])).concat(run(w, 8)), 'blast')).toBe(true)
    const air = dress('puffer', 2, [{ kind: 'dummy', x: 1000 }])
    Object.assign(air.enemies[0], { grounded: false, y: -20, vy: -4 })
    expect(run(air, 1, frame(['attack'])).concat(run(air, 8)).find((e) => e.type === 'hit')).toMatchObject({ damage: Math.round(air.moves.light1.damage * 1.2) })
  })

  it('沉锚：挑山把前方远处的小怪拽过来，拽不动有霸体的', () => {
    const w = dress('catfish', 4, [{ kind: 'shroom', x: 1200 }, { kind: 'brute', x: 1220 }])
    const events = run(w, 1, frame(['launcher'])).concat(run(w, 12))
    expect(count(events, 'tug')).toBe(1)
    expect(events.find((e) => e.type === 'hit')).toMatchObject({ kind: 'shroom' })
    expect(w.enemies[1].x).toBeGreaterThan(1200)
  })

  it('莲灯：灯罩挡下一次伤害，之后要重新攒', () => {
    const w = dress('lotus', 4, [])
    expect(has(run(w, WARD_FRAMES + 1), 'ward')).toBe(true)
    const hit = { damage: 20, stun: 10, knockX: 0, knockY: 0 }
    w.hurtPlayer(hit, 1)
    expect(w.player.hp).toBe(w.maxHp)
    expect(w.ward).toBe(false)
    run(w, 60)
    w.hurtPlayer(hit, 1)
    expect(w.player.hp).toBe(w.maxHp - 20)
  })

  it('蜃楼：筋斗云留下蜃影，片刻后炸开', () => {
    const w = dress('clam', 4, [{ kind: 'dummy', x: 900 }])
    w.hero.ranks.cloud = 1
    const events = run(w, 1, frame(['cloud'], ['cloud', 'right'])).concat(run(w, 60))
    expect(has(events, 'blast')).toBe(true)
    expect(events.some((e) => e.type === 'hit' && e.move === 'cloud')).toBe(true)
    expect(w.player.hp).toBe(w.maxHp)
  })
})

describe('关卡设置', () => {
  it.each(journey.map((id) => stages[id]))('$name 分段不重叠，小怪和平台都摆在合理位置', (stage) => {
    stage.sections.forEach((s, i) => {
      if (i > 0) expect(s.left).toBeGreaterThan(stage.sections[i - 1].right)
      for (const spawn of [...s.waves, ...(s.alt ?? [])].flat()) {
        expect(spawn.x).toBeGreaterThan(s.left)
        expect(spawn.x).toBeLessThan(s.right)
        if (spawn.y) expect(stage.platforms.some((f) => f.y === spawn.y && spawn.x > f.x && spawn.x < f.x + f.w)).toBe(true)
      }
    })
    expect(stage.sections.at(-1)!.right).toBeLessThan(stage.width)
    // 跳不上去的高台，边上得有一股气流
    for (const f of stage.platforms) if (-f.y >= defaultTuning.jump.height) expect(stage.vents?.some((v) => v.x > f.x - 110 && v.x < f.x + f.w + 110)).toBe(true)
  })

  it('第二关的小怪更硬更疼，掉落品质更高', () => {
    const w = new World(undefined, undefined, [])
    w.enterStage(sunkenFerry)
    w.player.x = sunkenFerry.sections[0].left + 260
    run(w, 60)
    expect(w.enemies[0].maxHp).toBe(Math.round(enemyDefs.heron.hp * sunkenFerry.power!.hp))
    w.hurtPlayer({ damage: 10, stun: 1, knockX: 0, knockY: 0 }, 1)
    expect(w.player.hp).toBe(maxHp(1) - Math.round(10 * sunkenFerry.power!.damage))
    const weights = [60, 29, 9, 2]
    const good = (list: readonly number[]) => Array.from({ length: 100 }, (_, i) => rollRarity(list, i / 100)).filter((r) => r >= 2).length
    expect(good(blessed(weights, sunkenFerry.fortune!))).toBeGreaterThan(good(weights))
  })

  it('两关各有自己的评价标准', () => {
    const tough = { frames: 60 * 400, damageTaken: 180, deaths: 0 }
    expect(gradeRun(tough, sunkenFerry.par)).toBe('甲')
    expect(gradeRun(tough, cloudTerrace.par)).toBe('乙')
  })
})

describe('分关纪录', () => {
  beforeEach(() => {
    const box = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('第一关沿用旧存档，两关互不影响', () => {
    localStorage.setItem('stone-monkey:best:v1', JSON.stringify({ frames: 9000, grade: '乙' }))
    expect(loadBest('cloud')).toEqual({ frames: 9000, grade: '乙' })
    expect(loadBest('ferry')).toBeNull()
    expect(saveBest('ferry', { frames: 20000, grade: '丙' })).toBe(true)
    expect(saveBest('ferry', { frames: 21000, grade: '丙' })).toBe(false)
    expect(loadBest('cloud')).toEqual({ frames: 9000, grade: '乙' })
  })
})

describe('第二关整关模拟', () => {
  function play(w: World, bot: Bot, limit = 60 * 900) {
    let t = 0
    for (; t < limit && w.run!.phase !== 'won'; t++) {
      const fighting = w.enemies.some((e) => e.state !== 'dead')
      w.step(fighting ? bot(w, t) : stroll(w, t))
      train(w)
    }
    return { ...w.run!, seconds: Math.round(t / 60), grade: gradeRun(w.run!, w.stage.par) }
  }

  /** 先打通第一关，再决定穿不穿捡到的装备 */
  function journeyOf(bot: Bot, dressed: boolean, seed?: number) {
    const w = new World(undefined, undefined, [])
    if (seed) w.luck = seed * 7919
    w.enterStage(cloudTerrace)
    play(w, bot)
    if (dressed) {
      for (const slot of slots) {
        const best = w.bag.items.filter((i) => i.slot === slot).sort((a, b) => b.rarity - a.rarity || b.main - a.main)[0]
        if (best) w.equip(best.id)
      }
    }
    w.enterStage(sunkenFerry)
    return play(w, bot, 60 * 1200)
  }

  const smart = journeyOf(skilled(careful), true)
  const plain = journeyOf(careful, false)
  // 乱按过不过得去看运气，一局说明不了什么，多打几局
  const mash = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => journeyOf(masher, true, seed))
  const bare = journeyOf(masher, false)
  if (process.env.BALANCE) {
    const row = ({ phase, seconds, damageTaken, deaths, grade }: ReturnType<typeof play>) => ({ 结果: phase, 用时: seconds, 受伤: damageTaken, 倒下: deaths, 评价: grade })
    console.table({ '会躲会技能，有装备': row(smart), '会躲只用普攻，无装备': row(plain), '乱按，无装备': row(bare), ...Object.fromEntries(mash.map((r, i) => [`乱按，有装备 ${i + 1}`, row(r)])) })
  }

  it('会躲又会用技能的不会倒下，只用普攻不穿装备也能过关', () => {
    expect(smart).toMatchObject({ phase: 'won', deaths: 0 })
    expect(plain.phase).toBe('won')
    expect(plain.deaths).toBeLessThanOrEqual(3)
  })

  it('乱按要付出代价，而装备能明显减轻', () => {
    // 装备跟着人物等级涨，运气好的一局能一次不倒，但也打得很难看
    for (const r of mash) expect(r.grade).toBe('丙')
    expect(mash.filter((r) => r.deaths === 0).length).toBeLessThanOrEqual(1)
    expect(mash.some((r) => r.phase === 'won')).toBe(true)
    expect(bare.phase).not.toBe('won')
  })
})
