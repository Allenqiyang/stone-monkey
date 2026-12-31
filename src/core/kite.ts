import { daze, hasten, interrupt } from './ai'
import { attacks, type AttackId } from './attacks'
import { enemyDefs, type Enemy } from './enemies'
import { strike } from './foe-attacks'
import { approach, clamp, overlaps, placeBox, type Facing, type Rect } from './geometry'
import { dropDew } from './rewards'
import { aimSoar, heave } from './soar'
import { GROUND_Y, isDead, type Spool } from './state'
import { blowing } from './wind'
import type { World } from './world'

/**
 * 断线鸢：悬在天上的龙头蜈蚣鸢。身子只画出来，不挡棍子也不伤人，穿拱的时候除外。
 * 每出两招必甩一次线，线轴卡在地上时打中它，就能把整只风筝拽下来。冲天和飞走另外写在 soar.ts
 */

export interface Point {
  x: number
  y: number
}

// ---------- 甩线 ----------

/** 发怒前后，两次甩线之间各出几招；线轴各卡住多久 */
const LASH_EVERY = [2, 3]
export const STUCK_FRAMES = [150, 110]
/** 线轴落在玩家身后多远。身后不够宽就换一边甩，不然缩在墙角等着就行了 */
export const LASH_FAR = 420
const LASH_ROOM = 240
/** 甩线时龙头离玩家多远，线轴至少从玩家身前多远扫过来 */
const LASH_GAP = 200
const LASH_NEAR = 130
/** 线轴扫过来有多宽多高，卡住时棍子要够到多大一块 */
export const SWEEP = { w: 60, h: 40 }
export const SPOOL_SIZE = 44
/** 拽下来晕多久，摔在离线轴多远的地方，往下掉得多快 */
export const PULL_DAZE = 220
const PULL_NEAR = 120
const FALL_GRAVITY = 0.8
const FALL_MOST = 17

// ---------- 俯冲 ----------

/** 退到多远、拉到多高再冲，最低点锁死的提前量 */
export const GLIDE_BACK = 320
export const GLIDE_HIGH = 170
export const GLIDE_LOCK = 14
/** 每帧冲多远，顺风逆风各快慢多少；最低时离地多高 */
export const GLIDE_SPEED = 13
const GLIDE_TAILWIND = 1.25
const GLIDE_HEADWIND = 0.8
const GLIDE_LOW = 20
/** 弯弧从最低点往两边各跨多宽，当中多宽一段是平的 */
export const GLIDE_SPAN = 210
const GLIDE_FLAT = 84
/** 过了最低点再飞多远；发怒后掉头再冲一趟，前摇多长、身后至少要多宽 */
const GLIDE_PAST = 280
const GLIDE_AGAIN = 24
const GLIDE_TURN = 200

// ---------- 抖节 ----------

/** 抖几片圆纸鸢，间隔多宽，从多高往下飘、飘多久，前后隔几帧 */
export const DISCS = 5
export const DISC_GAP = 130
const DISC_HIGH = 236
export const DISC_FALL = 70
const DISC_EVERY = 5
/** 抖的时候龙头越过玩家多远，正好让身子横在玩家头顶 */
const RATTLE_PAST = 190
const RATTLE_HIGH = 170

// ---------- 穿拱 ----------

/** 两个低谷之间多宽、拱多高、低谷离地多高，锁定的提前量 */
export const ARCH_GAP = 280
export const ARCH_HIGH = 180
const ARCH_LOW = 34
export const WEAVE_LOCK = 20
/** 每帧钻多远 */
const WEAVE_SPEED = 17.5
/** 身子有几节、穿拱时每节隔多远；龙头和每一节伤人的半宽 */
export const DISCS_ON_BODY = 12
export const WEAVE_JOINT = 44
const NECK = 52
const HEAD_HALF = 26
export const DISC_HALF = 18
/** 钻完之后掉头往回飞多远，要够身子跟着走完最后一个低谷 */
const TURN_BACK = 400
/** 路线每隔多远记一个点 */
const PATH_STEP = 6

// ---------- 脾气 ----------

/** 飘回原来的高度没有。刚醒过来、刚冲完，要先飘回去 */
const aloft = (e: Enemy) => e.y < -enemyDefs.kite.hover! * 0.8

/** 甩线没人接，抽回线轴之后立刻俯冲 */
export const vexed = (e: Enemy): AttackId | null => (e.kite!.vexed && aloft(e) ? 'glide' : null)

