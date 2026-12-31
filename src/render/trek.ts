import type Phaser from 'phaser'
import { CHASE_FADE, FLOCK_SPOTS } from '../core/chase'
import type { StationId } from '../core/stage'
import type { Chase, World } from '../core/world'
import { makePart, PART_SCALE } from './art'
import { clamp01, lerp, type G } from './draw'
import { Plates } from './plates'
import { hash } from './scenery/paint'
import { Tags } from './tags'

const signKeys: Partial<Record<StationId, string>> = { low: 'signLow', high: 'signHigh' }
/** 散开的竹片和散鸢落地要多久 */
const SHATTER = 46

/** 按需要的数量备着一批贴图，用不着的藏起来 */
class Pool {
  private list: Phaser.GameObjects.Image[] = []
  private used = 0
  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Container, private key: string) {}
  begin() { this.used = 0 }
  take(x: number, y: number, scale = 1, rot = 0, alpha = 1) {
    let image = this.list[this.used]
    if (!image) {
      image = makePart(this.scene, this.key)
      this.list.push(image)
      this.layer.add(image)
    }
    this.used++
    return image.setVisible(true).setPosition(x, y).setScale(PART_SCALE * scale).setRotation(rot).setAlpha(alpha)
  }
  end() { for (const image of this.list.slice(this.used)) image.setVisible(false) }
}

/** 纸鸢岭才有的东西：岔路口的路牌、妖将的词条，还有追逐时的黑风、竹篱、散鸢和风铃 */
export class Trek {
  private plates: Plates
  private tags: Tags
  private signs: { id: StationId; image: Phaser.GameObjects.Image }[]
  private fences: Pool
  private slats: Pool
  private strays: Pool
  private bells: Pool
  private time = 0
  /** 路牌亮到几成 */
  private lit = 0
  /** 黑风此刻多浓：跑远了就淡，跑完慢慢散 */
  private gloom = 0

  constructor(scene: Phaser.Scene, back: Phaser.GameObjects.Container, air: Phaser.GameObjects.Container, front: Phaser.GameObjects.Container, private world: World, resolution: number) {
    const { stations = [] } = world.stage
    this.signs = stations.map(({ id, x }) => {
      const image = makePart(scene, signKeys[id]!).setPosition(x, 5)
      back.add(image)
      return { id, image }
    })
    this.plates = new Plates(scene, front, stations.map((station) => ({ station, y: -164 })), resolution)
    this.tags = new Tags(scene, front, world, resolution)
    this.fences = new Pool(scene, back, 'chaseFence')
    this.slats = new Pool(scene, air, 'fenceSlat')
    this.strays = new Pool(scene, air, 'strayKite')
    this.bells = new Pool(scene, air, 'windBell')
  }

  tick() {
    this.time++
    this.lit = lerp(this.lit, this.world.fork ? 1 : 0, 0.08)
    this.plates.tick(this.world.station)
  }

  /** ground 画在地面上，wall 挡住布景但在角色后面，over 盖在角色上面，front 与名牌同层。left 是镜头左缘 */
  draw(ground: G, wall: G, over: G, front: G, left: number, span: number) {
    const { world, time, lit } = this
    const { fork, run, chase } = world
    // 没清完第一段之前路牌是灰的；选定以后，没选的那块又暗下去
    for (const { id, image } of this.signs) {
      const chosen = run?.route === id
      image.setTint(lit > 0.5 || chosen ? 0xffffff : 0x9aa6b2)
      if (lit < 0.05) continue
      ground.fillStyle(0xffe89a, 0.2 * lit).fillEllipse(image.x, 4, 116, 26).lineStyle(2.4, 0xfff0b4, 0.8 * lit).strokeEllipse(image.x, 4, 100 + Math.sin(time * 0.08) * 8, 20)
      for (let i = 0; i < 6; i++) {
        const t = (time * 0.011 + i / 6) % 1
        ground.fillStyle(0xfff4c0, 0.9 * lit * (1 - t)).fillCircle(image.x + Math.sin(i * 2.4 + t * 5) * 44, 4 - t * 128, 2.8 - t * 1.6)
      }
    }
    this.plates.draw(front, left, (s) => (s.id === 'low' ? '下路' : '上路'), fork && !world.crossing ? clamp01((lit - 0.2) / 0.6) : 0)
    this.tags.draw(ground, front, time)
    for (const pool of [this.fences, this.slats, this.strays, this.bells]) pool.begin()
    if (chase) this.drawChase(chase, ground, wall, over, left, span)
    for (const pool of [this.fences, this.slats, this.strays, this.bells]) pool.end()
  }

