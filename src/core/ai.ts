import {
  attacks, DIVE_HEIGHT, DIVE_LOCK, DROP_HEIGHT, DROP_LOCK, DROP_REACH, HOOK_HEIGHT, HOOK_RANGE, QUAKE_REACH, ROOT_FRAMES, SNARE_LOCK, SNARE_RADIUS, type AttackId,
} from './attacks'
import { enemyDefs, type Enemy } from './enemies'
import { approach, clamp, placeBox, type Facing, type Rect } from './geometry'
import type { World } from './world'

const MAX_MELEE = 2
/** 发现玩家后，超过这个距离才会放弃追击 */
const LOSE_RANGE = 640

export type AttackPhase = 'windup' | 'active' | 'recovery'

/** 当前出招阶段和进度，画面表现也用它 */
export function attackPhase(e: Enemy): { phase: AttackPhase; k: number } | null {
  if (!e.act) return null
  const d = attacks[e.act]
  if (e.actFrame <= e.windup) return { phase: 'windup', k: e.actFrame / e.windup }
  const t = e.actFrame - e.windup
  if (t <= d.active) return { phase: 'active', k: t / d.active }
  return { phase: 'recovery', k: clamp((t - d.active) / Math.max(1, d.recovery), 0, 1) }
}

/** 抛锚的判定阶段走到几成时开始收链 */
const HOOK_BACK = 0.56

/** 铁锚此刻飞到哪里。没有抛出时返回 null，画面也用它 */
export function anchorAt(e: Enemy): { x: number; y: number } | null {
  const now = attackPhase(e)
  if (e.act !== 'hook' || now?.phase !== 'active') return null
  // 前一半甩出去，略停一下，再匀速收回。甩出的速度要让人来得及挥棍
  const out = now.k < 0.5 ? 1 - (1 - now.k / 0.5) ** 1.25 : now.k < HOOK_BACK ? 1 : 1 - (now.k - HOOK_BACK) / (1 - HOOK_BACK)
  return { x: e.x + e.facing * (44 + HOOK_RANGE * out), y: e.y - HOOK_HEIGHT }
}

/** 老蜃张着口的时候才打得疼：吞吐、召唤和收招时壳是开的 */
export function isShut(e: Enemy) {
  if (e.kind !== 'clam' || e.dizzy > 0 || e.bound > 0 || e.state !== 'idle') return false
  const now = attackPhase(e)
  if (!now || e.act === 'mirage') return true
  if (e.act === 'summon' || now.phase === 'recovery') return false
  return e.act === 'gulp' || e.act === 'pearls' ? now.phase === 'windup' && now.k < 0.4 : true
}

export function stepAi(w: World, e: Enemy) {
  e.walk = 0
  if (e.kind === 'dummy') return
  if (e.dizzy > 0) return
  if (e.act) {
    runAttack(w, e)
    return
  }
  // 从高处落下的途中不出招
  if (!e.grounded && !enemyDefs[e.kind].hover) return
  if (e.cooldown > 0) e.cooldown--

  const p = w.player
  const dist = Math.abs(p.x - e.x)
  // 关卡锁屏后，场上的小怪都知道玩家在哪
  // 刚变身时小怪把玩家当同伙，Boss 骗不过
  const fooled = w.disguised && !enemyDefs[e.kind].boss
  const sees = w.aggro && p.dead === 0 && !fooled && (w.locked || dist < (e.alert ? LOSE_RANGE : w.tuning.foe.sight))
  if (!sees) {
    e.alert = false
    goHome(e)
    return
  }
  if (!e.alert) {
    e.alert = true
    // 刚发现玩家时先愣一下，不会立刻出手
    e.cooldown = Math.max(e.cooldown, 30)
    w.emit({ type: 'alert', enemy: e.id, x: e.x, y: e.y })
  }

  turnTo(e, p.x > e.x ? 1 : -1)
  const next = e.cooldown === 0 ? choose(w, e, dist) : null
  if (next) begin(w, e, next)
  else wander(w, e, dist)
}

