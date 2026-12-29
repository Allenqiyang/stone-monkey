import { daze, interrupt, isShut } from './ai'
import { BOLT_HALF, BOLT_LOCK, BOLT_WARN } from './attacks'
import { applyHit } from './combat'
import { enemyDefs } from './enemies'
import { approach, clamp, overlaps, type Rect } from './geometry'
import { hurtPlayer } from './player'
import { hurtbox, untouchable } from './state'
import type { World } from './world'

const lerpTo = (a: number, b: number, t: number) => a + (b - a) * t

/** 雷雨段落里，每隔一阵就有一道雷追着玩家落下，可以引去劈小怪 */
export function stepStorm(w: World) {
  const { run, section, player: p } = w
  if (run?.phase === 'fight' && run.timer === 0 && section?.storm && p.dead === 0) {
    if (++w.stormClock >= section.storm * (w.boss?.rage ? 0.75 : 1)) {
      w.stormClock = 0
      const rock = section.rocks
      w.bolts.push({ id: w.nextId++, x: p.x, age: 0, rock })
      w.emit({ type: 'boltWarn', x: p.x, rock })
      // 钟乳石成双成对地掉，另一根随便落在哪
      if (rock) w.bolts.push({ id: w.nextId++, x: lerpTo(w.minX, w.maxX, w.random()), age: -14, rock })
    }
  }
  w.bolts = w.bolts.filter((b) => {
    b.age++
    // 石头掉在哪就是哪，只有雷会追人
    if (b.age < BOLT_WARN - BOLT_LOCK && !b.rock) b.x = clamp(approach(b.x, p.x, 7), w.minX, w.maxX)
    if (b.age === BOLT_WARN) strikeBolt(w, b.x, b.rock)
    return b.age < BOLT_WARN + 14
  })
}

function strikeBolt(w: World, x: number, rock = false) {
  const p = w.player
  w.emit({ type: 'bolt', x, rock })
  // 石头不长眼，深处也不会像妖怪那样越砸越狠
  const sting = rock ? 13 / Math.sqrt(w.stage.power?.damage ?? 1) : 15
  if (Math.abs(p.x - x) < BOLT_HALF + 14) hurtPlayer(w, { damage: sting, stun: 28, knockX: 5, knockY: -9 }, p.x >= x ? 1 : -1)
  const area: Rect = { x: x - BOLT_HALF, y: -600, w: BOLT_HALF * 2, h: 606 }
  for (const e of [...w.enemies]) {
    if (untouchable(e) || e.dying || !overlaps(area, hurtbox(e))) continue
    // 老蜃合着壳也扛不住雷，会被劈开
    const shut = !e.phantom && isShut(e)
    if (shut) {
      interrupt(e, 40)
      daze(w, e, 100)
      w.emit({ type: 'pry', x: e.x, y: e.y })
    } else if (enemyDefs[e.kind].poise > 0) e.poise = Math.max(1, e.poise - 60)
    applyHit(w, e, {
      damage: 62, hitstop: 8, hitstun: 50, knockX: 3, knockY: shut ? 0 : -10, airKnockX: 3, airKnockY: -7, shake: 7,
    }, e.x >= x ? 1 : -1, 'light1', area, true, true)
  }
}
