import type Phaser from 'phaser'
import { makePart } from '../art'
import type { Prop } from './kit'
import { canvasImage, css, down, type C } from './paint'

/** 左右两头渐渐隐去 */
export function feather(c: C, width: number, height: number, left: number, right: number) {
  c.globalCompositeOperation = 'destination-out'
  for (const [from, to] of [[left, 0], [width - right, width]]) {
    if (from === to) continue
    const g = c.createLinearGradient(from, 0, to, 0)
    g.addColorStop(0, css(0, 0))
    g.addColorStop(1, css(0, 1))
    c.fillStyle = g
    c.fillRect(Math.min(from, to), 0, Math.abs(to - from), height)
  }
  c.globalCompositeOperation = 'source-over'
}

const TALL = 320

/** 雾里的一排剪影，朝着天光的一边有道亮边。list 里的位置按画面的格子算，底边是地平线 */
export function shadowRow(scene: Phaser.Scene, key: string, width: number, list: Prop[], tone: { top: number; foot: number; edge: number }, fade: number) {
  return canvasImage(scene, key, width, TALL, 1.6, (c) => {
    c.imageSmoothingQuality = 'high'
    const stamp = (dx: number) => {
      for (const [name, x, scale, flip] of list) {
        const part = makePart(scene, name)
        c.save()
        c.translate(x + dx, TALL - 4)
        c.scale(flip ? -scale : scale, scale)
        c.drawImage(part.texture.getSourceImage() as HTMLCanvasElement, -part.displayOriginX * part.scaleX, -part.displayOriginY * part.scaleY, part.displayWidth, part.displayHeight)
        c.restore()
        part.destroy()
      }
    }
    const dye = (fill: string | CanvasGradient) => {
      c.globalCompositeOperation = 'source-atop'
      c.fillStyle = fill
      c.fillRect(0, 0, width, TALL)
      c.globalCompositeOperation = 'source-over'
    }
    // 先画亮边，再错开一点盖上影子
    stamp(1.6)
    dye(css(tone.edge))
    const edge = document.createElement('canvas')
    edge.width = c.canvas.width
    edge.height = c.canvas.height
    edge.getContext('2d')!.drawImage(c.canvas, 0, 0)
    c.clearRect(0, 0, width, TALL)
    stamp(0)
    dye(down(c, 40, TALL - 4, [0.2, css(tone.top)], [1, css(tone.foot)]))
    c.globalCompositeOperation = 'destination-over'
    c.drawImage(edge, 0, 0, width, TALL)
    feather(c, width, TALL, fade, fade)
  })
}
