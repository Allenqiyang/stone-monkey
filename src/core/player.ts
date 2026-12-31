import { boonPower } from './boons'
import { feather, fireSkill, nova, trySkills } from './casting'
import { endDive } from './dive'
import { isSlipping } from './form-swallow'
import { FORM_INTRO } from './forms'
import { setPower } from './gear'
import type { Facing } from './geometry'
import type { InputFrame } from './input'
import { applyMovement, coast } from './motion'
import { isActive, lightChain, totalFrames, type MoveId } from './moves'
import { INK_DODGE, mired } from './puddles'
import { enterMove, hopUp, leaveMove, spareDash } from './ridge-gear'
import { hurtForm, moveForm, tryForm, tryShift } from './shapeshift'
import { innerPower, MAX_INNER } from './inner'
import { gainMp } from './rewards'
import { MAX_FURY, skills } from './skills'
import { DEATH_FRAMES, GROUND_Y, SLOW_FRAMES, type HurtResult, type PlayerHit } from './state'
import { charging, fumble, hurried } from './stunts'
import { jumpPhysics } from './tuning'
import type { World } from './world'

/** 回马枪：闪身之后多久内出棍有效 */
const FEINT_FRAMES = 90

export function trackDoubleTap(w: World, input: InputFrame) {
  for (const b of input.pressed) {
    if (b !== 'left' && b !== 'right') continue
    const dir: Facing = b === 'right' ? 1 : -1
    const last = w.lastTap
    if (last && last.dir === dir && w.frame - last.frame <= w.tuning.move.doubleTapWindow) {
      w.player.running = true
      w.lastTap = null
    } else {
      w.player.running = false
      w.lastTap = { dir, frame: w.frame }
    }
  }
}

export function stepPlayer(w: World, input: InputFrame) {
  const p = w.player
  if (p.dodgeCooldown > 0) p.dodgeCooldown--
  if (p.dead > 0) {
    coast(w)
    if (--p.dead === 0) {
      if (w.run) w.run.deaths++
      if (w.dive) {
        // 保持倒地的样子，等结算
        p.dead = 1
        endDive(w, false)
        return
      }
      w.restart()
      w.player.invuln = 90
      w.emit({ type: 'revive', x: w.player.x })
    }
    return
  }
  if (p.hurt > 0) {
    // 被打飞时要落地才能恢复行动
    if (p.hurt > 1 || p.grounded) p.hurt--
    coast(w)
    return
  }
  if (p.invuln > 0) p.invuln--
  if (p.rooted > 0 && --p.rooted === 0) w.emit({ type: 'unrooted', x: p.x })
  if (p.dodge > 0) {
    stepDodge(w, input)
    return
  }

  // 变身亮相的一瞬定在原地
  if (w.form && w.form.age <= FORM_INTRO) {
    coast(w)
    return
  }

  const dir = (input.held.has('right') ? 1 : 0) - (input.held.has('left') ? 1 : 0)
  if (dir === 0 && p.grounded && !p.move) p.running = false

  if (p.move) {
    p.moveFrame++
    if (hurried(w)) p.moveFrame++
    if (p.moveFrame > totalFrames(w.moves[p.move])) endMove(w)
  }

  tryActions(w, input, dir)
  fireSkill(w)
  if (w.form) moveForm(w, w.form, input, dir)
  else applyMovement(w, input, dir)
}

export function endMove(w: World) {
  w.feinted = false
  leaveMove(w)
  w.player.move = null
  w.player.moveFrame = 0
  w.player.hasHit = false
  w.hitLog.clear()
}

export function startMove(w: World, id: MoveId, dir: number) {
  const p = w.player
  const going = w.craft.encore && (id === 'air2' || id === 'air3')
  endMove(w)
  // 出招瞬间允许转身，连招里也能反打
  if (dir !== 0) p.facing = dir as Facing
  p.move = id
  p.moveFrame = 1
  p.running = false
  // 回马枪落在闪身后的第一招上，定身法和分身本体不打人，不算数
  if (w.feint > 0 && w.moves[id].hits > 0) {
    w.feint = 0
    w.feinted = true
    w.emit({ type: 'feint', x: p.x, y: p.y })
  }
  enterMove(w, id, going)
  if (id === 'slam') {
    p.vx *= 0.3
    p.vy = -3
    p.jumpRising = false
  }
  if (id in skills && !p.grounded) {
    p.vy = Math.min(p.vy, 0) * 0.3
    p.jumpRising = false
  }
  w.emit({ type: 'swing', move: id })
}

