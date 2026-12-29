import { sweep } from './casting'
import { applyHit } from './combat'
import { FORM_FURY, FORM_INTRO, FORM_VEIL, formDefs, type Form, type FormEnd, type FormKind } from './forms'
import { approach, clamp, overlaps, type Facing, type Rect } from './geometry'
import type { InputFrame } from './input'
import { standing, tryLand } from './motion'
import type { MoveId } from './moves'
import { endMove, startMove, unroot } from './player'
import { skillIds, type SkillId } from './skills'
import { GROUND_Y, hurtbox, untouchable, type HurtResult, type PlayerHit } from './state'
import { jumpPhysics } from './tuning'
import type { World } from './world'

/** 变身苔石魈后蛮冲的速度 */
const RUSH_SPEED = 10.5

/** 按下变身键：没变就变，变了就变回来 */
export function tryShift(w: World): boolean {
  const p = w.player
  w.buffer.consume('shift')
  if (w.form) {
    if (w.form.age < FORM_INTRO + 10) return false
    leaveForm(w, 'key')
    return true
  }
  if (!w.freeForm && w.hero.fury < FORM_FURY) {
    w.emit({ type: 'formDeny', reason: 'fury' })
    return false
  }
  // 擎天柱已经出手就让它放完
  if (p.move === 'pillar') return false
  if (!w.freeForm) w.hero.fury -= FORM_FURY
  enterForm(w, 'brute')
  return true
}

function enterForm(w: World, kind: FormKind) {
  const p = w.player
  const def = formDefs[kind]
  endMove(w)
  unroot(w)
  const maxHp = Math.round(w.maxHp * def.skin)
  w.form = { kind, hp: maxHp, maxHp, left: def.frames, age: 0, veil: FORM_VEIL, ambush: false, art: 0 }
  Object.assign(p, { dodge: 0, hurt: 0, running: false, jumpRising: false, vx: p.vx * 0.3, invuln: Math.max(p.invuln, FORM_INTRO + 12), airJumpsLeft: 0 })
  w.slow = Math.max(w.slow, FORM_INTRO)
  w.emit({ type: 'transform', kind, x: p.x, y: p.y })
}

/** 变回石猴。皮囊是被打破的，碎石会崩开四周 */
function leaveForm(w: World, reason: FormEnd) {
  const { form, player: p } = w
  if (!form) return
  w.form = null
  endMove(w)
  p.hurt = 0
  p.airJumpsLeft = w.airJumps
  p.invuln = Math.max(p.invuln, reason === 'broken' ? 70 : 36)
  w.emit({ type: 'formEnd', kind: form.kind, reason, x: p.x, y: p.y })
  if (reason === 'broken') sweep(w, { x: p.x - 170, y: p.y - 170, w: 340, h: 200 }, p.x, { damage: 40, knockX: 7, knockY: -9 }, 'stone3')
}

export function stepForm(w: World) {
  const { form, dive, player: p } = w
  if (!form) return
  form.age++
  if (form.veil > 0) form.veil--
  if (form.art > 0) form.art--
  // 无底洞里只在打架时计时，挑机缘和跳洞不算
  if (!dive || dive.phase === 'fight') form.left--
  // 时间到了也把手里这一招打完
  if (form.left <= 0 && (!p.move || form.left < -90)) leaveForm(w, 'time')
}

/** 变身后的操作：主攻、看家本事、跳 */
export function tryForm(w: World, form: Form, input: InputFrame, dir: number) {
  const p = w.player
  const window = w.tuning.combat.bufferFrames
  const kind = formDefs[form.kind]
  const def = p.move ? w.moves[p.move] : null
  const refuse = (action: 'dodge' | SkillId, reason: 'dodge' | 'skill') => {
    if (!w.buffer.has(action, 0)) return
    w.buffer.consume(action)
    w.emit({ type: 'formDeny', reason })
  }
  refuse('dodge', 'dodge')
  for (const id of skillIds) if (id !== 'launcher') refuse(id, 'skill')

  if (w.buffer.has('jump', window) && p.grounded && !def) {
    w.buffer.consume('jump')
    if (input.held.has('down') && p.y < GROUND_Y) {
      Object.assign(p, { grounded: false, y: p.y + 1, vy: 2 })
      return
    }
    Object.assign(p, { grounded: false, vy: -jumpPhysics(kind.jump.height, kind.jump.apexFrames).velocity, jumpRising: true })
    w.emit({ type: 'jump', air: false, x: p.x, y: p.y })
    return
  }

  // 蛮冲途中随时能接震地，冲到跟前就砸
  const rushing = p.move === 'stoneRush' && p.moveFrame > def!.startup + 4
  const free = !def || rushing || p.moveFrame >= def.cancelFrom
  if (!free) return

  if (w.buffer.has('launcher', window) && p.grounded && !rushing) {
    w.buffer.consume('launcher')
    if (form.art > 0 && !w.freeCast) w.emit({ type: 'formDeny', reason: 'cooldown' })
    else {
      form.art = kind.artCooldown
      startFormMove(w, form, kind.art, dir)
      return
    }
  }
  if (!w.buffer.has('attack', window)) return
  const next = !p.grounded ? (p.move ? undefined : kind.air) : p.move ? (kind.chain[p.move] ?? kind.first) : kind.first
  if (!next) return
  w.buffer.consume('attack')
  startFormMove(w, form, next, dir)
}

function startFormMove(w: World, form: Form, id: MoveId, dir: number) {
  const p = w.player
  const { vx } = p
  startMove(w, id, dir)
  // 先动手就露馅，这一下算偷袭
  form.ambush = form.veil > 0
  if (form.veil > 0) reveal(w, form, true)
  // 冲刺中接震地，带着冲劲砸下去
  if (id === 'stone3') p.vx = vx * 0.7
  if (id === 'stoneDrop') p.vy = Math.min(p.vy, -4)
}

