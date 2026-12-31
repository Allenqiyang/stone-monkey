import type Phaser from 'phaser'
import { makePart } from '../art'
import { lerp, type G } from '../draw'
import { drape, dyes, streamer, type Dye } from './cloth'
import { VIEW_W, type Prop } from './kit'
import { ZOOM } from './acts'
import { canvasImage, css, down, halo, hash } from './paint'

/** 纸鸢岭布景里会动的东西：风车、纸风车、草和竹子、布幡、晒着的素绸和素鸢、飞瀑。全都看风往哪边吹 */

/** 每样东西能被吹弯多少，越软的越弯 */
const gives: Record<string, number> = { foxtail: 0.42, meadowFlowers: 0.16, bambooTall: 0.062, bambooPair: 0.066, azalea: 0.05, windPine: 0.035, cliffPine: 0.024, kiteTree: 0.018 }
/** 草靶子上插的五只风车：位置和大小 */
const pins: [dx: number, dy: number, k: number][] = [[-15, -132, 0.94], [14, -128, 1.02], [-1, -112, 1.08], [-17, -96, 0.9], [16, -92, 0.96]]

interface Spinner { image: Phaser.GameObjects.Image; gear: number }
interface Swayer { image: Phaser.GameObjects.Image; give: number; seed: number }
/** 晒在绳上的：素绸，或者一只素鸢 */
interface Line { from: number; to: number; y: number; silks: { u: number; w: number; h: number; dye: Dye }[]; kites: { u: number; image: Phaser.GameObjects.Image; drop: number }[] }
interface Pole { x: number; y: number; long: number; tall: number; dye: Dye; tail: number; step: number }

