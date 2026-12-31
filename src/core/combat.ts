import { hunt } from './feats'
import { attackPhase, daze, interrupt, isExposed, isShut } from './ai'
import { frailty, planted, tips } from './bamboo'
import { cornered, counter, rally, staunch } from './brains'
import { atLevel, boonPower } from './boons'
import { enemyDefs, type Enemy } from './enemies'
import { blast, REFUND_TIMES } from './foe-attacks'
import { breakVeil, dispel } from './foes'
import { onWingHit } from './form-swallow'
import { AMBUSH } from './forms'
import { setPower } from './gear'
import { clamp, overlaps, type Facing, type Rect } from './geometry'
import { fallFlat } from './guards'
import { callWyrm, inGilt, staffEdge } from './heirlooms'
import { isFormMove, isStoneMove, type HitSpec, type MoveDef, type MoveId } from './moves'
import { innerPower, MAX_INNER } from './inner'
import { claim, dropDew, dropLoot, gainMp, gainSand, gainXp, mend, shedDew } from './rewards'
import { brimming, lingering, sprout } from './ridge-gear'
import { MAX_FURY, perkPower, rankPower, skillIds, skills, type SkillId } from './skills'
import { hurtbox, isDead, isFlat, RESPAWN_FRAMES, untouchable } from './state'
import { burstBag, holdsBag } from './weasel'
import type { World } from './world'
import { takeOff } from './soar'
import { gatherTo, liftOf } from './stunts'
import { isRinged, spoil } from './wyrm'

/** 洞里小怪多，经验减半 */
const DEEP_XP = 0.5
/** 灼烧的总帧数和每跳间隔 */
const BURN_FRAMES = 150
/** 变身以后也算轻的几招 */
const nimble: ReadonlySet<MoveId> = new Set<MoveId>(['wing1', 'wing2', 'wingSnip'])
/** 一路贯穿的招，冲势不断 */
const piercing: ReadonlySet<MoveId> = new Set<MoveId>(['thrust', 'stoneRush', 'wingSkim', 'wingGale'])
/** 蓑衣鹭架不住的重招 */
const isHeavy = (move: MoveId, final: boolean) => move in skills || (isFormMove(move) && !nimble.has(move)) || move === 'light5' || move === 'thrust' || move === 'slam' || (move === 'air3' && final)

/** 多段招式中间几下的分量。pull 是顺着出手方向带多远 */
export const tickSpec = (def: MoveDef, pull: number): HitSpec => ({
  damage: def.tickDamage, hitstop: def.tickStop, hitstun: def.hitGap + 18, shake: Math.min(def.shake, 1.6),
  knockX: pull, knockY: 0, airKnockX: pull, airKnockY: -2.6,
})

export function resolveMelee(w: World) {
  const p = w.player
  const box = w.playerHitbox
  if (!p.move || !box || p.hitstop > 0) return
  const move = p.move
  const def = w.moves[move]
  const edge = staffEdge(w, move)

  for (const e of w.enemies) {
    if (untouchable(e) || !overlaps(box, hurtbox(e))) continue
    const log = w.hitLog.get(e.id) ?? { count: 0, frame: -Infinity }
    if (log.count >= def.hits || p.moveFrame - log.frame < def.hitGap) continue
    const finishing = def.finishAt > 0 && p.moveFrame >= def.finishAt
    if (def.finishAt > 0 && !finishing && log.count >= def.hits - 1) continue

    // 最后一段，或者判定即将结束来不及再打一段，都按收尾处理
    const final = def.finishAt > 0 ? finishing : log.count + 1 === def.hits || p.moveFrame + def.hitGap > def.startup + def.active
    w.hitLog.set(e.id, { count: final ? def.hits : log.count + 1, frame: p.moveFrame })

    // 多段的中间几下把敌人拢在身前，保证后续打得中
    const spec = final ? def : tickSpec(def, move === 'whirl' ? clamp((p.x + p.facing * 40 - e.x) * 0.14, -6, 6) * p.facing : move === 'chase' ? gatherTo(w, e) : 1.2)
    if (move === 'chase' && !final) spec.airKnockY = liftOf(e)
    applyHit(w, e, { ...spec, damage: spec.damage * edge }, p.facing, move, box, final)

    // 突刺一路贯穿，后面几个只略顿一下，冲势不断
    const stop = piercing.has(move) && p.hasHit ? 2 : final ? def.hitstop : def.tickStop
    if (w.form?.kind === 'swallow') onWingHit(w, w.form, e)
    if (!p.hasHit) onFirstHit(w, move)
    p.hasHit = true
    p.hitstop = Math.max(p.hitstop, Math.round(stop * w.tuning.combat.hitstopScale))
    if (!p.grounded && def.selfLift) {
      p.vy = -def.selfLift
      p.jumpRising = false
    }
  }
}