/** 露馅。ambush 表示是自己先动的手 */
function reveal(w: World, form: Form, ambush = false) {
  form.veil = 0
  w.emit({ type: 'reveal', x: w.player.x, y: w.player.y, ambush })
}

export function moveForm(w: World, form: Form, input: InputFrame, dir: number) {
  const p = w.player
  const kind = formDefs[form.kind]
  const { move, jump } = w.tuning
  const def = p.move ? w.moves[p.move] : null
  const active = !!def && p.moveFrame > def.startup && p.moveFrame <= def.startup + def.active
  if (p.move === 'stoneRush') p.vx = active ? approach(p.vx, p.facing * RUSH_SPEED, 2.4) : p.moveFrame <= def!.startup ? -p.facing * 1.6 : approach(p.vx, 0, 0.8)
  else if (def && p.grounded) {
    if (def.lunge && p.moveFrame === def.lungeAt) p.vx = Math.max(Math.abs(p.vx), def.lunge) * p.facing
    else p.vx = approach(p.vx, 0, move.groundFriction * 0.5)
  } else if (p.move === 'stoneDrop') p.vx = approach(p.vx, 0, 0.18)
  else if (dir !== 0) {
    if (!def) p.facing = dir as Facing
    p.vx = approach(p.vx, dir * (p.running ? kind.run : kind.walk) * (1 + w.stats.speed), p.grounded ? 0.7 : 0.4)
  } else p.vx = approach(p.vx, 0, p.grounded ? move.groundFriction : 0.15)

  const from = p.x
  p.x = clamp(p.x + p.vx, w.minX, w.maxX)
  if (p.move === 'stoneRush' && active) {
    const front = p.x + p.facing * 40
    const back = from + p.facing * 40
    const wall = p.x <= w.minX || p.x >= w.maxX
    if (wall || w.stage.steles.some((x) => (front - x) * p.facing >= 0 && (back - x) * p.facing < 0)) ram(w)
  }

  // 冲出高台边缘时照常往下掉
  if (standing(w)) return
  if (p.jumpRising && p.vy < 0 && !input.held.has('jump')) {
    p.vy *= jump.shortHopCut
    p.jumpRising = false
  }
  if (p.vy >= 0) p.jumpRising = false
  const base = jumpPhysics(kind.jump.height, kind.jump.apexFrames).gravity
  const falling = p.move === 'stoneDrop' && p.moveFrame > w.moves.stoneDrop.startup
  const y = p.y
  const g = falling ? base * 3.4 : base * (p.vy >= 0 ? jump.fallMultiplier : 1)
  p.y += p.vy + g / 2
  p.vy = Math.min(p.vy + g, falling ? jump.maxFall * 1.6 : jump.maxFall)
  tryLand(w, y)
}

/** 蛮冲一头撞上硬物：妖怪会撞晕，猴哥只是把它撞塌一片 */
function ram(w: World) {
  const p = w.player
  const def = w.moves.stoneRush
  p.moveFrame = def.startup + def.active
  p.vx = -p.facing * 4
  p.hitstop = Math.max(p.hitstop, 8)
  w.emit({ type: 'crash', x: p.x + p.facing * 46, dir: p.facing })
  stomp(w, 200, 64)
}

/** 震开四周地面上的敌人。刚被拳头直接打到的不再挨一次 */
export function stomp(w: World, reach: number, damage: number) {
  const p = w.player
  const wide = reach * w.bulk
  const area: Rect = { x: p.x - wide, y: p.y - 46, w: wide * 2, h: 54 }
  w.emit({ type: 'stomp', x: p.x, y: p.y, reach: wide })
  for (const e of [...w.enemies]) {
    if (untouchable(e) || e.dying || w.hitLog.has(e.id) || !overlaps(area, hurtbox(e))) continue
    if (w.playerHitbox && overlaps(w.playerHitbox, hurtbox(e))) continue
    w.hitLog.set(e.id, { count: 99, frame: p.moveFrame })
    applyHit(w, e, { damage, hitstop: 6, hitstun: 42, knockX: 1.4, knockY: -11, airKnockX: 1.4, airKnockY: -8, shake: 6 }, e.x >= p.x ? 1 : -1, 'stone3', area, true)
  }
}

/** 伤害先由皮囊扛着，不伤本体。小招打不断动作，重招也只是顿一下 */
export function hurtForm(w: World, form: Form, hit: PlayerHit, dir: Facing): HurtResult {
  const p = w.player
  const kind = formDefs[form.kind]
  const damage = Math.max(1, Math.round(hit.damage * w.tuning.foe.damageScale * (w.stage.power?.damage ?? 1) * (1 - w.stats.guard) * kind.guard))
  if (!w.immortal) form.hp = Math.max(0, form.hp - damage)
  if (form.veil > 0) reveal(w, form)
  const swinging = p.move === 'stoneRush' || p.move === 'stoneDrop' || p.move === 'stone3'
  const heavy = hit.damage >= kind.sturdy && !swinging
  w.emit({ type: 'skinHit', x: p.x, y: p.y - 60, damage, dir, heavy })
  if (form.hp <= 0) {
    leaveForm(w, 'broken')
    return 'hit'
  }
  p.hitstop = Math.max(p.hitstop, heavy ? 5 : 2)
  p.invuln = heavy ? 34 : 12
  if (heavy) {
    endMove(w)
    p.vx = dir * 3.4
    p.hurt = 12
  }
  return 'hit'
}
