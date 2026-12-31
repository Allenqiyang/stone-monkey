import { daze, interrupt } from './ai'
import { sweep } from './casting'
import { applyHit } from './combat'
import { isSolid } from './forms'
import { clamp } from './geometry'
import { GROUND_Y, isDead, isSunk } from './state'
import type { World } from './world'

/** 一洼墨有多宽（一半）、留多久，以及最后多少帧慢慢变淡 */
export const PUDDLE_HALF = 52
export const PUDDLE_LIFE = 720
export const PUDDLE_FADE = 90
/** 场上最多几洼。新墨离旧墨这么近，就并到一起 */
export const PUDDLE_MAX = 6
export const PUDDLE_MERGE = 60
/** 踩在墨里：走跑和闪身剩下几成 */
export const INK_WALK = 0.6
export const INK_DODGE = 0.65
/** 墨洼溅起来能波及多远、多疼 */
export const SPLASH_REACH = 135
export const SPLASH_DAMAGE = 45
/** 下砸离墨洼中心多近才算砸在墨上，离墨包多近才拍得到底下的墨蝌蚪 */
export const SLAM_REACH = PUDDLE_HALF + 20
export const SWAT_REACH = 60
/** 墨蝌蚪被拍出来晕多久 */
const SWAT_DAZE = 110
/** 墙上渗出的墨，淌多久才落地 */
export const LEAK_FRAMES = 50

/** 在地上留一洼墨 */
export function pour(w: World, x: number, life = PUDDLE_LIFE) {
  const at = clamp(x, w.minX, w.maxX)
  const old = w.puddles.find((n) => Math.abs(n.x - at) <= PUDDLE_MERGE)
  if (old) {
    old.left = Math.max(old.left, life)
    // 刚添过墨的排到最后，不会先被挤掉
    w.puddles = [...w.puddles.filter((n) => n !== old), old]
  } else w.puddles.push({ id: w.nextId++, x: at, age: 0, left: life })
  while (w.puddles.length > PUDDLE_MAX) w.puddles.shift()
  w.emit({ type: 'puddle', x: at })
}

export const inkAt = (w: World, x: number) => w.puddles.find((n) => Math.abs(n.x - x) <= PUDDLE_HALF)

/** 石猴正踩在墨里。石头身子不怕墨 */
export const mired = (w: World) => !isSolid(w.form) && w.player.grounded && w.player.y >= GROUND_Y && !!inkAt(w, w.player.x)

/** 重重砸在地上：reach 以内的墨溅起来打翻四周，swat 以内潜着的墨蝌蚪被拍出来 */
export function pound(w: World, x: number, reach: number, swat = reach) {
  for (const e of w.enemies) {
    if (!isSunk(e) || isDead(e) || Math.abs(e.x - x) > swat) continue
    const dir = e.x >= x ? 1 : -1
    interrupt(e, 40)
    applyHit(w, e, { damage: w.moves.slam.damage, hitstop: 8, hitstun: 12, knockX: 0, knockY: 0, airKnockX: 0, airKnockY: 0, shake: 6 }, dir, 'slam', { x: e.x - 20, y: -40, w: 40, h: 40 }, true)
    if (e.dying) continue
    // 就在原地冒出来，震波不再把它掀飞
    w.hitLog.set(e.id, { count: 99, frame: w.player.moveFrame })
    daze(w, e, SWAT_DAZE)
    w.emit({ type: 'swatted', enemy: e.id, x: e.x })
  }
  for (const n of scour(w, x, reach)) {
    sweep(w, { x: n.x - SPLASH_REACH, y: -90, w: SPLASH_REACH * 2, h: 96 }, n.x, { damage: SPLASH_DAMAGE, knockX: 3, knockY: -10 }, 'slam')
  }
}

/** 把 reach 以内的墨溅干净，返回溅掉的那几洼 */
export function scour(w: World, x: number, reach: number) {
  const wet = w.puddles.filter((n) => Math.abs(n.x - x) <= reach)
  if (wet.length === 0) return wet
  w.puddles = w.puddles.filter((n) => !wet.includes(n))
  for (const n of wet) w.emit({ type: 'splash', x: n.x })
  return wet
}

export function stepPuddles(w: World) {
  w.puddles = w.puddles.filter((n) => {
    n.age++
    return --n.left > 0
  })
  const wet = mired(w)
  if (wet && !w.wet) {
    w.emit({ type: 'mire', x: w.player.x, first: !w.told.has('ink') })
    w.told.add('ink')
  }
  w.wet = wet
  stepLeaks(w)
}

/** 渗墨：墙上每隔一阵淌下一滴，落地成一洼。只添乱，不伤人 */
function stepLeaks(w: World) {
  const { run, section } = w
  if (run?.phase === 'fight' && run.timer === 0 && section?.leak && ++w.leakClock >= section.leak) {
    w.leakClock = 0
    const x = w.minX + 40 + w.random() * (w.maxX - w.minX - 80)
    w.leaks.push({ x, age: 0 })
    w.emit({ type: 'leak', x })
  }
  w.leaks = w.leaks.filter((n) => {
    if (++n.age < LEAK_FRAMES) return true
    pour(w, n.x)
    return false
  })
}
