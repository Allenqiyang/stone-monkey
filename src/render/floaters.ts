import Phaser from 'phaser'
import { anchorAt } from '../core/ai'
import type { Item } from '../core/gear'
import type { Treat } from '../core/state'
import { PILLAR_FALL, type World } from '../core/world'
import { gearKey, makePart } from './art'
import { clamp01, lerp, type G } from './draw'
import { gradeGlow, shotLooks } from './looks'

type Img = Phaser.GameObjects.Image

const ROOT_LIFE = 34

/** 画这一帧需要知道的东西 */
export interface Frame {
  time: number
  /** 渲染插值进度，以及插值后的玩家位置 */
  alpha: number
  px: number
  py: number
  /** 小怪上一逻辑帧的位置，和瞬移时不做插值的取值 */
  enemies: Map<number, { x: number; y: number }>
  near: (from: number, to: number) => number
  shadows: G
  overlay: G
}

/** 场上飞着、掉着、冒出来的东西。图片按需添加，用完藏起来下次再用 */
export class Floaters {
  /** 缠在玩家脚上的那一丛 */
  readonly shackle: Img
  private pillars: Img[] = []
  private orbs: Img[] = []
  /** 破土而出的树根 */
  private roots: { image: Img; age: number }[] = []
  private waves: Img[] = []
  private peaches: Img[] = []
  private dews: Img[] = []
  private loot: { beam: Img; icon: Img }[] = []
  /** 抛出去的铁锚 */
  private anchors: Img[] = []

  constructor(
    private scene: Phaser.Scene,
    private world: World,
    private air: Phaser.GameObjects.Container,
    layers: { roots: Phaser.GameObjects.Container; pillars: Phaser.GameObjects.Container },
  ) {
    this.shackle = makePart(scene, 'snare').setVisible(false)
    for (let i = 0; i < 4; i++) {
      const image = makePart(scene, 'snare').setVisible(false)
      layers.roots.add(image)
      this.roots.push({ image, age: ROOT_LIFE })
    }
    for (let i = 0; i < 2; i++) this.pillars.push(makePart(scene, 'pillar').setVisible(false))
    layers.pillars.add(this.pillars)
  }

  /** 树根从 x 处破土而出 */
  erupt(x: number) {
    const root = this.roots.reduce((a, b) => (a.age > b.age ? a : b))
    root.age = 0
    root.image.setPosition(x, 4)
  }

  tick() {
    for (const root of this.roots) if (root.age < ROOT_LIFE) root.age++
  }

  draw(now: Frame) {
    this.drawAnchors(now)
    this.drawShots(now)
    this.drawWaves(now)
    this.drawTreats(now, 'peach', this.peaches, this.world.peaches)
    this.drawTreats(now, 'dew', this.dews, this.world.dews)
    this.drawLoot(now)
    this.drawRoots(now)
    this.drawPillars(now)
  }

  /** 抛出去的铁锚和绷直的铁链 */
  private drawAnchors({ time, overlay, enemies, near }: Frame) {
    const list = this.world.enemies.filter((e) => anchorAt(e))
    while (this.anchors.length < list.length) {
      const image = makePart(this.scene, 'anchor')
      this.anchors.push(image)
      this.air.add(image)
    }
    const g = overlay
    this.anchors.forEach((image, i) => {
      const e = list[i]
      image.setVisible(!!e)
      if (!e) return
      const at = anchorAt(e)!
      const x = at.x + near(enemies.get(e.id)?.x ?? e.x, e.x) - e.x
      const hand = e.x + e.facing * 52
      const tail = x - e.facing * 40
      const links = Math.max(1, Math.floor(Math.abs(tail - hand) / 11))
      for (let n = 0; n <= links; n++) {
        const t = n / links
        const lx = lerp(hand, tail, t)
        const ly = lerp(e.y - 62, at.y, t) + Math.sin(t * Math.PI) * (e.reeling ? 2 : 12)
        g.lineStyle(4.4, 0x1c1728, 1).strokeEllipse(lx, ly, 10, n % 2 ? 4 : 8)
        g.lineStyle(2, 0xc98a5a, 1).strokeEllipse(lx, ly, 10, n % 2 ? 4 : 8)
      }
      image.setPosition(x, at.y).setScale((e.facing * 1) / 5, 1 / 5).setRotation(Math.sin(time * 0.5) * 0.08)
    })
  }

  /** 钟浪和潮头都是贴地推进的一道浪 */
  private drawWaves({ time, alpha }: Frame) {
    const list = this.world.shots.filter((s) => s.wave)
    while (this.waves.length < list.length) {
      const image = makePart(this.scene, 'waveCrest')
      this.waves.push(image)
      this.air.add(image)
    }
    const base = 1 / 5
    this.waves.forEach((image, i) => {
      const s = list[i]
      image.setVisible(!!s)
      if (!s) return
      const grow = Math.min(1, s.age / 8) * base
      image.setTexture(s.act === 'surge' ? 'tideCrest' : 'waveCrest').setPosition(s.x - s.vx * (1 - alpha), 4).setScale(Math.sign(s.vx) * grow, grow * (1 + Math.sin(time * 0.5) * 0.08))
    })
  }

