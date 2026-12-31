import { begin } from './ai'
import { atWell, INK_FULL, seekInk, spit } from './brush'
import { attacks, BELLOW_REACH, FOLD_NEAR, HOOK_RANGE, SHUT_NEAR, SHUT_POST, STAKE_FAR, type AttackId } from './attacks'
import { copies } from './copying'
import { enemyDefs, type Enemy, type EnemyKind } from './enemies'
import { clamp, type Facing } from './geometry'
import { fallenMate, flanked, free, mateOf, mendSpot, pincer, rebound, regroup } from './guards'
import { nextMove, vexed } from './kite'
import type { Puddle } from './state'
import { inTurn, perchFor, roomFor } from './swallow'
import type { World } from './world'
import { unfinished } from './wyrm'

/** 出手前打量到的情形 */
export interface Sight {
  dist: number
  /** 玩家在哪一边，以及自己是不是正对着 */
  toward: Facing
  facing: boolean
  /** 近身的名额还有没有空 */
  melee: boolean
}

/** 一种小怪的脾气 */
export interface Brain {
  /** 等不及歇够就要出的招 */
  urge?: (w: World, e: Enemy) => AttackId | null
  /** 歇够了出哪一招，null 表示先不出手 */
  choose: (w: World, e: Enemy, see: Sight) => AttackId | null
  /** 不出手时怎么走动 */
  wander: (w: World, e: Enemy, see: Sight) => void
  /** 倒地起身时的应对。away 是背对玩家的方向 */
  rise: (w: World, e: Enemy, away: Facing) => void
}

/** 同时近身出手的名额，更凶的关卡在 fierce 里另写 */
const MAX_MELEE = 2

export function sizeUp(w: World, e: Enemy): Sight {
  const toward: Facing = w.player.x > e.x ? 1 : -1
  return {
    dist: Math.abs(w.player.x - e.x), toward, facing: toward === e.facing,
    melee: w.enemies.filter((o) => o.act && attacks[o.act].token).length < (w.stage.fierce?.melee ?? MAX_MELEE),
  }
}

/** 笨重的直直走过来，离玩家 near 以内就停 */
const lumber = (near: number): Brain['wander'] => (_w, e, { dist, toward, facing }) => {
  if (dist > near && facing) e.walk = toward * enemyDefs[e.kind].speed
}

/** 远程的保持距离：太近后退，太远跟上 */
const keepAway: Brain['wander'] = (_w, e, { dist, toward }) => {
  const { speed } = enemyDefs[e.kind]
  if (dist < 215) e.walk = -toward * speed
  else if (dist > 390) e.walk = toward * speed * 0.8
}

/** 起身后只是歇一会儿，没有别的花样 */
const steady = (rest: number): Brain['rise'] => (_w, e) => {
  e.cooldown = rest
}

/** 起身就遁走，躲到离玩家 gap 那么远的地方。side 为 -1 时绕到玩家另一边 */
const vanish = (gap: number, rest: number, side: 1 | -1 = 1): Brain['rise'] => (w, e, away) => {
  escape(w, e, w.player.x + side * away * gap, w.player.x - side * away * gap)
  e.cooldown = rest
}

