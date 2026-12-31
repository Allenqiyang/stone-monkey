import type { Enemy } from './enemies'
import { formDefs, type Form } from './forms'
import { approach, clamp, type Facing } from './geometry'
import type { InputFrame } from './input'
import { standing, tryLand } from './motion'
import { isActive, type MoveId } from './moves'
import { endMove } from './player'
import { startFormMove, tryArt } from './shapeshift'
import { GROUND_Y } from './state'
import { jumpPhysics } from './tuning'
import { ride } from './wind'
import type { World } from './world'

/** 变成沙燕：飞得起来、躲得开，一掠扫一片；皮薄，挨一下就掉下来，也打不动硬骨头 */

const def = formDefs.swallow
const flap = jumpPhysics(def.jump.height, def.jump.apexFrames)

/** 上一下的劲快用完了才拍得出下一下，不然连按几下全浪费在一处 */
const FLAP_AGAIN = -flap.velocity * 0.45
/** 在空中往前飞多快 */
const AIR_SPEED = 6
/** 按住跳滑翔，每帧最多落多少；松手又是多少 */
const GLIDE_FALL = 1.5
const DROP_FALL = 11
/** 掠地：每帧横着走多远，最低处离地多高，离地至少多高才掠得起来 */
const SKIM_STEP = 9.3
const SKIM_LOW = 8
const SKIM_LEAST = 50
/** 剪风冲多快 */
const GALE_SPEED = 16

/** 啄、剪尾、掠地、剪风、振翅 */
export function actSwallow(w: World, form: Form, input: InputFrame, dir: number) {
  const p = w.player
  const window = w.tuning.combat.bufferFrames
  if (p.grounded) form.flaps = def.flaps
  if (p.move && p.moveFrame < w.moves[p.move].cancelFrom) return

  // 站在平台上按住下再跳：落到下面
  if (w.buffer.has('jump', window) && input.held.has('down') && p.grounded && p.y < GROUND_Y) {
    w.buffer.consume('jump')
    Object.assign(p, { grounded: false, y: p.y + 1, vy: 2 })
    return
  }
  if (w.buffer.has('jump', window) && form.flaps > 0 && (p.grounded || p.vy >= FLAP_AGAIN)) {
    w.buffer.consume('jump')
    if (p.move) endMove(w)
    form.flaps--
    w.emit({ type: 'flap', x: p.x, y: p.y, left: form.flaps })
    Object.assign(p, { grounded: false, vy: -flap.velocity, jumpRising: false })
    return
  }
  if (w.buffer.has('launcher', window) && tryArt(w, form)) {
    startFormMove(w, form, def.art, dir)
    return
  }
  if (!w.buffer.has('attack', window)) return
  const dive = !p.grounded && input.held.has('down')
  const floor = w.floorBelow(p.x, p.y)
  // 贴着地掠不起来，先留着这一下，升高了再出手
  if (dive && floor - p.y < SKIM_LEAST) return
  w.buffer.consume('attack')
  const next: MoveId = dive ? 'wingSkim' : p.grounded ? ((p.move && def.chain[p.move]) ?? def.first) : def.air
  startFormMove(w, form, next, dir)
  if (dive) form.arc = { top: p.y, low: floor - SKIM_LOW }
}

export function moveSwallow(w: World, form: Form, input: InputFrame, dir: number) {
  const p = w.player
  const move = p.move ? w.moves[p.move] : null
  const t = move ? p.moveFrame - move.startup : 0

  // 掠地：沿弯弧滑下去，再飞回原来的高度
  if (p.move === 'wingSkim' && form.arc && t <= move!.active) {
    const { top, low } = form.arc
    if (t > 0) {
      const v = (t / move!.active) * 2 - 1
      p.x = clamp(p.x + p.facing * SKIM_STEP, w.minX, w.maxX)
      p.y = low + (top - low) * v * v
    }
    p.vx = p.facing * (t > 0 ? AIR_SPEED * 0.8 : 0)
    p.vy = 0
    return
  }
  // 剪风：收紧翅膀横着冲出去
  if (p.move === 'wingGale' && t <= move!.active) {
    p.vx = p.facing * (t > 0 ? GALE_SPEED : -1)
    p.vy = 0
    p.x = clamp(p.x + p.vx, w.minX, w.maxX)
    return
  }

  if (p.move === 'wingGale') p.vx = approach(p.vx, 0, 2)
  else if (move && p.grounded) p.vx = move.lunge && p.moveFrame === move.lungeAt ? move.lunge * p.facing : approach(p.vx, 0, w.tuning.move.groundFriction * 0.5)
  else if (dir !== 0) {
    if (!move) p.facing = dir as Facing
    p.vx = approach(p.vx, dir * (p.grounded ? (p.running ? def.run : def.walk) : AIR_SPEED) * (1 + w.stats.speed), 0.7)
  } else p.vx = approach(p.vx, 0, p.grounded ? w.tuning.move.groundFriction : 0.2)
  p.x = clamp(p.x + p.vx, w.minX, w.maxX)

  if (standing(w)) return
  const from = p.y
  if (!ride(w, input)) {
    p.y += p.vy + flap.gravity / 2
    p.vy = Math.min(p.vy + flap.gravity, input.held.has('jump') ? GLIDE_FALL : DROP_FALL)
  }
  tryLand(w, from)
}

/** 冲着剪风的那一段，谁也打不到 */
export const isSlipping = (w: World) => w.player.move === 'wingGale' && isActive(w.moves.wingGale, w.player.moveFrame)

/** 打中了：掠地还一次振翅；被剪风卷上天的，撞到同伙两边都受伤，见 wind.ts 的 lend */
export function onWingHit(w: World, form: Form, e: Enemy) {
  const p = w.player
  if (p.move === 'wingSkim' && !p.hasHit) form.flaps = Math.min(def.flaps, form.flaps + 1)
  if (p.move === 'wingGale' && e.state === 'stun' && !e.grounded) Object.assign(e, { gusted: p.facing, lent: false })
}
