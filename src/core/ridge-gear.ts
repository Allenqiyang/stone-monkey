import { applyHit } from './combat'
import { setPower } from './gear'
import { clamp, overlaps, type Facing, type Rect } from './geometry'
import type { HitSpec, MoveId } from './moves'
import { MAX_FURY } from './skills'
import { GROUND_Y, hurtbox, untouchable, type Craft } from './state'
import type { World } from './world'

// 第四关的五套装备：沙燕、风囊、牵线、竹骨、龙鸢
const S = setPower

export const newCraft = (): Craft => ({
  hop: null, dashed: false, grazed: new Set(), ready: false, encore: false, spent: false, galeRest: 0, spikeRest: 0, spikes: [], hawk: null, hawkRest: S.flyer.every,
})

/** 一下打出去的分量：站着、浮空各怎么飞 */
const blow = (damage: number, hitstun: number, x: number, y: number, airY = y): HitSpec => ({
  damage, hitstop: 4, hitstun, knockX: x, knockY: y, airKnockX: x, airKnockY: airY, shake: 3,
})

const sideOf = (from: number, to: number): Facing => (to >= from ? 1 : -1)

/** 打得到的敌人里，身子碰到这一片的 */
const within = (w: World, box: Rect) => w.enemies.filter((e) => !untouchable(e) && !e.dying && overlaps(box, hurtbox(e)))

/** 棍子直接打出来的这一招，两件套和第二轮各添多少 */
export function craftEdge(w: World, move: MoveId) {
  const { craft, sets, player } = w
  let edge = 1
  if (move === 'thrust' && sets.weasel >= 2) edge *= 1 + S.weasel.thrust
  if (move === 'cleave' && sets.bamboo >= 2) edge *= 1 + S.bamboo.cleave
  if (move !== player.move) return edge
  if (craft.hop === 'on' && sets.swallow >= 2) edge *= 1 + S.swallow.hop
  if (craft.encore && sets.kite >= 4) edge *= 1 + S.kite.encore
  return edge
}

/** 龙鸢两件：怒气攒满了不用，什么都打得更疼 */
export const brimming = (w: World) => (w.sets.kite >= 2 && w.hero.fury >= MAX_FURY ? 1 + S.kite.fury : 1)

/** 牵线两件：连击断得慢 */
export const lingering = (w: World) => (w.sets.flyer >= 2 ? S.flyer.linger : 0)

// ---------- 起跳、出招、落地 ----------

/** 二段跳了，下一招就是头一击 */
export function hopUp(w: World) {
  w.craft.hop = 'ready'
}

/** 新的一招出手。going 是接着第二轮往下打 */
export function enterMove(w: World, id: MoveId, going: boolean) {
  const { craft, player } = w
  craft.encore = going
  if (craft.hop === 'ready' && w.moves[id].hits > 0) craft.hop = 'on'
  if (id === 'air1' && craft.ready) Object.assign(craft, { ready: false, encore: true, spent: true })
  if (id !== 'air3') return
  // 头一轮打完，每次离地还能再来一轮
  if (w.sets.kite >= 4 && !craft.spent) craft.ready = true
  else player.airChainUsed = true
}

export function leaveMove(w: World) {
  if (w.craft.hop === 'on') w.craft.hop = null
}

export function touchDown(w: World) {
  const { craft } = w
  if (craft.hop === 'ready') craft.hop = null
  craft.dashed = craft.ready = craft.spent = false
}

// ---------- 沙燕四件：多闪一次，闪过的划一下 ----------

/** 离地闪过一次了，还剩一次 */
export const spareDash = (w: World) => w.sets.swallow >= 4 && w.player.airDodged && !w.craft.dashed

/** 闪身穿过的敌人各划一下。一次闪身对每个只算一回 */
function graze(w: World) {
  const p = w.player
  if (w.sets.swallow < 4 || p.dodge === 0) return
  if (p.dodge <= 2) w.craft.grazed.clear()
  for (const e of within(w, { x: p.x - 26, y: p.y - 80, w: 52, h: 84 })) {
    if (w.craft.grazed.has(e.id)) continue
    w.craft.grazed.add(e.id)
    applyHit(w, e, blow(S.swallow.graze, 26, 1.5, 0, -3.5), p.dodgeDir, 'air1', hurtbox(e), true)
    w.emit({ type: 'graze', x: e.x, y: e.y - 40, dir: p.dodgeDir })
  }
}

// ---------- 风囊四件：突刺带风 ----------

/** 突刺刺出去的一瞬，身前的敌人都被风掀飞。撞上同伙，两边都受伤，见 wind.ts 的 lend */
function squall(w: World) {
  const p = w.player
  const { craft } = w
  if (craft.galeRest > 0) craft.galeRest--
  if (w.sets.weasel < 4 || craft.galeRest > 0 || p.hitstop > 0 || p.move !== 'thrust' || p.moveFrame !== w.moves.thrust.lungeAt) return
  craft.galeRest = S.weasel.rest
  const { reach, gale } = S.weasel
  const dir = p.facing
  w.emit({ type: 'squall', x: p.x, y: p.y - 44, dir })
  for (const e of within(w, { x: dir > 0 ? p.x : p.x - reach, y: p.y - 130, w: reach, h: 140 })) {
    applyHit(w, e, blow(gale, 48, 11, -8, -6), dir, 'thrust', hurtbox(e), true)
    if (e.state === 'stun' && !e.grounded) Object.assign(e, { gusted: dir, lent: false })
  }
}