  /** 掉落的装备：图标浮在一道光柱里，品质越高光柱越亮 */
  private drawLoot({ time }: Frame) {
    const list = this.world.loot
    while (this.loot.length < list.length) {
      const beam = this.scene.add.image(0, 0, 'light_03').setBlendMode(Phaser.BlendModes.ADD).setOrigin(0.5, 0.78)
      const icon = makePart(this.scene, gearKey('weapon', 'shroom'))
      this.air.add([beam, icon])
      this.loot.push({ beam, icon })
    }
    this.loot.forEach(({ beam, icon }, i) => {
      const n = list[i]
      beam.setVisible(!!n)
      icon.setVisible(!!n)
      if (!n) return
      const item: Item = n.item
      const pulse = 1 + Math.sin(time * 0.09 + n.id) * 0.12
      icon.setTexture(gearKey(item.slot, item.theme)).setPosition(n.x, n.y - 14 + Math.sin(time * 0.07 + n.id) * 3).setScale((1 / 5) * 0.82)
      beam.setPosition(n.x, n.y + 10).setTint(gradeGlow[item.rarity]).setAlpha((0.16 + item.rarity * 0.09) * pulse).setScale(0.11, (0.42 + item.rarity * 0.16) * pulse)
    })
  }

  /** 仙桃和玉露 */
  private drawTreats({ time }: Frame, key: 'peach' | 'dew', images: Img[], list: Treat[]) {
    while (images.length < list.length) {
      const image = makePart(this.scene, key)
      images.push(image)
      this.air.add(image)
    }
    images.forEach((image, i) => {
      const n = list[i]
      image.setVisible(!!n)
      if (n) image.setPosition(n.x, n.y - 22 + Math.sin(time * 0.08) * 4).setScale((1 / 5) * (1.3 + Math.sin(time * 0.1) * 0.06))
    })
  }

  private drawShots({ time, alpha }: Frame) {
    const shots = this.world.shots.filter((s) => !s.wave)
    while (this.orbs.length < shots.length) {
      const orb = makePart(this.scene, 'orb')
      this.orbs.push(orb)
      this.air.add(orb)
    }
    const base = 1 / 5
    this.orbs.forEach((orb, i) => {
      const s = shots[i]
      orb.setVisible(!!s)
      if (!s) return
      // 按速度回推，得到与角色一致的插值位置
      const back = 1 - alpha
      const pulse = base * (1 + Math.sin(time * 0.4 + s.id) * 0.08)
      const look = s.reflected ? null : shotLooks[s.act]
      orb.setTexture(s.feather ? 'featherShot' : s.reflected ? 'orbGold' : (look?.key ?? 'orb'))
      orb.setPosition(s.x - s.vx * back, s.y - s.vy * back).setScale(s.vx < 0 ? -pulse : pulse, pulse).setRotation(0)
      // 花瓣和羽刃朝着飞行方向
      // 圆纸鸢一左一右地晃着飘下来，判定还是直的
      if (look?.key === 'discShot') orb.setPosition(orb.x + Math.sin(time * 0.13 + s.id) * 5, orb.y).setScale(base * 0.92).setRotation(Math.sin(time * 0.13 + s.id + 0.8) * 0.36)
      if (s.feather || look?.key === 'petalShot') orb.setScale(pulse).setRotation(Math.atan2(s.vy, s.vx))
    })
  }

  private drawRoots({ time, px, py }: Frame) {
    const base = 1 / 5
    for (const { image, age } of this.roots) {
      image.setVisible(age < ROOT_LIFE)
      if (age >= ROOT_LIFE) continue
      const rise = age < 6 ? age / 6 : clamp01((ROOT_LIFE - age) / 12)
      image.setScale(base * (0.8 + rise * 0.2), base * 1.1 * rise)
    }
    const { rooted } = this.world.player
    this.shackle.setVisible(rooted > 0)
    // 快挣脱时抖得更厉害
    if (rooted > 0) this.shackle.setPosition(px + Math.sin(time * 1.3) * (rooted < 35 ? 2.4 : 0.8), py + 5).setScale(base * 0.78, base * 0.62)
  }

  private drawPillars({ shadows }: Frame) {
    const list = this.world.entities.filter((n) => n.kind === 'pillar')
    this.pillars.forEach((image, i) => {
      const n = list[i]
      image.setVisible(!!n && n.age >= 0)
      if (!n) return
      // 落点预警圈
      const warn = clamp01((n.age + 14) / 14)
      if (n.age < PILLAR_FALL) shadows.fillStyle(0xffb347, 0.4 * warn).fillEllipse(n.x, 3, 190 * n.scale * warn, 22 * warn)
      const fall = clamp01(n.age / PILLAR_FALL) ** 2.2
      const fade = clamp01((n.life - n.age) / 12)
      image.setPosition(n.x, lerp(-760, 6, fall)).setScale(0.2 * 1.45 * n.scale, 0.2).setAlpha(fade)
    })
  }
}
