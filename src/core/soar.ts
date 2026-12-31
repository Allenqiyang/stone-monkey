import { daze, interrupt } from './ai'
import { attacks } from './attacks'
import { enemyDefs, type Enemy } from './enemies'
import { strike } from './foe-attacks'
import { approach, clamp, type Facing, type Rect } from './geometry'
import { flyTo, SPOOL_SIZE } from './kite'
import { claim, dropDew, dropKeepsake } from './rewards'
import { GROUND_Y, isDead, RESPAWN_FRAMES, type Spool } from './state'
import { blowing } from './wind'
import type { World } from './world'

/**
 * 断线鸢冲天：一头扎进云里，线轴也被提到半空往上升。把线轴一下下打回地上，就能把它从天上拽下来；
 * 打不下来，线就脱手，漫天小纸鸢一排排往下扎
 */

/** 云里有多高 */
export const SKY = -480

// ---------- 拔河 ----------

/** 线轴一开始提到多高、升到多高就脱手，每帧升多少 */
export const TUG_FROM = 150
export const TUG_HIGH = 280
export const TUG_RISE = 0.6
/** 打中一下往下拽多少，隔几帧才算下一下 */
export const TUG_PULL = 24
export const TUG_REST = 8
/** 风能把它吹偏多远；离场边至少多远 */
const TUG_SWAY = 40
const TUG_ROOM = 150
/** 拽赢了：掉几成体力，躺多久（不算往下掉的那一段） */
export const REEL_HURT = 0.08
export const REEL_DAZE = 240
const REEL_NEAR = 110

// ---------- 纸鸢雨 ----------

/** 四排，每排预警多久、前后隔多久，扎下来那几帧，缺口多宽 */
export const ROWS = 4
export const ROW_WARN = 50
export const ROW_EVERY = 62
export const ROW_DIVE = 8
export const ROW_GAP = 150
/** 缺口离上一个缺口最近、最远多少 */
const GAP_NEAR = 90
export const GAP_FAR = 200

const ownerOf = (w: World, n: Spool) => w.enemies.find((o) => o.id === n.owner && !isDead(o) && !o.dying)

/** 前摇：一头往上扎，线轴跟着被提起来 */
export function aimSoar(w: World, e: Enemy, f: number, left: number) {
  if (f === 0) {
    const x = clamp(e.x, w.minX + TUG_ROOM, w.maxX - TUG_ROOM)
    e.kite!.rain = null
    w.spool = { owner: e.id, x, y: Math.min(GROUND_Y - 10, e.y + 40), dir: e.facing, from: x, to: x, phase: 'tug', age: 0, rest: 0, sway: 0 }
    return
  }
  flyTo(w, e, w.spool?.from ?? e.x, SKY, left, 30)
  if (w.spool) w.spool.y = approach(w.spool.y, GROUND_Y - TUG_FROM, 9)
}

/** 冲进云里：线绷直了，开始拔河。要多久看谁赢，判定先写成没完没了 */
export function launchSoar(w: World, e: Enemy) {
  e.span = { active: Infinity, recovery: attacks.soar.recovery }
  if (w.spool) w.spool.y = GROUND_Y - TUG_FROM
  w.emit({ type: 'soaring', x: e.x })
}

export function soar(w: World, e: Enemy, t: number) {
  const n = w.spool
  if (e.kite!.rain) {
    pourKites(w, e, t)
    return
  }
  if (!n) return
  if (n.rest > 0) n.rest--
  n.sway = approach(n.sway, blowing(w) * TUG_SWAY, 1.6)
  n.x = clamp(n.from + n.sway + Math.sin(t * 0.05) * 7, w.minX, w.maxX)
  n.y -= TUG_RISE
  Object.assign(e, { x: n.x, y: SKY })
  if (n.y > GROUND_Y - TUG_HIGH) return
  // 脱手了
  w.emit({ type: 'slipped', x: n.x, y: n.y })
  w.spool = null
  e.kite!.rain = { t: 0, gaps: [] }
}

/** 收招：从云里落回原来的高度 */
export function comeDown(w: World, e: Enemy, t: number) {
  flyTo(w, e, e.x, -enemyDefs.kite.hover!, attacks.soar.recovery - t, 40)
}

/** 往下拽一把。拽到地上就赢了。heft 是这一下顶几下。返回这一下算不算数 */
export function heave(w: World, n: Spool, heft: number): boolean {
  const e = ownerOf(w, n)
  if (!e || n.rest > 0 || e.actFrame <= e.windup) return false
  n.rest = TUG_REST
  n.y = Math.min(GROUND_Y, n.y + TUG_PULL * heft)
  w.emit({ type: 'heaved', x: n.x, y: n.y - SPOOL_SIZE / 2, k: clamp(1 + n.y / TUG_HIGH, 0, 1) })
  if (n.y >= GROUND_Y) reelDown(w, e, n)
  return true
}

