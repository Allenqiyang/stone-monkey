import type Phaser from 'phaser'
import type { World } from '../core/world'
import { CROSSED_LIFE, HIGH_BAND, isRinged, LOW_BAND, PASS_WARN, RING_AT, WYRM_LONG, type Wyrm } from '../core/wyrm'
import { makePart, PART_SCALE } from './art'
import { clamp01, easeOut, lerp, limb, poly, type G, type V } from './draw'

/** 白描的龙和活过来的墨龙各用一套颜色 */
const tones = {
  sketch: { edge: 0x1c1728, skin: 0xeee3cf, belly: 0xfffaf0, fin: 0xb9adc6 },
  ink: { edge: 0x17132a, skin: 0x5a5284, belly: 0xb8aee0, fin: 0xe3bd62 },
}
type Tone = (typeof tones)['ink']
/** 身子分成多少节 */
const JOINTS = 46

/** 从尾巴尖（0）到脖子（1）的粗细 */
const girth = (u: number) => lerp(4, 27, Math.sin(Math.min(1, u * 1.2) * (Math.PI / 2))) * (u > 0.9 ? 1 - (u - 0.9) * 1.6 : 1)

/** 一节节地画身子：先描边，再上皮、肚皮、背鳍和爪子。from 到 to 是画出来的那一段 */
function drawBody(g: G, at: (u: number) => V, facing: number, tone: Tone, from: number, to: number) {
  const us = Array.from({ length: JOINTS + 1 }, (_, i) => i / JOINTS).filter((u) => u >= from && u <= to)
  if (us.length < 2) return
  const spine = us.map((u) => {
    const [a, b] = [at(Math.max(0, u - 0.02)), at(Math.min(1, u + 0.02))]
    const long = Math.max(0.01, Math.hypot(b.x - a.x, b.y - a.y))
    // 背朝上的法线
    const up = { x: ((b.y - a.y) / long) * facing, y: (-(b.x - a.x) / long) * facing }
    return { u, p: at(u), r: girth(u), up }
  })
  for (const { p, r } of spine) g.fillStyle(tone.edge, 1).fillCircle(p.x, p.y, r + 2.6)
  spine.forEach(({ p, r, up, u }, i) => {
    if (i % 3 || u > 0.94) return
    const tip = { x: p.x + up.x * (r + 13) - facing * 9, y: p.y + up.y * (r + 13) }
    const [a, b] = [{ x: p.x - facing * 9 + up.x * r * 0.8, y: p.y + up.y * r * 0.8 }, { x: p.x + facing * 9 + up.x * r * 0.8, y: p.y + up.y * r * 0.8 }]
    poly(g, [{ x: a.x - facing * 2, y: a.y }, { x: tip.x - facing * 2, y: tip.y - 3 }, { x: b.x + facing * 2, y: b.y }], tone.edge)
    poly(g, [a, tip, b], tone.fin)
  })
  for (const { p, r } of spine) g.fillStyle(tone.skin, 1).fillCircle(p.x, p.y, r)
  for (const { p, r, up } of spine) g.fillStyle(tone.belly, 1).fillCircle(p.x - up.x * r * 0.42, p.y - up.y * r * 0.42, r * 0.5)
  // 肚皮上的横纹和背上的鳞
  g.lineStyle(1.6, tone.edge, 0.55)
  for (const { p, r, up } of spine) {
    if (r < 9) continue
    g.lineBetween(p.x - up.x * r * 0.9, p.y - up.y * r * 0.9, p.x - up.x * r * 0.1 + facing * 4, p.y - up.y * r * 0.1)
    g.lineBetween(p.x + up.x * r * 0.75 - facing * 5, p.y + up.y * r * 0.75, p.x + up.x * r * 0.3 + facing * 3, p.y + up.y * r * 0.3)
  }
  for (const u of [0.42, 0.78]) {
    if (u < from || u > to) continue
    const p = at(u)
    const r = girth(u)
    const [knee, paw] = [{ x: p.x + facing * 12, y: p.y + r + 10 }, { x: p.x + facing * 30, y: p.y + r + 20 }]
    for (const [w, color] of [[13, tone.edge], [8, tone.skin]] as const) {
      limb(g, { x: p.x, y: p.y + r * 0.6 }, knee, w, color)
      limb(g, knee, paw, w * 0.86, color)
    }
    for (const a of [-0.5, 0.1, 0.7]) {
      const tip = { x: paw.x + facing * Math.cos(a) * 15, y: paw.y + Math.sin(a) * 13 }
      g.lineStyle(5.4, tone.edge, 1).lineBetween(paw.x, paw.y, tip.x, tip.y)
      g.lineStyle(2.4, tone.fin, 1).lineBetween(paw.x, paw.y, tip.x, tip.y)
    }
  }
}

