import { describe, expect, it } from 'vitest'
import { applyHit } from '../src/core/combat'
import { DRIFT, GUST_WARN, raiseGust, VENT_HEIGHT } from '../src/core/wind'
import { enemyDefs, type EnemyKind } from '../src/core/enemies'
import { hunt } from '../src/core/feats'
import { AMBUSH, FORM_FURY, FORM_INTRO, formDefs, type FormKind } from '../src/core/forms'
import type { Button } from '../src/core/input'
import { cloudTerrace, home, kiteRidge as ridge, type StageDef } from '../src/core/stage'
import { hurtbox, untouchable } from '../src/core/state'
import { World, type GameEvent } from '../src/core/world'
import { careful, frame, skilled, type Bot } from './bots'

const bird = formDefs.swallow

function run(w: World, n: number, input = frame()) {
  const events: GameEvent[] = []
  for (let i = 0; i < n; i++) {
    w.step(input)
    events.push(...w.events)
  }
  return events
}
const tap = (w: World, button: Button, held: Button[] = [button]) => run(w, 1, frame([button], held))
const shift = (w: World, kind: FormKind = 'swallow') => tap(w, 'shift', kind === 'swallow' ? ['shift', 'down'] : ['shift'])
const count = (events: GameEvent[], type: GameEvent['type']) => events.filter((e) => e.type === type).length
const hits = (events: GameEvent[]) => events.filter((e) => e.type === 'hit')

/** 练武场里变成沙燕、站稳，敌人放在前方指定距离 */
function swallow(foes: [EnemyKind, number][] = [], over: Partial<StageDef> = {}) {
  const w = new World(undefined, undefined, foes.map(([kind, gap]) => ({ kind, x: 820 + gap })))
  Object.assign(w.stage, over)
  w.aggro = false
  shift(w)
  run(w, FORM_INTRO + 16)
  expect(w.form?.kind).toBe('swallow')
  return w
}
/** 连拍几下翅膀，升到半空 */
function climb(w: World, flaps = 2) {
  for (let i = 0; i < flaps; i++) {
    tap(w, 'jump')
    run(w, 16, frame([], ['jump']))
  }
}
const strike = { damage: 5, stun: 20, knockX: 6, knockY: -5 }

describe('学会和选择', () => {
  const at = (stage: StageDef, hunted = 0) => {
    const w = new World(undefined, undefined, [])
    w.feats.hunts.swallow = hunted
    w.enterStage(stage)
    w.hero.fury = FORM_FURY
    return w
  }

  it('直接按变苔石魈，按住下再按变沙燕；再按一次都变回来', () => {
    for (const kind of ['brute', 'swallow'] as const) {
      const w = at(cloudTerrace, 30)
      expect(shift(w, kind)).toContainEqual(expect.objectContaining({ type: 'transform', kind }))
      expect(w.hero.fury).toBe(0)
      run(w, FORM_INTRO + 12)
      shift(w, kind)
      expect(w.form).toBeNull()
    }
  })

  it('图谱上收服不满三十只就变不了，怒气不扣；练武场里可以先变来试试', () => {
    const w = at(cloudTerrace, 29)
    expect(shift(w)).toContainEqual({ type: 'formLocked', kind: 'swallow' })
    expect(w.form).toBeNull()
    expect(w.hero.fury).toBe(FORM_FURY)
    const h = at(home, 29)
    shift(h)
    expect(h.form).toBeNull()
    expect(swallow().feats.hunts.swallow).toBe(0)
  })

  it('收服第三十只的那一刻学会，只说一次；存档里早就够了的，直接就会', () => {
    const w = at(cloudTerrace, 28)
    const learnt = [0, 0, 0].map(() => {
      w.events = []
      hunt(w, 'swallow')
      return count(w.events, 'formLearn')
    })
    expect(learnt).toEqual([0, 1, 0])
    shift(w)
    expect(w.form?.kind).toBe('swallow')
    shift(at(home, 400))
  })
})

