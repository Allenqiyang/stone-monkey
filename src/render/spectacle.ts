import { clamp01, easeInOut, easeOut, lerp, poly, type G, type V } from './draw'

/** 本事的大场面：明月、刀光、流星、地裂。都是矢量画的，粒子和冲击波另外由 Effects 配 */

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** 一套颜色，从外到里：晕、中层、芯 */
export type Tones = readonly [halo: number, body: number, core: number]
export const MOON: Tones = [0x2a5cf0, 0x86ccff, 0xffffff]
export const WIND: Tones = [0x0f8f96, 0x7ff0dc, 0xf6fff8]
export const FIRE: Tones = [0xe8431c, 0xffa23a, 0xfff3c4]

/** 一弯刀光：头先扫过去，尾巴再收上来 */
export interface Blade {
  x: number
  y: number
  r: number
  /** 从哪个角度扫到哪个角度，弧度 */
  from: number
  to: number
  wide: number
  tones: Tones
  life?: number
  /** 压扁多少，再歪多少，看着像斜着的一轮 */
  flat?: number
  tilt?: number
  delay?: number
}

/** 一道直直的剑痕，闪一下就没 */
interface Cut {
  x: number
  y: number
  angle: number
  long: number
  tones: Tones
  age: number
}
const CUT_LIFE = 11

interface Comet {
  points: V[]
  tones: Tones
  seen: boolean
}

interface Crack {
  x: number
  y: number
  tone: Tones
  lines: V[][]
  age: number
}
const CRACK_LIFE = 96
/** 贴着地面斜看过去，竖着的方向压成这么扁 */
const GROUND_TILT = 0.085

interface Rock {
  x: number
  y: number
  vx: number
  vy: number
  floor: number
  rot: number
  vr: number
  shape: V[]
  age: number
}
const ROCK_LIFE = 52

/** 赶月的那轮明月 */
interface Moon {
  x: number
  y: number
  age: number
  /** 被劈开了多少帧，还没劈是 -1 */
  split: number
  /** 沿哪个方向劈开 */
  angle: number
  /** 没劈就散场的，从哪一帧开始淡 */
  gone: number
}
const MOON_R = 128
const SPLIT_LIFE = 46
/** 月面上的斑，相对月心 */
const SEAS: [number, number, number, number][] = [[-46, -34, 26, 17], [-12, -58, 15, 9], [34, -22, 30, 20], [-30, 30, 34, 20], [40, 46, 20, 13], [6, 8, 13, 9], [-74, 6, 12, 15]]

export class Spectacle {
  private moon: Moon | null = null
  private blades: (Blade & { age: number })[] = []
  private cuts: Cut[] = []
  private comets = new Map<number, Comet>()
  private cracks: Crack[] = []
  private rocks: Rock[] = []

  // ---------- 摆上来 ----------

  moonrise(x: number, y: number) {
    this.moon = { x, y, age: 0, split: -1, angle: 0, gone: -1 }
  }

  /** 月亮慢慢跟着打斗的地方走 */
  moonFollow(x: number, y: number) {
    const { moon } = this
    if (!moon || moon.split >= 0) return
    moon.x = lerp(moon.x, x, 0.1)
    moon.y = lerp(moon.y, y, 0.1)
  }

  /** 招式没打完就断了，月亮自己淡下去 */
  moonset() {
    const { moon } = this
    if (moon && moon.split < 0 && moon.gone < 0) moon.gone = moon.age
  }

  moonSplit(angle: number) {
    if (!this.moon || this.moon.gone >= 0) return
    this.moon.split = 0
    this.moon.angle = angle
  }

  blade(o: Blade) {
    this.blades.push({ ...o, age: -(o.delay ?? 0) })
  }

  cut(x: number, y: number, angle: number, long: number, tones: Tones) {
    this.cuts.push({ x, y, angle, long, tones, age: 0 })
  }

  /** 每帧报一次位置，身后就拖出尾巴 */
  comet(id: number, x: number, y: number, tones: Tones) {
    const c = this.comets.get(id) ?? { points: [], tones, seen: true }
    c.points.unshift({ x, y })
    if (c.points.length > 13) c.points.pop()
    c.seen = true
    this.comets.set(id, c)
  }

