import { describe, expect, it } from 'vitest'
import type { EnemyKind } from '../src/core/enemies'
import { maxHp } from '../src/core/skills'
import { World } from '../src/core/world'
import { careful, masher, type Bot } from './bots'

function fightOnce(kinds: EnemyKind[], bot: Bot, offset: number) {
  const w = new World(undefined, undefined, kinds.map((kind, i) => ({ kind, x: 1290 + offset + i * 70 })))
  w.player.x = 1000
  let [lost, kills, t] = [0, 0, 0]
  let down = false
  for (; t < 60 * 90 && kills < kinds.length && !down; t++) {
    w.step(bot(w, t))
    for (const e of w.events) {
      if (e.type === 'playerHit') lost += e.damage
      if (e.type === 'kill') kills++
      if (e.type === 'playerDown') down = true
    }
  }
  return { lost, seconds: Math.round(t / 6) / 10, won: kills >= kinds.length }
}

/** 单场结果受站位影响很大，从多个距离各打一场取平均 */
function fight(kinds: EnemyKind[], bot: Bot) {
  const runs = Array.from({ length: 10 }, (_, i) => fightOnce(kinds, bot, i * 11))
  const mean = (pick: (r: (typeof runs)[number]) => number) => Math.round((runs.reduce((sum, r) => sum + pick(r), 0) / runs.length) * 10) / 10
  return { lost: mean((r) => r.lost), seconds: mean((r) => r.seconds), won: runs.every((r) => r.won) }
}

const groups: [string, EnemyKind[]][] = [
  ['菇伞童', ['shroom']],
  ['瓮中灵', ['jar']],
  ['缠根藤', ['vine']],
  ['苔石魈', ['brute']],
  ['三只菇伞童', ['shroom', 'shroom', 'shroom']],
  ['混编小队', ['vine', 'shroom', 'jar']],
  ['蓑衣鹭', ['heron']],
  ['两只鼓灯鲀', ['puffer', 'puffer']],
  ['拖锚鲶', ['catfish']],
  ['莲灯婆护着菇伞童', ['lotus', 'shroom']],
  ['两只墨蝌蚪', ['tadpole', 'tadpole']],
  ['偷油鼠', ['rat']],
  ['两扇门神', ['guard', 'guard']],
  ['临摹生', ['copycat']],
  ['两只沙燕', ['swallow', 'swallow']],
  ['三只沙燕', ['swallow', 'swallow', 'swallow']],
  ['风囊鼬', ['weasel']],
  ['牵线童', ['flyer']],
  ['风囊鼬带两只菇伞童', ['weasel', 'shroom', 'shroom']],
  ['牵线童和沙燕', ['flyer', 'swallow']],
  ['篾骨将', ['bamboo']],
  ['篾骨将和风囊鼬', ['bamboo', 'weasel']],
]

describe('难度', () => {
  const table = groups.map(([name, kinds]) => ({ name, mash: fight(kinds, masher), smart: fight(kinds, careful) }))
  if (process.env.BALANCE) console.table(table.map((r) => ({ 对手: r.name, 乱按掉血: r.mash.lost, 乱按用时: r.mash.seconds, 乱按胜: r.mash.won, 会躲掉血: r.smart.lost, 会躲用时: r.smart.seconds, 会躲胜: r.smart.won })))
  const total = (key: 'mash' | 'smart') => table.reduce((sum, r) => sum + r[key].lost, 0)

  it('看预警应对，总体比乱按少掉至少一半体力', () => {
    expect(total('smart')).toBeLessThan(total('mash') * 0.5)
  })

  it('乱按打每种小怪都要付出代价', () => {
    // 这两种靠给同伙添乱，单独一只时不疼，看它们带着别人来的那两组
    const helpers = ['风囊鼬', '牵线童']
    for (const r of table) if (!helpers.includes(r.name)) expect(r.mash.lost, r.name).toBeGreaterThan(0)
  })

  it('会应对的玩家能打赢每一组，剩余体力过半', () => {
    for (const r of table) {
      expect(r.smart.won, r.name).toBe(true)
      expect(r.smart.lost, r.name).toBeLessThan(maxHp(1) / 2)
    }
  })
})
