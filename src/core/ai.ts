import {
  attacks, DIG_FRAMES, DIVE_HEIGHT, DIVE_LOCK, DROP_HEIGHT, DROP_LOCK, DROP_REACH, HOOK_HEIGHT, HOOK_RANGE, LURK_BURST, LURK_CREEP, LURK_FALL, LURK_LEAP, LURK_LOCK, LURK_NEAR, LURK_SPEED, PILFER_SPEED, QUAKE_REACH, ROOT_FRAMES, SNARE_LOCK, SNARE_RADIUS,
  type AttackId,
} from './attacks'
import { chaseUp, stake } from './bamboo'
import { brains, holeFor, needy, sizeUp } from './brains'
import { aimPen, atWell, dip, glyphSpan, pickGlyph, swabPool, write } from './brush'
import { copySpan, perform, rehearse } from './copying'
import { enemyDefs, type Enemy } from './enemies'
import { aimStoop, stoop } from './flyer'
import { bless, deflect, inhale, mirage, pinch, reel, selfDestruct, shoot, strike, summon, surge, trample, wave } from './foe-attacks'
import { approach, clamp, placeBox, type Facing, type Rect } from './geometry'
import { fallenMate, mateOf, mend, outOfStep, shut, shutBroken, shutTogether } from './guards'
import { aim, castLash, glide, lash, launchGlide, launchWeave, noteMove, rattle, reelIn, weave } from './kite'
import { hurtPlayer } from './player'
import { pour } from './puddles'
import { RESPAWN_FRAMES } from './state'
import { comeDown, launchSoar, soar } from './soar'
import { aimSkim, launchSkim, skim } from './swallow'
import { bellow } from './weasel'
import type { World } from './world'
import { awaken, hoverDot, paintWyrm, sketchWyrm } from './wyrm'

/** 发现玩家后，超过这个距离才会放弃追击 */
const LOSE_RANGE = 640

export type AttackPhase = 'windup' | 'active' | 'recovery'

/** 这一招的判定和收招各有多长。临摹生抄来的招跟着原招走，秃笔翁写字随字走 */
const spanOf = (e: Enemy) => e.span ?? attacks[e.act!]

/** 当前出招阶段和进度，画面表现也用它 */
export function attackPhase(e: Enemy): { phase: AttackPhase; k: number } | null {
  if (!e.act) return null
  const d = spanOf(e)
  if (e.actFrame <= e.windup) return { phase: 'windup', k: e.actFrame / e.windup }
  const t = e.actFrame - e.windup
  if (t <= d.active) return { phase: 'active', k: t / d.active }
  return { phase: 'recovery', k: clamp((t - d.active) / Math.max(1, d.recovery), 0, 1) }
}

/** 抛锚的判定阶段走到几成时开始收链 */
const HOOK_BACK = 0.56

/** 铁锚此刻飞到哪里。没有抛出时返回 null，画面也用它 */
export function anchorAt(e: Enemy): { x: number; y: number } | null {
  const now = attackPhase(e)
  if (e.act !== 'hook' || now?.phase !== 'active') return null
  // 前一半甩出去，略停一下，再匀速收回。甩出的速度要让人来得及挥棍
  const out = now.k < 0.5 ? 1 - (1 - now.k / 0.5) ** 1.25 : now.k < HOOK_BACK ? 1 : 1 - (now.k - HOOK_BACK) / (1 - HOOK_BACK)
  return { x: e.x + e.facing * (44 + HOOK_RANGE * out), y: e.y - HOOK_HEIGHT }
}

/** 老蜃张着口的时候才打得疼：吞吐、召唤和收招时壳是开的 */
export function isShut(e: Enemy) {
  if (e.kind !== 'clam' || e.dizzy > 0 || e.bound > 0 || e.state !== 'idle') return false
  const now = attackPhase(e)
  if (!now || e.act === 'mirage') return true
  if (e.act === 'summon' || now.phase === 'recovery') return false
  return e.act === 'gulp' || e.act === 'pearls' ? now.phase === 'windup' && now.k < 0.4 : true
}

