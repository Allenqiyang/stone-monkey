import { attacks } from './attacks'
import { spawnEnemy, type Enemy } from './enemies'
import { isSolid } from './forms'
import { strike } from './foe-attacks'
import { clamp, overlaps, placeBox, type Rect } from './geometry'
import { GLIDE_BACK, GLIDE_HIGH, GLIDE_LOCK, glideAt, launchGlide } from './kite'
import { endMove, hurtPlayer, sap } from './player'
import { gainSand } from './rewards'
import type { Course, Section } from './stage'
import { GROUND_Y, type Chase, type Flock } from './state'
import type { World } from './world'
import { GUST_WARN } from './wind'

/**
 * 追风脊：不打架，一口气跑到头。断线鸢在前头领路，身后一堵黑风压过来，整段刮着顺风。
 * 竹篱要跳，散鸢不能跳，两样交替着来。摆在哪写在 stage.ts 的 chase 里
 */

/** 黑风先等多久，再每帧推多远。一路跑到头，比黑风快不到三秒：绊两三跤还来得及，光走一定被追上 */
export const FRONT_WAIT = 70
export const FRONT_SPEED = 6.4
/** 陷在里面：每隔多少帧掉多少（照样乘关卡的倍率），被推着每帧往前挪多少，最深落在前沿后面多远 */
export const ENGULF = { every: 30, damage: 4, push: 3, deep: 150 }
/** 跑到离右边多近算到头 */
export const GOAL = 120

/** 竹篱多高、半宽多少，撞上了停多少帧 */
export const FENCE = { high: 56, half: 12, trip: 30 }
/** 照一路跑来算，散鸢隔多远放出来、每帧飞多远；最低和最高的离地多少、前后各占多宽 */
const RUN = 7.3
const FLOCK_AHEAD = 620
export const FLOCK = { speed: 4, low: 98, high: 162, half: 56, damage: 6 }
/** 三只各在哪，画面也用它。最低的一只正好从头顶擦过去 */
export const FLOCK_SPOTS = [{ x: -44, y: -118 }, { x: 4, y: -148 }, { x: 46, y: -112 }]
/** 一串风铃能换多少灵砂，离多近算碰到 */
export const BELL_SAND = 3
const BELL_REACH = { x: 40, y: 52 }

/** 断线鸢平时飞在前头多远、多高；回头俯冲的前摇 */
const LEAD = { ahead: 270, high: 196 }
const SWOOP_WINDUP = 40
/** 逆着风冲到最低点要多少帧；从起手到那时候，人一共跑出去多远 */
const SWOOP_DOWN = 31
const SWOOP_AHEAD = (SWOOP_WINDUP + SWOOP_DOWN) * RUN
/** 跑完之后，黑风和断线鸢各自退场要多久 */
export const CHASE_FADE = 96

export function startChase(w: World, section: Section, course: Course) {
  const lead = spawnEnemy(w.nextId++, { kind: 'kite', x: section.left + 100 + LEAD.ahead, y: -LEAD.high })
  lead.kite!.lead = true
  lead.facing = 1
  w.enemies.push(lead)
  w.chase = {
    age: 0, front: section.left - 20, caught: 0, over: 0,
    fences: course.fences.map((x) => ({ x, broken: 0 })), flocks: [], sent: 0, swooped: 0,
    bells: course.bells.map((n, i) => ({ ...n, taken: w.run!.bells.includes(i) ? 1 : 0 })),
    lead,
  }
  // 整段都是顺风，不预告
  w.wind = { dir: 1, age: GUST_WARN, blow: Infinity }
  w.emit({ type: 'chaseStart', x: section.left })
}

/** 返回是不是跑到头了 */
export function stepChase(w: World, n: Chase, section: Section): boolean {
  const p = w.player
  const course = section.chase!
  n.age++
  stepLead(w, n, course)
  stepFences(w, n)
  stepFlocks(w, n, course)
  stepBells(w, n)
  if (n.age > FRONT_WAIT) n.front = Math.min(section.right, n.front + FRONT_SPEED)
  if (p.dead > 0) return false
  engulf(w, n)
  if (p.x < section.right - GOAL) return false
  n.over = 1
  // 风还要再吹一小会儿才停
  if (w.wind) w.wind.blow = w.wind.age - GUST_WARN + 40
  w.emit({ type: 'chaseOver', x: p.x })
  return true
}

/** 跑出来之后：黑风散掉，断线鸢越飞越远 */
export function endChase(w: World, n: Chase) {
  n.over++
  n.age++
  const { lead } = n
  lead.act = null
  lead.facing = 1
  lead.x += Math.min(16, 7 + n.over * 0.16)
  lead.y -= Math.min(5, n.over * 0.1)
  if (n.over < CHASE_FADE) return
  w.enemies = w.enemies.filter((e) => e !== lead)
  w.chase = null
}

/** 陷在黑风里：被推着往前走，隔一会儿掉一截体力。不会打断动作，挤出来还能接着跑 */
function engulf(w: World, n: Chase) {
  const p = w.player
  if (p.x >= n.front) {
    n.caught = 0
    return
  }
  if (n.caught++ === 0) w.emit({ type: 'engulfed', x: p.x })
  p.x = clamp(Math.max(p.x + ENGULF.push, n.front - ENGULF.deep), w.minX, w.maxX)
  if (n.caught % ENGULF.every === 0) sap(w, ENGULF.damage)
}

export const fenceBox = (x: number): Rect => ({ x: x - FENCE.half, y: GROUND_Y - FENCE.high, w: FENCE.half * 2, h: FENCE.high })

