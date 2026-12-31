import { applyHit } from './combat'
import { enemyDefs, type Enemy } from './enemies'
import { steersItself } from './foes'
import { formDefs } from './forms'
import { approach, clamp, overlaps, type Facing, type Rect } from './geometry'
import type { InputFrame } from './input'
import type { MoveId } from './moves'
import { GROUND_Y, hurtbox, isDead, isFlat, untouchable, type Shot } from './state'
import type { World } from './world'

/** 风只有一条规矩：站在地上的谁也吹不动，离了地的什么都吹得动。风本身不伤人 */

/** 阵风先预告多久，再吹多久 */
export const GUST_WARN = 60
export const GUST_BLOW = 150

/** 断线鸢发怒后，每隔多久来一阵 */
export const KITE_GUST = 300

/** 每帧顺风多走多远。妖怪还要除以体重；飞行物是横速每帧加这么多 */
export const DRIFT = { hero: 1.8, flung: 2.4, hover: 1.2, shot: 0.08 }

/** 借风：半空的妖怪被风送去撞上同伙，两边各受多少伤害 */
export const LEND_DAMAGE = 40

/** 上升气流：半宽、多高、按住跳时每帧升多少、被打飞的妖怪在里面每帧最多落多少 */
export const VENT_HALF = 60
export const VENT_HEIGHT = 320
export const VENT_RISE = 5.5
export const VENT_SINK = 3
/** 从下落转成上升有多快 */
const VENT_CATCH = 2.2
/** 离气流多近就提点一句 */
const VENT_NEAR = 170

/** 这些招式自己稳得住，风吹不偏 */
const rooted: ReadonlySet<MoveId> = new Set<MoveId>(['cloud', 'chase', 'thrust', 'slam', 'stoneRush', 'stoneDrop', 'wingSkim', 'wingGale'])

/** 此刻往哪边吹。没有风，或者还在预告，就是 0 */
export const blowing = (w: World): Facing | 0 => (w.wind && w.wind.age > GUST_WARN ? w.wind.dir : 0)

/** 起一阵风。同时只有一阵，新的顶掉旧的。sudden 是不预告，直接吹起来 */
export function raiseGust(w: World, dir: Facing, blow = GUST_BLOW, sudden = false) {
  w.wind = { dir, age: sudden ? GUST_WARN : 0, blow }
  w.gusts = [...w.gusts, dir].slice(-2)
  w.emit({ type: 'gust', dir, first: !w.told.has('gust'), sudden })
  w.told.add('gust')
}

/** 方向随机，但不会连着三次都往一边吹 */
function pickDir(w: World): Facing {
  const [a, b] = w.gusts
  const dir: Facing = w.random() < 0.5 ? -1 : 1
  return a === dir && b === dir ? (-dir as Facing) : dir
}

export function stepWind(w: World) {
  const { run, section, wind } = w
  // 只在开打以后刮。无底洞里还没落地、正在挑机缘的时候不算
  if (section?.gust && run?.phase === 'fight' && run.timer === 0 && (!w.dive || w.dive.phase === 'fight') && ++w.gustClock >= (w.boss?.kind === 'kite' && w.boss.rage ? Math.min(section.gust, KITE_GUST) : section.gust)) {
    w.gustClock = 0
    raiseGust(w, pickDir(w))
  } else if (wind) {
    if (++wind.age === GUST_WARN + 1) w.emit({ type: 'gustBlow', dir: wind.dir })
    if (wind.age > GUST_WARN + wind.blow) w.wind = null
  }
  // 落了地，下一回浮空才能再借风
  for (const e of w.enemies) if (e.grounded) Object.assign(e, { lent: false, gusted: 0 })
  // 风囊套装：石猴自己带的风，不用等阵风
  for (const e of [...w.enemies]) if (e.gusted !== 0 && isAdrift(e) && !e.lent) lend(w, e, e.gusted)
  const dir = blowing(w)
  if (!dir) return
  blowHero(w, dir)
  for (const e of w.enemies) blowFoe(w, e, dir)
  for (const s of w.shots) if (!s.wave && !s.reflected) s.vx += DRIFT.shot * dir
  for (const e of [...w.enemies]) if (isAdrift(e) && !e.lent) lend(w, e, dir)
}

function blowHero(w: World, dir: Facing) {
  if (!w.player.grounded) pushHero(w, DRIFT.hero * dir)
}

/** 风把石猴往一边推。闪身、筋斗云这些自己稳得住，变了身就看那只妖怪有多重 */
export function pushHero(w: World, push: number) {
  const p = w.player
  if (p.dodge > 0 || p.hitstop > 0 || (p.move && rooted.has(p.move))) return
  p.x = clamp(p.x + push / (w.form ? enemyDefs[w.form.kind].weight : 1), w.minX, w.maxX)
}

/** 慢慢飘下来的东西会落在哪：正在刮的、已经预告了的风都算进去。画影子用 */
export function driftTo(w: World, s: Shot): number {
  const n = w.wind
  let { x, vx } = s
  for (let i = 1, left = (GROUND_Y - 4 - s.y) / s.vy; i <= left; i++) {
    x += vx
    if (n && n.age + i > GUST_WARN && n.age + i <= GUST_WARN + n.blow) vx += DRIFT.shot * n.dir
  }
  return x
}

