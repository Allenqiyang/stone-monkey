import { attackPhase, daze, interrupt, rise, stepAi } from './ai'
import { attacks } from './attacks'
import { spit } from './brush'
import { boonPower } from './boons'
import { kill } from './combat'
import { enemyDefs, spawnEnemy, type Enemy, type Spawn } from './enemies'
import { stepHawk } from './flyer'
import { BRACE_FRAMES, splayCap } from './bamboo'
import { blast, burstCorpse } from './foe-attacks'
import { approach, clamp, overlaps } from './geometry'
import { setPower } from './gear'
import { pairUp } from './guards'
import { inGilt } from './heirlooms'
import { crashDown } from './kite'
import { GROUND_Y, hurtbox, isDead, isFlat, RESPAWN_FRAMES, untouchable } from './state'
import { crater } from './stunts'
import { flyAway } from './soar'
import { flyLoose } from './weasel'
import { sinkCap } from './wind'
import type { World } from './world'

/** 打不出硬直的 Boss 醒来后，这段时间里韧性掉得很慢 */
const STEADY_FRAMES = 260
/** 这些招式全程自己控制高度，不受重力影响 */
export const steersItself = (e: Enemy) => !!e.loose || e.act === 'soar' || e.act === 'drop' || e.act === 'dive' || ((e.act === 'skim' || e.act === 'glide' || e.act === 'rattle' || e.act === 'weave' || e.act === 'lash') && attackPhase(e)?.phase !== 'recovery') || ((e.act === 'dragon' || e.act === 'dot') && e.actFrame <= e.windup) || ((e.act === 'lurk' || (e.act === 'copy' && e.copy === 'plunge')) && !e.grounded)