/** 木桩没有脾气，所以是 null */
export const brains: Record<EnemyKind, Brain | null> = {
  dummy: null,
  shroom: {
    choose(w, e, { dist, melee, facing }) {
      // 玩家站在高台上时够不着，就在下面等
      if (w.player.y < e.y - 90) return null
      if (dist >= 225 || !melee || !facing) return null
      // 负责包抄的先就位再动手
      return flanking(w, e) ? null : 'butt'
    },
    wander(w, e, { dist, toward }) {
      const { speed } = enemyDefs.shroom
      // 成群时留一半绕到玩家背后，前后夹击
      if (flanking(w, e)) {
        e.walk = -w.player.facing * speed * 1.5
        return
      }
      // 等待出手时在外圈游走，出手前再逼近
      const want = e.cooldown > 0 ? 165 + Math.sin(w.frame * 0.03 + e.id) * 30 : 100
      if (dist > want + 14) e.walk = toward * speed
      else if (dist < want - 26) e.walk = -toward * speed * 0.7
    },
    rise(w, e, away) {
      // 气急败坏，起身立刻反扑。蓄力比无敌时间短，乱按打不断，只能闪开
      e.facing = -away as Facing
      if (Math.abs(w.player.x - e.x) < 220) {
        begin(w, e, 'butt')
        e.windup = 16
      } else e.cooldown = 10
    },
  },
  jar: {
    // 每三次出手换一次抛射，逼玩家不能只靠原地反弹
    choose: (_w, e, { dist, facing }) => (dist < 500 && facing ? (e.count % 3 === 2 ? 'volley' : 'orb') : null),
    wander: keepAway,
    rise: vanish(330, 24),
  },
  vine: {
    choose(w, _e, { dist, melee, facing }) {
      if (dist < 118) return melee && facing ? 'whip' : null
      // 同一时间只允许一株施放，避免无限缠绕
      return dist < 480 && w.player.rooted === 0 && !w.enemies.some((o) => o.act === 'snare') ? 'snare' : null
    },
    wander(_w, e, { dist, toward }) {
      if (dist > 400) e.walk = toward * enemyDefs.vine.speed
    },
    // 钻地换到玩家背后，再从远处施法
    rise: vanish(260, 18, -1),
  },
  brute: {
    choose(_w, e, { dist, melee, facing }) {
      if (!facing || !melee) return null
      if (dist < 128) return 'slam'
      return dist > 190 && dist < 480 && e.count % 2 === 1 ? 'charge' : null
    },
    wander: lumber(105),
    rise: steady(30),
  },
  bell: {
    choose(_w, e, { dist, facing }) {
      const life = e.hp / e.maxHp
      if ((life < 0.68 && e.summons === 0) || (life < 0.34 && e.summons === 1)) return 'summon'
      if (dist < 155 && facing && e.count % 3 !== 2) return 'clap'
      return e.count % 2 === 0 ? 'drop' : 'toll'
    },
    wander: lumber(150),
    rise: steady(14),
  },
  heron: {
    choose(w, e, { dist, melee, facing }) {
      if (!facing || !melee) return null
      if (e.count % 3 === 2) return dist < 380 ? 'dive' : null
      return dist < 165 && w.player.y > e.y - 100 ? 'peck' : null
    },
    wander(_w, e, { dist, toward }) {
      const { speed } = enemyDefs.heron
      // 端着架势踱步，保持在一刺之外
      const want = e.cooldown > 0 ? 140 : 110
      if (dist > want + 16) e.walk = toward * speed
      else if (dist < want - 40) e.walk = -toward * speed * 0.6
    },
    rise(_w, e, away) {
      // 起身先向后跳开，重新架好招
      e.facing = -away as Facing
      e.vx = away * 7
      e.vy = -5
      e.grounded = false
      e.cooldown = 22
    },
  },
  puffer: {
    choose(_w, e, { dist }) {
      // 伤重后不再滴油，鼓足气追着人炸
      if (e.hp < e.maxHp * 0.5) return dist < 420 ? 'burst' : null
      return dist < 70 ? 'drip' : null
    },
    wander(w, e) {
      const { speed } = enemyDefs.puffer
      // 飘到玩家头顶，几只之间错开位置
      const gap = w.player.x + ((e.id % 3) - 1) * 52 - e.x
      if (Math.abs(gap) > 10) e.walk = clamp(gap * 0.05, -speed, speed)
    },
    rise: steady(30),
  },
  catfish: {
    choose(w, _e, { dist, melee, facing }) {
      if (!facing) return null
      if (dist < 132) return melee ? 'slam' : null
      // 站到高处就勾不着
      return dist > 165 && dist < HOOK_RANGE + 20 && w.player.y > -60 && !w.enemies.some((o) => o.act === 'hook') ? 'hook' : null
    },
    wander: lumber(105),
    rise: steady(30),
  },
  lotus: {
    choose(w, e, { dist, facing }) {
      if (needy(w, e)) return 'bless'
      return dist < 500 && facing ? 'petal' : null
    },
    wander: keepAway,
    rise: vanish(360, 30),
  },
  clam: {
    choose(_w, e, { dist, facing }) {
      if (e.phantom) return e.count === 0 ? 'pearls' : null
      if (e.veil > 0) return e.count % 4 === 0 ? 'pearls' : null
      if (e.rage && e.count % 4 === 3) return 'mirage'
      if (dist < 150) return !facing ? null : e.count % 3 === 2 ? 'surge' : 'snap'
      if (e.count % 3 === 2) return 'surge'
      return e.count % 3 === 1 || !facing ? 'pearls' : 'gulp'
    },
    wander(w, e, see) {
      if (!e.phantom && e.veil <= 0) lumber(150)(w, e, see)
    },
    rise: steady(14),
  },
  tadpole: {
    choose(w, e, { dist, melee }) {
      // 玩家站在高台上时够不着，就在下面等
      if (e.y < 0 || !melee || dist >= 380 || w.player.y <= e.y - 90) return null
      // 一只刚潜下去，另一只等一拍，不会叠在一起冒出来
      return w.enemies.some((o) => o !== e && o.act === 'lurk' && o.actFrame < o.windup + 24) ? null : 'lurk'
    },
    wander(_w, e, { dist, toward }) {
      if (hopDown(e)) return
      const { speed } = enemyDefs.tadpole
      if (dist > 250) e.walk = toward * speed
      else if (dist < 150) e.walk = -toward * speed * 0.8
    },
    // 化成一滩墨溜开
    rise: vanish(200, 24),
  },
  rat: {
    choose(w, e, { dist, facing }) {
      if (e.y < 0) return null
      if (!e.loot) return facing && dist < RAT_DASH && w.player.y > e.y - 60 ? 'pilfer' : null
      const hole = holeFor(w, e)
      if (hole) return Math.abs(hole.x - e.x) < 12 ? 'burrow' : null
      return dist > RAT_AWAY || e.cornered > RAT_CORNERED ? 'burrow' : null
    },
    wander(w, e, { dist, toward }) {
      if (hopDown(e)) return
      const { speed } = enemyDefs.rat
      if (e.loot) {
        flee(w, e, dist, toward)
        return
      }
      // 绕着人小步快跑，忽远忽近地找机会
      const want = e.cooldown > 0 ? 235 + Math.sin(w.frame * 0.05 + e.id) * 50 : 200
      if (dist > want + 16) e.walk = toward * speed
      else if (dist < want - 30) e.walk = -toward * speed
    },
    rise(_w, e, away) {
      e.vx = away * 7
      e.vy = -5
      e.grounded = false
      e.cooldown = 40
    },
  },
  guard: {
    choose(w, e, { dist, melee, facing }) {
      if (e.y < 0) return null
      const flat = toMend(w, e)
      if (flat) return Math.abs(mendSpot(w, e, flat) - e.x) < 6 ? 'repaint' : null
      if (!melee) return null
      // 一扇起手，另一扇会跟着
      if (pincer(w, e)) return 'shut'
      // 隔一次腾挪一次，好去凑关门；腾挪不开才劈锏
      if (gating(e) && regroup(w, e)) return null
      if (dist >= SHUT_NEAR && flanked(w, e)) return null
      return dist < 120 && facing && w.player.y > e.y - 100 ? 'swat' : null
    },
    wander(w, e, { dist, toward, facing }) {
      if (!e.grounded || hopDown(e)) return
      const { speed } = enemyDefs.guard
      const flat = toMend(w, e)
      if (flat) {
        const hurry = speed * GUARD_HURRY
        e.walk = clamp(mendSpot(w, e, flat) - e.x, -hurry, hurry)
        e.facing = flat.x >= e.x ? 1 : -1
        return
      }
      const mate = mateOf(w, e)
      if (!mate) {
        if (dist > 92 && facing) e.walk = toward * speed
        return
      }
      // 一扇守左边，一扇绕到右边。那一扇正被人压着打，这一扇就从背后逼上来劈
      const side = e.x < mate.x || (e.x === mate.x && e.id < mate.id) ? -1 : 1
      const gap = clamp(w.player.x + side * (free(mate) ? SHUT_POST : GUARD_CLOSE), w.minX, w.maxX) - e.x
      if (Math.abs(gap) > 10) e.walk = Math.sign(gap) * speed * (Math.abs(gap) > 80 ? GUARD_HURRY : 1)
    },
    rise: rebound,
  },
  copycat: {
    choose(w, e, { dist, melee, facing }) {
      if (e.y < 0 || !melee || !facing) return null
      const { reach, top } = copies[e.memo ?? 'chain']
      return dist < reach && w.player.y > top ? 'copy' : null
    },
    wander(w, e, { dist, toward }) {
      if (hopDown(e)) return
      const { speed } = enemyDefs.copycat
      // 歇着的时候学石猴踱步，要出手了再凑到够得着的地方
      const want = e.cooldown > 0 ? 185 + Math.sin(w.frame * 0.04 + e.id) * 35 : copies[e.memo ?? 'chain'].reach * 0.8
      if (dist > want + 16) e.walk = toward * speed
      else if (dist < want - 40 && e.cooldown > 0) e.walk = -toward * speed * 0.7
    },
    rise(_w, e, away) {
      // 学着石猴往后一跃
      e.facing = -away as Facing
      e.vx = away * 7
      e.vy = -6
      e.grounded = false
      e.cooldown = 26
    },
  },
  brush: {
    // 墙上的龙画完好一阵了，该去点睛了
    urge: (w) => (unfinished(w) && w.wyrm!.fuse <= 0 ? 'dot' : null),
    choose(w, e, { dist, facing }) {
      // 没墨了什么也写不了，走到墨洼跟前才蘸得着
      if (e.ink <= 0) return atWell(w, e) ? 'dip' : null
      // 最后一格墨总要写个字
      if (e.ink === 1) return 'glyph'
      // 贴着打的扫开，离得远的写字；中间那一格常拿来泼墨，铺得到处都是
      if (e.ink < INK_FULL && w.random() < (dist < 150 ? 0.4 : 1)) return 'splash'
      return dist >= 150 ? 'glyph' : facing ? 'swab' : null
    },
    wander(w, e, see) {
      if (e.ink <= 0) seekInk(w, e, enemyDefs.brush.speed)
      else lumber(150)(w, e, see)
    },
    rise: steady(14),
  },
  swallow: {
    choose(w, e, { dist, melee, toward }) {
      // 刚被打下来，先飞回高处
      if (e.y > -enemyDefs.swallow.hover! * 0.8 || dist < 80 || dist > 340) return null
      return melee && roomFor(w, -toward) && inTurn(w, e) ? 'skim' : null
    },
    wander(w, e) {
      const { speed } = enemyDefs.swallow
      const gap = perchFor(w, e) - e.x
      if (Math.abs(gap) > 10) e.walk = clamp(gap * 0.06, -speed, speed)
    },
    rise: steady(30),
  },
  weasel: {
    choose(w, _e, { dist, melee, facing }) {
      if (!facing) return null
      if (dist < 90) return melee ? 'nip' : null
      // 同一时间只有一只在吹
      return dist < BELLOW_REACH - 20 && !w.enemies.some((o) => o.act === 'bellow') ? 'bellow' : null
    },
    wander(w, e, { dist, toward }) {
      const { speed } = enemyDefs.weasel
      // 歇着的时候离远些，要吹了再凑上来
      const want = e.cooldown > 0 ? 260 + Math.sin(w.frame * 0.03 + e.id) * 24 : 200
      if (dist > want + 40) e.walk = toward * speed
      else if (dist < want - 20) e.walk = -toward * speed * 1.2
    },
    // 起身先跑开，喘口气再吹
    rise: steady(70),
  },
  flyer: {
    choose: (w, e, { dist, facing }) => (e.hawk && facing && dist < 500 && w.enemies.filter((o) => o.act === 'stoop').length < MAX_HAWKS ? 'stoop' : null),
    wander(_w, e, { dist, toward }) {
      const { speed } = enemyDefs.flyer
      // 手里没有鹰，只顾着躲
      if (!e.hawk) e.walk = dist < 420 ? -toward * speed * 1.25 : 0
      else if (dist < 260) e.walk = -toward * speed
      else if (dist > 380) e.walk = toward * speed * 0.8
    },
    rise(_w, e, away) {
      e.vx = away * 6
      e.vy = -5
      e.grounded = false
      e.cooldown = 40
    },
  },
  bamboo: {
    choose(_w, _e, { dist, melee, facing }) {
      if (!facing || !melee) return null
      if (dist < FOLD_NEAR) return 'fold'
      return dist < STAKE_FAR ? 'stake' : null
    },
    wander: lumber(112),
    rise: steady(30),
  },
  kite: {
    urge: (_w, e) => vexed(e),
    choose: (w, e) => nextMove(w, e),
    wander(w, e, { dist, toward }) {
      const { speed } = enemyDefs.kite
      // 在玩家斜上方飘着，跳起来正好够得着
      const want = 165 + Math.sin(w.frame * 0.02) * 45
      if (dist > want + 30) e.walk = toward * speed
      else if (dist < want - 60) e.walk = -toward * speed * 0.7
    },
    rise: steady(14),
  },
}