export function stepAi(w: World, e: Enemy) {
  e.walk = 0
  const brain = brains[e.kind]
  if (!brain || e.dizzy > 0) return
  if (e.act) {
    runAttack(w, e)
    return
  }
  // 从高处落下的途中不出招
  if (!e.grounded && !enemyDefs[e.kind].hover) return
  if (e.cooldown > 0) e.cooldown--

  const p = w.player
  const dist = Math.abs(p.x - e.x)
  // 关卡锁屏后，场上的小怪都知道玩家在哪
  // 刚变身时小怪把玩家当同伙，Boss 骗不过
  const fooled = w.disguised && !enemyDefs[e.kind].boss
  // 门神的另一扇还躺在地上，人跑远了也要先把它补回来
  const sees = w.aggro && p.dead === 0 && !fooled && (w.locked || dist < (e.alert ? LOSE_RANGE : w.tuning.foe.sight) || !!fallenMate(w, e))
  if (!sees) {
    e.alert = false
    goHome(e)
    return
  }
  if (!e.alert) {
    e.alert = true
    // 刚发现玩家时先愣一下，不会立刻出手
    e.cooldown = Math.max(e.cooldown, 30)
    w.emit({ type: 'alert', enemy: e.id, x: e.x, y: e.y })
    // 门神一扇醒了，另一扇跟着醒
    const mate = mateOf(w, e)
    if (mate && !mate.alert) Object.assign(mate, { alert: true, cooldown: Math.max(mate.cooldown, 30) })
  }

  turnTo(e, p.x > e.x ? 1 : -1)
  const see = sizeUp(w, e)
  const next = brain.urge?.(w, e) ?? (e.cooldown === 0 ? brain.choose(w, e, see) : null)
  if (next) begin(w, e, next)
  else brain.wander(w, e, see)
}

/** 倒地起身时的应对，每种小怪各不相同 */
export function rise(w: World, e: Enemy) {
  const p = w.player
  const brain = brains[e.kind]
  if (!w.aggro || p.dead > 0 || !brain) return
  e.alert = true
  e.safe = 26
  brain.rise(w, e, e.x >= p.x ? 1 : -1)
}

function goHome(e: Enemy) {
  const gap = e.home - e.x
  if (Math.abs(gap) < 12) return
  const dir: Facing = gap > 0 ? 1 : -1
  e.facing = dir
  e.walk = dir * enemyDefs[e.kind].speed * 0.6
}

/** 笨重的小怪要攒够帧数才能转身，绕到背后就能占便宜 */
function turnTo(e: Enemy, dir: Facing) {
  if (e.facing === dir) {
    e.turning = 0
    return
  }
  if (++e.turning < enemyDefs[e.kind].turnFrames) return
  e.facing = dir
  e.turning = 0
}

/** 前摇实际要多久：受调参、关卡和发怒影响 */
export const hasten = (w: World, e: Enemy, frames: number) => Math.max(8, Math.round(frames * w.tuning.foe.windupScale * (w.stage.fierce?.windup ?? 1) * (e.rage ? 0.84 : 1)))

export function begin(w: World, e: Enemy, id: AttackId) {
  e.act = id
  e.actFrame = 0
  e.windup = hasten(w, e, attacks[id].windup)
  e.span = null
  if (id === 'copy') {
    // 没得抄时，使普攻前三棍
    e.copy = e.memo ?? 'chain'
    e.span = copySpan(w.moves, e.copy)
  }
  if (id === 'summon') e.summons++
  if (id === 'bless') e.ally = needy(w, e)?.id ?? 0
  if (id === 'burrow') {
    // 有墨洼就往墨里钻，没有只好原地掏洞，慢得多
    e.hole = holeFor(w, e)?.id ?? 0
    if (!e.hole) e.windup = Math.round(DIG_FRAMES * w.tuning.foe.windupScale)
  }
  if (id === 'glyph') {
    e.glyph = pickGlyph(w, e)
    e.span = glyphSpan(e.glyph)
  }
  if (id === 'dip') e.hole = atWell(w, e)?.id ?? 0
  if (id === 'dragon') sketchWyrm(w, e)
  e.reeling = false
  e.struck = false
  e.trampled = []
  e.aimX = w.player.x
  if (id === 'shut') shutTogether(w, e)
  if (id === 'skim') aimSkim(w, e, 0)
  if (e.kite) {
    noteMove(e, id)
    aim(w, e, 0)
  }
  if (id === 'bellow') w.hint('bag')
  if (id === 'stake' || id === 'fold') w.hint('frame')
  if (id === 'stoop') {
    e.hawk!.again = false
    w.hint('string')
  }
  if (id === 'repaint') e.facing = (fallenMate(w, e)?.x ?? e.x) >= e.x ? 1 : -1
  w.emit({ type: 'windup', enemy: e.id, attack: id, x: e.x, y: e.y })
  if (id === 'dragon') w.emit({ type: 'sketch', x: w.wyrm!.x, y: w.wyrm!.y })
}