export function stepEnemy(w: World, e: Enemy) {
  const t = w.tuning.enemy
  // 「疾」：走得快，歇得也短
  const pace = e.elite === 'swift' && !e.act ? 1.55 : 1
  if (pace > 1 && e.cooldown > 1) e.cooldown--
  if (e.kite?.lead) return
  if (e.kind === 'flyer') stepHawk(w, e)
  if (e.state === 'dead') {
    if (--e.deadTimer <= 0 && !w.run) {
      // 门神重生后还认得原来那一扇
      Object.assign(e, spawnEnemy(e.id, { kind: e.kind, x: e.home }), { mate: e.mate })
      w.emit({ type: 'respawn', x: e.x })
    }
    return
  }
  if (isFlat(e)) {
    // 等了太久没人来补，这才真正倒下
    if (--e.outline <= 0) kill(w, e, 1)
    return
  }
  if (e.away > 0) {
    flyAway(e)
    return
  }
  if (e.bound > 0) {
    if (--e.bound === 0) release(w, e)
    return
  }

  // 一段时间没挨打，韧性恢复
  if (++e.calm > 150) e.poise = enemyDefs[e.kind].poise
  if (e.stun > 0) e.stun--
  if (e.steady > 0) e.steady--
  if (e.braced > 0) e.braced--
  if (e.dizzy > 0 && --e.dizzy === 0 && enemyDefs[e.kind].gates) {
    e.steady = STEADY_FRAMES
    spit(w, e)
  }
  if (e.safe > 0) e.safe--
  if (e.snag > 0 && --e.snag === 0 && e.state === 'stun' && !e.dying) {
    e.bound = 50
    e.storedX = e.storedY = 0
    w.emit({ type: 'snag', x: e.x, y: e.y })
  }
  if (e.veil > 0 && --e.veil === 0 && e.phantom) {
    dispel(w, e)
    return
  }
  if (e.tug > 0) {
    e.tug--
    e.x += (w.player.x + w.player.facing * 62 - e.x) * 0.45
    return
  }
  if (e.loose) {
    flyLoose(w, e)
    return
  }
  if (e.kite && e.dizzy > 0 && !e.dying) {
    crashDown(w, e)
    return
  }
  if (e.state === 'idle') stepAi(w, e)
  // 自爆之后不再继续
  if (isDead(e) || steersItself(e)) return
  const { hover } = enemyDefs[e.kind]
  if (hover && e.state === 'idle') {
    e.walk *= pace
    floatEnemy(w, e, hover)
    return
  }
  if (e.kind === 'puffer' && e.dying && w.enemies.some((o) => o !== e && !untouchable(o) && !o.dying && overlaps(hurtbox(o), hurtbox(e)))) {
    burstCorpse(w, e)
    return
  }
  // 站在高台上的小怪不会自己走下来，被打出边缘才会掉落
  if (e.grounded && e.y < GROUND_Y && !w.supported(e.x + e.walk, e.y)) e.walk = 0
  if (e.grounded && !w.supported(e.x, e.y)) {
    e.grounded = false
    e.vy = 0
  }
  if (e.grounded) {
    e.vx = approach(e.vx, 0, t.friction)
    if (e.stun === 0 && e.state !== 'idle') {
      const wasDown = e.state === 'down'
      e.state = 'idle'
      e.juggle = 0
      if (wasDown && e.dizzy === 0) rise(w, e)
    }
    if (e.state === 'idle' && (e.kind === 'dummy' || !w.aggro) && Math.abs(w.player.x - e.x) > 12) e.facing = w.player.x > e.x ? 1 : -1
  } else {
    const g = t.gravity * (1 + e.juggle * w.tuning.combat.juggleGravityStep)
    const from = e.y
    e.y += e.vy + g / 2
    e.vy = Math.min(e.vy + g, t.maxFall, sinkCap(w, e), splayCap(e))
    const floor = e.vy >= 0 ? w.surface(e.x, from, e.y) : null
    if (floor !== null) landEnemy(w, e, floor)
  }

  // 踩着金墨走不快，Boss 不受影响
  const drag = !enemyDefs[e.kind].boss && inGilt(w, e) ? setPower.tadpole.slow : 1
  e.x += e.vx + e.walk * pace * drag
  if (e.x < w.minX || e.x > w.maxX) {
    e.x = clamp(e.x, w.minX, w.maxX)
    e.vx *= -0.4
    if (e.act === 'charge') crash(w, e)
  }
  // 额头先碰到石碑，所以按身前的位置判断
  const front = e.x + e.facing * 46
  if (e.act === 'charge' && e.walk !== 0 && w.stage.steles.some((x) => (front - x) * e.facing >= 0 && (front - e.walk - x) * e.facing < 0)) crash(w, e)
}

/** 悬浮的小怪不受重力影响，鼓气时压低身子追人 */
function floatEnemy(w: World, e: Enemy, hover: number) {
  const target = e.act === 'burst' ? clamp(w.player.y - 6, -240, -10) : -hover + Math.sin(w.frame * 0.05 + e.id) * 9
  e.grounded = false
  e.juggle = 0
  e.vy = 0
  // 断线鸢从高处回来得快些，别让人干等
  e.y = approach(e.y, target, e.kite && e.y < target ? 6 : 2.6)
  e.vx = approach(e.vx, 0, 0.25)
  e.x = clamp(e.x + e.vx + e.walk, w.minX, w.maxX)
}

/** 蛮冲撞上硬物，把自己撞晕 */
function crash(w: World, e: Enemy) {
  w.emit({ type: 'crash', x: e.x + e.facing * 46, dir: e.facing })
  interrupt(e, 60)
  daze(w, e, 190)
}

/** 站着的小怪互相推开一点，不会叠成一团 */
export function separate(w: World) {
  const list = w.enemies.filter((e) => e.grounded && e.state === 'idle' && e.bound === 0 && e.kind !== 'dummy')
  for (const a of list) {
    for (const b of list) {
      if (a.id >= b.id || a.act || b.act) continue
      const gap = b.x - a.x
      const need = (enemyDefs[a.kind].body.w + enemyDefs[b.kind].body.w) * 0.42
      if (Math.abs(gap) >= need) continue
      const push = (gap >= 0 ? 1 : -1) * 0.5
      a.x = clamp(a.x - push, w.minX, w.maxX)
      b.x = clamp(b.x + push, w.minX, w.maxX)
    }
  }
}

