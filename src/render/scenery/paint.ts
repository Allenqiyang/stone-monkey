import type Phaser from 'phaser'
import { lerp, type V } from '../draw'

/**
 * 画布上的工具。Graphics 只有纯色块，这里能用渐变、裁剪和受光面，适合画一次就不再变的远景和地面。
 * 画完存成贴图，换关卡再回来时直接用
 */
export type C = CanvasRenderingContext2D

export const css = (color: number, alpha = 1) => `rgba(${color >> 16},${(color >> 8) & 255},${color & 255},${alpha})`

/** 同一个数永远得到同一个 0 到 1 的结果，画面每次打开都一样 */
export const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** 一串固定的随机数 */
export function dice(seed: number) {
  let n = seed * 1013
  return (low = 0, high = 1) => low + hash(++n) * (high - low)
}

/** 沿着地面疏疏落落地撒东西。按世界坐标定位置，左右两张贴图自然接得上 */
export function scatter(from: number, to: number, step: number, reach: number, salt: number, draw: (x: number, seed: number, roll: number) => void) {
  for (let i = Math.floor((from - reach) / step); i * step < to + reach; i++) draw(i * step + hash(i * 1.7 + salt) * step * 0.6, i * 7 + salt, hash(i * 3.1 + salt * 2))
}

/** 从上到下的渐变 */
export function down(c: C, top: number, bottom: number, ...stops: [number, string][]) {
  const g = c.createLinearGradient(0, top, 0, bottom)
  for (const [at, color] of stops) g.addColorStop(at, color)
  return g
}

/** 从中心往外淡出的光 */
export function halo(c: C, x: number, y: number, r: number, ...stops: [number, string][]) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  for (const [at, color] of stops) g.addColorStop(at, color)
  return g
}

export function trace(c: C, points: V[], close = true) {
  c.beginPath()
  points.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)))
  if (close) c.closePath()
}

/** 画一张贴图，放进画面。detail 是每个单位画几个像素，调低了会发虚，正好用来画失焦的近景 */
export function canvasImage(scene: Phaser.Scene, key: string, width: number, height: number, detail: number, draw: (c: C) => void) {
  if (!scene.textures.exists(key)) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(width * detail)
    canvas.height = Math.ceil(height * detail)
    const c = canvas.getContext('2d')!
    c.scale(detail, detail)
    c.lineJoin = c.lineCap = 'round'
    draw(c)
    scene.textures.addCanvas(key, canvas)
  }
  return scene.add.image(0, 0, key).setOrigin(0).setScale(1 / detail)
}