/** 主页崖壁上的那条：颜色贴着石头，只有一双斗鸡眼看得分明。头在峰顶，尾巴顺着山势往下拖 */
export function cliffDragon(scene: Phaser.Scene) {
  const g = scene.add.graphics()
  const stone: Tone = { edge: 0x5a7294, skin: 0x92aac8, belly: 0xabc0da, fin: 0x6b84a6 }
  drawBody(g, (u) => ({ x: lerp(-WYRM_LONG, -40, u), y: 20 + Math.sin(u * 9.4) * 54 * (1 - u) ** 0.5 }), 1, stone, 0, 1)
  const [head, eyes] = [makePart(scene, 'wyrmHeadInk').setTint(0xc4d6ee).setAlpha(0.7), makePart(scene, 'wyrmCross').setAlpha(0.85)]
  return scene.add.container(0, 0, [g, head, eyes]).setScale(-0.5, 0.5).setRotation(1.2)
}

/** 画龙套装的那条：泥金的身子 */
const gilded: Tone = { edge: 0x4a2c08, skin: 0xe3a83a, belly: 0xfff0b4, fin: 0x3a3260 }

/** 画龙套装：连击满三十下，从身后窜出来横扫过去 */
export class GoldenDragon {
  private g: G
  private head: Phaser.GameObjects.Image
  private eyes: Phaser.GameObjects.Image

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
    this.g = scene.add.graphics()
    this.head = makePart(scene, 'wyrmHeadGold').setVisible(false)
    this.eyes = makePart(scene, 'wyrmLive').setVisible(false)
    layer.add([this.g, this.head, this.eyes])
  }

  draw(world: World, time: number) {
    this.g.clear()
    const n = world.entities.find((o) => o.kind === 'wyrm')
    for (const image of [this.head, this.eyes]) image.setVisible(!!n)
    if (!n) return
    const k = n.age / n.life
    // 从地上腾起来，扫过人头顶，再扎向远处
    const rise = (t: number) => -78 - Math.sin(clamp01(t) * Math.PI) * 62
    const at = (u: number): V => {
      const back = (1 - u) * (WYRM_LONG - 90)
      return { x: n.x - n.facing * (40 + back), y: rise(k - back / 1120) + Math.sin(back * 0.02 + time * 0.4) * 13 + 8 }
    }
    const fade = Math.min(1, n.age / 4, (n.life - n.age) / 5)
    drawBody(this.g, at, n.facing, gilded, 0, 1)
    this.g.setAlpha(fade)
    const tilt = -Math.cos(k * Math.PI) * 0.22 * n.facing
    for (const image of [this.head, this.eyes]) image.setPosition(n.x, rise(k)).setScale(n.facing * PART_SCALE, PART_SCALE).setRotation(tilt).setAlpha(fade)
  }
}