function tryActions(w: World, input: InputFrame, dir: number) {
  const p = w.player
  const window = w.tuning.combat.bufferFrames
  const def = p.move ? w.moves[p.move] : null

  if (w.buffer.has('shift', window) && tryShift(w, input)) return
  if (w.form) {
    tryForm(w, w.form, input, dir)
    return
  }
  if (w.buffer.has('dodge', window) && tryDodge(w, dir)) return

  // 站在平台上按住下再跳：落到下面
  if (w.buffer.has('jump', window) && input.held.has('down') && p.grounded && p.y < GROUND_Y && !def) {
    w.buffer.consume('jump')
    p.grounded = false
    p.y += 1
    p.vy = 2
    return
  }

  if (w.buffer.has('jump', window) && p.rooted === 0) {
    // 命中后可以用跳跃取消后摇，这是挑飞后追击的关键
    const hitCancel = !!def && p.move !== 'slam' && p.move !== 'whirl' && p.hasHit && p.moveFrame > def.startup
    if ((!def || hitCancel) && tryJump(w)) return
  }

  if (trySkills(w, dir)) return
  if (def && p.moveFrame < def.cancelFrom) return
  if (!w.buffer.has('attack', window)) return

  // 技能收招后可以直接接第一段普攻
  const chain = (first: MoveId) => (p.move && !(p.move in skills) ? lightChain[p.move] : first)
  let next: MoveId | undefined
  // 奔跑中出手是突刺；被缠住双脚时冲不出去
  if (p.grounded) next = chain(p.running && p.rooted === 0 ? 'thrust' : 'light1')
  else if (input.held.has('down') && p.move !== 'slam') next = 'slam'
  // 龙鸢四件：打完一轮，接着从头再来一轮
  else if (!p.airChainUsed) next = p.move === 'air3' && w.craft.ready ? 'air1' : chain('air1')
  if (!next) return
  w.buffer.consume('attack')
  startMove(w, next, dir)
}

function tryJump(w: World): boolean {
  const p = w.player
  const j = w.tuning.jump
  const fromGround = p.grounded || p.coyote > 0
  if (!fromGround && p.airJumpsLeft <= 0) return false

  // 二段跳沿用同一重力，只按目标高度换算起跳速度
  const { gravity, velocity } = jumpPhysics(j.height, j.apexFrames)
  p.vy = fromGround ? -velocity : -Math.sqrt(2 * gravity * j.airJumpHeight)
  if (!fromGround) {
    p.airJumpsLeft--
    hopUp(w)
  }
  p.grounded = false
  p.coyote = 0
  p.jumpRising = true
  p.airChainUsed = false
  endMove(w)
  w.buffer.consume('jump')
  w.emit({ type: 'jump', air: !fromGround, x: p.x, y: p.y })
  if (!fromGround && w.boon('leap')) nova(w, 'leap', 120, { damage: 26, knockX: 2, knockY: -7 }, true)
  return true
}