/** 歇够了出哪一招：该甩线就甩线，其余的不和上一次重样 */
export function nextMove(w: World, e: Enemy): AttackId | null {
  if (!aloft(e)) return null
  const { since, last } = e.kite!
  if (since >= LASH_EVERY[+e.rage]) return 'lash'
  // 岭上露一面的那一只还不会穿拱
  const rest = (['glide', 'rattle', 'weave'] as const).filter((id) => id !== last && !(e.flees && id === 'weave'))
  return rest[Math.min(rest.length - 1, Math.floor(w.random() * rest.length))]
}

/** 记下出了什么招。甩线要等线轴真的甩出去才算数，半路被打断的不算 */
export function noteMove(e: Enemy, id: AttackId) {
  const k = e.kite!
  k.path = null
  k.spent = k.again = false
  if (id !== 'lash') k.since++
  if (id === 'glide') k.vexed = false
  if (id !== 'summon' && id !== 'soar') k.last = id
}

/** 从玩家的哪一边过来：默认就近，那一边不够宽就换 */
function comeFrom(w: World, e: Enemy, need: number): Facing {
  const near: Facing = e.x < w.player.x ? -1 : 1
  const room = (side: number) => (side < 0 ? w.player.x - w.minX : w.maxX - w.player.x)
  return room(near) >= need || room(near) >= room(-near) ? near : (-near as Facing)
}

/** 前摇里赶到某个位置，越到后面越准，最后一帧正好到 */
export function flyTo(w: World, e: Enemy, x: number, y: number, left: number, most = 20) {
  const k = Math.min(1, 2.6 / (left + 1))
  e.grounded = false
  e.vx = e.vy = 0
  e.x = clamp(e.x + clamp((x - e.x) * k, -most, most), w.minX, w.maxX)
  e.y += clamp((y - e.y) * k, -most, most)
}

/** 前摇里的走位。f 为 0 是起手的一瞬，先定下从哪边来 */
export function aim(w: World, e: Enemy, f: number) {
  const id = e.act
  const left = e.windup - f
  if (id === 'glide') aimGlide(w, e, f, left)
  else if (id === 'rattle') aimRattle(w, e, f, left)
  else if (id === 'weave') aimWeave(w, e, f, left)
  else if (id === 'lash') aimLash(w, e, f, left)
  else if (id === 'soar') aimSoar(w, e, f, left)
}

// ---------- 俯冲 ----------

/** 弯弧上走到 k 成的地方：平着飞过来，到玩家跟前才猛地一沉。画面也用它 */
export function glideAt(e: Enemy, k: number): Point {
  const { from, to, top, low } = e.arc!
  const x = from + (to - from) * k
  const s = clamp((Math.abs(x - e.aimX) - GLIDE_FLAT) / (GLIDE_SPAN - GLIDE_FLAT), 0, 1)
  return { x, y: low + (top - low) * s * s * (3 - 2 * s) }
}

/** 先退开、拉高，最低点盯着玩家脚下，最后一小段锁死 */
function aimGlide(w: World, e: Enemy, f: number, left: number) {
  const p = w.player
  if (f === 0) e.facing = -comeFrom(w, e, GLIDE_BACK) as Facing
  const locked = left < GLIDE_LOCK && !!e.arc
  if (!locked) e.aimX = p.x
  if (f > 0) flyTo(w, e, e.aimX - e.facing * GLIDE_BACK, -GLIDE_HIGH, left)
  const low = locked ? e.arc!.low : w.floorBelow(p.x, p.y) - GLIDE_LOW
  e.arc = { from: f === 0 ? clamp(e.aimX - e.facing * GLIDE_BACK, w.minX, w.maxX) : e.x, to: clamp(e.aimX + e.facing * GLIDE_PAST, w.minX, w.maxX), top: f === 0 ? -GLIDE_HIGH : e.y, low }
}

/** 冲出去的一瞬看风向：顺风快，逆风慢 */
export function launchGlide(w: World, e: Enemy) {
  const wind = blowing(w)
  const speed = GLIDE_SPEED * (wind === 0 ? 1 : wind === e.facing ? GLIDE_TAILWIND : GLIDE_HEADWIND)
  e.span = { active: Math.max(1, Math.round(Math.abs(e.arc!.to - e.arc!.from) / speed)), recovery: attacks.glide.recovery }
}

