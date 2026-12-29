import { describe, expect, it } from 'vitest'
import { enemyDefs } from '../src/core/enemies'
import { maxHp, skillIds, upgradeBlock } from '../src/core/skills'
import { cloudTerrace, gradeRun } from '../src/core/stage'
import { cloneTuning, defaultTuning } from '../src/core/tuning'
import { World, type GameEvent } from '../src/core/world'
import { assignNumbers, changedNumbers } from '../src/ui/storage'
import { careful, frame, masher, type Bot } from './bots'

const sections = cloudTerrace.sections

function level() {
  const w = new World(undefined, undefined, [])
  w.enterStage(cloudTerrace)
  return w
}

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}

const clear = (w: World) => {
  for (const e of w.enemies) Object.assign(e, { state: 'dead', deadTimer: 0 })
}

/** 直接跳到某一段的开战状态 */
function startSection(index: number) {
  const w = level()
  w.run!.section = index
  w.reset()
  w.player.x = sections[index].left + 260
  const events = run(w, 60)
  return { w, events }
}

describe('关卡数据', () => {
  it('分段互不重叠，小怪和石碑都在所属区域内', () => {
    sections.forEach((s, i) => {
      if (i > 0) expect(s.left).toBeGreaterThan(sections[i - 1].right)
      expect(s.right - s.left).toBeGreaterThan(800)
      for (const spawn of s.waves.flat()) {
        expect(spawn.x).toBeGreaterThan(s.left)
        expect(spawn.x).toBeLessThan(s.right)
        if (spawn.y) expect(cloudTerrace.platforms.some((f) => f.y === spawn.y && spawn.x > f.x && spawn.x < f.x + f.w)).toBe(true)
      }
    })
    expect(sections.at(-1)!.right).toBeLessThan(cloudTerrace.width)
  })

  it('所有平台单次跳跃都够得到', () => {
    for (const f of cloudTerrace.platforms) expect(-f.y).toBeLessThan(defaultTuning.jump.height)
  })
})

describe('闯关流程', () => {
  it('走进区域后锁屏出怪，清完一波来下一波，全清后放行并掉桃子', () => {
    const { w, events } = startSection(0)
    expect(events.some((e) => e.type === 'sectionStart')).toBe(true)
    expect(w.enemies).toHaveLength(sections[0].waves[0].length)
    w.player.x = 9999
    run(w, 1)
    expect(w.player.x).toBeLessThanOrEqual(sections[0].right)
    clear(w)
    run(w, 50)
    expect(w.enemies).toHaveLength(sections[0].waves[1].length)
    clear(w)
    const after = run(w, 3)
    expect(after.some((e) => e.type === 'sectionClear')).toBe(true)
    expect(w.locked).toBe(false)
    expect(w.peaches).toHaveLength(1)
  })

  it('桃子回复体力但不超过上限', () => {
    const { w } = startSection(0)
    clear(w)
    run(w, 50)
    clear(w)
    run(w, 3)
    w.player.hp = maxHp(1) - 10
    w.player.x = w.peaches[0].x
    const events = run(w, 60)
    expect(events.some((e) => e.type === 'heal' && e.amount === 10)).toBe(true)
    expect(w.player.hp).toBe(maxHp(1))
  })

  it('倒下后从当前段落重来，不用从头打', () => {
    const { w } = startSection(2)
    w.hurtPlayer({ damage: 9999, stun: 10, knockX: 0, knockY: 0 }, 1)
    run(w, 160)
    expect(w.run).toMatchObject({ section: 2, phase: 'travel', deaths: 1 })
    expect(w.player.x).toBeLessThan(sections[2].left + 230)
    expect(w.enemies).toHaveLength(0)
  })

  it('Boss 倒下后帮手溃散，随后结算', () => {
    const { w } = startSection(4)
    const boss = w.enemies[0]
    run(w, 120)
    boss.summons = 1
    w.summon(boss)
    boss.hp = 1
    boss.poise = 1
    w.player.x = boss.x - 80
    w.player.facing = 1
    w.immortal = true
    let events: GameEvent[] = []
    for (let i = 0; i < 900 && w.run!.phase !== 'won'; i++) events = events.concat(run(w, 1, careful(w, i)))
    expect(events.some((e) => e.type === 'bossDown')).toBe(true)
    expect(events.filter((e) => e.type === 'won')).toHaveLength(1)
    expect(w.enemies.filter((e) => e.state !== 'dead')).toHaveLength(0)
  })

  it('评价与表现对应', () => {
    expect(gradeRun({ frames: 6000, damageTaken: 40, deaths: 0 })).toBe('甲')
    expect(gradeRun({ frames: 6000, damageTaken: 200, deaths: 1 })).toBe('乙')
    expect(gradeRun({ frames: 6000, damageTaken: 200, deaths: 3 })).toBe('丙')
  })
})

describe('平台', () => {
  const platform = sections[1].waves[0][0]
  const at = () => {
    const w = level()
    w.player.x = 860
    return w
  }

  it('能从下方跳上去站住，走出边缘会掉下来', () => {
    const w = at()
    run(w, 1, frame(['jump']))
    run(w, 60, frame([], ['jump']))
    expect(w.player).toMatchObject({ grounded: true, y: -112 })
    w.player.x = 1000
    run(w, 40)
    expect(w.player.y).toBe(0)
  })

  it('按住下再跳可以落回地面', () => {
    const w = at()
    run(w, 1, frame(['jump']))
    run(w, 60, frame([], ['jump']))
    run(w, 1, frame(['jump'], ['jump', 'down']))
    run(w, 40, frame([], ['down']))
    expect(w.player.y).toBe(0)
  })

  it('高台上的瓮中灵不会自己走下来', () => {
    const { w } = startSection(1)
    w.immortal = true
    run(w, 300)
    const jar = w.enemies.find((e) => e.kind === 'jar')!
    expect(jar.y).toBe(platform.y)
  })
})