/** 场上同时最多几只纸鹰在扑 */
const MAX_HAWKS = 2

/** 门神从背后逼上来时离玩家多近；离得远和赶去补画时走多快 */
const GUARD_CLOSE = 100
const GUARD_HURRY = 1.8

/** 轮到凑关门了。上一回要是刚腾挪过，这回就老老实实劈 */
const gating = (e: Enemy) => e.count % 2 === 0

/** 地上还有来得及补的那一扇 */
const toMend = (w: World, e: Enemy) => {
  const flat = fallenMate(w, e)
  return flat && flat.outline > attacks.repaint.windup ? flat : undefined
}

/** 被打到高台上的墨妖自己跳下来，墨都在地上 */
function hopDown(e: Enemy) {
  if (e.y >= 0) return false
  Object.assign(e, { y: e.y + 1, vy: 2, grounded: false })
  return true
}

/** 偷油鼠从多远处起跑，正好窜得到人跟前 */
const RAT_DASH = 245
/** 偷油鼠得手之后跑多快；离玩家多远、被堵在场边多久，才敢停下来掏洞 */
const RAT_FLEE = 1.25
const RAT_AWAY = 420
const RAT_CORNERED = 300

/** 偷油鼠往哪一洼墨里钻：挑近的，要从玩家身边过的往后排 */
export function holeFor(w: World, e: Enemy): Puddle | undefined {
  const cost = ({ x }: Puddle) => Math.abs(x - e.x) + ((x - w.player.x) * (e.x - w.player.x) < 0 ? 240 : 0)
  return [...w.puddles].sort((a, b) => cost(a) - cost(b))[0]
}

