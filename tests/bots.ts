import { attackPhase, anchorAt, isShut } from '../src/core/ai'
import { attacks, BLAST_RADIUS, BOLT_HALF, BOLT_WARN, LURK_CREEP, LURK_LOCK, STOOP_HALF, STOOP_LOCK } from '../src/core/attacks'
import { STAKE_GAP, STAKE_HALF, STAKES } from '../src/core/bamboo'
import { glyphs, HENG, penAt, SHU, strokeFrames, strokesLocked } from '../src/core/brush'
import { LEAP_FRAMES } from '../src/core/copying'
import type { Enemy } from '../src/core/enemies'
import { stringOf } from '../src/core/flyer'
import { crossing, placeBox } from '../src/core/geometry'
import { fallenMate, mateOf } from '../src/core/guards'
import { ARCH_GAP, GLIDE_SPEED, lashSpan, SPOOL_SIZE, SWEEP } from '../src/core/kite'
import { enhanceCost, forge, itemStats, newBag, slots, type Item, type Rarity } from '../src/core/gear'
import { innerBlock, innerIds } from '../src/core/inner'
import type { Button, InputFrame } from '../src/core/input'
import { inkAt, SPLASH_REACH } from '../src/core/puddles'
import { skillIds, upgradeBlock } from '../src/core/skills'
import type { Route } from '../src/core/stage'
import { canChase } from '../src/core/stunts'
import { ROW_DIVE, ROW_EVERY, ROW_WARN } from '../src/core/soar'
import { skimAt } from '../src/core/swallow'
import { holdsBag } from '../src/core/weasel'
import { blowing, driftTo } from '../src/core/wind'
import { isBrewing, isFlat, World } from '../src/core/world'
import { DOT_HEIGHT, isRinged, PASS_WARN, WYRM_SPEED } from '../src/core/wyrm'

export const frame = (pressed: Button[] = [], held: Button[] = pressed): InputFrame => ({ pressed, held: new Set(held) })
export type Bot = (w: World, t: number) => InputFrame

/** 花技能点：本事和内功轮着来，先补重数最低的。钱不够就攒着，不跳过去买便宜的 */
export function train(w: World) {
  for (;;) {
    const { ranks, inner } = w.hero
    const wanted = [
      ...skillIds.map((id) => ({ rank: ranks[id], block: upgradeBlock(w.hero, id), learn: () => w.upgradeSkill(id) })),
      ...innerIds.map((id) => ({ rank: inner[id], block: innerBlock(w.hero, id), learn: () => w.upgradeInner(id) })),
    ].filter((n) => n.block !== 'max' && n.block !== 'level')
    const next = wanted.sort((a, b) => a.rank - b.rank)[0]
    if (!next || next.block) return
    next.learn()
  }
}

/** 没有妖怪的时候：缺血缺灵力就去捡地上的，捡完继续往前走 */
export const stroll: Bot = (w, t) => {
  const p = w.player
  // 摆在高台上的要借气流才够得着，不去惦记
  const need = [...(p.hp < w.maxHp ? w.peaches : []), ...(w.hero.mp < w.maxMp ? w.dews : [])].filter((n) => n.floor === undefined)
  const near = need.filter((n) => n.x > w.minX && n.x < w.maxX).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
  if (near && Math.abs(near.x - p.x) < 1200) {
    if (Math.abs(near.x - p.x) >= 12) return frame([], [near.x > p.x ? 'right' : 'left'])
    // 站在台子上，东西在正下方：落下去捡，不然会一直干等
    return p.grounded && near.y > p.y + 60 ? frame(['jump'], ['down', 'jump']) : frame()
  }
  return frame(t % 90 === 0 ? ['jump'] : [], ['right', 'jump'])
}

/** 练到第 level 级、技能点花完、一身同品质装备的老手。plus 是锻过几次 */
export function veteran(level: number, rarity: Rarity = 1, plus = 3) {
  const w = new World(undefined, undefined, [])
  Object.assign(w.hero, { level, points: level - 1 })
  train(w)
  const bag = newBag()
  slots.forEach((slot, i) => (bag.worn[slot] = { ...forge(i + 1, 'heron', rarity, () => 0.5, slot), plus }))
  w.useBag(bag)
  return w
}