/** 竹篱：跳过去，或者一棍打散。跑着撞上去绊一跤，不掉血 */
function stepFences(w: World, n: Chase) {
  const p = w.player
  const staff = w.playerHitbox
  for (const f of n.fences) {
    if (f.broken > 0) {
      f.broken++
      continue
    }
    const box = fenceBox(f.x)
    const smashed = !!staff && overlaps(staff, box)
    if (!smashed && !overlaps(w.playerHurtbox, box)) continue
    if (p.dead > 0) continue
    f.broken = 1
    w.emit({ type: 'fenceBreak', x: f.x, dir: p.facing })
    // 正闪着、冲着，或者变成了石头身子，直接撞穿
    if (smashed || p.dodge > 0 || isSolid(w.form) || p.move === 'cloud' || p.move === 'thrust' || p.hurt > 0) continue
    endMove(w)
    p.hurt = FENCE.trip
    p.vx = 0
    w.emit({ type: 'trip', x: p.x })
  }
}

export const flockBox = (f: Flock): Rect => ({ x: f.x - FLOCK.half, y: GROUND_Y - FLOCK.high, w: FLOCK.half * 2, h: FLOCK.high - FLOCK.low })

/** 散鸢：迎面贴着头顶飞过来，从底下跑过去就没事，跳起来正好撞上。棍子也能打散 */
function stepFlocks(w: World, n: Chase, course: Course) {
  const p = w.player
  const next = course.flocks[n.sent]
  if (next !== undefined && p.x >= next - FLOCK_AHEAD) {
    n.sent++
    const x = next + (FLOCK_AHEAD / RUN) * FLOCK.speed
    n.flocks.push({ x, struck: 0 })
    w.emit({ type: 'flock', x })
  }
  const staff = w.playerHitbox
  for (const f of n.flocks) {
    f.x -= FLOCK.speed
    if (f.struck > 0) {
      f.struck++
      continue
    }
    const box = flockBox(f)
    const batted = !!staff && overlaps(staff, box)
    if (!batted) {
      if (!overlaps(w.playerHurtbox, box)) continue
      const result = hurtPlayer(w, { damage: FLOCK.damage, stun: 16, knockX: 2, knockY: -2 }, -1)
      if (result === 'immune') continue
    }
    f.struck = 1
    w.emit({ type: 'flockHit', x: f.x, y: GROUND_Y - (FLOCK.low + FLOCK.high) / 2 })
  }
  n.flocks = n.flocks.filter((f) => f.x > p.x - 700 && f.struck < 60)
}

/** 风铃：碰一下响一声，掉几粒灵砂。重来时拿过的不再给 */
function stepBells(w: World, n: Chase) {
  const p = w.player
  n.bells.forEach((b, i) => {
    if (b.taken > 0) {
      b.taken++
      return
    }
    if (p.dead > 0 || Math.abs(p.x - b.x) > BELL_REACH.x || Math.abs(p.y - 40 + b.y) > BELL_REACH.y) return
    b.taken = 1
    w.run!.bells.push(i)
    gainSand(w, Math.round(BELL_SAND * w.greed), b.x, GROUND_Y - b.y)
    w.emit({ type: 'windBell', x: b.x, y: GROUND_Y - b.y, left: n.bells.filter((o) => o.taken === 0).length })
  })
}

// ---------- 在前头领路的断线鸢 ----------

function stepLead(w: World, n: Chase, course: Course) {
  const e = n.lead
  const at = course.swoops[n.swooped]
  if (!e.act && at !== undefined && w.player.x >= at - SWOOP_AHEAD) {
    n.swooped++
    Object.assign(e, { act: 'glide', actFrame: 0, windup: SWOOP_WINDUP, facing: -1, struck: false, span: null })
    w.emit({ type: 'windup', enemy: e.id, attack: 'glide', x: at, y: -GLIDE_HIGH })
  }
  if (e.act) swoop(w, e)
  else cruise(w, e, n.age)
}

function cruise(w: World, e: Enemy, age: number) {
  e.facing = 1
  const x = w.player.x + LEAD.ahead + Math.sin(age * 0.021) * 34
  const y = -LEAD.high + Math.sin(age * 0.047) * 18
  e.x += clamp((x - e.x) * 0.12, -9, 15)
  e.y += clamp((y - e.y) * 0.08, -7, 7)
}

/** 回头俯冲：和它平时那一招一样，盯着脚下，最后一小段锁死。人在跑，所以瞄的是冲到最低点时人会跑到的地方 */
function swoop(w: World, e: Enemy) {
  if (e.actFrame < e.windup) {
    const left = e.windup - e.actFrame
    if (left >= GLIDE_LOCK) e.aimX = w.player.x + Math.max(0, w.player.vx) * (left + SWOOP_DOWN)
    const from = e.aimX + GLIDE_BACK
    const k = Math.min(1, 2.6 / left)
    e.x += (from - e.x) * k
    e.y += (-GLIDE_HIGH - e.y) * k
    e.arc = { from: e.x, to: e.aimX - GLIDE_BACK, top: e.y, low: -20 }
    if (++e.actFrame < e.windup) return
    launchGlide(w, e)
    w.emit({ type: 'foeSwing', enemy: e.id, attack: 'glide', x: e.x, y: e.y, dir: e.facing })
    return
  }
  const t = ++e.actFrame - e.windup
  Object.assign(e, glideAt(e, Math.min(1, t / e.span!.active)))
  strike(w, e, placeBox(attacks.glide.box, e.x, e.y, e.facing), attacks.glide)
  if (t < e.span!.active) return
  Object.assign(e, { act: null, actFrame: 0, arc: null, span: null, hitstop: 0 })
}
