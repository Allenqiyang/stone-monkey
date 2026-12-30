import type Phaser from 'phaser'
import { clamp01, type G } from '../draw'
import { ZOOM } from './acts'
import { VIEW_W, type Prop, type Shelf } from './kit'
import { canvasImage, css, halo, hash } from './paint'
import { waterline, type Stretch } from './quay'

/** 沉灯古渡里会动的东西：灯火、檐水、波光、河灯、起伏的船和水车 */

const WARM = 0xffb45c
const GHOST = 0x7fe8cc
const ICE = 0xa8ecff

/** 布景里哪几处亮着灯：相对脚底的位置、光有多大、什么颜色 */
const glows: Record<string, [dx: number, dy: number, r: number, color?: number][]> = {
  alleyHouse: [[92, -83, 62]],
  alleyShop: [[-73, -205, 50], [-10, -205, 56], [53, -205, 46], [-10, -84, 104], [-122, -110, 50], [70, -110, 50]],
  ferryGate: [[-72, -146, 66], [72, -146, 66]],
  lanternPole: [[0, -142, 74]],
  awningBoat: [[-150, -121, 50], [-22, -64, 62]],
  stiltHouse: [[-58, -143, 62], [30, -129, 48], [-124, -151, 48]],
  lampRack: [[0, -182, 84], [0, -128, 100], [0, -74, 92]],
  wreckStern: [[-72, -172, 54, GHOST], [36, -186, 54, GHOST]],
  cargoHeap: [[-50, -34, 42]],
  waterPavilion: [[0, -86, 128], [0, -210, 74]],
  palaceLamp: [[14, -172, 74]],
  mirageTower: [[0, -140, 116], [0, -250, 86]],
  mirageHall: [[0, -70, 136]],
  iceCoral: [[0, -120, 104, ICE]],
  mirageLamp: [[0, -158, 74, ICE]],
}
/** 屋檐从哪里滴到哪里：左右两头和檐口的高度 */
const eaves: Record<string, [left: number, right: number, y: number][]> = {
  alleyHouse: [[-118, -66, -160], [62, 118, -160]], alleyShop: [[-150, 128, -136]], ferryGate: [[-160, -122, -248], [122, 160, -248]],
  waterPavilion: [[-160, 160, -146]], gardenWall: [[-160, 160, -138]], stiltHouse: [[-140, 124, -184]],
}

interface Flame { image: Phaser.GameObjects.Image; alpha: number; seed: number }
interface Rocker { image: Phaser.GameObjects.Image; y: number; seed: number }

const soft = (scene: Phaser.Scene) => canvasImage(scene, 'ferry-soft', 128, 128, 1, (c) => {
  c.fillStyle = halo(c, 64, 64, 64, [0, css(0xffffff, 0.86)], [0.26, css(0xffffff, 0.42)], [0.6, css(0xffffff, 0.12)], [1, css(0xffffff, 0)])
  c.fillRect(0, 0, 128, 128)
}).setOrigin(0.5).setBlendMode('ADD')

/** 灯在水里的倒影：竖着一条，被水纹切得一截一截 */
const gleam = (scene: Phaser.Scene) => canvasImage(scene, 'ferry-gleam', 48, 64, 2, (c) => {
  for (let y = 0; y < 64; y += 3.4) {
    const wide = 15 * (1 - y / 76) * (0.6 + hash(y) * 0.6)
    c.fillStyle = css(0xffffff, 0.8 * (1 - y / 66))
    c.beginPath()
    c.ellipse(24 + (hash(y * 3) - 0.5) * 9, y + 1.6, wide, 1.1, 0, 0, Math.PI * 2)
    c.fill()
  }
}).setOrigin(0.5, 0).setBlendMode('ADD')

/** 关卡里的动静。布景摆好以后把灯火、檐水登记进来，每帧照着时间画 */
export class FerryLife {
  private flames: Flame[] = []
  private rockers: Rocker[] = []
  private wheels: Phaser.GameObjects.Image[] = []
  private drops: { x: number; y: number }[] = []
  private g: G