function finish(w: World, e: Enemy) {
  const id = e.act!
  e.act = null
  e.actFrame = 0
  e.count++
  // 墨龙在场时他歇得久些，不会两头一起压上来
  const pause = enemyDefs[e.kind].boss && w.wyrm?.phase === 'alive' ? 2 : 1
  e.cooldown = Math.round(attacks[id].cooldown * w.tuning.foe.cooldownScale * (w.stage.fierce?.pace ?? 1) * (e.rage ? 0.6 : 1) * (0.8 + w.random() * 0.5) * pause)
}

/** 被打断或撞墙时提前收招 */
export function interrupt(e: Enemy, cooldown: number) {
  if (e.act) e.count++
  e.act = null
  e.actFrame = 0
  e.walk = 0
  e.reeling = false
  e.loose = null
  e.cooldown = Math.max(e.cooldown, cooldown)
}

function runAttack(w: World, e: Enemy) {
  const id = e.act!
  if (id === 'shut' && outOfStep(w, e)) return
  const d = spanOf(e)
  const f = ++e.actFrame
  if (f <= e.windup) {
    // 施法途中被近身，立刻改用藤鞭把人抽开
    if (id === 'snare' && f < e.windup - 12 && Math.abs(w.player.x - e.x) < 125) {
      e.facing = w.player.x > e.x ? 1 : -1
      begin(w, e, 'whip')
      e.windup = 15
      return
    }
    // 缠根的落点先跟着玩家，最后一小段锁死，留出躲开的时间
    // 会预判移动方向，直线冲过来反而会踩中
    if (id === 'snare' && f < e.windup - SNARE_LOCK) e.aimX = approach(e.aimX, w.player.x + w.player.vx * SNARE_LOCK, 7)
    if (id === 'drop') hover(w, e, f)
    if (id === 'dive') swoop(w, e, f)
    if (id === 'skim') aimSkim(w, e, f)
    if (id === 'stoop') aimStoop(w, e, f)
    if (e.kite) aim(w, e, f)
    // 要钻的、要蘸的那洼墨被溅干净了，只好另找出路
    if ((id === 'burrow' || id === 'dip') && e.hole && !w.puddles.some((n) => n.id === e.hole)) {
      interrupt(e, 0)
      return
    }
    // 另一扇被打断，门就关不成；地上的轮廓散了，也没什么可补的
    if ((id === 'shut' && shutBroken(w, e)) || (id === 'repaint' && !fallenMate(w, e))) {
      interrupt(e, 50)
      return
    }
    if (id === 'copy') rehearse(w, e, f)
    if (id === 'glyph') aimPen(w, e)
    if (id === 'dragon') paintWyrm(w, e, f)
    if (id === 'dot') hoverDot(w, e, f)
    // 搓着手一直盯着玩家，窜出去前才定下方向
    if (id === 'pilfer' && f < e.windup - 6) e.facing = w.player.x > e.x ? 1 : -1
    // 鼓气时一路追着玩家
    if (id === 'burst') e.walk = clamp((w.player.x - e.x) * 0.06, -2.9, 2.9)
    if (f === e.windup) release(w, e, id)
    return
  }
  const t = f - e.windup
  if (t <= d.active) {
    during(w, e, id, t)
    return
  }
  if (id === 'lurk') flop(e, t - d.active)
  if (id === 'lash' && t === d.active + d.recovery) reelIn(w, e)
  if (id === 'soar') comeDown(w, e, t - d.active)
  if (t > d.active + d.recovery) {
    // 蛮冲没撞到墙，也会因为刹不住车晕一小会儿
    if (id === 'charge') daze(w, e, 70)
    finish(w, e)
  }
}