/** 揣着赃物逃命：有墨往墨里跑，没墨就躲得远远的 */
function flee(w: World, e: Enemy, dist: number, toward: Facing) {
  const speed = enemyDefs.rat.speed * RAT_FLEE
  const hole = holeFor(w, e)
  if (hole) e.walk = clamp(hole.x - e.x, -speed, speed)
  else if (dist <= RAT_AWAY) e.walk = -toward * speed
  const [next, lo, hi] = [e.x + e.walk, w.minX, w.maxX]
  e.cornered = !hole && (next <= lo || next >= hi) ? e.cornered + 1 : 0
  if (Math.abs(e.walk) > 0.5) e.facing = e.walk > 0 ? 1 : -1
}

const EDGE_ROOM = 90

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

/** 成群的菇伞童里，单数位负责绕背。还没绕到位时返回 true */
function flanking(w: World, e: Enemy) {
  const pack = w.enemies.filter((o) => o.kind === 'shroom' && o.state !== 'dead' && o.alert)
  if (pack.length < 2 || pack.indexOf(e) % 2 === 0) return false
  const dist = Math.abs(e.x - w.player.x)
  return dist < 260 && ((e.x - w.player.x) * w.player.facing > 0 || dist < 70)
}

/** 最需要撑灯的同伙：没有灯罩、没人在照应的，优先体力厚的 */
export function needy(w: World, e: Enemy) {
  const taken = w.enemies.filter((o) => o !== e && o.act === 'bless').map((o) => o.ally)
  return w.enemies
    .filter((o) => o !== e && o.state !== 'dead' && o.state !== 'flat' && !o.dying && !o.phantom && o.shield <= 0 && !['lotus', 'dummy'].includes(o.kind) && !taken.includes(o.id))
    .sort((a, b) => b.maxHp - a.maxHp)[0]
}