/** 线在手里：它从天上摔下来，正好摔在线轴另一边 */
function reelDown(w: World, e: Enemy, n: Spool) {
  const side: Facing = n.x >= w.player.x ? 1 : -1
  const damage = Math.round(e.maxHp * REEL_HURT)
  Object.assign(n, { phase: 'caught', age: 0, dir: -side })
  // 这一下打不死它；晕着时跌破下一道关口，也等醒了再说
  e.hp = Math.max(1, e.hp - damage)
  e.poise = enemyDefs[e.kind].poise
  e.kite!.spent = true
  interrupt(e, 36)
  const to = n.x + side * REEL_NEAR
  Object.assign(e, { x: to > w.minX && to < w.maxX ? to : n.x - side * REEL_NEAR, y: SKY, vx: 0, vy: 6, grounded: false, facing: -side })
  daze(w, e, REEL_DAZE + 32)
  if (w.run) dropDew(w, e.x, -90)
  w.emit({ type: 'reeled', x: e.x, y: n.y, damage })
}

/** 这一排的缺口开在哪：离上一个（头一排是离玩家）不远不近，总得挪一挪，走过去来得及 */
function nextGap(w: World, prev: number) {
  const [lo, hi] = [w.minX + ROW_GAP / 2, w.maxX - ROW_GAP / 2]
  const far = GAP_NEAR + w.random() * (GAP_FAR - GAP_NEAR)
  const side = w.random() < 0.5 ? -1 : 1
  const at = prev + side * far
  return clamp(at > lo && at < hi ? at : prev - side * far, lo, hi)
}

/** 小纸鸢一排排往下扎，每排只留一个缺口 */
function pourKites(w: World, e: Enemy, t: number) {
  const r = e.kite!.rain!
  r.t++
  Object.assign(e, { y: SKY })
  for (let i = 0; i < ROWS; i++) {
    const age = r.t - i * ROW_EVERY
    if (age === 1) {
      r.gaps[i] = nextGap(w, r.gaps[i - 1] ?? w.player.x)
      w.emit({ type: 'rowWarn', x: r.gaps[i] })
    }
    if (age <= ROW_WARN || age > ROW_WARN + ROW_DIVE) continue
    if (age === ROW_WARN + 1) {
      e.struck = false
      w.emit({ type: 'rowDive', x: r.gaps[i] })
    }
    for (const box of rowBoxes(w, r.gaps[i], age)) strike(w, e, box, attacks.soar, box.x + box.w / 2)
  }
  if (r.t < (ROWS - 1) * ROW_EVERY + ROW_WARN + ROW_DIVE) return
  e.kite!.rain = null
  e.span!.active = t
}

/** 这一排扎到多低了，0 是还在云里，1 是落地。画面也用它 */
export const rowFall = (age: number) => clamp((age - ROW_WARN) / ROW_DIVE, 0, 1)

/** 缺口两边，此刻扎下来的那一层 */
function rowBoxes(w: World, gap: number, age: number): Rect[] {
  const y = SKY * (1 - rowFall(age))
  const [lo, hi] = [w.minX - 40, w.maxX + 40]
  const [a, b] = [gap - ROW_GAP / 2, gap + ROW_GAP / 2]
  return [{ x: lo, w: a - lo }, { x: b, w: hi - b }].map((n) => ({ ...n, y: y - 66, h: 66 }))
}

// ---------- 遭遇战：打跑为止 ----------

/** 飞走要多久 */
export const AWAY_FRAMES = 90

/** 岭上露一面的那一只，体力打空就挣断线飞走，不算倒下。返回是不是这种情形 */
export function takeOff(w: World, e: Enemy): boolean {
  if (!e.flees) return false
  if (e.away > 0) return true
  interrupt(e, 0)
  w.spool = null
  w.shots = w.shots.filter((s) => s.owner !== e.id)
  leave(e)
  // 一起来的沙燕也跟着飞走，站在地上的留下来接着打
  for (const o of w.enemies) if (o.kind === 'swallow' && !isDead(o) && !o.dying) leave(o)
  // 重来时不会多掉一件
  if (claim(w, e.kind)) dropKeepsake(w, e)
  w.emit({ type: 'fled', x: e.x, y: e.y })
  return true
}

function leave(e: Enemy) {
  interrupt(e, 0)
  Object.assign(e, { state: 'idle', stun: 0, dizzy: 0, bound: 0, burn: 0, snag: 0, tug: 0, dying: true, grounded: false, vx: 0, vy: 0, facing: 1, away: AWAY_FRAMES })
}

/** 越飞越快，往岭上去。飞远了就不见了 */
export function flyAway(e: Enemy) {
  const t = AWAY_FRAMES - --e.away
  e.x += Math.min(15, 1 + t * 0.32)
  e.y -= Math.min(6.5, 0.4 + t * 0.14)
  if (e.away <= 0) Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES })
}
