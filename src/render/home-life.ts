import type Phaser from 'phaser'
import type { World } from '../core/world'
import { clamp01, lerp, type G } from './draw'
import { canvasImage, css, halo } from './scenery/paint'
import { POND } from './scenery/meadow'

/** 洞口的水帘：和瀑布用同一张水纹，一条条竖着排，人站到跟前就往两边分开 */
export class Curtain {
  private strips: { sheet: Phaser.GameObjects.TileSprite; u: number }[] = []
  private foam: G

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, private x: number) {
    const count = 11
    for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) * 2 - 1
      const top = this.lip(u)
      const sheet = scene.add.tileSprite(x, top, 14, -top + 2, 'home-water').setOrigin(0.5, 0).setTileScale(0.7, 0.8).setAlpha(0.82)
      sheet.tilePositionX = i * 19
      layer.add(sheet)
      this.strips.push({ sheet, u })
    }
    this.foam = scene.add.graphics()
    layer.add(this.foam)
  }

  /** 水从洞沿的哪个高度落下来 */
  private lip(u: number) {
    return -146 + u * u * 50
  }

  draw(time: number, playerX: number) {
    const part = clamp01(1 - (Math.abs(playerX - this.x) - 30) / 90)
    for (const { sheet, u } of this.strips) {
      sheet.setX(this.x + u * 56 + Math.sign(u) * part * (1 - Math.abs(u)) * 42)
      sheet.tilePositionY = -time * (4.6 + Math.abs(Math.sin(u * 9)) * 1.6)
    }
    const g = this.foam
    g.clear()
    for (let i = 0; i < 9; i++) {
      const puff = Math.sin(time * 0.07 + i * 2.1)
      g.fillStyle(0xf4fcff, 0.42).fillEllipse(this.x + (i - 4) * 17, 1 - Math.abs(puff) * 4, 32 + puff * 8, 12)
    }
  }
}

const SWING = { x: 398, top: -146, rope: 112 }
const CHIMNEY = { x: 1363, y: -266 }
/** 一直亮着的几处光：位置、大小、颜色、闪得多快 */
const lights: [x: number, y: number, r: number, color: number, pace: number, base: number][] = [
  [960, -124, 170, 0xffc04a, 0.03, 0.15], [1364, -26, 104, 0xff9a48, 0.19, 0.4], [762, -40, 70, 0xffc06a, 0.05, 0.24],
]
const koi: [color: number, spot: number, depth: number, pace: number, phase: number][] = [
  [0xff8a4c, 0xffffff, 26, 0.0105, 0], [0xffffff, 0xff6a4a, 40, 0.0082, 2.2], [0xffc24a, 0xffe9b0, 33, 0.0122, 4.1], [0xf2583e, 0xffd0b0, 50, 0.007, 5.3],
]
const butterflies: [x: number, y: number, color: number][] = [[408, -58, 0xffffff], [600, -70, 0xffe07a], [1118, -62, 0xa9c4ff], [1516, -50, 0xffffff], [1800, -74, 0xffb8d0], [2230, -66, 0xffffff], [2700, -60, 0xffe07a]]

/** 主页里的小动静：炊烟、炉火、秋千、锦鲤、蝴蝶，还有随风摇的桃花 */
export class HomeLife {
  crowns: Phaser.GameObjects.Image[] = []
  /** 要夹在树干和树冠中间，由外面决定放在哪一层 */
  readonly swing: G
  private smoke: Phaser.GameObjects.Image[] = []
  private glows: Phaser.GameObjects.Image[] = []
  private g: G
  /** 秋千荡开的角度和角速度。从旁边跑过会带起来 */
  private angle = 0.05
  private spin = 0

  constructor(private scene: Phaser.Scene, private world: World) {
    this.swing = scene.add.graphics()
    this.g = scene.add.graphics()
  }

  /** 陈设都摆好之后，再把烟、光和活物放上去 */
  settle(layer: Phaser.GameObjects.Container) {
    const soft = (key: string) => canvasImage(this.scene, key, 128, 128, 1, (c) => {
      c.fillStyle = halo(c, 64, 64, 64, [0, css(0xffffff, 0.9)], [0.45, css(0xffffff, 0.36)], [1, css(0xffffff, 0)])
      c.fillRect(0, 0, 128, 128)
    }).setOrigin(0.5)
    this.smoke = Array.from({ length: 9 }, () => soft('home-soft').setTint(0xf0eaf0))
    this.glows = lights.map(([x, y, , color]) => soft('home-soft').setPosition(x, y).setTint(color).setBlendMode('ADD'))
    layer.add([...this.smoke, ...this.glows, this.g])
  }

  /** 秋千怎么摆。跟着逻辑帧走，暂停时就停住 */
  tick(time: number) {
    const { player: p } = this.world
    if (Math.abs(p.x - SWING.x) < 26 && p.y > -40) this.spin += p.vx * 0.0005
    this.spin += -this.angle * 0.0042 + Math.sin(time * 0.017) * 0.00006
    this.spin *= 0.993
    this.angle = Math.max(-0.75, Math.min(0.75, this.angle + this.spin))
  }

