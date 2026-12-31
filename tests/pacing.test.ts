import { describe, expect, it } from 'vitest'
import { slots, type Rarity } from '../src/core/gear'
import { stages, type Route } from '../src/core/stage'
import { World } from '../src/core/world'
import { careful, skilled, spendSand, trek } from './bots'

/**
 * 刷第四关划不划算。前三关各打一趟，再刷五趟第三关到建议等级，之后一直刷 last，直到全身仙品。
 * 第四关上路下路轮着走。跑得久，单独放一个文件，好和别的测试同时跑
 */
const GRIND = 5
function grind(seed: number, last: 'mural' | 'ridge', limit = 60) {
  const w = new World(undefined, undefined, [])
  w.luck = seed
  const full = (rarity: Rarity) => slots.every((slot) => (w.bag.worn[slot]?.rarity ?? -1) >= rarity)
  const bot = skilled(careful)
  let [runs, frames, downs] = [0, 0, 0]
  while (runs < limit && !full(3)) {
    const id = runs < 3 ? (['cloud', 'ferry', 'mural'] as const)[runs] : runs < 3 + GRIND ? 'mural' : last
    const route: Route = runs % 2 ? 'low' : 'high'
    w.enterStage(stages[id])
    trek(w, bot, route)
    frames += w.run!.frames
    if (id === 'ridge') downs += w.run!.deaths
    spendSand(w)
    runs++
  }
  return { 趟数: runs, 分钟: Math.round(frames / 3600), 第四关倒下: downs }
}

const SEEDS = 8
const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length

describe('一直刷第四关', () => {
  const ridge = Array.from({ length: SEEDS }, (_, i) => grind(i * 7919 + 1, 'ridge'))
  const mural = Array.from({ length: SEEDS }, (_, i) => grind(i * 7919 + 1, 'mural'))
  if (process.env.BALANCE) {
    console.table(ridge)
    console.table(mural)
  }

  it('全身仙品平均二十五到三十四趟，运气再好也得十八趟', () => {
    expect(mean(ridge.map((r) => r.趟数))).toBeGreaterThan(25)
    expect(mean(ridge.map((r) => r.趟数))).toBeLessThan(34)
    expect(Math.min(...ridge.map((r) => r.趟数))).toBeGreaterThanOrEqual(18)
  })

  it('趟数比一直刷第三关少，花的时间却不比它短，不是捷径', () => {
    expect(mean(ridge.map((r) => r.趟数))).toBeLessThan(mean(mural.map((r) => r.趟数)))
    expect(mean(ridge.map((r) => r.分钟))).toBeGreaterThan(mean(mural.map((r) => r.分钟)) * 0.95)
  })
})
