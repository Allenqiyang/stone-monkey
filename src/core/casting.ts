import { interrupt } from './ai'
import { staunch } from './brains'
import { BOLT_HALF } from './attacks'
import { atLevel, boonPower, type BoonId } from './boons'
import { applyHit, kill } from './combat'
import { enemyDefs } from './enemies'
import { cutStrings } from './flyer'
import { stomp } from './form-brute'
import { pullSpool } from './kite'
import { blast } from './foe-attacks'
import { breakVeil, dispel } from './foes'
import { setPower } from './gear'
import { clamp, overlaps, placeBox, type Facing, type Rect } from './geometry'
import { castDoor, castShade, stepSetWyrm, stepShade } from './heirlooms'
import type { MoveId } from './moves'
import { innerBlock, innerCost, innerPower, LEECH_CAP, noInner, type InnerId } from './inner'
import { startMove, unroot } from './player'
import { pound } from './puddles'
import { gainMp } from './rewards'
import { stepForm } from './shapeshift'
import { freeRank, perkPower, rankPower, skillIds, skills, upgradeBlock, type SkillId } from './skills'
import { BIND_FRAMES, GROUND_Y, hurtbox, isDead, MIRAGE_LIFE, PILLAR_FALL, untouchable, WARD_FRAMES, type DenyReason, type Entity } from './state'
import { canChase, liftNearby, quakeDown, startChase } from './stunts'
import type { World } from './world'

const BURN_GAP = 25
/** 主页和练武场是练手的地方，灵力照旧自己回，每帧这么多 */
const REST_REGEN = 0.12

export function upgradeSkill(w: World, id: SkillId): boolean {
  if (upgradeBlock(w.hero, id)) return false
  w.hero.points--
  w.hero.ranks[id]++
  return true
}

export function upgradeInner(w: World, id: InnerId): boolean {
  const { hero } = w
  if (innerBlock(hero, id)) return false
  hero.points -= innerCost(hero.inner[id])
  // 上限高了，体力和灵力不会跟着补，免得反复散功重修来回血
  hero.inner[id]++
  return true
}

/** 散功重修：本事和内功都退回初始，返还等级和战绩给过的全部技能点 */
export function resetSkills(w: World) {
  const { hero, player } = w
  for (const id of skillIds) hero.ranks[id] = freeRank(id)
  hero.inner = noInner()
  hero.points = hero.level - 1 + hero.bonus
  player.hp = Math.min(player.hp, w.maxHp)
  hero.mp = Math.min(hero.mp, w.maxMp)
}

export function stepResources(w: World) {
  const h = w.hero
  const { inner } = h
  const { mpRegen } = w.tuning.skill
  gainMp(w, ((w.run ? mpRegen : Math.max(mpRegen, REST_REGEN)) + (inner.breath * innerPower.breath.mp) / 60) * w.clarity)
  // 生息：体力自己往回长
  if (inner.renew > 0 && w.player.dead === 0) w.player.hp = Math.min(w.maxHp, w.player.hp + (w.maxHp * inner.renew * innerPower.renew.hp) / 60)
  w.sip = Math.min(LEECH_CAP, w.sip + LEECH_CAP / 60)
  if (w.edge > 0) w.edge--
  if (w.feint > 0) w.feint--
  stepForm(w)
  if (w.sets.lotus >= 4 && !w.ward && w.player.dead === 0 && ++w.wardClock >= WARD_FRAMES) {
    w.ward = true
    w.emit({ type: 'ward', x: w.player.x, y: w.player.y })
  }
  for (const id of skillIds) if (h.cooldowns[id] > 0) h.cooldowns[id]--
}

export function castBlock(w: World, id: SkillId): DenyReason | null {
  const h = w.hero
  if (h.ranks[id] === 0) return 'locked'
  if (w.freeCast) return null
  if (h.cooldowns[id] > 0) return 'cooldown'
  if (h.fury < furyOf(w, id)) return 'fury'
  const short = mpOf(w, id) - h.mp
  // 灯油四件套：灵力不够，拿怒气垫上
  return short > 0 && !(w.sets.rat >= 4 && h.fury >= short * setPower.rat.fury) ? 'mp' : null
}