/** 秃笔翁的龙：画在墙上、点歪了散掉，或者点上眼睛满场飞 */
export class InkDragon {
  private g: G
  private head: Phaser.GameObjects.Image
  private eyes: Phaser.GameObjects.Image

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
    this.g = scene.add.graphics()
    this.head = makePart(scene, 'wyrmHead').setVisible(false)
    this.eyes = makePart(scene, 'wyrmCross').setVisible(false)
    layer.add([this.g, this.head, this.eyes])
  }

  draw(world: World, floor: G, sky: G, time: number, alpha: number) {
    this.g.clear()
    const n = world.wyrm
    if (!n || (n.phase === 'crossed' && n.age > CROSSED_LIFE)) {
      this.head.setVisible(false)
      this.eyes.setVisible(false)
      return
    }
    if (n.phase === 'alive') this.fly(n, world, floor, time, alpha)
    else this.hang(n, world, time)
    this.drawRing(n, world, sky, floor, time)
  }

  /** 挂在墙上的那一幅。画到哪显到哪；点歪之后掉头咬一口，再从尾巴开始化掉 */
  private hang(n: Wyrm, world: World, time: number) {
    const crossed = n.phase === 'crossed'
    const shiver = crossed ? Math.sin(time * 0.9) * 2.4 : 0
    const boss = world.enemies.find((e) => e.kind === 'brush')
    // 先一缩，再猛地咬住他的笔杆不放
    const bite = !crossed || !boss ? 0 : n.age < 7 ? -0.28 * (n.age / 7) : easeOut(clamp01((n.age - 7) / 7))
    const hx = lerp(n.x, (boss?.x ?? n.x) - n.facing * 62, bite) + shiver
    const hy = lerp(n.y, (boss?.y ?? 0) - 168, bite)
    const neck = { x: hx - n.facing * 40, y: hy + 20 }
    const at = (u: number): V => ({
      x: lerp(n.x - n.facing * WYRM_LONG, neck.x, u),
      y: lerp(-96, neck.y, u ** 1.4) + Math.sin(u * 8.2 + 0.6 + time * (crossed ? 0.2 : 0.012)) * 36 * (1 - u) ** 0.4 * Math.min(1, u * 5),
    })
    const gone = crossed ? clamp01((n.age - 40) / (CROSSED_LIFE - 52)) : 0
    drawBody(this.g, at, n.facing, crossed ? tones.ink : tones.sketch, gone, n.drawn)
    const shown = n.drawn > 0.93
    const fade = crossed ? clamp01((CROSSED_LIFE - n.age) / 14) : clamp01((n.drawn - 0.93) / 0.06)
    this.place(this.head.setTexture(crossed ? 'wyrmHeadInk' : 'wyrmHead'), hx, hy, n.facing, bite * 0.12, shown, fade)
    this.place(this.eyes.setTexture('wyrmCross'), hx, hy, n.facing, bite * 0.12, crossed, fade)
  }

  /** 活过来的墨龙：先在场边闪两点金光，再一头扎过去 */
  private fly(n: Wyrm, world: World, floor: G, time: number, alpha: number) {
    const band = n.high ? HIGH_BAND : LOW_BAND
    const mid = (band.top + band.bottom) / 2
    if (n.age <= PASS_WARN) {
      this.head.setVisible(false)
      this.eyes.setVisible(false)
      this.warn(n, world, floor, time)
      return
    }
    // 逻辑帧之间按速度补上，飞得快，不补会一顿一顿的
    const hx = n.x + n.facing * (alpha - 1) * 28
    const wave = (x: number) => Math.sin(x * 0.016 - time * 0.36) * 13
    const at = (u: number): V => {
      const x = hx - n.facing * (44 + (1 - u) * (WYRM_LONG - 60))
      return { x, y: mid + wave(x) * (1 - u * 0.6) + 4 }
    }
    drawBody(this.g, at, n.facing, tones.ink, 0, 1)
    this.place(this.head.setTexture('wyrmHeadInk'), hx - n.facing * 26, mid - 6, n.facing, Math.sin(time * 0.36) * 0.06, true, 1)
    this.place(this.eyes.setTexture('wyrmLive'), hx - n.facing * 26, mid - 6, n.facing, Math.sin(time * 0.36) * 0.06, true, 1)
  }

  /** 要从哪边、哪个高度飞过来：低飞贴着地，高飞的带子底下能站人 */
  private warn(n: Wyrm, world: World, g: G, time: number) {
    const k = n.age / PASS_WARN
    const { top, bottom } = n.high ? HIGH_BAND : LOW_BAND
    const [lo, hi] = [world.minX - 60, world.maxX + 60]
    g.fillStyle(0xff4a36, 0.08 + 0.16 * k).fillRect(lo, top, hi - lo, bottom - top)
    g.lineStyle(2.4, 0xff4a36, 0.4 + 0.5 * k).lineBetween(lo, top, hi, top).lineBetween(lo, bottom, hi, bottom)
    const mid = (top + bottom) / 2
    const step = 86
    for (let i = 0; i < (hi - lo) / step; i++) {
      const x = n.facing > 0 ? lo + i * step : hi - i * step
      const lit = (time * 0.4 - i) % 7
      g.lineStyle(6, 0xffe14d, lit >= 0 && lit < 2.4 ? 0.95 : 0.2)
      g.lineBetween(x, mid - 17, x + n.facing * 19, mid).lineBetween(x + n.facing * 19, mid, x, mid + 17)
    }
    // 场边先亮起两点金睛
    const ex = n.facing > 0 ? world.minX + 26 : world.maxX - 26
    const glow = easeOut(clamp01(k * 2)) * (0.75 + Math.sin(time * 0.8) * 0.25)
    for (const [dx, r] of [[0, 9], [22, 7]]) {
      g.fillStyle(0xffb52e, 0.35 * glow).fillCircle(ex + n.facing * dx, mid - 6, r * 2.6)
      g.fillStyle(0xfff0a8, glow).fillEllipse(ex + n.facing * dx, mid - 6, r * 2, r * 1.2)
    }
  }

  /** 点睛：先蓄墨，再亮起一圈金环往里收，收到头就落笔。脚下画个箭头，提醒在这儿起跳 */
  private drawRing(n: Wyrm, world: World, sky: G, floor: G, time: number) {
    const e = world.enemies.find((o) => o.act === 'dot' && o.state === 'idle')
    if (!e || n.phase !== 'sketch' || e.actFrame > e.windup) return
    const k = e.actFrame / e.windup
    if (!isRinged(e)) {
      const t = clamp01(k / RING_AT)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + time * 0.1
        const r = (1 - ((t * 2 + i / 9) % 1)) * 74
        sky.fillStyle(0x2b2546, 0.85 * t).fillCircle(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r * 0.8, 5 - (r / 74) * 2.4)
      }
      return
    }
    const t = (k - RING_AT) / (1 - RING_AT)
    const r = lerp(74, 15, t)
    const blink = 0.75 + Math.sin(time * (0.5 + t)) * 0.25
    sky.fillStyle(0xffd75e, 0.13 + 0.12 * t).fillCircle(n.x, n.y, r)
    sky.lineStyle(12, 0x3d1f08, 0.8).strokeCircle(n.x, n.y, r)
    sky.lineStyle(5, 0xffd75e, blink).strokeCircle(n.x, n.y, r)
    sky.lineStyle(2, 0xfffbe0, blink).strokeCircle(n.x, n.y, r)
    sky.lineStyle(7, 0x3d1f08, 0.8).strokeCircle(n.x, n.y, 15).lineStyle(3, 0xffd75e, 1).strokeCircle(n.x, n.y, 15)
    const bob = Math.sin(time * 0.35) * 5
    floor.fillStyle(0xffd75e, 0.22).fillEllipse(n.x, 4, 96, 18)
    for (const [w, color] of [[17, 0x7a4a10], [13, 0xffe14d]] as const) poly(sky, [{ x: n.x - w, y: -26 + bob }, { x: n.x, y: -26 - w * 1.2 + bob }, { x: n.x + w, y: -26 + bob }], color, 0.95)
  }

  private place(image: Phaser.GameObjects.Image, x: number, y: number, facing: number, tilt: number, visible: boolean, alpha: number) {
    image.setVisible(visible && alpha > 0.02).setPosition(x, y).setScale(facing * PART_SCALE, PART_SCALE).setRotation(tilt * facing).setAlpha(alpha)
  }
}