/** 下一道还没闯的体力关口 */
const nextGate = (e: Enemy) => (e.flees ? undefined : enemyDefs[e.kind].gates?.[e.gate])

/** 关口没闯完、墙上的龙还没点睛、拔河还没分出胜负，就不会倒下 */
export const staunch = (w: World, e: Enemy) => !!nextGate(e) || (e.kind === 'brush' && unfinished(w)) || e.act === 'soar'

/** 体力已经跌破下一道关口，而且此刻闯得过去 */
export function cornered(w: World, e: Enemy) {
  const gate = nextGate(e)
  if (!gate || e.hp >= e.maxHp * gate[0]) return false
  // 被拽下来、打晕了，就躺到醒来为止，不急着喊帮手；刚从天上摔下来的，也没力气马上再冲一回。
  // 正抖着帮手、正往天上冲的，先把这一招做完
  if (e.kind === 'kite') return e.act !== 'summon' && e.act !== 'soar' && !(e.dizzy > 0 && (gate[1] === 'summon' || e.kite!.spent))
  if (e.kind !== 'brush') return true
  // 正点着睛、刚被龙咬晕，都先等一等；墨龙还在飞，也画不了下一条
  const phase = w.wyrm?.phase
  return e.act !== 'dot' && phase !== 'crossed' && !(phase === 'alive' && gate[1] === 'dragon')
}

/** 跌破体力关口：强行挣脱眩晕，放出对应的招式 */
export function rally(w: World, e: Enemy) {
  let [, act] = nextGate(e)!
  e.gate++
  // 墙上还有一条没点睛的，不再另画，立刻去点
  if (act === 'dragon' && unfinished(w)) act = 'dot'
  spit(w, e)
  Object.assign(e, { dizzy: 0, bound: 0, veil: 0, safe: act === 'dot' ? 20 : 46, state: 'idle', stun: 0, vx: 0, vy: 0, poise: enemyDefs[e.kind].poise })
  // 让蜃景之后轮到吐珠，真身和幻身动作一致
  if (act === 'mirage') e.count = 3
  begin(w, e, act)
}

/** 蓑衣鹭架住几下之后抓住空当反击 */
export function counter(w: World, e: Enemy) {
  e.blocks = 0
  begin(w, e, 'riposte')
}
