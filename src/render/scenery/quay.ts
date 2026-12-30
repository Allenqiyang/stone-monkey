import type Phaser from 'phaser'
import type { Platform, StageDef } from '../../core/stage'
import { canvasImage, css, dice, down, halo, hash, scatter, trace, type C } from './paint'

/** 沉灯古渡脚下的路。画在世界坐标里，y 往下为正，0 是脚踩的那条线 */

/** 青石码头、木栈桥、沉船滩、朱漆廊桥、玉台 */
export type Footing = 'quay' | 'pier' | 'shoal' | 'gallery' | 'jade'

const ABOVE = 34
const BELOW = 104
const PANEL = 500
export const MURK = 0x0c1830

/** 每种路下面的水面有多深。没写的脚下没有水 */
export const waterline: Partial<Record<Footing, number>> = { quay: 60, pier: 50, gallery: 50 }

type Paint = (c: C, from: number, to: number) => void

/** 圆木桩：中间偏右一道高光，水面上下各有一圈湿痕 */
function pile(c: C, x: number, top: number, half: number, foot: number, [lit, mid, dark]: [number, number, number]) {
  const g = c.createLinearGradient(x - half, 0, x + half, 0)
  for (const [at, color] of [[0, dark], [0.42, mid], [0.76, lit], [1, mid]] as const) g.addColorStop(at, css(color))
  c.fillStyle = css(0x140e20)
  c.fillRect(x - half - 1.4, top, half * 2 + 2.8, foot - top)
  c.fillStyle = g
  c.fillRect(x - half, top, half * 2, foot - top)
}

/** 一汪水：从水面往下变深，映着上面的东西和一道道波光 */
function water(c: C, from: number, to: number, line: number, [near, deep, shine]: [number, number, number], salt: number) {
  c.fillStyle = down(c, line, BELOW, [0, css(near)], [1, css(deep)])
  c.fillRect(from, line, to - from, BELOW - line)
  scatter(from, to, 13, 60, salt, (x, seed, roll) => {
    const y = line + 3 + hash(seed) * (BELOW - line - 6)
    c.fillStyle = css(shine, 0.1 + roll * 0.26)
    c.beginPath()
    c.ellipse(x, y, 8 + roll * 24, 0.8 + (y - line) * 0.012, 0, 0, Math.PI * 2)
    c.fill()
  })
  c.fillStyle = css(shine, 0.6)
  for (let x = from; x < to; x += 6) c.fillRect(x, line + Math.sin(x * 0.05) * 0.9 + Math.sin(x * 0.017) * 0.7, 6.2, 1.2)
}

/** 桩子在水里的倒影，一截一截地晃 */
function shimmer(c: C, x: number, half: number, line: number, color: number) {
  for (let y = line + 1; y < BELOW; y += 2.6) {
    c.fillStyle = css(color, 0.5 * (1 - (y - line) / (BELOW - line)))
    c.fillRect(x - half + Math.sin(y * 0.8 + x) * 2.6, y, half * 2, 1.9)
  }
}