  constructor(private scene: Phaser.Scene, private stretches: Stretch[]) {
    this.g = scene.add.graphics()
  }

  /** 登记摆好的一批布景：谁亮着灯、谁在滴水、谁会跟着水晃 */
  adopt(front: Phaser.GameObjects.Container, list: Prop[], images: Phaser.GameObjects.Image[]) {
    list.forEach(([key, x, scale, flip], i) => {
      const dir = flip ? -1 : 1
      for (const [dx, dy, r, color] of glows[key] ?? []) this.light(front, x + dx * scale * dir, 5 + dy * scale, r * scale, color)
      for (const [left, right, y] of eaves[key] ?? []) for (let u = left; u <= right; u += 15) this.drops.push({ x: x + u * scale * dir, y: 5 + y * scale })
      if (key === 'awningBoat') this.rockers.push({ image: images[i], y: images[i].y, seed: x })
    })
  }

  /** 一处灯火：一团光，再加水里的倒影 */
  light(front: Phaser.GameObjects.Container, x: number, y: number, r: number, color = WARM) {
    const image = soft(this.scene).setPosition(x, y).setTint(color).setScale(r / 64)
    front.add(image)
    this.flames.push({ image, alpha: 0.5, seed: x * 0.7 + y })
  }

  /** 地面铺好以后再加：灯光落在湿漉漉的路面和水里 */
  reflect(layer: Phaser.GameObjects.Container) {
    for (const { image, seed } of this.flames.slice()) {
      const { x, y, displayWidth: w, tintTopLeft: color } = image
      if (y < -190) continue
      const spot = this.footingAt(x)
      const line = waterline[spot]
      const wet = soft(this.scene).setPosition(x, 6).setTint(color).setScale(w / 150, 0.11)
      layer.add(wet)
      // 玉台本来就亮，反光要收着点
      this.flames.push({ image: wet, alpha: spot === 'jade' ? 0.24 : 0.62, seed })
      if (!line) continue
      const under = gleam(this.scene).setPosition(x, line + 2).setTint(color).setScale(0.36 + w / 260, (104 - line) / 130)
      layer.add(under)
      this.flames.push({ image: under, alpha: 0.66, seed })
    }
    layer.add(this.g)
  }

  wheel(ring: Phaser.GameObjects.Image) {
    this.wheels.push(ring)
  }

  private footingAt(x: number) {
    return (this.stretches.find((s) => x < s.to) ?? this.stretches[this.stretches.length - 1]).footing
  }

  draw(time: number, cameraX: number) {
    const [left, right] = [cameraX / ZOOM - 40, (cameraX + VIEW_W) / ZOOM + 40]
    // 灯火轻轻地跳，偶尔暗一下
    for (const { image, alpha, seed } of this.flames) {
      const seen = image.x > left - 120 && image.x < right + 120
      image.setVisible(seen)
      if (seen) image.setAlpha(alpha * (0.86 + Math.sin(time * 0.05 + seed) * 0.08 + Math.sin(time * 0.173 + seed * 2.3) * 0.06))
    }
    for (const { image, y, seed } of this.rockers) image.setY(y + Math.sin(time * 0.022 + seed) * 1.5).setRotation(Math.sin(time * 0.017 + seed * 1.7) * 0.007)
    for (const ring of this.wheels) ring.setRotation(time * 0.0052)
    const { g } = this
    g.clear()
    this.drips(g, time, left, right)
    this.glints(g, time, left, right)
  }

  /** 檐口的水一滴一滴往下掉，落地溅开 */
  private drips(g: G, time: number, left: number, right: number) {
    this.drops.forEach(({ x, y }, i) => {
      if (x < left || x > right) return
      const t = (time * (0.017 + hash(i) * 0.008) + hash(i * 3.7)) % 1
      if (t < 0.86) {
        const k = (t / 0.86) ** 2
        const at = y + (2 - y) * k
        g.lineStyle(1.3, 0xd8ecfa, 0.7).lineBetween(x, at - 3 - k * 8, x, at)
        return
      }
      const s = (t - 0.86) / 0.14
      g.lineStyle(1.1, 0xe4f4ff, 0.8 * (1 - s)).strokeEllipse(x, 4, 3 + s * 11, 1 + s * 2.6)
    })
  }

