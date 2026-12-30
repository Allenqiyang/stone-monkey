import { ascendCost, ascended, BAG_SIZE, canAscend, enhanceCost, plusCap, refineCost, refineRoll, sandValue, setCounts, totalStats, type Item, type Slot } from './gear'
import type { World } from './world'

/** 换装、锻打或升级之后，重算身上的属性 */
export function refit(w: World) {
  w.stats = totalStats(w.bag.worn, w.hero.level)
  w.sets = setCounts(w.bag.worn)
  w.player.hp = Math.min(w.player.hp, w.maxHp)
  w.hero.mp = Math.min(w.hero.mp, w.maxMp)
}

export function equip(w: World, id: number): boolean {
  const { items, worn } = w.bag
  const i = items.findIndex((n) => n.id === id)
  if (i < 0) return false
  const item = items[i]
  const old = worn[item.slot]
  // 换下来的放回原来那一格
  if (old) items[i] = old
  else items.splice(i, 1)
  worn[item.slot] = item
  refit(w)
  return true
}

export function unequip(w: World, slot: Slot): boolean {
  const { items, worn } = w.bag
  const item = worn[slot]
  if (!item || items.length >= BAG_SIZE) return false
  delete worn[slot]
  items.push(item)
  refit(w)
  return true
}

/** 行囊里和身上的装备都找得到 */
export function itemOf(w: World, id: number): Item | null {
  return [...w.bag.items, ...Object.values(w.bag.worn)].find((n) => n?.id === id) ?? null
}

/** 熔成灵砂。穿在身上的要先卸下，上了锁的不熔 */
export function smelt(w: World, id: number): number {
  const { items } = w.bag
  const i = items.findIndex((n) => n.id === id)
  if (i < 0 || items[i].locked) return 0
  const [item] = items.splice(i, 1)
  const sand = sandValue(item)
  w.bag.sand += sand
  if (w.trial?.id === id) w.trial = null
  return sand
}

export function toggleLock(w: World, id: number): boolean {
  const item = itemOf(w, id)
  if (!item) return false
  item.locked = !item.locked
  return true
}

function pay(w: World, cost: number): boolean {
  if (w.bag.sand < cost) return false
  w.bag.sand -= cost
  return true
}

/** 锻打：提升主属性，上限由品质决定 */
export function enhance(w: World, id: number): boolean {
  const item = itemOf(w, id)
  if (!item || item.plus >= plusCap(item) || !pay(w, enhanceCost(item))) return false
  item.plus++
  refit(w)
  return true
}

/** 淬炼：重抽一条副属性，先放在一边等玩家拿主意 */
export function refine(w: World, id: number, index: number): boolean {
  const item = itemOf(w, id)
  if (!item?.extra[index] || !pay(w, refineCost(item))) return false
  w.trial = { id, index, extra: refineRoll(item, index, () => w.lucky()) }
  return true
}

/** 淬炼的结果换上，或者作罢保留原来的 */
export function settle(w: World, accept: boolean): boolean {
  const { trial } = w
  w.trial = null
  const item = trial && itemOf(w, trial.id)
  if (!item || !accept) return false
  item.extra[trial.index] = trial.extra
  refit(w)
  return true
}

/** 升品：锻到顶之后再往上走一档 */
export function ascend(w: World, id: number): boolean {
  const item = itemOf(w, id)
  if (!item || !canAscend(item) || !pay(w, ascendCost(item))) return false
  Object.assign(item, ascended(item, () => w.lucky()))
  if (w.trial?.id === id) w.trial = null
  refit(w)
  return true
}