/** 路面上的积水，映着天光 */
function puddle(c: C, x: number, y: number, w: number, sky: number) {
  c.fillStyle = css(0x1c2844, 0.45)
  c.beginPath()
  c.ellipse(x, y + 0.7, w, 2.7, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = css(sky, 0.62)
  c.beginPath()
  c.ellipse(x, y, w * 0.95, 2.2, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = css(0xffffff, 0.7)
  c.beginPath()
  c.ellipse(x + w * 0.28, y - 0.7, w * 0.3, 0.6, 0, 0, Math.PI * 2)
  c.fill()
}

/** 从石缝和木头边上挂下来的青苔 */
function slime(c: C, x: number, y: number, w: number, drop: number, seed: number, lit = 0x7cc0a0, dark = 0x1f5058) {
  const count = Math.max(3, Math.round(w / 8))
  c.beginPath()
  c.moveTo(x, y)
  for (let i = 0; i < count; i++) {
    const [a, b] = [x + (w * i) / count, x + (w * (i + 1)) / count]
    const deep = drop * (0.3 + hash(seed + i * 3) * 0.9) * Math.sin(((i + 0.5) / count) * Math.PI) ** 0.5
    c.bezierCurveTo(a, y + deep * 1.2, b, y + deep * 1.2, b, y + 1)
  }
  c.lineTo(x + w, y - 1.4)
  c.lineTo(x, y - 1.4)
  c.closePath()
  c.fillStyle = down(c, y - 2, y + drop, [0, css(lit)], [0.5, css(0x3f8478)], [1, css(dark)])
  c.fill()
}

/** 一根垂着的缆绳 */
function cable(c: C, x: number, y: number, w: number, sag: number, color = 0xb49a78) {
  for (const [wide, tone, off] of [[4.2, 0x1c1428, 0], [2.4, color, 0], [0.8, 0xeed8b0, -0.7]] as const) {
    c.strokeStyle = css(tone)
    c.lineWidth = wide
    c.beginPath()
    c.moveTo(x, y + off)
    c.quadraticCurveTo(x + w / 2, y + sag * 2 + off, x + w, y + off)
    c.stroke()
  }
}

/** 一块条石：上沿亮，下沿暗，边角磕碰过 */
function ashlar(c: C, x: number, y: number, w: number, h: number, seed: number, [lit, face, dark]: [number, number, number]) {
  const roll = dice(seed)
  const chip = () => roll(1, 4.6)
  const [a, b, d, e] = [chip(), chip(), chip(), chip()]
  c.save()
  trace(c, [{ x: x + a, y }, { x: x + w - b, y }, { x: x + w, y: y + b }, { x: x + w, y: y + h - d }, { x: x + w - d, y: y + h }, { x: x + e, y: y + h }, { x, y: y + h - e }, { x, y: y + a }])
  c.fillStyle = down(c, y, y + h, [0, css(face)], [1, css(dark)])
  c.fill()
  c.clip()
  const tone = roll(-1, 1)
  c.fillStyle = tone > 0 ? css(lit, tone * 0.2) : css(0x0c1230, -tone * 0.26)
  c.fillRect(x, y, w, h)
  c.fillStyle = css(lit, 0.6)
  c.fillRect(x, y, w, 1.4)
  c.fillStyle = css(0x0c1024, 0.4)
  c.fillRect(x, y + h - 2.2, w, 2.2)
  for (let i = 0; i < w / 8; i++) {
    c.fillStyle = css(roll() > 0.5 ? lit : 0x1a2240, roll(0.1, 0.28))
    c.fillRect(x + roll(2, w - 4), y + roll(3, h - 4), roll(1.4, 6), roll(0.8, 1.5))
  }
  c.restore()
}

/** 雨巷：淋湿的青石板，底下是砌进江里的条石驳岸 */
const quay: Paint = (c, from, to) => {
  const line = waterline.quay!
  c.fillStyle = css(0x18203a)
  c.fillRect(from, 0, to - from, BELOW)
  let y = 15
  for (const [row, h, step] of [[0, 23, 78], [1, 23, 66]]) {
    for (let i = Math.floor(from / step) - 2; i * step < to + step; i++) {
      const edge = (n: number) => n * step + (hash(n * 2.9 + row * 7) - 0.5) * step * 0.4
      ashlar(c, edge(i) + 0.8, y + 0.8, edge(i + 1) - edge(i) - 1.6, h - 1.6, i * 7 + row * 113, [0xcfdcf0, 0x7486a6, 0x44547c])
    }
    y += h
  }
  // 常年泡着水的那一截发黑，长着苔
  c.fillStyle = down(c, 40, line, [0, css(0x0e2434, 0)], [1, css(0x0e2434, 0.6)])
  c.fillRect(from, 40, to - from, line - 40)
  water(c, from, to, line, [0x3c6684, 0x10203e, 0xbfe0ee], 3)
  c.fillStyle = down(c, line, line + 26, [0, css(0x0c1830, 0.55)], [1, css(0x0c1830, 0)])
  c.fillRect(from, line + 1.4, to - from, 26)
  scatter(from, to, 62, 60, 9, (x, seed, roll) => { if (roll > 0.3) slime(c, x, line - 7, 26 + roll * 40, 9, seed) })

  // 下水的石阶、排水的石兽口、拴船的铁环
  scatter(from, to, 460, 280, 17, (x, seed) => {
    c.fillStyle = css(0x0e1730)
    c.fillRect(x - 42, 12, 84, line - 10)
    for (let i = 0; i < 5; i++) {
      const top = 14 + i * 9.4
      c.fillStyle = down(c, top, top + 9.4, [0, css(0xc4d2e8)], [0.32, css(0x8496b6)], [1, css(0x3c4a72)])
      c.fillRect(x - 40 + i * 1.5, top, 80 - i * 3, 9.4)
      c.fillStyle = css(0xffffff, 0.5)
      c.fillRect(x - 40 + i * 1.5, top, 80 - i * 3, 1.2)
    }
    for (const side of [-1, 1]) ashlar(c, x + side * 46 - 6, 12, 12, line - 8, x + side, [0xe0eaf8, 0x8c9cbc, 0x485680])
    const at = x + 150
    if (hash(seed) > 0.5) {
      c.strokeStyle = css(0x12182c)
      c.lineWidth = 5
      c.beginPath()
      c.arc(at, 32, 8, 0, Math.PI * 2)
      c.stroke()
      c.strokeStyle = css(0x8c98b8)
      c.lineWidth = 2.4
      c.stroke()
      cable(c, at, 40, 70, 13)
      return
    }
    c.fillStyle = down(c, 30, BELOW, [0, css(0xe4f4ff, 0.85)], [0.5, css(0xb4dcf0, 0.5)], [1, css(0xb4dcf0, 0)])
    c.beginPath()
    c.moveTo(at - 5, 32)
    c.quadraticCurveTo(at + 7, 34, at + 7, line + 6)
    c.lineTo(at - 3, line + 6)
    c.quadraticCurveTo(at, 44, at - 5, 38)
    c.fill()
    ashlar(c, at - 15, 20, 26, 17, seed, [0xe0eaf8, 0x98a6c4, 0x4c5a84])
    c.fillStyle = css(0x141c34)
    c.beginPath()
    c.ellipse(at - 1, 32, 7, 4.6, 0, 0, Math.PI * 2)
    c.arc(at - 7, 25, 1.7, 0, Math.PI * 2)
    c.arc(at + 5, 25, 1.7, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = css(0xe4f6ff, 0.75)
    c.beginPath()
    c.ellipse(at + 2, line + 3, 15, 2.6, 0, 0, Math.PI * 2)
    c.fill()
  })

  // 石板路面
  c.fillStyle = down(c, 0, 13, [0, css(0xbccce2)], [0.4, css(0x8a9dbd)], [1, css(0x65769a)])
  c.fillRect(from, 0, to - from, 13)
  for (let i = Math.floor(from / 52) - 1; i * 52 < to + 52; i++) {
    const [x, next] = [i * 52 + hash(i * 2.1) * 20, (i + 1) * 52 + hash((i + 1) * 2.1) * 20]
    const tone = hash(i * 4.9) - 0.5
    trace(c, [{ x: x + 6, y: 0 }, { x: next + 6, y: 0 }, { x: next, y: 13 }, { x, y: 13 }])
    c.fillStyle = tone > 0 ? css(0xf0f8ff, tone * 0.44) : css(0x1a2648, -tone * 0.46)
    c.fill()
    c.strokeStyle = css(0x2a3658, 0.85)
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(x + 6, 0.6)
    c.lineTo(x, 13)
    c.stroke()
  }
  c.fillStyle = css(0xf2f8ff, 0.9)
  c.fillRect(from, 0, to - from, 1.5)
  c.fillStyle = css(0x4c5c84)
  c.fillRect(from, 13, to - from, 2.6)
  scatter(from, to, 118, 70, 31, (x, seed, roll) => { if (roll > 0.34) puddle(c, x, 6 + hash(seed) * 2, 18 + roll * 26, 0xd8c8d4) })
  scatter(from, to, 96, 60, 41, (x, seed, roll) => { if (roll > 0.42) slime(c, x, 14, 18 + roll * 34, 7 + roll * 7, seed) })
}

/** 一段一段的桥面木板 */
function planking(c: C, from: number, to: number, deep: number, step: number, tone: { top: [number, number, number]; gap: number; shine: number }, seed: number) {
  c.fillStyle = down(c, 0, deep, [0, css(tone.top[0])], [0.4, css(tone.top[1])], [1, css(tone.top[2])])
  c.fillRect(from, 0, to - from, deep)
  for (let i = Math.floor(from / step) - 1; i * step < to + step; i++) {
    const x = i * step
    const k = hash(i * 3.7 + seed)
    c.fillStyle = k > 0.5 ? css(tone.shine, (k - 0.5) * 0.5) : css(tone.gap, (0.5 - k) * 0.6)
    c.fillRect(x, 0, step, deep)
    c.fillStyle = css(tone.gap, 0.9)
    trace(c, [{ x: x + 2.4, y: 0.8 }, { x: x + 4, y: 0.8 }, { x: x + 1.6, y: deep }, { x, y: deep }])
    c.fill()
    if (k > 0.3) { c.fillRect(x + step * 0.36, deep * 0.4, 1.7, 1.7); c.fillRect(x + step * 0.72, deep * 0.4, 1.7, 1.7) }
  }
  c.fillStyle = css(0xffffff, 0.62)
  c.fillRect(from, 0, to - from, 1.5)
}

/** 河湾：架在水上的木栈桥，底下看得见桩子和水光 */
const pier: Paint = (c, from, to) => {
  const line = waterline.pier!
  c.fillStyle = down(c, 0, line, [0, css(0x0a1226)], [1, css(0x1c3a56)])
  c.fillRect(from, 0, to - from, line)
  water(c, from, to, line, [0x336684, 0x0e1c3a, 0xb4e4ea], 7)
  const tone: [number, number, number] = [0xc49878, 0x74524c, 0x34233a]
  for (let i = Math.floor((from - 60) / 164); i * 164 < to + 200; i++) {
    const x = i * 164 + 40
    // 靠里的一排桩子暗一些，斜撑交叉
    pile(c, x + 62, 18, 5, line + 1, [0x5c4a58, 0x3c3044, 0x221a30])
    c.lineWidth = 5.4
    c.strokeStyle = css(0x181024)
    c.beginPath()
    c.moveTo(x + 8, 24); c.lineTo(x + 62, line - 2)
    c.moveTo(x + 62, 24); c.lineTo(x + 8, line - 2)
    c.stroke()
    c.lineWidth = 3
    c.strokeStyle = css(0x5a4348)
    c.stroke()
  }
  for (let i = Math.floor((from - 60) / 164); i * 164 < to + 200; i++) {
    const x = i * 164 + 40
    for (const dx of [0, 17]) {
      shimmer(c, x + dx, 7, line, 0x0a1026)
      pile(c, x + dx, 16, 7, line + (dx ? 4 : 7), tone)
      c.fillStyle = css(0x9fd0c0, 0.5)
      c.fillRect(x + dx - 7, line - 5, 14, 1.6)
      slime(c, x + dx - 8, line - 4, 16, 8, i + dx)
      c.fillStyle = css(0xd4f2f4, 0.55)
      c.beginPath()
      c.ellipse(x + dx, line + (dx ? 4 : 7), 12, 1.8, 0, 0, Math.PI * 2)
      c.fill()
    }
    c.strokeStyle = css(0xe0c49a)
    c.lineWidth = 1.8
    for (let k = 0; k < 4; k++) {
      c.beginPath()
      c.moveTo(x - 8, 27 + k * 2.6)
      c.lineTo(x + 25, 26 + k * 2.6)
      c.stroke()
    }
    cable(c, x + 25, 30, 131, 11 + hash(i) * 5)
    // 隔几根桩挂一只鱼篓
    if (hash(i * 3.3) < 0.5) continue
    const bx = x + 96
    c.strokeStyle = css(0xd8c094)
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(bx, 20); c.lineTo(bx, 40)
    c.stroke()
    c.beginPath()
    c.moveTo(bx - 6, 40)
    c.bezierCurveTo(bx - 15, 50, bx - 13, 64, bx - 8, 68)
    c.lineTo(bx + 8, 68)
    c.bezierCurveTo(bx + 13, 64, bx + 15, 50, bx + 6, 40)
    c.closePath()
    c.fillStyle = down(c, 40, 68, [0, css(0xc8a880)], [1, css(0x5c4450)])
    c.fill()
    c.strokeStyle = css(0x241a30)
    c.lineWidth = 1.4
    c.stroke()
    c.beginPath()
    for (const v of [47, 54, 61]) { c.moveTo(bx - 12, v); c.quadraticCurveTo(bx, v + 3, bx + 12, v) }
    for (const u of [-5, 0, 5]) { c.moveTo(bx + u * 0.8, 40); c.lineTo(bx + u * 1.5, 68) }
    c.strokeStyle = css(0x3c2a3c, 0.75)
    c.lineWidth = 1
    c.stroke()
  }
  // 桥下的影子、大梁和桥面
  c.fillStyle = down(c, 23, 40, [0, css(0x060a18, 0.75)], [1, css(0x060a18, 0)])
  c.fillRect(from, 23, to - from, 17)
  c.fillStyle = css(0x181024)
  c.fillRect(from, 10, to - from, 15)
  c.fillStyle = down(c, 11, 24, [0, css(0xa07a68)], [0.3, css(0x73524f)], [1, css(0x40303f)])
  c.fillRect(from, 11, to - from, 12.4)
  c.fillStyle = css(0xecccac, 0.55)
  c.fillRect(from, 11, to - from, 1.2)
  for (let i = Math.floor(from / 246) - 1; i * 246 < to + 20; i++) {
    c.fillStyle = css(0x181024, 0.85)
    c.fillRect(i * 246, 11, 1.8, 13)
    for (const dx of [-9, 9]) {
      c.beginPath()
      c.arc(i * 246 + dx, 17.4, 2.2, 0, Math.PI * 2)
      c.fillStyle = css(0xb4bcd0)
      c.fill()
    }
  }
  planking(c, from, to, 10.6, 19, { top: [0xdcb898, 0xa87c68, 0x6c4c50], gap: 0x23182e, shine: 0xb4d4ec }, 3)
  scatter(from, to, 150, 60, 37, (x, seed, roll) => { if (roll > 0.44) puddle(c, x, 5 + hash(seed), 14 + roll * 20, 0x9fd0dc) })
  scatter(from, to, 128, 60, 47, (x, seed, roll) => { if (roll > 0.5) slime(c, x, 22, 16 + roll * 26, 8 + roll * 6, seed) })
}

/** 沉船滩：甲板的碎木铺在泥沙上，沙里埋着船上掉下来的东西 */
const shoal: Paint = (c, from, to) => {
  c.fillStyle = down(c, 0, BELOW, [0, css(0x9a8694)], [0.3, css(0x6c5a74)], [0.68, css(0x3e3252)], [1, css(MURK)])
  c.fillRect(from, 0, to - from, BELOW)
  // 潮水一层层推上来的沙
  for (const [y, h, color, alpha] of [[20, 5, 0xd4bcb4, 0.32], [33, 8, 0x453858, 0.42], [47, 4, 0xb49cac, 0.26], [59, 10, 0x2c2444, 0.5], [76, 5, 0x8878a0, 0.2]]) {
    c.beginPath()
    for (let x = from; x <= to; x += 10) c.lineTo(x, y + Math.sin(x * 0.012 + y) * 4 + Math.sin(x * 0.043 + y) * 1.6)
    for (let x = to; x >= from; x -= 10) c.lineTo(x, y + h + Math.sin(x * 0.014 + y) * 4 + Math.sin(x * 0.037) * 1.8)
    c.closePath()
    c.fillStyle = css(color, alpha)
    c.fill()
  }
  scatter(from, to, 4, 4, 3, (x, seed, roll) => {
    c.fillStyle = css(roll > 0.5 ? 0xe4d0c8 : 0x1c1430, 0.34)
    c.fillRect(x, 14 + hash(seed) * 76, 1 + roll * 1.6, 1 + roll * 0.8)
  })
  // 埋着的卵石
  scatter(from, to, 37, 30, 11, (x, seed, roll) => {
    const [y, r] = [30 + hash(seed) * 60, 3 + roll * 6]
    c.fillStyle = css(0x140e24, 0.5)
    c.beginPath(); c.ellipse(x + 1, y + 2, r * 1.4, r * 0.86, 0, 0, Math.PI * 2); c.fill()
    c.fillStyle = down(c, y - r, y + r, [0, css(roll > 0.5 ? 0xb8a8bc : 0x96a0bc)], [1, css(0x463c5c)])
    c.beginPath(); c.ellipse(x, y, r * 1.35, r * 0.8, 0, 0, Math.PI * 2); c.fill()
  })
  // 船骨的断面、青花碎瓷、铜钱、鱼骨，轮着来
  scatter(from, to, 138, 80, 19, (x, seed, roll) => {
    const kind = Math.abs(Math.round((seed - 19) / 7)) % 4
    const y = 42 + roll * 26
    c.save()
    c.translate(x, y)
    c.rotate((hash(seed * 3) - 0.5) * 0.5)
    if (kind === 0) {
      c.fillStyle = css(0x1a1028); c.fillRect(-46, -9, 92, 18)
      c.fillStyle = down(c, -8, 8, [0, css(0x9c7468)], [1, css(0x4c3444)]); c.fillRect(-44.6, -7.6, 89, 15)
      c.strokeStyle = css(0x2c1c34, 0.8); c.lineWidth = 1.2
      c.beginPath(); c.moveTo(-42, -2); c.quadraticCurveTo(0, -5, 42, -1); c.moveTo(-42, 3); c.quadraticCurveTo(4, 1, 42, 4); c.stroke()
      c.fillStyle = css(0xb8c0d4); for (const u of [-34, -30, 30, 34]) c.fillRect(u, -1, 2, 2)
    } else if (kind === 1) {
      for (const [dx, dy, turn] of [[0, 0, 0.3], [17, 5, -0.6], [-14, 7, 1.2]]) {
        c.save(); c.translate(dx, dy); c.rotate(turn)
        trace(c, [{ x: -9, y: -3 }, { x: 2, y: -7 }, { x: 10, y: -1 }, { x: 5, y: 6 }, { x: -6, y: 5 }])
        c.fillStyle = css(0xeef4ff); c.fill()
        c.strokeStyle = css(0x241a38); c.lineWidth = 1.2; c.stroke()
        c.strokeStyle = css(0x3c64b8); c.lineWidth = 1.6
        c.beginPath(); c.moveTo(-5, 1); c.quadraticCurveTo(-1, -5, 2, 0); c.quadraticCurveTo(5, 4, 7, -1); c.stroke()
        c.restore()
      }
    } else if (kind === 2) {
      for (const [dx, dy] of [[0, 0], [9, 3], [-10, 4], [3, 8], [18, 7]]) {
        c.fillStyle = css(0x241a38); c.beginPath(); c.arc(dx, dy, 5.4, 0, Math.PI * 2); c.fill()
        c.fillStyle = css(0xe8bc68); c.beginPath(); c.arc(dx, dy, 4.4, 0, Math.PI * 2); c.fill()
        c.fillStyle = css(0x3c2a3c); c.fillRect(dx - 1.4, dy - 1.4, 2.8, 2.8)
        c.fillStyle = css(0xfff4cc, 0.8); c.fillRect(dx + 0.6, dy - 3.6, 2, 1.2)
      }
    } else {
      c.strokeStyle = css(0xf0e8ec, 0.9); c.lineWidth = 2
      c.beginPath(); c.moveTo(-24, 0); c.lineTo(18, 0)
      for (let k = -18; k < 14; k += 6) { const r = 8 * (1 - Math.abs(k + 2) / 26); c.moveTo(k, 0); c.lineTo(k - 3, -r); c.moveTo(k, 0); c.lineTo(k - 3, r) }
      c.moveTo(-24, 0); c.lineTo(-31, -6); c.moveTo(-24, 0); c.lineTo(-31, 6)
      c.stroke()
      c.fillStyle = css(0xf0e8ec, 0.95); c.beginPath(); c.moveTo(17, -6); c.quadraticCurveTo(30, -5, 32, 1); c.quadraticCurveTo(26, 6, 17, 6); c.closePath(); c.fill()
      c.fillStyle = css(0x2c2240); c.beginPath(); c.arc(24, -1, 1.8, 0, Math.PI * 2); c.fill()
    }
    c.restore()
  })
  c.fillStyle = down(c, 58, BELOW, [0, css(MURK, 0)], [1, css(MURK, 0.95)])
  c.fillRect(from, 58, to - from, BELOW - 58)
  // 铺在面上的船板，长短不齐，缝里灌着沙
  c.fillStyle = down(c, 0, 12, [0, css(0xdccac8)], [1, css(0x8c7a90)])
  c.fillRect(from, 0, to - from, 12)
  for (let i = Math.floor(from / 74) - 2; i * 74 < to + 74; i++) {
    const [x, next] = [i * 74 + hash(i * 3.3) * 30, (i + 1) * 74 + hash((i + 1) * 3.3) * 30]
    const k = hash(i * 7.9)
    if (k < 0.16) continue
    const h = 9 + k * 5
    c.fillStyle = css(0x150d22, 0.8)
    trace(c, [{ x: x + 2, y: 0 }, { x: next - 1, y: 0 }, { x: next - 3 + k * 5, y: h + 2 }, { x: x + 4 - k * 5, y: h + 2 }])
    c.fill()
    trace(c, [{ x: x + 3, y: 0 }, { x: next - 3, y: 0 }, { x: next - 7 + k * 5, y: h * 0.4 }, { x: next - 4, y: h }, { x: x + 6, y: h }, { x: x + 2 + k * 5, y: h * 0.55 }])
    c.fillStyle = down(c, 0, h, [0, css(0xd0a890)], [0.35, css(k > 0.55 ? 0x94706c : 0x806068)], [1, css(0x4a3548)])
    c.fill()
    c.strokeStyle = css(0x2c1c34, 0.6)
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(x + 8, h * 0.62)
    c.quadraticCurveTo((x + next) / 2, h * 0.44, next - 10, h * 0.66)
    c.stroke()
    c.fillStyle = css(0xb8c4dc)
    c.fillRect(x + 9, h * 0.34, 2, 2)
    c.fillRect(next - 13, h * 0.34, 2, 2)
  }
  c.fillStyle = css(0xf4ecf4, 0.75)
  c.fillRect(from, 0, to - from, 1.4)
  scatter(from, to, 132, 60, 43, (x, seed, roll) => { if (roll > 0.4) puddle(c, x, 5.4 + hash(seed) * 2, 16 + roll * 24, 0xa8c4d4) })
}

/** 一格回纹 */
function fret(c: C, x: number, y: number, s: number, color: number) {
  c.strokeStyle = css(color)
  c.lineWidth = 1.5
  c.beginPath()
  c.moveTo(x, y + s); c.lineTo(x, y); c.lineTo(x + s * 1.5, y); c.lineTo(x + s * 1.5, y + s * 0.72); c.lineTo(x + s * 0.5, y + s * 0.72); c.lineTo(x + s * 0.5, y + s * 0.36); c.lineTo(x + s, y + s * 0.36)
  c.moveTo(x + s * 2, y); c.lineTo(x + s * 2, y + s); c.lineTo(x, y + s)
  c.stroke()
}

/** 水榭：朱漆的廊桥，石墩坐在莲池里 */
const gallery: Paint = (c, from, to) => {
  const line = waterline.gallery!
  c.fillStyle = down(c, 0, line, [0, css(0x100c28)], [1, css(0x283a70)])
  c.fillRect(from, 0, to - from, line)
  water(c, from, to, line, [0x4478a0, 0x122052, 0xd0dcff], 11)
  // 水底的莲梗和浮叶
  scatter(from, to, 44, 40, 5, (x, seed, roll) => {
    c.strokeStyle = css(roll > 0.5 ? 0x4c9ca0 : 0x2f6c8c, 0.7)
    c.lineWidth = 2.2
    c.beginPath()
    c.moveTo(x, line + 2)
    c.bezierCurveTo(x + 6, line + 18, x - 8, line + 34, x + (hash(seed) - 0.5) * 20, BELOW)
    c.stroke()
    if (roll < 0.36) return
    const w = 13 + roll * 15
    c.fillStyle = css(0x0c1438, 0.5)
    c.beginPath(); c.ellipse(x, line + 5.6, w, 3, 0, 0, Math.PI * 2); c.fill()
    c.fillStyle = down(c, line - 1, line + 5, [0, css(0x9cdcd0)], [1, css(0x2c7484)])
    c.beginPath(); c.ellipse(x, line + 2.4, w, 3.2, 0, 0.2, Math.PI * 2 - 0.1); c.lineTo(x, line + 2.4); c.fill()
  })
  const slate: [number, number, number] = [0xeef2ff, 0xa0acd0, 0x4c5688]
  for (let i = Math.floor((from - 60) / 210); i * 210 < to + 80; i++) {
    const x = i * 210 + 70
    shimmer(c, x, 17, line, 0x0c1238)
    pile(c, x, 24, 13, line - 6, slate)
    // 墩子坐在一圈莲瓣上
    c.fillStyle = css(0x161030)
    c.beginPath(); c.ellipse(x, line + 1, 27, 7.6, 0, 0, Math.PI * 2); c.fill()
    for (let k = -3; k <= 3; k++) {
      c.fillStyle = down(c, line - 11, line + 4, [0, css(0xffffff)], [1, css(0x8c98cc)])
      c.beginPath()
      c.moveTo(x + k * 7.4 - 5, line + 3 - Math.abs(k) * 0.7)
      c.quadraticCurveTo(x + k * 7.8 - 5, line - 7, x + k * 8.6, line - 11 + Math.abs(k))
      c.quadraticCurveTo(x + k * 7.8 + 5, line - 7, x + k * 7.4 + 5, line + 3 - Math.abs(k) * 0.7)
      c.fill()
      c.strokeStyle = css(0x3c4478, 0.8)
      c.lineWidth = 1
      c.stroke()
    }
    c.fillStyle = down(c, 22, 30, [0, css(0xf0f4ff)], [1, css(0x7c88b8)])
    c.beginPath(); c.roundRect(x - 20, 24, 40, 7, 2); c.fill()
  }
  c.fillStyle = down(c, 30, 46, [0, css(0x080620, 0.7)], [1, css(0x080620, 0)])
  c.fillRect(from, 30, to - from, 16)
  // 立面：朱漆的框，里头嵌回纹
  c.fillStyle = css(0x2a1024)
  c.fillRect(from, 9, to - from, 22)
  c.fillStyle = down(c, 10, 30, [0, css(0xd86450)], [0.4, css(0xa83a3c)], [1, css(0x5c1c34)])
  c.fillRect(from, 10, to - from, 19.4)
  for (let i = Math.floor(from / 70) - 1; i * 70 < to + 20; i++) {
    const x = i * 70
    c.fillStyle = css(0x2a1024)
    c.beginPath(); c.roundRect(x + 6, 13, 58, 13, 3); c.fill()
    c.fillStyle = down(c, 14, 25, [0, css(0x2c5c78)], [1, css(0x1c3458)])
    c.beginPath(); c.roundRect(x + 7.4, 14.2, 55.2, 10.6, 2); c.fill()
    for (let k = 0; k < 3; k++) fret(c, x + 11 + k * 17, 16, 7, 0xe8c078)
    c.fillStyle = css(0xe8c078)
    trace(c, [{ x, y: 15.6 }, { x: x + 4, y: 19.6 }, { x, y: 23.6 }, { x: x - 4, y: 19.6 }])
    c.fill()
  }
  c.fillStyle = css(0xffc8a4, 0.7)
  c.fillRect(from, 10, to - from, 1.2)
  planking(c, from, to, 9.6, 24, { top: [0xe89c80, 0xb0504a, 0x702c3c], gap: 0x2a1024, shine: 0xc8d0ff }, 9)
  c.fillStyle = css(0xf0c880, 0.85)
  c.fillRect(from, 9.2, to - from, 1.4)
  scatter(from, to, 170, 60, 53, (x, seed, roll) => { if (roll > 0.5) puddle(c, x, 4.6 + hash(seed), 14 + roll * 20, 0xb8c0f0) })
}

/** 一朵卷云，浅浅浮在玉面上 */
function scroll(c: C, x: number, y: number, s: number, dir: number, color: number, alpha: number) {
  c.strokeStyle = css(color, alpha)
  c.beginPath()
  for (let k = 0; k <= 20; k++) {
    const [a, d] = [Math.PI * 0.5 + dir * k * 0.38, s * (1 - k * 0.042)]
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8)
  }
  c.stroke()
  c.beginPath()
  c.moveTo(x, y + s * 0.8)
  c.quadraticCurveTo(x - dir * s * 1.4, y + s * 0.9, x - dir * s * 2.4, y + s * 0.3)
  c.stroke()
}

/** 蜃楼：青玉台基，越往下越化进雾里 */
const jadeway: Paint = (c, from, to) => {
  c.fillStyle = down(c, 0, BELOW, [0, css(0xa890cc)], [0.5, css(0x6c4c98)], [1, css(0x2a1c58)])
  c.fillRect(from, 0, to - from, BELOW)
  for (let i = Math.floor(from / 96) - 1; i * 96 < to + 20; i++) {
    const x = i * 96
    ashlar(c, x + 1, 16, 94, 25, i * 13, [0xffffff, 0xd0daf0, 0x8490c8])
    for (const [dx, s, dir] of [[26, 7.4, 1], [66, 7.4, -1], [46, 5.4, 1]]) {
      c.lineWidth = 2
      scroll(c, x + dx + 0.8, 28.8, s, dir, 0xffffff, 0.75)
      c.lineWidth = 1.7
      scroll(c, x + dx, 28, s, dir, 0x6c80c4, 0.9)
    }
  }
  // 束腰的一圈仰莲
  c.fillStyle = css(0x5c60a4)
  c.fillRect(from, 41, to - from, 16)
  for (let i = Math.floor(from / 19) - 1; i * 19 < to + 19; i++) {
    const x = i * 19
    c.fillStyle = down(c, 42, 57, [0, css(0xf4f0ff)], [1, css(0x9c94d0)])
    c.beginPath()
    c.moveTo(x, 57)
    c.quadraticCurveTo(x + 0.6, 45, x + 9.5, 42.4)
    c.quadraticCurveTo(x + 18.4, 45, x + 19, 57)
    c.fill()
    c.strokeStyle = css(0x5c60a4, 0.9)
    c.lineWidth = 1.1
    c.stroke()
  }
  c.fillStyle = down(c, 34, 90, [0, css(0x6c4c98, 0)], [0.6, css(0x5a3c8c, 0.86)], [1, css(0x2a1c58, 1)])
  c.fillRect(from, 34, to - from, BELOW - 34)
  // 台基底下翻着的雾
  scatter(from, to, 58, 130, 7, (x, seed, roll) => {
    const [y, r] = [60 + hash(seed) * 34, 34 + roll * 40]
    c.save()
    c.translate(x, y)
    c.scale(1.7, 0.42)
    c.fillStyle = halo(c, 0, 0, r, [0, css(0xffe8f8, 0.42)], [0.5, css(0xe4c0f0, 0.2)], [1, css(0xe4c0f0, 0)])
    c.fillRect(-r, -r, r * 2, r * 2)
    c.restore()
  })
  scatter(from, to, 148, 60, 13, (x, seed, roll) => {
    c.lineWidth = 2.2
    scroll(c, x, 62 + hash(seed) * 22, 8 + roll * 6, roll > 0.5 ? 1 : -1, 0xfff4fc, 0.6)
  })
  c.fillStyle = down(c, 0, 13, [0, css(0xffffff)], [0.4, css(0xe4ecfa)], [1, css(0xb4c0e4)])
  c.fillRect(from, 0, to - from, 13)
  for (let i = Math.floor(from / 64) - 1; i * 64 < to + 64; i++) {
    const [x, next] = [i * 64 + hash(i * 2.7) * 18, (i + 1) * 64 + hash((i + 1) * 2.7) * 18]
    const k = hash(i * 5.7)
    trace(c, [{ x: x + 6, y: 0 }, { x: next + 6, y: 0 }, { x: next, y: 13 }, { x, y: 13 }])
    // 玉里头透着粉和青
    c.fillStyle = css([0xffd0e4, 0xc0ecff, 0xffe8c4][i % 3 < 0 ? (i % 3) + 3 : i % 3], 0.16 + k * 0.24)
    c.fill()
    c.strokeStyle = css(0x7c88c0, 0.7)
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(x + 6, 0.6)
    c.lineTo(x, 13)
    c.stroke()
  }
  c.fillStyle = css(0xffffff)
  c.fillRect(from, 0, to - from, 1.6)
  c.fillStyle = css(0xe8bc7c)
  c.fillRect(from, 12.4, to - from, 2.2)
  c.fillStyle = css(0xfff0c8, 0.9)
  c.fillRect(from, 12.4, to - from, 0.8)
}

const footings: Record<Footing, Paint> = { quay, pier, shoal, gallery, jade: jadeway }

/** 两种路接头的地方砌一个石墩，把缝盖住 */
function buttress(c: C, x: number) {
  c.fillStyle = css(0x141a30)
  c.fillRect(x - 25, 0, 50, BELOW)
  for (let i = 0; i < 4; i++) ashlar(c, x - 23, 14 + i * 22.5, 46, 21.6, x + i, [0xdce6f6, 0x8494b4, 0x424e78])
  c.fillStyle = down(c, 60, BELOW, [0, css(MURK, 0)], [1, css(MURK, 0.85)])
  c.fillRect(x - 25, 60, 50, BELOW - 60)
  c.fillStyle = down(c, 0, 13, [0, css(0xd8e4f4)], [1, css(0x8a9aba)])
  c.beginPath(); c.roundRect(x - 30, 0, 60, 13, 3); c.fill()
  c.strokeStyle = css(0x2a3658)
  c.lineWidth = 1.4
  c.stroke()
  c.fillStyle = css(0xffffff, 0.85)
  c.fillRect(x - 28, 0, 56, 1.6)
  c.strokeStyle = css(0x4c5c84, 0.9)
  c.lineWidth = 1.8
  c.beginPath()
  c.arc(x, 36, 8.6, 0, Math.PI * 2)
  c.moveTo(x - 5, 37)
  c.quadraticCurveTo(x - 2, 32, x, 36)
  c.quadraticCurveTo(x + 3, 40, x + 5, 35)
  c.stroke()
}

/** 一段路从哪里到哪里，踩的是什么 */
export interface Stretch {
  from: number
  to: number
  footing: Footing
}

/** 铺满整关的路 */
export function layQuay(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef, stretches: Stretch[]) {
  for (let x = -PANEL; x < stage.width + PANEL; x += PANEL) {
    layer.add(canvasImage(scene, `quay-${stage.id}-${x}`, PANEL, ABOVE + BELOW, 2.5, (c) => {
      c.translate(-x, ABOVE)
      stretches.forEach(({ from, to, footing }, i) => {
        // 首尾两段往外多铺一截，镜头推近时才不会露空
        const [left, right] = [i ? from : -PANEL * 2, i < stretches.length - 1 ? to : stage.width + PANEL * 2]
        if (right <= x || left >= x + PANEL) return
        c.save()
        c.beginPath()
        c.rect(Math.max(left, x), -ABOVE, Math.min(right, x + PANEL) - Math.max(left, x), ABOVE + BELOW)
        c.clip()
        // 左右多画一点再裁掉，跨过接缝的东西才完整
        footings[footing](c, Math.max(left, x) - 4, Math.min(right, x + PANEL) + 4)
        c.restore()
      })
      for (const { to } of stretches.slice(0, -1)) if (to > x - 40 && to < x + PANEL + 40) buttress(c, to)
    }).setPosition(x, -ABOVE))
  }
}

/** 平台两头挂灯的位置，从平台左上角算起 */
export const hangs = (w: number): [number, number][] => [[38, 34], [w - 38, 34]]

function lampBox(c: C, x: number, y: number, frame: number) {
  c.strokeStyle = css(0x1c1428)
  c.lineWidth = 1.8
  c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x, y); c.stroke()
  trace(c, [{ x: x - 7, y }, { x: x + 7, y }, { x: x + 9, y: y + 20 }, { x: x - 9, y: y + 20 }])
  c.fillStyle = down(c, y, y + 20, [0, css(0xffdc9c)], [0.6, css(0xfff6d4)], [1, css(0xffd088)])
  c.fill()
  c.stroke()
  c.fillStyle = css(frame)
  for (const top of [y - 3, y + 19]) { c.beginPath(); c.roundRect(x - 10, top, 20, 4.4, 1.4); c.fill(); c.stroke() }
}

const decks: Record<Footing, { lit: number; mid: number; dark: number; post: [number, number, number]; frame: number }> = {
  quay: { lit: 0xe4c4a8, mid: 0x9c7468, dark: 0x4c3444, post: [0xc49878, 0x74524c, 0x34233a], frame: 0x5c3a40 },
  pier: { lit: 0xe4c4a8, mid: 0xa07a66, dark: 0x4c3444, post: [0xc49878, 0x74524c, 0x34233a], frame: 0x5c3a40 },
  shoal: { lit: 0xd8beb4, mid: 0x86686c, dark: 0x3c2a40, post: [0xa88880, 0x604854, 0x2a1c34], frame: 0x3c4a5c },
  gallery: { lit: 0xffbc98, mid: 0xc04c48, dark: 0x641e34, post: [0xf49478, 0xb23c40, 0x5c1c34], frame: 0xa8343c },
  jade: { lit: 0xffffff, mid: 0xccd8f0, dark: 0x7c88c4, post: [0xffffff, 0xb8c4e8, 0x6c78b8], frame: 0xe0ae78 },
}

/** 能跳上去的台子：两根柱子托着一块板，板边亮、板下挂着灯，一眼看得出能站 */
export function deck(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, { x, y, w }: Platform, footing: Footing) {
  const pad = 34
  layer.add(canvasImage(scene, `deck-${x}-${y}-${w}`, w + pad * 2, -y + 50, 2.5, (c) => {
    c.translate(pad, 34)
    const foot = -y
    const tone = decks[footing]
    const roll = dice(x * 0.31)
    const wreck = footing === 'shoal'
    // 斜撑和柱子
    for (const [px, dir] of [[20, 1], [w - 20, -1]]) {
      c.strokeStyle = css(0x181024)
      c.lineWidth = 8
      c.beginPath()
      c.moveTo(px, foot * 0.62); c.lineTo(px + dir * 40, 18)
      c.stroke()
      c.strokeStyle = css(tone.post[1])
      c.lineWidth = 5
      c.stroke()
      c.save()
      if (wreck) { c.translate(px, foot); c.rotate(dir * 0.06); c.translate(-px, -foot) }
      pile(c, px, 16, 7.4, foot + 2, tone.post)
      c.restore()
      if (footing === 'gallery') {
        c.fillStyle = down(c, foot - 12, foot + 2, [0, css(0xf0f4ff)], [1, css(0x7c88b8)])
        c.beginPath(); c.roundRect(px - 13, foot - 11, 26, 13, 3); c.fill()
        c.strokeStyle = css(0x2a2850); c.lineWidth = 1.2; c.stroke()
        continue
      }
      c.strokeStyle = css(0xe0c49a)
      c.lineWidth = 2
      for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(px - 8.6, 32 + k * 3); c.lineTo(px + 8.6, 31 + k * 3); c.stroke() }
      slime(c, px - 9, foot - 9, 18, 9, px)
    }
    // 台板
    c.fillStyle = css(0x181024)
    c.beginPath(); c.roundRect(-10, -1.4, w + 20, 23.4, 3); c.fill()
    const count = Math.max(3, Math.round(w / 30))
    for (let i = 0; i < count; i++) {
      const [a, b] = [-8 + ((w + 16) * i) / count, -8 + ((w + 16) * (i + 1)) / count]
      const drop = wreck ? roll(-3, 5) : 0
      c.fillStyle = down(c, 7, 20 + drop, [0, css(tone.mid)], [1, css(tone.dark)])
      c.fillRect(a + 0.7, 8, b - a - 1.4, 12.4 + drop)
      c.fillStyle = css(roll() > 0.5 ? 0xffffff : 0x140c24, roll(0.04, 0.16))
      c.fillRect(a + 0.7, 8, b - a - 1.4, 12.4 + drop)
      c.fillStyle = css(footing === 'gallery' ? 0xe8c078 : 0xb8c4dc)
      c.fillRect((a + b) / 2 - 1, 13, 2.2, 2.2)
    }
    if (footing === 'gallery') for (let i = 0; i < (w - 16) / 20 - 1; i++) fret(c, 10 + i * 20, 23.4, 8, 0xe8a070)
    c.fillStyle = down(c, 0, 8.4, [0, css(tone.lit)], [1, css(tone.mid)])
    c.beginPath(); c.roundRect(-9, 0, w + 18, 8.4, 2); c.fill()
    c.fillStyle = css(0x181024, 0.6)
    for (let i = 1; i < w / 17; i++) c.fillRect(-9 + i * 17, 1.6, 1.3, 6.6)
    c.fillStyle = css(0xffffff, 0.95)
    c.fillRect(-7, 0, w + 14, 1.9)
    if (footing !== 'gallery') { slime(c, -8, 8, 30 + roll(0, 20), 12, x); slime(c, w - 34, 8, 40, 14, x + 5) }
    for (const [lx, ly] of hangs(w)) lampBox(c, lx, ly, tone.frame)
    if (wreck) cable(c, 56, 21, w - 112, 9)
  }).setPosition(x - pad, y - 34))
}