const nearest = (w: World) =>
  w.enemies.filter((e) => e.state !== 'dead' && !isFlat(e) && !e.kite?.lead).sort((a, b) => Math.abs(a.x - w.player.x) - Math.abs(b.x - w.player.x))[0]

/** 追风脊：一路往右跑，竹篱跳过去，散鸢从底下钻，断线鸢冲过来时跳起来。ahead 是离竹篱多远起跳 */
export function outrun(w: World, t: number, ahead = 110): InputFrame {
  const p = w.player
  const { fences, lead } = w.chase!
  const go: Button[] = ['right']
  if (!p.running && p.grounded) return frame(t % 6 === 0 ? go : [], t % 6 < 4 ? go : [])
  if (!p.grounded) return frame([], p.vy < 0 ? ['right', 'jump'] : go)
  const fence = fences.find((f) => f.broken === 0 && f.x > p.x - 10)
  const near = lead.act === 'glide' && lead.actFrame > lead.windup ? lead.x - p.x : Infinity
  if ((fence && fence.x - p.x < ahead) || (near > 300 && near < 490)) return frame(['jump'], ['right', 'jump'])
  if (near > 0 && near < 230) return frame(['dodge'], go)
  return frame([], go)
}

/** 从第一关打到第四关都能用：没有妖怪就往前走，到了岔路口就选 route 那条。打完或超时就停，返回通关没有 */
export function trek(w: World, bot: Bot, route: Route = 'low', limit = 60 * 60 * 20): boolean {
  for (let t = 0; t < limit; t++) {
    if (w.run!.phase === 'won') return true
    if (w.fork && !w.crossing && Math.abs(w.stage.stations!.find((s) => s.id === route)!.x - w.player.x) < 30) w.takeRoute(route)
    const calm = w.run!.phase !== 'fight' || (!w.section?.chase && !w.enemies.some((e) => e.state !== 'dead'))
    w.step(calm ? (w.fork ? frame([], ['right']) : stroll(w, t)) : bot(w, t))
  }
  return false
}

/** 像真人：每 45 帧掷一次，八成时间看预警，两成时间乱按。roll 是 0 到 1 的随机数 */
export function human(roll: () => number, watchful = 0.8): Bot {
  const sharp = skilled(careful)
  let wise = true
  return (w, t) => {
    if (t % 45 === 0) wise = roll() < watchful
    // 逃命的时候谁也不会站着乱按
    return wise || (w.chase && !w.chase.over) ? sharp(w, t) : masher(w, t)
  }
}

/** 刷装备的人：先换上更好的，其余全熔，再把灵砂平均花在身上。品质高的潜力大，哪怕眼下弱一点也换上 */
export function spendSand(w: World) {
  for (const slot of slots) {
    const power = (i: Item) => i.rarity * 1000 + itemStats(i, 1)[0][1]
    const best = w.bag.items.filter((i) => i.slot === slot).sort((a, b) => power(b) - power(a))[0]
    if (best && (!w.bag.worn[slot] || power(best) > power(w.bag.worn[slot]!))) w.equip(best.id)
  }
  for (const i of [...w.bag.items]) w.smelt(i.id)
  for (let moved = true; moved; ) {
    moved = false
    const worn = Object.values(w.bag.worn).sort((a, b) => enhanceCost(a!) - enhanceCost(b!))
    for (const i of worn) if (w.ascend(i!.id) || w.enhance(i!.id)) moved = true
  }
  train(w)
}

/** 只会追着人猛按普攻 */
export const masher: Bot = (w, t) => mash(w, t, nearest(w))

function mash(w: World, t: number, e: Enemy | undefined) {
  if (!e) return frame()
  const gap = e.x - w.player.x
  const dir = gap > 0 ? 'right' : 'left'
  // 悬在头顶的要跳起来打
  if (e.y < w.player.y - 80 && Math.abs(gap) < 90 && t % 40 === 0) return frame(['jump'], ['jump'])
  if (t % 7 === 0 && Math.abs(gap) < 110) return frame(['attack'], ['attack', dir])
  return frame([], Math.abs(gap) > 70 ? [dir] : [])
}