  /** 从砸中的那点往四面裂开。size 是裂得多远 */
  crack(x: number, y: number, size: number, tone: Tones) {
    const lines: V[][] = []
    const count = 11
    for (let i = 0; i < count; i++) {
      let angle = (i / count) * Math.PI * 2 + rand(-0.2, 0.2)
      const long = size * rand(0.55, 1)
      const line: V[] = [{ x: 0, y: 0 }]
      for (let k = 1; k <= 5; k++) {
        angle += rand(-0.34, 0.34)
        const last = line[k - 1]
        line.push({ x: last.x + (Math.cos(angle) * long) / 5, y: last.y + (Math.sin(angle) * long * GROUND_TILT) / 5 })
        if (k === 3 && i % 2 === 0) {
          const off = angle + (Math.random() < 0.5 ? -0.8 : 0.8)
          lines.push([line[k], { x: line[k].x + Math.cos(off) * long * 0.26, y: line[k].y + Math.sin(off) * long * 0.26 * GROUND_TILT }])
        }
      }
      lines.push(line)
    }
    // 裂纹只在地面里，不能窜到地面以上
    const depth = size * GROUND_TILT * 0.8
    for (const line of lines) for (const q of line) q.y = Math.max(-depth, q.y)
    this.cracks.push({ x, y: y + depth, tone, lines, age: 0 })
  }

  /** 掀起来的大石块 */
  throwRocks(x: number, y: number, count: number, dir = 0) {
    for (let i = 0; i < count; i++) {
      const size = rand(5, 13)
      const corners = 5 + (i % 3)
      this.rocks.push({
        x: x + rand(-50, 50), y: y - 6, vx: dir * rand(1, 5) + rand(-4.4, 4.4), vy: rand(-12.5, -5), floor: y - 3, rot: rand(0, 6), vr: rand(-0.24, 0.24), age: 0,
        shape: Array.from({ length: corners }, (_, k) => {
          const a = (k / corners) * Math.PI * 2 + rand(-0.25, 0.25)
          const r = size * rand(0.75, 1.15)
          return { x: Math.cos(a) * r, y: Math.sin(a) * r }
        }),
      })
    }
  }

  // ---------- 更新 ----------

  tick() {
    const { moon } = this
    if (moon) {
      moon.age++
      if (moon.split >= 0) moon.split++
      if (moon.split > SPLIT_LIFE || (moon.gone >= 0 && moon.age - moon.gone > 16)) this.moon = null
    }
    for (const b of this.blades) b.age++
    this.blades = this.blades.filter((b) => b.age < (b.life ?? 15))
    for (const c of this.cuts) c.age++
    this.cuts = this.cuts.filter((c) => c.age < CUT_LIFE)
    for (const [id, c] of this.comets) {
      // 落地以后尾巴一截截收短
      if (!c.seen) c.points.splice(-2)
      c.seen = false
      if (!c.points.length) this.comets.delete(id)
    }
    for (const c of this.cracks) c.age++
    this.cracks = this.cracks.filter((c) => c.age < CRACK_LIFE)
    for (const r of this.rocks) {
      r.age++
      r.x += r.vx
      r.y += r.vy
      r.rot += r.vr
      r.vy += 0.62
      if (r.y > r.floor && r.vy > 0) {
        r.y = r.floor
        r.vy *= -0.32
        r.vx *= 0.55
        r.vr *= 0.4
      }
    }
    this.rocks = this.rocks.filter((r) => r.age < ROCK_LIFE)
  }

  // ---------- 画 ----------

  /** 角色后面：天色暗下来，明月升起。地裂贴着地面，流星尾巴拖在敌人身后 */
  drawBack(g: G) {
    if (this.moon) this.drawMoon(g, this.moon)
    for (const c of this.cracks) this.drawCrack(g, c)
    // 尾巴垫在敌人身后，不挡住它
    for (const c of this.comets.values()) this.drawComet(g, c)
  }