/** 潜墨：在地下追到玩家脚边，停一停，再猛地蹿出来 */
function lurk(w: World, e: Enemy, t: number) {
  const d = attacks.lurk
  if (t <= LURK_CREEP) {
    const gap = w.player.x - e.x
    if (gap !== 0) e.facing = gap > 0 ? 1 : -1
    e.walk = clamp(gap, -LURK_SPEED, LURK_SPEED)
    // 追到了就停住，剩下的潜行时间不用走完
    if (Math.abs(gap) <= LURK_NEAR || t === LURK_CREEP) {
      e.walk = 0
      e.actFrame = e.windup + LURK_CREEP
      e.aimX = e.x
    }
    return
  }
  const up = t - LURK_CREEP - LURK_LOCK
  if (up <= 0) return
  if (up === 1) w.emit({ type: 'surface', x: e.x })
  e.grounded = false
  e.vy = 0
  e.y = -LURK_LEAP * Math.sin((up / LURK_BURST) * (Math.PI / 2))
  strike(w, e, placeBox(d.box, e.x, 0, e.facing), d)
}

/** 蹿到顶之后拍回地上，趴着起不来 */
function flop(e: Enemy, t: number) {
  if (t > LURK_FALL) return
  e.y = -LURK_LEAP * (1 - (t / LURK_FALL) ** 2)
  if (t < LURK_FALL) return
  e.y = 0
  e.grounded = true
}

/** 坠钟前摇：腾空后追着玩家头顶，最后一小段锁死落点 */
function hover(w: World, e: Enemy, f: number) {
  e.grounded = false
  e.vy = 0
  e.y = -DROP_HEIGHT * Math.min(1, (f / 18) ** 0.6)
  if (f < e.windup - DROP_LOCK) e.x = clamp(approach(e.x, w.player.x, e.rage ? 10 : 8), w.minX, w.maxX)
  e.aimX = e.x
}

/** 凌空啄前摇：跃到玩家头顶，最后一小段锁死落点 */
function swoop(w: World, e: Enemy, f: number) {
  e.grounded = false
  e.vy = 0
  const rise = Math.min(1, f / 20)
  e.y = -DIVE_HEIGHT * (1 - (1 - rise) ** 2)
  if (f < e.windup - DIVE_LOCK) e.x = clamp(approach(e.x, w.player.x, 9), w.minX, w.maxX)
  e.aimX = e.x
}

/** 砸进地里拔不出来、长喙卡在地缝、老蜃收招合不上壳、秃笔翁写完字喘气的时候，受伤更重；蘸墨从头到尾都是空当 */
export const isExposed = (e: Enemy) => e.act === 'dip' || ((e.act === 'drop' || e.act === 'dive' || e.act === 'glyph' || e.kind === 'clam') && attackPhase(e)?.phase === 'recovery')

export function daze(w: World, e: Enemy, frames: number) {
  e.dizzy = frames
  w.emit({ type: 'dizzy', enemy: e.id, x: e.x, y: e.y })
}