  /** 桥底下的水光，忽明忽暗地往一边淌 */
  private glints(g: G, time: number, left: number, right: number) {
    const step = 30
    for (let i = Math.floor(left / step); i * step < right; i++) {
      const line = waterline[this.footingAt(i * step)]
      if (!line) continue
      const beat = Math.sin(time * 0.03 + i * 2.3)
      if (beat < 0) continue
      const y = line + 5 + hash(i * 1.3) * 34
      const w = 7 + hash(i * 2.9) * 17
      g.fillStyle(0xe4f8ff, beat * 0.42).fillEllipse(i * step + ((time * 0.12 + i * 7) % step), y, w, 1.5)
    }
  }
}

/** 漂在江上的河灯：纸折的小船托着一点火。越靠近老蜃越稀，都被它吞了 */
export class RiverLamps {
  private list: { lamp: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; wake: Phaser.GameObjects.Image }[]

  constructor(scene: Phaser.Scene, { layer }: Shelf) {
    this.list = Array.from({ length: 17 }, () => {
      const lamp = canvasImage(scene, 'ferry-lamp', 36, 32, 4, (c) => {
        c.strokeStyle = css(0x3a2038)
        c.lineWidth = 1.3
        // 两边的莲瓣，中间一罩纸
        for (const [dx, turn] of [[-9, -0.75], [9, 0.75], [-5, -0.35], [5, 0.35]]) {
          c.save()
          c.translate(18 + dx * 0.5, 26)
          c.rotate(turn)
          c.beginPath()
          c.moveTo(-4, 0)
          c.quadraticCurveTo(-5, -9, 0, -14)
          c.quadraticCurveTo(5, -9, 4, 0)
          c.closePath()
          c.fillStyle = css(0xffc4a0)
          c.fill()
          c.stroke()
          c.restore()
        }
        c.beginPath()
        c.moveTo(12, 24)
        c.lineTo(13.4, 9)
        c.lineTo(22.6, 9)
        c.lineTo(24, 24)
        c.closePath()
        c.fillStyle = css(0xffeab0)
        c.fill()
        c.stroke()
        c.fillStyle = css(0xffffff)
        c.beginPath()
        c.ellipse(18, 18, 2.6, 5, 0, 0, Math.PI * 2)
        c.fill()
        c.beginPath()
        c.ellipse(18, 27, 13, 2.8, 0, 0, Math.PI * 2)
        c.fillStyle = css(0xe88c70)
        c.fill()
        c.stroke()
      }).setOrigin(0.5, 0.86)
      const glow = soft(scene).setTint(WARM)
      const wake = gleam(scene).setTint(0xffc070)
      layer.add([glow, wake, lamp])
      return { lamp, glow, wake }
    })
  }

  draw(time: number, cameraX: number, progress: number) {
    const span = VIEW_W + 160
    this.list.forEach(({ lamp, glow, wake }, n) => {
      const left = 1 - clamp01((progress - 0.42 - (n % 5) * 0.07) * 7)
      for (const image of [lamp, glow, wake]) image.setVisible(left > 0)
      if (left <= 0) return
      const drift = n * 173.7 + time * (0.16 + (n % 4) * 0.05) - cameraX * 0.36
      const x = (((drift % span) + span) % span) - 80
      const y = 404 + ((n * 37) % 22) + Math.sin(time * 0.04 + n * 1.7) * 1.4
      const size = 0.34 + (y - 402) * 0.019
      lamp.setPosition(x, y).setScale(size / 4 * 1.1).setAlpha(left).setRotation(Math.sin(time * 0.03 + n) * 0.06)
      glow.setPosition(x, y - 9 * size).setScale(size * 0.72).setAlpha(left * (0.6 + Math.sin(time * 0.09 + n * 2) * 0.08))
      wake.setPosition(x, y).setScale(size * 0.44, size * 0.3).setAlpha(left * 0.7)
    })
  }
}
