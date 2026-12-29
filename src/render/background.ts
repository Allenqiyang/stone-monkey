import type Phaser from 'phaser'
import { stages, type Platform, type StageDef } from '../core/stage'
import { makePart } from './art'
import { buildCavern, buildCavernProps, drawCavernFloor, drawMotes, drawRockLedge } from './cavern'
import { cliffDragon } from './dragon'
import { clamp01, lerp, poly, type G, type V } from './draw'
import { drawCorridor, drawDraftDragon, drawScaffold, drawStrayLamps, friezeProps, Mural } from './frieze'

export const VIEW_W = 960
export const VIEW_H = 540
export const HORIZON = 430
/** 瀑布在远景层里的横向位置 */
const FALLS_X = 600

interface Layer {
  g: { x: number }
  factor: number
}

/** 天色关键帧：天顶、中段、地平线，以及压在远山上的暗色浓度 */
const skies: [number, number, number, number][] = [
  [0x232a5c, 0x6d4f8e, 0xf59a6b, 0], // 黄昏
  [0x141b45, 0x3b3474, 0xa8567a, 0.2],
  [0x0b1030, 0x1f2558, 0x4a4384, 0.36], // 深夜
  [0x10183f, 0x2b3a78, 0x6f6aa8, 0.28],
  [0x24407c, 0x7a78b8, 0xffc59a, 0.04], // 黎明
]

/** 第二关的天色：雨暮、夜雨、雷雨，最后是蜃气染出的紫雾 */
const rainSkies: [number, number, number, number][] = [
  [0x1a2c48, 0x35556e, 0x7f9ea4, 0.08],
  [0x132240, 0x274860, 0x587f8e, 0.18],
  [0x0b142b, 0x1c3250, 0x40657c, 0.34],
  [0x0e1132, 0x2a2c5c, 0x5c5f90, 0.32],
  [0x140f38, 0x443274, 0xa880b4, 0.14],
]

const mixColor = (a: number, b: number, t: number) => {
  const part = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t)) << shift
  return part(16) | part(8) | part(0)
}

/** 原创场景：第一关是云海上的石道，第二关是雨夜里沉没的渡口，第三关是一面越走颜色越全的画壁。远景只画一次，天空随关卡进度变化 */
export class Background {
  private layers: Layer[] = []
  private sky: G
  private veil: G
  private stars: V[] = []
  /** 江面上漂着的、画壁前飘着的河灯，每帧重画 */
  private lamps: G | null = null
  /** 第三关墙上的画，颜色每帧重上 */
  private mural: Mural | null = null
  /** 无底洞里浮动的荧光尘 */
  private motes: G | null = null
  /** 主页的瀑布，每帧重画水线 */
  private falls: G | null = null
  /** 主页石柱峰前面的那层云，墨龙就盘在它后面 */
  private haze: G | null = null
  /** 打赢老蜃之后，主页的天上飘着河灯 */
  lanterns = false
  /** 闪电把天照亮的强度 */
  private glare = 0

  constructor(scene: Phaser.Scene, root: Phaser.GameObjects.Container, private stage: StageDef) {
    root.removeAll(true)
    const graphics = () => {
      const g = scene.add.graphics()
      root.add(g)
      return g
    }
    this.sky = graphics()
    for (let i = 0; i < 60; i++) this.stars.push({ x: (i * 197.3) % VIEW_W, y: (i * 71.7) % 260 })
    const add = (factor: number) => {
      const g = graphics()
      this.layers.push({ g, factor })
      return { g, width: stage.width * factor + VIEW_W }
    }
    if (stage.id === 'home') {
      this.peaks(add(0.05), 0x9fb2d6, 300, 0.8, 3)
      this.clouds(add(0.08), 330, 0.7, 5, 0xffe2d0)
      this.peaks(add(0.15), 0x7d97b8, 372, 1.05, 8)
      const haze = add(0.22)
      this.haze = haze.g
      this.clouds(haze, 386, 0.75, 9, 0xffdccb)
      this.veil = graphics()
      this.gorge(add(0.36))
      this.falls = graphics()
      return
    }
    if (stage.id === 'abyss') {
      buildCavern(stage, this.sky, add, VIEW_W, VIEW_H)
      this.veil = graphics()
      this.motes = graphics()
      return
    }
    if (stage.id === 'ferry') {
      this.ridge(add(0.05), 0x3a566e, 262, 58, 0.005, 0.7)
      this.clouds(add(0.08), 344, 0.34, 5, 0x9fbcc8)
      this.town(add(0.14), 0x2a425a, 356, 1, 3)
      this.clouds(add(0.2), 392, 0.16, 9, 0x7f9fb0)
      this.town(add(0.28), 0x1b2d42, 404, 1.35, 11)
      this.veil = graphics()
      this.river(add(0.36))
      this.lamps = graphics()
      return
    }
    if (stage.id === 'mural') {
      this.mural = new Mural(stage, graphics, add, VIEW_W, VIEW_H)
      this.lamps = graphics()
      this.veil = graphics()
      return
    }
    this.ridge(add(0.05), 0x7b6a9e, 250, 66, 0.006, 1.3)
    this.clouds(add(0.08), 338, 0.5, 5)
    this.ridge(add(0.14), 0x5d5488, 320, 52, 0.009, 4.1)
    this.clouds(add(0.22), 392, 0.7, 9)
    this.ridge(add(0.36), 0x474270, 385, 26, 0.013, 2.2)
    this.veil = graphics()
  }