function onFirstHit(w: World, move: MoveId) {
  const h = w.hero
  if (move === 'launcher' && h.ranks.launcher >= 3) gainMp(w, perkPower.launcher.mp)
  if (move === 'cloud' && h.ranks.cloud >= 5) h.cooldowns.cloud = Math.floor(h.cooldowns.cloud * (1 - perkPower.cloud.refund))
}

/** 蓑衣鹭正面架招：轻击只擦破点皮，架住三下就反击；重招和技能能破开架势 */
function parried(w: World, e: Enemy, dir: Facing, move: MoveId, final: boolean, box: Rect): boolean {
  if (e.kind !== 'heron' || !w.aggro || e.state !== 'idle' || e.act || !e.grounded || e.bound > 0 || e.dizzy > 0 || e.facing !== -dir) return false
  const y = e.y - 62
  if (isHeavy(move, final)) {
    e.blocks = 0
    e.dizzy = 90
    w.emit({ type: 'guardBreak', x: e.x, y })
    return false
  }
  e.calm = 0
  e.hitstop = Math.max(e.hitstop, 4)
  e.vx = dir * 2.2
  w.combo.linger = Math.max(w.combo.linger, 40)
  w.emit({ type: 'block', enemy: e.id, x: Math.max(box.x, Math.min(box.x + box.w, e.x - dir * 24)), y, dir })
  if (++e.blocks >= 3) counter(w, e)
  return true
}

