import { begin, hasten } from './ai'
import { attacks, FOLD_NEAR, STAKE_FAR } from './attacks'
import type { Enemy } from './enemies'
import { strike } from './foe-attacks'
import type { MoveId } from './moves'
import { GROUND_Y } from './state'
import type { World } from './world'

/** 篾骨将：站在地上竹骨绷得紧，又硬又难打断；离了地就散了架子，一碰就疼 */

/** 站着、离了地，各受几成伤害 */
const TAUT = 0.7
const SPLAYED = 1.6
/** 散了架子轻飘飘的，每帧最多落这么多 */
const SPLAYED_FALL = 4
/** 落地后扎稳多久，这段时间挑不动 */
export const BRACE_FRAMES = 240
/** 三根竹刺离它多远、前后隔几帧、每根立多久、左右各多宽、多高 */
export const STAKES = [90, 180, 270]
export const STAKE_GAP = 10
export const STAKE_STAND = 9
export const STAKE_HALF = 18
export const STAKE_HIGH = 70
/** 合骨落空后接着出竹刺，前摇缩到多短 */
const STAKE_QUICK = 30

/** 受到的伤害打几折 */
export const frailty = (e: Enemy) => (e.kind !== 'bamboo' ? 1 : e.grounded ? TAUT : SPLAYED)

/** 被打飞时落得慢，正好接着打。赶月砸下来的照样往下掉 */
export const splayCap = (e: Enemy) => (e.kind === 'bamboo' && e.state === 'stun' && !e.plunge && !e.dying ? SPLAYED_FALL : Infinity)

/** 没扎稳的时候，石猴的挑山一挑就起，不用先打空韧性。妖怪学来的不算 */
export const tips = (e: Enemy, move: MoveId, foe: boolean) => e.kind === 'bamboo' && move === 'launcher' && !foe && e.braced === 0

/** 刚落地，趴着的时候脚也已经扎稳了，不能接着挑 */
export const planted = (e: Enemy) => e.kind === 'bamboo' && e.braced > 0 && e.grounded

/** 第 i 根竹刺从哪冒出来，此刻冒出几成；没到时候或者已经缩回去就是 null。画面也用它 */
export function stakeAt(e: Enemy, i: number): { x: number; k: number } | null {
  const age = e.actFrame - e.windup - 1 - i * STAKE_GAP
  if (e.act !== 'stake' || age < 0 || age >= STAKE_STAND + 4) return null
  return { x: e.x + e.facing * STAKES[i], k: Math.min(1, (age + 1) / 3) * Math.min(1, (STAKE_STAND + 4 - age) / 4) }
}

/** 竹刺：从脚边往前依次蹿出三根 */
export function stake(w: World, e: Enemy, t: number) {
  STAKES.forEach((far, i) => {
    const age = t - 1 - i * STAKE_GAP
    if (age < 0 || age >= STAKE_STAND) return
    const x = e.x + e.facing * far
    if (age === 0) w.emit({ type: 'stake', x })
    strike(w, e, { x: x - STAKE_HALF, y: GROUND_Y - STAKE_HIGH, w: STAKE_HALF * 2, h: STAKE_HIGH }, attacks.stake, x)
  })
}

/** 合骨落空，人又退到了够不着的地方：不等收招，接着出竹刺 */
export function chaseUp(w: World, e: Enemy, t: number) {
  if (t < attacks.fold.active || e.struck) return
  const ahead = (w.player.x - e.x) * e.facing
  if (ahead <= FOLD_NEAR || ahead > STAKE_FAR) return
  begin(w, e, 'stake')
  e.windup = hasten(w, e, STAKE_QUICK)
}
