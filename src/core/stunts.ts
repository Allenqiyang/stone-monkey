import { shock } from './casting'
import { applyHit } from './combat'
import { enemyDefs, type Enemy } from './enemies'
import { clamp } from './geometry'
import { pound } from './puddles'
import { gainMp } from './rewards'
import { perkPower } from './skills'
import { GROUND_Y, isDead, untouchable } from './state'
import type { World } from './world'

/** 赶月：追着半空里的敌人连打，最后一棍砸回地面。撼岳：举棍蓄力，再一棍砸下 */

// ---------- 赶月 ----------

/** 身前身后多远、上下多高之内的敌人追得上 */
const CHASE_REACH = 270
const CHASE_ABOVE = 340
const CHASE_BELOW = 200
/** 贴到离敌人多远的地方出棍 */
const CHASE_GAP = 56
/** 连打的时候把敌人托在多高 */
const CHASE_HEIGHT = 150
/** 第 5 重一起卷上来的范围 */
const LIFT_REACH = 170
/** 砸到地上时定格几帧 */
const CRATER_STOP = 7

const aloft = (e: Enemy) => !e.grounded && !untouchable(e) && !isDead(e) && !e.dying

/** 追得上的敌人里最近的一个。被挑飞的、本来就飞着的都算 */
export function quarry(w: World): Enemy | null {
  const p = w.player
  const gap = (e: Enemy) => Math.hypot(e.x - p.x, e.y - p.y)
  const near = w.enemies.filter((e) => aloft(e) && Math.abs(e.x - p.x) < CHASE_REACH && p.y - e.y < CHASE_ABOVE && e.y - p.y < CHASE_BELOW)
  return near.sort((a, b) => gap(a) - gap(b))[0] ?? null
}

/** 自己在半空、底下的敌人都站着：盯住离得最近的，Boss 也算 */
function below(w: World): Enemy | null {
  const p = w.player
  const near = w.enemies.filter((e) => e.grounded && !untouchable(e) && !e.dying && !e.phantom && Math.abs(e.x - p.x) < CHASE_REACH && e.y - p.y < CHASE_ABOVE)
  return near.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0] ?? null
}

/** 站在地上时，得先有敌人在半空；自己已经跳起来就随时能打 */
export const canChase = (w: World) => !w.player.grounded || quarry(w) !== null

export function startChase(w: World) {
  const p = w.player
  const e = quarry(w) ?? below(w)
  p.mark = e?.id ?? 0
  if (!e) return
  if (Math.abs(e.x - p.x) > 8) p.facing = e.x > p.x ? 1 : -1
  p.grounded = false
  p.vx = p.vy = 0
}

/** 连打期间不受重力，跟着盯住的那个敌人走 */
export function moveChase(w: World) {
  const p = w.player
  const def = w.moves.chase
  const e = w.enemies.find((o) => o.id === p.mark && !isDead(o))
  p.vx = p.vy = 0
  if (e) {
    const k = p.moveFrame <= def.startup ? 0.45 : 0.3
    const { w: wide, h: tall } = enemyDefs[e.kind].body
    // 对着站着的敌人打，停在它肩膀那么高的地方，身子宽的离远些
    const gap = CHASE_GAP + (e.grounded ? Math.max(0, wide / 2 - 30) : 0)
    p.x = clamp(p.x + (e.x - p.facing * gap - p.x) * k, w.minX, w.maxX)
    p.y = Math.min(GROUND_Y - 26, p.y + ((e.grounded ? e.y - tall * 0.5 : e.y + 6) - p.y) * k)
  }
  // 砸完身子往上一弹，再落下来
  if (p.moveFrame === def.startup + def.active) p.vy = -4.4
}

/** 连打的那几下把敌人往上托，越低托得越狠 */
export const liftOf = (e: Enemy) => clamp((-CHASE_HEIGHT - e.y) * 0.06 - 2.6, -9, -1.6)

/** 连打时往身前拢多少，顺着出手的方向算 */
export const gatherTo = (w: World, e: Enemy) => clamp((w.player.x + w.player.facing * (CHASE_GAP + 4) - e.x) * 0.14, -6, 6) * w.player.facing

/** 第 5 重：跃起时把附近站着的敌人也卷上半空。霸体没破的卷不动 */
export function liftNearby(w: World) {
  const p = w.player
  const { ranks } = w.hero
  if (ranks.chase < 5) return
  const box = { x: p.x - LIFT_REACH, y: p.y - 90, w: LIFT_REACH * 2, h: GROUND_Y - p.y + 96 }
  for (const e of [...w.enemies]) {
    if (!e.grounded || untouchable(e) || e.dying || e.bound > 0 || Math.abs(e.x - p.x) > LIFT_REACH) continue
    applyHit(w, e, { damage: perkPower.chase.lift, hitstop: 2, hitstun: 50, knockX: 0, knockY: -11, airKnockX: 0, airKnockY: -9, shake: 2 }, p.facing, 'chase', box, false)
    if (e.state !== 'stun' || e.dying) continue
    e.vx = (p.x + p.facing * CHASE_GAP - e.x) * 0.045
  }
}

/** 被砸下来的敌人着地：砸出一个坑，第 3 重起震开旁边的 */
export function crater(w: World, e: Enemy) {
  e.plunge = false
  // 砸实的那一下，人和妖怪都顿一顿
  const stop = Math.round(CRATER_STOP * w.tuning.combat.hitstopScale)
  e.hitstop = Math.max(e.hitstop, stop)
  w.player.hitstop = Math.max(w.player.hitstop, stop)
  w.emit({ type: 'crater', x: e.x, y: e.y })
  if (w.hero.ranks.chase < 3) return
  const { reach, damage } = perkPower.chase
  // 自己已经挨过那一棍了，只震旁边的
  const others = w.enemies.filter((o) => o !== e && o.grounded && !untouchable(o) && !o.dying && Math.abs(o.x - e.x) < reach && Math.abs(o.y - e.y) < 60)
  const box = { x: e.x - reach, y: e.y - 60, w: reach * 2, h: 66 }
  for (const o of others) applyHit(w, o, { damage, hitstop: 5, hitstun: 40, knockX: 4, knockY: -8, airKnockX: 4, airKnockY: -7, shake: 4 }, o.x >= e.x ? 1 : -1, 'chase', box, true)
}

// ---------- 撼岳 ----------

/** 正举着棍子蓄力 */
export const charging = (w: World) => w.player.move === 'cleave' && w.player.moveFrame <= w.moves.cleave.startup

/** 第 5 重蓄力快三分之一：每两帧多走一帧 */
export const hurried = (w: World) => charging(w) && w.hero.ranks.cleave >= 5 && w.player.moveFrame < w.moves.cleave.startup && w.player.moveFrame % 3 === 0

/** 蓄力被打断：灵力退回来，歇一秒就能再来 */
export function fumble(w: World) {
  if (!charging(w)) return
  const p = w.player
  gainMp(w, p.paid)
  p.paid = 0
  w.hero.cooldowns.cleave = Math.min(w.hero.cooldowns.cleave, 60)
  w.emit({ type: 'fumble', x: p.x, y: p.y })
}

/** 棍子落地：砸出震波，地上的墨也震散了 */
export function quakeDown(w: World) {
  const p = w.player
  const x = p.x + p.facing * 120
  w.emit({ type: 'cleave', x, y: p.y, dir: p.facing })
  shock(w, x + p.facing * 40, p.facing, 'cleave')
  if (p.y >= GROUND_Y) pound(w, x, 190)
}
