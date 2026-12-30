import { BREATH, dice, floorAt, floorSand, forecast, isBossFloor, LOSS, milestone, openingPicks, rerollCost, type Dive } from './abyss'
import { rollOffer, type BoonId } from './boons'
import { delve } from './feats'
import { spawnWave } from './journey'
import { endMove } from './player'
import { gainSand, mend } from './rewards'
import { GROUND_Y, newRun, SINK_FRAMES, type LevelRun } from './state'
import type { World } from './world'

/** 从多高的地方掉进石室 */
const FALL_FROM = -560
const FLOOR_HEAL = 0.08
const BOSS_HEAL = 0.3

/** 从第 from 层下洞。best 是之前打通的最深一层，用来判断有没有彩头 */
export function startDive(w: World, from = 1, seed = w.luck, best = 0) {
  const floor = floorAt(seed, from)
  w.dive = {
    seed, from, floor, next: floorAt(seed, from + 1), phase: 'drop', timer: 0, boons: {}, spent: [], offer: [],
    picks: openingPicks(from), drawn: 0, rerolls: 0, haul: 0, cleared: 0, best, safe: false, kept: 0,
  }
  w.run = newRun('fight')
  w.told.clear()
  w.dry = 0
  w.stage = floor.stage
  w.reset()
  fallIn(w)
}

/** 从洞顶掉进这一层 */
function fallIn(w: World) {
  const dive = w.dive!
  Object.assign(w.player, { y: FALL_FROM, grounded: false, airJumpsLeft: 0 })
  dive.phase = 'drop'
  dive.timer = 0
  w.run!.phase = 'fight'
  // 洞口的名牌预告下一层，好让人拿主意
  w.stage.stations!.find((s) => s.id === 'hole')!.prompt = `跳下去，${forecast(dive.next)}`
  w.emit({ type: 'floor', depth: dive.floor.depth })
}

/** 换到下一层：体力、灵力、怒气和冷却都原样带下去 */
function descend(w: World, dive: Dive) {
  const { hp } = w.player
  const { mp, fury } = w.hero
  const cooldowns = { ...w.hero.cooldowns }
  const { form } = w
  dive.floor = dive.next
  dive.next = floorAt(dive.seed, dive.floor.depth + 1)
  w.stage = dive.floor.stage
  w.run!.paid = {}
  w.reset()
  w.player.hp = hp
  w.form = form
  Object.assign(w.hero, { mp, fury, cooldowns })
  fallIn(w)
}

export function stepDive(w: World, dive: Dive, run: LevelRun) {
  const p = w.player
  if (p.dead > 0) return
  dive.timer++
  const { waves, boss } = w.stage.sections[0]
  if (dive.phase === 'drop') {
    if (!p.grounded || dive.timer < 20) return
    if (dive.picks > 0) openOffer(w, dive)
    else openFloor(w, dive, run)
  } else if (dive.phase === 'fight') {
    if (run.timer > 0) {
      if (--run.timer > 0) return
      spawnWave(w, waves[run.wave], !!boss)
      if (w.boon('dome')) raiseDome(w)
      return
    }
    if (w.enemies.some((e) => e.state !== 'dead')) return
    if (++run.wave < waves.length) run.timer = 36
    else clearFloor(w, dive, run)
  } else if (dive.phase === 'clear') {
    // 等地上的东西都飞到手里
    if (dive.timer > 60 && (w.loot.length === 0 || dive.timer > 240)) openOffer(w, dive)
  } else if (dive.phase === 'sink') {
    if (dive.timer >= SINK_FRAMES) descend(w, dive)
  } else if (dive.phase === 'climb' && dive.timer >= SINK_FRAMES) endDive(w, true)
}

function openFloor(w: World, dive: Dive, run: LevelRun) {
  const { title, tip, boss, waves } = w.stage.sections[0]
  dive.phase = 'fight'
  run.wave = 0
  run.timer = 50
  w.emit({ type: 'sectionStart', index: 0, title, tip, boss: boss ? waves[0][0].kind : null })
}

function raiseDome(w: World) {
  if (w.ward) return
  w.ward = true
  w.emit({ type: 'ward', x: w.player.x, y: w.player.y })
}

