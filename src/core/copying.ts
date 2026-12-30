import { attackPhase, daze, interrupt } from './ai'
import { attacks } from './attacks'
import type { Enemy } from './enemies'
import { strike } from './foe-attacks'
import { clamp, placeBox } from './geometry'
import { CLOUD_SPEED, isActive, THRUST_DRAG, type HeroMove, type MoveDef, type MoveId } from './moves'
import { scour, SLAM_REACH } from './puddles'
import { GROUND_Y, isDead, type PlayerHit } from './state'
import type { World } from './world'

/** 临摹生抄得会的七种招 */
export type CopyId = 'chain' | 'smash' | 'stab' | 'plunge' | 'lift' | 'spin' | 'cloud'
type Moves = Record<MoveId, MoveDef>

interface CopyDef {
  /** 画稿上写的字 */
  glyph: string
  /** 一口气使出来的几招 */
  moves: HeroMove[]
  /** 每一下的伤害，不吃玩家的加成 */
  damage: number
  /** 离玩家多近才出手，以及玩家站到多高就够不着 */
  reach: number
  top: number
  knock?: [x: number, y: number]
}

export const copies: Record<CopyId, CopyDef> = {
  chain: { glyph: '连', moves: ['light1', 'light2', 'light3'], damage: 7, reach: 120, top: -80 },
  smash: { glyph: '砸', moves: ['light5'], damage: 16, reach: 165, top: -140 },
  stab: { glyph: '刺', moves: ['thrust'], damage: 14, reach: 250, top: -70 },
  plunge: { glyph: '坠', moves: ['slam'], damage: 15, reach: 200, top: -200 },
  lift: { glyph: '挑', moves: ['launcher'], damage: 13, reach: 96, top: -130, knock: [2, -10] },
  spin: { glyph: '轮', moves: ['whirl'], damage: 4, reach: 150, top: -80 },
  cloud: { glyph: '云', moves: ['cloud'], damage: 12, reach: 235, top: -75 },
}

/** 玩家的每一招抄下来写成哪个字 */
export const copyOf: Partial<Record<MoveId, CopyId>> = {
  light1: 'chain', light2: 'chain', light3: 'chain', light4: 'chain', air1: 'chain', air2: 'chain', air3: 'chain',
  chase: 'chain', light5: 'smash', cleave: 'smash', thrust: 'stab', slam: 'plunge', launcher: 'lift', whirl: 'spin', cloud: 'cloud',
}
/** 太难了，看一眼就傻 */
const baffling: ReadonlySet<MoveId> = new Set(['clones', 'bind', 'pillar'])

/** 多近才看得清玩家的招，看过之后记多久 */
export const WATCH_RANGE = 420
export const MEMO_FRAMES = 300
/** 傻眼多久，醒来之后多久内不会再傻眼 */
export const BAFFLE_DAZE = 150
export const BAFFLE_REST = 480
/** 收招比原招慢多少，这是打它的空当 */
const SLOPPY = 1.6
const SLOPPY_MORE = 10
/** 出手前多少帧不再转身 */
const COPY_LOCK = 12
/** 抄下砸：提前多少帧跃起来并锁死落点，跳多高，最远跳到哪 */
export const LEAP_FRAMES = 18
const LEAP_HEIGHT = 150
const LEAP_REACH = 190
/** 抄风火棍：隔几帧打一下，一共几下，一路跟着人走多快 */
const SPIN_GAP = 8
const SPIN_HITS = 5
const SPIN_SPEED = 3.2

/** 每一招从第几帧接上。头一招的前摇正好落在举画稿的末尾，所以是负数 */
function phrase(moves: Moves, id: CopyId) {
  let next = -moves[copies[id].moves[0]].startup
  return copies[id].moves.map((move) => {
    const from = next
    next += moves[move].cancelFrom - 1
    return { move, from }
  })
}

/** 抄这一招，判定和收招各有多长 */
export function copySpan(moves: Moves, id: CopyId) {
  const { move, from } = phrase(moves, id).at(-1)!
  const d = moves[move]
  return { active: from + d.startup + d.active, recovery: Math.round(d.recovery * SLOPPY) + SLOPPY_MORE }
}

/** 正使到玩家哪一招的第几帧，画面也用它。还举着画稿没起势时返回 null */
export function mimicAt(e: Enemy, moves: Moves): { move: HeroMove; frame: number } | null {
  const now = attackPhase(e)
  if (e.act !== 'copy' || !e.copy || !now) return null
  const steps = phrase(moves, e.copy)
  const { active } = e.span ?? attacks.copy
  const t = e.actFrame - e.windup
  if (now.phase === 'recovery') {
    const { move } = steps.at(-1)!
    const d = moves[move]
    return { move, frame: d.startup + d.active + now.k * d.recovery }
  }
  const { move, from } = steps.filter((s) => t > s.from).at(-1) ?? steps[0]
  const frame = Math.min(t, active) - from
  return frame > 0 ? { move, frame } : null
}

