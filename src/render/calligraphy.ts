import { attackPhase } from '../core/ai'
import { glyphs, HENG, penAt, SHU, strokeBox, strokeFrames, strokesLocked, type GlyphId } from '../core/brush'
import type { Enemy } from '../core/enemies'
import { clamp } from '../core/geometry'
import type { World } from '../core/world'
import { clamp01, easeOut, lerp, poly, type G, type V } from './draw'

const DEEP = 0x17132a
const EDGE = 0x6a6494
const SHEEN = 0xa9a2d6
const PAPER = 0xfbf0d6
const RED = 0xd8503c

/** 田字格里每一笔从哪到哪，和 glyphs 的笔顺一一对应。格子边长为 1，中心是原点 */
const layout: Record<GlyphId, [x0: number, y0: number, x1: number, y1: number][]> = {
  yi: [[-0.36, 0.03, 0.36, -0.02]],
  shi: [[-0.36, -0.06, 0.36, -0.1], [0, -0.38, 0, 0.4]],
  chuan: [[-0.27, -0.3, -0.32, 0.34], [0, -0.24, 0, 0.24], [0.28, -0.34, 0.28, 0.38]],
  san: [[-0.28, -0.26, 0.28, -0.29], [-0.24, 0.02, 0.24, -0.01], [-0.38, 0.32, 0.38, 0.28]],
  jing: [[-0.32, -0.15, 0.32, -0.18], [-0.38, 0.14, 0.38, 0.11], [-0.14, -0.38, -0.2, 0.39], [0.17, -0.38, 0.17, 0.4]],
}

/** 田字格贴在墙上的位置、大小，以及离秃笔翁多远 */
const SHEET = 122
const SHEET_Y = -146
const SHEET_AWAY = 140
/** 落完一笔后，墨迹多久淡掉 */
const DRY = 18

/** 毛笔的一笔：起笔收笔重，中间细。k 是写到几成 */
function inkLine(g: G, a: V, b: V, width: number, color: number, k: number) {
  g.fillStyle(color, 1)
  const n = 26
  for (let i = 0; i <= n * k; i++) {
    const t = i / n
    const w = width * (0.84 + 0.16 * Math.cos(t * Math.PI * 2) + (t < 0.1 ? 0.08 : 0))
    g.fillCircle(lerp(a.x, b.x, t), lerp(a.y, b.y, t), w / 2)
  }
}

/** 墙上的田字格：先描红出整个字，写到哪一笔，哪一笔就变成墨色 */
function drawSheet(g: G, e: Enemy, world: World) {
  const now = penAt(e)
  const { active, recovery } = e.span!
  const show = Math.min(easeOut(clamp01(e.actFrame / 12)), clamp01((active + recovery - now) / 14))
  if (show <= 0.02) return
  const x = clamp(e.x + e.facing * SHEET_AWAY, world.minX + SHEET / 2, world.maxX - SHEET / 2)
  const s = SHEET * show
  const h = s / 2
  g.fillStyle(DEEP, 0.55).fillRect(x - h - 4, SHEET_Y - h - 1, s + 11, s + 9)
  g.fillStyle(PAPER, 1).fillRect(x - h - 4, SHEET_Y - h - 4, s + 8, s + 8)
  g.lineStyle(3, RED, 0.9).strokeRect(x - h, SHEET_Y - h, s, s)
  g.lineStyle(1.4, RED, 0.5).lineBetween(x - h, SHEET_Y, x + h, SHEET_Y).lineBetween(x, SHEET_Y - h, x, SHEET_Y + h)
  const { strokes } = glyphs[e.glyph!]
  const next = strokes.findIndex((n) => now <= n.at)
  layout[e.glyph!].forEach(([x0, y0, x1, y1], i) => {
    const [a, b] = [{ x: x + x0 * s, y: SHEET_Y + y0 * s }, { x: x + x1 * s, y: SHEET_Y + y1 * s }]
    const done = clamp01((now - strokes[i].at) / strokeFrames(strokes[i]))
    // 马上要落的那一笔一明一暗
    const lit = i === next && Math.floor(e.actFrame / 5) % 2 === 0
    if (done < 1) inkLine(g, a, b, 17 * show, lit ? 0xf0603c : 0xecb79c, 1)
    if (done > 0) inkLine(g, a, b, 17 * show, DEEP, done)
  })
}

/** 横要扫过的地方：贴地一条红带，画到真正打得到的高度 */
function hengMark(g: G, e: Enemy, k: number, time: number) {
  const dir = e.facing
  const from = e.x + dir * 34
  const long = HENG.far - 34
  const left = dir > 0 ? from : from - long
  g.fillStyle(0xff4a36, 0.07 + 0.13 * k).fillRect(left, -HENG.high, long, HENG.high)
  g.fillStyle(0xff4a36, 0.3 + 0.35 * k).fillRect(left, -2, long, 11)
  g.lineStyle(2, 0xff4a36, 0.3 + 0.6 * k).lineBetween(from, -HENG.high, from + dir * long, -HENG.high)
  for (let i = 0; i < 11; i++) {
    const x = from + dir * (10 + i * 52)
    const lit = (time * 0.3 - i) % 11
    g.fillStyle(0xffe14d, lit >= 0 && lit < 3 ? 0.9 : 0.25 * k).fillTriangle(x, -6, x, 15, x + dir * 24, 4.5)
  }
}

