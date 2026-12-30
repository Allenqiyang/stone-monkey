import { begin, daze, interrupt } from './ai'
import { attacks, SHUT_DAZE, SHUT_FAR, SHUT_GAP, SHUT_NEAR, SHUT_POST, SHUT_SPEED } from './attacks'
import { enemyDefs, type Enemy } from './enemies'
import { clamp, overlaps, placeBox, type Facing } from './geometry'
import { hurtPlayer } from './player'
import type { World } from './world'

/** 倒下后轮廓留多久，补回来有几成体力 */
export const OUTLINE_FRAMES = 420
export const MEND_HP = 0.45
/** 补画时站在轮廓旁边多远。站得太近，描出来的线会和自己叠在一起 */
const MEND_GAP = 64
/** 另一扇还要歇这么久以内，就值得等它一起关门；只差这么一点的，不等了直接上 */
const PATIENCE = 80
const HASTE = 40
/** 另一扇倒下后，剩下这扇至少愣多久才过去补 */
const MEND_WAIT = 40

/** 还站得起来的那一扇：没成轮廓，也没倒下 */
const upright = (e: Enemy) => e.state !== 'dead' && e.state !== 'flat' && !e.dying

/** 落单的门神两两配成一对。先登场的是红的，后登场的是绿的 */
export function pairUp(list: Enemy[]) {
  const single = list.filter((e) => e.kind === 'guard' && !e.mate && upright(e))
  for (let i = 0; i + 1 < single.length; i += 2) {
    single[i].mate = single[i + 1].id
    single[i + 1].mate = single[i].id
  }
}

const other = (w: World, e: Enemy) => (e.mate ? w.enemies.find((o) => o.id === e.mate) : undefined)
/** 另一扇。倒下了就当没有 */
export function mateOf(w: World, e: Enemy) {
  const m = other(w, e)
  return m && upright(m) ? m : undefined
}
/** 一对里后登场的那一扇，画成绿的 */
export const isSecond = (e: Enemy) => e.mate > 0 && e.id > e.mate

/** 地上等着自己去补的那一扇 */
export function fallenMate(w: World, e: Enemy) {
  const m = other(w, e)
  return m?.state === 'flat' && !m.mended ? m : undefined
}

/** 去补画要站到哪里：就近的一侧，不出场地 */
export const mendSpot = (w: World, e: Enemy, flat: Enemy) => clamp(flat.x + (e.x >= flat.x ? 1 : -1) * MEND_GAP, w.minX, w.maxX)

/** 这一扇此刻腾得出手来关门 */
const poised = (w: World, e: Enemy) => {
  const gap = w.player.x - e.x
  if (!free(e) || e.cooldown > HASTE || !e.alert || !e.grounded || e.y < 0) return false
  return e.facing === (gap > 0 ? 1 : -1) && Math.abs(gap) >= SHUT_NEAR && Math.abs(gap) <= SHUT_FAR
}

/** 两扇都空着，玩家正好夹在中间，就凑得成关门。有一扇歇够了就行，另一扇快歇够了也跟着上 */
export function pincer(w: World, e: Enemy) {
  const m = mateOf(w, e)
  return !!m && w.player.y >= -90 && (m.x - w.player.x) * (e.x - w.player.x) < 0 && poised(w, e) && poised(w, m)
}

/** 这一扇手里没活，也没晕没倒。正飘在半空的也算 */
export const free = (e: Enemy) => e.state === 'idle' && !e.act && e.dizzy === 0 && e.bound === 0

/** 马上就腾得出手：要么闲着没歇太久，要么倒在地上正要起身 */
const soon = (e: Enemy, wait: number) => (free(e) && e.cooldown <= wait) || (e.state === 'down' && !e.dying)

/** 要一起出手了，剩下的不歇了 */
const hurry = (...list: Enemy[]) => list.forEach((e) => (e.cooldown = Math.min(e.cooldown, 8)))

/** 身子轻得像纸，一飘就是一段。落地后还会滑一点，起步的快慢要把这段也算进去 */
function hop(w: World, e: Enemy, goal: number, vy: number) {
  const { gravity, friction } = w.tuning.enemy
  const far = goal - e.x
  const air = (-vy * 2) / gravity
  const speed = friction * (Math.sqrt(air ** 2 + (2 * Math.abs(far)) / friction) - air)
  Object.assign(e, { vx: Math.sign(far) * speed, vy, grounded: false, facing: goal > w.player.x ? -1 : 1, cooldown: 6, count: e.count + 1 })
  w.emit({ type: 'drift', x: e.x, dir: far > 0 ? 1 : -1 })
}

/**
 * 腾挪到能关门的位置：被人贴着打就往后飘开，两扇挤在一边就从玩家头顶翻到背后。
 * wait 是另一扇最多还要歇多久。没地方去、用不着动时返回 false
 */