export function applyHit(w: World, e: Enemy, spec: HitSpec, dir: Facing, move: MoveId, box: Rect, final: boolean, foe = false) {
  // 幻身一碰就散；碰到真身则蜃景破灭
  if (e.phantom) {
    dispel(w, e)
    return
  }
  if (e.veil > 0) breakVeil(w, e)
  if (!foe && parried(w, e, dir, move, final, box)) return
  const c = w.tuning.combat
  const s = w.tuning.skill
  const { ranks, inner } = w.hero
  const bound = e.bound > 0
  const airborne = !e.grounded
  const weight = enemyDefs[e.kind].weight
  const kx = ((airborne ? spec.airKnockX : spec.knockX) * c.knockbackScale * dir) / weight
  // 重的小怪也要能被挑起来，纵向只打折一半
  const ky = ((airborne ? spec.airKnockY : spec.knockY) * c.knockbackScale) / (1 + (weight - 1) / 2)

  let power = move in skills ? rankPower(ranks[move as SkillId]) : 1
  if (bound) power *= s.boundBonus + (ranks.bind >= 5 ? perkPower.bind.damage : 0)
  if (e.dizzy > 0) power *= 1.5
  const exposed = isExposed(e)
  if (exposed) power *= 1.35
  const shut = isShut(e)
  if (shut) power *= 0.3
  if (inGilt(w, e)) power *= 1 + setPower.tadpole.hurt
  power *= frailty(e)
  let crit = false
  let ambush = false
  // 妖怪之间的误伤和落石，要跟得上无底洞里越来越厚的体力
  if (foe && w.dive) power *= w.stage.power?.hp ?? 1
  if (!foe) {
    power *= (1 + w.stats.attack) * (w.edge > 0 ? 1 + setPower.shroom.edge : 1) * (airborne && w.sets.puffer >= 2 ? 1 + setPower.puffer.air : 1)
    if (move in skills && w.sets.copycat >= 2) power *= 1 + setPower.copycat.skill
    power *= brimming(w)
    if (w.boon('giant')) power *= 1 + boonPower.giant.damage
    if (w.boon('brink') && w.player.hp < w.maxHp / 2) power *= 1 + w.boon('brink') * boonPower.brink.damage
    // 乘隙：收招不及、晕眩、露出空当的敌人
    if (inner.gap && (exposed || e.dizzy > 0 || attackPhase(e)?.phase === 'recovery')) power *= 1 + inner.gap * innerPower.gap.damage
    // 叠浪：连击越长越重
    if (inner.surge) power *= 1 + inner.surge * innerPower.surge.damage * Math.min(innerPower.surge.most, Math.floor(w.combo.hits / innerPower.surge.every))
    ambush = !!w.form?.ambush && move === w.player.move
    if (ambush) power *= AMBUSH
    const feint = w.feinted && move === w.player.move
    if (feint) power *= 1 + w.boon('feint') * boonPower.feint.damage
    const chance = w.stats.crit + w.boon('eyes') * boonPower.eyes.crit
    crit = (chance > 0 && w.lucky() < chance) || feint
    if (crit) power *= 1.5 + w.stats.critDamage
    if (crit && w.boon('eyes')) for (const id of skillIds) w.hero.cooldowns[id] = Math.max(0, w.hero.cooldowns[id] - boonPower.eyes.cooldown)
  }
  const damage = Math.max(1, Math.round(spec.damage * power))

  // 灯罩碎掉之前，体力和动作都不受影响
  const soaked = e.shield > 0
  if (soaked) {
    e.shield = Math.max(0, e.shield - damage * (move in skills || isStoneMove(move) ? 1.5 : 1))
    if (e.shield === 0) w.emit({ type: 'shieldBreak', x: e.x, y: e.y })
  } else e.hp -= damage
  e.calm = 0
  // 有体力关口的 Boss 身形太重，打不出硬直；关口没闯完之前也不会倒下
  const hulk = !!enemyDefs[e.kind].gates
  if (staunch(w, e)) e.hp = Math.max(1, e.hp)
  // 点睛的金环亮着，哪怕只是蹭到一下，这一笔也歪了
  const spoilt = !foe && isRinged(e)
  if (!foe && w.dive && !e.dying) {
    // 收妖葫芦：剩下一口气的小怪直接收走
    if (w.boon('reap') && !enemyDefs[e.kind].boss && e.hp > 0 && !soaked && e.hp < e.maxHp * atLevel(boonPower.reap.life, w.boon('reap'))) {
      e.hp = 0
      w.emit({ type: 'reap', x: e.x, y: e.y })
    }
    if (w.boon('burn') && e.hp > 0 && w.lucky() < boonPower.burn.chance) {
      if (e.burn <= 0) w.emit({ type: 'ignite', x: e.x, y: e.y })
      e.burn = BURN_FRAMES
    }
  }
  const lethal = e.hp <= 0 && !e.dying
  if (!foe) {
    w.combo = { hits: w.combo.hits + 1, damage: w.combo.damage + damage, linger: c.comboWindow + lingering(w) }
    callWyrm(w)
    if (!(move in skills)) gainMp(w, s.mpOnHit)
    // 绝技本身不攒怒气，避免无限循环
    if (move !== 'pillar' && !w.form) w.hero.fury = Math.min(MAX_FURY, w.hero.fury + s.furyOnHit * (final ? 1 : 0.4) * (1 + w.stats.rage))
    if (w.boon('drain') && w.combo.hits % boonPower.drain.every === 0) mend(w, w.maxHp * atLevel(boonPower.drain.heal, w.boon('drain')))
    drink(w, damage)
  }

  // 霸体：韧性打空前只掉血、不后退、不中断出招。技能削韧更快，绝技直接击破
  const { boss, poise } = enemyDefs[e.kind]
  // 漏着气乱窜的时候打不停它
  let armored = soaked || (!!e.loose && !lethal)
  if (poise > 0 && !soaked && !spoilt && w.aggro && !bound && !lethal && e.dizzy === 0 && (e.grounded || boss) && (e.state === 'idle' || (e.state === 'down' && planted(e)))) {
    const steady = e.steady > 0 ? 0.25 : 1
    // 门神埋头补画时下盘不稳，一挑就起
    const uprooted = (e.act === 'repaint' && move === 'launcher') || tips(e, move, foe)
    e.poise -= (move === 'pillar' && steady === 1) || uprooted ? Infinity : damage * (foe ? 1 : 1 + inner.weight * innerPower.weight.poise) * (move in skills || isStoneMove(move) ? 1.7 : 1) * (exposed ? 1.5 : 1) * steady
    armored = e.poise > 0
    if (armored && move === 'launcher' && !foe && planted(e)) w.emit({ type: 'planted', x: e.x, y: e.y })
    if (!armored) {
      e.poise = poise
      w.emit({ type: 'poiseBreak', x: e.x, y: e.y })
      if (!foe) sprout(w, e.x)
      // Boss 被破防后会晕一阵，这是最好的输出机会
      if (hulk) interrupt(e, 36)
      if (boss) {
        daze(w, e, Math.round((hulk ? 160 : 200) * (inner.weight >= MAX_INNER ? 1 + innerPower.weight.daze : 1)))
        // Boss 战里没有小怪可打，灵力从这里来
        if (w.run) dropDew(w, e.x, e.y - 60)
      }
    }
  }
  e.hitstop = Math.max(e.hitstop, Math.round(spec.hitstop * c.hitstopScale * (armored ? 0.5 : 1)))
  if (boss && !e.rage && !e.flees && !lethal && e.hp < e.maxHp / 2) {
    e.rage = true
    w.emit({ type: 'rage', kind: e.kind, x: e.x, y: e.y })
  }

  const hurt = hurtbox(e)
  w.emit({
    type: 'hit', move, enemy: e.id, kind: e.kind, damage, dir, final, bound, foe, armored, crit, soak: soaked ? 'shield' : shut ? 'shell' : null, ambush, shake: spec.shake * c.shakeScale,
    x: (Math.max(box.x, hurt.x) + Math.min(box.x + box.w, hurt.x + hurt.w)) / 2,
    y: (Math.max(box.y, hurt.y) + Math.min(box.y + box.h, hurt.y + hurt.h)) / 2,
  })

  if (hulk && !lethal) {
    if (spoilt) spoil(w, e)
    else if (cornered(w, e)) rally(w, e)
    return
  }
  // 皮囊正鼓着，从背后来一下就破了
  if (!foe && !lethal && holdsBag(e) && dir === e.facing) {
    burstBag(w, e)
    return
  }
  if (armored) return
  e.facing = -dir as Facing
  interrupt(e, 36)
  e.alert = w.aggro
  if (bound && !lethal) {
    e.storedX += kx * 0.55
    e.storedY += ky * 0.55
    return
  }

  e.state = 'stun'
  e.stun = Math.round(spec.hitstun * c.hitstunScale)
  e.vx = kx
  e.bounced = false
  e.plunge = move === 'chase' && final && airborne && ky > 0
  if (airborne || ky < 0) {
    if (e.kind === 'bamboo' && !airborne) w.emit({ type: 'splay', x: e.x, y: e.y })
    e.vy = ky
    e.grounded = false
    e.juggle++
  }
  // 缠藤四件套：升到半空后被藤丝缠住
  if (move === 'launcher' && w.sets.vine >= 4 && !boss) e.snag = 16
  if (lethal) kill(w, e, dir)
}