const EDGE_ROOM = 90

/** 倒地起身时的应对，每种小怪各不相同 */
export function rise(w: World, e: Enemy) {
  const p = w.player
  if (!w.aggro || p.dead > 0 || e.kind === 'dummy') return
  e.alert = true
  e.safe = 26
  const away: Facing = e.x >= p.x ? 1 : -1
  if (e.kind === 'shroom') {
    // 气急败坏，起身立刻反扑。蓄力比无敌时间短，乱按打不断，只能闪开
    e.facing = -away as Facing
    if (Math.abs(p.x - e.x) < 220) {
      begin(w, e, 'butt')
      e.windup = 16
    } else e.cooldown = 10
  } else if (e.kind === 'jar') {
    escape(w, e, p.x + away * 330, p.x - away * 330)
    e.cooldown = 24
  } else if (e.kind === 'vine') {
    // 钻地换到玩家背后，再从远处施法
    escape(w, e, p.x - away * 260, p.x + away * 260)
    e.cooldown = 18
  } else if (e.kind === 'lotus') {
    escape(w, e, p.x + away * 360, p.x - away * 360)
    e.cooldown = 30
  } else if (e.kind === 'heron') {
    // 起身先向后跳开，重新架好招
    e.facing = -away as Facing
    e.vx = away * 7
    e.vy = -5
    e.grounded = false
    e.cooldown = 22
  } else e.cooldown = enemyDefs[e.kind].boss ? 14 : 30
}

/** 优先去 first，太靠近场地边缘就换 second */
function escape(w: World, e: Enemy, first: number, second: number) {
  const [lo, hi] = [w.minX + EDGE_ROOM, w.maxX - EDGE_ROOM]
  const inside = (x: number) => x > lo && x < hi
  const from = e.x
  e.x = inside(first) ? first : inside(second) ? second : clamp(first, lo, hi)
  // 从平台上遁走时落回地面
  e.y = 0
  e.grounded = true
  e.vx = 0
  e.facing = w.player.x > e.x ? 1 : -1
  w.emit({ type: 'escape', enemy: e.id, kind: e.kind, from, to: e.x })
}

function goHome(e: Enemy) {
  const gap = e.home - e.x
  if (Math.abs(gap) < 12) return
  const dir: Facing = gap > 0 ? 1 : -1
  e.facing = dir
  e.walk = dir * enemyDefs[e.kind].speed * 0.6
}

/** 笨重的小怪要攒够帧数才能转身，绕到背后就能占便宜 */
function turnTo(e: Enemy, dir: Facing) {
  if (e.facing === dir) {
    e.turning = 0
    return
  }
  if (++e.turning < enemyDefs[e.kind].turnFrames) return
  e.facing = dir
  e.turning = 0
}