function mpOf(w: World, id: SkillId) {
  return skills[id].mp * w.tuning.skill.costScale * (1 - atLevel(boonPower.pill.save, w.boon('pill')))
}

export function furyOf(w: World, id: SkillId) {
  return skills[id].fury * (w.boon('ease') ? boonPower.ease.fury : 1)
}

export function cooldownOf(w: World, id: SkillId) {
  const short = id === 'cloud' && w.hero.ranks.cloud >= 3 ? 1 - perkPower.cloud.haste : 1
  return Math.round(skills[id].cooldown * short * w.tuning.skill.cooldownScale * (1 - w.stats.haste))
}

export function trySkills(w: World, dir: number): boolean {
  const p = w.player
  const def = p.move ? w.moves[p.move] : null
  for (const id of skillIds) {
    if (!w.buffer.has(id, w.tuning.combat.bufferFrames)) continue
    if (!p.grounded && !skills[id].air) continue
    // 双脚被缠住，跃不起来
    if (id === 'chase' && p.rooted > 0) continue
    const block = castBlock(w, id) ?? (id === 'chase' && !canChase(w) ? 'aloft' : null)
    if (block) {
      w.buffer.consume(id)
      w.emit({ type: 'deny', skill: id, reason: block })
      continue
    }
    // 普攻打中后随时能接技能，技能之间要等到取消帧
    const fromLight = p.move !== null && !(p.move in skills) && p.hasHit
    // 挑山一打中就能接赶月，不用等收招
    const pursue = id === 'chase' && p.move === 'launcher' && p.hasHit
    if (def && !fromLight && !pursue && p.moveFrame < def.cancelFrom) continue
    w.buffer.consume(id)
    p.paid = 0
    if (!w.freeCast) {
      const short = Math.max(0, mpOf(w, id) - w.hero.mp)
      p.paid = mpOf(w, id) - short
      w.hero.mp -= p.paid
      w.hero.fury -= furyOf(w, id) + short * setPower.rat.fury
      w.hero.cooldowns[id] = cooldownOf(w, id)
      if (w.boon('echo') && w.lucky() < atLevel(boonPower.echo.chance, w.boon('echo'))) {
        w.hero.cooldowns[id] = 0
        w.emit({ type: 'echo', skill: id })
      }
    }
    // 筋斗云能挣脱缠绕
    if (id === 'cloud') unroot(w)
    startMove(w, id, dir)
    if (id === 'cloud' && w.sets.clam >= 4) addEntity(w, 'mirage', p.x, p.y, 0, MIRAGE_LIFE, 1)
    if (id === 'launcher') tug(w)
    if (id === 'chase') startChase(w)
    castShade(w, id)
    for (let i = 0; i < atLevel(boonPower.hair.clones, w.boon('hair')); i++) addEntity(w, 'clone', p.x - p.facing * (30 + i * 18), p.y, -6 - i * 6, 52, 1)
    w.emit({ type: 'cast', skill: id, x: p.x, y: p.y })
    return true
  }
  return false
}