/** 打出去的伤害化成体力：装备的伤害回复和嗜血合在一起，每秒有上限 */
function drink(w: World, damage: number) {
  const { leech } = innerPower.thirst
  const rate = w.stats.leech + atLevel(leech, w.hero.inner.thirst)
  if (rate <= 0 || w.player.dead > 0) return
  const amount = Math.min(damage * rate, w.sip * w.maxHp, w.maxHp - w.player.hp)
  w.player.hp += amount
  w.sip -= amount / w.maxHp
}

/** 追上了偷油鼠：连本带利讨回来 */
function refund(w: World, e: Enemy) {
  const { what, amount } = e.loot!
  e.loot = null
  const most = what === 'fury' ? MAX_FURY : w.maxMp
  w.hero[what] = Math.min(most, w.hero[what] + amount * REFUND_TIMES)
  w.emit({ type: 'refund', what, amount: Math.round(amount * REFUND_TIMES), x: e.x, y: e.y })
}

export function kill(w: World, e: Enemy, dir: Facing) {
  // 门神的另一扇还在，就先不算倒下，经验和掉落等真正倒下时再给
  if (fallFlat(w, e)) return
  // 岭上露一面的断线鸢只是被打跑了，经验、灵砂和图谱都不算
  if (takeOff(w, e)) return
  const { xp, boss, bounty } = enemyDefs[e.kind]
  if (boss) {
    // Boss 倒下，帮手随之溃散，并给一段慢动作
    w.slow = 90
    w.shots = []
    w.bolts = []
    w.wyrm = null
    w.spool = null
    w.emit({ type: 'bossDown', kind: e.kind, x: e.x, y: e.y })
    for (const o of w.enemies) {
      if (o === e || o.state === 'dead') continue
      Object.assign(o, { state: 'dead', deadTimer: RESPAWN_FRAMES, act: null, dying: true })
      w.emit({ type: 'vanish', kind: o.kind, x: o.x, y: o.y })
    }
  }
  e.dying = true
  e.bound = 0
  // 早就躺平了的原地散掉；其余的最后一击一定打飞，落地才消散
  const flat = isFlat(e)
  if (flat) Object.assign(e, { state: 'dead', outline: 0, deadTimer: RESPAWN_FRAMES })
  else {
    e.grounded = false
    // 赶月的最后一棍照样往下砸，落地再散
    if (!e.plunge) {
      e.vy = Math.min(e.vy, -7)
      e.vx = Math.max(Math.abs(e.vx), 4.5) * dir
    }
  }
  w.emit({ type: 'kill', kind: e.kind, x: e.x, y: e.y, xp })
  if (flat) w.emit({ type: 'vanish', kind: e.kind, x: e.x, y: e.y })
  if (e.loot) refund(w, e)
  if (w.run) w.run.kills++
  if (w.sets.rat >= 2) gainMp(w, setPower.rat.mp)
  shedDew(w, e)
  gainXp(w, w.dive ? xp * DEEP_XP : xp)
  if (claim(w, e.kind)) {
    // 练武场里的不算数
    if (w.run) hunt(w, e.kind)
    gainSand(w, Math.round(bounty * (e.elite ? 2 : 1) * w.greed), e.x, e.y - 40)
    dropLoot(w, e)
  }
  // 撑灯的一倒，同伙身上的灯罩全碎
  if (e.kind === 'lotus' && !w.enemies.some((o) => o !== e && o.kind === 'lotus' && !isDead(o) && !o.dying)) {
    for (const o of w.enemies) {
      if (o.shield <= 0) continue
      o.shield = 0
      w.emit({ type: 'shieldBreak', x: o.x, y: o.y })
    }
  }
  if (w.sets.puffer >= 4 && !boss && e.kind !== 'puffer') blast(w, e.x, e.y - 40, false, 'light1', 40, 105)
  // 两扇都倒了，地上那圈轮廓再也没人来补
  for (const o of w.enemies) if (isFlat(o) && o.mate === e.id) kill(w, o, dir)
}
