import { applyHit } from './combat'
import { formDefs, type Form } from './forms'
import { approach, clamp, overlaps, type Facing, type Rect } from './geometry'
import type { InputFrame } from './input'
import { standing, tryLand } from './motion'
import type { MoveId } from './moves'
import { startFormMove, tryArt } from './shapeshift'
import { GROUND_Y, hurtbox, untouchable } from './state'
import { jumpPhysics } from './tuning'
import type { World } from './world'

/** 变成苔石魈：站着硬扛，一下是一下的重。跳不高，闪不动 */

/** 变身苔石魈后蛮冲的速度 */
const RUSH_SPEED = 10.5

/** 抡拳、蛮冲、跳 */
export function actBrute(w: World, form: Form, input: InputFrame, dir: number) {
  const p = w.player
  const window = w.tuning.combat.bufferFrames
  const kind = formDefs[form.kind]
  const def = p.move ? w.moves[p.move] : null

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
    if (tryArt(w, form)) {
      swing(w, form, kind.art, dir)
      return
    }
  }
  if (!w.buffer.has('attack', window)) return
  const next = !p.grounded ? (p.move ? undefined : kind.air) : p.move ? (kind.chain[p.move] ?? kind.first) : kind.first
  if (!next) return
  w.buffer.consume('attack')
  swing(w, form, next, dir)
}

function swing(w: World, form: Form, id: MoveId, dir: number) {
  const p = w.player
  const { vx } = p
  startFormMove(w, form, id, dir)
  // 冲刺中接震地，带着冲劲砸下去
  if (id === 'stone3') p.vx = vx * 0.7
  if (id === 'stoneDrop') p.vy = Math.min(p.vy, -4)
}

export function moveBrute(w: World, form: Form, input: InputFrame, dir: number) {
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
