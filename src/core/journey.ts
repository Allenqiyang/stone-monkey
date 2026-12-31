import { endChase, startChase, stepChase } from './chase'
import { stepDive } from './dive'
import type { Spawn } from './enemies'
import { addEnemy } from './foes'
import { clamp } from './geometry'
import { conquer } from './feats'
import { endMove } from './player'
import { dropDew, dropPeach, gainSand, pickUp, placeDew } from './rewards'
import { gradeRun, journey, wavesOf, type LevelId, type Route, type Section } from './stage'
import { DAWN_FRAMES, EDGE, GROUND_Y, RESPAWN_FRAMES, SINK_FRAMES, type LevelRun } from './state'
import type { World } from './world'

/** 走进区域多深才会触发锁屏 */
const TRIGGER_DEPTH = 230
/** 追逐一进去就开跑，留出看清第一道竹篱的工夫 */
const RUNWAY = 100
/** 离地界的边多近就算走到头；换过去之后站在离左边多远的地方 */
const THRESHOLD = 26
const DOORWAY = 80

export function stepRun(w: World) {
  const { run, section } = w
  if (!run || run.phase === 'won') return
  const p = w.player
  if (p.dead === 0) run.frames++
  run.maxCombo = Math.max(run.maxCombo, w.combo.hits)
  // 闯关时小怪不重生，消散动画放完就移除
  w.enemies = w.enemies.filter((e) => e.state !== 'dead' || e.deadTimer > RESPAWN_FRAMES - 30)
  if (w.dive) {
    stepDive(w, w.dive, run)
    return
  }

  if (run.phase === 'ending') {
    if (--run.timer > 0) return
    run.phase = 'won'
    // 评价越高，灵砂越多
    const grade = gradeRun(run, w.stage.par)
    run.reward = w.stage.reward?.[grade] ?? 0
    gainSand(w, run.reward, p.x, p.y - 60)
    if ((journey as readonly string[]).includes(w.stage.id)) conquer(w, w.stage.id as LevelId, grade)
    w.emit({ type: 'won' })
    return
  }
  if (w.chase?.over) endChase(w, w.chase)
  if (w.crossing) {
    stepCrossing(w, run)
    return
  }
  if (!section || p.dead > 0) return

  if (run.phase === 'travel') {
    const { zone } = w
    if (section.left > zone.right) {
      // 下一段在另一块地界，走到头才换过去
      if (p.grounded && p.x >= zone.right - EDGE - THRESHOLD) w.crossing = leave(w, run.section)
      return
    }
    if (p.x < section.left + (section.chase ? RUNWAY : TRIGGER_DEPTH)) return
    run.phase = 'fight'
    run.wave = 0
    run.timer = section.chase ? 0 : 50
    w.emit({ type: 'sectionStart', index: run.section, title: section.title, tip: section.tip, boss: section.boss ? section.waves[0][0].kind : null })
    if (section.chase) startChase(w, section, section.chase)
    for (const { x, y } of section.dews ?? []) placeDew(w, x, y)
    return
  }

  if (section.chase) {
    if (w.chase && stepChase(w, w.chase, section)) clearSection(w, run, section)
    return
  }
  const waves = wavesOf(section, run.route)
  if (run.timer > 0) {
    if (--run.timer === 0) spawnWave(w, waves[run.wave], !!section.boss)
    return
  }
  if (w.enemies.some((e) => e.state !== 'dead')) return
  if (++run.wave < waves.length) {
    run.timer = 45
    return
  }
  if (section.boss) {
    run.phase = 'ending'
    run.timer = 150
    return
  }
  clearSection(w, run, section)
}

function clearSection(w: World, run: LevelRun, section: Section) {
  const p = w.player
  w.emit({ type: 'sectionClear', index: run.section })
  // 没选的那条路跳过去
  const { sections } = w.stage
  do run.section++
  while (run.route && sections[run.section]?.route && sections[run.section].route !== run.route)
  run.phase = 'travel'
  run.tally = {}
  run.paid = {}
  const near = (gap: number) => clamp(p.x + p.facing * gap, section.left + EDGE, section.right - EDGE)
  dropPeach(w, near(90))
  dropDew(w, near(150), -150)
  if (w.fork) w.emit({ type: 'fork', x: w.stage.stations![0].x })
}

/** 岔路口选一条。选了就不能反悔 */
export function takeRoute(w: World, route: Route): boolean {
  const { run } = w
  if (!run || !w.fork || w.crossing || w.player.dead > 0) return false
  run.route = route
  run.section = w.stage.sections.findIndex((s) => s.route === route)
  w.crossing = leave(w, run.section)
  w.emit({ type: 'route', route, x: w.player.x })
  return true
}

/** 走出这块地界：收住手脚，朝前走进黑场里 */
function leave(w: World, section: number) {
  const p = w.player
  endMove(w)
  Object.assign(p, { y: GROUND_Y, vx: 3.4, vy: 0, facing: 1, grounded: true, running: false, dodge: 0, hurt: 0, rooted: 0 })
  return { t: 0, section }
}

/** 黑场：先走几步，黑透了换到下一块地界，再慢慢亮起来 */
function stepCrossing(w: World, run: LevelRun) {
  const p = w.player
  const n = w.crossing!
  n.t++
  if (n.t < SINK_FRAMES) p.x = clamp(p.x + p.vx, w.minX, w.maxX)
  else if (n.t === SINK_FRAMES) {
    // 地上没捡的装备先收好
    const left = w.loot
    w.loot = []
    for (const o of left) pickUp(w, o)
    const { left: door } = w.stage.zones!.find((z) => z.left <= w.stage.sections[n.section].left && z.right >= w.stage.sections[n.section].right)!
    run.section = n.section
    Object.assign(p, { x: door + DOORWAY, vx: 0 })
    w.clearField()
    w.emit({ type: 'crossed', x: p.x })
  } else if (n.t >= SINK_FRAMES + DAWN_FRAMES) w.crossing = null
}

export function spawnWave(w: World, wave: Spawn[], boss: boolean) {
  for (const spawn of wave) {
    // 不在玩家脸上刷怪
    const close = Math.abs(spawn.x - w.player.x) < 140 && !spawn.y
    const away = spawn.x >= w.player.x ? 1 : -1
    const e = addEnemy(w, close ? { ...spawn, x: clamp(w.player.x + away * 230, w.minX, w.maxX) } : spawn)
    if (!boss && !spawn.flees) continue
    // Boss 登场亮相，这段时间双方都打不到对方
    e.safe = 100
    e.cooldown = 110
  }
}
