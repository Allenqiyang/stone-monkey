import type Phaser from 'phaser'

export type G = Phaser.GameObjects.Graphics
export interface V {
  x: number
  y: number
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t))
export const easeOut = (t: number) => 1 - (1 - t) ** 3
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** 沿最短方向插值角度 */
export function lerpAngle(a: number, b: number, t: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  return a + d * t
}

/** 角色局部坐标（面朝右，脚底为原点）到世界坐标，支持翻跟头（spin）和转身（turn） */
export function transform(x: number, y: number, facing: number, spin: number, turn: number, pivotY: number) {
  const c = Math.cos(spin)
  const s = Math.sin(spin)
  const tc = Math.cos(turn)
  // 转身时让棍尖上下错开一点，轨迹看起来是绕身的椭圆
  const ts = Math.sin(turn) * 0.2
  return (lx: number, ly: number): V => {
    const dx = lx * tc
    const dy = ly - pivotY + lx * ts
    return { x: x + facing * (dx * c - dy * s), y: y + pivotY + dx * s + dy * c }
  }
}

/** 两端圆头的粗线段，用来画四肢 */
export function limb(g: G, a: V, b: V, width: number, color: number, alpha = 1) {
  g.lineStyle(width, color, alpha)
  g.lineBetween(a.x, a.y, b.x, b.y)
  g.fillStyle(color, alpha)
  g.fillCircle(a.x, a.y, width / 2)
  g.fillCircle(b.x, b.y, width / 2)
}

export function dot(g: G, p: V, r: number, color: number, alpha = 1) {
  g.fillStyle(color, alpha)
  g.fillCircle(p.x, p.y, r)
}

export function poly(g: G, points: V[], color: number, alpha = 1) {
  g.fillStyle(color, alpha)
  g.beginPath()
  g.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y)
  g.closePath()
  g.fillPath()
}

/** 两段骨骼的反向动力学，返回肘部或膝盖位置 */
export function joint(a: V, b: V, l1: number, l2: number, bend: number): V {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const d = Math.max(0.001, Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01))
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend
  const ux = dx / d
  const uy = dy / d
  return { x: a.x + ux * along - uy * off, y: a.y + uy * along + ux * off }
}