function choose(w: World, e: Enemy, dist: number): AttackId | null {
  const p = w.player
  const facingPlayer = (p.x > e.x ? 1 : -1) === e.facing
  const melee = w.enemies.filter((o) => o.act && attacks[o.act].token).length < MAX_MELEE
  switch (e.kind) {
    case 'shroom':
      // 玩家站在高台上时够不着，就在下面等
      if (p.y < e.y - 90) return null
      if (dist >= 225 || !melee || !facingPlayer) return null
      // 负责包抄的先就位再动手
      return flanking(w, e) ? null : 'butt'
    case 'jar':
      // 每三次出手换一次抛射，逼玩家不能只靠原地反弹
      return dist < 500 && facingPlayer ? (e.count % 3 === 2 ? 'volley' : 'orb') : null
    case 'vine':
      if (dist < 118) return melee && facingPlayer ? 'whip' : null
      // 同一时间只允许一株施放，避免无限缠绕
      return dist < 480 && p.rooted === 0 && !w.enemies.some((o) => o.act === 'snare') ? 'snare' : null
    case 'brute':
      if (!facingPlayer || !melee) return null
      if (dist < 128) return 'slam'
      return dist > 190 && dist < 480 && e.count % 2 === 1 ? 'charge' : null
    case 'bell': {
      const life = e.hp / e.maxHp
      if ((life < 0.68 && e.summons === 0) || (life < 0.34 && e.summons === 1)) return 'summon'
      if (dist < 155 && facingPlayer && e.count % 3 !== 2) return 'clap'
      return e.count % 2 === 0 ? 'drop' : 'toll'
    }
    case 'heron':
      if (!facingPlayer || !melee) return null
      if (e.count % 3 === 2) return dist < 380 ? 'dive' : null
      return dist < 165 && p.y > e.y - 100 ? 'peck' : null
    case 'puffer':
      // 伤重后不再滴油，鼓足气追着人炸
      if (e.hp < e.maxHp * 0.5) return dist < 420 ? 'burst' : null
      return dist < 70 ? 'drip' : null
    case 'catfish':
      if (!facingPlayer) return null
      if (dist < 132) return melee ? 'slam' : null
      // 站到高处就勾不着
      return dist > 165 && dist < HOOK_RANGE + 20 && p.y > -60 && !w.enemies.some((o) => o.act === 'hook') ? 'hook' : null
    case 'lotus':
      if (needy(w, e)) return 'bless'
      return dist < 500 && facingPlayer ? 'petal' : null
    case 'clam': {
      if (e.phantom) return e.count === 0 ? 'pearls' : null
      if (e.veil > 0) return e.count % 4 === 0 ? 'pearls' : null
      if (e.rage && e.count % 4 === 3) return 'mirage'
      if (dist < 150) return !facingPlayer ? null : e.count % 3 === 2 ? 'surge' : 'snap'
      if (e.count % 3 === 2) return 'surge'
      return e.count % 3 === 1 || !facingPlayer ? 'pearls' : 'gulp'
    }
    default:
      return null
  }
}

/** 成群的菇伞童里，单数位负责绕背。还没绕到位时返回 true */
function flanking(w: World, e: Enemy) {
  const pack = w.enemies.filter((o) => o.kind === 'shroom' && o.state !== 'dead' && o.alert)
  if (pack.length < 2 || pack.indexOf(e) % 2 === 0) return false
  const dist = Math.abs(e.x - w.player.x)
  return dist < 260 && ((e.x - w.player.x) * w.player.facing > 0 || dist < 70)
}

/** 最需要撑灯的同伙：没有灯罩、没人在照应的，优先体力厚的 */
function needy(w: World, e: Enemy) {
  const taken = w.enemies.filter((o) => o !== e && o.act === 'bless').map((o) => o.ally)
  return w.enemies
    .filter((o) => o !== e && o.state !== 'dead' && !o.dying && !o.phantom && o.shield <= 0 && !['lotus', 'dummy'].includes(o.kind) && !taken.includes(o.id))
    .sort((a, b) => b.maxHp - a.maxHp)[0]
}

function wander(w: World, e: Enemy, dist: number) {
  const toward: Facing = w.player.x > e.x ? 1 : -1
  const { speed } = enemyDefs[e.kind]
  if (e.kind === 'shroom') {
    // 成群时留一半绕到玩家背后，前后夹击
    if (flanking(w, e)) {
      e.walk = -w.player.facing * speed * 1.5
      return
    }
    // 等待出手时在外圈游走，出手前再逼近
    const want = e.cooldown > 0 ? 165 + Math.sin(w.frame * 0.03 + e.id) * 30 : 100
    if (dist > want + 14) e.walk = toward * speed
    else if (dist < want - 26) e.walk = -toward * speed * 0.7
  } else if (e.kind === 'jar' || e.kind === 'lotus') {
    if (dist < 215) e.walk = -toward * speed
    else if (dist > 390) e.walk = toward * speed * 0.8
  } else if (e.kind === 'vine') {
    if (dist > 400) e.walk = toward * speed
  } else if (e.kind === 'heron') {
    // 端着架势踱步，保持在一刺之外
    const want = e.cooldown > 0 ? 140 : 110
    if (dist > want + 16) e.walk = toward * speed
    else if (dist < want - 40) e.walk = -toward * speed * 0.6
  } else if (e.kind === 'puffer') {
    // 飘到玩家头顶，几只之间错开位置
    const gap = w.player.x + ((e.id % 3) - 1) * 52 - e.x
    if (Math.abs(gap) > 10) e.walk = clamp(gap * 0.05, -speed, speed)
  } else if (e.kind === 'clam' && (e.phantom || e.veil > 0)) return
  else if (dist > (enemyDefs[e.kind].boss ? 150 : 105) && e.facing === toward) e.walk = toward * speed
}