  /** 打赢秃笔翁之后，主页远处的石柱峰上多一条淡淡的斗鸡眼墨龙。走到哑钟和池子之间看得最清楚 */
  hangDragon(scene: Phaser.Scene) {
    if (!this.haze) return
    // 第十座峰最高，也最宽
    const slab = scene.add.container(0, 0, [cliffDragon(scene).setPosition(1050, 178)])
    const root = this.haze.parentContainer
    root.addAt(slab, root.getIndex(this.haze))
    this.layers.push({ g: slab, factor: 0.15 })
  }

  private ridge({ g, width }: { g: G; width: number }, color: number, y: number, height: number, freq: number, seed: number) {
    const top = (x: number) => y - Math.abs(Math.sin(x * freq + seed)) ** 1.6 * height - Math.sin(x * freq * 3.7 + seed * 2) * height * 0.2
    // 凹多边形分成竖条绘制，避免三角化出错
    for (let x = -60; x < width + 60; x += 14) {
      poly(g, [{ x, y: top(x) }, { x: x + 14.5, y: top(x + 14) }, { x: x + 14.5, y: VIEW_H }, { x, y: VIEW_H }], color)
    }
  }

  /** 石柱一样拔地而起的远峰，顶上长着松 */
  private peaks({ g, width }: { g: G; width: number }, color: number, base: number, scale: number, seed: number) {
    for (let i = 0; i < width / (112 * scale) + 1; i++) {
      const roll = Math.abs(Math.sin(i * 12.9 + seed) * 43758.5) % 1
      const x = i * 112 * scale + (roll - 0.5) * 60
      const w = (44 + roll * 34) * scale
      const top = base - (96 + ((roll * 7.3) % 1) * 150) * scale
      poly(g, [
        { x: x - w * 1.15, y: VIEW_H }, { x: x - w * 0.86, y: base - 40 * scale }, { x: x - w * 0.7, y: top + 44 * scale }, { x: x - w * 0.36, y: top + 9 * scale }, { x, y: top },
        { x: x + w * 0.42, y: top + 14 * scale }, { x: x + w * 0.66, y: top + 56 * scale }, { x: x + w * 0.9, y: base - 30 * scale }, { x: x + w * 1.2, y: VIEW_H },
      ], color)
      const pine = mixColor(color, 0x3f7a5c, 0.5)
      for (let n = 0; n < 5; n++) g.fillStyle(pine, 1).fillEllipse(x + (n - 2) * w * 0.24, top + 6 * scale + Math.abs(n - 2) * 7 * scale, w * 0.44, 11 * scale)
      // 受光的一侧
      g.fillStyle(0xffe6cc, 0.2).fillTriangle(x + w * 0.1, top + 20 * scale, x + w * 0.6, top + 60 * scale, x + w * 0.5, base)
    }
  }

  /** 瀑布所在的崖壁，中间留出水口 */
  private gorge({ g }: { g: G; width: number }) {
    const wall = (points: [number, number][], color: number) => poly(g, points.map(([x, y]) => ({ x: x + FALLS_X, y })), color)
    wall([[-330, VIEW_H], [-318, 300], [-250, 196], [-168, 150], [-96, 98], [-56, 92], [-50, VIEW_H]], 0x5d7480)
    wall([[56, VIEW_H], [60, 86], [118, 104], [176, 168], [262, 214], [330, 318], [350, VIEW_H]], 0x5d7480)
    wall([[-60, VIEW_H], [-62, 104], [62, 100], [60, VIEW_H]], 0x40545f)
    wall([[-250, 330], [-236, 232], [-170, 188], [-120, 220], [-92, 330]], 0x6f8892)
    wall([[96, 340], [104, 190], [150, 200], [214, 250], [240, 340]], 0x6f8892)
    for (const [x, y, w] of [[-250, 200, 96], [-168, 152, 120], [-88, 96, 88], [92, 94, 90], [178, 168, 110], [268, 218, 100], [-200, 236, 60], [150, 206, 64]]) {
      g.fillStyle(0x4e8a5e, 1).fillEllipse(x + FALLS_X, y, w, 22)
      g.fillStyle(0x86bf6a, 1).fillEllipse(x + FALLS_X - 5, y - 4, w * 0.76, 11)
    }
  }

