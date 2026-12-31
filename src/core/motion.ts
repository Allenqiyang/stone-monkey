import { ember, shock } from './casting'
import { stomp } from './form-brute'
import { isSolid } from './forms'
import { approach, clamp, placeBox, type Facing } from './geometry'
import { gild } from './heirlooms'
import type { InputFrame } from './input'
import { CLOUD_SPEED, SMASH_GAP, THRUST_DRAG, type MoveDef } from './moves'
import { endMove } from './player'
import { INK_WALK, mired, pound, SLAM_REACH, SWAT_REACH } from './puddles'
import { perkPower, skills } from './skills'
import { GROUND_Y, hurtbox, untouchable } from './state'
import { moveChase } from './stunts'
import { jumpPhysics } from './tuning'
import { ride } from './wind'
import { touchDown } from './ridge-gear'
import type { World } from './world'

/** 不受操控时的惯性运动 */
export function coast(w: World, brake = true) {
  const p = w.player
  const { jump } = w.tuning
  if (brake) p.vx = approach(p.vx, 0, p.grounded ? 0.5 : 0.06)
  p.x = clamp(p.x + p.vx, w.minX, w.maxX)
  if (standing(w)) return
  const g = jumpPhysics(jump.height, jump.apexFrames).gravity * (p.dodge > 0 ? 0.35 : 1)
  const from = p.y
  p.y += p.vy + g / 2
  p.vy = Math.min(p.vy + g, jump.maxFall)
  tryLand(w, from)
}

/** 如意砸往前冲时还能走多远。贴到最近的敌人身前就停，不然一步穿过去，棍子砸在对方身后的空地上 */
function roomAhead(w: World, def: MoveDef) {
  const p = w.player
  const box = placeBox(def.hitbox, p.x, p.y, p.facing)
  let room = Infinity
  for (const e of w.enemies) {
    if (untouchable(e) || e.dying) continue
    const body = hurtbox(e)
    // 已经在身后的，还有高处低处打不着的，都不挡路
    if ((p.facing === 1 ? body.x + body.w - p.x : p.x - body.x) <= 0) continue
    if (body.y >= box.y + box.h || body.y + body.h <= box.y) continue
    room = Math.min(room, (p.facing === 1 ? body.x - p.x : p.x - body.x - body.w) - SMASH_GAP)
  }
  return Math.max(0, room)
}

