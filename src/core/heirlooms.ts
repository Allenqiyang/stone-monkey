import { applyHit, tickSpec } from './combat'
import { setPower } from './gear'
import { clamp, overlaps, placeBox, type Rect } from './geometry'
import { pullSpool } from './kite'
import { CLOUD_SPEED, isActive, totalFrames, type MoveId } from './moves'
import { PUDDLE_HALF } from './puddles'
import { craftEdge } from './ridge-gear'
import type { SkillId } from './skills'
import { hurtbox, untouchable, type Entity } from './state'
import type { World } from './world'

// 第三关的五套装备里，动静大的几样：金墨、重影、墨影、墨龙
const S = setPower

/** 门神两件：棍子直接打出来的普攻更疼，下砸不算。砚池两件只管下砸。第四关的几套另外写在 ridge-gear.ts */
export function staffEdge(w: World, move: MoveId) {
  const own = craftEdge(w, move)
  if (move === 'slam') return own * (w.sets.tadpole >= 2 ? 1 + S.tadpole.slam : 1)
  return own * (w.sets.guard >= 2 && /^(light|air|thrust)/.test(move) ? 1 + S.guard.light : 1)
}

// ---------- 砚池：金墨 ----------

/** 下砸落地，留下一洼金墨。不占墨洼的名额，老鼠钻不了，秃笔翁也蘸不了 */
export function gild(w: World, x: number) {
  if (w.sets.tadpole < 4) return
  w.gilt.push({ id: w.nextId++, x, age: 0, left: S.tadpole.pool })
  while (w.gilt.length > S.tadpole.pools) w.gilt.shift()
  w.emit({ type: 'gild', x })
}
export const inGilt = (w: World, e: { x: number; grounded: boolean; y: number }) => e.grounded && e.y >= 0 && w.gilt.some((n) => Math.abs(n.x - e.x) <= PUDDLE_HALF)

// ---------- 门神：重影 ----------

/** 如意砸落下后，记住打在哪，过一会儿再来一记 */
export function castDoor(w: World) {
  const box = w.playerHitbox
  if (w.sets.guard < 4 || !box) return
  w.echoes.push({ box, x: w.player.x, dir: w.player.facing, wait: S.guard.delay })
}

// ---------- 临摹：墨影 ----------

const traced: ReadonlySet<SkillId> = new Set(['launcher', 'whirl', 'cloud'])

/** 用过挑山、风火棍、筋斗云，墨影在原地候着，过一阵照样再使一遍 */
export function castShade(w: World, id: SkillId) {
  if (w.sets.copycat < 4 || !traced.has(id) || w.shadeRest > 0) return
  const { x, y, facing } = w.player
  w.shadeRest = S.copycat.rest
  w.entities.push({ id: w.nextId++, kind: 'shade', x, y, facing, age: -S.copycat.wait, life: totalFrames(w.moves[id]), scale: 1, hit: new Set(), move: id, log: new Map() })
}

/** 墨影一帧帧地重放整招 */
export function stepShade(w: World, n: Entity) {
  const [move, log] = [n.move!, n.log!]
  if (n.age === 1) w.emit({ type: 'shade', move, x: n.x, y: n.y, dir: n.facing })
  if (n.age <= 0) return
  const def = w.moves[move]
  if (!isActive(def, n.age)) return
  if (move === 'cloud') n.x = clamp(n.x + n.facing * CLOUD_SPEED, w.minX, w.maxX)
  const box = placeBox(def.hitbox, n.x, n.y, n.facing)
  pullSpool(w, box)
  for (const e of [...w.enemies]) {
    if (untouchable(e) || e.dying || !overlaps(box, hurtbox(e))) continue
    const seen = log.get(e.id) ?? { count: 0, frame: -Infinity }
    if (seen.count >= def.hits || n.age - seen.frame < def.hitGap) continue
    const final = seen.count + 1 === def.hits || n.age + def.hitGap > def.startup + def.active
    log.set(e.id, { count: final ? def.hits : seen.count + 1, frame: n.age })
    const spec = final ? def : tickSpec(def, move === 'whirl' ? clamp((n.x + n.facing * 40 - e.x) * 0.14, -6, 6) * n.facing : 1.2)
    applyHit(w, e, { ...spec, damage: spec.damage * S.copycat.shade }, n.facing, move, box, final)
  }
}

// ---------- 画龙：墨龙 ----------

const WYRM_PACE = 40

/** 连击每满几下，腾起一条墨龙横扫镜头里的敌人。它自己打中的不会接着触发 */
export function callWyrm(w: World) {
  if (w.sets.brush < 4 || w.wyrmRest > 0 || w.combo.hits % S.brush.every !== 0) return
  const { x, facing } = w.player
  w.wyrmRest = S.brush.rest
  w.entities.push({ id: w.nextId++, kind: 'wyrm', x: x - facing * S.brush.reach, y: 0, facing, age: 0, life: Math.ceil((S.brush.reach * 2) / WYRM_PACE), scale: 1, hit: new Set() })
  w.emit({ type: 'wyrm', x, dir: facing })
}

export function stepSetWyrm(w: World, n: Entity) {
  const from = n.x
  n.x += n.facing * WYRM_PACE
  // 场地外面的不管
  const box: Rect = { x: Math.min(from, n.x) - 30, y: -210, w: WYRM_PACE + 60, h: 216 }
  pullSpool(w, box)
  for (const e of [...w.enemies]) {
    if (untouchable(e) || e.dying || n.hit.has(e.id) || !overlaps(box, hurtbox(e))) continue
    n.hit.add(e.id)
    applyHit(w, e, { damage: S.brush.damage, hitstop: 6, hitstun: 44, knockX: 4, knockY: -11, airKnockX: 4, airKnockY: -8, shake: 6 }, n.facing, 'slam', box, true)
  }
}

export function stepHeirlooms(w: World) {
  if (w.shadeRest > 0) w.shadeRest--
  if (w.wyrmRest > 0) w.wyrmRest--
  w.gilt = w.gilt.filter((n) => {
    n.age++
    return --n.left > 0
  })
  w.echoes = w.echoes.filter((n) => {
    if (--n.wait > 0) return true
    w.emit({ type: 'doorEcho', x: n.box.x + n.box.w / 2, dir: n.dir })
    const def = w.moves.light5
    for (const e of [...w.enemies]) {
      if (untouchable(e) || e.dying || !overlaps(n.box, hurtbox(e))) continue
      applyHit(w, e, { ...def, damage: def.damage * staffEdge(w, 'light5') * S.guard.echo }, e.x >= n.x ? 1 : -1, 'light5', n.box, true)
    }
    return false
  })
}