/** 前摇结束的那一帧 */
function release(w: World, e: Enemy, id: AttackId) {
  const p = w.player
  w.emit({ type: 'foeSwing', enemy: e.id, attack: id, x: e.x, y: e.y, dir: e.facing })
  if (id === 'butt') {
    e.vx = clamp(Math.abs(p.x - e.x) / 24, 3.6, 7.6) * e.facing
    e.vy = -6
    e.grounded = false
  } else if (id === 'orb') {
    const dx = p.x - e.x
    const dy = p.y - 42 - (e.y - 52)
    const len = Math.max(1, Math.hypot(dx, dy))
    shoot(w, e, (dx / len) * 4.6, clamp((dy / len) * 4.6, -2.4, 2.4), 'orb')
  } else if (id === 'petal') {
    // 三瓣呈扇形飘出，中间一瓣瞄准玩家
    const base = Math.atan2(p.y - 42 - (e.y - 54), p.x - e.x)
    for (const spread of [-0.24, 0, 0.24]) shoot(w, e, Math.cos(base + spread) * 4.3, Math.sin(base + spread) * 4.3, 'petal')
  } else if (id === 'drip') shoot(w, e, 0, 1, 'drip')
  else if (id === 'burst') selfDestruct(w, e)
  else if (id === 'bless') bless(w, e)
  else if (id === 'lurk') pour(w, e.x)
  else if (id === 'repaint') mend(w, e)
  else if (id === 'burrow') {
    // 钻得没影了，偷走的也追不回来
    Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null })
    w.emit({ type: 'slip', x: e.x, y: e.y })
  }
  else if (id === 'mirage') mirage(w, e)
  else if (id === 'peck') {
    w.emit({ type: 'dash', x: e.x, dir: e.facing })
  } else if (id === 'snare') {
    w.emit({ type: 'erupt', x: e.aimX })
    if (p.grounded && p.y > -10 && Math.abs(p.x - e.aimX) < SNARE_RADIUS) {
      hurtPlayer(w, { damage: attacks.snare.damage, stun: attacks.snare.stun, knockX: 0, knockY: 0, root: ROOT_FRAMES }, e.facing)
    }
  } else if (id === 'slam') w.emit({ type: 'quake', x: e.x + e.facing * 62 })
  else if (id === 'summon') summon(w, e)
  else if (id === 'dip') dip(w, e)
  else if (id === 'dragon') w.emit({ type: 'sketched', x: w.wyrm!.x, y: w.wyrm!.y })
  else if (id === 'dot') awaken(w)
  else if (id === 'skim') launchSkim(w, e)
  else if (id === 'glide') launchGlide(w, e)
  else if (id === 'weave') launchWeave(e)
  else if (id === 'lash') castLash(w, e)
  else if (id === 'soar') launchSoar(w, e)
  // 出手才耗墨，前摇里被打断的不算
  if (id === 'swab' || id === 'splash' || id === 'glyph') e.ink--
  if (id === 'swab') swabPool(w, e)
}

