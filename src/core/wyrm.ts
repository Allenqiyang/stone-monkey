import { daze, interrupt } from './ai'
import { BRUSH_POOL } from './brush'
import { enemyDefs, type Enemy } from './enemies'
import { clamp, overlaps, type Facing, type Rect } from './geometry'
import { hurtPlayer } from './player'
import { pour } from './puddles'
import type { World } from './world'

/** 墙上那条龙：没点睛时是一幅画，点歪了成斗鸡眼，点上了就活过来 */
export interface Wyrm {
  /** 龙眼的位置，也是点睛时秃笔翁落笔的地方。活过来之后是龙头的位置 */
  x: number
  y: number
  facing: Facing
  phase: 'sketch' | 'crossed' | 'alive'
  /** 这一段过了多少帧 */
  age: number
  /** 画了几成 */
  drawn: number
  /** 画完之后，再过多少帧去点睛 */
  fuse: number
  /** 活过来之后飞第几趟，这一趟是不是高飞 */
  pass: number
  high: boolean
}

/** 龙眼离地多高；从龙眼到尾巴尖有多长 */
export const EYE_Y = -168
export const WYRM_LONG = 430
/** 画完之后照常打多久再去点睛 */
export const WYRM_FUSE = 420
/** 跃到墙前、飞到龙头前各要多久。画龙时笔尖跟着龙身走，从尾巴的高度一路升到龙头 */
const LEAP = 16
const PEN_LOW = -84
const PEN_HIGH = -140
const FLY = 24
/** 点睛时脚底离地多高：地面的普攻够不着，跳起来才打得到 */
export const DOT_HEIGHT = 165
/** 蓄墨蓄到几成时金环亮起，从这时到落笔，打中他就点歪 */
export const RING_AT = 0.36
/** 点歪了：龙咬掉他体力上限的几成，晕多久，斗鸡眼的龙多久散去 */
export const BITE = 0.08
export const BITE_DAZE = 240
export const CROSSED_LIFE = 96
/** 墨龙飞几趟，每趟先预警多久，每帧飞多远，身子判定多长 */
export const PASSES = 3
export const PASS_WARN = 50
export const WYRM_SPEED = 28
const WYRM_BODY = 250
/** 低飞要跳，高飞别跳：站着的石猴正好矮一截 */
export const LOW_BAND = { top: -70, bottom: 0 }
export const HIGH_BAND = { top: -176, bottom: -84 }
const HIT = { damage: 16, stun: 24, knockX: 6, knockY: -7 }

/** 点睛的金环亮着，这时打中他就算反制 */
export const isRinged = (e: Enemy) => e.act === 'dot' && e.actFrame <= e.windup && e.actFrame >= e.windup * RING_AT
/** 墙上的龙还没点睛 */
export const unfinished = (w: World) => w.wyrm?.phase === 'sketch'

/** 起笔：在身边的墙上找块地方，龙头朝左朝右随机 */
export function sketchWyrm(w: World, e: Enemy) {
  const facing: Facing = w.random() < 0.5 ? 1 : -1
  const mid = clamp(e.x, w.minX + WYRM_LONG * 0.7, w.maxX - WYRM_LONG * 0.7)
  w.wyrm = { x: mid + facing * 150, y: EYE_Y, facing, phase: 'sketch', age: 0, drawn: 0, fuse: WYRM_FUSE, pass: 0, high: false }
}

/** 画龙：先跃到墙前，再从尾巴一路画到龙头 */
export function paintWyrm(w: World, e: Enemy, f: number) {
  const n = w.wyrm!
  e.grounded = false
  e.vy = 0
  const tail = n.x - n.facing * WYRM_LONG
  if (f <= LEAP) {
    e.x += (tail - e.x) / (LEAP - f + 1)
    e.y = PEN_LOW * (1 - (1 - f / LEAP) ** 2)
    return
  }
  n.drawn = clamp((f - LEAP) / (e.windup - LEAP), 0, 1)
  e.x = clamp(tail + (n.x - tail) * n.drawn, w.minX, w.maxX)
  e.y = PEN_LOW + (PEN_HIGH - PEN_LOW) * n.drawn ** 1.4 + Math.sin(n.drawn * 8.2 + 0.6) * 24 * (1 - n.drawn)
  e.facing = n.facing
}