  private drawFalls(cameraX: number, time: number) {
    const g = this.falls
    if (!g) return
    g.clear()
    const x = FALLS_X - cameraX * 0.36
    if (x < -260 || x > VIEW_W + 260) return
    g.fillStyle(0xbfe4f2, 0.95).fillRect(x - 46, 96, 92, VIEW_H - 96)
    g.fillStyle(0xeefaff, 0.9).fillEllipse(x, 97, 96, 16)
    // 每道水线各有快慢，看着才像在往下砸
    for (let i = 0; i < 26; i++) {
      const speed = 5 + (i % 5) * 1.3
      const y = 96 + ((i * 71.3 + time * speed) % 340)
      const lx = x - 42 + ((i * 37) % 84)
      g.fillStyle(i % 3 ? 0xffffff : 0x86bcd6, i % 3 ? 0.75 : 0.6).fillRect(lx, y, 2.4 + (i % 3), 34 + (i % 4) * 14)
    }
    for (let i = 0; i < 9; i++) {
      const puff = Math.sin(time * 0.05 + i * 1.9)
      g.fillStyle(0xf4fcff, 0.36).fillEllipse(x + (i - 4) * 24 + puff * 7, 410 - Math.abs(puff) * 9, 72 + puff * 14, 32)
    }
  }

  private drawHomeSky(time: number) {
    const g = this.sky
    g.clear()
    g.fillGradientStyle(0x5f86c6, 0x5f86c6, 0xb9b6da, 0xb9b6da, 1).fillRect(-20, -20, VIEW_W + 40, 210)
    g.fillGradientStyle(0xb9b6da, 0xb9b6da, 0xffdcae, 0xffdcae, 1).fillRect(-20, 190, VIEW_W + 40, HORIZON - 170)
    for (const [r, a] of [[118, 0.16], [84, 0.24], [54, 0.95]]) g.fillStyle(0xfff0cc, a).fillCircle(742, 176, r)
    // 高处几缕薄云
    for (let n = 0; n < 7; n++) {
      const x = ((n * 191 + time * (0.09 + (n % 3) * 0.04)) % (VIEW_W + 340)) - 170
      g.fillStyle(0xfff1e4, 0.3).fillEllipse(x, 58 + ((n * 47) % 110), 210 + ((n * 61) % 110), 15).fillEllipse(x + 46, 50 + ((n * 47) % 110), 110, 12)
    }
    // 一行归鸟
    const flock = ((time * 0.45) % (VIEW_W + 500)) - 200
    g.lineStyle(2, 0x4a5a86, 0.75)
    for (let n = 0; n < 5; n++) {
      const [bx, by] = [flock - Math.abs(n - 2) * 25, 118 + (n - 2) * 13]
      const flap = Math.sin(time * 0.16 + n) * 4
      g.lineBetween(bx - 8, by - flap, bx, by).lineBetween(bx, by, bx + 8, by - flap)
    }
    if (!this.lanterns) return
    for (let n = 0; n < 16; n++) {
      const t = (time * (0.16 + (n % 4) * 0.04) + n * 57) % 380
      const [x, y] = [((n * 173 + Math.sin(time * 0.01 + n) * 26) % VIEW_W + VIEW_W) % VIEW_W, 380 - t]
      const fade = Math.min(1, t / 60, (380 - t) / 80)
      const size = 4.6 + (n % 3) * 1.5
      g.fillStyle(0xffa050, 0.2 * fade).fillCircle(x, y, size * 3)
      g.fillStyle(0xff9a4a, fade).fillRect(x - size * 0.8, y - size, size * 1.6, size * 2)
      g.fillStyle(0xffedb0, fade).fillRect(x - size * 0.4, y, size * 0.8, size)
    }
  }

  /** 半沉在江里的旧镇：一排只露出屋顶的剪影，零星亮着窗 */
  private town({ g, width }: { g: G; width: number }, color: number, base: number, scale: number, seed: number) {
    const step = 128 * scale
    for (let i = 0; i < width / step + 1; i++) {
      const roll = Math.abs(Math.sin(i * 12.9 + seed) * 43758.5) % 1
      const x = i * step + (roll - 0.5) * 50
      const w = (92 + roll * 54) * scale
      const floors = roll > 0.78 ? 3 : roll > 0.4 ? 2 : 1
      const lean = roll > 0.6 && floors === 1 ? 9 * scale : 0
      for (let n = 0; n < floors; n++) {
        const half = (w / 2) * (1 - n * 0.24)
        const y = base - n * 40 * scale
        g.fillStyle(color, 1).fillRect(x - half * 0.6, y - 30 * scale, half * 1.2, 34 * scale + (n === 0 ? 80 : 0))
        // 弧形的坡顶：从屋脊往下越来越缓，到檐角再翘起来。凹形要拆成左右几片画
        for (const side of [-1, 1]) {
          const tilt = lean * side
          const curve = [[0, -58], [0.34, -56], [0.62, -43], [0.95, -34], [1.36, -39]].map(([u, v]) => ({ x: x + side * half * u, y: y + v * scale + tilt * u }))
          for (let k = 0; k < curve.length - 1; k++) {
            const [a, b] = [curve[k], curve[k + 1]]
            const foot = (q: V, u: number) => ({ x: q.x, y: u > 1.2 ? q.y + 1 : y - 26 * scale + tilt * u })
            poly(g, [a, b, foot(b, k === 3 ? 1.36 : 0), foot(a, 0)], color)
          }
        }
        if (n === floors - 1) g.fillRect(x - half * 0.42, y - 61 * scale, half * 0.84, 4 * scale)
        if ((i + n) % 3 === 0) g.fillStyle(0xffc978, 0.55).fillRect(x - half * 0.3, y - 18 * scale, 7 * scale, 10 * scale)
      }
    }
  }

