import type Phaser from 'phaser'
import type { Platform, StageDef } from '../../core/stage'
import { canvasImage, css, dice, down, halo, hash, trace, type C } from './paint'

/** 石道和石台。画在世界坐标里，y 往下为正，0 是脚踩的那条线 */

/** 一段路上长的草和苔，以及石头整体偏什么颜色 */
export interface Turf {
  moss: [lit: number, mid: number, dark: number]
  blade: [tip: number, root: number]
  tint: number
}

const TOP = 13
/** 地面贴图往上、往下各画多少，再往下就是一片暗色 */
const ABOVE = 34
const BELOW = 104
export const DEEP = 0x211d33

const stone = { lit: 0xe6d3cf, face: 0x8f869f, dark: 0x5d5674, gap: 0x282238 }

/** 一块条石：上沿亮，下沿暗，边角有磕碰和裂纹 */
function block(c: C, x: number, y: number, w: number, h: number, seed: number) {
  const roll = dice(seed)
  const tone = roll(-1, 1)
  const chip = () => roll(1.5, 6)
  const [a, b, d, e] = [chip(), chip(), chip(), chip()]
  const shape = [
    { x: x + a, y }, { x: x + w * 0.4, y: y + roll(0, 0.8) }, { x: x + w - b, y }, { x: x + w, y: y + b * 0.8 },
    { x: x + w - roll(0, 0.8), y: y + h * 0.6 }, { x: x + w, y: y + h - d * 0.7 }, { x: x + w - d, y: y + h }, { x: x + e, y: y + h }, { x, y: y + h - e * 0.7 }, { x, y: y + a * 0.8 },
  ]
  c.save()
  trace(c, shape)
  c.fillStyle = down(c, y, y + h, [0, css(stone.face)], [1, css(stone.dark)])
  c.fill()
  c.clip()
  c.fillStyle = tone > 0 ? css(0xffd9c0, tone * 0.13) : css(0x1a1440, -tone * 0.24)
  c.fillRect(x, y, w, h)
  c.fillStyle = css(stone.lit, 0.5)
  c.fillRect(x, y, w, 1.5)
  c.fillStyle = css(0x120d22, 0.34)
  c.fillRect(x, y + h - 2.6, w, 2.6)
  c.fillRect(x, y, 1.8, h)
  // 石面上的凿痕
  for (let i = 0; i < w / 9; i++) {
    const u = x + roll(4, w - 4)
    const v = y + roll(4, h - 4)
    c.fillStyle = css(roll() > 0.5 ? 0xd8c8d4 : 0x241c38, roll(0.08, 0.24))
    c.fillRect(u, v, roll(1.5, 6), roll(0.8, 1.6))
  }
  if (roll() > 0.62) {
    const u = x + roll(w * 0.2, w * 0.8)
    const crack = [{ x: u, y }, { x: u + roll(-4, 4), y: y + h * 0.3 }, { x: u + roll(-7, 7), y: y + h * 0.55 }, { x: u + roll(-10, 10), y: y + h * 0.86 }]
    c.lineWidth = 1.3
    c.strokeStyle = css(stone.gap, 0.8)
    trace(c, crack, false)
    c.stroke()
    c.translate(1.1, 0.5)
    c.lineWidth = 0.7
    c.strokeStyle = css(stone.lit, 0.35)
    trace(c, crack, false)
    c.stroke()
  }
  c.restore()
}

/** 石头上浅浅刻出的一朵祥云：暗线是刻痕，错开半分的亮线是边沿 */
function carving(c: C, x: number, y: number, size: number, flip: number) {
  for (const [off, color, alpha] of [[0.9, stone.lit, 0.42], [0, stone.gap, 0.75]] as const) {
    c.strokeStyle = css(color, alpha)
    c.lineWidth = 1.7
    for (const [dx, dy, r, dir] of [[-0.62, 0.1, 0.44, 1], [0.1, -0.16, 0.6, 1], [0.86, 0.16, 0.38, -1]]) {
      c.beginPath()
      for (let k = 0; k <= 22; k++) {
        const a = Math.PI * 0.5 + dir * k * 0.36
        const d = size * r * (1 - k * 0.036)
        c.lineTo(x + flip * (size * dx + Math.cos(a) * d) + off, y + size * dy + Math.sin(a) * d * 0.82 + off)
      }
      c.stroke()
    }
    c.beginPath()
    c.moveTo(x - size * 1.5 + off, y + size * 0.55 + off)
    c.lineTo(x + size * 1.6 + off, y + size * 0.55 + off)
    c.stroke()
  }
}