export function glide(w: World, e: Enemy, t: number) {
  Object.assign(e, glideAt(e, t / e.span!.active))
  strike(w, e, placeBox(attacks.glide.box, e.x, e.y, e.facing), attacks.glide)
  // 撞上人的那一下，可能被反震得跌破关口，已经改冲天了
  if (e.act !== 'glide') return
  // 发怒后冲过了头，掉过头来再冲一趟
  if (t < e.span!.active || !e.rage || e.kite!.again) return
  e.kite!.again = true
  e.struck = false
  e.actFrame = 0
  // 赶得再急，锁死之后留给人跳开的时间也不缩短
  e.windup = Math.max(GLIDE_LOCK + 4, hasten(w, e, GLIDE_AGAIN))
  e.facing = -comeFrom(w, e, GLIDE_TURN) as Facing
  e.arc = null
  aimGlide(w, e, 1, e.windup - 1)
  w.emit({ type: 'windup', enemy: e.id, attack: 'glide', x: e.x, y: e.y })
}

// ---------- 抖节 ----------

function aimRattle(w: World, e: Enemy, f: number, left: number) {
  e.aimX = w.player.x
  if (f === 0) {
    e.facing = e.x < w.player.x ? 1 : -1
    if (e.aimX + e.facing * RATTLE_PAST < w.minX || e.aimX + e.facing * RATTLE_PAST > w.maxX) e.facing = -e.facing as Facing
    return
  }
  flyTo(w, e, e.aimX + e.facing * RATTLE_PAST, -RATTLE_HIGH, left)
}

/** 五片圆纸鸢从身子上一节节抖下来，当中一片在玩家头顶。能打回去 */
export function rattle(w: World, e: Enemy, t: number) {
  const i = (t - 1) / DISC_EVERY
  if (!Number.isInteger(i) || i >= DISCS) return
  shed(w, e, e.aimX + e.facing * (i - (DISCS - 1) / 2) * DISC_GAP, DISC_HIGH)
}

/** 从 high 那么高的地方抖下一片 */
function shed(w: World, e: Enemy, x: number, high: number) {
  if (x < w.minX || x > w.maxX) return
  w.shots.push({
    id: w.nextId++, owner: e.id, act: 'rattle', x, y: GROUND_Y - high, vx: 0, vy: DISC_HIGH / DISC_FALL, lob: false, wave: false, reflected: false, power: 1, age: 0,
  })
  w.emit({ type: 'shed', x, y: GROUND_Y - high })
}

// ---------- 穿拱 ----------

/** 路线：一排三个低谷的拱，当中那个在玩家脚下。钻完最后一个，掉头从拱顶上飞回来，好让身子跟着走完 */
function archPath(w: World, aimX: number, dir: Facing): Point[] {
  const raw: Point[] = []
  for (let dx = -ARCH_GAP * 1.5; dx <= ARCH_GAP * 1.5; dx += 4) {
    const x = aimX + dir * dx
    if (x >= w.minX && x <= w.maxX) raw.push({ x, y: GROUND_Y - ARCH_LOW - ARCH_HIGH * Math.abs(Math.sin((Math.PI * dx) / ARCH_GAP)) })
  }
  const a = raw[raw.length - 1]
  const [b, c, d] = [{ x: a.x + dir * 90, y: a.y - 40 }, { x: a.x + dir * 60, y: -285 }, { x: a.x - dir * TURN_BACK, y: -240 }]
  for (let i = 1; i <= 60; i++) {
    const [k, m] = [i / 60, 1 - i / 60]
    const mix = (key: 'x' | 'y') => m ** 3 * a[key] + 3 * m * m * k * b[key] + 3 * m * k * k * c[key] + k ** 3 * d[key]
    raw.push({ x: clamp(mix('x'), w.minX, w.maxX), y: mix('y') })
  }
  return evenly(raw)
}

/** 把一串点改成等距的，走多远就取第几个 */
function evenly(raw: Point[]): Point[] {
  const out = [raw[0]]
  let rest = 0
  for (let i = 1; i < raw.length; i++) {
    const [a, b] = [raw[i - 1], raw[i]]
    const long = Math.hypot(b.x - a.x, b.y - a.y)
    let at = PATH_STEP - rest
    for (; at <= long; at += PATH_STEP) out.push({ x: a.x + ((b.x - a.x) * at) / long, y: a.y + ((b.y - a.y) * at) / long })
    rest = long - (at - PATH_STEP)
  }
  return out
}