  /** 江面：几层深浅不一的水纹 */
  private river({ g, width }: { g: G; width: number }) {
    g.fillStyle(0x16293f, 1).fillRect(-60, 396, width + 120, VIEW_H)
    for (let i = 0; i < width / 26; i++) {
      g.fillStyle(i % 3 ? 0x2c4b66 : 0x5f8ba0, 0.55).fillRect(i * 27 + ((i * 53) % 31), 400 + ((i * 17) % 38), 26 + ((i * 29) % 40), 1.6)
    }
  }

  private clouds({ g, width }: { g: G; width: number }, y: number, alpha: number, seed: number, color = 0xd9a6b0) {
    g.fillStyle(color, alpha * 0.6)
    for (let i = 0; i < width / 52 + 2; i++) g.fillEllipse(i * 52 + Math.sin(i * seed) * 24, y + Math.sin(i * 1.7 + seed) * 11, 124, 32)
    g.fillRect(-60, y + 6, width + 120, VIEW_H - y)
  }

  scroll(cameraX: number, time: number) {
    for (const l of this.layers) l.g.x = -cameraX * l.factor
    this.glare = this.glare < 0.02 ? 0 : this.glare * 0.86
    // 练武场固定在黄昏，关卡里从黄昏走到黎明
    const progress = this.stage === stages.dojo ? 0 : clamp01(cameraX / (this.stage.width * 0.98))
    if (this.motes) drawMotes(this.motes, this.stage, cameraX, time, VIEW_W)
    else if (this.stage.id === 'home') {
      this.drawHomeSky(time)
      this.drawFalls(cameraX, time)
    } else if (this.stage.id === 'ferry') {
      this.drawRainSky(progress, time)
      this.drawLamps(cameraX, progress, time)
    } else if (this.stage.id === 'mural') {
      this.mural?.draw(this.sky, cameraX)
      if (this.lamps) drawStrayLamps(this.lamps, cameraX, time, VIEW_W)
    } else this.drawSky(progress, time)
  }

  /** 打雷时照亮天空 */
  lightning(power: number) {
    this.glare = Math.max(this.glare, power)
  }

  private drawRainSky(progress: number, time: number) {
    const at = progress * (rainSkies.length - 1)
    const i = Math.min(rainSkies.length - 2, Math.floor(at))
    const [top, mid, low] = [0, 1, 2].map((k) => mixColor(rainSkies[i][k], rainSkies[i + 1][k], at - i))
    const g = this.sky
    g.clear()
    g.fillGradientStyle(top, top, mid, mid, 1).fillRect(-20, -20, VIEW_W + 40, 220)
    g.fillGradientStyle(mid, mid, low, low, 1).fillRect(-20, 200, VIEW_W + 40, HORIZON - 180)
    // 走到尽头，蜃气里浮出一轮虚月
    const moon = clamp01((progress - 0.66) * 4)
    for (const [r, a] of [[104, 0.08], [78, 0.12], [54, 0.5]]) g.fillStyle(0xf0dcff, a * moon).fillCircle(690, 150, r)
    // 低压的雨云缓缓移动
    for (let n = 0; n < 11; n++) {
      const x = ((n * 137 + time * (0.1 + (n % 3) * 0.05)) % (VIEW_W + 300)) - 150
      g.fillStyle(n % 2 ? 0x0f1a30 : 0x22364f, 0.34 * (1 - moon * 0.5)).fillEllipse(x, 26 + ((n * 41) % 70), 260 + ((n * 53) % 120), 62)
    }
    if (this.glare > 0) g.fillStyle(0xdcecff, this.glare * 0.75).fillRect(-20, -20, VIEW_W + 40, VIEW_H)
    // 压暗远景，上缘渐隐，免得在天上留下一道横线
    const dark = lerp(rainSkies[i][3], rainSkies[i + 1][3], at - i) * (1 - this.glare)
    this.veil.clear()
    this.veil.fillGradientStyle(0x070b1e, 0x070b1e, 0x070b1e, 0x070b1e, 0, 0, dark, dark).fillRect(-20, 130, VIEW_W + 40, 200)
    this.veil.fillStyle(0x070b1e, dark).fillRect(-20, 330, VIEW_W + 40, VIEW_H)
  }

