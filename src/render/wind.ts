import type { Facing } from '../core/geometry'
import { GUST_WARN, VENT_HEIGHT } from '../core/wind'
import type { World } from '../core/world'
import { clamp01, lerp, type G } from './draw'

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** 画在多大一片里，比镜头看得见的略宽一些 */
const WIDE = 940
const TALL = 470

/** 一道风线：一条带弧度的长线，头上打个卷 */
interface Streak {
  x: number
  y: number
  speed: number
  long: number
  bend: number
  curl: number
  thick: number
}
/** 被风卷着跑的碎叶、纸屑 */
interface Scrap {
  x: number
  y: number
  speed: number
  sway: number
  turn: number
  size: number
  color: number
}

const newStreak = (): Streak => ({ x: rand(0, WIDE), y: -rand(18, TALL - 20), speed: rand(15, 25), long: rand(180, 380), bend: rand(-18, 18), curl: Math.random() < 0.4 ? rand(12, 22) : 0, thick: rand(2.2, 4.6) })
const newScrap = (): Scrap => ({ x: rand(0, WIDE), y: -rand(8, TALL * 0.8), speed: rand(8, 14), sway: rand(0, 6), turn: rand(0, 6), size: rand(4.4, 8), color: [0xcfe88a, 0x9fd07a, 0xf4ead0, 0xf0b060][Math.floor(rand(0, 4))] })

/** 山风该多响，0 到 1：平常是这一处的微风，慢慢起伏；阵风来了跟着涨上去，过了再落回来 */
export const draught = (calm: number, gust: number, time: number) => Math.max(Math.abs(gust), calm * (0.8 + 0.2 * Math.sin(time * 0.013)))

/** 阵风的画面：预告时从上风那边飘进来几道风线，吹起来后满屏都是 */
export class Gale {
  private dir: Facing = 1
  /** 此刻画得多浓：预告时三四成，吹起来是十成 */
  private power = 0
  /** 底下是一片亮：风线外面要衬一道灰蓝的边，不然在青天上看不见 */
  bright = false
  private streaks = Array.from({ length: 30 }, newStreak)
  private scraps = Array.from({ length: 24 }, newScrap)

  /** 新来一阵：风线从上风那边重新排起 */
  rise(dir: Facing) {
    this.dir = dir
    this.power = 0
    // 往后排在画面外，预告的那一秒里正好一道道飘进来
    for (const n of [...this.streaks, ...this.scraps]) n.x = -rand(0, WIDE)
  }

  tick(world: World) {
    const { wind } = world
    const goal = !wind ? 0 : wind.age > GUST_WARN ? 1 : 0.3 + 0.3 * (wind.age / GUST_WARN)
    this.power = lerp(this.power, goal, wind ? 0.12 : 0.05)
    if (this.power < 0.01) return
    const pace = (world.slow > 0 ? 0.33 : 1) * (0.55 + this.power * 0.45)
    for (const n of this.streaks) {
      n.x += n.speed * pace
      if (n.x > WIDE + n.long) Object.assign(n, newStreak(), { x: -rand(0, 160) })
    }
    for (const n of this.scraps) {
      n.x += n.speed * pace
      n.sway += 0.13 * pace
      n.turn += 0.3 * pace
      if (n.x > WIDE + 20) Object.assign(n, newScrap(), { x: -rand(0, 120) })
    }
  }