describe('哑钟', () => {
  const boss = () => {
    const { w } = startSection(4)
    run(w, 94)
    w.immortal = true
    w.enemies[0].cooldown = 60
    return { w, e: w.enemies[0] }
  }
  const use = (e: World['enemies'][number], act: 'drop' | 'toll' | 'clap', windup = 50) => Object.assign(e, { act, actFrame: 0, windup, struck: false })

  it('坠钟追着玩家落下，砸空后裂口外露、受伤更重', () => {
    const { w, e } = boss()
    use(e, 'drop')
    run(w, 48)
    expect(e.y).toBeLessThan(-300)
    expect(Math.abs(e.x - w.player.x)).toBeLessThan(330)
    const events = run(w, 20)
    expect(events.some((x) => x.type === 'quake')).toBe(true)
    expect(e.y).toBe(0)
    w.player.x = e.x - 90
    Object.assign(w.player, { facing: 1, hurt: 0, grounded: true, y: 0, move: null, hitstop: 0 })
    const hit = run(w, 1, frame(['attack'])).concat(run(w, 12)).find((x) => x.type === 'hit')
    expect(hit && hit.type === 'hit' && hit.damage).toBe(Math.round(w.moves.light1.damage * 1.35))
  })

  it('钟浪可以跳过去，站着不动会挨打', () => {
    const hurt = (jump: boolean) => {
      const { w, e } = boss()
      w.player.x = e.x - 330
      use(e, 'toll', 10)
      let hit = false
      for (let i = 0; i < 90; i++) {
        const near = w.shots.some((s) => s.wave && Math.abs(s.x - w.player.x) < 95 && (s.x - w.player.x) * s.vx < 0)
        hit ||= run(w, 1, jump && near ? frame(w.player.grounded ? ['jump'] : [], ['jump']) : frame()).some((x) => x.type === 'playerHit')
        if (e.act !== 'toll') break
      }
      return hit
    }
    expect(hurt(false)).toBe(true)
    expect(hurt(true)).toBe(false)
  })

  it('体力过半进入第二阶段，钟浪变成三连', () => {
    const { w, e } = boss()
    e.hp = enemyDefs.bell.hp / 2 + 1
    w.player.x = e.x - 90
    w.player.facing = 1
    run(w, 1, frame(['attack']))
    expect(run(w, 14).some((x) => x.type === 'rage')).toBe(true)
    w.shots = []
    use(e, 'toll', 10)
    e.hitstop = 0
    const waves = run(w, 60).filter((x) => x.type === 'wave')
    expect(waves).toHaveLength(3)
  })

  it('韧性打空后眩晕，绝技可以直接破防', () => {
    const { w, e } = boss()
    w.hero.ranks.pillar = 1
    w.hero.fury = 100
    w.player.x = e.x - 150
    w.player.facing = 1
    const events = run(w, 1, frame(['pillar'])).concat(run(w, 50))
    expect(events.some((x) => x.type === 'poiseBreak')).toBe(true)
    expect(e.dizzy).toBeGreaterThan(0)
  })
})

describe('整关模拟', () => {
  /** 边走边打，清完就往前走，有技能点就升级 */
  function play(bot: Bot, limit = 60 * 420) {
    const w = level()
    const log: string[] = []
    let t = 0
    for (; t < limit && w.run!.phase !== 'won'; t++) {
      const fighting = w.enemies.some((e) => e.state !== 'dead')
      const input = fighting ? bot(w, t) : frame(t % 90 === 0 ? ['jump'] : [], ['right', 'jump'])
      w.step(input)
      for (const id of skillIds) if (!upgradeBlock(w.hero, id)) w.upgradeSkill(id)
      for (const e of w.events) {
        if (e.type === 'sectionStart') log.push(`${(t / 60).toFixed(0)}s ${e.title} 体力${w.player.hp}/${maxHp(w.hero.level)} ${w.hero.level}级`)
        if (e.type === 'playerDown') log.push(`${(t / 60).toFixed(0)}s 倒下`)
      }
    }
    return { w, seconds: t / 60, log }
  }

  it('只用普攻和闪躲的机器人能打通全关', () => {
    const { w, seconds, log } = play(careful)
    if (process.env.BALANCE) {
      const mash = play(masher)
      console.log([...log, `会躲 ${w.run!.phase} ${seconds.toFixed(0)}s`, JSON.stringify(w.run), gradeRun(w.run!)].join('\n'))
      console.log([...mash.log, `乱按 ${mash.w.run!.phase} ${mash.seconds.toFixed(0)}s`, JSON.stringify(mash.w.run), gradeRun(mash.w.run!)].join('\n'))
    }
    expect(w.run!.phase, log.join(' | ')).toBe('won')
    expect(w.hero.level).toBeGreaterThanOrEqual(5)
    expect(w.run!.deaths).toBeLessThanOrEqual(3)
  })
})

describe('参数存档', () => {
  it('只存改过的项，新的默认移速不会被旧存档盖住', () => {
    const mine = cloneTuning()
    mine.jump.height = 200
    expect(changedNumbers(mine, defaultTuning)).toEqual({ jump: { height: 200 } })
    const next = cloneTuning()
    assignNumbers(next, changedNumbers(mine, defaultTuning))
    expect(next.jump.height).toBe(200)
    expect(next.move.walkSpeed).toBe(defaultTuning.move.walkSpeed)
  })
})