/** 技能本体之外的效果，在指定帧触发 */
export function fireSkill(w: World) {
  const p = w.player
  const ranks = w.hero.ranks
  if (!p.move) return
  const at = w.moves[p.move].startup + 1
  if (p.move === 'whirl' && w.boon('embers') && p.moveFrame >= at && p.moveFrame < at + w.moves.whirl.active && (p.moveFrame - at) % 11 === 0) fling(w)
  if (p.moveFrame !== at) return
  if (p.move === 'stone3') {
    stomp(w, 215, 42)
    if (p.y >= GROUND_Y) pound(w, p.x, 215 * w.bulk)
  }
  if (p.move === 'thrust') w.emit({ type: 'thrust', x: p.x, y: p.y, dir: p.facing, speed: Math.abs(p.vx) })

  if (p.move === 'cleave') quakeDown(w)
  else if (p.move === 'chase') liftNearby(w)
  else if (p.move === 'clones') {
    const count = perkPower.clones.count[ranks.clones >= 5 ? 2 : ranks.clones >= 3 ? 1 : 0] + (w.sets.clam >= 4 ? setPower.clam.clones : 0)
    for (let i = 0; i < count; i++) {
      addEntity(w, 'clone', p.x - p.facing * (26 + (i % 3) * 20), p.y, -1 - i * 5, 52, 1)
    }
  } else if (p.move === 'bind') {
    const area = placeBox(w.moves.bind.hitbox, p.x, p.y, p.facing)
    const base = Math.round(BIND_FRAMES * (ranks.bind >= 3 ? 1 + perkPower.bind.time : 1) * (w.sets.vine >= 2 ? 1 + setPower.vine.bind : 1))
    for (const e of w.enemies) {
      if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
      if (e.phantom) {
        dispel(w, e)
        continue
      }
      if (e.veil > 0) breakVeil(w, e)
      e.bound = enemyDefs[e.kind].boss ? Math.round(base / 2) : base
      interrupt(e, 40)
      e.storedX = e.storedY = 0
      w.emit({ type: 'bound', x: e.x, y: e.y })
    }
  } else if (p.move === 'pillar') {
    const scale = ranks.pillar >= 3 ? 1 + perkPower.pillar.range : 1
    addEntity(w, 'pillar', p.x + p.facing * 150, GROUND_Y, 0, 58, scale)
    if (ranks.pillar >= 5) addEntity(w, 'pillar', p.x + p.facing * 330, GROUND_Y, -14, 58, scale)
  } else if ((p.move === 'launcher' && ranks.launcher >= 5) || p.move === 'light5') {
    shock(w, p.x + p.facing * 90, p.facing, p.move)
    if (p.move === 'light5') {
      ember(w)
      callThunder(w)
      castDoor(w)
    }
  }
}

/** 火尖轮：风火棍转动时朝附近的敌人甩出火团 */
function fling(w: World) {
  const p = w.player
  const near = w.enemies.filter((e) => !untouchable(e) && !e.dying && Math.abs(e.x - p.x) < 520)
  const target = near.length > 0 ? near[Math.floor(w.lucky() * near.length)] : null
  const dx = target ? target.x - p.x : (w.lucky() < 0.5 ? -1 : 1) * 100
  const dy = target ? target.y - 44 - (p.y - 46) : -20
  const len = Math.max(1, Math.hypot(dx, dy))
  w.shots.push({
    id: w.nextId++, owner: -1, act: 'orb', x: p.x, y: p.y - 46, vx: (dx / len) * 10, vy: (dy / len) * 10, lob: false, wave: false, reflected: true, power: 0.5 * (1 + (w.boon('embers') - 1) * boonPower.embers.more) * rankPower(w.hero.ranks.whirl), age: 0,
  })
}

/** 引雷诀：第五棍落下时，劈中身前最近的敌人 */
function callThunder(w: World) {
  const n = w.boon('thunder')
  const p = w.player
  const target = n > 0 && w.enemies
    .filter((e) => !untouchable(e) && !e.dying && !e.phantom && (e.x - p.x) * p.facing > -60 && Math.abs(e.x - p.x) < 360)
    .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
  if (!target) return
  w.emit({ type: 'bolt', x: target.x })
  const area: Rect = { x: target.x - BOLT_HALF, y: -600, w: BOLT_HALF * 2, h: 606 }
  sweep(w, area, target.x, { damage: boonPower.thunder.damage * (1 + (n - 1) * boonPower.thunder.more), knockY: -8 }, 'light5')
}

