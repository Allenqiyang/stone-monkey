import { daze, hasten, interrupt } from './ai'
import { attacks, HAWK_HEIGHT, STOOP_HALF, STOOP_LOCK } from './attacks'
import { newHawk, PERCH, type Enemy } from './enemies'
import { strike } from './foe-attacks'
import { approach, clamp, crossing, type Facing, type Rect } from './geometry'
import { blowing } from './wind'
import type { World } from './world'

/** 牵线童：人在远处，纸鹰在头顶。鹰打不死，只能割断那条线 */

/** 影子跟着人走多快；起风时，锁定的位置往下风偏多远；第二扑的前摇 */
const STALK_SPEED = 3.4
const WIND_LEAN = 50
const STOOP_AGAIN = 26
/** 线两头各留多长不算，免得打人的时候误断 */
export const STRING_SAFE = 40
/** 断了线坐着哭多久，醒来多久才扎得好下一只 */
export const CRY_FRAMES = 150
export const TWINE_FRAMES = 240

/** 攥着线拐的手 */
export const handOf = (e: Enemy) => ({ x: e.x + e.facing * 19, y: e.y - 44 })

/** 每帧照看纸鹰：人倒下就飘走，没在扑就收回头顶，断了线的慢慢扎新的 */
export function stepHawk(w: World, e: Enemy) {
  if (e.state === 'dead' || e.dying) {
    loseHawk(w, e)
    return
  }
  const h = e.hawk
  if (!h) {
    if (e.bound > 0 || e.dizzy > 0 || e.state !== 'idle' || --e.twine > 0) return
    e.hawk = newHawk(e.x, e.y + PERCH - 40)
    w.emit({ type: 'hawkMade', x: e.x, y: e.y })
    return
  }
  if (e.act === 'stoop') return
  h.x += (e.x - e.facing * 12 - h.x) * 0.12
  h.y += (e.y - PERCH + Math.sin(w.frame * 0.06 + e.id) * 7 - h.y) * 0.12
}

/** 线断了或者没人牵了，鹰顺着风飘走 */
function loseHawk(w: World, e: Enemy) {
  if (!e.hawk) return
  w.emit({ type: 'hawkLost', x: e.hawk.x, y: e.hawk.y, dir: blowing(w) || (-e.facing as Facing) })
  e.hawk = null
  // 没了鹰，扑到一半的也就算了
  if (e.act === 'stoop') interrupt(e, 0)
}

/** 前摇：影子跟着人走，最后一小段锁死。鹰赶到影子正上方等着 */
export function aimStoop(w: World, e: Enemy, f: number) {
  const p = w.player
  const h = e.hawk!
  const left = e.windup - f
  if (left > STOOP_LOCK) {
    e.aimX = approach(e.aimX, p.x, STALK_SPEED)
    h.floor = w.floorBelow(p.x, p.y)
  } else if (left === STOOP_LOCK) e.aimX = clamp(e.aimX + blowing(w) * WIND_LEAN, w.minX, w.maxX)
  h.x = approach(h.x, e.aimX, Math.max(9, Math.abs(e.aimX - h.x) * 0.16))
  h.y = approach(h.y, h.floor - HAWK_HEIGHT, 11)
}

/** 直扑下来。头一下扑空了，马上拔高再来一次 */
export function stoop(w: World, e: Enemy, t: number) {
  const d = attacks.stoop
  const h = e.hawk!
  h.x = e.aimX
  h.y = h.floor - HAWK_HEIGHT * (1 - (t / d.active) ** 1.3)
  strike(w, e, { x: h.x - STOOP_HALF, y: h.y - 34, w: STOOP_HALF * 2, h: 52 }, d, h.x)
  if (t < d.active) return
  w.emit({ type: 'hawkLand', x: h.x, y: h.floor })
  if (e.struck || h.again) return
  h.again = true
  e.actFrame = 0
  // 赶得再急，锁定之后留给人走开的时间也不缩短
  e.windup = Math.max(STOOP_LOCK + 4, hasten(w, e, STOOP_AGAIN))
  e.aimX = w.player.x
  w.emit({ type: 'windup', enemy: e.id, attack: 'stoop', x: h.x, y: h.y })
}

/** 露在外面、割得断的那一截线。纸鹰正扑着或者收在头顶时割不着 */
export function stringOf(e: Enemy) {
  const h = e.hawk
  const diving = e.actFrame > e.windup && e.actFrame <= e.windup + attacks.stoop.active
  if (!h || e.act !== 'stoop' || diving) return null
  const a = handOf(e)
  const long = Math.hypot(h.x - a.x, h.y - a.y)
  if (long <= STRING_SAFE * 2) return null
  const at = (k: number) => ({ x: a.x + (h.x - a.x) * k, y: a.y + (h.y - a.y) * k })
  return { from: at(STRING_SAFE / long), to: at(1 - STRING_SAFE / long) }
}

/** 石猴的一击扫过这一片，碰到的线都断。返回有没有割到 */
export function cutStrings(w: World, box: Rect): boolean {
  let any = false
  for (const e of w.enemies) {
    if (e.kind !== 'flyer') continue
    const s = stringOf(e)
    const k = s && crossing(box, s.from, s.to)
    if (!s || k === null) continue
    any = true
    w.emit({ type: 'cut', x: s.from.x + (s.to.x - s.from.x) * k!, y: s.from.y + (s.to.y - s.from.y) * k! })
    loseHawk(w, e)
    e.twine = TWINE_FRAMES
    daze(w, e, CRY_FRAMES)
  }
  return any
}

/** 棍子割断了线：顿一顿，也算打中了，可以接着跳 */
export function snip(w: World) {
  const box = w.playerHitbox
  if (!box || !cutStrings(w, box)) return
  w.player.hasHit = true
  w.player.hitstop = Math.max(w.player.hitstop, 5)
}
