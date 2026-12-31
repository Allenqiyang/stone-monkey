import { daze, interrupt } from './ai'
import { attacks, BELLOW_HIGH, BELLOW_REACH } from './attacks'
import type { Enemy } from './enemies'
import { approach, clamp, overlaps, type Facing } from './geometry'
import { hurtbox, untouchable } from './state'
import { bowl, pushHero, raiseGust } from './wind'
import type { World } from './world'

/** 风囊鼬：背着一只大皮囊，把人吹得站不住。从背后打破皮囊，它就像撒了手的气球满场乱窜 */

/** 直接吹到身上时，在地上、在空中每帧各推多远 */
const PUSH_GROUND = 3.4
const PUSH_AIR = 5
/** 吹完在场上留一阵多久的风 */
export const BELLOW_GUST = 90
/** 破囊之后窜多久、横着每帧多快、最远离开破囊的地方多远，停下来晕多久 */
export const LOOSE_FRAMES = 80
const LOOSE_SPEED = 11.2
const LOOSE_LEASH = 340
export const LOOSE_DAZE = 120

/** 皮囊正鼓着：前摇和吹风的时候。这时从背后来一下就破 */
export const holdsBag = (e: Enemy) => e.kind === 'weasel' && e.act === 'bellow' && e.actFrame <= e.windup + attacks.bellow.active

/** 朝身前吹。站在地上也推得动，这是和阵风不一样的地方 */
export function bellow(w: World, e: Enemy, t: number) {
  const p = w.player
  const ahead = (p.x - e.x) * e.facing
  if (ahead > 0 && ahead < BELLOW_REACH && p.y > e.y - BELLOW_HIGH && p.y <= e.y + 20 && p.rooted === 0) pushHero(w, (p.grounded ? PUSH_GROUND : PUSH_AIR) * e.facing)
  if (t === attacks.bellow.active) raiseGust(w, e.facing, BELLOW_GUST, true)
}

/** 皮囊破了：往前一蹿，漏着气乱飞 */
export function burstBag(w: World, e: Enemy) {
  const dir = e.facing
  interrupt(e, 60)
  e.loose = { left: LOOSE_FRAMES, dir, from: e.x }
  e.trampled = []
  w.emit({ type: 'bagBurst', enemy: e.id, x: e.x, y: e.y, dir })
}

/** 乱窜：忽高忽低地横冲直撞，撞到的同伙都掀起来，石猴没事 */
export function flyLoose(w: World, e: Enemy) {
  const n = e.loose!
  const t = LOOSE_FRAMES - n.left--
  const x = e.x + n.dir * LOOSE_SPEED
  e.x = clamp(x, w.minX, w.maxX)
  // 碰到场边就弹回来；场子太大时也不会一去不回
  if (e.x !== x || (x - n.from) * n.dir > LOOSE_LEASH) n.dir = -n.dir as Facing
  e.y = approach(e.y, -64 - 58 * Math.sin(t * 0.21), 12)
  e.vx = e.vy = 0
  e.grounded = false
  e.facing = n.dir
  const body = hurtbox(e)
  for (const o of [...w.enemies]) {
    if (o === e || untouchable(o) || o.dying || e.trampled.includes(o.id) || !overlaps(body, hurtbox(o))) continue
    e.trampled.push(o.id)
    bowl(w, o, n.dir, body)
  }
  if (n.left > 0) return
  e.loose = null
  daze(w, e, LOOSE_DAZE)
}