/** 幻身散去 */
export function dispel(w: World, e: Enemy) {
  Object.assign(e, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null })
  w.emit({ type: 'dispel', x: e.x, y: e.y })
}

/** 识破真身：幻身全散，老蜃愣在原地 */
export function breakVeil(w: World, e: Enemy) {
  e.veil = 0
  for (const o of w.enemies) if (o.phantom && !isDead(o)) dispel(w, o)
  interrupt(e, 60)
  daze(w, e, 170)
  w.emit({ type: 'veilBreak', x: e.x, y: e.y })
}

export function addEnemy(w: World, spawn: Spawn) {
  const e = spawnEnemy(w.nextId++, spawn, w.stage.power?.hp)
  e.facing = w.player.x > e.x ? 1 : -1
  e.alert = true
  e.cooldown = 40
  e.safe = 16
  w.enemies.push(e)
  pairUp(w.enemies)
  w.emit({ type: 'spawn', x: e.x, y: e.y })
  return e
}

function landEnemy(w: World, e: Enemy, floor: number) {
  const t = w.tuning.enemy
  const speed = e.vy
  e.y = floor
  w.emit({ type: 'enemyLand', x: e.x, y: e.y, speed })
  if (e.kind === 'bamboo') e.braced = BRACE_FRAMES
  if (e.plunge) crater(w, e)
  if (e.state === 'idle' && (!e.act || enemyDefs[e.kind].gates) && !e.dying) {
    // 只是从高处落下，不算被击倒。身形太重的总是稳稳落地
    e.vy = 0
    e.grounded = true
    return
  }
  if (e.act === 'butt' && !e.dying) {
    // 扑空落地：跳过剩余判定，直接进入踉跄
    e.vx = e.vy = 0
    e.grounded = true
    e.actFrame = Math.max(e.actFrame, e.windup + attacks.butt.active)
    return
  }
  if (e.dying && e.kind === 'puffer') {
    burstCorpse(w, e)
    return
  }
  if (e.dying) {
    e.state = 'dead'
    e.deadTimer = RESPAWN_FRAMES
    e.vx = e.vy = 0
    w.emit({ type: 'vanish', kind: e.kind, x: e.x, y: e.y })
    lastWords(w, e)
    return
  }
  if (!e.bounced && speed >= t.bounceMinSpeed) {
    e.bounced = true
    e.vy = -speed * t.bounce
    return
  }
  e.vy = 0
  e.grounded = true
  e.state = 'down'
  e.stun = t.downFrames
}

/** 妖将落地消散时的花样 */
function lastWords(w: World, e: Enemy) {
  if (e.elite === 'blast') blast(w, e.x, e.y - 34, true, 'light1', 85, 150)
  else if (e.elite === 'split') for (const side of [-1, 1]) addEnemy(w, { kind: 'shroom', x: clamp(e.x + side * 46, w.minX, w.maxX) })
}

/** 定身解除：积攒的击退一次性爆发 */
function release(w: World, e: Enemy) {
  const power = Math.hypot(e.storedX, e.storedY)
  w.emit({ type: 'unbound', x: e.x, y: e.y, power })
  if (w.boon('shatter')) {
    e.storedX = e.storedY = 0
    blast(w, e.x, e.y - 40, false, 'bind', boonPower.shatter.damage * w.boon('shatter'), 130)
    return
  }
  if (power === 0) return
  e.state = 'stun'
  e.stun = 40
  e.vx = clamp(e.storedX, -20, 20)
  e.vy = clamp(e.storedY, -16, 14)
  e.bounced = false
  if (e.vy < 0) e.grounded = false
  e.storedX = e.storedY = 0
}
