import type Phaser from 'phaser'
import type { Platform, StageDef } from '../../core/stage'
import { bloom, pebble } from './meadow'
import { canvasImage, css, dice, down, halo, hash, scatter, trace, type C } from './paint'
import { moss, tuft } from './stonework'

/**
 * 纸鸢岭脚下的路，六段六种：草坡石径、竹林落叶、悬崖栈道、染坊晒场、山脊岩道、摘星台。
 * 画在世界坐标里，y 往下为正，0 是脚踩的那条线。路面都用中间的灰度，红色的预警压在上面才看得清
 */
export type Track = 'grass' | 'litter' | 'plank' | 'yard' | 'spine' | 'star'

const PANEL = 504
const ABOVE = 30
const BELOW = 108
type Paint = (c: C, from: number, to: number) => void
type Greens = { moss: [number, number, number]; blade: [number, number] }

const fresh: Greens = { moss: [0xd8f08c, 0x86c65c, 0x3f8a54], blade: [0xd4f08c, 0x4f9e56] }
const shady: Greens = { moss: [0xbfe07a, 0x64ac58, 0x2f7450], blade: [0xb8e07c, 0x3c8850] }
const alpine: Greens = { moss: [0xe0e898, 0x9cbc6c, 0x5c8a60], blade: [0xe4e89c, 0x6c9a5c] }

const fillBand = (c: C, from: number, to: number, top: number, bottom: number, ...stops: [number, number][]) => {
  c.fillStyle = down(c, top, bottom, ...stops.map(([at, color]): [number, string] => [at, css(color)]))
  c.fillRect(from, top, to - from, bottom - top)
}

/** 剖开的土坡：土色一层深一层浅，嵌着石头，垂着草根 */
function soil(c: C, from: number, to: number, top: number, tone: [number, number, number], seed: number) {
  fillBand(c, from, to, top, BELOW, [0, tone[0]], [0.5, tone[1]], [1, tone[2]])
  for (const [y, h, light] of [[34, 5, 1], [52, 7, 0], [74, 5, 1]] as const) {
    c.beginPath()
    c.moveTo(from, y)
    for (let x = from; x <= to; x += 12) c.lineTo(x, y + Math.sin(x * 0.013 + y) * 5 + Math.sin(x * 0.041 + seed) * 2)
    for (let x = to; x >= from; x -= 12) c.lineTo(x, y + h + Math.sin(x * 0.013 + y) * 5 + Math.sin(x * 0.036 + seed + 1) * 2.4)
    c.closePath()
    c.fillStyle = css(light ? 0xfff0cc : 0x3c2c34, light ? 0.16 : 0.12)
    c.fill()
  }
  scatter(from, to, 46, 30, seed, (x, n, roll) => { if (roll > 0.36) pebble(c, x, 30 + hash(n) * 58, 4 + roll * 9, n) })
  scatter(from, to, 74, 40, seed + 5, (x, n, roll) => {
    c.strokeStyle = css(0xe8cfa0, 0.5)
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(x, top)
    c.bezierCurveTo(x + 5, top + 10, x - 7, top + 16 + roll * 12, x + (hash(n) - 0.5) * 16, top + 24 + roll * 26)
    c.stroke()
  })
}

/** 一排斜着看过去的石板。tone 是亮面、暗面、石缝 */
function flags(c: C, from: number, to: number, y0: number, y1: number, step: number, tone: [lit: number, mid: number, gap: number], seed: number, skew = 6) {
  fillBand(c, from, to, y0, y1, [0, tone[0]], [1, tone[1]])
  for (let i = Math.floor(from / step) - 1; i * step < to + step; i++) {
    const [x, next] = [i * step + hash(i * 2.1 + seed) * step * 0.4, (i + 1) * step + hash((i + 1) * 2.1 + seed) * step * 0.4]
    const k = hash(i * 4.9 + seed) - 0.5
    trace(c, [{ x: x + skew, y: y0 }, { x: next + skew, y: y0 }, { x: next, y: y1 }, { x, y: y1 }])
    c.fillStyle = k > 0 ? css(0xffffff, k * 0.5) : css(tone[2], -k * 0.36)
    c.fill()
    c.strokeStyle = css(tone[2], 0.8)
    c.lineWidth = 1.3
    c.beginPath()
    c.moveTo(x + skew, y0 + 0.4)
    c.lineTo(x, y1)
    c.stroke()
    // 石面上的裂纹和凿痕
    c.fillStyle = css(tone[2], 0.26)
    for (let n = 0; n < 3; n++) c.fillRect(x + 8 + hash(i * 7 + n) * step * 0.7, y0 + 3 + hash(i * 5 + n) * (y1 - y0 - 5), 3 + hash(i + n * 3) * 7, 0.9)
  }
}