/** 老蜃的体力关口：跌破时强行挣脱眩晕，放出对应的招式。保证每一局都能见到 */
export const clamGates: [life: number, act: AttackId][] = [[0.72, 'summon'], [0.5, 'mirage'], [0.35, 'summon']]

export function rally(w: World, e: Enemy) {
  const [, act] = clamGates[e.gate++]
  Object.assign(e, { dizzy: 0, bound: 0, veil: 0, safe: 46, state: 'idle', stun: 0, vx: 0, vy: 0, poise: enemyDefs[e.kind].poise })
  // 让蜃景之后轮到吐珠，真身和幻身动作一致
  if (act === 'mirage') e.count = 3
  begin(w, e, act)
}

/** 蓑衣鹭架住几下之后抓住空当反击 */
export function counter(w: World, e: Enemy) {
  e.blocks = 0
  begin(w, e, 'riposte')
}

function begin(w: World, e: Enemy, id: AttackId) {
  e.act = id
  e.actFrame = 0
  e.windup = Math.max(8, Math.round(attacks[id].windup * w.tuning.foe.windupScale * (e.rage ? 0.84 : 1)))
  if (id === 'summon') e.summons++
  if (id === 'bless') e.ally = needy(w, e)?.id ?? 0
  e.reeling = false
  e.struck = false
  e.trampled = []
  e.aimX = w.player.x
  w.emit({ type: 'windup', enemy: e.id, attack: id, x: e.x, y: e.y })
}

function finish(w: World, e: Enemy) {
  const id = e.act!
  e.act = null
  e.actFrame = 0
  e.count++
  e.cooldown = Math.round(attacks[id].cooldown * w.tuning.foe.cooldownScale * (e.rage ? 0.6 : 1) * (0.8 + w.random() * 0.5))
}

/** 被打断或撞墙时提前收招 */
export function interrupt(e: Enemy, cooldown: number) {
  if (e.act) e.count++
  e.act = null
  e.actFrame = 0
  e.walk = 0
  e.reeling = false
  e.cooldown = Math.max(e.cooldown, cooldown)
}

function runAttack(w: World, e: Enemy) {
  const id = e.act!
  const d = attacks[id]
  const f = ++e.actFrame
  if (f <= e.windup) {
    // 施法途中被近身，立刻改用藤鞭把人抽开
    if (id === 'snare' && f < e.windup - 12 && Math.abs(w.player.x - e.x) < 125) {
      e.facing = w.player.x > e.x ? 1 : -1
      begin(w, e, 'whip')
      e.windup = 15
      return
    }
    // 缠根的落点先跟着玩家，最后一小段锁死，留出躲开的时间
    // 会预判移动方向，直线冲过来反而会踩中
    if (id === 'snare' && f < e.windup - SNARE_LOCK) e.aimX = approach(e.aimX, w.player.x + w.player.vx * SNARE_LOCK, 7)
    if (id === 'drop') hover(w, e, f)
    if (id === 'dive') swoop(w, e, f)
    // 鼓气时一路追着玩家
    if (id === 'burst') e.walk = clamp((w.player.x - e.x) * 0.06, -2.9, 2.9)
    if (f === e.windup) release(w, e, id)
    return
  }
  const t = f - e.windup
  if (t <= d.active) {
    during(w, e, id, t)
    return
  }
  if (t > d.active + d.recovery) {
    // 蛮冲没撞到墙，也会因为刹不住车晕一小会儿
    if (id === 'charge') daze(w, e, 70)
    finish(w, e)
  }
}

