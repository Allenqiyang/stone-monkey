import { css, dice, down, halo, trace, type C } from './paint'

/** 半沉在江里的旧镇，画在远景里：黛瓦白墙，水淹到窗下，倒影碎在江面上 */

export interface TownTone {
  wall: number
  shade: number
  roof: number
  lit: number
}

/** 一面瓦顶，y 是檐口，half 是檐口的半宽 */
function roof(c: C, x: number, y: number, half: number, high: number, tone: TownTone) {
  const top = half * 0.6
  const shape = () => {
    c.beginPath()
    c.moveTo(x - half * 1.2, y - 3)
    c.quadraticCurveTo(x - half * 0.84, y - high * 0.16, x - top, y - high)
    c.lineTo(x + top, y - high)
    c.quadraticCurveTo(x + half * 0.84, y - high * 0.16, x + half * 1.2, y - 3)
    c.quadraticCurveTo(x, y + high * 0.2, x - half * 1.2, y - 3)
    c.closePath()
  }
  shape()
  c.fillStyle = down(c, y - high, y, [0, css(tone.lit)], [0.22, css(tone.roof)], [1, css(tone.roof)])
  c.fill()
  c.save()
  c.clip()
  const ribs = Math.max(5, Math.round(half / 5))
  for (let i = 0; i <= ribs; i++) {
    const u = (i / ribs) * 2 - 1
    c.strokeStyle = css(tone.lit, u > 0 ? 0.42 : 0.18)
    c.lineWidth = 0.9
    c.beginPath()
    c.moveTo(x + u * top, y - high)
    c.quadraticCurveTo(x + u * half * 0.78, y - high * 0.2, x + u * half * 1.14, y + 2)
    c.stroke()
  }
  c.fillStyle = css(0x0c1430, 0.2)
  c.fillRect(x - half * 1.3, y - high, half * 0.9, high * 1.3)
  c.restore()
  // 屋脊，两头翘起一点
  c.fillStyle = css(tone.roof)
  trace(c, [{ x: x - top - 5, y: y - high - 5 }, { x: x - top, y: y - high - 1.6 }, { x: x + top, y: y - high - 1.6 }, { x: x + top + 5, y: y - high - 5 }, { x: x + top + 2, y: y - high + 2 }, { x: x - top - 2, y: y - high + 2 }])
  c.fill()
  c.strokeStyle = css(tone.lit, 0.8)
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(x - top, y - high - 1.6)
  c.lineTo(x + top, y - high - 1.6)
  c.stroke()
}

/** 灯火和房子分两遍画：房子要跟着天色染，灯火一直是暖的 */
export type Pass = 'body' | 'lamps'

function pane(c: C, x: number, y: number, w: number, h: number, pass: Pass, on: boolean) {
  if (pass === 'body') {
    c.fillStyle = css(on ? 0x9a7a62 : 0x31425e)
    c.fillRect(x - w / 2, y, w, h)
    return
  }
  if (!on) return
  c.fillStyle = halo(c, x, y + h / 2, h * 1.9, [0, css(0xffb45c, 0.5)], [0.4, css(0xffa050, 0.2)], [1, css(0xffa050, 0)])
  c.fillRect(x - h * 2, y - h * 1.5, h * 4, h * 4)
  c.fillStyle = down(c, y, y + h, [0, css(0xffd890)], [1, css(0xfff2c0)])
  c.fillRect(x - w / 2, y, w, h)
  c.fillStyle = css(0x7c4a34, 0.75)
  c.fillRect(x - 0.6, y, 1.2, h)
  c.fillRect(x - w / 2, y + h * 0.45, w, 1.1)
}

/** 一户人家。roll 决定长相，foot 是水面 */
function house(c: C, x: number, foot: number, size: number, tone: TownTone, seed: number, pass: Pass) {
  const roll = dice(seed)
  const kind = roll()
  const floors = kind > 0.74 ? 3 : kind > 0.34 ? 2 : 1
  const tilt = floors === 1 ? roll(-0.07, 0.07) : 0
  const gabled = floors < 3 && roll() > 0.5
  c.save()
  c.translate(x, foot)
  c.rotate(tilt)
  let y = 8
  for (let i = 0; i < floors; i++) {
    const half = size * (0.5 - i * 0.075)
    const high = size * (i === 0 ? roll(0.3, 0.46) : 0.34)
    if (pass === 'body') {
      c.fillStyle = down(c, y - high, y, [0, css(tone.shade)], [0.24, css(tone.wall)], [1, css(tone.shade)])
      c.fillRect(-half, y - high, half * 2, high)
      c.fillStyle = css(tone.lit, 0.5)
      c.fillRect(half - 1.6, y - high, 1.6, high)
      // 山墙一级级高出屋面
      if (gabled && i === floors - 1) {
        for (const dir of [-1, 1]) {
          for (let k = 0; k < 3; k++) {
            const [w, up] = [size * 0.12, size * (0.2 - k * 0.07)]
            const left = dir * (half + k * w) - (dir < 0 ? w : 0)
            c.fillStyle = css(k % 2 ? tone.wall : tone.lit, k % 2 ? 1 : 0.85)
            c.fillRect(left, y - high - up, w, high + up)
            c.fillStyle = css(tone.roof)
            c.fillRect(left - 1.6, y - high - up - 3, w + 3.2, 4)
          }
        }
      }
    }
    const panes = Math.max(1, Math.round((half * 2) / 26))
    for (let k = 0; k < panes; k++) pane(c, -half + ((k + 0.5) * half * 2) / panes, y - high * 0.72, size * 0.1, high * 0.44, pass, roll() > 0.46)
    y -= high
    if (pass === 'body') roof(c, 0, y + 2, half * (gabled && i === floors - 1 ? 0.94 : 1.06), size * (i === floors - 1 ? 0.27 : 0.13), tone)
    y -= i === floors - 1 ? 0 : size * 0.1
  }
  c.restore()
}

