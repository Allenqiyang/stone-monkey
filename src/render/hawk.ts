import type Phaser from 'phaser'
import { attackPhase } from '../core/ai'
import { STOOP_LOCK } from '../core/attacks'
import type { Enemy } from '../core/enemies'
import { handOf, stringOf } from '../core/flyer'
import type { World } from '../core/world'
import { makePart, PART_SCALE } from './art'
import { clamp01, lerp, type G } from './draw'

/** 断了线、没人牵了的纸鹰，打着转飘走 */
interface Stray {
  x: number
  y: number
  dir: number
  age: number
}
const STRAY_LIFE = 150

/** 牵线童放的纸鹰，和手里牵着的那条线 */
export class HawkKites {
  private images: Phaser.GameObjects.Image[] = []
  private strays: Stray[] = []
  /** 牵线套装：跟着石猴的那只 */
  private pet: Phaser.GameObjects.Image | null = null
  private petLast: { x: number; y: number } | null = null
  /** 上一逻辑帧里各只鹰在哪，用来插值 */
  private last = new Map<number, { x: number; y: number }>()

  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Container) {}

  /** 线断了，从这里飘走 */
  loose(x: number, y: number, dir: number) {
    this.strays.push({ x, y, dir, age: 0 })
  }

  /** 换场地时，还在飘的不带过去 */
  clear() {
    this.strays = []
  }

  /** 逻辑帧推进之前调用 */
  remember(world: World) {
    const { hawk } = world.craft
    this.petLast = hawk && { x: hawk.x, y: hawk.y }
    this.last.clear()
    for (const e of world.enemies) if (e.hawk) this.last.set(e.id, { x: e.hawk.x, y: e.hawk.y })
  }

  tick() {
    for (const n of this.strays) {
      n.age++
      n.x += n.dir * (1.4 + n.age * 0.045)
      n.y -= 0.6 + n.age * 0.022
    }
    this.strays = this.strays.filter((n) => n.age < STRAY_LIFE)
  }

  private image(i: number) {
    if (!this.images[i]) this.layer.add((this.images[i] = makePart(this.scene, 'hawk')))
    return this.images[i].setVisible(true).setAlpha(1)
  }

  draw(g: G, world: World, time: number, alpha: number) {
    let n = 0
    for (const e of world.enemies) {
      if (!e.hawk || e.state === 'dead') continue
      const from = this.last.get(e.id) ?? e.hawk
      const [x, y] = [lerp(from.x, e.hawk.x, alpha), lerp(from.y, e.hawk.y, alpha)]
      this.string(g, e, x, y, time)
      this.pose(this.image(n++), e, x, y, time)
    }
    for (const s of this.strays) {
      const flap = Math.sin(time * 0.16 + s.x * 0.01)
      this.image(n++).setTexture('hawk').setPosition(s.x, s.y + flap * 6).setRotation(s.dir * 0.5 + flap * 0.4).setScale(PART_SCALE * (0.8 + 0.12 * flap), PART_SCALE * 0.8).setAlpha(1 - clamp01((s.age - STRAY_LIFE + 50) / 50))
    }
    for (; n < this.images.length; n++) this.images[n].setVisible(false)
    this.drawPet(g, world, time, alpha)
  }

  /** 石猴自己的纸鹰：小一圈，颜色偏金，细线牵在手里。和牵线童的一眼分得开 */
  private drawPet(g: G, world: World, time: number, alpha: number) {
    const h = world.craft.hawk
    this.pet?.setVisible(!!h)
    if (!h) return
    if (!this.pet) this.layer.add((this.pet = makePart(this.scene, 'hawk')))
    const from = this.petLast ?? h
    const [x, y] = [lerp(from.x, h.x, alpha), lerp(from.y, h.y, alpha)]
    const { player: p } = world
    const diving = h.act === 'dive'
    const hand = { x: p.x + p.facing * 8, y: p.y - 44 }
    for (const [width, color] of [[2.6, 0x1c1728], [1.2, 0xffe9a8]] as const) g.lineStyle(width, color, 0.75).lineBetween(hand.x, hand.y, x, y)
    const flap = Math.sin(time * 0.2)
    const size = PART_SCALE * 0.66
    this.pet
      .setVisible(true)
      .setTexture(diving ? 'hawkDive' : 'hawk')
      .setPosition(x, y)
      // 扑的时候嘴尖朝着去的方向
      .setRotation(diving && this.petLast ? Math.atan2(h.y - this.petLast.y, h.x - this.petLast.x) - Math.PI / 2 : flap * 0.08)
      .setScale(size * (diving ? 1 : 1 + flap * 0.1), size)
      .setTint(0xffe6a0)
  }

  private pose(image: Phaser.GameObjects.Image, e: Enemy, x: number, y: number, time: number) {
    const now = e.act === 'stoop' ? attackPhase(e) : null
    const diving = now?.phase === 'active' || now?.phase === 'recovery'
    // 锁定之后收紧翅膀，眼看着就要扎下来
    const ready = now?.phase === 'windup' && e.windup - e.actFrame <= STOOP_LOCK
    const flap = Math.sin(time * (ready ? 0.7 : 0.18) + e.id)
    image
      .setTexture(diving ? 'hawkDive' : 'hawk')
      // 扎进地里时嘴尖正好埋住一截，身子一扭一扭地拔
      .setPosition(x, diving ? y - 32 : y)
      .setRotation(now?.phase === 'recovery' ? Math.sin(time * 0.6) * 0.14 : diving ? 0 : flap * 0.06)
      .setScale(PART_SCALE * (diving ? 1 : ready ? 0.72 + flap * 0.04 : 1 + flap * 0.07), PART_SCALE)
      .setTint(ready && time % 6 < 3 ? 0xff9c8c : 0xffffff)
  }

  /** 从线拐牵到鹰身上的线。割得断的那一截画得更亮，还有光点顺着跑 */
  private string(g: G, e: Enemy, x: number, y: number, time: number) {
    const hand = handOf(e)
    const cuttable = stringOf(e) !== null
    const sag = Math.min(16, Math.hypot(x - hand.x, y - hand.y) * 0.05)
    const at = (k: number) => ({ x: lerp(hand.x, x, k), y: lerp(hand.y, y, k) + Math.sin(k * Math.PI) * sag })
    for (const [width, color, a] of [[cuttable ? 5 : 3.4, 0x1c1728, 0.7], [cuttable ? 2.6 : 1.5, 0xfff3d8, 1]] as const) {
      g.lineStyle(width, color, a)
      for (let i = 0; i < 12; i++) {
        const [p, q] = [at(i / 12), at((i + 1) / 12)]
        g.lineBetween(p.x, p.y, q.x, q.y)
      }
    }
    if (!cuttable) return
    for (let i = 0; i < 3; i++) {
      const p = at(0.14 + ((time * 0.014 + i / 3) % 1) * 0.72)
      g.fillStyle(0xffe14d, 0.95).fillCircle(p.x, p.y, 3.4)
    }
  }
}