/** 坠钟前摇：腾空后追着玩家头顶，最后一小段锁死落点 */
function hover(w: World, e: Enemy, f: number) {
  e.grounded = false
  e.vy = 0
  e.y = -DROP_HEIGHT * Math.min(1, (f / 18) ** 0.6)
  if (f < e.windup - DROP_LOCK) e.x = clamp(approach(e.x, w.player.x, e.rage ? 10 : 8), w.minX, w.maxX)
  e.aimX = e.x
}

/** 凌空啄前摇：跃到玩家头顶，最后一小段锁死落点 */
function swoop(w: World, e: Enemy, f: number) {
  e.grounded = false
  e.vy = 0
  const rise = Math.min(1, f / 20)
  e.y = -DIVE_HEIGHT * (1 - (1 - rise) ** 2)
  if (f < e.windup - DIVE_LOCK) e.x = clamp(approach(e.x, w.player.x, 9), w.minX, w.maxX)
  e.aimX = e.x
}

/** 砸进地里拔不出来、长喙卡在地缝、老蜃收招合不上壳的时候，受伤更重 */
export const isExposed = (e: Enemy) => (e.act === 'drop' || e.act === 'dive' || e.kind === 'clam') && attackPhase(e)?.phase === 'recovery'

export function daze(w: World, e: Enemy, frames: number) {
  e.dizzy = frames
  w.emit({ type: 'dizzy', enemy: e.id, x: e.x, y: e.y })
}

/** 前摇结束的那一帧 */
function release(w: World, e: Enemy, id: AttackId) {
  const p = w.player
  w.emit({ type: 'foeSwing', enemy: e.id, attack: id, x: e.x, y: e.y, dir: e.facing })
  if (id === 'butt') {
    e.vx = clamp(Math.abs(p.x - e.x) / 24, 3.6, 7.6) * e.facing
    e.vy = -6
    e.grounded = false
  } else if (id === 'orb') {
    const dx = p.x - e.x
    const dy = p.y - 42 - (e.y - 52)
    const len = Math.max(1, Math.hypot(dx, dy))
    w.shoot(e, (dx / len) * 4.6, clamp((dy / len) * 4.6, -2.4, 2.4), 'orb')
  } else if (id === 'petal') {
    // 三瓣呈扇形飘出，中间一瓣瞄准玩家
    const base = Math.atan2(p.y - 42 - (e.y - 54), p.x - e.x)
    for (const spread of [-0.24, 0, 0.24]) w.shoot(e, Math.cos(base + spread) * 4.3, Math.sin(base + spread) * 4.3, 'petal')
  } else if (id === 'drip') w.shoot(e, 0, 1, 'drip')
  else if (id === 'burst') w.selfDestruct(e)
  else if (id === 'bless') w.bless(e)
  else if (id === 'mirage') w.mirage(e)
  else if (id === 'peck') {
    w.emit({ type: 'dash', x: e.x, dir: e.facing })
  } else if (id === 'snare') {
    w.emit({ type: 'erupt', x: e.aimX })
    if (p.grounded && p.y > -10 && Math.abs(p.x - e.aimX) < SNARE_RADIUS) {
      w.hurtPlayer({ damage: attacks.snare.damage, stun: attacks.snare.stun, knockX: 0, knockY: 0, root: ROOT_FRAMES }, e.facing)
    }
  } else if (id === 'slam') w.emit({ type: 'quake', x: e.x + e.facing * 62 })
  else if (id === 'summon') w.summon(e)
}