/** 一片范围里的敌人都挨一下，朝两边震开 */
export function sweep(w: World, area: Rect, x: number, hit: { damage: number; knockX?: number; knockY?: number }, move: MoveId) {
  const { damage, knockX = 4, knockY = -9 } = hit
  for (const e of [...w.enemies]) {
    if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
    applyHit(w, e, { damage, hitstop: 5, hitstun: 42, knockX, knockY, airKnockX: knockX, airKnockY: -7, shake: 5 }, e.x >= x ? 1 : -1, move, area, true)
  }
}

/** 机缘带来的一圈气劲，以玩家为中心 */
export function nova(w: World, boon: BoonId, reach: number, hit: { damage: number; knockX?: number; knockY?: number }, low = false) {
  const p = w.player
  w.emit({ type: 'nova', boon, x: p.x, y: p.y, reach })
  sweep(w, { x: p.x - reach, y: p.y - (low ? 50 : 170), w: reach * 2, h: low ? 130 : 200 }, p.x, hit, 'slam')
}

/** 三昧真火一跳一跳地烧，不打断动作 */
export function stepBurn(w: World) {
  if (!w.dive) return
  for (const e of w.enemies) {
    if (e.burn <= 0 || isDead(e) || e.dying) continue
    if (--e.burn % BURN_GAP !== 0) continue
    const damage = Math.max(1, Math.round(boonPower.burn.damage * w.boon('burn') * (1 + w.stats.attack)))
    w.emit({ type: 'burn', x: e.x, y: e.y - enemyDefs[e.kind].body.h * 0.6, damage })
    if (e.shield > 0) e.shield = Math.max(0, e.shield - damage)
    else e.hp -= damage
    if (staunch(w, e)) e.hp = Math.max(1, e.hp)
    if (e.hp > 0) continue
    interrupt(e, 0)
    Object.assign(e, { state: 'stun', stun: 30, vx: 0 })
    kill(w, e, e.x >= w.player.x ? 1 : -1)
  }
}

/** 窑火四件套：重击甩出一团火 */
export function ember(w: World) {
  if (w.sets.jar < 4) return
  const p = w.player
  w.shots.push({
    id: w.nextId++, owner: -1, act: 'orb', x: p.x + p.facing * 60, y: p.y - 40, vx: p.facing * 11, vy: 0, lob: false, wave: false, reflected: true, power: 0.75, age: 0,
  })
}

/** 鹭羽四件套：闪身时甩出一道羽刃 */
export function feather(w: World) {
  if (w.sets.heron < 4) return
  const p = w.player
  const target = w.enemies
    .filter((e) => !untouchable(e) && !e.dying && Math.abs(e.x - p.x) < 460)
    .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
  const dx = target ? target.x - p.x : p.facing * 100
  const dy = target ? target.y - 40 - (p.y - 46) : 0
  const len = Math.max(1, Math.hypot(dx, dy))
  w.shots.push({
    id: w.nextId++, owner: -1, act: 'orb', x: p.x, y: p.y - 46, vx: (dx / len) * 13, vy: (dy / len) * 13, lob: false, wave: false, reflected: true, feather: true, power: 0.6, age: 0,
  })
}

/** 沉锚四件套：挑山出手时把前方远处的小怪拽过来，有霸体的拽不动 */
function tug(w: World) {
  if (w.sets.catfish < 4) return
  const p = w.player
  for (const e of w.enemies) {
    const gap = (e.x - p.x) * p.facing
    if (untouchable(e) || e.dying || e.phantom || e.bound > 0 || enemyDefs[e.kind].poise > 0 || gap < 80 || gap > 380 || Math.abs(e.y - p.y) > 120) continue
    interrupt(e, 30)
    e.tug = 7
    w.emit({ type: 'tug', from: p.x, to: e.x, y: p.y - 46 })
  }
}

/** 鸣钟四件套：巨棍落地时荡开钟浪 */
function chime(w: World, x: number, skip: Set<number>) {
  if (w.sets.bell < 4) return
  w.emit({ type: 'chime', x })
  const area: Rect = { x: x - 430, y: -120, w: 860, h: 126 }
  for (const e of w.enemies) {
    if (untouchable(e) || skip.has(e.id) || !overlaps(area, hurtbox(e))) continue
    applyHit(w, e, {
      damage: 45, hitstop: 6, hitstun: 44, knockX: 6, knockY: -10, airKnockX: 6, airKnockY: -7, shake: 5,
    }, e.x >= x ? 1 : -1, 'pillar', area, true)
  }
}

