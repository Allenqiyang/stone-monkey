import { anchorAt, isShut } from '../src/core/ai'
import { BLAST_RADIUS, BOLT_HALF, BOLT_WARN } from '../src/core/attacks'
import type { Button, InputFrame } from '../src/core/input'
import { inkAt, SPLASH_REACH } from '../src/core/puddles'
import { skillIds } from '../src/core/skills'
import { isBrewing, type World } from '../src/core/world'

export const frame = (pressed: Button[] = [], held: Button[] = pressed): InputFrame => ({ pressed, held: new Set(held) })
export type Bot = (w: World, t: number) => InputFrame

const nearest = (w: World) =>
  w.enemies.filter((e) => e.state !== 'dead').sort((a, b) => Math.abs(a.x - w.player.x) - Math.abs(b.x - w.player.x))[0]

/** 只会追着人猛按普攻 */
export const masher: Bot = (w, t) => {
  const e = nearest(w)
  if (!e) return frame()
  const gap = e.x - w.player.x
  const dir = gap > 0 ? 'right' : 'left'
  // 悬在头顶的要跳起来打
  if (e.y < w.player.y - 80 && Math.abs(gap) < 90 && t % 40 === 0) return frame(['jump'], ['jump'])
  if (t % 7 === 0 && Math.abs(gap) < 110) return frame(['attack'], ['attack', dir])
  return frame([], Math.abs(gap) > 70 ? [dir] : [])
}

/** 看得懂预警：该闪就闪，该跳就跳，会打回鬼火 */
export const careful: Bot = (w, t) => {
  const p = w.player
  if (p.rooted > 0) return frame(t % 6 ? [] : [t % 12 ? 'left' : 'right'])
  const near = (x: number, range: number) => Math.abs(x - p.x) < range
  const danger = w.enemies.some((e) => {
    if (!e.act || !['butt', 'slam', 'whip', 'charge', 'clap', 'drop', 'peck', 'dive', 'riposte', 'snap', 'burst'].includes(e.act) || !near(e.x, 240)) return false
    const left = e.windup - e.actFrame
    // 蓄力末尾停手，出手瞬间闪开
    return left <= 2 && left > -14
  })
  if (danger) return p.dodge > 0 ? frame() : frame(['dodge'])
  // 老鼠窜到跟前才闪，太早了躲不过去
  if (w.enemies.some((e) => e.act === 'pilfer' && e.actFrame > e.windup && near(e.x, 75))) return p.dodge > 0 ? frame() : frame(['dodge'])
  // 墨包停在脚边就走开
  const bulge = w.enemies.find((e) => isBrewing(e) && near(e.x, 66))
  if (bulge && p.grounded) return frame([], [bulge.x > p.x ? 'left' : 'right'])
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
  if (w.enemies.some((e) => e.act && ['slam', 'whip'].includes(e.act) && near(e.x, 200) && e.windup - e.actFrame < 14 && e.actFrame <= e.windup)) return frame()
  const snare = w.enemies.find((e) => e.act === 'snare' && e.windup - e.actFrame < 12 && e.actFrame <= e.windup && near(e.aimX, 70))
  if (snare) return frame(p.grounded ? ['jump'] : [], ['jump'])
  // 钟浪逼近时起跳
  if (w.shots.some((s) => s.wave && near(s.x, 95) && (s.x - p.x) * s.vx < 0)) return frame(p.grounded ? ['jump'] : [], ['jump'])
  const shot = w.shots.find((s) => !s.wave && !s.reflected && near(s.x, 110) && (s.x - p.x) * s.vx < 0)
  if (shot) return frame(t % 4 ? [] : ['attack'], ['attack', shot.x > p.x ? 'right' : 'left'])
  // 蓑衣鹭架着招时用挑山破开
  const guard = w.enemies.find((e) => e.kind === 'heron' && e.state === 'idle' && !e.act && e.dizzy === 0 && near(e.x, 95))
  if (guard && w.castBlock('launcher') === null) return frame(['launcher'], [guard.x > p.x ? 'right' : 'left'])
  return masher(w, t)
}

/** 在上面的基础上会放技能，更接近真人打法 */
export const skilled =
  (base: Bot): Bot =>
  (w, t) => {
    const input = base(w, t)
    const e = nearest(w)
    if (!e || input.pressed.some((b) => b !== 'attack') || Math.abs(e.x - w.player.x) > 130 || isShut(e) || t % 11) return input
    const ready = [...skillIds].reverse().find((id) => id !== 'cloud' && w.castBlock(id) === null)
    return ready ? frame([ready], [...input.held]) : input
  }