/** 秃笔翁写字：认得字，横扫过来就跳，竖要落下就走到空当里。没什么要躲的时候返回 null */
function readGlyph(w: World, e: Enemy): InputFrame | null {
  const p = w.player
  const now = penAt(e)
  const left = glyphs[e.glyph!].strokes.map((s) => ({ s, wait: s.at - now })).filter(({ s, wait }) => wait > -strokeFrames(s))
  const sweep = left.find(({ s }) => s.kind === 'heng')
  const inFront = (p.x - e.x) * e.facing > -16 && Math.abs(p.x - e.x) < HENG.far + 20
  const falls = left.filter(({ s }) => s.kind === 'shu').map(({ s }) => e.aimX + (s.dx ?? 0))
  // 往最近的空当走：离每一笔竖都够远
  const room = SHU.half + 22
  let step: Button[] = []
  if (strokesLocked(e) && falls.some((x) => Math.abs(x - p.x) < room)) {
    const spots = falls.flatMap((x) => [x - room - 2, x + room + 2]).filter((x) => x > w.minX && x < w.maxX && falls.every((f) => Math.abs(f - x) >= room))
    const to = spots.sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0]
    if (to !== undefined) step = [to > p.x ? 'right' : 'left']
  }
  if (sweep && inFront && sweep.wait <= 10) {
    if (!p.grounded) return frame([], ['jump', ...step])
    if (sweep.wait > 7) return frame([], step)
    // 手里的招收不回来就闪过去
    return p.move && sweep.wait <= 3 ? frame(['dodge'], step) : frame(['jump'], ['jump', ...step])
  }
  if (step.length > 0) return frame([], step)
  // 还在空中就飘着，别乱出手
  return sweep && inFront && sweep.wait < 22 ? frame() : null
}

/** 笔里没几格墨了，或者他正忙着写字：赶去把墨洼砸干净，让他蘸不着 */
function denyInk(w: World, t: number, e: Enemy): InputFrame | null {
  const p = w.player
  const busy = e.act === 'glyph' || e.act === 'dip' || (e.act === null && e.ink <= 1)
  if (w.puddles.length === 0 || e.dizzy > 0 || !busy) return null
  // 他正往哪洼走，就先砸哪洼
  const goal = [...w.puddles].sort((a, b) => Math.abs(a.x - e.x) + Math.abs(a.x - p.x) - Math.abs(b.x - e.x) - Math.abs(b.x - p.x))[0]
  const gap = goal.x - p.x
  if (!p.grounded) return p.vy < -2 ? frame([], ['jump']) : Math.abs(gap) < 60 ? frame(['attack'], ['attack', 'down']) : frame([], [gap > 0 ? 'right' : 'left'])
  if (p.move || p.dodge > 0 || p.hurt > 0) return null
  if (Math.abs(gap) < 34) return frame(['jump'], ['jump'])
  return frame(!p.running && t % 8 === 0 ? [gap > 0 ? 'right' : 'left'] : [], [gap > 0 ? 'right' : 'left'])
}

/** 墨龙和点睛：低飞跳、高飞不跳；金环一亮就跳起来打 */
function faceWyrm(w: World, e: Enemy | undefined): InputFrame | null {
  const { wyrm, player: p } = w
  if (wyrm?.phase === 'alive') {
    const gap = (p.x - wyrm.x) * wyrm.facing
    const wait = Math.max(0, PASS_WARN - wyrm.age) + gap / WYRM_SPEED
    // 远远看见就停手，免得它到跟前时棍子还收不回来
    if (gap > -260 && wait < 26) {
      if (wyrm.high) return p.grounded ? frame() : frame([], ['down'])
      if (!p.grounded) return frame([], ['jump'])
      if (p.move) return wait < 3 ? frame(['dodge'], [wyrm.facing > 0 ? 'left' : 'right']) : frame()
      return wait < 9 ? frame(['jump'], ['jump']) : frame()
    }
  }
  if (e?.act !== 'dot' || !wyrm || e.actFrame > e.windup) return null
  const gap = wyrm.x - p.x
  const go: Button[] = Math.abs(gap) > 26 ? [gap > 0 ? 'right' : 'left'] : []
  if (p.grounded) {
    if (Math.abs(gap) > 200) return frame(!p.running && e.actFrame % 8 === 0 ? go : [], go)
    // 金环亮起之前先站到底下等着
    return isRinged(e) && !p.move && Math.abs(gap) < 70 ? frame(['jump'], ['jump', ...go]) : frame([], go)
  }
  return -p.y > DOT_HEIGHT - 70 && isRinged(e) ? frame(['attack'], ['attack', 'jump', ...go]) : frame([], ['jump', ...go])
}