/** 沿路线走了多远的那一点。还没进场就是 null */
function pathAt(path: Point[], far: number): Point | null {
  if (far < 0) return null
  const i = far / PATH_STEP
  const a = path[Math.min(path.length - 1, Math.floor(i))]
  const b = path[Math.min(path.length - 1, Math.floor(i) + 1)]
  const k = i % 1
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

/** 穿拱时第 i 节身子的正中在哪。没在穿拱、还没钻进来的是 null。画面也用它 */
export function jointAt(e: Enemy, i: number): Point | null {
  const path = e.kite?.path
  const t = e.actFrame - e.windup
  if (!path || e.act !== 'weave' || t <= 0 || t > e.span!.active) return null
  return pathAt(path, t * WEAVE_SPEED - NECK - i * WEAVE_JOINT)
}

function aimWeave(w: World, e: Enemy, f: number, left: number) {
  const k = e.kite!
  if (f === 0) e.facing = -comeFrom(w, e, ARCH_GAP * 1.5) as Facing
  if (left >= WEAVE_LOCK || !k.path) {
    e.aimX = w.player.x
    k.path = archPath(w, e.aimX, e.facing)
  }
  if (f > 0) flyTo(w, e, k.path[0].x, k.path[0].y + HEAD_MID, left, 24)
}

/** 龙头的正中离脚底多高 */
const HEAD_MID = 48

export function launchWeave(e: Enemy) {
  e.span = { active: Math.ceil((e.kite!.path!.length * PATH_STEP) / WEAVE_SPEED), recovery: attacks.weave.recovery }
}

/** 龙头领着身子沿路线钻过去，碰到哪一节都疼。站在拱洞里就没事 */
export function weave(w: World, e: Enemy, t: number) {
  const path = e.kite!.path!
  const head = pathAt(path, t * WEAVE_SPEED)!
  const from = e.x
  // 发怒后钻到一半，往玩家头上抖下一片：光站在拱洞里躲不掉了，要打回去或者让半步
  if (e.rage && t === Math.round(e.span!.active / 2)) shed(w, e, w.player.x, ARCH_HIGH)
  // 龙头擦着地，不会陷进去
  Object.assign(e, { x: head.x, y: Math.min(GROUND_Y, head.y + HEAD_MID) })
  if (Math.abs(e.x - from) > 2) {
    const dir: Facing = e.x > from ? 1 : -1
    // 擦过低谷的一瞬扬起一蓬土
    for (const n of [-1, 0, 1]) {
      const low = e.aimX + n * ARCH_GAP
      if ((from - low) * (e.x - low) <= 0 && head.y > -ARCH_LOW * 2.4 && low > w.minX && low < w.maxX) w.emit({ type: 'scrape', x: low, dir })
    }
    e.facing = dir
  }
  const box = (at: Point, half: number): Rect => ({ x: at.x - half, y: at.y - half, w: half * 2, h: half * 2 })
  if (strike(w, e, box(head, HEAD_HALF), attacks.weave, head.x)) return
  for (let i = 0; i < DISCS_ON_BODY; i++) {
    const at = jointAt(e, i)
    if (at && strike(w, e, box(at, DISC_HALF), attacks.weave, at.x)) return
  }
}

// ---------- 甩线 ----------

export const spoolBox = (n: Spool): Rect => ({ x: n.x - SPOOL_SIZE / 2, y: n.y - SPOOL_SIZE, w: SPOOL_SIZE, h: SPOOL_SIZE })

/** 线轴会从哪里扫到哪里。画面用它画预警 */
export function lashSpan(w: World, e: Enemy) {
  const p = w.player
  const near = p.x - e.facing * LASH_NEAR
  return {
    from: clamp(e.facing > 0 ? Math.min(e.x, near) : Math.max(e.x, near), w.minX, w.maxX),
    to: clamp(p.x + e.facing * LASH_FAR, w.minX + 20, w.maxX - 20),
  }
}

function aimLash(w: World, e: Enemy, f: number, left: number) {
  const p = w.player
  if (f === 0) {
    const toward: Facing = p.x >= e.x ? 1 : -1
    const room = toward > 0 ? w.maxX - p.x : p.x - w.minX
    e.facing = room >= LASH_ROOM ? toward : (-toward as Facing)
    return
  }
  flyTo(w, e, p.x - e.facing * LASH_GAP, -enemyDefs.kite.hover!, left)
}

/** 出手：线轴落地，贴着地皮往前扫 */
export function castLash(w: World, e: Enemy) {
  const { from, to } = lashSpan(w, e)
  e.span = { active: attacks.lash.active, recovery: STUCK_FRAMES[+e.rage] }
  w.spool = { owner: e.id, x: from, y: GROUND_Y, dir: e.facing, from, to, phase: 'out', age: 0, rest: 0, sway: 0 }
  w.hint('spool')
}

export function lash(w: World, e: Enemy, t: number) {
  const n = w.spool
  if (!n) return
  const { active } = attacks.lash
  n.x = n.from + (n.to - n.from) * (t / active)
  strike(w, e, { x: n.x - SWEEP.w / 2, y: n.y - SWEEP.h, w: SWEEP.w, h: SWEEP.h }, attacks.lash, n.x - e.facing * 40)
  if (t < active || e.act !== 'lash') return
  // 卡在地里了，这才算甩过一次
  Object.assign(n, { phase: 'stuck', age: 0 })
  e.kite!.since = 0
  w.emit({ type: 'spoolStuck', x: n.x, dir: n.dir })
}

/** 没人去打线轴，它把线抽了回去 */
export function reelIn(w: World, e: Enemy) {
  if (!w.spool) return
  w.emit({ type: 'spoolBack', x: w.spool.x, to: e.x })
  w.spool = null
  e.kite!.vexed = true
}

/** 石猴的一击扫过线轴：卡在地上的，把整只风筝拽下来；拔河的时候，往下拽一把。heft 是这一下顶几下。返回有没有拽着 */
export function pullSpool(w: World, box: Rect, heft = 1): boolean {
  const n = w.spool
  if (!n || (n.phase !== 'stuck' && n.phase !== 'tug') || !overlaps(box, spoolBox(n))) return false
  if (n.phase === 'tug') return heave(w, n, heft)
  const e = w.enemies.find((o) => o.id === n.owner && !isDead(o) && !o.dying)
  if (!e) return false
  Object.assign(n, { phase: 'caught', age: 0 })
  e.poise = enemyDefs[e.kind].poise
  interrupt(e, 36)
  daze(w, e, PULL_DAZE)
  // 顺着线一头栽过来，正好摔在跟前
  const to = clamp(n.x - n.dir * PULL_NEAR, w.minX, w.maxX)
  const frames = Math.sqrt((2 * Math.max(1, -e.y)) / FALL_GRAVITY)
  Object.assign(e, { vx: (to - e.x) / frames, vy: 0, grounded: false })
  // 和打空韧性一样，灵力从这里来
  if (w.run) dropDew(w, to, -90)
  w.emit({ type: 'caught', x: n.x, y: n.y - SPOOL_SIZE / 2, dir: n.dir, to })
  return true
}

/** 棍子打中线轴：顿一顿，也算打中了 */
export function yank(w: World) {
  const box = w.playerHitbox
  const p = w.player
  if (!box || !pullSpool(w, box)) return
  p.hasHit = true
  p.hitstop = Math.max(p.hitstop, w.spool?.phase === 'tug' ? 4 : 10)
  // 在半空打中，和打中妖怪一样能多浮一会儿
  const { selfLift } = w.moves[p.move!]
  if (p.grounded || !selfLift) return
  p.vy = -selfLift
  p.jumpRising = false
}

/** 它被打断、倒下了，线轴也就没了；拽住之后，线一直绷到它醒来 */
export function stepSpool(w: World) {
  const n = w.spool
  if (!n) return
  n.age++
  const e = w.enemies.find((o) => o.id === n.owner && !isDead(o) && !o.dying)
  if (!e || (n.phase === 'caught' ? e.dizzy <= 0 : e.act !== (n.phase === 'tug' ? 'soar' : 'lash'))) w.spool = null
}

// ---------- 摔下来 ----------

/** 晕着的时候一头栽到地上，躺着不动，不会飘回去 */
export function crashDown(w: World, e: Enemy) {
  e.walk = 0
  if (e.grounded) return
  e.vy = Math.min(e.vy + FALL_GRAVITY, FALL_MOST)
  e.x = clamp(e.x + e.vx, w.minX, w.maxX)
  e.y = approach(e.y, GROUND_Y, Math.max(0, e.vy))
  if (e.y < GROUND_Y) return
  Object.assign(e, { grounded: true, vx: 0, vy: 0 })
  w.emit({ type: 'felled', x: e.x })
}