export class RidgeLife {
  private g: G
  private spinners: Spinner[] = []
  private swayers: Swayer[] = []
  private lines: Line[] = []
  private poles: Pole[] = []
  private falls: { x: number; w: number; top: number; bottom: number }[] = []
  private walls: { crate: Phaser.GameObjects.Container; from: number; to: number }[] = []
  private last = 0

  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Container) {
    this.g = scene.add.graphics()
  }

  /** 布和绳画在哪一层。先摆完后面的布景再叫它 */
  mount() {
    this.layer.add(this.g)
  }

  /** 布景摆好以后登记进来，该转的转、该摆的摆 */
  adopt(props: Prop[], images: Phaser.GameObjects.Image[], crate: Phaser.GameObjects.Container) {
    props.forEach(([key, x, scale], i) => {
      const give = gives[key]
      if (give) this.swayers.push({ image: images[i], give, seed: x * 0.017 })
      if (key === 'windTower') this.wheel(crate, 'windWheel', x, 5 - 176 * scale, scale, 1)
      if (key === 'pinStake') for (const [dx, dy, k] of pins) this.wheel(crate, 'pinwheel', x + dx * scale, 5 + dy * scale, k * scale, 3.4 + hash(x + dx) * 1.6)
      // 五色布幡：蓝白红绿黄，从上往下
      if (key === 'bannerPole') [dyes.blue, dyes.white, dyes.red, dyes.green, dyes.yellow].forEach((dye, n) => this.poles.push({ x, y: 5 + (-240 + n * 33) * scale, long: 74, tall: 27, dye, tail: 0.86, step: n * 0.5 }))
      if (key === 'altarPole') this.poles.push({ x: x + 44 * scale, y: 5 - 214 * scale, long: 150, tall: 26, dye: x % 2 ? dyes.faded : dyes.dusk, tail: 0.7, step: 0 })
    })
  }

  private wheel(crate: Phaser.GameObjects.Container, key: string, x: number, y: number, scale: number, gear: number) {
    const image = makePart(this.scene, key)
    image.setPosition(x, y).setScale(image.scaleX * scale, image.scaleY * scale).setRotation(hash(x) * 6)
    crate.add(image)
    this.spinners.push({ image, gear })
  }

  /** 这一箱布景只在镜头正中落在 from 到 to 之间时才露面 */
  wall(crate: Phaser.GameObjects.Container, from: number, to: number) {
    this.walls.push({ crate, from, to })
  }

  /** 两根高竿之间拉一道绳，晒着素绸和素鸢 */
  washing(from: number, to: number, y: number, silks: [u: number, w: number, h: number, dye: Dye][], kites: [u: number, scale: number, oct: boolean][] = []) {
    this.lines.push({
      from, to, y,
      silks: silks.map(([u, w, h, dye]) => ({ u, w, h, dye })),
      kites: kites.map(([u, scale, oct]) => {
        const image = makePart(this.scene, oct ? 'plainKiteOct' : 'plainKiteSquare')
        image.setScale(image.scaleX * scale, image.scaleY * scale)
        this.layer.add(image)
        return { u, image, drop: 34 * scale }
      }),
    })
  }

  /** 崖上落下来的一道飞瀑 */
  fall(x: number, w: number, top: number, bottom: number) {
    this.layer.add(canvasImage(this.scene, `ridge-fall-${x}`, w * 2, bottom - top + 60, 1.5, (c) => {
      const h = bottom - top
      c.fillStyle = down(c, 0, h + 50, [0, css(0xe4f8ff, 0.96)], [0.5, css(0xb8e4f8, 0.9)], [0.86, css(0xe4f8ff, 0.7)], [1, css(0xffffff, 0)])
      c.beginPath()
      c.moveTo(w * 0.62, 0)
      c.bezierCurveTo(w * 0.56, h * 0.3, w * 0.5, h * 0.7, w * 0.4, h + 50)
      c.lineTo(w * 1.6, h + 50)
      c.bezierCurveTo(w * 1.5, h * 0.7, w * 1.44, h * 0.3, w * 1.38, 0)
      c.fill()
      for (let i = 0; i < 16; i++) {
        const u = w * (0.62 + hash(i * 3.1) * 0.76)
        c.strokeStyle = css(i % 3 ? 0xffffff : 0x7cc4e8, 0.5)
        c.lineWidth = 1.4 + hash(i) * 3
        c.beginPath()
        c.moveTo(u, hash(i * 7) * h * 0.4)
        c.lineTo(u + (u - w) * 0.22, h * (0.5 + hash(i * 5) * 0.5))
        c.stroke()
      }
      c.fillStyle = halo(c, w, h + 10, w, [0, css(0xffffff, 0.9)], [0.6, css(0xffffff, 0.4)], [1, css(0xffffff, 0)])
      c.fillRect(0, h - w, w * 2, w * 2)
    }).setPosition(x - w, top))
    this.falls.push({ x, w, top, bottom })
  }

  /** 只画镜头里看得见的 */
  draw(time: number, cameraX: number, wind: number) {
    const [left, right] = [cameraX / ZOOM - 160, (cameraX + VIEW_W) / ZOOM + 160]
    const seen = (x: number) => x > left && x < right
    const middle = (left + right) / 2
    for (const { crate, from, to } of this.walls) crate.setVisible(middle >= from && middle < to)
    const passed = Math.min(6, Math.max(0, time - this.last))
    this.last = time
    for (const { image, gear } of this.spinners) if (seen(image.x)) image.rotation += wind * 0.052 * gear * passed
    for (const { image, give, seed } of this.swayers) {
      if (!seen(image.x)) continue
      const flutter = Math.sin(time * (0.03 + Math.abs(wind) * 0.06) + seed) * (0.24 + Math.abs(wind) * 0.24)
      image.setRotation(lerp(image.rotation, (wind + flutter) * give, 0.2))
    }
    const { g } = this
    g.clear()
    for (const { x, w, top, bottom } of this.falls) if (seen(x)) this.pour(g, time, x, w, top, bottom, wind)
    for (const { x, y, long, tall, dye, tail, step } of this.poles) if (seen(x)) streamer(g, x + Math.sign(wind || 1) * 3, y, long, tall, dye, time, wind, x * 0.01 + step, tail)
    for (const line of this.lines) {
      if (line.to < left || line.from > right) continue
      const at = (u: number) => ({ x: lerp(line.from, line.to, u), y: line.y + Math.sin(u * Math.PI) * 15 + Math.sin(time * 0.05 + u * 4) * Math.abs(wind) * 2 })
      for (const [width, color] of [[3, 0x7c6048], [1.5, 0xf0d8a8]] as const) {
        g.lineStyle(width, color, 1)
        for (let i = 0; i < 12; i++) { const [a, b] = [at(i / 12), at((i + 1) / 12)]; g.lineBetween(a.x, a.y, b.x, b.y) }
      }
      line.silks.forEach(({ u, w, h, dye }, i) => {
        const p = at(u)
        drape(g, p.x - w / 2, p.y - 1, w, h, dye, time, wind, i * 1.7 + line.from * 0.01)
        for (const dx of [-w / 2 + 5, w / 2 - 5]) g.fillStyle(0xe8674a, 1).fillRect(p.x + dx - 1.6, p.y - 4, 3.2, 8)
      })
      line.kites.forEach(({ u, image, drop }, i) => {
        const p = at(u)
        const a = -wind * 0.72 + Math.sin(time * (0.045 + Math.abs(wind) * 0.08) + i * 1.9 + line.from) * (0.07 + Math.abs(wind) * 0.12)
        const [x, y] = [p.x - Math.sin(a) * drop, p.y + Math.cos(a) * drop]
        g.lineStyle(1.3, 0x7c6048, 1).lineBetween(p.x, p.y, x, y)
        image.setPosition(x, y).setRotation(a)
      })
    }
  }

  /** 水往下走的亮线，和脚下翻起来的水雾 */
  private pour(g: G, time: number, x: number, w: number, top: number, bottom: number, wind: number) {
    for (let i = 0; i < 18; i++) {
      const [u, t] = [hash(i * 3.7) - 0.5, (time * (0.011 + hash(i) * 0.007) + hash(i * 1.9)) % 1]
      const [y, len] = [lerp(top, bottom, t * t * 0.5 + t * 0.5), 18 + t * 52]
      g.lineStyle(1.6 + hash(i * 5) * 2, 0xffffff, 0.75 * (1 - Math.abs(t - 0.5) * 1.2)).lineBetween(x + u * w * (0.7 + t * 0.4), y, x + u * w * (0.72 + t * 0.44), Math.min(bottom, y + len))
    }
    for (let i = 0; i < 12; i++) {
      const t = (time * 0.006 + hash(i * 2.3)) % 1
      g.fillStyle(0xffffff, 0.3 * (1 - t)).fillEllipse(x + (hash(i * 7.1) - 0.5) * w * 1.7 + wind * t * 70, bottom + 6 - t * 44, 40 + t * 66, 16 + t * 24)
    }
  }
}