  /** 河灯顺水漂。越靠近老蜃越稀，都被它吞了 */
  private drawLamps(cameraX: number, progress: number, time: number) {
    const g = this.lamps
    if (!g) return
    g.clear()
    const span = VIEW_W + 120
    for (let n = 0; n < 15; n++) {
      const left = 1 - clamp01((progress - 0.42 - (n % 5) * 0.07) * 7)
      if (left <= 0) continue
      const drift = n * 173.7 + time * (0.16 + (n % 4) * 0.05) - cameraX * 0.36
      const x = (((drift % span) + span) % span) - 60
      const y = 402 + ((n * 37) % 20) + Math.sin(time * 0.04 + n * 1.7) * 1.6
      const size = 3.4 + (y - 400) * 0.13
      g.fillStyle(0xffa050, 0.16 * left).fillCircle(x, y, size * 4.4)
      g.fillStyle(0xffb860, 0.34 * left).fillCircle(x, y, size * 2)
      g.fillStyle(0xffe6a8, left).fillEllipse(x, y, size * 2, size * 1.7)
      // 水里的倒影
      g.fillStyle(0xffb860, 0.3 * left).fillRect(x - size * 0.6, y + size, size * 1.2, 9 + Math.sin(time * 0.1 + n) * 3)
    }
  }

  private drawSky(progress: number, time: number) {
    const at = progress * (skies.length - 1)
    const i = Math.min(skies.length - 2, Math.floor(at))
    const t = at - i
    const [top, mid, low] = [0, 1, 2].map((k) => mixColor(skies[i][k], skies[i + 1][k], t))
    const dark = lerp(skies[i][3], skies[i + 1][3], t)
    const g = this.sky
    g.clear()
    // 分两段渐变，避免冷暖两色直接混合出灰色
    g.fillGradientStyle(top, top, mid, mid, 1).fillRect(-20, -20, VIEW_W + 40, 200)
    g.fillGradientStyle(mid, mid, low, low, 1).fillRect(-20, 180, VIEW_W + 40, HORIZON - 160)
    if (dark > 0.05) {
      this.stars.forEach((s, n) => {
        g.fillStyle(0xfff6dc, dark * (1.6 + Math.sin(time * 0.04 + n * 1.9)) * 0.9).fillCircle(s.x, s.y, 0.8 + (n % 3) * 0.5)
      })
    }
    // 落日西沉，月亮升起，最后朝阳从另一侧出来
    const sun = (x: number, y: number, r: number, color: number, alpha: number) => {
      if (alpha <= 0) return
      g.fillStyle(color, 0.22 * alpha).fillCircle(x, y, r * 1.45)
      g.fillStyle(color, alpha).fillCircle(x, y, r)
    }
    sun(700, 190 + progress * 700, 54, 0xffe6b8, clamp01(1 - progress * 3))
    sun(lerp(860, 420, progress), 250 - Math.sin(clamp01(progress * 1.2) * Math.PI) * 150, 34, 0xf4f1ff, clamp01((progress - 0.18) * 5) * clamp01((0.92 - progress) * 6))
    sun(250, 400 - clamp01((progress - 0.78) * 4.5) * 190, 58, 0xffd9a0, clamp01((progress - 0.78) * 8))
    this.veil.clear().fillStyle(0x0a0d2a, dark).fillRect(-20, 200, VIEW_W + 40, VIEW_H)
  }
}

/** 地面。练武场带每 100 像素一格的刻度，方便量击退和位移 */
export function drawGround(g: G, stage: StageDef) {
  const { width } = stage
  g.clear()
  if (stage.id === 'ferry') {
    drawPier(g, width)
    return
  }
  if (stage.id === 'home') {
    drawMeadow(g, width)
    return
  }
  if (stage.id === 'mural') {
    drawCorridor(g, stage)
    return
  }
  if (stage.id === 'abyss') {
    drawCavernFloor(g, stage)
    return
  }
  g.fillStyle(0x494450, 1).fillRect(-200, 0, width + 400, 300)
  g.fillStyle(0x8d8590, 1).fillRect(-200, 0, width + 400, 9)
  g.fillStyle(0xb9afb4, 1).fillRect(-200, 0, width + 400, 3)
  g.fillStyle(0x3b3742, 1)
  for (let i = 0; i < width / 38; i++) g.fillRect(i * 41 - 100, 50 + ((i * 37) % 60), 26, 3)
  if (stage.id === 'dojo') {
    g.fillStyle(0x2f2b36, 1)
    for (let x = 0; x <= width; x += 100) g.fillRect(x - 1, 9, 2, x % 500 === 0 ? 34 : 18)
    return
  }
  // 石板缝与路边苔草，每一段的草色不同
  const grass = [0x4fa88c, 0xb0703c, 0x8a5fc0, 0x6f9a45, 0xd8b45a]
  for (let x = -100; x < width; x += 74) {
    g.fillStyle(0x2f2b36, 0.9).fillRect(x + ((x * 13) % 22), 9, 2, 26)
    const section = Math.min(4, Math.max(0, Math.floor((x - 300) / 1360)))
    g.fillStyle(grass[section], 0.95)
    const k = Math.abs((x * 31) % 17)
    if (k > 11) continue
    for (let i = -2; i <= 2; i++) g.fillTriangle(x + i * 5 - 2.5, 3, x + i * 5 + 2.5, 3, x + i * 8, -7 - ((k + i * i * 3) % 9))
  }
}