/** 沙燕掠下来：迎面飞到跟前就一棍打下来，手里的招收不回来就闪 */
function meetSwallow(w: World): InputFrame | null {
  const p = w.player
  for (const e of w.enemies) {
    const now = attackPhase(e)
    if (e.act !== 'skim' || !now || now.phase === 'recovery') continue
    // 还有几帧飞到身边
    const active = e.span?.active ?? attacks.skim.active
    const t = e.actFrame - e.windup
    const at = (n: number) => skimAt(e, Math.min(1, (Math.max(0, t + n) / active) * 2 - 1))
    const wait = Array.from({ length: 26 }, (_, n) => n).find((n) => t + n > 0 && t + n <= active && Math.abs(at(n).x - p.x) < 48 && at(n).y > p.y - 80)
    if (wait === undefined) continue
    const dir = e.x > p.x ? 'right' : 'left'
    if (p.dodge > 0) return frame()
    if (p.move && p.moveFrame > 3) return wait <= 3 ? frame(['dodge']) : null
    if (!p.grounded) return null
    if (wait <= 9 && !p.move) return frame(['attack'], ['attack', dir])
    // 停手等着
    return wait < 20 ? frame() : null
  }
  return null
}

/** 纸鹰：影子变红就走开；够得着线就割 */
function faceHawk(w: World, t: number): InputFrame | null {
  const p = w.player
  for (const e of w.enemies) {
    if (e.act !== 'stoop' || !e.hawk) continue
    const left = e.windup - e.actFrame
    const gap = p.x - e.aimX
    if (left <= STOOP_LOCK && left > -attacks.stoop.active && Math.abs(gap) < STOOP_HALF + 30) {
      // 手里的招收不回来，快扑到头上了就闪
      const side = p.x < w.minX + 90 ? 1 : p.x > w.maxX - 90 ? -1 : gap >= 0 ? 1 : -1
      const away: Button = side > 0 ? 'right' : 'left'
      return left <= 3 && p.dodge === 0 && p.dodgeCooldown === 0 ? frame(['dodge'], [away]) : frame([], [away])
    }
    const line = stringOf(e)
    if (!line || p.dodge > 0 || p.hurt > 0) continue
    const face = e.x > p.x ? 1 : -1
    const dir: Button = face > 0 ? 'right' : 'left'
    const reaches = (move: 'light1' | 'air1', y: number) => crossing(placeBox(w.moves[move].hitbox, p.x, y, face), line.from, line.to) !== null
    if (p.grounded && !p.move) {
      if (reaches('light1', p.y)) return frame(t % 3 ? [] : ['attack'], ['attack', dir])
      if (reaches('air1', p.y - 90)) return frame(['jump'], ['jump', dir])
    } else if (!p.grounded && reaches('air1', p.y)) return frame(t % 3 ? [] : ['attack'], ['attack', 'jump', dir])
  }
  return null
}