function tryDodge(w: World, dir: number): boolean {
  const p = w.player
  // 沙燕四件：离地时多出来的那一次，不用等冷却
  const spare = !p.grounded && spareDash(w)
  if ((p.dodgeCooldown > 0 && !spare) || p.rooted > 0 || (!p.grounded && p.airDodged && !spare)) return false
  if (p.move) {
    const def = w.moves[p.move]
    // 普攻除了判定帧都能取消成闪身，技能要等到取消帧
    const free = p.move in skills || p.move === 'slam' ? p.moveFrame >= def.cancelFrom : !isActive(def, p.moveFrame)
    if (!free) return false
  }
  endMove(w)
  feather(w)
  if (w.boon('feint')) w.feint = FEINT_FRAMES
  w.buffer.consume('dodge')
  p.dodge = 1
  p.mired = mired(w)
  p.perfected = false
  p.running = false
  p.jumpRising = false
  // 不按方向时向后撤步，保持面朝敌人
  p.dodgeDir = (dir || -p.facing) as Facing
  p.dodgeCooldown = Math.round(w.tuning.dodge.cooldown * (w.sets.shroom >= 2 ? 1 - setPower.shroom.dodge : 1))
  if (dir !== 0) p.facing = dir as Facing
  if (!p.grounded) {
    if (spare) w.craft.dashed = true
    p.airDodged = true
    p.vy = Math.min(0, p.vy) * 0.3
  }
  w.emit({ type: 'dodge', x: p.x, y: p.y, dir: p.dodgeDir })
  return true
}

function stepDodge(w: World, input: InputFrame) {
  const p = w.player
  const { frames, speed } = w.tuning.dodge
  // 后半段减速，收尾时可以立刻接攻击
  const t = p.dodge / frames
  p.vx = p.dodgeDir * speed * (t < 0.6 ? 1 : 1.6 - t) * (p.mired ? INK_DODGE : 1)
  coast(w, false)
  if (++p.dodge > frames) {
    p.dodge = 0
    p.vx *= 0.4
    tryActions(w, input, 0)
  }
}

export function struggle(w: World, input: InputFrame) {
  const p = w.player
  if (p.rooted === 0) return
  for (const b of input.pressed) if (b === 'left' || b === 'right') p.rooted = Math.max(1, p.rooted - 11)
}

export function unroot(w: World) {
  if (w.player.rooted === 0) return
  w.player.rooted = 0
  w.emit({ type: 'unrooted', x: w.player.x })
}

/** 看破一次回多少灵力 */
const PERFECT_MP = 10