/** 主页的地面：崖顶草坡，踩出一条石板小径 */
function drawMeadow(g: G, width: number) {
  g.fillStyle(0x4b3f45, 1).fillRect(-200, 0, width + 400, 300)
  for (let i = 0; i < width / 30; i++) {
    const [x, y, w] = [i * 33 - 120 + ((i * 47) % 23), 34 + ((i * 53) % 92), 20 + ((i * 31) % 34)]
    g.fillStyle(0x352c36, 1).fillEllipse(x + 1, y + 2, w, w * 0.46)
    g.fillStyle(i % 4 ? 0x635560 : 0x7a6a70, 1).fillEllipse(x, y, w, w * 0.42)
  }
  g.fillStyle(0x2f4f38, 1).fillRect(-200, 0, width + 400, 17)
  g.fillStyle(0x5c9a4e, 1).fillRect(-200, 0, width + 400, 12)
  g.fillStyle(0xa9d46c, 1).fillRect(-200, 0, width + 400, 3.4)
  for (let x = -200; x < width + 200; x += 13) {
    const k = Math.abs((x * 37) % 29)
    g.fillStyle(0x5c9a4e, 1).fillTriangle(x, 10, x + 13, 10, x + 6, 18 + (k % 9))
    if (k > 12) continue
    g.fillStyle(k % 2 ? 0x74b058 : 0x8fc862, 1)
    for (let i = -2; i <= 2; i++) g.fillTriangle(x + i * 4 - 2.2, 3, x + i * 4 + 2.2, 3, x + i * 7, -5 - ((k + i * i * 3) % 9))
    if (k > 3) continue
    g.fillStyle(k % 2 ? 0xffd76a : 0xffc2d6, 1).fillCircle(x + 5, -11, 3)
    g.fillStyle(0xffffff, 1).fillCircle(x + 5, -11, 1.2)
  }
  for (let x = 640; x < width - 40; x += 74) {
    g.fillStyle(0x3c4a3c, 0.8).fillEllipse(x + ((x * 7) % 15), 6.6, 58, 9)
    g.fillStyle(0xc9c1b2, 1).fillEllipse(x + ((x * 7) % 15), 5, 56, 8)
    g.fillStyle(0xe9e2d2, 0.8).fillEllipse(x - 6 + ((x * 7) % 15), 4, 32, 3)
  }
  // 左边是崖壁，走到头就过不去了
  poly(g, [{ x: -200, y: 6 }, { x: -200, y: -400 }, { x: -60, y: -400 }, { x: -34, y: -300 }, { x: 8, y: -214 }, { x: -6, y: -130 }, { x: 34, y: -62 }, { x: 46, y: 6 }], 0x2b2632)
  poly(g, [{ x: -200, y: 6 }, { x: -200, y: -400 }, { x: -68, y: -400 }, { x: -44, y: -300 }, { x: -4, y: -214 }, { x: -18, y: -130 }, { x: 20, y: -62 }, { x: 32, y: 6 }], 0x75707a)
  poly(g, [{ x: -200, y: 6 }, { x: -200, y: -400 }, { x: -110, y: -400 }, { x: -88, y: -300 }, { x: -52, y: -210 }, { x: -66, y: -130 }, { x: -30, y: -60 }, { x: -22, y: 6 }], 0x5b5662)
  for (const [x, y, w] of [[-52, -300, 70], [-10, -214, 74], [-22, -130, 60], [20, -62, 58]]) {
    g.fillStyle(0x4e8a4a, 1).fillEllipse(x - 14, y, w, 16)
    g.fillStyle(0x9acb62, 1).fillEllipse(x - 16, y - 3, w * 0.74, 7)
  }
}