/** 篾骨将的竹刺：快冒到脚下时跳起来，手里的招收不回来就闪 */
function hopStakes(w: World): InputFrame | null {
  const p = w.player
  for (const e of w.enemies) {
    if (e.act !== 'stake') continue
    const wait = STAKES.map((far, i) => ({ x: e.x + e.facing * far, wait: e.windup + 1 + i * STAKE_GAP - e.actFrame }))
      .filter((s) => Math.abs(s.x - p.x) < STAKE_HALF + 34 && s.wait > -9)
      .map((s) => s.wait)[0]
    if (wait === undefined || wait > 14) continue
    if (!p.grounded) return frame([], ['jump'])
    if (p.dodge > 0) return frame()
    if (p.move) return wait <= 3 ? frame(['dodge']) : frame()
    return wait <= 9 ? frame(['jump'], ['jump']) : frame()
  }
  return null
}

/** 风囊鼬鼓着皮囊：跑到它背后给一下 */
function popBag(w: World, t: number): InputFrame | null {
  const p = w.player
  const e = w.enemies.find((o) => holdsBag(o) && Math.abs(o.x - p.x) < 340)
  if (!e || p.hurt > 0) return null
  const behind = (e.x - p.x) * e.facing
  const face: Button = e.facing > 0 ? 'right' : 'left'
  if (behind > 24 && behind < 90) return frame(t % 5 ? [] : ['attack'], ['attack', face])
  const dir: Button = e.x - e.facing * 55 > p.x ? 'right' : 'left'
  return frame(!p.running && t % 8 === 0 ? [dir] : [], [dir])
}

/** 断线鸢：跳过甩线就回头打线轴，俯冲跳或闪，穿拱站到拱洞里，圆纸鸢往空当里走 */
function faceKite(w: World, t: number): InputFrame | null {
  const p = w.player
  const e = w.enemies.find((o) => o.kind === 'kite' && o.state !== 'dead' && o.away === 0)
  if (!e || p.hurt > 0) return null
  const now = attackPhase(e)
  const go = (x: number, run = false): InputFrame => {
    const dir: Button = x > p.x ? 'right' : 'left'
    return frame(run && !p.running && t % 8 === 0 ? [dir] : [], [dir])
  }
  const left = Math.max(0, e.windup - e.actFrame)
  if (e.act === 'lash' && now?.phase !== 'recovery') {
    const { from, to } = w.spool ?? lashSpan(w, e)
    const pace = Math.abs(to - from) / attacks.lash.active
    // 还有几帧扫到脚边，负的是已经扫过去了
    const wait = left + ((p.x - (w.spool?.x ?? from)) * e.facing - SWEEP.w / 2 - 16) / pace
    if (wait > -5) {
      if (!p.grounded) return frame([], ['jump'])
      if (wait <= 9) return p.move ? frame(['dodge'], [e.facing > 0 ? 'left' : 'right']) : p.dodge > 0 ? frame() : frame(['jump'], ['jump'])
      if (wait < 24) return frame()
    }
  }
  const rain = e.kite!.rain
  if (rain) {
    // 往还没扎下来的那一排的缺口里走
    const row = rain.gaps.findIndex((_, i) => rain.t - i * ROW_EVERY <= ROW_WARN + ROW_DIVE + 1)
    const gap = rain.gaps[row]
    return gap === undefined || Math.abs(gap - p.x) < 24 ? frame() : go(gap, Math.abs(gap - p.x) > 120)
  }
  if (w.spool?.phase === 'tug') {
    const { x, y } = w.spool
    const gap = x - p.x
    if (Math.abs(gap) > 70) return go(x, true)
    const face: Button = gap > 0 ? 'right' : 'left'
    if (p.grounded && y < -96) return p.move ? frame() : frame(['jump'], ['jump'])
    // 跳到够得着了再出手
    if (!p.grounded && p.y > y + 86) return frame([], ['jump'])
    return frame(t % 3 ? [] : ['attack'], ['attack', 'jump', face])
  }
  if (e.act === 'soar') return frame()
  const spool = w.spool
  if (spool && spool.phase !== 'caught' && now?.phase !== 'windup') {
    if (Math.abs(spool.x - p.x) > SPOOL_SIZE / 2 + 60) return go(spool.x, true)
    return frame(t % 3 ? [] : ['attack'], ['attack', spool.x > p.x ? 'right' : 'left'])
  }
  if (e.act === 'glide' && now?.phase !== 'recovery') {
    // 还有几帧冲到头顶
    const wait = left + ((p.x - e.x) * e.facing) / GLIDE_SPEED
    if (wait > -7 && wait < 34 && Math.abs(p.x - e.aimX) < 170) {
      if (p.dodge > 0) return frame()
      if (!p.grounded) return frame([], ['jump'])
      if (wait <= 21 && wait >= 15 && !p.move) return frame(['jump'], ['jump'])
      return wait <= 6 && wait > 0 ? frame(['dodge'], [e.facing > 0 ? 'left' : 'right']) : frame()
    }
  }
  if (e.act === 'weave' && now?.phase !== 'recovery') {
    const spots = [-0.5, 0.5].map((k) => e.aimX + k * ARCH_GAP).filter((x) => x > w.minX && x < w.maxX)
    const to = spots.sort((a, b) => Math.abs(a - p.x) - Math.abs(b - p.x))[0]
    // 头上抖下来一片，就在拱洞里让半步
    const drop = w.shots.find((s) => s.act === 'rattle' && !s.reflected && Math.abs(driftTo(w, s) - p.x) < 36)
    if (drop) return go(p.x + (driftTo(w, drop) > to ? -50 : 50))
    return Math.abs(to - p.x) > 46 ? go(to) : frame()
  }
  const disc = w.shots.find((s) => s.act === 'rattle' && !s.reflected && Math.abs(driftTo(w, s) - p.x) < 38)
  if (disc) return go(p.x + (p.x >= driftTo(w, disc) ? 50 : -50))
  // 两边都快落到地上了，就在空当里等着
  if (p.grounded && w.shots.some((s) => s.act === 'rattle' && !s.reflected && s.y > -170 && Math.abs(driftTo(w, s) - p.x) < 95)) return frame()
  return null
}

