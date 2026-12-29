import { daze, interrupt } from './ai'
import { attacks } from './attacks'
import type { Enemy } from './enemies'
import { strike } from './foe-attacks'
import { clamp, type Rect } from './geometry'
import { pour } from './puddles'
import type { World } from './world'

/** 笔里能蓄几格墨：扫须、泼墨、写字各用掉一格 */
export const INK_FULL = 3
/** 他自己留下的墨多久就干 */
export const BRUSH_POOL = 480
/** 没墨可蘸时最多找多久，之后笔毛炸开，晕多久 */
export const PARCH_WAIT = 40
export const PARCH_DAZE = 220
/** 笔干了赶着去蘸墨，走得比平时快几倍；离墨洼中心多近就够得着 */
const THIRSTY = 2
export const DIP_REACH = 26
/** 扫须把墨甩在身前多远 */
const SWAB_POOL = 95

/** 横：贴地扫多远、多高；竖：左右各多宽。以及各自的判定帧数和伤害 */
export const HENG = { far: 620, high: 44, frames: 6, damage: 12 }
export const SHU = { half: 38, frames: 8, damage: 14 }
/** 竖的位置在落笔前多少帧锁死；横朝哪边扫，在头一笔之前多少帧定下 */
export const STROKE_LOCK = 24
const FACE_LOCK = 12

/** 一笔：从前摇结束起第几帧落下。竖另写离锁定位置多远 */
export interface Stroke {
  kind: 'heng' | 'shu'
  at: number
  dx?: number
}
export type GlyphId = 'yi' | 'shi' | 'chuan' | 'san' | 'jing'
/** rage 是发怒之后才会写的 */
export const glyphs: Record<GlyphId, { char: string; strokes: Stroke[]; rage?: boolean }> = {
  yi: { char: '一', strokes: [{ kind: 'heng', at: 0 }] },
  shi: { char: '十', strokes: [{ kind: 'heng', at: 0 }, { kind: 'shu', at: 30 }] },
  chuan: { char: '川', strokes: [{ kind: 'shu', at: 0, dx: -150 }, { kind: 'shu', at: 18 }, { kind: 'shu', at: 36, dx: 150 }] },
  san: { char: '三', rage: true, strokes: [{ kind: 'heng', at: 0 }, { kind: 'heng', at: 40 }, { kind: 'heng', at: 80 }] },
  jing: { char: '井', rage: true, strokes: [{ kind: 'heng', at: 0 }, { kind: 'heng', at: 40 }, { kind: 'shu', at: 70, dx: -75 }, { kind: 'shu', at: 84, dx: 75 }] },
}
export const strokeFrames = (s: Stroke) => (s.kind === 'heng' ? HENG : SHU).frames

/** 写完这个字要多久。收招照旧 */
export const glyphSpan = (id: GlyphId) => ({ active: Math.max(...glyphs[id].strokes.map((s) => s.at + strokeFrames(s))), recovery: attacks.glyph.recovery })

/** 离前摇结束还有（负数）或过了多少帧 */
export const penAt = (e: Enemy) => e.actFrame - e.windup

/** 这个字里的竖从第几帧起不再跟着人走。几笔竖一起锁，中间的空当才不会变 */
const lockAt = (id: GlyphId) => Math.min(...glyphs[id].strokes.filter((s) => s.kind === 'shu').map((s) => s.at)) - STROKE_LOCK
export const strokesLocked = (e: Enemy) => penAt(e) >= lockAt(e.glyph!)

/** 从会写的字里挑一个，不和上一次重样 */
export function pickGlyph(w: World, e: Enemy): GlyphId {
  const known = (Object.keys(glyphs) as GlyphId[]).filter((id) => id !== e.glyph && (e.rage || !glyphs[id].rage))
  return known[Math.min(known.length - 1, Math.floor(w.random() * known.length))]
}

/** 这一笔打得到的地方 */
export function strokeBox(e: Enemy, s: Stroke): Rect {
  if (s.kind === 'heng') return { x: e.facing > 0 ? e.x : e.x - HENG.far, y: e.y - HENG.high, w: HENG.far, h: HENG.high }
  return { x: e.aimX + (s.dx ?? 0) - SHU.half, y: -600, w: SHU.half * 2, h: 600 }
}

/** 落笔之前一直盯着玩家：先定下朝哪边扫，再锁死竖的位置 */
export function aimPen(w: World, e: Enemy) {
  if (penAt(e) < -FACE_LOCK) e.facing = w.player.x >= e.x ? 1 : -1
  if (!strokesLocked(e)) e.aimX = w.player.x
}

/** 按笔顺一笔笔打下来，每一笔都留下一洼墨 */
export function write(w: World, e: Enemy, t: number) {
  aimPen(w, e)
  for (const s of glyphs[e.glyph!].strokes) {
    const k = t - s.at
    if (k < 1 || k > strokeFrames(s)) continue
    const box = strokeBox(e, s)
    const end = s.kind === 'heng' ? clamp(e.x + e.facing * HENG.far, w.minX, w.maxX) : box.x + SHU.half
    if (k === 1) {
      e.struck = false
      w.emit({ type: 'stroke', kind: s.kind, x: s.kind === 'heng' ? e.x : end, to: end })
      // 落在场外的那一笔不留墨
      if (end >= w.minX && end <= w.maxX) pour(w, end, BRUSH_POOL)
    }
    const { stun, knockX, knockY } = attacks.glyph
    strike(w, e, box, { damage: (s.kind === 'heng' ? HENG : SHU).damage, stun, knockX, knockY })
  }
}

/** 扫须在身前留一洼墨 */
export const swabPool = (w: World, e: Enemy) => pour(w, e.x + e.facing * SWAB_POOL, BRUSH_POOL)

/** 最近的一洼墨 */
const wellFor = (w: World, e: Enemy) => [...w.puddles].sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0]
/** 脚边就有墨可蘸 */
export const atWell = (w: World, e: Enemy) => {
  const n = wellFor(w, e)
  return n && Math.abs(n.x - e.x) <= DIP_REACH ? n : undefined
}

/** 笔干了：赶去最近的墨洼；一洼都没有，找一阵就炸毛 */
export function seekInk(w: World, e: Enemy, speed: number) {
  const n = wellFor(w, e)
  if (n) {
    e.thirst = 0
    e.walk = clamp(n.x - e.x, -speed * THIRSTY, speed * THIRSTY)
    return
  }
  if (++e.thirst < PARCH_WAIT) return
  interrupt(e, 36)
  daze(w, e, PARCH_DAZE)
  w.emit({ type: 'parched', x: e.x, y: e.y })
}

/** 断墨晕过之后醒来，朝笔尖啐一口唾沫，又有墨了 */
export function spit(w: World, e: Enemy) {
  if (e.thirst < PARCH_WAIT) return
  e.thirst = 0
  e.ink = INK_FULL
  w.emit({ type: 'spit', x: e.x, y: e.y })
}

/** 蘸满三格，那一洼也没了 */
export function dip(w: World, e: Enemy) {
  const n = w.puddles.find((p) => p.id === e.hole)
  if (!n) return
  w.puddles = w.puddles.filter((p) => p !== n)
  e.ink = INK_FULL
  w.emit({ type: 'dip', x: n.x })
}

/** 写在名字后面的墨量 */
export const inkMood = (e: Enemy) => (e.ink <= 0 ? '枯笔' : e.ink === 1 ? '将枯' : '饱墨')