function during(w: World, e: Enemy, id: AttackId, t: number) {
  const d = attacks[id]
  const box = placeBox(d.box, e.x, e.y, e.facing)
  if (id === 'butt' || id === 'whip' || id === 'riposte' || id === 'snap' || id === 'swat' || id === 'swab' || id === 'nip') strike(w, e, box, d)
  else if (id === 'peck') {
    e.walk = e.facing * 11
    strike(w, e, box, d)
  } else if (id === 'dive') {
    e.y = Math.min(0, e.y + 25)
    strike(w, e, box, d)
    if (e.y < 0) return
    e.grounded = true
    e.actFrame = e.windup + d.active
    w.emit({ type: 'stab', x: e.x })
  } else if (id === 'lurk') lurk(w, e, t)
  else if (id === 'skim') skim(w, e, t)
  else if (id === 'bellow') bellow(w, e, t)
  else if (id === 'stoop') stoop(w, e, t)
  else if (id === 'stake') stake(w, e, t)
  else if (id === 'glide') glide(w, e, t)
  else if (id === 'rattle') rattle(w, e, t)
  else if (id === 'weave') weave(w, e, t)
  else if (id === 'lash') lash(w, e, t)
  else if (id === 'soar') soar(w, e, t)
  else if (id === 'fold') {
    strike(w, e, box, d)
    chaseUp(w, e, t)
  }
  else if (id === 'shut') shut(w, e, t)
  else if (id === 'copy') perform(w, e, t)
  else if (id === 'glyph') write(w, e, t)
  else if (id === 'pilfer') {
    e.walk = e.facing * PILFER_SPEED
    pinch(w, e, box)
  } else if (id === 'hook') castHook(w, e, t)
  else if (id === 'gulp') {
    inhale(w, e)
    // 咬到东西就合口，不再继续吸
    if (e.act === 'gulp' && strike(w, e, box, d)) e.actFrame = e.windup + d.active
  } else if (id === 'pearls') {
    // 远近错开的一串珠子，都能打回去
    const total = e.phantom || e.veil > 0 ? 3 : 5
    if (t % 7 === 1 && t < total * 7) {
      const reach = Math.abs(w.player.x - e.x) * (0.55 + Math.floor(t / 7) * (total === 5 ? 0.24 : 0.45))
      shoot(w, e, clamp(reach / 58, 1.4, 9.5) * e.facing, -6.6, 'pearls')
    }
  } else if (id === 'splash') {
    // 三团墨远近错开，当中那团正落在玩家脚下。没打回去的落地成一洼
    if (t % 7 === 1 && t < 21) {
      const reach = (Math.abs(w.player.x - e.x) - 44) * (0.55 + Math.floor(t / 7) * 0.45)
      shoot(w, e, clamp(reach / 64, 1.2, 9.5) * e.facing, -5.4, 'splash')
    }
  } else if (id === 'surge') {
    // 潮头从场地两边向中间夹过来，发怒后再补一轮
    if (t === 1 || (e.rage && t === 34)) surge(w, e)
  } else if (id === 'volley') {
    // 三发由近到远抛出，封住前进路线
    if (t % 8 === 1) {
      const reach = Math.abs(w.player.x - e.x) * (0.7 + Math.floor(t / 8) * 0.3)
      shoot(w, e, clamp(reach / 52, 1.6, 9) * e.facing, -6.4, 'volley')
    }
  } else if (id === 'slam') {
    const quake: Rect = { x: e.x - QUAKE_REACH, y: -24, w: QUAKE_REACH * 2, h: 30 }
    if (!strike(w, e, box, d) && w.player.grounded) strike(w, e, quake, { ...d, damage: 10, knockX: 3, knockY: -7, stun: 20 })
    trample(w, e, box, 45)
  } else if (id === 'charge') {
    e.walk = e.facing * 7.4
    strike(w, e, box, d)
    trample(w, e, box, 38)
  } else if (id === 'clap') strike(w, e, box, d)
  else if (id === 'toll') {
    // 第一阶段一道钟浪，第二阶段连发三道，要按节奏跳
    if (t === 1 || (e.rage && (t === 19 || t === 37))) {
      wave(w, e, 1)
      wave(w, e, -1)
    }
  } else if (id === 'drop') {
    e.y = Math.min(0, e.y + 27)
    if (e.y < 0) return
    e.grounded = true
    e.actFrame = e.windup + d.active
    w.emit({ type: 'quake', x: e.x })
    const quake: Rect = { x: e.x - DROP_REACH, y: -24, w: DROP_REACH * 2, h: 30 }
    if (!strike(w, e, box, d) && w.player.grounded) strike(w, e, quake, { ...d, damage: 9, knockX: 3, knockY: -7, stun: 20 })
    if (e.rage) {
      wave(w, e, 1)
      wave(w, e, -1)
    }
  }
}

/** 抛锚：甩出去勾住玩家，拖到跟前紧接着抡锚砸下 */
function castHook(w: World, e: Enemy, t: number) {
  const d = attacks.hook
  const at = anchorAt(e)!
  if (e.reeling) {
    reel(w, at.x)
    if (t < d.active) return
    e.reeling = false
    begin(w, e, 'slam')
    // 留出挣脱后闪开的时间
    e.windup = 36
    return
  }
  const box: Rect = { x: at.x - 24, y: at.y - 24, w: 48, h: 48 }
  if (deflect(w, e, box) || e.struck || !strike(w, e, box, { ...d, grab: true })) return
  if (w.player.hurt === 0 || w.player.dead > 0) return
  e.reeling = true
  // 从勾住的地方开始往回收
  const out = clamp((Math.abs(w.player.x - e.x) - 44) / HOOK_RANGE, 0, 1)
  e.actFrame = e.windup + Math.round(d.active * (HOOK_BACK + (1 - HOOK_BACK) * (1 - out)))
}