export function applyMovement(w: World, input: InputFrame, dir: number) {
  const p = w.player
  if (p.rooted > 0) {
    // 双脚被缠住：不能移动，但仍能原地出招
    if (!p.move && dir !== 0) p.facing = dir as Facing
    p.vx = 0
    return
  }
  const { move, jump } = w.tuning
  const def = p.move ? w.moves[p.move] : null
  if (p.move === 'chase' && p.moveFrame <= def!.startup + def!.active && !p.grounded) {
    moveChase(w)
    return
  }
  const dashing = p.move === 'cloud' && p.moveFrame <= def!.startup + def!.active
  const whirling = p.move === 'whirl' && p.moveFrame <= def!.startup + def!.active

  if (dashing) {
    p.vx = p.facing * (p.moveFrame <= def!.startup ? 4 : CLOUD_SPEED)
  } else if (whirling) {
    const speed = move.walkSpeed * (1 + w.stats.speed) * 0.85 * (w.hero.ranks.whirl >= 5 ? perkPower.whirl.speed : 1)
    p.vx = approach(p.vx, dir * speed, 0.8)
  } else if (p.move === 'thrust') {
    // 起手压低身子，带着跑动的惯性；刺出的一瞬猛地前冲，随后越滑越慢
    if (p.moveFrame === def!.lungeAt) p.vx = def!.lunge * p.facing
    else p.vx *= p.moveFrame < def!.lungeAt ? 0.8 : THRUST_DRAG
  } else if (def && p.grounded) {
    if (def.lunge && p.moveFrame === def.lungeAt) p.vx = def.lunge * p.facing
    else p.vx = approach(p.vx, 0, p.move === 'cloud' ? 2.6 : move.groundFriction * 0.5)
    if (p.move === 'light5' && p.vx * p.facing > 0) p.vx = p.facing * Math.min(Math.abs(p.vx), roomAhead(w, def))
  } else if (p.move === 'slam' || p.move === 'cloud') {
    p.vx = approach(p.vx, 0, p.move === 'slam' ? 0.2 : 2)
  } else if (dir !== 0) {
    if (!def) p.facing = dir as Facing
    const speed = (p.running ? move.runSpeed : move.walkSpeed) * (1 + w.stats.speed) * (mired(w) ? INK_WALK : 1)
    p.vx = approach(p.vx, dir * speed, p.grounded ? move.groundAccel : move.airAccel)
  } else {
    p.vx = approach(p.vx, 0, p.grounded ? move.groundFriction : move.airAccel * 0.4)
  }

  p.x = clamp(p.x + p.vx, w.minX, w.maxX)
  if (standing(w)) return
  if (dashing) {
    p.vy = 0
    return
  }

  if (p.coyote > 0) p.coyote--
  if (p.jumpRising && p.vy < 0 && !input.held.has('jump')) {
    p.vy *= jump.shortHopCut
    p.jumpRising = false
  }
  if (p.vy >= 0) p.jumpRising = false

  const from = p.y
  if (ride(w, input)) {
    tryLand(w, from)
    return
  }
  const base = jumpPhysics(jump.height, jump.apexFrames).gravity
  const slamming = p.move === 'slam' && p.moveFrame > w.moves.slam.startup
  // 空中施法时下落放缓，给连招留出时间
  const casting = p.move !== null && p.move in skills && p.moveFrame <= def!.startup + def!.active
  const g = slamming ? base * 3 : casting ? base * 0.22 : p.vy >= 0 ? base * jump.fallMultiplier : base
  const cap = slamming ? jump.maxFall * 1.5 : casting ? 1.6 : jump.maxFall
  // 梯形积分，保证实际跳跃高度与参数一致
  p.y += p.vy + g / 2
  p.vy = Math.min(p.vy + g, cap)
  tryLand(w, from)
}

/** 是否站稳。走出平台边缘时转为下落，并留出一小段补跳时间 */
export function standing(w: World) {
  const p = w.player
  if (p.grounded && !w.supported(p.x, p.y)) {
    p.grounded = false
    p.vy = 0
    p.coyote = w.tuning.jump.coyote
  }
  return p.grounded
}

export function tryLand(w: World, from: number) {
  const p = w.player
  if (p.vy < 0) return
  const floor = w.surface(p.x, from, p.y)
  if (floor !== null) landPlayer(w, floor)
}

function landPlayer(w: World, floor: number) {
  const p = w.player
  const speed = p.vy
  p.y = floor
  p.vy = 0
  p.grounded = true
  p.jumpRising = false
  p.airJumpsLeft = w.airJumps
  p.airChainUsed = false
  p.airDodged = false
  touchDown(w)

  if (p.move === 'stoneDrop') {
    const def = w.moves.stoneDrop
    p.vx = 0
    p.moveFrame = Math.max(p.moveFrame, def.startup + def.active)
    stomp(w, 230, 50)
    if (floor === GROUND_Y) pound(w, p.x, 230 * w.bulk)
    return
  }
  if (isSolid(w.form) && speed > 9 && !p.move) stomp(w, 110, 16)
  if (p.move === 'slam') {
    const def = w.moves.slam
    p.vx = 0
    // 跳过剩余判定帧，直接进入后摇
    p.moveFrame = Math.max(p.moveFrame, def.startup + def.active)
    w.emit({ type: 'slamLand', x: p.x, y: p.y })
    if (floor === GROUND_Y) {
      pound(w, p.x, SLAM_REACH, SWAT_REACH)
      gild(w, p.x)
    }
    shock(w, p.x, p.facing, 'slam')
    ember(w)
    return
  }
  // 落地取消空中招式，落地后可以立刻接地面连招；技能则继续放完
  if (p.move && !(p.move in skills)) endMove(w)
  w.emit({ type: 'land', x: p.x, y: p.y, speed })
}
