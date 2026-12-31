import { daze, interrupt } from './ai'
import { attacks, BLAST_RADIUS, GULP_REACH, SHIELD_HP, VEIL_FRAMES, type AttackId } from './attacks'
import { applyHit } from './combat'
import { enemyDefs, spawnEnemy, type Booty, type Enemy } from './enemies'
import { isSolid } from './forms'
import { addEnemy } from './foes'
import { approach, clamp, overlaps, type Facing, type Rect } from './geometry'
import type { MoveId } from './moves'
import { hurtPlayer } from './player'
import { MAX_FURY } from './skills'
import { hurtbox, isDead, RESPAWN_FRAMES, untouchable, type PlayerHit, type Shot } from './state'
import type { World } from './world'

/** 判定框碰到玩家则造成伤害，往背离 from 的方向打退。返回这一招是否已经有结果 */
export function strike(w: World, e: Enemy, box: Rect, hit: PlayerHit, from = e.x): boolean {
  if (e.struck) return true
  if (!overlaps(box, w.playerHurtbox)) return false
  const dir: Facing = w.player.x >= from ? 1 : -1
  const result = hurtPlayer(w, hit, dir)
  if (result === 'immune') return false
  e.struck = true
  if (result === 'hit') e.hitstop = 5
  return true
}

/** 笨重的攻击会误伤同伙，可以借力打力 */
export function trample(w: World, e: Enemy, box: Rect, damage: number) {
  for (const o of w.enemies) {
    if (o === e || untouchable(o) || enemyDefs[o.kind].poise > 0 || e.trampled.includes(o.id) || !overlaps(box, hurtbox(o))) continue
    e.trampled.push(o.id)
    const dir: Facing = o.x >= e.x ? 1 : -1
    applyHit(w, o, {
      damage, hitstop: 4, hitstun: 40, knockX: 7, knockY: -9, airKnockX: 7, airKnockY: -7, shake: 4,
    }, dir, 'light1', box, true, true)
  }
}

/** 偷油鼠一次能偷走多少。怒气剩得太少就不值当，改偷灵力 */
export const PINCH = { fury: 25, mp: 20 }
const PINCH_LEAST = 10
/** 追回来时加倍奉还 */
export const REFUND_TIMES = 2

/** 偷油：碰到玩家就顺走怒气，得手后不再恋战 */
export function pinch(w: World, e: Enemy, box: Rect) {
  if (e.struck || !overlaps(box, w.playerHurtbox)) return
  const result = hurtPlayer(w, attacks.pilfer, w.player.x >= e.x ? 1 : -1)
  if (result === 'immune') return
  e.struck = true
  if (result !== 'hit') return
  const h = w.hero
  // 变身时怒气已经用掉了
  const what: Booty = !w.form && h.fury >= PINCH_LEAST ? 'fury' : 'mp'
  const amount = Math.min(PINCH[what], h[what])
  h[what] -= amount
  e.loot = { what, amount }
  e.act = null
  e.count++
  e.cooldown = e.cornered = 0
  w.emit({ type: 'pinch', enemy: e.id, what, x: e.x, y: e.y })
}

export function shoot(w: World, e: Enemy, vx: number, vy: number, act: AttackId) {
  const lob = act === 'volley' || act === 'drip' || act === 'pearls' || act === 'splash'
  const [dx, dy] = act === 'drip' ? [0, -6] : act === 'pearls' ? [58, -72] : act === 'splash' ? [44, -84] : [30, -54]
  const shot: Shot = { id: w.nextId++, owner: e.id, act, x: e.x + e.facing * dx, y: e.y + dy, vx, vy, lob, wave: false, reflected: false, power: 1, age: 0 }
  w.shots.push(shot)
  w.emit({ type: 'shoot', x: shot.x, y: shot.y })
}

/** 钟浪：从钟底向一侧贴地推出去 */
export function wave(w: World, e: Enemy, dir: Facing) {
  w.shots.push({
    id: w.nextId++, owner: e.id, act: 'toll', x: e.x + dir * 60, y: -16, vx: dir * (e.rage ? 6.8 : 5.8), vy: 0, lob: false, wave: true, reflected: false, power: 1, age: 0,
  })
  if (dir === 1) w.emit({ type: 'wave', x: e.x })
}

/** 唤潮：两道潮头从场地两边向中间夹 */
export function surge(w: World, e: Enemy) {
  const speed = e.rage ? 6.6 : 5.6
  for (const dir of [1, -1] as const) {
    w.shots.push({
      id: w.nextId++, owner: e.id, act: 'surge', x: dir === 1 ? w.minX - 20 : w.maxX + 20, y: -16, vx: dir * speed, vy: 0, lob: false, wave: true, reflected: false, power: 1, age: 0,
    })
  }
  w.emit({ type: 'surge', from: w.minX, to: w.maxX })
}

/** 铁锚拖着玩家往回走 */
export function reel(w: World, x: number) {
  const p = w.player
  if (p.dead > 0) return
  p.x = clamp(x, w.minX, w.maxX)
  p.vx = 0
  p.hurt = 6
}