/** 竖要落下的地方：没锁死之前只是虚线圈，跟着人走；锁死后画实 */
function shuMark(g: G, sky: G, x: number, k: number, locked: boolean, time: number) {
  const w = SHU.half * 2
  if (!locked) {
    g.lineStyle(3, 0xff6a50, 0.75)
    for (let i = 0; i < 12; i += 2) {
      const [a, b] = [i, i + 1].map((n) => (n / 12) * Math.PI * 2 + time * 0.03)
      g.lineBetween(x + Math.cos(a) * SHU.half, 4 + Math.sin(a) * 12, x + Math.cos(b) * SHU.half, 4 + Math.sin(b) * 12)
    }
    return
  }
  g.fillStyle(0xff4a36, 0.35 + 0.35 * k).fillEllipse(x, 4, w, 24)
  g.lineStyle(3.4, 0xffe14d, 0.95).strokeEllipse(x, 4, w + 4, 27)
  sky.fillStyle(0xff4a36, 0.05 + 0.13 * k).fillRect(x - SHU.half, -430, w, 434)
  sky.lineStyle(1.6, 0xff6a50, 0.25 + 0.35 * k).lineBetween(x - SHU.half, -430, x - SHU.half, 0).lineBetween(x + SHU.half, -430, x + SHU.half, 0)
}

/** 地上扫过去的一横：一道带飞白的浓墨 */
function hengInk(g: G, e: Enemy, age: number) {
  const dir = e.facing
  const alpha = age <= HENG.frames ? 1 : 1 - (age - HENG.frames) / DRY
  const long = (HENG.far - 30) * easeOut(clamp01(age / 4))
  const from = e.x + dir * 30
  const at = (u: number, v: number): V => ({ x: from + dir * long * u, y: v })
  const thin = age <= HENG.frames ? 1 : 0.35 + 0.65 * alpha
  const [top, bottom] = [-22 - 23 * thin, -22 + 23 * thin]
  poly(g, [at(-0.02, -26), at(0.05, top - 5), at(0.5, top + 3), at(0.9, top - 3), at(1.03, -24), at(0.97, bottom + 1), at(0.5, bottom - 2), at(0.05, bottom + 2)], EDGE, 0.7 * alpha)
  poly(g, [at(0, -25), at(0.06, top), at(0.5, top + 7), at(0.9, top + 2), at(1, -22), at(0.95, bottom - 3), at(0.5, bottom - 6), at(0.06, bottom - 2)], DEEP, 0.95 * alpha)
  for (let i = 0; i < 6; i++) {
    const v = lerp(top + 9, bottom - 9, i / 5)
    const [a, b] = [at(0.34 + ((i * 37) % 23) / 100, v), at(0.94 - ((i * 53) % 17) / 100, v - 1)]
    g.lineStyle(2, SHEEN, 0.6 * alpha).lineBetween(a.x, a.y, b.x, b.y)
  }
}

/** 从天上顿下来的一竖 */
function shuInk(g: G, x: number, age: number) {
  const alpha = age <= SHU.frames ? 1 : 1 - (age - SHU.frames) / DRY
  const foot = lerp(-430, 4, clamp01(age / 3))
  const w = SHU.half * (age <= SHU.frames ? 1 : 0.4 + 0.6 * alpha)
  const wide = (k: number) => [{ x: x - w * 0.86 * k, y: -470 }, { x: x + w * 0.86 * k, y: -470 }, { x: x + w * 0.8 * k, y: foot - 120 }, { x: x + w * k, y: foot - 18 }, { x: x + w * 0.3 * k, y: foot + 3 * k }, { x: x - w * 0.9 * k, y: foot - 10 }, { x: x - w * 0.78 * k, y: foot - 130 }]
  poly(g, wide(1.08), EDGE, 0.7 * alpha)
  poly(g, wide(0.94), DEEP, 0.95 * alpha)
  for (let i = 0; i < 5; i++) {
    const lx = x + (i - 2) * w * 0.3
    g.lineStyle(2, SHEEN, 0.55 * alpha).lineBetween(lx, foot - 400 + ((i * 47) % 60), lx, foot - 60 - ((i * 71) % 90))
  }
}

/** 秃笔翁写字：墙上的田字格、每一笔落下前的预警，和落下来的墨 */
export function drawGlyphs(floor: G, sky: G, world: World, time: number) {
  for (const e of world.enemies) {
    if (e.act !== 'glyph' || !e.glyph || !e.span || e.state !== 'idle' || !attackPhase(e)) continue
    drawSheet(floor, e, world)
    const now = penAt(e)
    const { strokes } = glyphs[e.glyph]
    const nextHeng = strokes.find((s) => s.kind === 'heng' && now <= s.at)
    const locked = strokesLocked(e)
    for (const s of strokes) {
      const wait = s.at - now
      if (wait >= 0) {
        const k = clamp01(1 - wait / 44)
        // 连着几横时只标下一横，好让人看清节拍
        if (s === nextHeng && wait < 60) hengMark(floor, e, k, time)
        else if (s.kind === 'shu') shuMark(floor, sky, e.aimX + (s.dx ?? 0), k, locked, time)
        continue
      }
      const age = -wait
      if (age > strokeFrames(s) + DRY) continue
      if (s.kind === 'heng') hengInk(sky, e, age)
      else shuInk(sky, strokeBox(e, s).x + SHU.half, age)
    }
  }
}