const lip = (c: C, from: number, to: number, color = 0xffffff, alpha = 0.85) => {
  c.fillStyle = css(color, alpha)
  c.fillRect(from, 0, to - from, 1.5)
}

/** 路两边长的草和花 */
function verge(c: C, from: number, to: number, green: Greens, seed: number, thick: number, petals: [number, number][] = []) {
  scatter(from, to, 26, 24, seed, (x, n, roll) => { if (roll > 1 - thick) tuft(c, x, 2.4, 6 + hash(n) * 9, green.blade, n) })
  if (petals.length === 0) return
  scatter(from, to, 44, 24, seed + 3, (x, n, roll) => {
    if (roll < 0.5) return
    const [petal, core] = petals[Math.floor(hash(n) * petals.length)]
    bloom(c, x, -6 - hash(n + 1) * 8, 2.6 + roll * 1.6, petal, core, 11)
  })
}

const grass: Paint = (c, from, to) => {
  soil(c, from, to, 14, [0xc09a6c, 0x94705a, 0x5e4a4e], 3)
  // 草皮盖着土坡的边，中间露出一条灰绿的石板路
  fillBand(c, from, to, 0, 18, [0, 0xb8dc78], [0.6, 0x7cbc5c], [1, 0x4c9458])
  c.save()
  c.translate(0, 13)
  scatter(from, to, 34, 60, 5, (x, n, roll) => moss(c, x, 26 + roll * 26, 7 + hash(n) * 15, fresh.moss, n))
  c.restore()
  for (let i = Math.floor((from - 80) / 54); i * 54 < to + 80; i++) {
    const [x, w, lift] = [i * 54 + hash(i * 1.3) * 10, 43 + hash(i * 2.7) * 10, hash(i * 4.1)]
    const plate = [{ x: x - w / 2 + 6, y: 1.6 + lift }, { x: x + w / 2 + 4, y: 1.4 + lift }, { x: x + w / 2 + 1, y: 8.6 + lift }, { x: x + w / 2 - 6, y: 12 + lift }, { x: x - w / 2 + 1, y: 12 + lift }, { x: x - w / 2 - 2, y: 7.4 + lift }]
    c.save()
    c.translate(0, 1.8)
    trace(c, plate)
    c.fillStyle = css(0x3c7a48, 0.55)
    c.fill()
    c.restore()
    trace(c, plate)
    c.fillStyle = down(c, 1, 13, [0, css(0xe4e6d4)], [1, css(0xa4ae9c)])
    c.fill()
    c.strokeStyle = css(0x5c7264, 0.7)
    c.lineWidth = 1
    c.stroke()
    c.fillStyle = css(0x71827a, 0.45)
    c.fillRect(x - w * 0.2, 5 + lift, w * 0.24, 0.9)
    c.fillRect(x + w * 0.08, 8.6 + lift, w * 0.2, 0.9)
  }
  lip(c, from, to, 0xf4fccc, 0.8)
  verge(c, from, to, fresh, 17, 0.62, [[0xffffff, 0xffc93c], [0xffd0dc, 0xfff0a0], [0xffe880, 0xe09a3c], [0xb8ccff, 0xfff4c0]])
}

