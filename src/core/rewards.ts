import { boonPower } from './boons'
import { enemyDefs, type Affix, type Enemy, type EnemyKind } from './enemies'
import { BAG_SIZE, blessed, forge, rollRarity, sandValue } from './gear'
import { clamp } from './geometry'
import { MAX_MP, xpToNext } from './skills'
import { GROUND_Y, type Loot } from './state'
import type { World } from './world'

const PEACH_HEAL = 0.4
const LEVEL_HEAL = 0.15

export function gainSand(w: World, amount: number, x: number, y: number) {
  if (!w.run || amount <= 0) return
  // 无底洞里的灵砂先背在身上，活着上去才算数
  if (w.dive) w.dive.haul += amount
  else w.bag.sand += amount
  w.run.sand += amount
  w.emit({ type: 'sand', x, y, amount })
}

/** 这一只还给不给灵砂和装备。同一段重来时，上回给过的那几只就只剩经验，免得反复重来刷东西 */
export function claim(w: World, kind: EnemyKind): boolean {
  const { run } = w
  if (!run) return true
  const n = (run.tally[kind] ?? 0) + 1
  run.tally[kind] = n
  if (n <= (run.paid[kind] ?? 0)) return false
  run.paid[kind] = n
  return true
}

/** 练武场小怪会无限重生，掉落减半；无底洞里一层接一层，也少掉些 */
export const dropScale = { dojo: 0.5, run: 1, abyss: 0.36 }
/** 妖将额外的福缘 */
const ELITE_FORTUNE = 0.4

/** 打倒一只会掉装备的几率，以及四档品质的权重。Boss 和妖将必掉 */
export function dropOdds({ kind, elite }: { kind: EnemyKind; elite?: Affix | null }, scale: number, fortune = 0) {
  const { drop, boss } = enemyDefs[kind]
  if (!drop) return null
  return { chance: boss || elite ? 1 : drop.chance * scale, weights: blessed(drop.weights, fortune + (elite ? ELITE_FORTUNE : 0)) }
}

export function dropLoot(w: World, e: Enemy) {
  const rule = enemyDefs[e.kind].drop
  const scale = w.dive ? dropScale.abyss * (1 + w.boon('greed') * boonPower.greed.drop) : w.run ? dropScale.run : dropScale.dojo
  const odds = dropOdds(e, scale, w.stage.fortune)
  if (!rule || !odds) return
  if (!e.elite && w.lucky() > odds.chance) return
  for (let i = 0; i < rule.count; i++) {
    const rarity = rollRarity(odds.weights, w.lucky())
    const item = forge(w.bag.nextId++, rule.theme, rarity, w.hero.level, () => w.lucky())
    w.loot.push({ id: item.id, item, x: e.x, y: e.y - 40, vx: (i - (rule.count - 1) / 2) * 3 + (w.lucky() - 0.5) * 2, vy: -7 - w.lucky() * 2, age: 0 })
    w.emit({ type: 'drop', x: e.x, y: e.y - 40, item })
  }
}

export function stepLoot(w: World) {
  const p = w.player
  // 通关收尾时，地上的装备全部飞向玩家，不会漏捡
  const pull = w.run?.phase === 'ending' ? Infinity : 150
  w.loot = w.loot.filter((n) => {
    n.age++
    const dx = p.x - n.x
    const dy = p.y - 40 - n.y
    if (n.age > 34 && p.dead === 0 && Math.hypot(dx, dy) < pull) {
      const speed = Math.min(16, 3 + (n.age - 34) * 0.4) / Math.max(1, Math.hypot(dx, dy))
      n.x += dx * speed
      n.y += dy * speed
      if (Math.hypot(p.x - n.x, p.y - 40 - n.y) > 30) return true
      pickUp(w, n)
      return false
    }
    n.x = clamp(n.x + n.vx, w.minX, w.maxX)
    n.vx *= 0.96
    n.vy = Math.min(n.vy + 0.45, 10)
    n.y = Math.min(GROUND_Y - 12, n.y + n.vy)
    return true
  })
}

export function pickUp(w: World, n: Loot) {
  let sand = 0
  if (w.bag.items.length < BAG_SIZE) w.bag.items.push(n.item)
  else {
    // 行囊满了就地熔成灵砂
    sand = sandValue(n.item)
    if (w.dive) w.dive.haul += sand
    else w.bag.sand += sand
  }
  w.emit({ type: 'loot', x: n.x, y: n.y, item: n.item, sand })
}

export function gainXp(w: World, xp: number) {
  const h = w.hero
  h.xp += xp
  while (h.xp >= xpToNext(h.level)) {
    h.xp -= xpToNext(h.level)
    h.level++
    h.points++
    h.mp = MAX_MP
    if (w.dive) mend(w, w.maxHp * LEVEL_HEAL)
    else w.player.hp = w.maxHp
    w.emit({ type: 'levelUp', level: h.level })
  }
}

export function mend(w: World, amount: number) {
  const p = w.player
  const gain = Math.round(Math.min(w.maxHp - p.hp, amount * w.mending))
  if (gain <= 0 || p.dead > 0) return
  p.hp += gain
  w.emit({ type: 'heal', x: p.x, y: p.y, amount: gain })
}

export function stepPeaches(w: World) {
  const p = w.player
  const life = w.maxHp
  w.peaches = w.peaches.filter((n) => {
    n.age++
    n.vy = Math.min(n.vy + 0.4, 9)
    n.y = Math.min(GROUND_Y, n.y + n.vy)
    if (n.age < 20 || p.dead > 0 || Math.abs(n.x - p.x) > 40 || Math.abs(n.y - p.y) > 80) return true
    const amount = Math.min(life - p.hp, Math.round(life * PEACH_HEAL * w.mending))
    p.hp += amount
    w.emit({ type: 'heal', x: p.x, y: p.y, amount })
    return false
  })
}
