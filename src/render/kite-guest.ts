import type Phaser from 'phaser'
import { DISCS_ON_BODY } from '../core/kite'
import { makePart, PART_SCALE } from './art'
import { clamp01, easeOut, lerp, type G, type V } from './draw'
import { standing } from './enemy'
import { FONT } from './hud'
import { slips } from './slips'

/** 平时停在线桩斜上方哪里，画成打架时的几成大 */
const PERCH = { x: -26, y: -226 }
const SIZE = 0.55
/** 线轮的轴心，和线从哪里牵出去 */
const WHEEL = { y: -62, r: 28 }
/** 身子两节之间隔多远；越往后越小 */
const JOINT = 15
const taper = (i: number) => 1.06 - (i / DISCS_ON_BODY) * 0.36
const discKeys = ['kiteDiscRed', 'kiteDiscGold', 'kiteDiscBlue']
/** 翻一个跟头：多少帧、圈子多大 */
const FLIP = 58
const LOOP = 54
/** 隔多久自己起一阵风，打个转 */
const GUSTY = 1500
/** 纸条：跟头翻到哪一帧抖出来、飘多久、停下给人看多久、一共多久收走 */
const SHED = 34
const DRIFT = 84
const SHOWN = 360
/** 纸条最后停在线桩旁边的哪里，一个字占多高 */
const REST = { x: 92, y: -118 }
const GLYPH = 21

/** 来听瀑崖做客的断线鸢。这回有人牵着了：线桩上的轮子放着线，它飘在上头 */
export class KiteGuest {
  private head: Phaser.GameObjects.Container
  private bits: { image: Phaser.GameObjects.Image; key: string; rot: number }[]
  private discs: Phaser.GameObjects.Image[]
  private wheel: Phaser.GameObjects.Image
  private slip: Phaser.GameObjects.Container
  private sheet: G
  private text: Phaser.GameObjects.Text
  private g: G
  private joints: V[]
  /** 龙头正中在哪，跟头翻到第几帧，-1 是没在翻 */
  private at: V
  private flip = -1
  /** 这一回翻跟头带不带纸条；纸条出来多少帧、从哪里飘下来 */
  private asked = false
  private slipAge = SHOWN
  private from: V = { x: 0, y: 0 }
  private said = -1
  private time = 0