export function regroup(w: World, e: Enemy, wait = PATIENCE) {
  const m = mateOf(w, e)
  if (!m || !soon(m, wait) || w.player.y < -90) return false
  const [mine, theirs] = [e.x - w.player.x, m.x - w.player.x]
  const side = mine >= 0 ? 1 : -1
  const apart = mine * theirs < 0
  // 挤在一边时，挨得近的那扇翻过去
  if (apart ? Math.abs(theirs) > SHUT_FAR || Math.abs(mine) >= SHUT_NEAR : Math.abs(mine) > Math.abs(theirs) || Math.abs(mine) > SHUT_FAR) return false
  const goal = w.player.x + (apart ? side : -side) * SHUT_POST
  if (goal < w.minX + 20 || goal > w.maxX - 20) return false
  hop(w, e, goal, apart ? -3.2 : -10)
  hurry(m)
  return true
}

/** 另一扇已经守在玩家的另一边，手头也快空了：值得等一等，凑一次关门 */
export function flanked(w: World, e: Enemy, wait = PATIENCE) {
  const m = mateOf(w, e)
  if (!m || w.player.y < -90 || (m.x - w.player.x) * (e.x - w.player.x) >= 0) return false
  return soon(m, wait) && Math.abs(m.x - w.player.x) <= SHUT_FAR
}

/** 倒地起身：另一扇闲着的话，不等歇够就腾挪到位，趁势关门 */
export function rebound(w: World, e: Enemy) {
  e.cooldown = 30
  if (regroup(w, e, Infinity) || !flanked(w, e, Infinity)) return
  hurry(e, mateOf(w, e)!)
}

/** 一扇起手，另一扇跟着起手，朝正中间冲 */
export function shutTogether(w: World, e: Enemy) {
  const m = mateOf(w, e)
  if (!m) return
  const mid = (e.x + m.x) / 2
  if (m.act !== 'shut') begin(w, m, 'shut')
  e.aimX = m.aimX = mid
}

/** 两扇的步子要对得上：一扇挨打停了一下，另一扇就等它 */
export const outOfStep = (w: World, e: Enemy) => {
  const m = mateOf(w, e)
  return m?.act === 'shut' && m.actFrame < e.actFrame
}

/** 前摇里另一扇被打断，这门就关不成了 */
export const shutBroken = (w: World, e: Enemy) => mateOf(w, e)?.act !== 'shut'

/** 关门：相对冲过来，正好在中间合上。没夹着人，就自己撞个满怀 */
export function shut(w: World, e: Enemy, t: number) {
  const d = attacks.shut
  const m = mateOf(w, e)
  const goal = e.aimX - e.facing * SHUT_GAP
  e.walk = e.facing * clamp(((goal - e.x) * e.facing) / (d.active - t + 1), 0, SHUT_SPEED)
  if (!e.struck && overlaps(placeBox(d.box, e.x, e.y, e.facing), w.playerHurtbox) && hurtPlayer(w, d, w.player.x >= e.x ? 1 : -1) === 'hit') {
    e.struck = true
    e.hitstop = 5
    // 夹着了就算两扇一起得手，不会再撞晕
    if (m?.act === 'shut') Object.assign(m, { struck: true, hitstop: 5 })
  }
  if (t < d.active || e.struck || m?.act !== 'shut' || Math.abs(m.x - e.x) > SHUT_GAP * 3) return
  w.emit({ type: 'doorSlam', x: e.aimX })
  for (const o of [e, m]) {
    interrupt(o, 60)
    daze(w, o, SHUT_DAZE)
    // 严丝合缝地对上，再各自弹开一点
    o.x = clamp(e.aimX - o.facing * SHUT_GAP, w.minX, w.maxX)
    o.vx = -o.facing * 3.4
  }
}

/** 体力归零时，另一扇还在的话先不算倒下，变成地上一圈轮廓等它来补。补过一次的就没有下回了 */
export function fallFlat(w: World, e: Enemy): boolean {
  if (e.kind !== 'guard' || e.state === 'flat' || e.mended) return false
  const m = mateOf(w, e)
  if (!m) return false
  w.emit({ type: 'outline', enemy: e.id, x: e.x, y: e.y, first: !w.told.has('pair') })
  w.told.add('pair')
  interrupt(e, 0)
  Object.assign(e, {
    state: 'flat', outline: OUTLINE_FRAMES, hp: 0, stun: 0, dizzy: 0, bound: 0, burn: 0, snag: 0, tug: 0, juggle: 0, bounced: false, plunge: false,
    vx: 0, vy: 0, y: 0, grounded: true,
  })
  m.cooldown = clamp(m.cooldown, MEND_WAIT, MEND_WAIT * 2)
  return true
}

/** 补画画完最后一笔：倒下的那一扇又站了起来 */
export function mend(w: World, e: Enemy) {
  const m = fallenMate(w, e)
  if (!m) return
  Object.assign(m, { state: 'idle', outline: 0, mended: true, hp: Math.round(m.maxHp * MEND_HP), poise: enemyDefs.guard.poise, calm: 0, safe: 26, cooldown: 50, alert: true, facing: (w.player.x > m.x ? 1 : -1) as Facing })
  w.emit({ type: 'mended', enemy: m.id, x: m.x })
}