/** 从石沿上垂下来的一片苔 */
export function moss(c: C, x: number, w: number, drop: number, [lit, mid, dark]: Turf['moss'], seed: number) {
  const roll = dice(seed)
  const lobes = Math.max(2, Math.round(w / 11))
  const shape = () => {
    c.beginPath()
    c.moveTo(x - 3, 1)
    for (let i = 0; i < lobes; i++) {
      const [from, to] = [x + (w * i) / lobes, x + (w * (i + 1)) / lobes]
      const deep = drop * (0.4 + hash(seed + i * 3.3) * 0.8) * Math.sin(((i + 0.5) / lobes) * Math.PI) ** 0.5
      c.bezierCurveTo(from - 1, 3 + deep * 1.25, to + 1, 3 + deep * 1.25, to, 4 + deep * 0.25)
    }
    c.quadraticCurveTo(x + w + 5, 0, x + w - 2, -1.6)
    c.quadraticCurveTo(x + w / 2, -4.4, x - 3, 1)
    c.closePath()
  }
  c.save()
  c.translate(0.6, 2)
  shape()
  c.fillStyle = css(0x120d22, 0.4)
  c.fill()
  c.translate(-0.6, -2)
  shape()
  c.fillStyle = down(c, -3, 4 + drop, [0, css(lit)], [0.4, css(mid)], [1, css(dark)])
  c.fill()
  c.clip()
  for (let i = 0; i < w / 5; i++) {
    c.fillStyle = css(roll() > 0.4 ? lit : dark, 0.5)
    c.beginPath()
    c.ellipse(x + roll(0, w), roll(-1, drop * 0.7), roll(1, 2.4), roll(0.7, 1.4), 0, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}

/** 一丛草：叶片弯向两边，根深梢亮 */
export function tuft(c: C, x: number, y: number, size: number, [tip, root]: Turf['blade'], seed: number) {
  const roll = dice(seed)
  const count = Math.round(roll(5, 9))
  for (let i = 0; i < count; i++) {
    const u = (i / (count - 1)) * 2 - 1
    const bend = u * size * roll(0.5, 0.95) + size * 0.12
    const tall = size * roll(0.65, 1.1) * (1 - Math.abs(u) * 0.34)
    const foot = x + u * size * 0.26
    const fat = size * 0.075
    c.beginPath()
    c.moveTo(foot - fat, y)
    c.quadraticCurveTo(foot + bend * 0.2 - fat, y - tall * 0.7, foot + bend, y - tall)
    c.quadraticCurveTo(foot + bend * 0.2 + fat * 1.6, y - tall * 0.55, foot + fat, y)
    c.closePath()
    c.fillStyle = down(c, y - tall, y, [0, css(tip)], [1, css(root)])
    c.fill()
  }
}

/** 石缝里冒出来的几朵小菇，自己发着一点光 */
function sprouts(c: C, x: number, y: number, size: number, seed: number) {
  const roll = dice(seed)
  c.fillStyle = halo(c, x, y - size * 0.5, size * 2.2, [0, css(0x9ff5dc, 0.36)], [1, css(0x9ff5dc, 0)])
  c.fillRect(x - size * 2.4, y - size * 2.8, size * 4.8, size * 4.8)
  for (let i = 0; i < 3; i++) {
    const u = x + (i - 1) * size * 0.62
    const tall = size * roll(0.5, 1)
    c.strokeStyle = css(0xf3dfd0)
    c.lineWidth = size * 0.16
    c.beginPath()
    c.moveTo(u, y)
    c.lineTo(u + (i - 1) * 1.2, y - tall)
    c.stroke()
    c.fillStyle = down(c, y - tall - size * 0.4, y - tall + 1, [0, css(0xc8ffe8)], [1, css(0x3fae9c)])
    c.beginPath()
    c.ellipse(u + (i - 1) * 1.2, y - tall + size * 0.06, size * 0.38, size * 0.44, 0, Math.PI, 0)
    c.closePath()
    c.fill()
  }
}

/** 石道的一截。所有东西都按世界坐标定位置，左右两截自然接得上 */
function drawPath(c: C, from: number, to: number, turfAt: (x: number) => Turf) {
  const each = (step: number, reach: number, salt: number, draw: (x: number, seed: number, roll: number) => void) => {
    for (let i = Math.floor((from - reach) / step); i * step < to + reach; i++) draw(i * step + hash(i * 1.7 + salt) * step * 0.6, i * 7 + salt, hash(i * 3.1 + salt * 2))
  }
  c.fillStyle = css(stone.gap)
  c.fillRect(from, 0, to - from, BELOW)
  // 三层条石，越往下越暗
  let y = TOP + 3
  for (const [row, h, step] of [[0, 27, 86], [1, 25, 74], [2, 30, 92]]) {
    for (let i = Math.floor(from / step) - 2; i * step < to + step; i++) {
      const edge = (n: number) => n * step + (hash(n * 2.3 + row * 9) - 0.5) * step * 0.42
      const [left, right] = [edge(i), edge(i + 1)]
      block(c, left + 0.9, y + 0.9, right - left - 1.8, h - 1.8, i * 5 + row * 131)
      if (row === 0 && right - left > 66 && hash(i * 4.7 + 2) > 0.5) carving(c, (left + right) / 2, y + h * 0.5, 9.6, i % 2 ? 1 : -1)
    }
    y += h
  }
  c.fillStyle = down(c, 30, BELOW, [0, css(DEEP, 0)], [0.55, css(DEEP, 0.55)], [1, css(DEEP, 1)])
  c.fillRect(from, 30, to - from, BELOW - 30)

  // 路面：斜着的石板缝，前沿收一道厚边
  c.fillStyle = down(c, 0, TOP, [0, css(0xd9c6c8)], [0.3, css(0xb3a6b6)], [1, css(0x8d8199)])
  c.fillRect(from, 0, to - from, TOP)
  for (let i = Math.floor(from / 58) - 1; i * 58 < to + 58; i++) {
    const x = i * 58 + hash(i * 1.9) * 24
    const next = (i + 1) * 58 + hash((i + 1) * 1.9) * 24
    const tone = hash(i * 5.3) - 0.5
    c.fillStyle = tone > 0 ? css(0xfff0e0, tone * 0.36) : css(0x2a2048, -tone * 0.4)
    trace(c, [{ x: x + 6, y: 0 }, { x: next + 6, y: 0 }, { x: next, y: TOP }, { x, y: TOP }])
    c.fill()
    c.strokeStyle = css(0x3a3250, 0.8)
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(x + 6, 0.6)
    c.lineTo(x, TOP)
    c.stroke()
    c.strokeStyle = css(0xfff0e4, 0.45)
    c.lineWidth = 0.8
    c.beginPath()
    c.moveTo(x + 7.4, 0.8)
    c.lineTo(x + 1.4, TOP)
    c.stroke()
  }
  c.fillStyle = css(0xfff1e2, 0.85)
  c.fillRect(from, 0, to - from, 1.5)
  c.fillStyle = css(0x6d6280)
  c.fillRect(from, TOP, to - from, 3)
  c.fillStyle = down(c, TOP + 3, TOP + 12, [0, css(0x120d22, 0.55)], [1, css(0x120d22, 0)])
  c.fillRect(from, TOP + 3, to - from, 9)

  // 垂苔、碎石、小菇和草，疏密不匀才像自己长出来的
  c.save()
  c.translate(0, TOP)
  each(66, 80, 5, (x, seed, roll) => {
    if (roll > 0.38) moss(c, x, 20 + roll * 52, 5 + hash(seed) * 17, turfAt(x).moss, seed)
  })
  c.restore()
  each(150, 40, 23, (x, seed, roll) => {
    if (roll > 0.52) sprouts(c, x, TOP + 3 + (roll > 0.8 ? 27 : 0), 8 + roll * 3, seed)
  })
  each(47, 20, 31, (x, seed, roll) => {
    if (roll < 0.6) return
    const r = 1.6 + hash(seed) * 2.6
    c.fillStyle = css(0x3a3250, 0.5)
    c.beginPath()
    c.ellipse(x, 4.4, r * 1.3, r * 0.4, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = down(c, 4 - r * 1.3, 4, [0, css(0xefdfdc)], [1, css(0x7d7190)])
    c.beginPath()
    c.ellipse(x, 4 - r * 0.5, r, r * 0.72, 0, 0, Math.PI * 2)
    c.fill()
  })
  each(39, 40, 41, (x, seed, roll) => {
    // 一阵密一阵疏
    const thick = 0.5 + 0.5 * Math.sin(x * 0.011 + 1) * Math.sin(x * 0.0047)
    if (roll < 0.62 - thick * 0.42) return
    tuft(c, x, 2, 9 + hash(seed) * 11 * (0.5 + thick), turfAt(x).blade, seed)
  })
}

const PANEL = 500

/** 铺满一整关的石道。turfAt 说明走到哪里长什么草 */
export function layPath(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef, turfAt: (x: number) => Turf) {
  for (let x = -PANEL; x < stage.width + PANEL; x += PANEL) {
    const image = canvasImage(scene, `path-${stage.id}-${x}`, PANEL, ABOVE + BELOW, 2.5, (c) => {
      c.translate(-x, ABOVE)
      drawPath(c, x, x + PANEL, turfAt)
    })
    // 左右两头各染各的颜色，跨段时慢慢过渡，不会留下一道竖缝
    const [left, right] = [turfAt(x).tint, turfAt(x + PANEL).tint]
    layer.add(image.setPosition(x, -ABOVE).setTint(left, right, left, right))
  }
}

/** 石台：两根带云头的石柱，托着一块雕花石板，边上垂着苔和藤 */
export function terrace(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, { x, y, w }: Platform, turf: Turf) {
  const pad = 30
  const image = canvasImage(scene, `terrace-${x}-${y}-${w}`, w + pad * 2, -y + 50, 2.5, (c) => {
    c.translate(pad, 34)
    const foot = -y
    const seed = x * 0.37
    const roll = dice(seed)
    for (const px of [24, w - 24]) {
      // 柱身
      const g = c.createLinearGradient(px - 9, 0, px + 9, 0)
      for (const [at, color] of [[0, 0x37304e], [0.45, 0x6d6486], [0.8, 0x9a8ca6], [1, 0xd9b8ac]] as const) g.addColorStop(at, css(color))
      c.fillStyle = g
      c.fillRect(px - 9, 20, 18, foot - 20)
      c.fillStyle = css(0x282238, 0.75)
      for (let v = 46; v < foot - 16; v += 24) c.fillRect(px - 9, v + roll(-3, 3), 18, 1.6)
      c.fillStyle = down(c, 20, 56, [0, css(0x120d22, 0.6)], [1, css(0x120d22, 0)])
      c.fillRect(px - 9, 20, 18, 36)
      // 柱头和柱础
      for (const [top, half, tall] of [[20, 17, 6], [26, 13, 5], [foot - 12, 13, 5], [foot - 7, 17, 11]]) {
        c.fillStyle = down(c, top, top + tall, [0, css(0xb0a2b4)], [1, css(0x4d4566)])
        c.beginPath()
        c.roundRect(px - half, top, half * 2, tall, 2)
        c.fill()
        c.strokeStyle = css(stone.gap, 0.8)
        c.lineWidth = 1.1
        c.stroke()
      }
    }
    // 石板
    c.fillStyle = css(stone.gap)
    c.beginPath()
    c.roundRect(-9, -1.4, w + 18, 24.4, 4)
    c.fill()
    const count = Math.max(2, Math.round(w / 62))
    for (let i = 0; i < count; i++) {
      const [a, b] = [-7 + ((w + 14) * i) / count, -7 + ((w + 14) * (i + 1)) / count]
      block(c, a + 0.6, 8, b - a - 1.2, 13.6, seed + i * 11)
    }
    carving(c, w / 2, 14.6, 5.4, 1)
    c.fillStyle = down(c, 0, 8.4, [0, css(0xeddad4)], [1, css(0xa395ac)])
    c.beginPath()
    c.roundRect(-8, 0, w + 16, 8.4, 3)
    c.fill()
    c.fillStyle = css(0xfff6ea, 0.95)
    c.fillRect(-6, 0, w + 12, 1.8)
    c.fillStyle = css(stone.gap, 0.45)
    c.fillRect(-8, 8, w + 16, 1.2)
    c.save()
    c.translate(0, 7)
    moss(c, -8, 34 + roll(0, 22), 15, turf.moss, seed + 3)
    moss(c, w * roll(0.42, 0.55), 26 + roll(0, 20), 9, turf.moss, seed + 5)
    moss(c, w - 30, 38, 17, turf.moss, seed + 8)
    c.restore()
    // 垂下来的细藤，梢上几片叶
    for (const [vx, len] of [[4, 44], [w * 0.36, 26], [w - 8, 52], [w - 19, 30]]) {
      const sway = roll(-4, 4)
      c.strokeStyle = css(turf.moss[2])
      c.lineWidth = 1.5
      c.beginPath()
      c.moveTo(vx, 20)
      c.quadraticCurveTo(vx + sway, 20 + len * 0.5, vx - sway * 0.6, 20 + len)
      c.stroke()
      for (let k = 1; k <= 5; k++) {
        const t = k / 5
        c.fillStyle = css(k % 2 ? turf.moss[1] : turf.moss[0])
        c.beginPath()
        c.ellipse(vx + sway * Math.sin(t * Math.PI) * 0.6 + (k % 2 ? 3 : -3), 20 + len * t, 3.4, 1.8, k % 2 ? 0.6 : -0.6, 0, Math.PI * 2)
        c.fill()
      }
    }
    tuft(c, 14, 1, 13, turf.blade, seed + 1)
    tuft(c, w - 16, 1, 10, turf.blade, seed + 2)
    sprouts(c, w * 0.72, 1, 8, seed + 4)
  })
  layer.add(image.setPosition(x - pad, y - 34).setTint(turf.tint))
}
