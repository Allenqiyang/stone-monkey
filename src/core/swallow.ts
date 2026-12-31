import { SKIM_GAP, SKIM_LOCK, SKIM_SPAN, attacks } from './attacks'
import { enemyDefs, type Enemy } from './enemies'
import { strike } from './foe-attacks'
import { approach, clamp, placeBox, type Facing } from './geometry'
import { isDead } from './state'
import { blowing } from './wind'
import type { World } from './world'

/** 沙燕：收拢翅膀，沿一道弯弧掠到玩家脚下，再从另一边飞上去。一群里一只接一只地来 */

/** 最低时离地多高 */
const SKIM_LOW = 8
/** 起飞的那一头至少要留出多宽，不然成了贴着脸往下砸 */
const SKIM_ROOM = 120
/** 顺风、逆风时滑得多快 */
const SKIM_TAILWIND = 1.3
const SKIM_HEADWIND = 0.75

/** 弯弧上的一点。v 从 -1 走到 1，0 是最低处。画面也用它 */
export function skimAt(e: Enemy, v: number) {
  const { from, to, top, low } = e.arc!
  return { x: e.aimX + (v < 0 ? e.aimX - from : to - e.aimX) * v, y: low + (top - low) * v * v }
}

/** 前摇：退到弯弧的起点，最低处盯着玩家脚下，最后一小段锁死 */
export function aimSkim(w: World, e: Enemy, f: number) {
  const p = w.player
  if (f === 1) rouse(w, e)
  const locked = f > e.windup - SKIM_LOCK
  if (!locked) e.aimX = p.x
  const low = locked && e.arc ? e.arc.low : w.floorBelow(p.x, p.y) - SKIM_LOW
  e.grounded = false
  e.vy = 0
  e.x = clamp(approach(e.x, e.aimX - e.facing * SKIM_SPAN, 7), w.minX, w.maxX)
  e.y = approach(e.y, -enemyDefs.swallow.hover!, 3)
  e.arc = { from: e.x, to: clamp(e.aimX + e.facing * SKIM_SPAN, w.minX, w.maxX), top: e.y, low }
}

/** 起飞的一瞬看风向：顺风滑得快，逆风慢 */
export function launchSkim(w: World, e: Enemy) {
  const { active, recovery } = attacks.skim
  const wind = blowing(w)
  e.span = { active: Math.round(active / (wind === 0 ? 1 : wind === e.facing ? SKIM_TAILWIND : SKIM_HEADWIND)), recovery }
}

export function skim(w: World, e: Enemy, t: number) {
  Object.assign(e, skimAt(e, (t / e.span!.active) * 2 - 1))
  e.vy = 0
  strike(w, e, placeBox(attacks.skim.box, e.x, e.y, e.facing), attacks.skim)
}

const flock = (w: World) => w.enemies.filter((o) => o.kind === 'swallow' && !isDead(o) && !o.dying)

/** 一只起飞，快歇好的同伴跟着准备 */
function rouse(w: World, e: Enemy) {
  for (const o of flock(w)) if (o !== e && !o.act && o.alert && o.cooldown < 60) o.cooldown = Math.min(o.cooldown, SKIM_GAP)
}

/** 前一只飞出去一会儿了，下一只才起飞 */
export const inTurn = (w: World, e: Enemy) => !w.enemies.some((o) => o !== e && o.act === 'skim' && o.actFrame < SKIM_GAP)

/** 从这一边起飞，地方够不够宽 */
export const roomFor = (w: World, side: number) => Math.abs(clamp(w.player.x + side * SKIM_SPAN, w.minX, w.maxX) - w.player.x) >= SKIM_ROOM

/** 歇着的时候守在哪：玩家斜上方。第三只绕到另外两只的对面，好从背后来 */
export function perchFor(w: World, e: Enemy) {
  const p = w.player
  const birds = flock(w)
  const at = birds.indexOf(e)
  let side: Facing = e.x < p.x ? -1 : 1
  if (at % 3 === 2) side = birds.slice(at - 2, at).reduce((sum, o) => sum + Math.sign(o.x - p.x), 0) > 0 ? -1 : 1
  if (!roomFor(w, side)) side = -side as Facing
  return p.x + side * (SKIM_SPAN - 10 + (at % 2) * 78)
}