  private drawChase(n: Chase, ground: G, wall: G, over: G, left: number, span: number) {
    const { time } = this
    const seen = (x: number, pad = 160) => x > left - pad && x < left + span + pad
    for (const f of n.fences) {
      if (!seen(f.x)) continue
      if (f.broken === 0) {
        ground.fillStyle(0x3a2418, 0.3).fillEllipse(f.x, 6, 70, 11)
        this.fences.take(f.x, 4, 1)
      } else if (f.broken < SHATTER) for (let i = 0; i < 7; i++) {
        const t = f.broken
        this.slats.take(f.x + (hash(f.x + i) - 0.2) * t * 6.4, Math.min(-4, -28 - (3 + hash(i * 3 + f.x) * 5) * t + 0.24 * t * t), 0.8, t * (0.16 + hash(i) * 0.2) * (i % 2 ? 1 : -1), clamp01((SHATTER - t) / 14))
      }
    }
    for (const f of n.flocks) {
      if (!seen(f.x)) continue
      FLOCK_SPOTS.forEach((s, i) => {
        const t = f.struck
        const [x, y] = [f.x + s.x + t * (i - 1) * 2.4, s.y + Math.sin(time * 0.2 + i * 2) * 3 + (t > 0 ? t * t * 0.05 : 0)]
        const fade = t > 0 ? clamp01((SHATTER - t) / 16) : 1
        if (fade <= 0) return
        // 地上的影子提醒：它们就在头顶这么高
        if (t === 0) ground.fillStyle(0x7a1420, 0.3).fillEllipse(x, 5, 40, 7)
        let [px, py] = [x + 24, y]
        for (let k = 1; k <= 7; k++) {
          const [nx, ny] = [x + 24 + k * 8, y + Math.sin(time * 0.32 - k * 0.9 + i) * k * 1.1]
          over.lineStyle(4.4 - k * 0.4, k % 2 ? 0xffc24a : 0xe8402c, fade).lineBetween(px, py, nx, ny)
          ;[px, py] = [nx, ny]
        }
        this.strays.take(x, y, 1, Math.sin(time * 0.24 + i * 1.6) * 0.16 + t * 0.2 * (i - 1 || 1), fade)
      })
    }
    this.drawBells(n, ground, over, seen)
    this.drawStorm(n, wall, over, left)
  }

  private drawBells(n: Chase, ground: G, over: G, seen: (x: number) => boolean) {
    const { time } = this
    n.bells.forEach((b, i) => {
      if (!seen(b.x) || b.taken > 40) return
      const post = n.fences.some((f) => f.x === b.x)
      // 竹篱上面的挂在一根弯竿上，气流里的自己浮着
      if (post) for (const [w, color] of [[5.4, 0x5a3418], [3.2, 0xf0b862]] as const) ground.lineStyle(w, color, 1).lineBetween(b.x + 24, 4, b.x + 24, -146).lineBetween(b.x + 24, -146, b.x + 14, -158).lineBetween(b.x + 14, -158, b.x, -156)
      const y = -b.y + (post ? -8 : Math.sin(time * 0.06 + i) * 5)
      if (b.taken > 0) {
        const t = b.taken / 40
        over.lineStyle(3 * (1 - t), 0xffe08a, 1 - t).strokeCircle(b.x, y, 12 + t * 46)
        this.bells.take(b.x, y - t * 34, 1 + t * 0.5, 0, 1 - t)
        return
      }
      over.fillStyle(0xfff0a8, 0.26 + 0.12 * Math.sin(time * 0.1 + i)).fillCircle(b.x, y, 24)
      this.bells.take(b.x, y, 1.05, Math.sin(time * 0.17 + i * 1.3) * 0.34)
    })
  }