  drawFront(g: G) {
    for (const r of this.rocks) {
      const fade = clamp01((ROCK_LIFE - r.age) / 14)
      const [c, s] = [Math.cos(r.rot), Math.sin(r.rot)]
      const at = (k: number, dy = 0) => r.shape.map((q) => ({ x: r.x + (q.x * c - q.y * s) * k, y: r.y + (q.x * s + q.y * c) * k + dy }))
      poly(g, at(1.28), 0x1c1728, fade)
      poly(g, at(1), 0x6f6880, fade)
      poly(g, at(0.55, -2), 0xa79fb4, fade)
    }
    for (const b of this.blades) if (b.age > 0) this.drawBlade(g, b)
    for (const c of this.cuts) this.drawCut(g, c)
  }

  private drawMoon(g: G, m: Moon) {
    const rise = easeOut(clamp01(m.age / 13))
    const split = m.split < 0 ? 0 : clamp01(m.split / SPLIT_LIFE)
    const fade = rise * (m.gone >= 0 ? 1 - clamp01((m.age - m.gone) / 16) : 1) * (1 - split ** 2.2)
    // 夜色压下来，人物和刀光才跳得出来
    g.fillStyle(0x070b26, 0.52 * fade).fillRect(m.x - 1800, m.y - 1400, 3600, 2800)

    const r = MOON_R * lerp(0.6, 1, rise)
    const y = m.y + (1 - rise) * 90
    for (const [k, alpha] of [[1.75, 0.07], [1.46, 0.09], [1.24, 0.13], [1.1, 0.2]]) g.fillStyle(0x8ec6ff, alpha * fade).fillCircle(m.x, y, r * k)

    if (m.split < 0) {
      g.fillStyle(0xa9c6ee, 0.96 * fade).fillCircle(m.x, y, r)
      g.fillStyle(0xc6dcf8, fade).fillCircle(m.x - r * 0.06, y - r * 0.07, r * 0.9)
      for (const [sx, sy, w, h] of SEAS) g.fillStyle(0x93b4e0, 0.6 * fade).fillEllipse(m.x + sx * (r / MOON_R), y + sy * (r / MOON_R), w * 2, h * 2)
      g.lineStyle(3, 0xffffff, fade).strokeCircle(m.x, y, r)
      return
    }
    // 两半顺着刀口错开，再往两边倒
    const go = easeOut(split)
    const [ux, uy] = [Math.cos(m.angle), Math.sin(m.angle)]
    for (const side of [-1, 1]) {
      const [nx, ny] = [-uy * side, ux * side]
      const cx = m.x + nx * (8 + 40 * go) + ux * side * 46 * go
      const cy = y + ny * (8 + 40 * go) + uy * side * 46 * go + 26 * split * split
      const turn = m.angle + side * 0.16 * go + (side > 0 ? 0 : Math.PI)
      const half = (k: number) => Array.from({ length: 25 }, (_, i) => ({ x: cx + Math.cos(turn + (i / 24) * Math.PI) * r * k, y: cy + Math.sin(turn + (i / 24) * Math.PI) * r * k }))
      poly(g, half(1), 0xa9c6ee, 0.96 * fade)
      poly(g, half(0.92), 0xc6dcf8, fade)
      for (const [sx, sy, w, h] of SEAS) if ((sx * -uy + sy * ux) * side > 12) g.fillStyle(0x93b4e0, 0.6 * fade).fillEllipse(cx + sx, cy + sy, w * 2, h * 2)
      // 刀口上烧着一道蓝光
      g.lineStyle(7, 0x4f9dff, 0.8 * fade).lineBetween(cx - Math.cos(turn) * r, cy - Math.sin(turn) * r, cx + Math.cos(turn) * r, cy + Math.sin(turn) * r)
      g.lineStyle(2.4, 0xffffff, fade).lineBetween(cx - Math.cos(turn) * r, cy - Math.sin(turn) * r, cx + Math.cos(turn) * r, cy + Math.sin(turn) * r)
    }
  }