  draw(time: number) {
    this.crowns.forEach((crown, i) => {
      const gust = Math.sin(time * 0.013 + i * 2.1) * 0.011 + Math.sin(time * 0.031 + i * 1.3) * 0.005
      crown.setRotation(gust)
    })
    this.smoke.forEach((puff, i) => {
      const t = (time * 0.0032 + i / this.smoke.length) % 1
      puff.setPosition(CHIMNEY.x + Math.sin(t * 5 + i) * 7 + t * t * 58, CHIMNEY.y - t * 128).setScale(0.12 + t * 0.5).setAlpha(Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.52)
    })
    this.glows.forEach((glow, i) => {
      const [, , r, , pace, base] = lights[i]
      // 炉火跳得乱一些，别的光缓缓明灭
      const beat = pace > 0.1 ? Math.sin(time * pace) * 0.5 + Math.sin(time * pace * 2.7 + 1) * 0.5 : Math.sin(time * pace)
      glow.setScale((r / 64) * (1 + beat * 0.05)).setAlpha(base * (1 + beat * 0.26))
    })
    this.drawSwing()
    this.g.clear()
    this.drawKoi(time)
    this.drawButterflies(time)
    this.drawSparks(time)
  }

  private drawSwing() {
    const g = this.swing
    const { x, top, rope } = SWING
    const [dx, dy] = [Math.sin(this.angle) * rope, Math.cos(this.angle) * rope]
    const tilt = -this.angle * 0.9
    const seat = (u: number) => ({ x: x + dx + Math.cos(tilt) * u, y: top + dy + Math.sin(tilt) * u })
    g.clear()
    for (const side of [-1, 1]) {
      const end = seat(side * 17)
      g.lineStyle(4.4, 0x3b2832, 1).lineBetween(x + side * 15, top, end.x, end.y)
      g.lineStyle(2.2, 0xe2b880, 1).lineBetween(x + side * 15, top, end.x, end.y)
    }
    const [a, b] = [seat(-23), seat(23)]
    g.lineStyle(9, 0x3b2832, 1).lineBetween(a.x, a.y, b.x, b.y)
    g.lineStyle(5.6, 0xb87e5a, 1).lineBetween(a.x, a.y, b.x, b.y)
    g.lineStyle(1.6, 0xffe9c8, 1).lineBetween(a.x, a.y - 2, b.x, b.y - 2)
  }

  /** 池里的锦鲤，在木栈桥底下来回游 */
  private drawKoi(time: number) {
    const { g } = this
    const mid = (POND.left + POND.right) / 2
    for (const [color, spot, depth, pace, phase] of koi) {
      const t = time * pace + phase
      const x = mid + Math.sin(t) * (92 - depth * 0.7) + Math.sin(t * 2.3) * 8
      const y = depth + Math.sin(t * 1.7) * 5
      // 转身的时候身子变短
      const face = Math.max(-1, Math.min(1, (Math.cos(t) * (92 - depth * 0.7) + Math.cos(t * 2.3) * 18) / 40))
      const wag = Math.sin(time * 0.16 + phase * 3) * 3
      const at = (u: number, v: number) => [x + u * face, y + v] as const
      g.fillStyle(color, 0.7).fillTriangle(...at(-9, 0), ...at(-19, -5 + wag), ...at(-18, 5 + wag))
      g.fillStyle(color, 0.94).fillEllipse(x, y, 25 * Math.max(0.34, Math.abs(face)), 9.4)
      g.fillStyle(color, 0.8).fillTriangle(...at(2, -4), ...at(-6, -8.4), ...at(-7, -3))
      g.fillStyle(spot, 0.92).fillEllipse(x + 2 * face, y - 1.6, 9 * Math.max(0.34, Math.abs(face)), 4.4)
      g.fillStyle(0x241a30, 1).fillCircle(...at(9, -0.8), 1)
    }
    // 竹管里的水滴进池子
    for (let i = 0; i < 4; i++) {
      const t = (time * 0.028 + i * 0.25) % 1
      g.fillStyle(0xe8fbff, 0.85).fillEllipse(1953 - t * 3, lerp(-62, -2, t * t), 2.4, 5)
    }
  }

  private drawButterflies(time: number) {
    const { g } = this
    butterflies.forEach(([hx, hy, color], i) => {
      const t = time * 0.012 + i * 2.7
      const x = hx + Math.sin(t) * 52 + Math.sin(t * 2.7) * 14
      const y = hy + Math.sin(t * 1.9) * 22 + Math.cos(t * 3.1) * 7
      const flap = 0.25 + Math.abs(Math.sin(time * 0.22 + i)) * 0.75
      for (const side of [-1, 1]) {
        g.fillStyle(color, 0.95).fillTriangle(x, y, x + side * 8 * flap, y - 7, x + side * 7 * flap, y + 1)
        g.fillStyle(color, 0.8).fillTriangle(x, y, x + side * 6 * flap, y + 1, x + side * 4.4 * flap, y + 6)
      }
      g.lineStyle(1.4, 0x3b2832, 1).lineBetween(x, y - 3, x, y + 4)
    })
  }

  /** 仙石裂口里往上飘的金点 */
  private drawSparks(time: number) {
    const { g } = this
    for (let i = 0; i < 12; i++) {
      const t = (time * (0.0028 + (i % 4) * 0.0006) + i * 0.137) % 1
      const x = 962 + Math.sin(i * 5.1) * 44 + Math.sin(t * 7 + i) * 9
      const alpha = Math.sin(t * Math.PI)
      g.fillStyle(0xffd46a, 0.26 * alpha).fillCircle(x, -30 - t * 230, 5)
      g.fillStyle(0xfffbe0, 0.95 * alpha).fillCircle(x, -30 - t * 230, 1.6)
    }
  }
}