  /** back 在角色后面，front 和名牌同层。x 是线桩的位置 */
  constructor(scene: Phaser.Scene, back: Phaser.GameObjects.Container, front: Phaser.GameObjects.Container, private x: number, resolution: number) {
    this.at = { x: x + PERCH.x, y: PERCH.y }
    this.g = scene.add.graphics()
    this.wheel = makePart(scene, 'winchWheel').setPosition(x, WHEEL.y)
    this.joints = Array.from({ length: DISCS_ON_BODY + 1 }, (_, i) => ({ x: this.at.x + 22 + i * JOINT * 0.9, y: this.at.y + i * 5 }))
    this.discs = this.joints.map((_, i) => makePart(scene, i === DISCS_ON_BODY ? 'kiteTail' : discKeys[i % discKeys.length]))
    // 头用的就是打架时那一套零件，原点挪到正中，翻跟头才绕得圆
    this.bits = standing('kite').map(({ key, x: bx, y: by, rot = 0, sx = 1, sy = 1, dark }) => {
      const turn = (rot * Math.PI) / 180
      return { key, rot: turn, image: makePart(scene, key).setPosition(bx, by + 48).setRotation(turn).setScale(PART_SCALE * sx, PART_SCALE * sy).setTint(dark ? 0xb4accc : 0xffffff) }
    })
    this.head = scene.add.container(this.at.x, this.at.y, this.bits.map((b) => b.image))
    back.add([this.g, this.wheel, ...[...this.discs].reverse(), this.head])

    this.sheet = scene.add.graphics()
    this.text = scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '18px', fontStyle: 'bold', color: '#2b2018', align: 'center' }).setOrigin(0.5).setResolution(resolution)
    this.slip = scene.add.container(0, 0, [this.sheet, this.text]).setVisible(false)
    front.add(this.slip)
  }

  /** 放放线：翻个跟头，抖下来一张纸条。不和上一张重样。正翻着的时候不理人 */
  play(): boolean {
    if (this.flip >= 0) return false
    this.flip = 0
    this.asked = true
    const step = 1 + Math.floor(Math.random() * (slips.length - 1))
    this.said = this.said < 0 ? Math.floor(Math.random() * slips.length) : (this.said + step) % slips.length
    return true
  }

  /** 上一张写的是什么 */
  get words() {
    return slips[this.said] ?? ''
  }

  tick() {
    const { time } = this
    this.time++
    if (this.flip < 0 && time % GUSTY === GUSTY - 1) {
      this.flip = 0
      this.asked = false
    }
    if (this.flip >= 0) {
      if (this.asked && this.flip === SHED) this.shed()
      if (++this.flip >= FLIP) this.flip = -1
    }
    if (this.slipAge < SHOWN) this.slipAge++

    const k = this.turned
    const home = { x: this.x + PERCH.x + Math.sin(time * 0.013) * 12, y: PERCH.y + Math.sin(time * 0.021 + 1) * 9 }
    // 头朝左飞，往后仰着翻上去，再绕回原地
    this.at = { x: home.x + Math.sin(k * Math.PI * 2) * LOOP, y: home.y - (1 - Math.cos(k * Math.PI * 2)) * LOOP * 0.42 }
    this.follow()
  }

  /** 跟头翻了几成，两头慢中间快 */
  private get turned() {
    const t = clamp01(this.flip / FLIP)
    return this.flip < 0 ? 0 : t * t * (3 - 2 * t)
  }

  /** 第一节跟着头，后面一节跟着一节。平常的风把身子往右边吹 */
  private follow() {
    const { time } = this
    const a = this.turned * Math.PI * 2
    this.joints.forEach((n, i) => {
      const lead = i === 0 ? { x: this.at.x + Math.cos(a) * 18, y: this.at.y + Math.sin(a) * 18 } : this.joints[i - 1]
      n.x += 0.62
      n.y += 0.34 + Math.sin(time * 0.055 - i * 0.55) * 0.62
      const [dx, dy] = [n.x - lead.x, n.y - lead.y]
      const far = Math.hypot(dx, dy) || 1
      const want = (i === 0 ? 13 : JOINT) * taper(i)
      const pull = far > want ? want / far : lerp(1, want / far, 0.3)
      n.x = lead.x + dx * pull
      n.y = Math.min(-12, lead.y + dy * pull)
    })
  }

  private shed() {
    this.slipAge = 0
    this.from = { ...this.at }
    const { words } = this
    const tall = words.length * GLYPH + 26
    this.text.setText([...words].join('\n')).setLineSpacing(GLYPH - 22)
    this.sheet.clear()
    this.sheet.fillStyle(0x2b2018, 1).fillRect(-17.6, -tall / 2 - 1.6, 35.2, tall + 3.2).fillStyle(0xfbf0d6, 1).fillRect(-16, -tall / 2, 32, tall)
    this.sheet.fillStyle(0xd8432f, 1).fillRect(-16, -tall / 2, 32, 6).fillRect(-16, tall / 2 - 6, 32, 6).lineStyle(1, 0xc79a4b, 1).strokeRect(-12.5, -tall / 2 + 9, 25, tall - 18)
  }

  draw() {
    const { g, time, at, x } = this
    const a = this.turned * Math.PI * 2
    const busy = this.flip >= 0
    this.wheel.rotation -= busy ? 0.24 : 0.006 + Math.max(0, Math.sin(time * 0.013)) * 0.01
    this.head.setPosition(at.x, at.y).setScale(-SIZE, SIZE).setRotation(Math.sin(time * 0.03) * 0.05 + a)
    for (const { image, key, rot } of this.bits) {
      if (key === 'kiteWhisker') image.setRotation(rot + Math.sin(time * 0.09) * 0.2)
      else if (key === 'kiteBeard') image.setRotation(rot + Math.sin(time * 0.07) * 0.1)
      else if (key === 'kiteMane') image.setRotation(rot + Math.sin(time * 0.06) * 0.05)
      // 翻跟头的时候乐得张开嘴
      else if (key === 'kiteJaw') image.setRotation(rot + (busy ? 0.34 : 0.04 + Math.sin(time * 0.02) * 0.03))
    }
    this.discs.forEach((image, i) => {
      const n = this.joints[i]
      const lead = this.joints[i - 1] ?? at
      const angle = Math.atan2(lead.y - n.y, lead.x - n.x)
      const back = Math.abs(angle) > Math.PI / 2
      const k = PART_SCALE * SIZE * taper(i)
      image.setPosition(n.x, n.y).setRotation(back ? angle + Math.PI : angle).setScale(k * (0.86 + Math.sin(time * 0.08 - i * 0.7) * 0.12) * (back ? -1 : 1), k)
    })

    g.clear()
    // 落在草坡上的影子：飞得越高越淡
    g.fillStyle(0x1c2a28, 0.2).fillEllipse(at.x + 6, 6, 66, 9)
    for (let i = 2; i < DISCS_ON_BODY; i += 3) g.fillStyle(0x1c2a28, 0.1).fillEllipse(this.joints[i].x, 6, 34, 6)
    this.string(g, { x: x - WHEEL.r * 0.4, y: WHEEL.y - WHEEL.r * 0.92 }, { x: at.x - 4, y: at.y + 20 })
    this.drawSlip()
  }

  /** 从线轮牵到脖子底下的线，稍微坠着一点 */
  private string(g: G, a: V, b: V) {
    const sag = 13 + Math.sin(this.time * 0.03) * 4
    for (const [width, color] of [[3.4, 0x4a3040], [1.7, 0xfff2d0]] as const) {
      g.lineStyle(width, color, 1)
      let [px, py] = [a.x, a.y]
      for (let i = 1; i <= 14; i++) {
        const t = i / 14
        const [nx, ny] = [lerp(a.x, b.x, t) + Math.sin(t * Math.PI) * sag, lerp(a.y, b.y, t) + Math.sin(t * Math.PI) * sag * 0.5]
        g.lineBetween(px, py, nx, ny)
        ;[px, py] = [nx, ny]
      }
    }
  }

  private drawSlip() {
    const { slip, slipAge: age, time, x } = this
    slip.setVisible(age > 0 && age < SHOWN)
    if (!slip.visible) return
    const t = clamp01(age / DRIFT)
    // 左一下右一下地飘下来，越到后面摆得越小
    const sway = Math.sin(t * Math.PI * 3.2) * (1 - t)
    const gone = clamp01((SHOWN - age) / 22)
    slip.setPosition(lerp(this.from.x, x + REST.x, easeOut(t)) + sway * 46, lerp(this.from.y, REST.y, t) + Math.sin(time * 0.05) * 3 * t + (1 - gone) * 40)
    slip.setRotation(sway * 0.7 + Math.sin(time * 0.045) * 0.03).setScale(lerp(0.5, 1, t)).setAlpha(Math.min(1, age / 8) * gone)
  }
}