function during(w: World, e: Enemy, id: AttackId, t: number) {
  const d = attacks[id]
  const box = placeBox(d.box, e.x, e.y, e.facing)
  if (id === 'butt' || id === 'whip' || id === 'riposte' || id === 'snap') w.strike(e, box, d)
  else if (id === 'peck') {
    e.walk = e.facing * 11
    w.strike(e, box, d)
  } else if (id === 'dive') {
    e.y = Math.min(0, e.y + 25)
    w.strike(e, box, d)
    if (e.y < 0) return
    e.grounded = true
    e.actFrame = e.windup + d.active
    w.emit({ type: 'stab', x: e.x })
  } else if (id === 'hook') castHook(w, e, t)
  else if (id === 'gulp') {
    w.inhale(e)
    // 咬到东西就合口，不再继续吸
    if (e.act === 'gulp' && w.strike(e, box, d)) e.actFrame = e.windup + d.active
  } else if (id === 'pearls') {
    // 远近错开的一串珠子，都能打回去
    const total = e.phantom || e.veil > 0 ? 3 : 5
    if (t % 7 === 1 && t < total * 7) {
      const reach = Math.abs(w.player.x - e.x) * (0.55 + Math.floor(t / 7) * (total === 5 ? 0.24 : 0.45))
      w.shoot(e, clamp(reach / 58, 1.4, 9.5) * e.facing, -6.6, 'pearls')
    }
  } else if (id === 'surge') {
    // 潮头从场地两边向中间夹过来，发怒后再补一轮
    if (t === 1 || (e.rage && t === 34)) w.surge(e)
  } else if (id === 'volley') {
    // 三发由近到远抛出，封住前进路线
    if (t % 8 === 1) {
      const reach = Math.abs(w.player.x - e.x) * (0.7 + Math.floor(t / 8) * 0.3)
      w.shoot(e, clamp(reach / 52, 1.6, 9) * e.facing, -6.4, 'volley')
    }
  } else if (id === 'slam') {
    const quake: Rect = { x: e.x - QUAKE_REACH, y: -24, w: QUAKE_REACH * 2, h: 30 }
    if (!w.strike(e, box, d) && w.player.grounded) w.strike(e, quake, { ...d, damage: 10, knockX: 3, knockY: -7, stun: 20 })
    w.trample(e, box, 45)
  } else if (id === 'charge') {
    e.walk = e.facing * 7.4
    w.strike(e, box, d)
    w.trample(e, box, 38)
  } else if (id === 'clap') w.strike(e, box, d)
  else if (id === 'toll') {
    // 第一阶段一道钟浪，第二阶段连发三道，要按节奏跳
    if (t === 1 || (e.rage && (t === 19 || t === 37))) {
      w.wave(e, 1)
      w.wave(e, -1)
    }
  } else if (id === 'drop') {
    e.y = Math.min(0, e.y + 27)
    if (e.y < 0) return
    e.grounded = true
    e.actFrame = e.windup + d.active
    w.emit({ type: 'quake', x: e.x })
    const quake: Rect = { x: e.x - DROP_REACH, y: -24, w: DROP_REACH * 2, h: 30 }
    if (!w.strike(e, box, d) && w.player.grounded) w.strike(e, quake, { ...d, damage: 9, knockX: 3, knockY: -7, stun: 20 })
    if (e.rage) {
      w.wave(e, 1)
      w.wave(e, -1)
    }
  }
}

/** 抛锚：甩出去勾住玩家，拖到跟前紧接着抡锚砸下 */
function castHook(w: World, e: Enemy, t: number) {
  const d = attacks.hook
  const at = anchorAt(e)!
  if (e.reeling) {
    w.reel(at.x)
    if (t < d.active) return
    e.reeling = false
    begin(w, e, 'slam')
    // 留出挣脱后闪开的时间
    e.windup = 36
    return
  }
  const box: Rect = { x: at.x - 24, y: at.y - 24, w: 48, h: 48 }
  if (w.deflect(e, box) || e.struck || !w.strike(e, box, { ...d, grab: true })) return
  if (w.player.hurt === 0 || w.player.dead > 0) return
  e.reeling = true
  // 从勾住的地方开始往回收
  const out = clamp((Math.abs(w.player.x - e.x) - 44) / HOOK_RANGE, 0, 1)
  e.actFrame = e.windup + Math.round(d.active * (HOOK_BACK + (1 - HOOK_BACK) * (1 - out)))
}