/** 每个逻辑帧看一眼玩家在使什么。打不断，也不管它自己正忙着什么 */
export function watch(w: World) {
  const seen = [...w.events]
  for (const e of w.enemies) {
    if (e.kind !== 'copycat') continue
    if (e.wise > 0) e.wise--
    if (e.memoLeft > 0 && --e.memoLeft === 0) e.memo = null
    if (!w.aggro || isDead(e) || e.dying || Math.abs(w.player.x - e.x) > WATCH_RANGE) continue
    for (const n of seen) {
      const id = n.type === 'swing' ? copyOf[n.move] : undefined
      if (id) Object.assign(e, { memo: id, memoLeft: MEMO_FRAMES })
      if (e.wise === 0 && (n.type === 'transform' || (n.type === 'swing' && baffling.has(n.move)))) baffle(w, e)
    }
  }
}

/** 这怎么画 */
function baffle(w: World, e: Enemy) {
  e.wise = BAFFLE_DAZE + BAFFLE_REST
  interrupt(e, 40)
  daze(w, e, BAFFLE_DAZE)
  w.emit({ type: 'baffled', enemy: e.id, x: e.x, y: e.y })
}

/** 前摇：举着画稿盯住玩家，末尾照着起势 */
export function rehearse(w: World, e: Enemy, f: number) {
  if (f < e.windup - COPY_LOCK) e.facing = w.player.x >= e.x ? 1 : -1
  if (e.copy === 'plunge') leap(w, e, f)
  else lunge(w, e)
}

/** 原招出手时往前跟的那一步 */
function lunge(w: World, e: Enemy) {
  const at = mimicAt(e, w.moves)
  if (!at || at.move === 'thrust') return
  const d = w.moves[at.move]
  if (d.lunge && at.frame === d.lungeAt) e.vx = d.lunge * e.facing
}

/** 抄下砸：先跃到半空，起跳时就定死落点 */
function leap(w: World, e: Enemy, f: number) {
  const left = e.windup - f
  if (left >= LEAP_FRAMES) {
    e.aimX = clamp(clamp(w.player.x, e.x - LEAP_REACH, e.x + LEAP_REACH), w.minX, w.maxX)
    return
  }
  const k = 1 - left / LEAP_FRAMES
  e.grounded = false
  e.vy = 0
  e.y = -LEAP_HEIGHT * (1 - (1 - k) ** 2)
  e.x += (e.aimX - e.x) / (left + 1)
}

/** 判定期间：照着玩家的招式一帧帧使出来 */
export function perform(w: World, e: Enemy, t: number) {
  const id = e.copy!
  const at = mimicAt(e, w.moves)!
  const d = w.moves[at.move]
  if (t === 1 || at.frame === 1) w.emit({ type: 'mimic', enemy: e.id, move: at.move, x: e.x, y: e.y, dir: e.facing })
  if (id === 'plunge') {
    plunge(w, e, t)
    return
  }
  if (id === 'stab') e.walk = e.facing * d.lunge * THRUST_DRAG ** t
  else if (id === 'cloud') e.walk = e.facing * CLOUD_SPEED
  else if (id === 'spin') {
    e.facing = w.player.x >= e.x ? 1 : -1
    e.walk = clamp(w.player.x - e.x, -SPIN_SPEED, SPIN_SPEED)
  } else lunge(w, e)
  if (!isActive(d, at.frame)) return

  // 连着的几下各算各的，前面几下把人黏住，最后一下才打飞
  const beat = id === 'spin' ? Math.min(SPIN_HITS - 1, Math.floor((t - 1) / SPIN_GAP)) : copies[id].moves.indexOf(at.move)
  const fresh = id === 'spin' ? (t - 1) % SPIN_GAP === 0 && t <= SPIN_GAP * SPIN_HITS : at.frame === d.startup + 1
  if (fresh) e.struck = false
  const last = beat === (id === 'spin' ? SPIN_HITS : copies[id].moves.length) - 1
  strike(w, e, placeBox(d.hitbox, e.x, e.y, e.facing), blow(id, last))
}

function blow(id: CopyId, last: boolean): PlayerHit {
  const { damage, knock } = copies[id]
  if (!last) return { damage, stun: 14, knockX: 1, knockY: 0, chain: true }
  const { stun, knockX, knockY } = attacks.copy
  return { damage, stun, knockX: knock?.[0] ?? knockX, knockY: knock?.[1] ?? knockY }
}

/** 直直坠下来。落在地上的墨洼里，墨也一样溅干净，但伤不着人 */
function plunge(w: World, e: Enemy, t: number) {
  const next = e.y + Math.min(24, 6 + t * 2.6)
  const floor = w.surface(e.x, e.y, next)
  e.y = floor ?? next
  strike(w, e, placeBox(w.moves.slam.hitbox, e.x, e.y, e.facing), blow('plunge', true))
  if (floor === null) return
  e.grounded = true
  e.actFrame = e.windup + (e.span ?? attacks.copy).active
  w.emit({ type: 'mimicLand', x: e.x, y: e.y })
  if (floor === GROUND_Y) scour(w, e.x, SLAM_REACH)
}