function clearFloor(w: World, dive: Dive, run: LevelRun) {
  const { depth, omen } = dive.floor
  const p = w.player
  // 头一回打通，另有彩头
  const first = depth > dive.best && milestone(depth) > 0
  const sand = Math.round(floorSand(depth, omen) * w.greed) + (first ? milestone(depth) : 0)
  dive.phase = 'clear'
  dive.timer = 0
  dive.cleared = Math.max(dive.cleared, depth)
  delve(w, depth)
  // 收尾时地上的装备全部飞过来，雷和石头也停了
  run.phase = 'ending'
  w.bolts = []
  w.shots = w.shots.filter((s) => s.reflected)
  gainSand(w, sand, p.x, p.y - 60)
  mend(w, w.maxHp * (isBossFloor(depth) ? BOSS_HEAL : FLOOR_HEAL))
  dive.picks++
  w.emit({ type: 'floorClear', depth, sand, first })
}

function openOffer(w: World, dive: Dive) {
  dive.offer = rollOffer(
    { boons: dive.boons, ranks: w.hero.ranks, spent: dive.spent, lucky: dive.cleared > 0 && isBossFloor(dive.cleared) },
    dice(dive.seed, dive.floor.depth, 1000 + dive.drawn * 31 + dive.rerolls),
  )
  dive.phase = 'pick'
  w.emit({ type: 'offer' })
}

/** 挑一个机缘 */
export function takeBoon(w: World, id: BoonId): boolean {
  const { dive } = w
  if (dive?.phase !== 'pick' || !dive.offer.includes(id)) return false
  const before = w.maxHp
  dive.boons[id] = w.boon(id) + 1
  // 蟠桃宴涨多少上限，就补多少体力
  w.player.hp += w.maxHp - before
  picked(w, dive)
  return true
}

/** 不挑，歇一口气 */
export function takeBreath(w: World): boolean {
  const { dive } = w
  if (dive?.phase !== 'pick') return false
  mend(w, w.maxHp * BREATH)
  picked(w, dive)
  return true
}

/** 花此行的灵砂换一批机缘，越换越贵 */
export function reroll(w: World): boolean {
  const { dive } = w
  if (dive?.phase !== 'pick' || dive.haul < rerollCost(dive)) return false
  dive.haul -= rerollCost(dive)
  dive.rerolls++
  openOffer(w, dive)
  return true
}

function picked(w: World, dive: Dive) {
  dive.drawn++
  dive.picks--
  dive.timer = 0
  if (dive.picks > 0) openOffer(w, dive)
  // 开场挑完就开打；清完一层挑完，洞口和绳子才出现
  else if (w.run!.phase === 'fight') openFloor(w, dive, w.run!)
  else {
    dive.phase = 'rest'
    w.emit({ type: 'exits' })
  }
}

/** 跳进洞口，去下一层 */
export function sink(w: World): boolean {
  return leaveFloor(w, 'sink')
}

/** 攀绳回去，此行所得全部带走 */
export function climb(w: World): boolean {
  return leaveFloor(w, 'climb')
}

function leaveFloor(w: World, how: 'sink' | 'climb'): boolean {
  const { dive, player: p } = w
  if (dive?.phase !== 'rest' || p.dead > 0) return false
  dive.phase = how
  dive.timer = 0
  endMove(w)
  p.x = w.stage.stations!.find((s) => s.id === (how === 'sink' ? 'hole' : 'rope'))!.x
  Object.assign(p, { vx: 0, vy: 0, y: GROUND_Y, grounded: true, running: false, dodge: 0 })
  w.emit({ type: how, x: p.x })
  return true
}

/** 这一趟结束。平安上来全数带回，倒下或半路溜走只剩一半 */
export function endDive(w: World, safe = w.atRest) {
  const { dive } = w
  if (!dive || dive.phase === 'done') return
  dive.kept = Math.floor(dive.haul * (safe ? 1 : 1 - LOSS))
  dive.safe = safe
  dive.phase = 'done'
  w.bag.sand += dive.kept
  w.run!.phase = 'won'
  w.emit({ type: 'diveOver', safe })
}