/** 小怪的攻击碰到玩家 */
export function hurtPlayer(w: World, hit: PlayerHit, dir: Facing): HurtResult {
  const p = w.player
  const { dodge, foe } = w.tuning
  const { inner } = w.hero
  if (p.dead > 0) return 'immune'
  if (p.dodge > 0 && p.dodge <= dodge.invincible) {
    if (p.dodge <= dodge.perfect + inner.insight * innerPower.insight.frames && !p.perfected) {
      p.perfected = true
      // 心眼练满，看破后马上能再闪
      if (inner.insight >= MAX_INNER) p.dodgeCooldown = 0
      w.slow = SLOW_FRAMES
      if (w.sets.shroom >= 4) w.edge = setPower.shroom.edgeFrames
      w.hero.fury = Math.min(MAX_FURY, w.hero.fury + 15)
      gainMp(w, PERFECT_MP + inner.yield * innerPower.yield.mp)
      w.emit({ type: 'perfect', x: p.x, y: p.y })
      if (w.boon('gale')) nova(w, 'gale', 230, { damage: boonPower.gale.damage * w.boon('gale'), knockX: 3, knockY: -13 })
    }
    return 'dodged'
  }
  if (p.invuln > 0) return 'immune'
  const def = p.move ? w.moves[p.move] : null
  const committed = !!def && p.moveFrame <= def.startup + def.active
  // 筋斗云和擎天柱施放期间无敌
  if (committed && (p.move === 'cloud' || p.move === 'pillar')) return 'immune'
  if (isSlipping(w)) return 'immune'
  if (w.ward) {
    w.ward = false
    w.wardClock = 0
    p.invuln = 30
    w.emit({ type: 'wardBreak', x: p.x, y: p.y })
    return 'dodged'
  }
  if (w.form) return hurtForm(w, w.form, hit, dir)
  // 风火棍转起来不会被打断，只受一半伤害
  const spinning = committed && p.move === 'whirl' && p.moveFrame > def!.startup
  // 镇石四件套：轻击打不断动作，体力过半以下更耐打
  const rocky = w.sets.brute >= 4
  // 撼岳练到第 3 重，蓄力时只掉血、不会被打断
  const steadfast = charging(w) && w.hero.ranks.cleave >= 3 && !hit.root
  const armored = spinning || steadfast || (rocky && !hit.root && hit.damage <= 9)
  // 护体：体力还足的时候少受些伤
  const husk = p.hp > w.maxHp * innerPower.husk.above ? 1 - inner.husk * innerPower.husk.guard : 1
  const guard = husk * (1 - w.stats.guard) * (rocky && p.hp < w.maxHp / 2 ? 1 - setPower.brute.low : 1) * (spinning ? 0.5 : 1)

  const damage = Math.max(1, Math.round(hit.damage * foe.damageScale * (w.stage.power?.damage ?? 1) * guard))
  if (!w.immortal) p.hp = Math.max(0, p.hp - damage)
  if (w.run) w.run.damageTaken += damage
  w.emit({ type: 'playerHit', x: p.x, y: p.y - 44, damage, dir })
  w.combo.linger = Math.min(w.combo.linger, 24)
  p.hitstop = armored ? 2 : Math.min(9, 4 + Math.round(damage / 5))
  if (p.hp <= 0 && w.boon('undying')) {
    // 生死簿上的名字已经勾掉了：原地站起来，只灵一次
    delete w.dive!.boons.undying
    w.dive!.spent.push('undying')
    p.hp = Math.round(w.maxHp * boonPower.undying.heal)
    knock(w, dir, 0, 0)
    p.rooted = 0
    p.invuln = 110
    w.slow = SLOW_FRAMES
    w.emit({ type: 'undying', x: p.x, y: p.y })
    nova(w, 'undying', 260, { damage: 90, knockX: 8, knockY: -11 })
    return 'hit'
  }
  if (p.hp > 0 && w.boon('thorns')) nova(w, 'thorns', 165, { damage: (boonPower.thorns.damage + damage * boonPower.thorns.back) * w.boon('thorns'), knockX: 6, knockY: -6 })
  if (p.hp <= 0) {
    knock(w, dir, 5, -7)
    p.rooted = 0
    p.dead = DEATH_FRAMES
    w.emit({ type: 'playerDown', x: p.x })
    return 'hit'
  }
  if (armored) {
    p.invuln = 12
    return 'hit'
  }

  fumble(w)
  if (hit.root) {
    endMove(w)
    p.vx = 0
    p.rooted = hit.root
    p.hurt = hit.stun
    // 被缠住后很快就能再次受伤，这才有威胁
    p.invuln = 16
    w.emit({ type: 'rooted', x: p.x })
    return 'hit'
  }
  knock(w, dir, p.rooted > 0 ? 0 : hit.knockX * (w.sets.catfish >= 2 ? 1 - setPower.catfish.knock : 1), p.rooted > 0 ? 0 : hit.knockY)
  p.hurt = hit.stun
  // 连招的前几下不给喘息，后面的才接得上
  p.invuln = hit.chain ? 0 : hit.grab ? 4 : 42
  if (hit.grab) w.emit({ type: 'hooked', x: p.x })
  return 'hit'
}

/** 慢慢磨掉体力，不打断动作，闪身也躲不开。陷在黑风里用 */
export function sap(w: World, base: number) {
  const p = w.player
  if (p.dead > 0) return
  const damage = Math.max(1, Math.round(base * w.tuning.foe.damageScale * (w.stage.power?.damage ?? 1) * (1 - w.stats.guard)))
  if (!w.immortal) p.hp = Math.max(0, p.hp - damage)
  if (w.run) w.run.damageTaken += damage
  w.emit({ type: 'playerHit', x: p.x, y: p.y - 44, damage, dir: 1 })
  if (p.hp > 0) return
  knock(w, 1, 5, -7)
  p.rooted = 0
  p.dead = DEATH_FRAMES
  w.emit({ type: 'playerDown', x: p.x })
}

function knock(w: World, dir: Facing, kx: number, ky: number) {
  const p = w.player
  endMove(w)
  p.dodge = 0
  p.running = false
  p.jumpRising = false
  p.facing = -dir as Facing
  p.vx = kx * dir
  if (ky < 0 || !p.grounded) {
    p.vy = Math.min(ky, -2)
    p.grounded = false
  }
}