/** 点睛的前摇：飞到龙头上方悬着，蓄墨，金环亮起 */
export function hoverDot(w: World, e: Enemy, f: number) {
  const n = w.wyrm!
  e.grounded = false
  e.vy = 0
  const left = Math.max(0, FLY - f)
  e.x += (n.x - e.x) / (left + 1)
  e.y += (-DOT_HEIGHT - e.y) / (left + 1)
  e.facing = n.facing
  if (f === Math.ceil(e.windup * RING_AT)) w.emit({ type: 'ring', x: n.x, y: n.y })
}

/** 点歪了：龙成了斗鸡眼，掉头就咬他 */
export function spoil(w: World, e: Enemy) {
  e.hp = Math.max(1, e.hp - Math.round(e.maxHp * BITE))
  e.poise = enemyDefs[e.kind].poise
  interrupt(e, 36)
  daze(w, e, BITE_DAZE)
  Object.assign(w.wyrm!, { phase: 'crossed', age: 0 })
  w.emit({ type: 'crosseyed', x: e.x, y: e.y, damage: Math.round(e.maxHp * BITE) })
}

/** 没拦住：墨龙活过来 */
export function awaken(w: World) {
  const n = w.wyrm!
  w.emit({ type: 'awaken', x: n.x, y: n.y })
  Object.assign(n, { phase: 'alive', pass: -1 })
  nextPass(w, n)
}

/** 下一趟换个方向，从场外飞进来。头一趟总是低飞 */
function nextPass(w: World, n: Wyrm) {
  n.pass++
  n.age = 0
  if (n.pass > 0) n.facing = -n.facing as Facing
  n.high = n.pass > 0 && w.random() < 0.5
  const { top, bottom } = n.high ? HIGH_BAND : LOW_BAND
  n.x = n.facing > 0 ? w.minX - 60 : w.maxX + 60
  n.y = (top + bottom) / 2
  w.emit({ type: 'swoop', x: n.x, dir: n.facing, high: n.high })
}

/** 墨龙此刻咬得到的地方。还在预警时没有 */
export function wyrmBox(n: Wyrm): Rect | null {
  if (n.phase !== 'alive' || n.age <= PASS_WARN) return null
  const { top, bottom } = n.high ? HIGH_BAND : LOW_BAND
  return { x: n.facing > 0 ? n.x - WYRM_BODY : n.x, y: top, w: WYRM_BODY, h: bottom - top }
}

export function stepWyrm(w: World) {
  const n = w.wyrm
  if (!n) return
  n.age++
  if (n.phase === 'sketch') {
    if (n.drawn >= 1 && n.fuse > 0) n.fuse--
    return
  }
  if (n.phase === 'crossed') {
    // 画早就散了，等他醒过来才算完，在那之前不会急着闯下一道关口
    if (n.age >= CROSSED_LIFE && !w.boss?.dizzy) w.wyrm = null
    return
  }
  if (n.age <= PASS_WARN) return
  n.x += n.facing * WYRM_SPEED
  const box = wyrmBox(n)!
  if (overlaps(box, w.playerHurtbox)) hurtPlayer(w, HIT, n.facing)
  if (n.facing > 0 ? n.x - WYRM_LONG < w.maxX + 40 : n.x + WYRM_LONG > w.minX - 40) return
  if (n.pass + 1 < PASSES) {
    nextPass(w, n)
    return
  }
  // 三趟飞完化成墨，洒在地上
  w.wyrm = null
  for (const k of [0.22, 0.5, 0.78]) pour(w, w.minX + (w.maxX - w.minX) * k, BRUSH_POOL)
}