/** 被打飞在半空。定住的不算，正被赶月砸下来的也不算 */
export const isAdrift = (e: Enemy) => !e.grounded && e.state === 'stun' && e.bound === 0 && !e.plunge

function blowFoe(w: World, e: Enemy, dir: Facing) {
  const { boss, hover, weight } = enemyDefs[e.kind]
  if (boss || e.grounded || isDead(e) || isFlat(e) || e.bound > 0 || e.tug > 0 || e.plunge || e.hitstop > 0 || steersItself(e)) return
  const push = (hover && e.state === 'idle' ? DRIFT.hover : DRIFT.flung) / weight
  e.x = clamp(e.x + push * dir, w.minX, w.maxX)
}

/** 被半空飞来的妖怪撞上：算石猴打的，受伤并且掀起来，Boss 只掉血 */
export function bowl(w: World, e: Enemy, dir: Facing, body: Rect, heft = 1) {
  const lift = enemyDefs[e.kind].boss ? {} : { hitstop: 6, knockX: 4, knockY: -9, airKnockX: 4, airKnockY: -7 }
  w.emit({ type: 'bowled', x: e.x, y: e.y - 40, dir })
  // 按重招算，蓑衣鹭架不住
  applyHit(w, e, { ...bump(w, heft), ...lift }, dir, 'air3', body, true)
}

/** 体力翻了几倍的关里，写死的伤害要跟着补一截，不然跟挠痒一样 */
const bump = (w: World, heft: number) => ({
  damage: LEND_DAMAGE * heft * Math.sqrt(w.stage.power?.hp ?? 1), hitstop: 3, hitstun: 44, knockX: 0, knockY: 0, airKnockX: 0, airKnockY: 0, shake: 5,
})

/** 借风：半空的妖怪撞上还站着、悬着的同伙，两边都受伤，被撞的也掀起来。每次浮空只撞一回 */
function lend(w: World, e: Enemy, dir: Facing) {
  const body = hurtbox(e)
  const other = w.enemies.find((o) => o !== e && !untouchable(o) && !o.dying && (o.state === 'idle' || (o.state === 'stun' && o.grounded)) && overlaps(body, hurtbox(o)))
  if (!other) return
  e.lent = true
  w.emit({ type: 'lend', x: (e.x + other.x) / 2, y: (e.y + other.y) / 2 - 40, dir })
  // 飞过来的越重，撞得越疼
  const heft = Math.max(1, enemyDefs[e.kind].weight)
  bowl(w, other, dir, body, heft)
  if (e.dying) return
  // 撞完接着漂，不会停下
  const { vx, vy } = e
  applyHit(w, e, bump(w, heft), dir, 'air3', body, true)
  if (!e.dying) Object.assign(e, { vx, vy })
}

// ---------- 上升气流 ----------

/** 这一点在哪一股气流里 */
export const ventAt = (w: World, x: number, y: number) => w.stage.vents?.find((v) => Math.abs(x - v.x) <= v.w / 2 && y > -VENT_HEIGHT)

/** 进到气流里，二段跳和振翅就补回来；头一次走近时提点一句 */
export function stepVents(w: World) {
  if (!w.stage.vents?.length) return
  const p = w.player
  const inside = !!ventAt(w, p.x, p.y)
  if (inside && !w.lofted) {
    p.airJumpsLeft = Math.max(p.airJumpsLeft, w.airJumps)
    if (w.form) w.form.flaps = formDefs[w.form.kind].flaps
  }
  w.lofted = inside
  if (w.told.has('vent') || !p.grounded || !w.stage.vents.some((v) => Math.abs(v.x - p.x) < VENT_NEAR)) return
  w.told.add('vent')
  w.emit({ type: 'ventNear', x: p.x })
}

/** 在气流里按住跳就乘着风往上，松手照常下落。返回这一帧是不是风在托着 */
export function ride(w: World, input: InputFrame): boolean {
  const p = w.player
  if (!input.held.has('jump') || p.move === 'slam' || !ventAt(w, p.x, p.y)) return false
  if (w.frame - w.rideFrame > 30) w.emit({ type: 'ride', x: p.x, y: p.y })
  w.rideFrame = w.frame
  // 起跳那一下比风还快，先由着它
  if (p.vy < -VENT_RISE) return false
  p.vy = approach(p.vy, -VENT_RISE, VENT_CATCH)
  p.y += p.vy
  // 松手时和松开跳跃键一样，收得住
  p.jumpRising = true
  return true
}

/** 被打飞的妖怪在气流里落得慢，正好接着打。被赶月砸下来的照样往下掉 */
export const sinkCap = (w: World, e: Enemy) => (e.state === 'stun' && !e.plunge && !enemyDefs[e.kind].boss && ventAt(w, e.x, e.y) ? VENT_SINK : Infinity)
