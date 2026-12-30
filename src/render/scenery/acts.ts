import type Phaser from 'phaser'
import { VIEW_W, type Easel, type Prop } from './kit'
import { canvasImage, css, down, hash } from './paint'
import { feather, shadowRow } from './rows'

/** 一关分几段路，每段各有各的布景。这里是几关共用的画法：雾里的剪影、飘着的东西、贴地的雾 */

/** 远景里一个单位是画面的一格，关卡里的一个单位在画面上是 1.25 格 */
export const ZOOM = 1.25

/** 空中飘着的东西：孢子浮着，火星往上窜，落叶和草絮往下飘，水泡晃晃悠悠往上冒 */
export interface Motes {
  kind: 'float' | 'rise' | 'fall' | 'bubble'
  colors: number[]
  count: number
}

export interface Act {
  id: string
  /** 这一段的布景从哪里到哪里 */
  from: number
  to: number
  /** 雾里的剪影：位置从这一段的左边算起，按远景的格子 */
  far: { list: Prop[]; top: number; foot: number; edge: number }
  mist: number
  motes: Motes[]
}

/** 中景：雾里一排剪影，朝着天光的一边有道亮边。比远山走得快，比布景走得慢 */
export function silhouettes({ scene, shelf }: Easel, key: string, acts: Act[]) {
  const factor = 0.62
  const { layer } = shelf(factor)
  const place = (x: number) => (x * ZOOM - VIEW_W / 2) * factor + VIEW_W / 2
  for (const { id, from, to, far } of acts) {
    // 一段比一段叠进去一点，隐去的地方正好接上
    const over = 130
    const [left, right] = [place(from) - over, place(to) + over]
    const list = far.list.map(([name, x, scale, flip]): Prop => [name, x + over * 0.4, scale, flip])
    layer.add(shadowRow(scene, `${key}-row-${id}`, right - left, list, far, over * 1.4).setPosition(left, 116))
  }
}

/** 空中飘着的孢子、火星、落叶。只画镜头里看得见的 */
export function drift({ scene, near }: Easel, acts: Act[]) {
  const g = scene.add.graphics()
  near(1).layer.add(g)
  const spark = (x: number, y: number, r: number, color: number, glow: number) => {
    g.fillStyle(color, 0.12 * glow).fillCircle(x, y, r * 4.6)
    g.fillStyle(color, 0.24 * glow).fillCircle(x, y, r * 2.4)
    g.fillStyle(0xffffff, 0.85 * glow).fillCircle(x, y, r)
  }
  const petal = (x: number, y: number, size: number, turn: number, color: number, alpha: number) => {
    const [cx, cy] = [Math.cos(turn) * size, Math.sin(turn) * size * 0.8]
    g.fillStyle(color, alpha).fillTriangle(x - cx, y - cy, x + cy * 0.5, y - cx * 0.5, x + cx, y + cy).fillTriangle(x - cx, y - cy, x - cy * 0.5, y + cx * 0.5, x + cx, y + cy)
  }
  const bubble = (x: number, y: number, r: number, color: number, alpha: number) => {
    g.fillStyle(color, 0.14 * alpha).fillCircle(x, y, r)
    g.lineStyle(1.1, color, 0.7 * alpha).strokeCircle(x, y, r)
    g.fillStyle(0xffffff, 0.9 * alpha).fillCircle(x + r * 0.36, y - r * 0.4, r * 0.2)
  }
  return (time: number, cameraX: number) => {
    g.clear()
    acts.forEach(({ from, to, motes }, a) => {
      const [left, wide] = [from * ZOOM, (to - from) * ZOOM]
      if (left > cameraX + VIEW_W + 60 || left + wide < cameraX - 60) return
      motes.forEach(({ kind, colors, count }, m) => {
        for (let n = 0; n < count; n++) {
          const seed = n + a * 100 + m * 50
          const home = left + hash(seed * 2.3) * wide
          if (home < cameraX - 140 || home > cameraX + VIEW_W + 140) continue
          const color = colors[n % colors.length]
          const size = 0.9 + hash(seed * 7.7) * 0.9
          if (kind === 'float') {
            const x = home + Math.sin(time * 0.006 + n * 2.1) * 34 + Math.sin(time * 0.0023 + n) * 26
            spark(x, 150 + hash(seed * 4.9) * 262 + Math.sin(time * 0.011 + n * 1.3) * 16, size, color, (0.5 + 0.5 * Math.sin(time * 0.03 + n * 1.9)) * 0.75)
            continue
          }
          // 一趟走完淡出，换个起点再来
          const phase = (time * (0.0016 + hash(seed) * 0.0012) + hash(seed * 3.3)) % 1
          const fade = Math.sin(phase * Math.PI)
          if (kind === 'bubble') bubble(home + Math.sin(phase * 13 + n) * 12, 436 - phase * 330, 2.4 + size * 3.4, color, fade)
          else if (kind === 'rise') spark(home + Math.sin(phase * 9 + n) * 16 + phase * 30, 424 - phase * 250, size * (1.1 - phase * 0.6), color, fade * 0.85)
          else petal(home + Math.sin(phase * 8 + n) * 26 - phase * 90, 110 + phase * 310, 2.6 + size * 1.5, time * 0.03 + n * 1.7 + Math.sin(phase * 11), color, fade * 0.85)
        }
      })
    })
  }
}

/** 贴地的一层薄雾，把布景往后推，前面的角色才分明 */
export function groundMist(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, key: string, acts: Act[]) {
  for (const { id, from, to, mist } of acts) {
    const over = 110
    const wide = to - from + over * 2
    layer.add(canvasImage(scene, `${key}-mist-${id}`, wide, 150, 0.3, (c) => {
      c.fillStyle = down(c, 0, 150, [0, css(mist, 0)], [0.55, css(mist, 0.13)], [1, css(mist, 0.4)])
      c.fillRect(0, 0, wide, 150)
      feather(c, wide, 150, over * 2, over * 2)
    }).setPosition(from - over, -146))
  }
}