/** 第二关的地面：架在江水上的木栈桥，淋着雨 */
function drawPier(g: G, width: number) {
  g.fillStyle(0x0e1d30, 1).fillRect(-200, 0, width + 400, 300)
  for (let i = 0; i < width / 22; i++) g.fillStyle(i % 3 ? 0x1d3850 : 0x3f6a82, 0.6).fillRect(i * 24 - 150 + ((i * 47) % 29), 52 + ((i * 31) % 74), 28 + ((i * 23) % 44), 1.8)
  // 桥桩与垂着的缆绳
  for (let x = -80; x < width + 200; x += 168) {
    g.fillStyle(0x1f1613, 1).fillRect(x - 2, 20, 22, 280)
    g.fillStyle(0x4a352b, 1).fillRect(x, 20, 16, 280)
    g.fillStyle(0x6e5242, 1).fillRect(x + 2, 20, 4, 280)
    g.lineStyle(3, 0x8a6f4c, 0.8)
    for (let k = 0; k < 8; k++) {
      const sag = (t: number) => 34 + Math.sin(t * Math.PI) * 20
      g.lineBetween(x + 16 + k * 19, sag(k / 8), x + 16 + (k + 1) * 19, sag((k + 1) / 8))
    }
  }
  g.fillStyle(0x1f1613, 1).fillRect(-200, 0, width + 400, 27)
  g.fillStyle(0x5f4839, 1).fillRect(-200, 0, width + 400, 22)
  g.fillStyle(0x7f6552, 1).fillRect(-200, 0, width + 400, 10)
  g.fillStyle(0xb6a08c, 1).fillRect(-200, 0, width + 400, 2.6)
  for (let x = -200; x < width + 200; x += 46) {
    const k = Math.abs((x * 37) % 23)
    g.fillStyle(0x2a1d18, 1).fillRect(x, 1, 2.4, 21)
    g.fillStyle(0x2a1d18, 0.8).fillRect(x + 7, 13, 3, 3).fillRect(x + 37, 13, 3, 3)
    // 积水映着天光
    if (k < 8) g.fillStyle(0xa8cede, 0.42).fillEllipse(x + 24, 4, 62 + k * 5, 5).fillStyle(0xe2f4fb, 0.5).fillEllipse(x + 16, 3.4, 22, 1.8)
    if (k > 17) {
      g.fillStyle(0x4f8f62, 0.95)
      for (let i = -2; i <= 2; i++) g.fillTriangle(x + i * 5 - 2.5, 3, x + i * 5 + 2.5, 3, x + i * 8, -7 - ((k + i * i * 3) % 9))
    }
  }
}

/** 第二关的平台：木桩撑起的船台，檐下挂着小灯 */
function drawJetty(g: G, { x, y, w }: Platform) {
  for (const px of [x + 14, x + w - 26]) {
    g.fillStyle(0x1f1613, 0.95).fillRect(px - 2, y + 16, 16, -y - 16)
    g.fillStyle(0x4a352b, 1).fillRect(px, y + 16, 12, -y - 16)
    g.fillStyle(0x6e5242, 1).fillRect(px + 1.5, y + 16, 3, -y - 16)
  }
  g.lineStyle(7, 0x1f1613, 0.95).lineBetween(x + 22, y + 24, x + w - 22, -16)
  g.lineStyle(4, 0x4a352b, 1).lineBetween(x + 22, y + 24, x + w - 22, -16)
  g.fillStyle(0x1f1613, 1).fillRect(x - 9, y - 2, w + 18, 23)
  g.fillStyle(0x6a4c3a, 1).fillRect(x - 7, y, w + 14, 18)
  g.fillStyle(0x967860, 1).fillRect(x - 7, y, w + 14, 7)
  g.fillStyle(0xcdb8a2, 1).fillRect(x - 7, y, w + 14, 2.4)
  g.fillStyle(0x2a1d18, 1)
  for (let i = 1; i < w / 34; i++) g.fillRect(x + i * 34, y + 2, 2, 16)
  for (const lx of [x + 34, x + w - 34]) {
    g.lineStyle(2, 0x1f1613, 1).lineBetween(lx, y + 20, lx, y + 30)
    g.fillStyle(0xffa050, 0.2).fillCircle(lx, y + 38, 22)
    g.fillStyle(0x1f1613, 1).fillEllipse(lx, y + 38, 19, 21)
    g.fillStyle(0xffb45c, 1).fillEllipse(lx, y + 38, 15, 17)
    g.fillStyle(0xfff0be, 1).fillEllipse(lx, y + 38, 7, 11)
  }
}