describe('皮囊', () => {
  it('比苔石魈薄得多，小招也打得断；飞着挨一下就掉到地上', () => {
    const w = swallow()
    const { hp } = w.player
    expect(w.form!.maxHp).toBe(Math.round(w.maxHp * bird.skin))
    expect(bird.skin).toBeLessThan(formDefs.brute.skin / 2)
    climb(w)
    expect(w.player.y).toBeLessThan(-100)
    expect(w.hurtPlayer(strike, 1)).toBe('hit')
    expect(w.form!.maxHp - w.form!.hp).toBe(strike.damage)
    expect(w.player.hp).toBe(hp)
    run(w, 60, frame([], ['jump']))
    expect(w.player.grounded).toBe(true)
  })

  it('打破了只散成纸屑，伤不到身边的敌人；本体没事', () => {
    const w = swallow([['shroom', 60]])
    const { hp } = w.player
    w.form!.hp = 1
    w.hurtPlayer(strike, 1)
    expect(w.form).toBeNull()
    expect(w.player.hp).toBe(hp)
    expect(w.enemies[0].hp).toBe(w.enemies[0].maxHp)
  })
})

describe('飞', () => {
  it('从起跳算起最多连拍三下，落了地补满', () => {
    const w = swallow()
    const events: GameEvent[] = []
    let top = 0
    for (let i = 0; i < 5; i++) {
      events.push(...tap(w, 'jump'))
      for (let k = 0; k < 16; k++) {
        events.push(...run(w, 1, frame([], ['jump'])))
        top = Math.min(top, w.player.y)
      }
    }
    expect(count(events, 'flap')).toBe(3)
    expect(-top).toBeGreaterThan(bird.jump.height * 2.7)
    expect(-top).toBeLessThan(bird.jump.height * 3.1)
    run(w, 90)
    expect(w.player.grounded).toBe(true)
    run(w, 1)
    expect(w.form!.flaps).toBe(3)
  })

  it('连按不会把三下全浪费在一处：上一下的劲快用完了才拍下一下', () => {
    const w = swallow()
    const events: GameEvent[] = []
    let top = 0
    for (let i = 0; i < 50; i++) {
      events.push(...run(w, 1, frame(i % 3 ? [] : ['jump'], ['jump'])))
      top = Math.min(top, w.player.y)
    }
    expect(count(events, 'flap')).toBe(3)
    expect(-top).toBeGreaterThan(bird.jump.height * 2)
  })

  it('按住跳是滑翔，落得很慢；松手就往下掉', () => {
    const w = swallow()
    climb(w, 2)
    run(w, 10, frame([], ['jump']))
    const y = w.player.y
    run(w, 20, frame([], ['jump']))
    expect(w.player.y - y).toBeLessThan(40)
    const from = w.player.y
    run(w, 14)
    expect(w.player.y - from).toBeGreaterThan(60)
  })

  it('在上升气流里按住跳照样往上升，振翅也补满', () => {
    const w = swallow([], { vents: [{ x: 820, w: 120 }] })
    run(w, 1)
    w.lofted = false
    tap(w, 'jump')
    run(w, 90, frame([], ['jump']))
    expect(w.player.y).toBeLessThan(-VENT_HEIGHT * 0.9)
    // 飞出去再进来，又能拍三下
    Object.assign(w.player, { x: 1000, y: -100 })
    w.form!.flaps = 0
    run(w, 1)
    Object.assign(w.player, { x: 820, y: -100 })
    run(w, 1)
    expect(w.form!.flaps).toBe(3)
  })

  it('身子轻：阵风里比石猴漂得远，掠地和剪风的时候吹不动', () => {
    const drift = (prepare: (w: World) => void) => {
      const go = (windy: boolean) => {
        const w = swallow()
        climb(w)
        if (windy) raiseGust(w, 1, 200, true)
        prepare(w)
        const { x } = w.player
        run(w, 10, frame([], ['jump']))
        return w.player.x - x
      }
      return go(true) - go(false)
    }
    expect(drift(() => {})).toBeCloseTo((DRIFT.hero / enemyDefs.swallow.weight) * 10, 0)
    expect(drift((w) => { tap(w, 'attack', ['attack', 'down']); run(w, 6) })).toBeCloseTo(0, 5)
    expect(GUST_WARN).toBeGreaterThan(0)
  })
})