/** 看得懂预警：该闪就闪，该跳就跳，会打回鬼火 */
export const careful: Bot = (w, t) => {
  const p = w.player
  if (w.chase && !w.chase.over) return outrun(w, t)
  if (p.rooted > 0) return frame(t % 6 ? [] : [t % 12 ? 'left' : 'right'])
  const near = (x: number, range: number) => Math.abs(x - p.x) < range
  const danger = w.enemies.some((e) => {
    if (!e.act || !['butt', 'slam', 'whip', 'charge', 'clap', 'drop', 'peck', 'dive', 'riposte', 'snap', 'burst', 'swat', 'swab', 'nip', 'fold'].includes(e.act) || !near(e.x, 240)) return false
    const left = e.windup - e.actFrame
    // 蓄力末尾停手，出手瞬间闪开
    return left <= 2 && left > -14
  })
  if (danger) return p.dodge > 0 ? frame() : frame(['dodge'])
  const kite = faceKite(w, t)
  if (kite) return kite
  const bird = meetSwallow(w)
  if (bird) return bird
  const hawk = hopStakes(w) ?? faceHawk(w, t) ?? popBag(w, t)
  if (hawk) return hawk
  const writer = w.enemies.find((e) => e.kind === 'brush' && e.state === 'idle')
  const dodgeWyrm = faceWyrm(w, writer)
  if (dodgeWyrm) return dodgeWyrm
  if (writer?.act === 'glyph') {
    const out = readGlyph(w, writer)
    if (out) return out
  }
  // 两扇门夹过来：先停手，合上之前跳起来
  const gate = w.enemies.find((e) => e.act === 'shut' && e.actFrame <= e.windup + attacks.shut.active && near(e.x, 260))
  if (gate && (mateOf(w, gate)?.x ?? gate.x) > p.x !== gate.x > p.x) {
    const left = gate.windup - gate.actFrame
    // 手里的招收不回来，就朝近的那扇外面闪
    const other = mateOf(w, gate)!
    const out = (near(gate.x, Math.abs(other.x - p.x)) ? gate : other).x > p.x ? 'right' : 'left'
    if (left <= 5) return !p.grounded || p.dodge > 0 ? frame([], ['jump']) : p.move ? frame(['dodge'], [out]) : frame(['jump'], ['jump'])
    if (left < 34) return frame()
  }
  // 临摹生：起势就躲开，等它收招再打
  const mimic = w.enemies.find((e) => e.act === 'copy' && near(e.x, 300))
  if (mimic) {
    const left = mimic.windup - mimic.actFrame
    const going = left > -mimic.span!.active
    const [from, reach] = mimic.copy === 'plunge' ? [mimic.aimX, 75] : [mimic.x, 200]
    const away = from > p.x ? 'left' : 'right'
    if (mimic.copy === 'plunge' ? left < LEAP_FRAMES && going : left <= 2 && going) {
      if (p.dodge > 0) return frame()
      if (near(from, reach)) return frame(mimic.copy === 'plunge' || p.dodgeCooldown > 0 ? [] : ['dodge'], [away])
      return frame()
    }
    if (left > 0 && left < 26) return frame()
  }
  // 老鼠窜到跟前才闪，太早了躲不过去
  if (w.enemies.some((e) => e.act === 'pilfer' && e.actFrame > e.windup && near(e.x, 75))) return p.dodge > 0 ? frame() : frame(['dodge'])
  // 墨包停在脚边就走开
  const bulge = w.enemies.find((e) => isBrewing(e) && near(e.x, 66))
  if (bulge && p.grounded) {
    const left = bulge.windup + LURK_CREEP + LURK_LOCK - bulge.actFrame
    // 脚下有墨走不快，就等它蹿出来的一瞬闪开
    return frame(left <= 2 && near(bulge.x, 54) ? ['dodge'] : [], [bulge.x > p.x ? 'left' : 'right'])
  }
  // 脚下有墨，旁边又有妖怪或者老鼠，就跳起来砸干净
  if (inkAt(w, p.x) && !p.move && p.dodge === 0 && p.hurt === 0 && w.enemies.some((e) => e.state !== 'dead' && (e.kind === 'rat' || near(e.x, SPLASH_REACH)))) {
    if (p.grounded) return frame(['jump'], ['jump'])
    return p.vy < -2 ? frame([], ['jump']) : frame(['attack'], ['attack', 'down'])
  }
  // 老鼠得手了就跑着追
  const thief = w.enemies.find((e) => e.loot && e.state !== 'dead')
  if (thief && !near(thief.x, 90)) {
    const dir = thief.x > p.x ? 'right' : 'left'
    return frame(!p.running && t % 8 === 0 ? [dir] : [], [dir])
  }
  // 落雷锁定后往旁边闪，锚头飞到跟前就挥棍
  const bolt = w.bolts.find((b) => near(b.x, BOLT_HALF + 24) && BOLT_WARN - b.age < 24 && b.age <= BOLT_WARN)
  if (bolt) return BOLT_WARN - bolt.age < 4 && p.dodge === 0 ? frame(['dodge']) : frame([], [bolt.x > p.x ? 'left' : 'right'])
  const hook = w.enemies.map(anchorAt).find((a) => a && near(a.x, 135))
  if (hook) return frame(t % 3 ? [] : ['attack'], ['attack', hook.x > p.x ? 'right' : 'left'])
  const bomb = w.enemies.find((e) => e.act === 'burst' && e.windup - e.actFrame < 30 && near(e.x, BLAST_RADIUS + 30))
  if (bomb) return frame([], [bomb.x > p.x ? 'left' : 'right'])
  // 老蜃吸气时绕着走远，合壳时不硬敲
  const boss = w.boss
  if (boss?.kind === 'clam' && !w.enemies.some((e) => e.phantom && e.state !== 'dead')) {
    const inFront = (p.x - boss.x) * boss.facing > 0
    if (boss.act === 'gulp' && inFront) {
      if (near(boss.x, 150)) return frame(p.dodge ? [] : ['dodge', 'cloud'], [boss.facing > 0 ? 'left' : 'right'])
      return frame(t % 8 ? [] : [boss.facing > 0 ? 'right' : 'left'], [boss.facing > 0 ? 'right' : 'left'])
    }
    if (isShut(boss) && near(boss.x, 180) && !w.shots.some((s) => near(s.x, 110))) return frame([], [p.x > boss.x ? 'right' : 'left'])
  }
  if (w.enemies.some((e) => e.act === 'swat' && near(e.x, 150) && e.windup - e.actFrame < 30 && e.actFrame <= e.windup)) return frame()
  if (w.enemies.some((e) => e.act && ['slam', 'whip'].includes(e.act) && near(e.x, 200) && e.windup - e.actFrame < 14 && e.actFrame <= e.windup)) return frame()
  const snare = w.enemies.find((e) => e.act === 'snare' && e.windup - e.actFrame < 12 && e.actFrame <= e.windup && near(e.aimX, 70))
  if (snare) return frame(p.grounded ? ['jump'] : [], ['jump'])
  // 钟浪逼近时起跳
  if (w.shots.some((s) => s.wave && near(s.x, 95) && (s.x - p.x) * s.vx < 0)) return frame(p.grounded ? ['jump'] : [], ['jump'])
  const shot = w.shots.find((s) => !s.wave && !s.reflected && near(s.x, 110) && (s.x - p.x) * s.vx < 0)
  if (shot) return frame(t % 4 ? [] : ['attack'], ['attack', shot.x > p.x ? 'right' : 'left'])
  if (writer) {
    const out = denyInk(w, t, writer)
    if (out) return out
  }
  // 蓑衣鹭架着招时用挑山破开
  const guard = w.enemies.find((e) => e.kind === 'heron' && e.state === 'idle' && !e.act && e.dizzy === 0 && near(e.x, 95))
  if (guard && w.castBlock('launcher') === null) return frame(['launcher'], [guard.x > p.x ? 'right' : 'left'])
  // 篾骨将没扎稳就挑起来
  const frail = w.enemies.find((e) => e.kind === 'bamboo' && e.state === 'idle' && e.grounded && e.braced === 0 && near(e.x, 95))
  if (frail && w.castBlock('launcher') === null) return frame(['launcher'], [frail.x > p.x ? 'right' : 'left'])
  // 门神：看见一扇去补画就抢着打断；平时挑体力厚的那扇打，好一起放倒
  const painter = w.enemies.find((e) => e.kind === 'guard' && e.state === 'idle' && fallenMate(w, e))
  if (painter) {
    if (painter.act === 'repaint' && near(painter.x, 95) && w.castBlock('launcher') === null) return frame(['launcher'], [painter.x > p.x ? 'right' : 'left'])
    return mash(w, t, painter)
  }
  const target = nearest(w)
  const mate = target?.kind === 'guard' ? mateOf(w, target) : undefined
  return mash(w, t, mate && mate.hp > target.hp + 60 ? mate : target)
}