  /** camX 是镜头左边缘，camY 是镜头抬了多高 */
  draw(g: G, camX: number, camY: number, span: number) {
    const { power, dir } = this
    if (power < 0.02) return
    // 逆着算：n.x 总是从上风往下风增大
    const at = (x: number) => (dir > 0 ? camX - 60 + x : camX + span + 60 - x)
    for (const n of this.streaks) {
      const y = camY + n.y
      const alpha = 0.85 * power * clamp01(n.x / 120)
      let [px, py] = [at(n.x), y]
      for (let i = 1; i <= 9; i++) {
        const t = i / 9
        const [x, yy] = [at(n.x - n.long * t), y + Math.sin(t * Math.PI) * n.bend]
        if (this.bright) g.lineStyle(n.thick * (1 - t * 0.7) + 2.4, 0x5c8cb0, alpha * 0.34 * (1 - t)).lineBetween(px, py + 0.8, x, yy + 0.8)
        g.lineStyle(n.thick * (1 - t * 0.7), 0xf2fffa, alpha * (1 - t)).lineBetween(px, py, x, yy)
        ;[px, py] = [x, yy]
      }
      if (n.curl === 0) continue
      // 头上往回卷的那一圈
      ;[px, py] = [at(n.x), y]
      for (let i = 1; i <= 11; i++) {
        const a = -Math.PI / 2 + (i / 11) * Math.PI * 1.6
        const r = n.curl * (1 - i / 22)
        const [x, yy] = [at(n.x + Math.cos(a) * r), y + n.curl + Math.sin(a) * r]
        if (this.bright) g.lineStyle(n.thick + 2.4, 0x5c8cb0, alpha * 0.34 * (1 - i / 16)).lineBetween(px, py + 0.8, x, yy + 0.8)
        g.lineStyle(n.thick, 0xf2fffa, alpha * (1 - i / 16)).lineBetween(px, py, x, yy)
        ;[px, py] = [x, yy]
      }
    }
    for (const n of this.scraps) {
      const [x, y] = [at(n.x), camY + n.y + Math.sin(n.sway) * 16]
      const [c, s] = [Math.cos(n.turn), Math.sin(n.turn)]
      const flat = 0.35 + 0.5 * Math.abs(Math.sin(n.turn * 0.7))
      const tip = (dx: number, dy: number) => [x + dx * c - dy * s, y + dx * s + dy * c] as const
      const [a, b, d, e] = [tip(-n.size, 0), tip(0, -n.size * flat), tip(n.size, 0), tip(0, n.size * flat)]
      g.fillStyle(n.color, Math.min(1, power * 1.2))
      g.fillTriangle(...a, ...b, ...d).fillTriangle(...a, ...d, ...e)
    }
  }
}

/** 上升气流：一柱往上卷的光丝和草叶，地上一圈尘 */
export function drawVents(g: G, world: World, time: number, bright = false) {
  for (const { x, w } of world.stage.vents ?? []) {
    // 正乘着的时候更亮
    const lit = world.frame - world.rideFrame < 12 ? 1 : 0.72
    for (let i = 0; i < 6; i++) g.fillStyle(0xcff7ea, 0.055 * lit).fillRect(x - (w / 2) * (1 - i * 0.12), -VENT_HEIGHT * (0.7 + i * 0.06), w * (1 - i * 0.12), VENT_HEIGHT * (0.7 + i * 0.06))
    // 亮底上先衬一柱淡淡的青，白丝才显得出来
    if (bright) for (const side of [-1, 1]) g.fillGradientStyle(0x3c98bc, 0x3c98bc, 0x3c98bc, 0x3c98bc, 0, 0, side < 0 ? 0 : 0.5 * lit, side < 0 ? 0.5 * lit : 0).fillRect(side < 0 ? x - w * 0.5 : x, -VENT_HEIGHT, w * 0.5, VENT_HEIGHT + 4)
    g.fillStyle(0xcff7ea, 0.3 * lit).fillEllipse(x, 4, w * 1.1, 18)
    g.lineStyle(3, 0xeafff6, 0.85 * lit).strokeEllipse(x, 4, w * (0.75 + 0.2 * Math.sin(time * 0.08)), 13)
    // 光丝打着旋往上走，越高越淡
    for (let i = 0; i < 12; i++) {
      const head = (time * (0.011 + (i % 3) * 0.003) + i / 12) % 1.25
      let last: [number, number] | null = null
      for (let j = 0; j <= 8; j++) {
        const t = head - j * 0.032
        if (t < 0 || t > 1) {
          last = null
          continue
        }
        const px = x + Math.sin(t * 7 + i * 2.1) * w * (0.2 + 0.26 * t)
        const py = -t * VENT_HEIGHT
        if (last && bright) g.lineStyle(4.6 * (1 - j / 10) + 2.6, 0x3c88ac, 0.4 * lit * (1 - t * 0.6) * (1 - j / 9)).lineBetween(...last, px, py)
        if (last) g.lineStyle(4.6 * (1 - j / 10), 0xf2fffa, lit * (1 - t * 0.6) * (1 - j / 9)).lineBetween(...last, px, py)
        last = [px, py]
      }
    }
    for (let i = 0; i < 7; i++) {
      const t = (time * (0.007 + (i % 4) * 0.0016) + i * 0.37) % 1
      const px = x + Math.sin(t * 9 + i * 1.7) * w * 0.42
      const py = -t * VENT_HEIGHT * 1.04
      const tilt = Math.sin(time * 0.11 + i) * 5
      g.fillStyle([0xcfe88a, 0x9fd07a, 0xf4ead0][i % 3], (1 - t ** 3) * 0.95).fillTriangle(px - 8, py + tilt, px + 8, py - tilt, px + 1, py + 7)
    }
  }
}