/** 一棵小松树：斜出的树干，托着几片平展的针叶 */
export function pine(c: C, x: number, y: number, size: number, dark: string, lit: string, seed: number) {
  const roll = dice(seed)
  const lean = roll(-0.3, 0.3) * size
  c.strokeStyle = dark
  c.lineWidth = size * 0.1
  c.beginPath()
  c.moveTo(x, y + size * 0.1)
  c.quadraticCurveTo(x - lean * 0.6, y - size * 0.5, x + lean, y - size * 0.95)
  c.stroke()
  for (let i = 0; i < 4; i++) {
    const t = 0.42 + i * 0.19
    const w = size * (0.46 - i * 0.075) * roll(0.85, 1.15)
    const cx = x + lean * t * t + (i % 2 ? 1 : -1) * size * 0.13 * (1 - i * 0.2)
    const cy = y - size * t
    c.fillStyle = dark
    c.beginPath()
    c.ellipse(cx, cy, w, size * 0.105, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = lit
    c.beginPath()
    c.ellipse(cx + w * 0.22, cy - size * 0.035, w * 0.66, size * 0.05, 0, 0, Math.PI * 2)
    c.fill()
  }
}

/** 远处的楼阁：一层层往上收，檐角翘起，窗里亮着灯 */
export function pagoda(c: C, x: number, y: number, size: number, floors: number, wall: string, roof: string, lamp: string) {
  for (let i = 0; i < floors; i++) {
    const half = size * (0.5 - i * 0.09)
    const foot = y - i * size * 0.4
    c.fillStyle = wall
    c.fillRect(x - half * 0.68, foot - size * 0.26, half * 1.36, size * 0.28)
    c.fillStyle = lamp
    for (const at of [-0.36, 0, 0.36]) c.fillRect(x + half * at - size * 0.026, foot - size * 0.18, size * 0.052, size * 0.12)
    c.fillStyle = roof
    c.beginPath()
    c.moveTo(x - half * 1.3, foot - size * 0.25)
    c.quadraticCurveTo(x - half * 0.72, foot - size * 0.27, x - half * 0.4, foot - size * 0.43)
    c.lineTo(x + half * 0.4, foot - size * 0.43)
    c.quadraticCurveTo(x + half * 0.72, foot - size * 0.27, x + half * 1.3, foot - size * 0.25)
    c.quadraticCurveTo(x, foot - size * 0.17, x - half * 1.3, foot - size * 0.25)
    c.fill()
  }
  const top = y - (floors - 1) * size * 0.4 - size * 0.42
  c.fillRect(x - size * 0.018, top - size * 0.2, size * 0.036, size * 0.22)
}

export interface Range {
  seed: number
  count: number
  /** 山脚的高度 */
  base: number
  height: [number, number]
  width: [number, number]
  /** 山顶、山脚的颜色 */
  top: number
  foot: number
  /** 受光面和背光面 */
  lit: number
  shade: number
  /** 每座山长几棵松，松有多大 */
  pines?: [count: number, size: number]
  /** 第几座山顶上有楼阁 */
  temple?: number
}

/** 一座石峰：右边受着落日的光，左边背阴，石皴顺着山势往下走 */
export function peak(c: C, x: number, h: number, w: number, r: Range, seed: number, temple: boolean) {
  const roll = dice(seed)
  const { base } = r
  const lean = roll(-0.14, 0.14) * w
  const blunt = roll(2, 3.4)
  const spine = (t: number) => x + lean * t
  const half = (t: number) => (w / 2) * (1 - t ** blunt) ** 0.62 * (1 - 0.34 * t)
  const steps = 15
  const side = (dir: number) => Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const rough = i === steps ? 0 : roll(-0.045, 0.045) * w * (1.2 - t)
    return { x: spine(t) + dir * half(t) + rough, y: base - h * t }
  })
  const left = side(-1)
  const right = side(1)
  const outline = [...left, ...right.slice(0, -1).reverse()]

  c.save()
  trace(c, outline)
  c.fillStyle = down(c, base - h, base, [0, css(r.top)], [1, css(r.foot)])
  c.fill()
  c.clip()
  // 背光的半边
  const wander = roll(0, 6)
  const ridge = Array.from({ length: 12 }, (_, i) => {
    const t = 1 - i / 11
    return { x: spine(t) + half(t) * (0.12 * (1 - t) + 0.16 * Math.sin(t * 9 + wander)), y: base - h * t }
  })
  trace(c, [...ridge, { x: x - w, y: base }, { x: x - w, y: base - h }])
  c.fillStyle = css(r.shade, 0.42)
  c.fill()
  // 石皴：一道暗缝挨着一道亮棱
  for (let i = 0; i < 9; i++) {
    const u = roll(-0.86, 0.9)
    const from = roll(0.42, 0.97)
    const len = roll(0.16, 0.42)
    const at = (t: number, off: number) => ({ x: spine(t) + half(t) * (u + (from - t) * u * 0.5) + off, y: base - h * t })
    const fat = w * roll(0.02, 0.055)
    const to = Math.max(0, from - len)
    const mid = (from + to) / 2
    trace(c, [at(from, 0), at(mid, fat), at(to, fat * 0.2), at(mid, -fat * 0.3)])
    c.fillStyle = css(r.shade, u < 0.1 ? 0.4 : 0.26)
    c.fill()
    trace(c, [at(from, 0), at(mid, fat), at(to, fat * 0.2), at(mid, fat * 1.7)])
    c.fillStyle = css(r.lit, u < 0 ? 0.1 : 0.34)
    c.fill()
  }
  // 顺着右边的轮廓收一道亮边
  trace(c, right, false)
  c.strokeStyle = css(r.lit, 0.8)
  c.lineWidth = Math.max(1.6, w * 0.022)
  c.stroke()
  c.restore()

  const [count, size] = r.pines ?? [0, 0]
  for (let i = 0; i < count; i++) {
    const spot = (roll() > 0.45 ? right : left)[Math.floor(roll(steps * 0.45, steps * 0.97))]
    pine(c, lerp(spot.x, spine(0.8), 0.06), spot.y + 2, size * roll(0.7, 1.25), css(r.shade), css(r.lit, 0.38), seed + i * 7)
  }
  if (temple) pagoda(c, spine(1), base - h + 5, w * 0.3, 3, css(r.shade), css(r.shade), css(0xffd890))
}