// ---------- 竹骨四件：破霸体时蹿竹刺 ----------

/** 打破了霸体，记下在哪，过几帧从地里蹿出来。竹刺自己削的韧不会接着触发 */
export function sprout(w: World, x: number) {
  if (w.sets.bamboo < 4 || w.craft.spikeRest > 0) return
  w.craft.spikeRest = S.bamboo.rest
  w.craft.spikes.push({ x, age: 0 })
}

/** 竹刺蹿起来之后立多久 */
export const SPIKE_STAND = 16

function stepSpikes(w: World) {
  const { craft } = w
  const { reach, spikes, delay } = S.bamboo
  if (craft.spikeRest > 0) craft.spikeRest--
  craft.spikes = craft.spikes.filter((n) => {
    if (++n.age !== delay) return n.age < delay + SPIKE_STAND
    w.emit({ type: 'spikes', x: n.x, reach })
    const box = { x: n.x - reach, y: GROUND_Y - 84, w: reach * 2, h: 90 }
    for (const e of within(w, box)) applyHit(w, e, blow(spikes, 44, 2, -10), sideOf(n.x, e.x), 'light1', box, true)
    return true
  })
}

// ---------- 牵线四件：纸鹰 ----------

/** 纸鹰扑下来、飞回去各要多久；平时停在身后斜上方多远 */
const HAWK_DIVE = 15
const HAWK_BACK = 26
const HAWK_PERCH = { x: 38, y: 118 }

function stepPet(w: World) {
  const { craft, player: p } = w
  // 变了身就飞走，变回来再跟上
  if (w.sets.flyer < 4 || w.form || p.dead > 0) {
    if (craft.hawk) w.emit({ type: 'hawkLost', x: craft.hawk.x, y: craft.hawk.y, dir: p.facing })
    craft.hawk = null
    return
  }
  const perch = { x: p.x - p.facing * HAWK_PERCH.x, y: p.y - HAWK_PERCH.y + Math.sin(w.frame * 0.07) * 5 }
  const h = (craft.hawk ??= { ...perch, y: perch.y - 60, act: 'perch', t: 0, target: 0 })
  h.t++
  if (h.act === 'perch' || h.act === 'back') {
    const k = h.act === 'back' ? 0.12 : 0.16
    h.x += (perch.x - h.x) * k
    h.y += (perch.y - h.y) * k
    if (h.act === 'back' && h.t >= HAWK_BACK) h.act = 'perch'
    if (craft.hawkRest > 0 && --craft.hawkRest > 0) return
    const near = w.enemies.filter((e) => !untouchable(e) && !e.dying && !e.phantom && Math.abs(e.x - p.x) < S.flyer.reach).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
    if (!near) return
    Object.assign(h, { act: 'dive', t: 0, target: near.id })
    craft.hawkRest = S.flyer.every
    w.emit({ type: 'petDive', x: h.x, y: h.y })
    return
  }
  const e = w.enemies.find((o) => o.id === h.target && !untouchable(o) && !o.dying)
  if (!e) {
    Object.assign(h, { act: 'back', t: 0 })
    return
  }
  // 越扑越快，最后一帧正好扑到
  const k = 1 / Math.max(1, HAWK_DIVE - h.t + 1)
  const [x, y] = [e.x, hurtbox(e).y + hurtbox(e).h * 0.35]
  const dir = sideOf(h.x, x)
  h.x += (x - h.x) * k
  h.y += (y - h.y) * k
  if (h.t < HAWK_DIVE) return
  Object.assign(h, { act: 'back', t: 0 })
  applyHit(w, e, blow(S.flyer.hawk, 34, 2.5, -5), dir, 'light1', hurtbox(e), true)
  w.emit({ type: 'petHit', x, y })
}

// ---------- 龙鸢四件：第二轮末一下卷上天 ----------

function whirlUp(w: World) {
  const p = w.player
  const def = w.moves.air3
  if (!w.craft.encore || w.sets.kite < 4 || p.move !== 'air3' || p.hitstop > 0 || p.moveFrame !== def.startup + def.active) return
  // 停顿时招式帧不走，只算一回
  w.craft.encore = false
  const { reach, lift } = S.kite
  w.emit({ type: 'whirlUp', x: p.x, y: p.y, reach })
  const box = { x: p.x - reach, y: p.y - 120, w: reach * 2, h: clamp(GROUND_Y - p.y, 0, 400) + 126 }
  for (const e of within(w, box)) {
    applyHit(w, e, blow(lift, 52, 0, -13, -10), p.facing, 'air3', box, true)
    // 往身前拢，正好接着打
    if (e.state === 'stun') e.vx = clamp((p.x + p.facing * 40 - e.x) * 0.04, -5, 5)
  }
}

export function stepCraft(w: World) {
  graze(w)
  squall(w)
  whirlUp(w)
  stepSpikes(w)
  stepPet(w)
}