/** 在上面的基础上会放技能，更接近真人打法 */
export const skilled =
  (base: Bot): Bot =>
  (w, t) => {
    const input = base(w, t)
    const e = nearest(w)
    // 灵力见底，身边又暂时没有妖怪，就顺手去捡玉露
    const dew = w.hero.mp < 40 && input.pressed.every((b) => b === 'attack') ? w.dews.find((n) => n.floor === undefined && Math.abs(n.x - w.player.x) < 260) : undefined
    if (dew && w.player.grounded && !w.player.move && (!e || Math.abs(e.x - w.player.x) > 120)) return frame([], [dew.x > w.player.x ? 'right' : 'left'])
    if (!e || input.pressed.some((b) => b !== 'attack') || Math.abs(e.x - w.player.x) > 130 || isShut(e) || t % 11) return input
    // 起风时先挑山，让风把它送去撞同伙
    const wind = blowing(w)
    const lend = wind !== 0 && e.grounded && w.castBlock('launcher') === null && w.enemies.some((o) => o !== e && o.state === 'idle' && (o.x - e.x) * wind > 0 && Math.abs(o.x - e.x) < 260)
    if (lend) return frame(['launcher'], [e.x > w.player.x ? 'right' : 'left'])
    const ready = [...skillIds].reverse().find((id) => id !== 'cloud' && w.castBlock(id) === null && (id !== 'chase' || canChase(w)))
    return ready ? frame([ready], [...input.held]) : input
  }