/** 贴地震波，只打地面上的敌人 */
export function shock(w: World, x: number, dir: Facing, move: MoveId) {
  const { y } = w.player
  // 踏地：坠石的震波又宽又重
  const stomp = move === 'slam' ? w.boon('quake') : 0
  const half = 105 + stomp * 65
  const area: Rect = { x: x - half, y: y - 34, w: half * 2, h: 40 }
  w.emit({ type: 'shock', x, y, dir })
  if (stomp) w.emit({ type: 'nova', boon: 'quake', x, y, reach: half })
  for (const e of w.enemies) {
    if (!e.grounded || untouchable(e) || w.hitLog.has(e.id) || !overlaps(area, hurtbox(e))) continue
    // 正面被棍子直接打到的目标交给本体判定，震波只补范围外的
    if (w.playerHitbox && overlaps(w.playerHitbox, hurtbox(e))) continue
    applyHit(w, e, {
      damage: stomp ? 14 + stomp * 22 : 12, hitstop: 5, hitstun: 30, knockX: 2, knockY: stomp ? -10 : -6.5, airKnockX: 2, airKnockY: -5, shake: stomp ? 6 : 3,
    }, dir, move, area, true)
  }
}

function addEntity(w: World, kind: Entity['kind'], x: number, y: number, age: number, life: number, scale: number) {
  w.entities.push({
    id: w.nextId++, kind, x: clamp(x, w.minX, w.maxX), y, facing: w.player.facing, age, life, scale, hit: new Set(),
  })
}

export function stepEntities(w: World) {
  for (const n of w.entities) {
    n.age++
    if (n.kind === 'clone') {
      if (n.age === 0) w.emit({ type: 'cloneSpawn', x: n.x, y: n.y })
      if (n.age <= 0) continue
      n.x += n.facing * 9.5
      // 空中放出的分身会落到地面再冲
      n.y = Math.min(GROUND_Y, n.y + 7)
      entityHit(w, n, placeBox(w.moves.clones.hitbox, n.x, n.y, n.facing), 'clones')
    } else if (n.kind === 'shade') stepShade(w, n)
    else if (n.kind === 'wyrm') stepSetWyrm(w, n)
    else if (n.kind === 'mirage') {
      if (n.age === MIRAGE_LIFE - 1) blast(w, n.x, n.y - 44, false, 'cloud', 44)
    } else if (n.age === PILLAR_FALL) {
      w.emit({ type: 'pillarHit', x: n.x, scale: n.scale })
      const b = w.moves.pillar.hitbox
      if (entityHit(w, n, { x: n.x + b.x * n.scale, y: b.y, w: b.w * n.scale, h: b.h }, 'pillar')) {
        w.player.hitstop = Math.max(w.player.hitstop, 7)
      }
      pound(w, n.x, (b.w / 2) * n.scale)
      chime(w, n.x, n.hit)
    }
  }
  w.entities = w.entities.filter((n) => n.age < n.life && (n.kind === 'wyrm' || (n.x > 0 && n.x < w.stage.width)))
}

function entityHit(w: World, n: Entity, box: Rect, move: MoveId): boolean {
  let any = false
  cutStrings(w, box)
  // 天降巨棍分量重，拔河时一下顶三下
  pullSpool(w, box, move === 'pillar' ? 3 : 1)
  for (const e of w.enemies) {
    if (untouchable(e) || n.hit.has(e.id) || !overlaps(box, hurtbox(e))) continue
    n.hit.add(e.id)
    const dir = move === 'pillar' && e.x !== n.x ? (Math.sign(e.x - n.x) as Facing) : n.facing
    applyHit(w, e, w.moves[move], dir, move, box, true)
    any = true
  }
  return any
}
