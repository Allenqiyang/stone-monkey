import { isShut } from './ai'
import { attacks } from './attacks'
import { BRUSH_POOL } from './brush'
import { applyHit } from './combat'
import { setPower } from './gear'
import { overlaps, type Rect } from './geometry'
import { pullSpool } from './kite'
import { hurtPlayer } from './player'
import { pour } from './puddles'
import { MAX_FURY } from './skills'
import { EDGE, GROUND_Y, hurtbox, SHOT_REFLECT_DAMAGE, untouchable, type Shot } from './state'
import type { World } from './world'

const SHOT_LIFE = 190
const SHOT_SIZE = 13

export function stepShots(w: World, foesMove: boolean) {
  const swing = w.playerHitbox
  w.shots = w.shots.filter((s) => {
    // 打回去的鬼火不受子弹时间影响
    if (foesMove || s.reflected) {
      s.age++
      s.x += s.vx
      s.y += s.vy
      if (s.lob && !s.reflected) s.vy += 0.21
    }
    if (s.wave) {
      const wave: Rect = { x: s.x - 17, y: -36, w: 34, h: 36 }
      const { damage, stun, knockX, knockY } = attacks[s.act]
      if (overlaps(wave, w.playerHurtbox)) hurtPlayer(w, { damage, stun, knockX, knockY }, s.vx >= 0 ? 1 : -1)
      return s.age < SHOT_LIFE && s.x > w.minX - EDGE && s.x < w.maxX + EDGE
    }
    const box: Rect = { x: s.x - SHOT_SIZE, y: s.y - SHOT_SIZE, w: SHOT_SIZE * 2, h: SHOT_SIZE * 2 }
    const pop = () => {
      w.emit({ type: 'shotPop', x: s.x, y: s.y })
      return false
    }

    if (!s.reflected && swing && overlaps(box, swing)) {
      reflect(w, s)
      return true
    }
    if (s.reflected) {
      if (pullSpool(w, box)) return pop()
      const target = w.enemies.find((e) => !untouchable(e) && !e.dying && overlaps(box, hurtbox(e)))
      if (target) {
        // 趁老蜃张口打进嘴里，格外疼
        const inside = target.kind === 'clam' && !target.phantom && !isShut(target) ? 1.8 : 1
        applyHit(w, target, {
          damage: SHOT_REFLECT_DAMAGE * s.power * inside, hitstop: 7, hitstun: 44, knockX: 5, knockY: -6, airKnockX: 5, airKnockY: -5, shake: 5,
        }, s.vx >= 0 ? 1 : -1, 'light1', box, true)
        return pop()
      }
    } else if (overlaps(box, w.playerHurtbox)) {
      const { damage, stun, knockX, knockY } = attacks[s.act]
      const result = hurtPlayer(w, { damage, stun, knockX, knockY }, s.vx >= 0 ? 1 : -1)
      if (result === 'hit') return pop()
    }
    if (s.y >= GROUND_Y - 4) {
      // 没打回去的墨团落地成一洼
      if (s.act !== 'splash' || s.reflected) return pop()
      pour(w, s.x, BRUSH_POOL)
      return false
    }
    return s.age < SHOT_LIFE && s.x > w.minX - EDGE && s.x < w.maxX + EDGE
  })
  w.shots.push(...w.extraShots.splice(0))
}

/** 用棍子把鬼火打回给主人 */
function reflect(w: World, s: Shot) {
  const p = w.player
  const owner = w.enemies.find((e) => e.id === s.owner && e.state !== 'dead')
  const tx = owner ? owner.x : s.x + p.facing * 200
  const ty = owner ? owner.y - 45 : s.y
  const len = Math.max(1, Math.hypot(tx - s.x, ty - s.y))
  s.vx = ((tx - s.x) / len) * 11
  s.vy = ((ty - s.y) / len) * 11
  s.reflected = true
  s.power = w.sets.jar >= 2 ? 1 + setPower.jar.reflect : 1
  s.age = 0
  // 一还三：两旁再各补一发
  if (w.boon('volley')) {
    for (const turn of [-0.22, 0.22]) {
      const [c, d] = [Math.cos(turn), Math.sin(turn)]
      w.extraShots.push({ ...s, id: w.nextId++, vx: s.vx * c - s.vy * d, vy: s.vx * d + s.vy * c })
    }
  }
  p.hitstop = Math.max(p.hitstop, 4)
  p.hasHit = true
  w.hero.fury = Math.min(MAX_FURY, w.hero.fury + 6)
  w.emit({ type: 'reflect', x: s.x, y: s.y, dir: s.vx >= 0 ? 1 : -1 })
}