describe('招式', () => {
  it('掠地：沿弯弧扫过去一排，再飞回原来的高度；打中了还一次振翅', () => {
    const w = swallow([['shroom', 90], ['shroom', 130], ['jar', 170]])
    climb(w, 2)
    w.player.x = 820
    const { flaps } = w.form!
    const { y } = w.player
    let low = -Infinity
    const events = tap(w, 'attack', ['attack', 'down', 'right'])
    expect(w.player.move).toBe('wingSkim')
    while (w.player.move === 'wingSkim' && w.player.moveFrame < w.moves.wingSkim.cancelFrom) {
      events.push(...run(w, 1, frame([], ['jump'])))
      low = Math.max(low, w.player.y)
    }
    expect(new Set(hits(events).map((e) => e.enemy)).size).toBe(3)
    expect(low).toBeGreaterThan(-14)
    expect(w.player.y).toBeCloseTo(y, 0)
    expect(w.player.x - 820).toBeGreaterThan(230)
    expect(w.form!.flaps).toBe(flaps + 1)
  })

  it('贴着地掠不起来，升高了这一下照样算；台子上空掠到台面为止', () => {
    const w = swallow()
    tap(w, 'jump')
    tap(w, 'attack', ['attack', 'down', 'jump'])
    expect(w.player.move).toBeNull()
    run(w, 6, frame([], ['down', 'jump']))
    expect(w.player.move).toBe('wingSkim')

    const v = swallow([], { platforms: [{ x: 600, y: -112, w: 700 }] })
    Object.assign(v.player, { y: -220, grounded: false, vy: 0 })
    tap(v, 'attack', ['attack', 'down', 'right'])
    let low = -Infinity
    for (let i = 0; i < 30; i++) {
      run(v, 1)
      low = Math.max(low, v.player.y)
    }
    expect(low).toBeGreaterThan(-128)
    expect(low).toBeLessThan(-112)
  })

  it('空中 J 停在半空连着剪，够得着悬着的妖怪', () => {
    const w = swallow([['swallow', 50]])
    climb(w, 2)
    const e = w.enemies[0]
    Object.assign(e, { x: w.player.x + 40, y: w.player.y, hp: 999, maxHp: 999 })
    const { y } = w.player
    const events: GameEvent[] = []
    for (let i = 0; i < 40; i++) {
      Object.assign(e, { x: w.player.x + 40, y: w.player.y, vx: 0, vy: 0, state: 'idle' })
      events.push(...run(w, 1, frame(i % 4 ? [] : ['attack'], ['jump'])))
    }
    expect(hits(events).length).toBeGreaterThanOrEqual(3)
    expect(hits(events).every((h) => h.move === 'wingSnip')).toBe(true)
    expect(Math.abs(w.player.y - y)).toBeLessThan(60)
  })

  it('地上 J 两连：啄、剪，第二下把小怪挑起来；头一下是偷袭', () => {
    const w = swallow([['shroom', 60]])
    w.enemies[0].hp = w.enemies[0].maxHp = 999
    const [a, b] = hits([...tap(w, 'attack'), ...run(w, 13), ...tap(w, 'attack'), ...run(w, 12)])
    expect([a.move, b.move]).toEqual(['wing1', 'wing2'])
    expect(a.damage).toBe(Math.round(w.moves.wing1.damage * AMBUSH))
    expect(w.enemies[0].grounded).toBe(false)
  })

  it('U 剪风：冲过去一路卷上天，冲着的时候谁也打不到；没歇好不能再放', () => {
    const w = swallow([['shroom', 90], ['shroom', 150], ['jar', 210]])
    const { x } = w.player
    tap(w, 'launcher')
    run(w, w.moves.wingGale.startup + 2)
    w.player.invuln = 0
    expect(w.hurtPlayer(strike, 1)).toBe('immune')
    run(w, 26)
    expect(w.player.x - x).toBeGreaterThan(190)
    for (const e of w.enemies) expect(e.hp).toBeLessThan(e.maxHp)
    w.player.invuln = 0
    expect(w.hurtPlayer(strike, 1)).toBe('hit')
    const v = swallow()
    tap(v, 'launcher')
    run(v, 40)
    expect(tap(v, 'launcher')).toContainEqual({ type: 'formDeny', reason: 'cooldown' })
    expect(v.player.move).toBeNull()
  })

  it('剪风卷起来的，不用等阵风也能撞上同伙', () => {
    const w = swallow([['shroom', 90], ['jar', 400]])
    for (const e of w.enemies) e.hp = e.maxHp = 999
    tap(w, 'launcher')
    const e = w.enemies[0]
    for (let i = 0; i < 40 && e.grounded; i++) run(w, 1)
    expect(e.gusted).toBe(1)
    // 正飞着，撞到面前站着的那只
    Object.assign(w.enemies[1], { x: e.x + 30, y: 0 })
    expect(count(run(w, 20), 'lend')).toBe(1)
    expect(w.enemies[1].hp).toBeLessThan(999)
  })

  it('闪身和别的本事用不了，会给提示', () => {
    const w = swallow()
    expect(tap(w, 'dodge')).toContainEqual({ type: 'formDeny', reason: 'dodge' })
    expect(tap(w, 'whirl')).toContainEqual({ type: 'formDeny', reason: 'skill' })
  })

  it('啄和剪会被蓑衣鹭架住，掠地和剪风破得开', () => {
    const w = swallow([['heron', 60]])
    const [e] = w.enemies
    const face = () => Object.assign(e, { x: w.player.x + 60, facing: -1, act: null, state: 'idle', grounded: true, y: 0, blocks: 0, hp: 999, maxHp: 999 })
    w.aggro = true
    const blocked = (['wing1', 'wing2', 'wingSnip', 'wingSkim', 'wingGale'] as const).map((move) => {
      face()
      w.events = []
      applyHit(w, e, w.moves[move], 1, move, hurtbox(e), true)
      return count(w.events, 'block') > 0
    })
    expect(blocked).toEqual([true, true, true, false, false])
  })
})