  private drawBlade(g: G, b: Blade & { age: number }) {
    const life = b.life ?? 15
    const t = b.age / life
    const head = easeOut(clamp01(b.age / 5))
    const tail = 0.94 * easeInOut(clamp01((b.age - 3) / (life - 3)))
    const { flat = 1, tilt = 0 } = b
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)]
    const at = (u: number, r: number): V => {
      const a = lerp(b.from, b.to, u)
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r * flat]
      return { x: b.x + x * c - y * s, y: b.y + x * s + y * c }
    }
    const steps = 18
    const fade = 1 - t ** 2.6
    const spread = b.r * (1 + 0.12 * t)
    b.tones.forEach((color, layer) => {
      const k = [1, 0.66, 0.3][layer]
      const [outer, inner]: V[][] = [[], []]
      for (let i = 0; i <= steps; i++) {
        const u = lerp(tail, head, i / steps)
        // 越靠近头越宽，两端收尖
        const w = b.wide * k * Math.sin(Math.PI * clamp01((i / steps) ** 1.5)) ** 0.8 * (1 - t * 0.45)
        outer.push(at(u, spread + (layer === 0 ? w * 0.16 : 0)))
        inner.push(at(u, spread - w))
      }
      const alpha = [0.62, 0.9, 1][layer] * fade
      for (let i = 0; i < steps; i++) poly(g, [outer[i], outer[i + 1], inner[i + 1], inner[i]], color, alpha)
    })
  }

  private drawCut(g: G, c: Cut) {
    const t = c.age / CUT_LIFE
    const long = c.long * (0.5 + 0.5 * easeOut(clamp01(c.age / 4)))
    const wide = 9 * (1 - t) ** 1.4
    const [ux, uy] = [Math.cos(c.angle), Math.sin(c.angle)]
    for (const [k, color, alpha] of [[2.6, c.tones[0], 0.5], [1.5, c.tones[1], 0.8], [0.8, c.tones[2], 1]] as const) {
      const w = wide * k
      poly(g, [{ x: c.x - ux * long, y: c.y - uy * long }, { x: c.x - uy * w, y: c.y + ux * w }, { x: c.x + ux * long, y: c.y + uy * long }, { x: c.x + uy * w, y: c.y - ux * w }], color, alpha * (1 - t * t))
    }
  }

  private drawComet(g: G, { points, tones }: Comet) {
    if (points.length < 2) return
    const n = points.length
    for (const [k, color, alpha] of [[1, tones[0], 0.5], [0.66, tones[1], 0.8], [0.34, tones[2], 1]] as const) {
      const side = (i: number, sign: number): V => {
        const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n - 1, i + 1)]]
        const d = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
        const w = 40 * k * (1 - i / (n - 1)) ** 0.8 * sign
        return { x: points[i].x - ((b.y - a.y) / d) * w, y: points[i].y + ((b.x - a.x) / d) * w }
      }
      for (let i = 0; i < n - 1; i++) poly(g, [side(i, 1), side(i + 1, 1), side(i + 1, -1), side(i, -1)], color, alpha * (1 - (i / n) * 0.7))
      g.fillStyle(color, alpha).fillCircle(points[0].x, points[0].y, 40 * k)
    }
  }

  private drawCrack(g: G, c: Crack) {
    const reach = easeOut(clamp01(c.age / 7))
    const fade = clamp01((CRACK_LIFE - c.age) / 30)
    const glow = clamp01(1 - (c.age - 8) / 46)
    const strokes: [number, number, number][] = [[7, 0x140e1e, 0.9 * fade], [4.4, c.tone[0], 0.9 * glow], [2.2, c.tone[1], glow], [1, c.tone[2], glow]]
    for (const [width, color, alpha] of strokes) {
      if (alpha <= 0) continue
      for (const line of c.lines) {
        for (let i = 0; i < line.length - 1; i++) {
          // 越往外越细
          g.lineStyle(Math.max(0.6, width * (1 - i / 6)), color, alpha)
          g.lineBetween(c.x + line[i].x * reach, c.y + line[i].y * reach, c.x + line[i + 1].x * reach, c.y + line[i + 1].y * reach)
        }
      }
    }
  }
}