/** 单向平台：石板加两根撑脚 */
export function drawPlatform(g: G, platform: Platform, stage: StageDef) {
  if (stage.id === 'ferry') {
    drawJetty(g, platform)
    return
  }
  if (stage.id === 'abyss') {
    drawRockLedge(g, platform, stage)
    return
  }
  if (stage.id === 'mural') {
    drawScaffold(g, platform, stage)
    return
  }
  const { x, y, w } = platform
  g.fillStyle(0x2a2533, 0.75)
  g.fillRect(x + 16, y + 20, 13, -y - 20).fillRect(x + w - 29, y + 20, 13, -y - 20)
  g.fillStyle(0x3d3849, 1).fillRect(x + 16, y + 20, 5, -y - 20).fillRect(x + w - 29, y + 20, 5, -y - 20)
  g.fillStyle(0x1c1728, 1).fillRoundedRect(x - 6, y - 2, w + 12, 26, 6)
  g.fillStyle(0x6f6880, 1).fillRoundedRect(x - 4, y, w + 8, 22, 5)
  g.fillStyle(0xaaa2ba, 1).fillRoundedRect(x - 4, y, w + 8, 8, 4)
  g.fillStyle(0x4a4459, 1)
  for (let i = 1; i < w / 46; i++) g.fillRect(x + i * 46, y + 8, 2, 14)
  g.fillStyle(0x7fb04a, 1)
  for (let i = 0; i < w / 22; i++) g.fillEllipse(x + 8 + i * 22, y + 1, 18 + ((i * 7) % 9), 5)
}

type Prop = [key: string, x: number, scale: number, flip?: boolean]

/** 每一段的布景。不参与碰撞，只负责氛围 */
const cloudProps: Prop[] = [
  ['stoneLamp', 90, 1], ['giantShroom', 330, 0.9], ['giantShroom', 560, 1.35], ['giantShroom', 1010, 1.1, true], ['giantShroom', 1240, 1.6], ['stoneLamp', 1410, 1],
  ['urnPile', 1660, 1], ['kiln', 1850, 1.25], ['urnPile', 2230, 1.3, true], ['kiln', 2580, 1.5, true], ['urnPile', 2720, 0.9], ['stoneLamp', 2900, 1],
  ['gnarlTree', 3080, 1.2], ['gnarlTree', 3480, 1.5, true], ['gnarlTree', 3900, 1.3], ['stoneLamp', 4070, 1], ['gnarlTree', 4280, 0.9, true],
  ['stele', 4460, 0.8], ['stele', 4640, 0.6, true], ['stele', 5060, 0.7], ['stele', 5300, 0.95, true], ['stoneLamp', 5480, 1], ['stoneLamp', 5680, 1],
  ['moonGate', 5800, 1.15], ['stoneLamp', 6010, 1.2], ['moonGate', 6380, 1.7], ['stoneLamp', 6750, 1.2, true],
]

const ferryProps: Prop[] = [
  ['lanternPole', 60, 0.95], ['ferryGate', 330, 1.2], ['sunkRoof', 690, 1], ['lanternPole', 980, 1], ['sunkRoof', 1230, 1.25, true], ['lanternPole', 1500, 0.95, true],
  ['reedClump', 1650, 1.1], ['awningBoat', 1880, 1], ['reedClump', 2140, 1.3, true], ['awningBoat', 2320, 1.2, true], ['lanternPole', 2630, 1], ['reedClump', 2760, 1.2], ['reedClump', 2930, 0.9, true],
  ['mastWreck', 3170, 1], ['reedClump', 3420, 0.9], ['mastWreck', 3700, 1.35, true], ['awningBoat', 4120, 1.05], ['lanternPole', 4330, 1],
  ['lotusPatch', 4500, 1], ['waterPavilion', 4760, 1.15], ['lotusPatch', 5080, 1.35, true], ['waterPavilion', 5400, 1.25], ['lotusPatch', 5690, 1.1], ['reedClump', 5880, 1.1],
  ['ferryGate', 6090, 1.05], ['sunkRoof', 6420, 1.2], ['mastWreck', 6760, 1.1], ['waterPavilion', 7120, 1.35],
]

export function buildProps(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef) {
  layer.removeAll(true)
  if (stage.id === 'abyss') buildCavernProps(scene, layer, stage)
  if (stage.id === 'mural') {
    const { left, right } = stage.sections.at(-1)!
    const draft = scene.add.graphics()
    drawDraftDragon(draft, (left + right) / 2 - 400, -176)
    layer.add(draft)
  }
  const [list, tint] = stage.id === 'cloud' ? [cloudProps, 0x77709c] : stage.id === 'ferry' ? [ferryProps, 0x6f7f9c] : stage.id === 'mural' ? [friezeProps, 0xf2e6d6] : [[], 0]
  for (const [key, x, scale, flip] of list) {
    const image = makePart(scene, key)
    // 布景压暗，突出前面的角色
    image.setPosition(x, 5).setScale(image.scaleX * scale * (flip ? -1 : 1), image.scaleY * scale).setTint(tint)
    // 画壁前面是亮的，压暗反而脏，改成淡一点退到墙上去
    if (stage.id === 'mural') image.setAlpha(0.8)
    layer.add(image)
  }
  for (const x of stage.steles) layer.add(makePart(scene, 'stele').setPosition(x, 4))
}
