import type Phaser from 'phaser'
import { canvasImage, crag, css, dice, down, halo, hash, ledge, trace, type C } from './paint'
import { moss, tuft } from './stonework'

/** 崖顶的草坡：上面是草和石板小径，下面剖开看得见土层、石头和树根 */
const ABOVE = 40
const BELOW = 104
const PANEL = 504
export const SOIL = 0x2a2130

/** 荷花池剖开的两头。人从木栈桥上走过去，水在脚下 */
export const POND = { left: 1752, right: 1988, deep: 74 }
const PATH = { from: 610, to: 2470 }
const green = { moss: [0xc2e58a, 0x62a255, 0x2f6647] as [number, number, number], blade: [0xc6ea8c, 0x3f8150] as [number, number] }

const inPond = (x: number, pad = 0) => x > POND.left - pad && x < POND.right + pad

/** 埋在土里的一块石头 */
function pebble(c: C, x: number, y: number, r: number, seed: number) {
  const roll = dice(seed)
  const shape = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2
    const d = r * roll(0.82, 1.1)
    return { x: x + Math.cos(a) * d * 1.3, y: y + Math.sin(a) * d * 0.8 }
  })
  c.save()
  c.translate(1, 2.4)
  trace(c, shape)
  c.fillStyle = css(0x1c1424, 0.5)
  c.fill()
  c.translate(-1, -2.4)
  trace(c, shape)
  c.fillStyle = down(c, y - r, y + r, [0, css(roll() > 0.5 ? 0xb9a8a8 : 0xa39db4)], [1, css(0x55495e)])
  c.fill()
  c.clip()
  c.fillStyle = css(0xfff0dc, 0.42)
  c.beginPath()
  c.ellipse(x + r * 0.3, y - r * 0.56, r * 0.72, r * 0.2, -0.12, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

/** 一朵小花 */
function bloom(c: C, x: number, y: number, r: number, petals: number, core: number, stem: number) {
  c.strokeStyle = css(0x4a8a50)
  c.lineWidth = 1.1
  c.beginPath()
  c.moveTo(x, y + stem)
  c.quadraticCurveTo(x + 1.6, y + stem * 0.5, x, y)
  c.stroke()
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - 0.4
    c.fillStyle = css(petals, i < 2 ? 1 : 0.86)
    c.beginPath()
    c.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.56, r * 0.42, a, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = css(core)
  c.beginPath()
  c.arc(x, y, r * 0.36, 0, Math.PI * 2)
  c.fill()
}

/** 池子的剖面：水清见底，底下是卵石和水草，上面架着木栈桥 */
function pool(c: C) {
  const { left, right, deep } = POND
  const bed = [
    { x: left, y: 2 }, { x: left + 7, y: 30 }, { x: left + 24, y: 54 }, { x: left + 62, y: deep - 6 }, { x: (left + right) / 2, y: deep },
    { x: right - 58, y: deep - 5 }, { x: right - 22, y: 52 }, { x: right - 6, y: 28 }, { x: right, y: 2 },
  ]
  c.save()
  trace(c, bed)
  c.fillStyle = down(c, 0, deep, [0, css(0xa6ecec)], [0.3, css(0x4fb2c8)], [1, css(0x1d5080)])
  c.fill()
  c.save()
  c.clip()
  // 水里斜斜的光
  c.fillStyle = down(c, 0, deep, [0, css(0xf4fff4, 0.34)], [1, css(0xf4fff4, 0)])
  for (const [x, w] of [[left + 30, 14], [left + 78, 22], [left + 142, 12], [left + 188, 20]]) {
    trace(c, [{ x: x + 26, y: 0 }, { x: x + 26 + w, y: 0 }, { x: x + w * 1.6 - 12, y: deep }, { x: x - 12, y: deep }])
    c.fill()
  }
  for (let i = 0; i < 26; i++) pebble(c, left + 26 + i * 7.4, deep - 7 + Math.abs(i - 12.5) * -1.05 + hash(i) * 7, 3 + hash(i * 3) * 4.4, i + 900)
  for (let i = 0; i < 9; i++) {
    const [x, tall] = [left + 34 + i * 21 + hash(i * 5) * 9, 16 + hash(i * 7) * 24]
    c.strokeStyle = css(i % 2 ? 0x4fa876 : 0x2f7f6c)
    c.lineWidth = 2.6
    c.beginPath()
    c.moveTo(x, deep - 8)
    c.bezierCurveTo(x + 6, deep - 8 - tall * 0.4, x - 6, deep - 8 - tall * 0.7, x + 3, deep - 8 - tall)
    c.stroke()
  }
  c.restore()
  c.strokeStyle = css(0x3a2c38, 0.9)
  c.lineWidth = 2.4
  trace(c, bed, false)
  c.stroke()
  c.restore()
}

/** 池上的木栈桥 */
function boards(c: C) {
  const { left, right } = POND
  for (let x = left + 26; x < right; x += 62) {
    c.fillStyle = css(0x3b2832)
    c.fillRect(x - 1.4, 8, 11, 44)
    const g = c.createLinearGradient(x, 0, x + 8, 0)
    g.addColorStop(0, css(0x5c3f40))
    g.addColorStop(1, css(0xa87a62))
    c.fillStyle = g
    c.fillRect(x, 8, 8, 43)
  }
  c.fillStyle = css(0x3b2832)
  c.fillRect(left - 12, -1.4, right - left + 24, 14)
  c.fillStyle = down(c, 0, 11, [0, css(0xe6bd94)], [0.4, css(0xb98660)], [1, css(0x7d5448)])
  c.fillRect(left - 11, 0, right - left + 22, 11)
  c.fillStyle = css(0xffe9c8, 0.9)
  c.fillRect(left - 11, 0, right - left + 22, 1.4)
  for (let x = left - 11; x < right + 8; x += 17) {
    const tone = hash(x)
    c.fillStyle = tone > 0.5 ? css(0xfff0d0, (tone - 0.5) * 0.4) : css(0x3b2832, (0.5 - tone) * 0.5)
    c.fillRect(x, 0, 17, 11)
    c.fillStyle = css(0x3b2832, 0.85)
    c.fillRect(x, 0.6, 1.4, 11)
    c.fillRect(x + 5, 4.6, 1.8, 1.8)
  }
}

function drawMeadow(c: C, from: number, to: number) {
  const each = (step: number, reach: number, salt: number, draw: (x: number, seed: number, roll: number) => void) => {
    for (let i = Math.floor((from - reach) / step); i * step < to + reach; i++) draw(i * step + hash(i * 1.7 + salt) * step * 0.6, i * 7 + salt, hash(i * 3.1 + salt * 2))
  }
  // 土层：越往下越深，夹着几道颜色不同的土
  c.fillStyle = down(c, 0, BELOW, [0, css(0x8a6a5c)], [0.34, css(0x6a4d50)], [1, css(SOIL)])
  c.fillRect(from, 0, to - from, BELOW)
  for (const [y, h, color, alpha] of [[34, 7, 0xa8826a, 0.36], [55, 10, 0x4c3642, 0.5], [76, 6, 0x8a6660, 0.26]]) {
    c.beginPath()
    for (let x = from; x <= to; x += 12) c.lineTo(x, y + Math.sin(x * 0.013 + y) * 5 + Math.sin(x * 0.037 + y) * 2)
    for (let x = to; x >= from; x -= 12) c.lineTo(x, y + h + Math.sin(x * 0.015 + y) * 5 + Math.sin(x * 0.041) * 2)
    c.closePath()
    c.fillStyle = css(color, alpha)
    c.fill()
  }
  each(5, 4, 3, (x, seed, roll) => {
    c.fillStyle = css(roll > 0.5 ? 0xc8a48c : 0x2c1f2c, 0.32)
    c.fillRect(x, 20 + hash(seed) * 74, 1 + roll * 1.8, 1 + roll)
  })
  each(43, 40, 11, (x, seed, roll) => pebble(c, x, 34 + hash(seed) * 58, 4 + roll * 9, seed))
  // 从草根底下伸进土里的须根
  each(58, 40, 17, (x, seed, roll) => {
    if (roll < 0.35) return
    const wander = dice(seed)
    c.strokeStyle = css(0xc09a80, 0.66)
    for (let k = 0; k < 3; k++) {
      const [dx, len] = [wander(-26, 26), wander(16, 44)]
      c.lineWidth = wander(0.8, 2.2)
      c.beginPath()
      c.moveTo(x + k * 5, 14)
      c.bezierCurveTo(x + k * 5 + dx * 0.1, 14 + len * 0.4, x + dx * 0.8, 14 + len * 0.6, x + dx, 14 + len)
      c.stroke()
    }
  })
  // 土里藏着的小东西：几簇发光的灵晶，一枚螺旋的化石
  for (const [x, y] of [[212, 66], [868, 74], [1462, 62], [2196, 72]]) {
    if (x < from - 40 || x > to + 40) continue
    c.fillStyle = halo(c, x, y, 34, [0, css(0xc9a6ff, 0.55)], [1, css(0xc9a6ff, 0)])
    c.fillRect(x - 34, y - 34, 68, 68)
    for (const [dx, h, w, turn] of [[-8, 15, 4, -0.5], [0, 23, 5, 0], [8, 17, 4.4, 0.45], [13, 9, 3, 0.9]]) {
      c.save()
      c.translate(x + dx, y + 8)
      c.rotate(turn)
      trace(c, [{ x: -w, y: 0 }, { x: -w, y: -h * 0.7 }, { x: 0, y: -h }, { x: w, y: -h * 0.7 }, { x: w, y: 0 }])
      c.fillStyle = down(c, -h, 0, [0, css(0xfff4ff)], [0.5, css(0xc496f4)], [1, css(0x6a46b0)])
      c.fill()
      trace(c, [{ x: 0, y: -h }, { x: w, y: -h * 0.7 }, { x: w, y: 0 }, { x: w * 0.2, y: 0 }])
      c.fillStyle = css(0xffffff, 0.4)
      c.fill()
      c.restore()
    }
  }
  if (1130 > from - 30 && 1130 < to + 30) {
    c.strokeStyle = css(0xd9c0a4, 0.8)
    c.lineWidth = 3
    c.beginPath()
    for (let k = 0; k < 40; k++) c.lineTo(1130 + Math.cos(k * 0.36) * (15 - k * 0.36), 68 + Math.sin(k * 0.36) * (14 - k * 0.34))
    c.stroke()
  }
  c.fillStyle = down(c, 36, BELOW, [0, css(SOIL, 0)], [0.6, css(SOIL, 0.5)], [1, css(SOIL, 1)])
  c.fillRect(from, 36, to - from, BELOW - 36)

  const pond = from < POND.right + 40 && to > POND.left - 40
  if (pond) pool(c)

  // 草皮：下沿一绺一绺垂着，盖住土
  const turfTo = (a: number, b: number) => {
    if (b <= from || a >= to) return
    const [x0, x1] = [Math.max(a, from - 2), Math.min(b, to + 2)]
    c.fillStyle = css(0x2a1c28, 0.36)
    c.fillRect(x0, 13, x1 - x0, 6)
    c.fillStyle = down(c, 0, 16, [0, css(0xaad878)], [0.3, css(0x6fae5a)], [1, css(0x3f7a4a)])
    c.fillRect(x0, 0, x1 - x0, 14)
  }
  turfTo(-600, POND.left - 8)
  turfTo(POND.right + 8, 4000)
  c.save()
  c.translate(0, 11)
  each(31, 60, 5, (x, seed, roll) => {
    const w = 26 + roll * 30
    if (inPond(x, 4) || inPond(x + w, 4) || (x < POND.left && x + w > POND.right)) return
    moss(c, x, w, 6 + hash(seed) * 13, green.moss, seed)
  })
  c.restore()

  // 石板小径：一块块大小不一，边上被草咬住
  for (let i = Math.floor((from - 80) / 47); i * 47 < to + 80; i++) {
    const [x, w] = [i * 47 + hash(i * 1.3) * 12, 34 + hash(i * 2.7) * 12]
    if (x < PATH.from || x > PATH.to || inPond(x, 26)) continue
    const lift = hash(i * 4.1) * 1.4
    const plate = [{ x: x - w / 2 + 4, y: 3.4 + lift }, { x: x + w / 2 + 2, y: 3 + lift }, { x: x + w / 2 - 1, y: 8.6 + lift }, { x: x + w / 2 - 8, y: 10.6 + lift }, { x: x - w / 2 + 2, y: 10.8 + lift }, { x: x - w / 2 - 3, y: 7.4 + lift }]
    c.save()
    c.translate(0, 2)
    trace(c, plate)
    c.fillStyle = css(0x2f4a38, 0.6)
    c.fill()
    c.restore()
    trace(c, plate)
    c.fillStyle = down(c, 3, 11, [0, css(0xf4eadb)], [1, css(0xb7a9a4)])
    c.fill()
    c.strokeStyle = css(0x5c5058, 0.55)
    c.lineWidth = 0.9
    c.stroke()
    c.fillStyle = css(0x8a7c80, 0.4)
    c.fillRect(x - w * 0.2, 6.4 + lift, w * 0.24, 0.9)
    c.fillRect(x + w * 0.1, 8.4 + lift, w * 0.16, 0.9)
  }
  c.fillStyle = css(0xe8f8b4, 0.7)
  if (!pond) c.fillRect(from, 0, to - from, 1.3)

  each(17, 30, 41, (x, seed, roll) => {
    if (inPond(x, 10)) return
    const thick = 0.5 + 0.5 * Math.sin(x * 0.013 + 2) * Math.sin(x * 0.0051 + 1)
    if (roll < 0.42 - thick * 0.3) return
    tuft(c, x, 2.4, 7 + hash(seed) * 10 * (0.6 + thick), green.blade, seed)
  })
  each(33, 20, 59, (x, seed, roll) => {
    if (inPond(x, 14) || roll < 0.46) return
    const [petals, core] = [[0xffffff, 0xffc93c], [0xffc2da, 0xfff0a0], [0xa9b8ff, 0xfff4c0], [0xffe07a, 0xd9823c]][Math.floor(hash(seed) * 4)]
    bloom(c, x, -6 - hash(seed + 1) * 9, 2.8 + roll * 1.6, petals, core, 12)
  })
  if (pond) boards(c)
}

export function layMeadow(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, width: number) {
  for (let x = -PANEL; x < width + PANEL; x += PANEL) {
    layer.add(canvasImage(scene, `meadow-${x}`, PANEL, ABOVE + BELOW, 2.5, (c) => {
      c.translate(-x, ABOVE)
      drawMeadow(c, x, x + PANEL)
    }).setPosition(x, -ABOVE))
  }
}

/** 左边的崖壁，走到头就过不去了 */
export function leftWall(scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
  layer.add(canvasImage(scene, 'meadow-wall', 300, 440, 2, (c) => {
    c.translate(220, 410)
    const tone = { top: 0xb4a9a8, foot: 0x6f6472, lit: 0xffe8cc, shade: 0x3a3048 }
    crag(c, [{ x: -230, y: 20 }, { x: -230, y: -410 }, { x: -58, y: -410 }, { x: -38, y: -330 }, { x: -12, y: -290 }, { x: 2, y: -214 }, { x: -14, y: -140 }, { x: 14, y: -92 }, { x: 30, y: -52 }, { x: 36, y: 14 }], tone, 5)
    crag(c, [{ x: -230, y: 20 }, { x: -230, y: -260 }, { x: -96, y: -236 }, { x: -72, y: -170 }, { x: -50, y: -120 }, { x: -44, y: -60 }, { x: -22, y: -34 }, { x: -14, y: 14 }], { ...tone, top: 0x9a8e96, foot: 0x564c60 }, 9)
    ledge(c, -76, -330, 80, 3)
    ledge(c, -26, -212, 74, 7)
    ledge(c, -108, -236, 66, 9)
    ledge(c, 2, -90, 56, 13)
    ledge(c, -70, -118, 60, 17)
    for (const [x, len] of [[-14, 66], [8, 44], [-96, 58], [-54, 84]]) {
      c.strokeStyle = css(0x3f7a4a)
      c.lineWidth = 1.8
      const top = x > 0 ? -84 : -206
      c.beginPath()
      c.moveTo(x, top)
      c.quadraticCurveTo(x + 6, top + len * 0.5, x - 3, top + len)
      c.stroke()
      for (let k = 1; k < len / 8; k++) {
        c.fillStyle = css(k % 2 ? 0x8cc468 : 0x4f9050)
        c.beginPath()
        c.ellipse(x + (k % 2 ? 4 : -3), top + k * 8, 3.8, 2, k % 2 ? 0.6 : -0.6, 0, Math.PI * 2)
        c.fill()
      }
    }
  }).setPosition(-220, -410))
}