describe('和别处的配合', () => {
  /** 站在追风脊的头一道竹篱跟前，正跑着 */
  const fence = (kind: FormKind) => {
    const w = new World(undefined, undefined, [])
    w.feats.hunts.swallow = 30
    w.enterStage(ridge)
    Object.assign(w.run!, { section: ridge.sections.findIndex((s) => s.chase), route: 'low' })
    w.reset()
    for (let i = 0; i < 1200 && !w.chase; i++) run(w, 1, frame([], ['right']))
    w.hero.fury = FORM_FURY
    shift(w, kind)
    const events: GameEvent[] = []
    for (let i = 0; i < 260 && count(events, 'fenceBreak') === 0; i++) events.push(...run(w, 1, frame([], ['right'])))
    return events
  }
  it('撞上竹篱照样绊一跤；苔石魈直接撞穿', () => {
    expect(count(fence('swallow'), 'trip')).toBe(1)
    expect(count(fence('brute'), 'fenceBreak')).toBe(1)
    expect(count(fence('brute'), 'trip')).toBe(0)
  })

  it('断线鸢冲天时，剪尾能把半空的线轴一下下拽回地上', () => {
    let won = 0
    for (const dx of [-200, -120, -40, 40, 120, 200]) {
      const w = new World(undefined, undefined, [{ kind: 'kite', x: 640 }])
      Object.assign(w.stage, { width: 1120 })
      w.player.x = 560 + dx
      w.immortal = true
      shift(w)
      run(w, FORM_INTRO + 16)
      const e = w.enemies[0]
      Object.assign(e, { gate: 1, hp: Math.ceil(e.maxHp * 0.5) + 1 })
      applyHit(w, e, { ...w.moves.light1, damage: 12 }, 1, 'light1', hurtbox(e), true)
      for (let t = 0; t < 700 && !(w.spool?.phase === 'caught'); t++) {
        const p = w.player
        const s = w.spool
        if (!s || e.kite!.rain) { run(w, 1); if (e.kite!.rain) break; continue }
        const dir = s.x > p.x ? 'right' : 'left'
        const near = Math.abs(s.x - p.x) < 70 && Math.abs(s.y - p.y) < 70
        const low = p.grounded || (p.y > s.y + 10 && w.form!.flaps > 0)
        run(w, 1, p.move ? frame(t % 3 ? [] : ['attack'], ['jump', dir]) : low ? frame(['jump'], ['jump', dir]) : near ? frame(['attack'], ['jump', dir]) : frame([], ['jump', dir]))
      }
      if (w.spool?.phase === 'caught') won++
    }
    expect(won).toBeGreaterThanOrEqual(4)
  })
})