/** 一整排石峰，左右两头接得上，可以一张接一张地铺 */
export function peaks(c: C, width: number, r: Range) {
  const roll = dice(r.seed)
  const list = Array.from({ length: r.count }, (_, i) => ({
    x: ((i + roll(0.15, 0.85)) * width) / r.count, h: roll(...r.height), w: roll(...r.width), seed: r.seed * 100 + i, temple: r.temple === i,
  }))
  // 高的站在后面
  list.sort((a, b) => b.h - a.h)
  for (const q of list) {
    for (const shift of [-width, 0, width]) {
      if (q.x + shift + q.w > 0 && q.x + shift - q.w < width) peak(c, q.x + shift, q.h, q.w, r, q.seed, q.temple)
    }
  }
}

/** 一面崖壁：照着轮廓填色，再往里刻石皴。右边迎光 */
export function crag(c: C, outline: V[], tone: { top: number; foot: number; lit: number; shade: number }, seed: number) {
  const roll = dice(seed)
  const [left, right] = [Math.min(...outline.map((q) => q.x)), Math.max(...outline.map((q) => q.x))]
  const [top, bottom] = [Math.min(...outline.map((q) => q.y)), Math.max(...outline.map((q) => q.y))]
  c.save()
  trace(c, outline)
  c.fillStyle = down(c, top, bottom, [0, css(tone.top)], [1, css(tone.foot)])
  c.fill()
  c.clip()
  // 大块的明暗面
  for (let x = left - 20; x < right; x += roll(46, 84)) {
    const w = roll(24, 52)
    const y = top + roll(-20, (bottom - top) * 0.5)
    const h = roll(90, 210)
    trace(c, [{ x, y }, { x: x + w, y: y + roll(6, 30) }, { x: x + w * roll(0.7, 1.2), y: y + h }, { x: x - w * roll(0, 0.5), y: y + h * roll(0.7, 1) }])
    c.fillStyle = roll() > 0.46 ? css(tone.lit, roll(0.12, 0.26)) : css(tone.shade, roll(0.14, 0.3))
    c.fill()
  }
  // 一道暗缝挨着一道亮棱
  for (let i = 0; i < ((right - left) * (bottom - top)) / 1500; i++) {
    const [x, y, len, fat] = [roll(left, right), roll(top, bottom), roll(24, 74), roll(3, 9)]
    const slant = roll(-9, 9)
    trace(c, [{ x, y }, { x: x + fat, y: y + len * 0.5 }, { x: x + slant, y: y + len }, { x: x - fat * 0.4, y: y + len * 0.5 }])
    c.fillStyle = css(tone.shade, 0.34)
    c.fill()
    trace(c, [{ x, y }, { x: x + fat, y: y + len * 0.5 }, { x: x + slant, y: y + len }, { x: x + fat * 1.8, y: y + len * 0.46 }])
    c.fillStyle = css(tone.lit, 0.32)
    c.fill()
  }
  trace(c, outline)
  c.strokeStyle = css(tone.lit, 0.55)
  c.lineWidth = 4
  c.stroke()
  c.restore()
}