/** 看准锚头挥棍，能把铁锚打回去，把它自己拽个趔趄 */
export function deflect(w: World, e: Enemy, box: Rect): boolean {
  const swing = w.playerHitbox
  if (!swing || !overlaps(swing, box)) return false
  const p = w.player
  interrupt(e, 60)
  daze(w, e, 130)
  p.hitstop = Math.max(p.hitstop, 7)
  p.hasHit = true
  w.hero.fury = Math.min(MAX_FURY, w.hero.fury + 12)
  w.emit({ type: 'reflect', x: box.x + box.w / 2, y: box.y + box.h / 2, dir: p.facing })
  return true
}

/** 撑灯：给同伙罩上一层灯火 */
export function bless(w: World, e: Enemy) {
  const ally = w.enemies.find((o) => o.id === e.ally && !isDead(o) && !o.dying)
  if (!ally) return
  ally.shield = SHIELD_HP * (enemyDefs[ally.kind].boss ? 2 : 1)
  w.emit({ type: 'shield', enemy: ally.id, x: ally.x, y: ally.y })
}

/** 鲸吞：身前的一切都被往嘴里拽，鼓灯鲀也不例外 */
export function inhale(w: World, e: Enemy) {
  const p = w.player
  const mouth = e.x + e.facing * 52
  const gap = mouth - p.x
  const inFront = (p.x - e.x) * e.facing > 0 && Math.abs(gap) < GULP_REACH
  if (inFront && p.dead === 0 && p.dodge === 0 && p.hurt === 0 && p.move !== 'cloud') {
    const force = (isSolid(w.form) ? 0.35 : 1) * (e.rage ? 3.4 : 2.8) * (1 - (0.45 * Math.abs(gap)) / GULP_REACH)
    p.x = clamp(p.x + Math.sign(gap) * Math.min(force, Math.abs(gap)), w.minX, w.maxX)
  }
  for (const o of w.enemies) {
    if (o.kind !== 'puffer' || isDead(o) || (o.x - e.x) * e.facing < 0) continue
    o.x = approach(o.x, mouth, 5)
    o.y = approach(o.y, -34, 4)
    if (Math.abs(o.x - mouth) > 30) continue
    // 把河灯吞进肚里炸开，壳都合不上
    Object.assign(o, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null })
    w.emit({ type: 'blast', x: mouth, y: -60, hostile: false }, { type: 'choke', x: e.x, y: e.y })
    interrupt(e, 60)
    daze(w, e, 210)
    applyHit(w, e, {
      damage: 110, hitstop: 10, hitstun: 40, knockX: 0, knockY: 0, airKnockX: 0, airKnockY: 0, shake: 9,
    }, e.facing, 'light1', hurtbox(e), true, true)
    return
  }
}

/** 蜃景：真身换到三处之一，另外两处留下幻身 */
export function mirage(w: World, e: Enemy) {
  const [lo, hi] = [w.minX + 130, w.maxX - 130]
  const spots = [lo, (lo + hi) / 2, hi]
  const real = Math.min(2, Math.floor(w.random() * 3))
  spots.forEach((x, i) => {
    const facing: Facing = w.player.x > x ? 1 : -1
    if (i === real) Object.assign(e, { x, facing, veil: VEIL_FRAMES })
    else w.enemies.push({ ...spawnEnemy(w.nextId++, { kind: e.kind, x }), facing, alert: true, phantom: true, veil: VEIL_FRAMES, cooldown: 20, rage: e.rage })
  })
  w.emit({ type: 'mirage', xs: spots })
}

/** 鼓灯鲀自己撑不住炸开 */
export function selfDestruct(w: World, e: Enemy) {
  Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null })
  blast(w, e.x, e.y - 28, true)
}

/** 被打飞的鼓灯鲀撞上东西炸开，只伤同伙 */
export function burstCorpse(w: World, e: Enemy) {
  Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES, vx: 0, vy: 0 })
  blast(w, e.x, e.y - 28, false)
}

/** 一团爆炸。hostile 表示会伤到玩家；小怪无论如何都会被波及 */
export function blast(w: World, x: number, y: number, hostile: boolean, move: MoveId = 'light1', damage = 85, radius = BLAST_RADIUS) {
  const p = w.player
  w.emit({ type: 'blast', x, y, hostile })
  if (hostile && Math.hypot(p.x - x, p.y - 40 - y) < radius) hurtPlayer(w, attacks.burst, p.x >= x ? 1 : -1)
  const area: Rect = { x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 }
  for (const e of [...w.enemies]) {
    if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
    applyHit(w, e, {
      damage, hitstop: 6, hitstun: 42, knockX: 6, knockY: -9, airKnockX: 6, airKnockY: -7, shake: 5,
    }, e.x >= x ? 1 : -1, move, area, true, move === 'light1')
  }
}

/** Boss 召来帮手，第二次的搭配更难缠 */
export function summon(w: World, e: Enemy) {
  w.emit({ type: 'summon', kind: e.kind, x: e.x })
  const [first, second] = enemyDefs[e.kind].helpers ?? [[], []]
  const kinds = e.summons === 1 ? first : second
  // 头两只一左一右，再多的往里错开，不会叠在一起
  kinds.forEach((kind, i) => addEnemy(w, { kind, x: clamp(e.x + (i % 2 ? 1 : -1) * (240 - 160 * Math.floor(i / 2)), w.minX, w.maxX) }))
}