describe('强度', () => {
  const nearest = (w: World) => w.enemies.filter((n) => n.state !== 'dead').sort((a, b) => Math.abs(a.x - w.player.x) - Math.abs(b.x - w.player.x))[0]
  /** 冲上去一套三连，隔一阵蛮冲一次 */
  const rage: Bot = (w, t) => {
    const e = nearest(w)
    if (!e) return frame()
    const gap = e.x - w.player.x
    const dir = gap > 0 ? 'right' : 'left'
    if (t % 5 === 0 && Math.abs(gap) > 160 && w.form!.art === 0) return frame(['launcher'], ['launcher', dir])
    if (t % 5 === 0 && Math.abs(gap) < 130) return frame(['attack'], ['attack', dir])
    return frame([], Math.abs(gap) > 80 ? [dir] : [])
  }
  /** 飞起来来回掠，排成一排就剪风，悬着的原地剪 */
  const swoop: Bot = (w) => {
    const p = w.player
    const e = nearest(w)
    if (!e) return frame()
    const gap = e.x - p.x
    const far = Math.abs(gap)
    const dir = gap > 0 ? 'right' : 'left'
    if (p.move) return frame([], ['jump', dir])
    const line = w.enemies.filter((o) => !untouchable(o) && (o.x - p.x) * Math.sign(gap) > 0 && Math.abs(o.x - p.x) < 240 && Math.abs(o.y - p.y) < 90).length
    if (w.form!.art === 0 && line >= 2) return frame(['launcher'], ['launcher', dir])
    if (p.grounded) return frame(['jump'], ['jump', dir])
    if (far < 70 && Math.abs(e.y - p.y) < 60 && !e.grounded && line < 2) return frame(['attack'], ['attack', 'jump', dir])
    if (p.y < -70 && p.vy > -4 && far < 210) return frame(['attack'], ['attack', 'jump', 'down', dir])
    if (p.vy > 0 && p.y > -90 && w.form!.flaps > 0) return frame(['jump'], ['jump', dir])
    return frame([], ['jump', dir])
  }
  const fight = (kinds: EnemyKind[], who: FormKind | null, offset: number) => {
    const w = new World(undefined, undefined, kinds.map((kind, i) => ({ kind, x: 1080 + offset + i * 70 })))
    // 体力给足，不然提前打光了比不出快慢
    for (const e of w.enemies) e.hp = e.maxHp = 9000
    if (who) shift(w, who)
    let done = 0
    let lost = 0
    for (let t = 0; t < bird.frames && w.player.dead === 0; t++) {
      w.step((w.form ? (who === 'brute' ? rage : swoop) : skilled(careful))(w, t))
      for (const e of w.events) {
        if (e.type === 'hit') done += e.damage
        if (e.type === 'playerHit') lost += e.damage
      }
    }
    return { done, lost }
  }
  const mean = (kinds: EnemyKind[], who: FormKind | null, pick: 'done' | 'lost' = 'done') => [0, 13, 26, 39, 52, 65].reduce((sum, o) => sum + fight(kinds, who, o)[pick], 0) / 6

  it('打一群不如苔石魈狠，但比石猴强；打硬骨头远不如苔石魈；本体不掉血', () => {
    const crowd: EnemyKind[] = ['shroom', 'jar', 'vine', 'shroom', 'brute']
    const hard: EnemyKind[] = ['bamboo', 'weasel', 'swallow']
    const rows = { 一群: crowd, 硬骨头: hard, 单只: ['brute'] as EnemyKind[] }
    if (process.env.BALANCE) for (const [name, kinds] of Object.entries(rows)) process.stdout.write(`${name}：石猴 ${mean(kinds, null)}，苔石魈 ${mean(kinds, 'brute')}，沙燕 ${mean(kinds, 'swallow')}\n`)
    expect(mean(crowd, 'swallow')).toBeGreaterThan(mean(crowd, null) * 1.15)
    expect(mean(crowd, 'swallow')).toBeLessThan(mean(crowd, 'brute'))
    expect(mean(hard, 'swallow')).toBeLessThan(mean(hard, 'brute') * 0.75)
    expect(mean(rows.单只, 'swallow')).toBeLessThan(mean(rows.单只, 'brute') * 0.8)
    expect(mean(crowd, 'swallow', 'lost')).toBeLessThanOrEqual(mean(crowd, null, 'lost'))
  })
})