/** 淹得只剩屋顶的，歪在水里 */
function drowned(c: C, x: number, foot: number, size: number, tone: TownTone, seed: number) {
  const roll = dice(seed)
  c.save()
  c.translate(x, foot + size * 0.06)
  c.rotate(roll(-0.13, 0.13))
  roof(c, 0, 0, size * 0.56, size * 0.3, tone)
  c.restore()
}

/** 三孔的石拱桥 */
function bridge(c: C, x: number, foot: number, size: number, tone: TownTone) {
  const half = size * 1.05
  c.beginPath()
  c.moveTo(x - half, foot + 8)
  c.quadraticCurveTo(x - half * 0.5, foot - size * 0.4, x, foot - size * 0.42)
  c.quadraticCurveTo(x + half * 0.5, foot - size * 0.4, x + half, foot + 8)
  for (const [u, r] of [[0.52, 0.15], [0, 0.22], [-0.52, 0.15]]) {
    c.lineTo(x + half * u + size * r, foot + 8)
    c.ellipse(x + half * u, foot + 2, size * r, size * r * 1.25, 0, 0, Math.PI, true)
    c.lineTo(x + half * u - size * r, foot + 8)
  }
  c.closePath()
  c.fillStyle = down(c, foot - size * 0.4, foot, [0, css(tone.lit)], [0.3, css(tone.wall)], [1, css(tone.shade)])
  c.fill()
  c.strokeStyle = css(tone.lit, 0.9)
  c.lineWidth = 1.4
  c.beginPath()
  c.moveTo(x - half, foot + 4)
  c.quadraticCurveTo(x - half * 0.5, foot - size * 0.45, x, foot - size * 0.47)
  c.quadraticCurveTo(x + half * 0.5, foot - size * 0.45, x + half, foot + 4)
  c.stroke()
  for (let i = -4; i <= 4; i++) {
    const u = i / 5
    c.fillStyle = css(tone.lit, 0.85)
    c.fillRect(x + half * u - 1, foot - size * 0.46 * (1 - u * u) - 5, 2, 7)
  }
}

export interface Town {
  seed: number
  count: number
  size: [number, number]
  /** 水面的高度 */
  line: number
  tone: TownTone
}

/** 一整排临水的人家，左右两头接得上 */
export function town(c: C, width: number, { seed, count, size, line, tone }: Town, pass: Pass) {
  const roll = dice(seed)
  const list = Array.from({ length: count }, (_, i) => ({ x: ((i + roll(0.2, 0.8)) * width) / count, size: roll(...size), kind: roll(), seed: seed * 100 + i }))
  list.sort((a, b) => b.size - a.size)
  for (const q of list) {
    for (const shift of [-width, 0, width]) {
      const x = q.x + shift
      if (x + q.size * 1.3 < 0 || x - q.size * 1.3 > width) continue
      if (q.kind > 0.88) { if (pass === 'body') bridge(c, x, line, q.size, tone) } else if (q.kind > 0.7) { if (pass === 'body') drowned(c, x, line, q.size, tone, q.seed) } else house(c, x, line, q.size, tone, q.seed, pass)
    }
  }
}

/** 江水漫到这条线。水里映着上面画好的东西，越往下越淡、越碎。water 是近处、远处和波光的颜色，不写就只要倒影 */
export function flood(c: C, width: number, line: number, depth: number, water: [near: number, far: number, shine: number] | null, seed: number) {
  const { canvas } = c
  const k = canvas.width / width
  const copy = document.createElement('canvas')
  copy.width = canvas.width
  copy.height = Math.ceil(line * k)
  copy.getContext('2d')!.drawImage(canvas, 0, 0)
  c.clearRect(0, line, width, 600)
  if (water) {
    c.fillStyle = down(c, line, line + depth, [0, css(water[0])], [1, css(water[1])])
    c.fillRect(0, line, width, 600)
  }
  c.save()
  for (let y = 0; y < depth; y += 1) {
    const from = (line - 1 - y * 1.5) * k
    if (from < 0) break
    c.globalAlpha = 0.5 * (1 - y / depth) ** 1.4
    c.drawImage(copy, 0, from, copy.width, 1, Math.sin(y * 0.9 + seed) * (0.6 + y * 0.09), line + y, width, 1.2)
  }
  c.restore()
  if (!water) return
  const roll = dice(seed)
  for (let i = 0; i < width / 9; i++) {
    const [x, y] = [roll(0, width), line + roll(0.04, 1) ** 1.3 * depth]
    const w = roll(10, 34) * (0.6 + (y - line) / depth)
    c.fillStyle = css(water[2], roll(0.12, 0.42))
    c.beginPath()
    c.ellipse(x, y, w, 0.7 + ((y - line) / depth) * 0.7, 0, 0, Math.PI * 2)
    c.fill()
  }
}