  /**
   * 黑风：一堵翻滚的黑墙，前沿伸着卷起来的爪子。还没进画面时，画面左边先暗下来。
   * 墙身画在角色后面，前面只罩一层薄的，陷在里面也看得见自己
   */
  private drawStorm(n: Chase, g: G, over: G, left: number) {
    const { time } = this
    const fading = n.over > 0 ? 1 - n.over / CHASE_FADE : 1
    const front = n.front - n.over * 7
    const near = clamp01(1 - (left - front) / 620)
    this.gloom = lerp(this.gloom, near * fading, 0.1)
    if (this.gloom < 0.01) return
    const ink = 0x141a30
    over.fillGradientStyle(ink, ink, ink, ink, 0.62 * this.gloom, 0, 0.62 * this.gloom, 0).fillRect(left - 40, -560, 280, 760)
    if (front < left - 60) return
    const alpha = fading
    const [top, bottom] = [-560, 130]
    // 墙身：越靠里越黑
    const back = Math.min(left - 80, front - 200)
    g.fillStyle(0x181d38, 0.93 * alpha).fillRect(back, top, Math.max(0, front - 110 - back), bottom - top)
    g.fillGradientStyle(0x181d38, 0x181d38, 0x181d38, 0x181d38, 0.93 * alpha, 0.2 * alpha, 0.93 * alpha, 0.2 * alpha).fillRect(front - 110, top, 90, bottom - top)
    // 前沿翻滚的云头：先铺一层亮的，再错开一点盖上暗的，整片只在迎光的一侧透出一道边
    const puffs = Array.from({ length: 38 }, (_, i) => {
      const t = (hash(i * 3.3) + time * (0.0032 + hash(i) * 0.003)) % 1
      const y = lerp(bottom - 86, -480, t)
      return { x: front - 34 - hash(i * 7) * 56 + Math.sin(time * 0.05 + i * 1.7) * 11, y, r: (24 + hash(i * 5) * 34) * (0.6 + 0.4 * Math.sin(t * Math.PI)) }
    })
    for (const [dx, dy, k, color] of [[0, 0, 1, 0x7480b4], [-4.6, 3.6, 0.99, 0x3c4470], [-12, 9, 0.95, 0x262c50]] as const) {
      g.fillStyle(color, alpha)
      for (const q of puffs) g.fillCircle(q.x + dx, q.y + dy, q.r * k)
    }
    if (front > left) over.fillStyle(0x181d38, 0.36 * alpha).fillRect(back, top, Math.max(0, front - 52 - back), bottom - top)
    // 往前抓的几道卷风
    for (let i = 0; i < 7; i++) {
      const y = -28 - i * 54 + Math.sin(time * 0.07 + i * 2) * 12
      const reach = 40 + 26 * Math.sin(time * 0.09 + i * 1.3)
      let [px, py] = [front - 40, y]
      for (let k = 1; k <= 14; k++) {
        const a = k / 14
        const turn = a * 5.4
        const [x, yy] = [front - 40 + reach * Math.min(1, a * 1.8) + Math.cos(turn) * 15 * a, y + Math.sin(turn) * 17 * a]
        g.lineStyle(7 * (1 - a * 0.66), k < 9 ? 0x3c4470 : 0x7480b4, 0.92 * alpha).lineBetween(px, py, x, yy)
        ;[px, py] = [x, yy]
      }
    }
    // 里头横飞的草屑和碎纸
    for (let i = 0; i < 22; i++) {
      const x = left - 60 + ((time * (11 + hash(i) * 8) + hash(i * 9) * 900) % Math.max(60, front - left + 90))
      const y = -20 - hash(i * 4) * 400 + Math.sin(time * 0.11 + i) * 14
      const a = time * 0.2 + i
      over.fillStyle([0xb4bc8c, 0xd8d0b8, 0x8c94c0][i % 3], 0.9 * alpha).fillTriangle(x - Math.cos(a) * 6, y - Math.sin(a) * 6, x + Math.sin(a) * 3, y - Math.cos(a) * 3, x + Math.cos(a) * 6, y + Math.sin(a) * 6)
    }
  }
}