const litter: Paint = (c, from, to) => {
  soil(c, from, to, 14, [0xa88a62, 0x7c6450, 0x4c4448], 23)
  flags(c, from, to, 0, 14, 62, [0xd2d4b8, 0x98a288, 0x5c6c58], 7)
  c.save()
  c.translate(0, 12)
  scatter(from, to, 44, 60, 27, (x, n, roll) => { if (roll > 0.16) moss(c, x, 24 + roll * 30, 7 + hash(n) * 13, shady.moss, n) })
  c.restore()
  scatter(from, to, 120, 60, 33, (x, n, roll) => { if (roll > 0.4) moss(c, x, 20 + roll * 22, 5, shady.moss, n) })
  // 路上落着枯黄的竹叶
  scatter(from, to, 11, 20, 39, (x, n, roll) => {
    c.save()
    c.translate(x, 1 + hash(n) * 11)
    c.rotate((roll - 0.5) * 1.1)
    c.fillStyle = css([0xf4dc8c, 0xd8b860, 0xb4cc6c, 0xe8c878][Math.floor(hash(n + 2) * 4)], 0.9)
    c.beginPath()
    c.ellipse(0, 0, 5 + roll * 4, 1.3, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
  })
  // 透过竹叶落下来的光斑
  scatter(from, to, 66, 50, 45, (x, _, roll) => {
    c.save()
    c.translate(x, 6)
    c.scale(20 + roll * 24, 5)
    c.fillStyle = halo(c, 0, 0, 1, [0, css(0xffffd4, 0.62)], [0.6, css(0xffffd4, 0.3)], [1, css(0xffffd4, 0)])
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  })
  lip(c, from, to, 0xf4fcd0, 0.7)
  verge(c, from, to, shady, 41, 0.44)
}

/** 栈道：木板铺在从崖上伸出来的横梁上，底下就是云 */
const plank: Paint = (c, from, to) => {
  const EDGE = 0x5c4048
  // 底下的云：远的一排蓝些，近的一排白，栈道的影子落在上面
  fillBand(c, from, to, 8, BELOW, [0, 0x7cb4e0], [0.4, 0xa8d4f0], [1, 0xd4ecfa])
  for (const [step, y, r, lit, dim, salt] of [[46, 58, 20, 0xe4f2fc, 0xb4d6f0, 5], [70, 92, 34, 0xffffff, 0xcce4f6, 9]] as const) {
    for (const [dx, dy, color] of [[0, 0, lit], [-2.4, 6, dim]] as const) {
      c.fillStyle = css(color)
      scatter(from, to, step, r * 3, salt, (x, n, roll) => {
        c.beginPath()
        for (const [u, k] of [[-0.9, 0.62], [0, 1], [0.95, 0.72]]) c.arc(x + u * r + dx, y - roll * 14 + (1 - k) * r + dy + hash(n) * 4, r * k, 0, Math.PI * 2)
        c.fill()
      })
      c.fillRect(from, y + r * 0.7 + dy, to - from, BELOW)
    }
  }
  c.fillStyle = down(c, 24, 54, [0, css(0x2c5c8c, 0.42)], [1, css(0x2c5c8c, 0)])
  c.fillRect(from, 24, to - from, 30)
  for (let i = Math.floor((from - 80) / 132); i * 132 < to + 160; i++) {
    const x = i * 132 + 30
    // 斜撑到崖壁里的两根木头，根上打着石桩
    for (const [dx, end] of [[0, 74], [16, 66]]) {
      c.strokeStyle = css(EDGE)
      c.lineWidth = 11
      c.beginPath(); c.moveTo(x + 44 + dx, 18); c.lineTo(x + dx * 0.4, end); c.stroke()
      c.strokeStyle = css(dx ? 0x9c7058 : 0xc4926c)
      c.lineWidth = 8
      c.stroke()
      c.strokeStyle = css(0xf4d0a0, 0.75)
      c.lineWidth = 1.8
      c.beginPath(); c.moveTo(x + 47 + dx, 19); c.lineTo(x + 3 + dx * 0.4, end - 2); c.stroke()
    }
    // 一截嶙峋的崖石托着斜撑，往下淡进云里
    const roll = dice(i * 5 + 77)
    const rock = [{ x: x - 40, y: 70 }, { x: x - 26, y: 58 + roll(-4, 4) }, { x: x + 4, y: 60 }, { x: x + 26, y: 54 + roll(-4, 4) }, { x: x + 46, y: 68 }, { x: x + 40, y: 120 }, { x: x - 36, y: 120 }]
    trace(c, rock)
    c.fillStyle = down(c, 54, 108, [0, css(0xe4e0d4)], [0.6, css(0xa8b0b4)], [1, css(0xb8d0e0)])
    c.fill()
    c.strokeStyle = css(0x6c7c88, 0.8)
    c.lineWidth = 1.4
    trace(c, rock.slice(0, 5), false)
    c.stroke()
    trace(c, [rock[2], rock[3], rock[4], { x: x + 34, y: 96 }, { x: x + 14, y: 84 }])
    c.fillStyle = css(0xfffbec, 0.6)
    c.fill()
    c.save()
    c.translate(0, 59)
    moss(c, x - 30, 30 + roll(0, 18), 6, alpine.moss, i)
    c.restore()
  }
  // 横梁
  c.fillStyle = css(EDGE)
  c.fillRect(from, 9, to - from, 17)
  fillBand(c, from, to, 10.4, 24.6, [0, 0xd8a47c], [0.4, 0xa87860], [1, 0x74544c])
  c.fillStyle = css(0xffe4bc, 0.7)
  c.fillRect(from, 11, to - from, 1.4)
  for (let i = Math.floor(from / 66) - 1; i * 66 < to + 66; i++) {
    c.fillStyle = css(EDGE)
    c.beginPath(); c.roundRect(i * 66 + 6, 11.6, 15, 12, 2); c.fill()
    c.fillStyle = css(0xecc094)
    c.beginPath(); c.roundRect(i * 66 + 7.6, 13, 11.8, 9, 1.6); c.fill()
    c.strokeStyle = css(0x9c7058)
    c.lineWidth = 1
    c.beginPath(); c.arc(i * 66 + 13.5, 17.5, 2.6, 0, Math.PI * 2); c.stroke()
  }
  // 木板
  fillBand(c, from, to, 0, 10.4, [0, 0xf0cca0], [0.45, 0xc89870], [1, 0x9c7058])
  for (let i = Math.floor(from / 21) - 1; i * 21 < to + 21; i++) {
    const [x, k] = [i * 21, hash(i * 3.7)]
    c.fillStyle = k > 0.5 ? css(0xfff4dc, (k - 0.5) * 0.7) : css(0x74544c, (0.5 - k) * 0.5)
    c.fillRect(x, 0, 21, 10.4)
    c.fillStyle = css(EDGE, 0.92)
    trace(c, [{ x: x + 2.4, y: 0.8 }, { x: x + 4.2, y: 0.8 }, { x: x + 1.8, y: 10.4 }, { x, y: 10.4 }])
    c.fill()
    if (k > 0.3) { c.fillRect(x + 8, 4, 1.7, 1.7); c.fillRect(x + 15.6, 4, 1.7, 1.7) }
    if (k > 0.86) { c.strokeStyle = css(EDGE, 0.5); c.lineWidth = 0.9; c.beginPath(); c.ellipse(x + 12, 7, 3.4, 1.4, 0, 0, Math.PI * 2); c.stroke() }
  }
  lip(c, from, to, 0xffffff, 0.8)
}

const yard: Paint = (c, from, to) => {
  soil(c, from, to, 26, [0xc8a47c, 0x9c7c68, 0x64545c], 51)
  // 两级石阶一样的台沿
  flags(c, from, to, 0, 14, 74, [0xf0ead8, 0xc2bca8, 0x7c7c78], 13)
  c.fillStyle = css(0x74706c)
  c.fillRect(from, 14, to - from, 16)
  for (let i = Math.floor(from / 88) - 1; i * 88 < to + 88; i++) {
    const x = i * 88 + hash(i * 3) * 16
    const w = 88 + hash((i + 1) * 3) * 16 - hash(i * 3) * 16
    c.fillStyle = down(c, 15, 29, [0, css(hash(i * 7) > 0.5 ? 0xe4dcc8 : 0xd4d0c0)], [1, css(0xa09c94)])
    c.fillRect(x + 1, 15.4, w - 2, 13)
    c.fillStyle = css(0xffffff, 0.6)
    c.fillRect(x + 1, 15.4, w - 2, 1.4)
  }
  c.fillStyle = down(c, 29, 42, [0, css(0x3c2c34, 0.5)], [1, css(0x3c2c34, 0)])
  c.fillRect(from, 29, to - from, 13)
  // 洒出来的染料
  scatter(from, to, 128, 60, 57, (x, n, roll) => {
    if (roll < 0.34) return
    const color = [0x5cb0e4, 0xf07c68, 0xf4c448, 0x74c884][Math.floor(hash(n) * 4)]
    c.fillStyle = css(color, 0.42)
    c.beginPath()
    c.ellipse(x, 6.5, 14 + roll * 20, 3.4, 0, 0, Math.PI * 2)
    c.ellipse(x + 22 + roll * 12, 9, 6, 1.7, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = css(0xffffff, 0.5)
    c.fillRect(x - 6, 5, 11, 1)
  })
  lip(c, from, to)
  scatter(from, to, 96, 40, 61, (x, n, roll) => { if (roll > 0.5) { c.save(); c.translate(0, 28); moss(c, x, 20 + roll * 24, 6 + roll * 7, fresh.moss, n); c.restore() } })
  verge(c, from, to, fresh, 67, 0.26, [[0xffffff, 0xffc93c]])
}

/** 山脊：露在外面的石灰岩，缝里长着短草，两边往下就是云 */
const spine: Paint = (c, from, to) => {
  fillBand(c, from, to, 10, BELOW, [0, 0xd8d4c4], [0.4, 0x9ca8a8], [1, 0x7c94a4])
  for (let i = Math.floor((from - 120) / 58); i * 58 < to + 120; i++) {
    const roll = dice(i * 3 + 901)
    const [x, w, y, h] = [i * 58 + roll(-14, 14), roll(44, 92), roll(10, 48), roll(30, 62)]
    trace(c, [{ x, y }, { x: x + w * 0.6, y: y - roll(0, 8) }, { x: x + w, y: y + roll(4, 16) }, { x: x + w * roll(0.6, 0.9), y: y + h }, { x: x + w * roll(0.1, 0.3), y: y + h * roll(0.7, 1) }])
    c.fillStyle = roll() > 0.5 ? css(0xfffaea, roll(0.24, 0.5)) : css(0x5c7484, roll(0.16, 0.34))
    c.fill()
    c.strokeStyle = css(0x5c7080, 0.42)
    c.lineWidth = 1.2
    c.stroke()
  }
  // 路面：一块块不规整的石头，跑起来看得出速度
  flags(c, from, to, 0, 13, 48, [0xeee8d0, 0xb8b8a4, 0x6c7c7c], 19, 9)
  c.save()
  c.translate(0, 11)
  scatter(from, to, 52, 60, 71, (x, n, roll) => { if (roll > 0.3) moss(c, x, 22 + roll * 34, 8 + hash(n) * 12, alpine.moss, n) })
  c.restore()
  lip(c, from, to, 0xffffff, 0.75)
  scatter(from, to, 24, 24, 73, (x, n, roll) => { if (roll > 0.46) { c.save(); c.translate(x, 2.4); c.transform(1, 0, -0.5, 1, 0, 0); tuft(c, 0, 0, 6 + hash(n) * 9, alpine.blade, n); c.restore() } })
}

/** 摘星台：白石大台，嵌着金线，台身刻一圈流云 */
const star: Paint = (c, from, to) => {
  fillBand(c, from, to, 13, BELOW, [0, 0xe8e0d0], [0.5, 0xc4bcb8], [1, 0xa8a8b8])
  flags(c, from, to, 0, 14, 96, [0xfffaec, 0xd8d0bc, 0x948c88], 29, 8)
  c.fillStyle = css(0xe0ac4c)
  c.fillRect(from, 14, to - from, 3)
  c.fillStyle = css(0xfff0b4)
  c.fillRect(from, 14, to - from, 1.1)
  c.fillStyle = css(0x7c7480, 0.5)
  c.fillRect(from, 17, to - from, 4)
  for (let i = Math.floor(from / 144) - 1; i * 144 < to + 144; i++) {
    const x = i * 144
    c.strokeStyle = css(0x8c8490, 0.8)
    c.lineWidth = 1.6
    c.strokeRect(x + 6, 26, 132, 40)
    c.strokeStyle = css(0xffffff, 0.7)
    c.lineWidth = 1
    c.strokeRect(x + 7.4, 27.4, 132, 40)
    // 流云：暗的刻痕错开半分，衬一道亮边
    for (const [off, color, alpha] of [[1, 0xffffff, 0.8], [0, 0x8c8490, 0.85]] as const) {
      c.strokeStyle = css(color, alpha)
      c.lineWidth = 1.9
      for (const [dx, dy, r, dir] of [[34, 48, 9, 1], [58, 42, 12, 1], [86, 48, 9, -1], [110, 44, 7, -1]]) {
        c.beginPath()
        for (let k = 0; k <= 24; k++) { const a = Math.PI * 0.5 + dir * k * 0.34; const d = r * (1 - k * 0.034); c.lineTo(x + dx + Math.cos(a) * d + off, dy + Math.sin(a) * d * 0.86 + off) }
        c.stroke()
      }
      c.beginPath()
      c.moveTo(x + 16 + off, 58 + off)
      c.bezierCurveTo(x + 50 + off, 64 + off, x + 90 + off, 54 + off, x + 130 + off, 60 + off)
      c.stroke()
    }
  }
  fillBand(c, from, to, 72, BELOW, [0, 0xd0c8c4], [1, 0xb4b8cc])
  c.fillStyle = css(0xffffff, 0.8)
  c.fillRect(from, 72, to - from, 1.6)
  lip(c, from, to)
}

const tracks: Record<Track, Paint> = { grass, litter, plank, yard, spine, star }

export interface Leg { from: number; to: number; track: Track }

/** 铺满整关的路 */
export function layTrail(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef, legs: Leg[]) {
  for (let x = -PANEL; x < stage.width + PANEL; x += PANEL) {
    layer.add(canvasImage(scene, `trail-${x}`, PANEL, ABOVE + BELOW, 2.5, (c) => {
      c.translate(-x, ABOVE)
      for (const { from, to, track } of legs) {
        if (to <= x || from >= x + PANEL) continue
        const [left, right] = [Math.max(from, x), Math.min(to, x + PANEL)]
        c.save()
        c.beginPath()
        c.rect(left, -ABOVE, right - left, ABOVE + BELOW)
        c.clip()
        tracks[track](c, left - 4, right + 4)
        c.restore()
      }
      for (const { to } of legs.slice(0, -1)) if (to > x - 40 && to < x + PANEL + 40) seam(c, to)
    }).setPosition(x, -ABOVE))
  }
}

/** 两种路面交接的地方立一根矮石墩，接缝就藏在后面 */
function seam(c: C, x: number) {
  c.fillStyle = css(0x5c6c78)
  c.beginPath(); c.roundRect(x - 17, 0, 34, BELOW, 4); c.fill()
  const g = c.createLinearGradient(x - 16, 0, x + 16, 0)
  g.addColorStop(0, css(0xa4acac)); g.addColorStop(0.6, css(0xdcd8cc)); g.addColorStop(1, css(0xfffaf0))
  c.fillStyle = g
  c.beginPath(); c.roundRect(x - 15.6, 0, 31.2, BELOW, 3); c.fill()
  c.fillStyle = css(0xffffff, 0.8)
  c.fillRect(x - 15, 0, 30, 1.6)
  c.fillStyle = css(0x5c6c78, 0.4)
  for (const y of [22, 50, 78]) c.fillRect(x - 15, y, 30, 1.6)
}

/** 平台的样子跟着脚下的路走：竹台、木台、石台 */
const decks: Record<Track, { lit: number; mid: number; dark: number; post: [number, number, number]; edge: number; cane: boolean }> = {
  grass: { lit: 0xf8dcac, mid: 0xc89468, dark: 0x8c6450, post: [0xf0c898, 0xb88460, 0x7c5848], edge: 0x5c4048, cane: false },
  litter: { lit: 0xe8f4a4, mid: 0xa4cc6c, dark: 0x5c9458, post: [0xdcf094, 0x90c45c, 0x4c8c50], edge: 0x34604c, cane: true },
  plank: { lit: 0xffe4b8, mid: 0xd89c70, dark: 0x945f50, post: [0xffb494, 0xd8604c, 0x983c3c], edge: 0x5c3840, cane: false },
  yard: { lit: 0xe8f4a4, mid: 0xa4cc6c, dark: 0x5c9458, post: [0xdcf094, 0x90c45c, 0x4c8c50], edge: 0x34604c, cane: true },
  spine: { lit: 0xfffaec, mid: 0xc8c4b4, dark: 0x84909c, post: [0xfffaf0, 0xc4c4bc, 0x8494a0], edge: 0x4c5c6c, cane: false },
  star: { lit: 0xfffaec, mid: 0xd8d0bc, dark: 0x94909c, post: [0xfffaf0, 0xd0c8bc, 0x94949c], edge: 0x5c5c70, cane: false },
}

/** 能跳上去的台子。高台不立到地的柱子，用绳吊在上面，免得挡住底下 */
export function scaffold(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, { x, y, w }: Platform, track: Track) {
  const [pad, hung] = [34, y < -200]
  const head = hung ? 260 : 40
  const foot = hung ? 40 : -y
  layer.add(canvasImage(scene, `scaffold-${x}-${y}`, w + pad * 2, head + foot + 14, 2.5, (c) => {
    c.translate(pad, head)
    const tone = decks[track]
    const post = (px: number, top: number, bottom: number, half: number) => {
      c.fillStyle = css(tone.edge)
      c.fillRect(px - half - 1.2, top, half * 2 + 2.4, bottom - top)
      const g = c.createLinearGradient(px - half, 0, px + half, 0)
      g.addColorStop(0, css(tone.post[2])); g.addColorStop(0.5, css(tone.post[1])); g.addColorStop(1, css(tone.post[0]))
      c.fillStyle = g
      c.fillRect(px - half, top, half * 2, bottom - top)
      if (!tone.cane) return
      for (let v = top + 16; v < bottom; v += 26) { c.fillStyle = css(tone.edge, 0.8); c.fillRect(px - half - 1, v, half * 2 + 2, 1.7); c.fillStyle = css(tone.lit, 0.9); c.fillRect(px - half, v + 1.8, half * 2, 1.1) }
    }
    if (hung) {
      for (const px of [16, w - 16]) {
        for (const [width, color] of [[4.6, tone.edge], [2.8, 0xf4d8a0]] as const) { c.strokeStyle = css(color); c.lineWidth = width; c.beginPath(); c.moveTo(px, 4); c.lineTo(px, -head); c.stroke() }
        c.strokeStyle = css(0xb88850)
        c.lineWidth = 1
        for (let v = -head; v < 0; v += 7) { c.beginPath(); c.moveTo(px - 1.6, v + 4); c.lineTo(px + 1.6, v); c.stroke() }
      }
    } else {
      for (const [px, dir] of [[20, 1], [w - 20, -1]]) {
        c.strokeStyle = css(tone.edge); c.lineWidth = 8
        c.beginPath(); c.moveTo(px, foot * 0.6); c.lineTo(px + dir * 38, 18); c.stroke()
        c.strokeStyle = css(tone.post[1]); c.lineWidth = 5.4; c.stroke()
        post(px, 10, foot + 2, 6.6)
        c.strokeStyle = css(0xf08468); c.lineWidth = 2.2
        for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(px - 8, 31 + k * 3.4); c.lineTo(px + 8, 30 + k * 3.4); c.stroke() }
      }
    }
    // 台板：上沿特别亮，一眼看得出能站
    c.fillStyle = css(tone.edge)
    c.beginPath(); c.roundRect(-10, -1.4, w + 20, 21.4, 4); c.fill()
    const step = tone.cane ? 13 : 28
    const count = Math.round((w + 17) / step)
    for (let i = 0; i < count; i++) {
      const [a, b] = [-8.6 + ((w + 17.2) * i) / count, -8.6 + ((w + 17.2) * (i + 1)) / count]
      c.fillStyle = down(c, 7, 18.6, [0, css(tone.mid)], [1, css(tone.dark)])
      if (tone.cane) { c.beginPath(); c.arc((a + b) / 2, 13, 5.4, 0, Math.PI * 2); c.fill(); c.strokeStyle = css(tone.edge, 0.8); c.lineWidth = 1; c.stroke(); c.fillStyle = css(tone.lit); c.beginPath(); c.arc((a + b) / 2, 13, 2.2, 0, Math.PI * 2); c.fill() } else {
        c.fillRect(a + 0.7, 8, b - a - 1.4, 10.6)
        c.fillStyle = css(hash(i * 3.3 + x) > 0.5 ? 0xffffff : 0x2c1c28, 0.1)
        c.fillRect(a + 0.7, 8, b - a - 1.4, 10.6)
      }
    }
    c.fillStyle = down(c, 0, 8, [0, css(tone.lit)], [1, css(tone.mid)])
    c.beginPath(); c.roundRect(-9, 0, w + 18, 8, 2.4); c.fill()
    c.fillStyle = css(tone.edge, 0.55)
    for (let i = 1; i < w / 19; i++) c.fillRect(-9 + i * 19, 1.8, 1.3, 6)
    c.fillStyle = css(0xffffff, 0.95)
    c.fillRect(-7, 0, w + 14, 1.9)
    // 台下垂一排小三角旗
    if (!hung) for (let i = 0; i < Math.floor((w - 70) / 17); i++) {
      const fx = 38 + i * 17
      trace(c, [{ x: fx, y: 21 }, { x: fx + 12, y: 21 }, { x: fx + 6, y: 32 }])
      c.fillStyle = css([0xff9a80, 0xffdc80, 0x90d0f4, 0xa8dc90, 0xfffaf0][i % 5])
      c.fill()
      c.strokeStyle = css(tone.edge, 0.7); c.lineWidth = 0.9; c.stroke()
    }
  }).setPosition(x - pad, y - head))
}