/** 岩台上铺着的草，下沿垂着几绺 */
export function ledge(c: C, x: number, y: number, w: number, seed: number, lit = 0xb4dc84, mid = 0x5c9a5c, dark = 0x2f6456) {
  const roll = dice(seed)
  const lobes = Math.max(3, Math.round(w / 12))
  c.beginPath()
  c.moveTo(x - w / 2, y + 2)
  for (let i = 0; i < lobes; i++) {
    const [a, b] = [x - w / 2 + (w * i) / lobes, x - w / 2 + (w * (i + 1)) / lobes]
    const deep = roll(5, 17) * Math.sin(((i + 0.5) / lobes) * Math.PI) ** 0.4
    c.bezierCurveTo(a, y + 4 + deep * 1.2, b, y + 4 + deep * 1.2, b, y + 4)
  }
  c.bezierCurveTo(x + w * 0.5, y - 8, x + w * 0.2, y - 9, x, y - 8)
  c.bezierCurveTo(x - w * 0.2, y - 9, x - w * 0.5, y - 7, x - w / 2, y + 2)
  c.closePath()
  c.fillStyle = down(c, y - 9, y + 18, [0, css(lit)], [0.4, css(mid)], [1, css(dark)])
  c.fill()
  for (let i = 0; i < w / 7; i++) {
    c.fillStyle = css(roll() > 0.4 ? lit : dark, 0.5)
    c.beginPath()
    c.ellipse(x + roll(-0.45, 0.45) * w, y + roll(-6, 4), roll(1.6, 4), roll(1, 2), 0, 0, Math.PI * 2)
    c.fill()
  }
}

/** 让画面往下渐渐化进雾里 */
export function dissolve(c: C, width: number, from: number, to: number) {
  c.save()
  c.globalCompositeOperation = 'destination-out'
  c.fillStyle = down(c, from, to, [0, css(0, 0)], [1, css(0, 1)])
  c.fillRect(0, from, width, to - from + 400)
  c.restore()
}

/** 云海：几排连成片的云头，一排压着一排，只在迎光的上沿收一道亮边 */
export function cloudSea(c: C, width: number, y: number, size: number, seed: number, lit: number, body: number, shade: number) {
  const roll = dice(seed)
  const rows = 4
  for (let row = 0; row < rows; row++) {
    const puffs: { x: number; y: number; r: number }[] = []
    const heaps = Math.round(width / (size * 7))
    for (let i = 0; i < heaps; i++) {
      // 一堆云：中间高两边低，挨着的几团大小不一
      const mid = ((i + roll(0.1, 0.9)) * width) / heaps
      const spread = size * roll(2.4, 4.6)
      const rise = size * roll(0.5, 1.7)
      for (let k = -3; k <= 3; k++) {
        const u = k / 3
        puffs.push({ x: mid + u * spread + roll(-0.2, 0.2) * size, y: y + row * size * 0.72 - rise * (1 - u * u), r: size * roll(0.5, 0.95) * (1 - Math.abs(u) * 0.4) })
      }
    }
    const top = y + row * size * 0.72 - size * 2.4
    const mass = (dx: number, dy: number) => {
      c.beginPath()
      for (const q of puffs) {
        for (const shift of [-width, 0, width]) {
          c.moveTo(q.x + shift + dx + q.r, q.y + dy)
          c.arc(q.x + shift + dx, q.y + dy, q.r, 0, Math.PI * 2)
          c.rect(q.x + shift + dx - q.r * 0.9, q.y + dy, q.r * 1.8, 400)
        }
      }
      c.rect(-10, y + row * size * 0.72 + dy + size * 0.35, width + 20, 400)
    }
    const near = row / (rows - 1)
    const tone = (from: number, to: number) => css(mixTone(from, to, near * 0.55))
    c.fillStyle = tone(lit, body)
    mass(0, 0)
    c.fill()
    c.save()
    c.clip()
    c.fillStyle = down(c, top, top + size * 4.2, [0, tone(body, shade)], [0.5, tone(body, shade)], [1, tone(shade, shade)])
    mass(-size * 0.07, size * 0.1)
    c.fill()
    c.restore()
    // 有几团卷成祥云的样子
    for (const q of puffs) {
      if (roll() < 0.84 || q.x < size * 2 || q.x > width - size * 2) continue
      c.strokeStyle = tone(lit, body)
      c.lineWidth = size * 0.07
      c.beginPath()
      for (let k = 0; k <= 24; k++) {
        const a = k * 0.34 + 3.4
        const d = q.r * (0.66 - k * 0.024)
        c.lineTo(q.x + Math.cos(a) * d, q.y + q.r * 0.2 + Math.sin(a) * d * 0.8)
      }
      c.stroke()
    }
  }
}

const mixTone = (a: number, b: number, t: number) => [16, 8, 0].reduce((sum, bit) => sum | (Math.round(lerp((a >> bit) & 255, (b >> bit) & 255, t)) << bit), 0)
