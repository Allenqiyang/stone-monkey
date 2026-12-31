import Phaser from 'phaser'
import type { BoonId } from '../core/boons'
import type { EnemyKind } from '../core/enemies'
import type { FormKind } from '../core/forms'
import { easeOut, lerp, poly, type G } from './draw'
import { enemyLooks } from './looks'
import { FIRE, MOON, Spectacle, WIND, type Blade } from './spectacle'

// 贴图来自 CC0 素材：Kenney 粒子包、Cethiel 挥砍动画、Sinestesia 打击动画
const files = import.meta.glob<string>('../assets/fx/*.png', { eager: true, query: '?url', import: 'default' })
const HIT_SHEET = 'hit_sheet'

export function preloadEffects(scene: Phaser.Scene) {
  for (const [path, url] of Object.entries(files)) {
    const name = path.split('/').pop()!.replace('.png', '')
    if (name === HIT_SHEET) scene.load.spritesheet(name, url, { frameWidth: 512, frameHeight: 512 })
    else scene.load.image(name, url)
  }
}

/** 烟、土和焦痕是黑底贴图，正常混合前要把亮度换成透明度，否则会露出黑方块 */
const OPAQUE = ['smoke_04', 'smoke_07', 'smoke_08', 'dirt_01', 'dirt_02', 'scorch_02']

export function prepareEffects(scene: Phaser.Scene) {
  for (const name of OPAQUE) {
    const source = scene.textures.get(name).getSourceImage() as HTMLImageElement
    const canvas = document.createElement('canvas')
    canvas.width = source.width
    canvas.height = source.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(source, 0, 0)
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const d = image.data
    for (let i = 0; i < d.length; i += 4) {
      const light = Math.max(d[i], d[i + 1], d[i + 2])
      d[i + 3] = (light * d[i + 3]) / 255
      d[i] = d[i + 1] = d[i + 2] = 255
    }
    ctx.putImageData(image, 0, 0)
    scene.textures.remove(name)
    scene.textures.addCanvas(name, canvas)
  }
}

interface FxOptions {
  tex: string
  x: number
  y: number
  /** 以世界像素计的大小，从 from 变到 to */
  from: number
  to?: number
  /** 横纵比例，用来压扁或拉长 */
  sx?: number
  sy?: number
  life: number
  delay?: number
  vx?: number
  vy?: number
  gravity?: number
  drag?: number
  rot?: number
  vr?: number
  alpha?: number
  tint?: number
  /** 发光叠加，默认开启；烟尘要关掉 */
  add?: boolean
  back?: boolean
  /** 逐帧动画：贴图名列表，或打击图集的帧号 */
  frames?: string[] | number[]
  /** 朝速度方向旋转 */
  aim?: boolean
}

interface Fx extends FxOptions {
  age: number
  img: Phaser.GameObjects.Image
}

interface Shard {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vr: number
  size: number
  life: number
  max: number
  color: number
}

/** 突刺的枪芒。用矢量画，跟着人一起往前滑 */
interface Lance {
  x: number
  y: number
  dir: number
  tip: number
  vx: number
  drag: number
  age: number
}
const LANCE_LIFE = 17
/** 墨点的深浅 */
const INK = [0x2b2546, 0x3d3860, 0x5b5678, 0x8d86b8]

export interface DamageNumber {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  text: string
  size: number
  color: string
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

/** 角度都按面朝右写，朝左时左右翻过来 */
const aim = (dir: number, b: Blade): Blade => (dir > 0 ? b : { ...b, from: Math.PI - b.from, to: Math.PI - b.to, tilt: -(b.tilt ?? 0) })

/** 赶月那五棍各从哪扫到哪 */
const MOON_BLADES: Pick<Blade, 'r' | 'from' | 'to' | 'flat' | 'tilt'>[] = [
  { r: 116, from: -2.5, to: 1, tilt: 0.1 },
  { r: 122, from: 2.4, to: -1.3 },
  { r: 134, from: 3.3, to: -0.5, flat: 0.4, tilt: -0.24 },
  { r: 124, from: 2.6, to: -1.4, tilt: -0.2 },
  { r: 138, from: -3.4, to: 0.5, flat: 0.46, tilt: 0.34 },
]

export class Effects {
  numbers: DamageNumber[] = []
  /** 全屏闪光强度，以及镜头瞬间推近的幅度 */
  flash = 0
  flashColor = 0xffffff
  punch = 0
  private shakePower = 0
  private list: Fx[] = []
  private pool: Phaser.GameObjects.Image[] = []
  private shards: Shard[] = []
  private lances: Lance[] = []
  /** 明月、刀光、地裂这些大块的画 */
  readonly show = new Spectacle()
  /** 离上一次砸坑过了多少帧 */
  private sinceCrater = 99

  constructor(
    private scene: Phaser.Scene,
    private front: Phaser.GameObjects.Container,
    private back: Phaser.GameObjects.Container,
  ) {}

  add(o: FxOptions) {
    // 控制同屏数量，群怪混战时也不掉帧
    if (this.list.length > 260) return
    const img = this.pool.pop() ?? this.scene.add.image(0, 0, o.tex)
    ;(o.back ? this.back : this.front).add(img)
    img.setTexture(o.tex).setVisible(false).setTint(o.tint ?? 0xffffff)
    img.setBlendMode(o.add === false ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
    this.list.push({ ...o, age: -(o.delay ?? 0), img })
  }

  shake(power: number) {
    this.shakePower = Math.max(this.shakePower, power)
  }

  private shatter(x: number, y: number, dir: number, count: number, colors: number[], speed = 7) {
    for (let i = 0; i < count; i++) {
      const life = Math.round(rand(24, 46))
      this.shards.push({
        x: x + rand(-8, 8), y: y + rand(-10, 10), vx: dir * rand(0, speed) + rand(-2.5, 2.5), vy: rand(-speed, 0.5),
        rot: rand(0, 6), vr: rand(-0.4, 0.4), size: rand(2.4, 5.6), life, max: life, color: pick(colors),
      })
    }
  }

  // ---------- 打击 ----------

  hit(o: { x: number; y: number; dir: number; power: number; damage: number; final: boolean; kind: EnemyKind; bound: boolean; crit: boolean; soak: 'shield' | 'shell' | null }) {
    const { x, y, dir, power } = o
    const k = 0.75 + Math.min(1.1, power * 0.09)
    const warm = o.bound ? 0xffe27a : pick([0xffd27a, 0xffb347])

    this.add({ tex: 'light_01', x, y, from: 100 * k, to: 50 * k, life: 6, alpha: 0.4, tint: warm })
    this.add({ tex: 'star_08', x, y, from: 30 * k, to: (o.final ? 120 : 76) * k, life: 6, rot: rand(0, 3), alpha: 0.75, tint: 0xffe2a0 })
    for (let i = 0; i < (o.final ? 10 : 4); i++) {
      const a = rand(-1, 1)
      const v = rand(6, 13) * k
      this.add({
        tex: 'trace_01', x, y, vx: Math.cos(a) * v * dir, vy: Math.sin(a) * v, drag: 0.88, aim: true,
        from: rand(40, 74) * k, to: 12, sx: 0.5, life: Math.round(rand(9, 16)), tint: pick([0xffffff, 0xffd27a, 0xff9a3c]),
      })
    }
    this.shatter(x, y, dir, o.final ? 7 : 2, enemyLooks[o.kind].debris)
    if (!o.final) {
      this.number(o, 17)
      this.shake(power * 0.6)
      return
    }

    // 收尾一击：手绘打击帧、冲击环和向后喷出的烟
    this.add({
      tex: HIT_SHEET, frames: range(12).map((i) => i + 4), x: x + dir * 8, y, from: 330 * k, life: 15,
      rot: dir > 0 ? 2.36 + rand(-0.2, 0.2) : -0.78 + rand(-0.2, 0.2), tint: 0xffe9b0,
    })
    this.add({ tex: 'circle_02', x, y, from: 20, to: 150 * k, life: 12, tint: warm, alpha: 0.9 })
    this.add({ tex: 'slash_03', x, y, from: 80 * k, to: 150 * k, sy: 0.3, life: 8, rot: rand(-0.9, 0.9), alpha: 0.6, tint: 0xffdca0 })
    for (let i = 0; i < 3; i++) {
      this.add({
        tex: pick(['smoke_04', 'smoke_07']), x, y, vx: dir * rand(1, 4), vy: rand(-1.6, 0.4), drag: 0.92, add: false,
        from: 26 * k, to: 74 * k, life: Math.round(rand(16, 26)), rot: rand(0, 6), vr: rand(-0.04, 0.04), alpha: 0.38, tint: 0xf4e3cf,
      })
    }
    if (power >= 5) {
      this.punch = Math.max(this.punch, Math.min(0.07, power * 0.006))
      this.add({ tex: 'spark_05', x, y, from: 60, to: 190 * k, life: 10, rot: rand(0, 6), tint: 0xffb347 })
      this.add({ tex: 'light_03', x, y, from: 60, to: 260 * k, sy: 0.22, life: 8, tint: 0xfff0c9, alpha: 0.7 })
    }
    this.shake(power)
    this.number(o, 21 + Math.min(20, power * 1.6))
  }

  private number(o: { x: number; y: number; dir: number; damage: number; bound: boolean; crit: boolean; soak: 'shield' | 'shell' | null }, size: number) {
    // 打在灯罩和硬壳上的数字发灰，提醒玩家换个打法
    if (o.soak) size *= 0.8
    // 新数字出现时把旧数字往上顶，连击时不会叠在一起
    for (const n of this.numbers) if (Math.abs(n.x - o.x) < 60) n.y -= size * 0.7
    this.numbers.push({
      x: o.x + rand(-8, 8), y: o.y - 40, vx: o.dir * rand(0.2, 1), vy: -2.2, life: 44, text: o.crit ? `会心 ${o.damage}` : String(o.damage), size: o.crit ? size + 7 : size,
      color: o.soak ? (o.soak === 'shield' ? '#ffc4dc' : '#a9a6c4') : o.crit ? '#ff6a3c' : o.bound ? '#ffe14d' : size > 28 ? '#ff9a3c' : '#fff4d6',
    })
  }

  // ---------- 小怪的攻击 ----------

  playerHit(x: number, y: number, dir: number, damage: number) {
    const k = 0.7 + Math.min(0.8, damage * 0.03)
    this.add({ tex: 'star_08', x, y, from: 40, to: 150 * k, life: 8, rot: rand(0, 3), tint: 0xff6a5a })
    this.add({ tex: 'circle_02', x, y, from: 20, to: 130 * k, life: 11, tint: 0xff7a5a, alpha: 0.8 })
    this.shatter(x, y, dir, 6, [0xff6a5a, 0xffc0a8, 0xdb3f2f], 6)
    this.flash = 0.16 + Math.min(0.16, damage * 0.006)
    this.flashColor = 0xff2a1a
    this.shake(3 + damage * 0.3)
    this.numbers.push({ x, y: y - 44, vx: dir * 0.8, vy: -2.4, life: 48, text: `-${damage}`, size: 22 + Math.min(12, damage * 0.4), color: '#ff5a4a' })
  }

  /** 看破：以玩家为中心荡开一圈冷光 */
  perfect(x: number, y: number) {
    this.add({ tex: 'circle_05', x, y: y - 44, from: 40, to: 700, life: 26, tint: 0x7fc4ff, alpha: 0.7 })
    this.add({ tex: 'star_06', x, y: y - 44, from: 40, to: 260, life: 14, tint: 0xcfeaff })
    this.flash = 0.3
    this.flashColor = 0x9fd0ff
  }

  shotTrail(x: number, y: number, reflected: boolean, tint = 0x4de8d4) {
    this.add({
      tex: 'flame_04', x: x + rand(-4, 4), y: y + rand(-4, 4), vy: rand(-0.8, -0.2), from: reflected ? 44 : 34, to: 8, life: 13,
      rot: rand(-0.5, 0.5), tint: reflected ? 0xffc04d : tint, alpha: 0.8,
    })
  }

  // ---------- 第二关 ----------

  /** 蓑衣鹭架住一击：火星四溅，没有打实的感觉 */
  block(x: number, y: number, dir: number) {
    this.add({ tex: 'star_08', x, y, from: 24, to: 78, life: 7, rot: rand(0, 3), tint: 0xdfe9ff })
    this.add({ tex: 'slash_02', x, y, from: 60, to: 96, sx: 0.5, life: 9, rot: dir * 1.2, tint: 0xbfd4ff, alpha: 0.8 })
    this.shatter(x, y, -dir, 5, [0xf6dfa4, 0xe0bd74, 0xffffff], 6)
    this.numbers.push({ x, y: y - 50, vx: dir * 0.4, vy: -1.8, life: 30, text: '架住', size: 18, color: '#cfe0ff' })
    this.shake(1.5)
  }

  guardBreak(x: number, y: number) {
    this.add({ tex: 'circle_05', x, y, from: 40, to: 200, life: 13, tint: 0xffe0a0 })
    this.shatter(x, y, 0, 16, enemyLooks.heron.debris, 9)
    this.numbers.push({ x, y: y - 70, vx: 0, vy: -1.8, life: 50, text: '破招', size: 27, color: '#ffe14d' })
    this.punch = Math.max(this.punch, 0.04)
  }

  /** 灯罩撑起与碎裂 */
  shade(x: number, y: number) {
    this.add({ tex: 'circle_05', x, y, from: 190, to: 110, life: 16, tint: 0xffb0d0 })
    for (let i = 0; i < 8; i++) this.add({ tex: 'star_04', x: x + rand(-44, 44), y: y + rand(-40, 40), vy: rand(-1.6, -0.4), from: 26, to: 6, life: 26, delay: i, tint: 0xffd9a0 })
  }

  shadeBreak(x: number, y: number) {
    this.add({ tex: 'circle_02', x, y, from: 90, to: 210, life: 13, tint: 0xffb0d0 })
    this.shatter(x, y, 0, 18, [0xffd0e0, 0xffe9a8, 0xff9fc0], 9)
    this.numbers.push({ x, y: y - 70, vx: 0, vy: -1.8, life: 44, text: '灯罩碎了', size: 21, color: '#ffc4dc' })
  }

  /** 河灯炸开：一团火球加一圈火星 */
  blast(x: number, y: number) {
    this.add({ tex: 'light_01', x, y, from: 120, to: 340, life: 11, tint: 0xffc070 })
    this.add({ tex: 'circle_02', x, y, from: 40, to: 270, life: 15, tint: 0xffa050 })
    this.add({ tex: 'spark_05', x, y, from: 80, to: 260, life: 11, rot: rand(0, 6), tint: 0xffe0a0 })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const v = rand(3, 7)
      this.add({ tex: 'flame_04', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 0.9, from: rand(56, 90), to: 14, life: Math.round(rand(16, 26)), rot: rand(-1, 1), tint: pick([0xff7a2c, 0xffc04d, 0xff5a3c]) })
    }
    for (let i = 0; i < 5; i++) this.add({ tex: 'smoke_08', x: x + rand(-30, 30), y: y + rand(-20, 20), vy: rand(-1.6, -0.5), from: 60, to: 130, life: 34, rot: rand(0, 6), add: false, alpha: 0.5, tint: 0x8a7a90 })
    this.shatter(x, y, 0, 16, enemyLooks.puffer.debris, 11)
    this.flash = Math.max(this.flash, 0.22)
    this.flashColor = 0xffc890
    this.shake(8)
  }

  /** 长喙扎进地里 */
  stab(x: number) {
    this.dust(x, 0, 9, 4)
    this.shatter(x, -6, 0, 9, [0xa98566, 0x6a4c3a, 0xdfe9ff], 7)
    this.shake(3)
  }

  dash(x: number, dir: number) {
    this.add({ tex: 'trace_01', x: x + dir * 40, y: -62, rot: Math.PI / 2, from: 150, to: 60, sx: 0.5, life: 10, tint: 0xdfe9ff })
    this.dust(x, 0, 4, 4)
  }

  /** 鲸吞：四面八方的水汽被抽向嘴里 */
  inhale(x: number, y: number, dir: number) {
    const far = rand(120, 480)
    const sy = y + rand(-120, 60)
    const life = Math.round(rand(16, 24))
    this.add({
      tex: 'trace_01', x: x + dir * far, y: sy, vx: (-dir * far) / life, vy: (y - sy) / life, aim: true, from: rand(70, 130), to: 20, sx: 0.4, life, tint: pick([0xbfe6ff, 0xd8ccff, 0xffffff]), alpha: 0.7,
    })
    if (Math.random() < 0.4) this.add({ tex: 'smoke_07', x: x + dir * far * 0.7, y: sy, vx: (-dir * far * 0.7) / life, vy: (y - sy) / life, from: 60, to: 14, life, rot: rand(0, 6), add: false, alpha: 0.4, tint: 0xcfe2f2 })
  }

  choke(x: number, y: number) {
    for (let i = 0; i < 10; i++) this.add({ tex: 'smoke_08', x: x + rand(-50, 50), y: y - 70, vx: rand(-2, 2), vy: rand(-4, -1.4), drag: 0.95, from: 50, to: 120, life: 46, delay: i * 3, rot: rand(0, 6), add: false, alpha: 0.7, tint: 0x5a4a66 })
    this.numbers.push({ x, y: y - 160, vx: 0, vy: -1.6, life: 64, text: '呛到了', size: 30, color: '#ffb36a' })
    this.punch = Math.max(this.punch, 0.07)
    this.shake(12)
  }

  /** 蜃雾涌起，藏住换位的一瞬 */
  mist(x: number, y: number, count = 10) {
    for (let i = 0; i < count; i++) {
      this.add({ tex: pick(['smoke_04', 'smoke_07', 'smoke_08']), x: x + rand(-90, 90), y: y - rand(0, 120), vx: rand(-0.8, 0.8), vy: rand(-0.8, -0.1), from: 90, to: 210, life: Math.round(rand(34, 60)), rot: rand(0, 6), vr: rand(-0.02, 0.02), add: false, alpha: 0.75, tint: pick([0xc9bff0, 0xdfe6ff]) })
    }
  }

  veilBreak(x: number, y: number) {
    this.add({ tex: 'circle_05', x, y: y - 60, from: 60, to: 620, life: 24, tint: 0xd8ccff })
    this.shatter(x, y - 60, 0, 24, enemyLooks.clam.debris, 11)
    this.numbers.push({ x, y: y - 170, vx: 0, vy: -1.6, life: 64, text: '识破', size: 32, color: '#e6dcff' })
    this.punch = Math.max(this.punch, 0.06)
    this.shake(8)
  }

  /** 雷光把硬壳劈开 */
  pry(x: number, y: number) {
    this.shatter(x, y - 80, 0, 22, enemyLooks.clam.debris, 12)
    this.numbers.push({ x, y: y - 170, vx: 0, vy: -1.6, life: 60, text: '壳裂', size: 30, color: '#fff2a0' })
  }

  bolt(x: number) {
    this.add({ tex: 'light_03', x, y: -230, from: 640, to: 760, sx: 0.28, life: 12, tint: 0xcfe4ff })
    this.add({ tex: 'circle_05', x, y: -4, from: 40, to: 300, sy: 0.24, life: 15, tint: 0xbfdcff })
    this.add({ tex: 'spark_01', x, y: -20, from: 90, to: 240, life: 10, rot: rand(0, 6), tint: 0xffffff })
    this.add({ tex: 'scorch_02', x, y: 2, from: 130, to: 150, sy: 0.24, life: 60, add: false, tint: 0x120d1c, alpha: 0.8, back: true })
    this.shatter(x, -8, 0, 14, [0xdff0ff, 0x8fc4ff, 0xa98566], 10)
    this.flash = Math.max(this.flash, 0.4)
    this.flashColor = 0xdcebff
    this.shake(10)
  }

  boltCharge(x: number) {
    this.add({ tex: 'star_04', x: x + rand(-40, 40), y: -rand(0, 30), vy: rand(-3.4, -1.4), from: 20, to: 5, life: 18, tint: 0xbfdcff })
  }

  tug(from: number, to: number, y: number) {
    const span = Math.abs(to - from)
    this.add({ tex: 'trace_01', x: (from + to) / 2, y, rot: Math.PI / 2, from: span, to: span * 0.4, sx: 0.12, life: 11, tint: 0xf0b482 })
    this.add({ tex: 'star_08', x: to, y, from: 30, to: 90, life: 8, tint: 0xf0b482 })
  }

  shotPop(x: number, y: number) {
    this.add({ tex: 'circle_02', x, y, from: 16, to: 92, life: 11, tint: 0x6ff5e2 })
    for (let i = 0; i < 6; i++) this.add({ tex: 'flame_04', x, y, vx: rand(-3, 3), vy: rand(-3.4, 0), drag: 0.92, from: 34, to: 8, life: 16, tint: 0x4de8d4 })
  }

  reflect(x: number, y: number, dir: number) {
    this.add({ tex: 'star_08', x, y, from: 40, to: 170, life: 9, rot: rand(0, 3), tint: 0xfff0b0 })
    this.add({ tex: 'slash_03', x, y, from: 90, to: 170, sy: 0.4, life: 9, rot: dir * 0.4, tint: 0xffd27a })
    this.shake(4)
    this.numbers.push({ x, y: y - 40, vx: dir, vy: -2, life: 40, text: '打回', size: 20, color: '#ffe14d' })
  }

  erupt(x: number) {
    for (let i = 0; i < 8; i++) {
      this.add({
        tex: pick(['dirt_01', 'dirt_02']), x: x + rand(-32, 32), y: -10, vx: rand(-2, 2), vy: rand(-4.4, -1.4), gravity: 0.18,
        from: 36, to: 66, life: Math.round(rand(16, 28)), rot: rand(0, 6), add: false, tint: 0x8a6a8e, alpha: 0.85,
      })
    }
    this.shatter(x, -8, 0, 12, [0x6b5236, 0xa98a5c, 0xc74ee8], 8)
    this.shake(3)
  }

  crash(x: number, dir: number) {
    this.shock(x, true)
    this.shatter(x, -70, -dir, 18, [0x77718f, 0xaaa6bd, 0xb9d65a], 9)
    this.punch = Math.max(this.punch, 0.05)
  }

  armorBreak(x: number, y: number) {
    this.add({ tex: 'circle_05', x, y: y - 60, from: 60, to: 280, life: 15, tint: 0xd8d0ff })
    this.shatter(x, y - 60, 0, 20, [0xaaa6bd, 0xd8d0ff, 0x77718f], 10)
    this.numbers.push({ x, y: y - 130, vx: 0, vy: -1.6, life: 54, text: '破防', size: 30, color: '#d8d0ff' })
    this.punch = Math.max(this.punch, 0.05)
  }

  /** 装备落地：品质越高，光越盛 */
  drop(x: number, y: number, tint: number, rarity: number) {
    this.add({ tex: 'star_06', x, y, from: 30, to: 90 + rarity * 50, life: 14, tint })
    for (let i = 0; i < 4 + rarity * 4; i++) this.add({ tex: 'star_04', x, y, vx: rand(-3, 3), vy: rand(-5, -1), gravity: 0.12, from: 26, to: 6, life: Math.round(rand(20, 36)), tint })
    if (rarity >= 2) this.punch = Math.max(this.punch, 0.03)
  }

  loot(x: number, y: number, tint: number) {
    this.add({ tex: 'circle_02', x, y, from: 16, to: 110, life: 13, tint })
    this.add({ tex: 'star_04', x, y, from: 70, to: 14, life: 12, tint })
  }

  heal(x: number, y: number, amount: number) {
    for (let i = 0; i < 12; i++) this.add({ tex: 'star_04', x: x + rand(-26, 26), y: y - rand(0, 60), vy: rand(-2.6, -1), from: rand(18, 34), to: 6, life: Math.round(rand(22, 40)), delay: i, tint: 0x9dffb0 })
    this.numbers.push({ x, y: y - 90, vx: 0, vy: -1.8, life: 54, text: `+${amount}`, size: 26, color: '#9dffb0' })
  }

  /** 捡到玉露：水珠往身上聚，数字用灵力条的蓝 */
  dew(x: number, y: number, amount: number) {
    for (let i = 0; i < 14; i++) {
      const [dx, dy] = [rand(-60, 60), rand(-70, 20)]
      this.add({ tex: 'star_04', x: x + dx, y: y - 44 + dy, vx: -dx / 18, vy: -dy / 18, from: rand(20, 36), to: 6, life: 20, delay: i, tint: 0x8fdcff })
    }
    this.add({ tex: 'circle_02', x, y: y - 44, from: 30, to: 150, life: 16, tint: 0x6fc4ff, alpha: 0.6 })
    this.numbers.push({ x, y: y - 90, vx: 0, vy: -1.8, life: 54, text: `+${amount}`, size: 26, color: '#8fdcff' })
  }

  /** 钟浪与钟声：从钟口荡开的声纹 */
  bellRing(x: number, y: number, size: number, tint = 0x9fe8d0) {
    for (let i = 0; i < 3; i++) this.add({ tex: 'circle_02', x, y, from: 60, to: size * (0.6 + i * 0.25), life: 22, delay: i * 5, tint, alpha: 0.6 })
    this.shake(5)
  }

  bossDown(x: number, y: number, kind: EnemyKind) {
    this.flash = 0.8
    this.flashColor = 0xfff2d0
    this.punch = 0.1
    this.shake(18)
    for (let i = 0; i < 5; i++) {
      this.add({ tex: 'circle_05', x, y: y - 70, from: 40, to: 380 + i * 110, life: 30, delay: i * 9, tint: i % 2 ? 0xffd27a : 0x9fe8d0 })
      this.add({ tex: 'star_08', x: x + rand(-60, 60), y: y - 70 + rand(-60, 60), from: 60, to: 300, life: 13, delay: i * 8, tint: 0xfff0c0 })
    }
    this.shatter(x, y - 70, 0, 46, enemyLooks[kind].debris, 14)
    // 吞下去的河灯一盏盏飞回天上
    if (kind === 'clam') this.release(x, y - 30, 34, 70)
  }

  /** 河灯升空 */
  release(x: number, y: number, count: number, spread = 26) {
    for (let i = 0; i < count; i++) {
      this.add({
        tex: 'light_01', x: x + rand(-spread, spread), y: y - rand(0, spread), vx: rand(-1.6, 1.6), vy: rand(-3.6, -1.6), drag: 0.995, from: rand(44, 76), to: 26,
        life: Math.round(rand(90, 150)), delay: 14 + i * 2, tint: pick([0xffc070, 0xffa050, 0xffe0a0]),
      })
    }
  }

  // ---------- 第三关 ----------

  /** 四溅的墨点 */
  private ink(x: number, y: number, count: number, speed: number) {
    this.shatter(x, y, 0, count, INK, speed)
  }

  /** 一滴墨落地摊开 */
  inkDrop(x: number) {
    this.add({ tex: 'circle_05', x, y: 3, from: 40, to: 130, sy: 0.2, life: 14, tint: 0x8d86c8, alpha: 0.5, back: true })
    this.ink(x, -4, 7, 4)
  }

  /** 踩进墨里 */
  inkStep(x: number) {
    this.ink(x, -4, 6, 3.4)
  }

  /** 整洼墨被砸得溅起来：一圈墨浪往外翻 */
  inkSplash(x: number, reach: number) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const v = rand(3, 9.5)
        this.add({
          tex: pick(['dirt_01', 'dirt_02', 'smoke_07']), x: x + side * rand(0, 34), y: -rand(2, 16), vx: side * v, vy: -rand(3, 8.4), drag: 0.96, gravity: 0.36, add: false,
          from: rand(30, 56), to: rand(50, 84), life: Math.round(rand(20, 32)), rot: rand(0, 6), vr: rand(-0.08, 0.08), tint: pick([0x2b2546, 0x3d3860, 0x5b5678]), alpha: 0.95,
        })
      }
    }
    this.add({ tex: 'scorch_02', x, y: 3, from: reach * 1.4, to: reach * 1.8, sy: 0.2, life: 40, add: false, tint: 0x2b2546, alpha: 0.7, back: true })
    this.add({ tex: 'circle_02', x, y: 2, from: 40, to: reach * 2.1, sy: 0.2, life: 16, tint: 0xa9a2d6, alpha: 0.7 })
    this.ink(x, -14, 26, 12)
    this.punch = Math.max(this.punch, 0.03)
    this.shake(6)
  }

  /** 墨蝌蚪蹿出来的一道墨柱 */
  inkBurst(x: number) {
    for (let i = 0; i < 9; i++) this.add({ tex: pick(['dirt_01', 'dirt_02']), x: x + rand(-20, 20), y: -8, vx: rand(-1.6, 1.6), vy: -rand(5, 11), gravity: 0.4, add: false, from: rand(34, 58), to: rand(20, 40), life: Math.round(rand(18, 28)), rot: rand(0, 6), tint: pick([0x2b2546, 0x3d3860, 0x5b5678]) })
    this.ink(x, -10, 14, 10)
    this.shake(4)
  }

  /** 写下一笔：横沿着地面甩出一路墨点，竖砸在地上溅开 */
  stroke(kind: 'heng' | 'shu', x: number, to: number) {
    if (kind === 'shu') {
      this.inkBurst(x)
      this.add({ tex: 'circle_02', x, y: 2, from: 40, to: 210, sy: 0.2, life: 14, tint: 0xa9a2d6, alpha: 0.7 })
      this.shake(5)
      return
    }
    for (let i = 0; i < 16; i++) this.ink(lerp(x, to, (i + 1) / 16), -rand(4, 34), 2, 5)
    this.dust(to, 0, 6, 4)
    this.shake(4)
  }

  /** 砚池套装：一洼金墨泼开 */
  gild(x: number) {
    this.add({ tex: 'circle_05', x, y: 3, from: 40, to: 190, sy: 0.22, life: 16, tint: 0xffd25e, alpha: 0.8 })
    for (let i = 0; i < 9; i++) this.add({ tex: 'star_04', x: x + rand(-34, 34), y: -4, vx: rand(-2, 2), vy: rand(-5, -2), gravity: 0.2, from: rand(18, 30), to: 5, life: Math.round(rand(18, 28)), tint: 0xffe08a })
  }

  /** 门神套装：如意砸后面跟着的一记重影，一红一绿两道门影合在一处 */
  doorEcho(x: number, dir: number) {
    for (const [side, tint] of [[-1, 0xff6a4a], [1, 0x58d09a]] as const) this.add({ tex: 'light_03', x: x + side * 70, y: -76, vx: -side * 9, drag: 0.86, from: 210, to: 190, sx: 0.34, life: 13, tint, alpha: 0.9 })
    this.add({ tex: 'circle_02', x, y: -40, from: 40, to: 230, life: 14, delay: 4, tint: 0xffe08a })
    this.scraps(x, -50, 10, 30)
    this.shock(x + dir * 10, false)
  }

  /** 点歪了：墨点乱溅，龙咬下一大口 */
  crosseyed(x: number, y: number, damage: number) {
    this.add({ tex: 'circle_05', x, y: y - 40, from: 50, to: 460, life: 22, tint: 0xffd75e })
    this.shatter(x, y - 60, 0, 34, [...INK, 0xe3bd62, 0xfbf3e0], 12)
    this.numbers.push({ x, y: y - 70, vx: 0, vy: -1.2, life: 54, text: '点歪了', size: 38, color: '#ffe14d' })
    this.numbers.push({ x: x + 34, y: y - 20, vx: 0.8, vy: -2, life: 48, text: String(damage), size: 30, color: '#ff9a3c' })
    this.flash = Math.max(this.flash, 0.3)
    this.flashColor = 0xfff0c0
    this.punch = Math.max(this.punch, 0.08)
    this.shake(12)
  }

  /** 墨龙睁开了眼 */
  awaken(x: number, y: number) {
    for (let i = 0; i < 3; i++) this.add({ tex: 'circle_02', x, y, from: 40, to: 460 + i * 130, life: 24, delay: i * 6, tint: 0xffc83d, alpha: 0.8 })
    this.add({ tex: 'star_08', x, y, from: 60, to: 320, life: 14, tint: 0xfff0b0 })
    this.ink(x, y, 30, 12)
    this.flash = Math.max(this.flash, 0.35)
    this.flashColor = 0xffd98a
    this.shake(13)
  }

  /** 笔毛炸开 */
  parched(x: number, y: number) {
    this.shatter(x, y, 0, 26, [0xfbf3e0, 0xe8dccb, 0xa5968a], 10)
    this.add({ tex: 'star_08', x, y, from: 60, to: 240, life: 10, tint: 0xffe9b0 })
    this.punch = Math.max(this.punch, 0.05)
    this.shake(7)
  }

  /** 从地下被拍了出来 */
  swatted(x: number) {
    this.inkBurst(x)
    this.numbers.push({ x, y: -100, vx: 0, vy: -1.6, life: 50, text: '拍出来了', size: 25, color: '#ffe14d' })
    this.punch = Math.max(this.punch, 0.05)
  }

  /** 墨包边上冒的泡 */
  bubble(x: number, brewing: boolean) {
    this.shards.push({ x: x + rand(-30, 30), y: -rand(0, 6), vx: rand(-0.8, 0.8), vy: -rand(1.4, brewing ? 4.4 : 2.6), rot: 0, vr: 0.1, size: rand(2, 4.4), life: 18, max: 18, color: pick(INK) })
  }

  /** 揣着赃物跑，一路洒着灯油的火星 */
  lampTrail(x: number, y: number) {
    this.add({ tex: 'flame_04', x: x + rand(-4, 4), y: y + rand(-4, 4), vy: rand(-1.4, -0.4), from: rand(34, 50), to: 8, life: 17, rot: rand(-0.4, 0.4), tint: pick([0xffb347, 0xffe08a, 0xff7a2c]) })
  }

  dig(x: number, wet: boolean) {
    if (wet) this.ink(x, -6, 3, 5)
    else this.add({ tex: pick(['dirt_01', 'dirt_02']), x: x + rand(-10, 10), y: -6, vx: rand(-3, 3), vy: rand(-4, -1.6), gravity: 0.24, add: false, from: 26, to: 44, life: 20, rot: rand(0, 6), tint: 0x8a7a70 })
  }

  /** 纸屑：剪下来的边角，飘得慢 */
  private scraps(x: number, y: number, count: number, spread: number) {
    for (let i = 0; i < count; i++) {
      const life = Math.round(rand(34, 60))
      this.shards.push({ x: x + rand(-spread, spread), y: y + rand(-spread, spread), vx: rand(-2.6, 2.6), vy: rand(-4, -0.6), rot: rand(0, 6), vr: rand(-0.3, 0.3), size: rand(3, 6.4), life, max: life, color: pick(enemyLooks.guard.debris) })
    }
  }

  /** 两扇门撞个满怀 */
  doorSlam(x: number) {
    this.add({ tex: 'star_08', x, y: -58, from: 60, to: 230, life: 9, rot: rand(0, 3), tint: 0xffe9b0 })
    this.add({ tex: 'circle_02', x, y: -56, from: 30, to: 250, life: 15, tint: 0xffc46b })
    this.scraps(x, -60, 22, 30)
    this.dust(x, 0, 14, 6)
    this.numbers.push({ x, y: -150, vx: 0, vy: -1.5, life: 54, text: '撞上了', size: 28, color: '#ffe14d' })
    this.punch = Math.max(this.punch, 0.05)
    this.shake(9)
  }

  /** 门神倒成一张纸，落地只剩几笔 */
  outline(x: number, y: number) {
    this.scraps(x, y - 56, 18, 34)
    this.add({ tex: 'circle_05', x, y: 4, from: 60, to: 210, sy: 0.18, life: 18, tint: 0xfbe6b8, alpha: 0.7, back: true })
  }

  mended(x: number) {
    this.add({ tex: 'light_03', x, y: -70, from: 150, to: 250, sx: 0.6, life: 16, tint: 0xffe9b0, alpha: 0.8, back: true })
    this.scraps(x, -50, 12, 30)
    this.numbers.push({ x, y: -150, vx: 0, vy: -1.4, life: 54, text: '补回来了', size: 24, color: '#ffb9a0' })
  }

  /** 怒气或灵力被顺走：一缕光从石猴身上飞向油灯 */
  pinch(x: number, y: number, px: number, py: number, tint: number, text: string) {
    for (let i = 0; i < 9; i++) this.add({ tex: 'star_04', x: px + rand(-14, 14), y: py + rand(-20, 20), vx: (x - px) / 14, vy: (y - 40 - py) / 14, from: rand(30, 52), to: 10, life: 14, delay: i, tint })
    this.numbers.push({ x: px, y: py - 60, vx: 0, vy: -1.6, life: 52, text, size: 25, color: '#ffb36a' })
  }

  /** 追回来了，加倍 */
  refund(x: number, y: number, px: number, py: number, tint: number, text: string) {
    for (let i = 0; i < 22; i++) this.add({ tex: 'star_04', x: x + rand(-24, 24), y: y - 40 + rand(-20, 20), vx: (px - x) / 18 + rand(-1, 1), vy: (py - y + 40) / 18 + rand(-1.4, 0.6), from: rand(34, 64), to: 10, life: 20, delay: i, tint })
    this.add({ tex: 'star_06', x, y: y - 40, from: 40, to: 190, life: 14, tint })
    this.numbers.push({ x, y: y - 110, vx: 0, vy: -1.5, life: 64, text, size: 28, color: '#ffe14d' })
  }

  // ---------- 七十二变 ----------

  /** 变身：一团白烟里迸出金光，脚下荡开一圈土 */
  transform(x: number, y: number) {
    this.add({ tex: 'light_03', x, y: y - 120, from: 330, to: 520, sx: 0.4, life: 30, tint: 0xffe08a, back: true })
    this.add({ tex: 'magic_05', x, y: y - 56, from: 90, to: 330, life: 26, vr: 0.09, tint: 0xb9e36a })
    this.add({ tex: 'circle_05', x, y: y - 4, from: 60, to: 420, sy: 0.22, life: 24, tint: 0xffd98a })
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      this.add({
        tex: pick(['smoke_04', 'smoke_07', 'smoke_08']), x: x + Math.cos(a) * 22, y: y - 54 + Math.sin(a) * 30, vx: Math.cos(a) * rand(2, 5), vy: Math.sin(a) * rand(1.4, 3.4) - 0.6, drag: 0.9, add: false,
        from: rand(60, 90), to: rand(110, 160), life: Math.round(rand(20, 34)), rot: rand(0, 6), vr: rand(-0.03, 0.03), alpha: 0.85, tint: 0xf6ecd8,
      })
    }
    this.numbers.push({ x, y: y - 150, vx: 0, vy: -1.2, life: 54, text: '变！', size: 46, color: '#ffe14d' })
    this.flash = Math.max(this.flash, 0.3)
    this.flashColor = 0xfff0c0
    this.punch = Math.max(this.punch, 0.05)
    this.shake(8)
  }

  /** 头顶冒出两个大字。同一句还在显示时不重复冒 */
  shout(x: number, y: number, text: string, color: string) {
    if (this.numbers.some((n) => n.text === text)) return
    this.numbers.push({ x, y, vx: 0, vy: -1.4, life: 46, text, size: 32, color })
  }

  /** 变回来：噗地散成一团烟。皮囊被打破时，苔石魈碎石四溅，沙燕散成一把纸屑 */
  revert(x: number, y: number, broken: boolean, kind: FormKind) {
    for (let i = 0; i < 10; i++) {
      this.add({
        tex: pick(['smoke_04', 'smoke_07']), x: x + rand(-34, 34), y: y - rand(6, 100), vx: rand(-2, 2), vy: rand(-1.6, 0.2), drag: 0.93, add: false,
        from: rand(50, 80), to: rand(90, 130), life: Math.round(rand(16, 28)), rot: rand(0, 6), alpha: 0.8, tint: 0xf6ecd8,
      })
    }
    this.add({ tex: 'star_06', x, y: y - 50, from: 40, to: 170, life: 12, tint: 0xffe9a0 })
    if (!broken) return
    if (kind === 'swallow') {
      this.shatter(x, y - 26, 0, 22, enemyLooks.swallow.debris, 8)
      this.shake(5)
      return
    }
    for (const side of [-1, 1]) this.shatter(x, y - 60, side, 20, enemyLooks.brute.debris, 13)
    this.add({ tex: 'circle_05', x, y: y - 44, from: 60, to: 420, life: 18, tint: 0xd9d0f0 })
    this.shake(12)
  }

  /** 皮囊挨打：崩下几块石屑或者纸屑，伤害数字是灰的 */
  skinHit(x: number, y: number, dir: number, damage: number, heavy: boolean, kind: FormKind) {
    this.add({ tex: 'star_08', x, y, from: 30, to: heavy ? 130 : 84, life: 8, rot: rand(0, 3), tint: 0xd9d0f0 })
    this.shatter(x, y, dir, heavy ? 12 : 5, enemyLooks[kind].debris, 7)
    this.numbers.push({ x, y: y - 50, vx: dir * 0.8, vy: -2.2, life: 42, text: `-${damage}`, size: heavy ? 25 : 19, color: '#c9c2e0' })
    this.shake(heavy ? 5 : 2)
  }

  /** 震地：裂缝向两侧窜开，掀起一排碎石 */
  stomp(x: number, y: number, reach: number) {
    this.shock(x, reach > 150, y)
    if (reach < 150) return
    this.add({ tex: 'scorch_02', x, y: y + 3, from: reach * 1.3, to: reach * 1.5, sy: 0.18, life: 46, add: false, tint: 0x120d1c, alpha: 0.7, back: true })
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 5; i++) {
        const at = x + side * (reach / 5) * i
        this.add({ tex: pick(['dirt_01', 'dirt_02']), x: at, y: y - 12, vx: side * 0.6, vy: rand(-3.4, -1.8), gravity: 0.2, from: 40, to: 92 - i * 7, life: 26, delay: i * 2, add: false, tint: 0xa79c94, rot: rand(0, 6) })
      }
    }
    this.shatter(x, y - 6, 0, 14, [0xaaa6bd, 0x77718f, 0x8d8590], 9)
  }

  /** 蛮冲途中：脚下刨起的土和贴身的风 */
  rushTrail(x: number, y: number, dir: number) {
    this.dust(x - dir * 30, y, 2, 4)
    this.add({ tex: 'trace_01', x: x - dir * rand(30, 80), y: y - rand(16, 104), rot: Math.PI / 2, from: rand(150, 230), to: 50, sx: 0.36, life: 11, tint: 0xe6dcf4, alpha: 0.7 })
  }

  /** 沙燕掠地：身后拖一道破空的白线，夹着一丝朱红。dy 是这一帧往下走多少，线顺着弯弧弯 */
  skimTrail(x: number, y: number, dir: number, dy: number) {
    this.add({ tex: 'trace_01', x: x - dir * 26, y, vx: dir * 3, vy: dy * 0.3, aim: true, from: 150, to: 40, sx: 0.4, life: 15, tint: 0xdfe6ff, alpha: 0.85, back: true })
    this.add({ tex: 'trace_01', x: x - dir * 30, y: y + 8, vx: dir * 3, vy: dy * 0.3, aim: true, from: 100, to: 20, sx: 0.3, life: 13, tint: pick([0xff7a5a, 0xffc27a]), alpha: 0.9, back: true })
  }

  /** 剪风：一路卷起来的风和草叶 */
  galeTrail(x: number, y: number, dir: number) {
    for (let i = 0; i < 2; i++) this.add({ tex: 'trace_01', x: x - dir * rand(0, 60), y: y + rand(-46, 30), vx: dir * rand(8, 14), drag: 0.92, aim: true, from: rand(110, 190), to: 30, sx: 0.34, life: 14, tint: pick([0xffffff, 0xd8fff0]), alpha: 0.75 })
    this.add({ tex: 'twirl_02', x: x - dir * 14, y: y + 16, vy: -2, from: 70, to: 170, sy: 0.4, life: 16, rot: rand(0, 6), tint: 0xbff5e2, alpha: 0.6 })
    this.shatter(x, y + 10, -dir, 1, [0x8fc45a, 0xc8dc7a, 0xe6cf86], 6)
  }

  /** 振翅：翅膀底下压出去一口气 */
  flap(x: number, y: number) {
    this.add({ tex: 'circle_05', x, y: y - 4, vy: 2.4, drag: 0.9, from: 30, to: 130, sy: 0.3, life: 13, tint: 0xeafff6, alpha: 0.6 })
    for (const side of [-1, 1]) this.add({ tex: 'trace_01', x: x + side * 20, y: y - 6, vx: side * 2.4, vy: 5, drag: 0.92, aim: true, from: 70, to: 16, sx: 0.36, life: 11, tint: 0xffffff, alpha: 0.6 })
  }

  // ---------- 无底洞 ----------

  /** 机缘荡开的一圈气劲 */
  nova(boon: BoonId, x: number, y: number, reach: number) {
    const look: Partial<Record<BoonId, number>> = { gale: 0x9ff0c8, leap: 0xcfeaff, thorns: 0xff7a6a, quake: 0xf0c890, undying: 0xffd75e }
    const tint = look[boon] ?? 0xffe2a0
    const low = boon === 'quake' || boon === 'leap'
    this.add({ tex: 'circle_05', x, y: low ? y - 4 : y - 44, from: 50, to: reach * 2.2, sy: low ? 0.24 : 1, life: 16, tint })
    this.add({ tex: 'circle_02', x, y: low ? y - 4 : y - 44, from: 20, to: reach * 1.8, sy: low ? 0.24 : 1, life: 22, tint, alpha: 0.7 })
    if (boon === 'gale') {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        this.add({ tex: 'slash_02', x: x + Math.cos(a) * 60, y: y - 40 + Math.sin(a) * 26, vx: Math.cos(a) * 7, vy: Math.sin(a) * 3 - 2.4, drag: 0.94, from: 70, to: 130, sx: 0.5, life: 26, rot: a + 1.6, vr: 0.12, tint, alpha: 0.7 })
      }
      this.punch = Math.max(this.punch, 0.03)
    } else if (boon === 'thorns') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2
        this.add({ tex: 'trace_01', x, y: y - 44, vx: Math.cos(a) * 11, vy: Math.sin(a) * 9, drag: 0.9, aim: true, from: 80, to: 20, sx: 0.4, life: 15, tint: pick([0xff7a6a, 0xffd0b0]) })
      }
    } else if (boon === 'quake') {
      for (let i = 0; i < 8; i++) this.puff(x + rand(-reach, reach), y)
      this.shake(7)
    } else if (boon === 'undying') {
      this.add({ tex: 'light_03', x, y: y - 150, from: 420, to: 640, sx: 0.36, life: 46, tint, back: true })
      this.numbers.push({ x, y: y - 130, vx: 0, vy: -1.4, life: 80, text: '命不该绝', size: 34, color: '#ffd75e' })
      this.flash = 0.6
      this.flashColor = 0xffe9a8
      this.shake(12)
    }
  }

  ignite(x: number, y: number) {
    for (let i = 0; i < 5; i++) this.add({ tex: 'flame_04', x: x + rand(-20, 20), y: y - rand(10, 60), vy: rand(-2.4, -0.8), from: rand(50, 84), to: 14, life: Math.round(rand(16, 26)), tint: pick([0xff9a3c, 0xffd06a, 0xff6a2c]) })
  }

  burnTick(x: number, y: number, damage: number) {
    this.add({ tex: 'flame_04', x, y, vy: -1.6, from: 70, to: 16, life: 16, tint: 0xff8a3c })
    this.numbers.push({ x: x + rand(-14, 14), y: y - 34, vx: rand(-0.4, 0.4), vy: -1.7, life: 34, text: String(damage), size: 15, color: '#ffa04a' })
  }

  /** 着火的小怪身上一直冒的火苗 */
  smoulder(x: number, y: number) {
    this.add({ tex: 'flame_04', x: x + rand(-22, 22), y: y - rand(6, 70), vy: rand(-1.8, -0.8), from: rand(26, 46), to: 8, life: 15, rot: rand(-0.4, 0.4), tint: pick([0xff9a3c, 0xffc860]), alpha: 0.85 })
  }

  /** 收妖葫芦：化成一缕金烟被吸向玩家 */
  reap(x: number, y: number, tx: number, ty: number) {
    for (let i = 0; i < 12; i++) {
      const [sx, sy] = [x + rand(-34, 34), y - rand(0, 80)]
      this.add({ tex: 'star_04', x: sx, y: sy, vx: (tx - sx) / 24, vy: (ty - sy) / 24, from: rand(26, 44), to: 10, life: 24, delay: i, tint: pick([0xffd75e, 0xfff0b0]) })
    }
    this.numbers.push({ x, y: y - 110, vx: 0, vy: -1.4, life: 46, text: '收', size: 34, color: '#ffd75e' })
  }

  /** 回马枪：出棍那一下的寒光 */
  feint(x: number, y: number) {
    this.add({ tex: 'star_06', x, y: y - 46, from: 30, to: 190, life: 11, tint: 0xcfe4ff })
    this.add({ tex: 'circle_02', x, y: y - 46, from: 150, to: 30, life: 9, tint: 0x9fc4ff })
  }

  glint(x: number, y: number) {
    this.add({ tex: 'star_08', x, y, from: 26, to: 8, life: 12, rot: rand(0, 3), tint: 0xcfe4ff })
  }

  /** 地面塌开一个口子 */
  collapse(x: number, tint: number) {
    for (let i = 0; i < 9; i++) this.puff(x + rand(-80, 80), -4)
    this.shatter(x, -8, 0, 22, [0x8d8590, 0x5b5662, tint], 9)
    this.add({ tex: 'circle_05', x, y: 2, from: 60, to: 420, sy: 0.22, life: 26, tint })
    this.shake(9)
  }

  /** 钟乳石砸到地上 */
  rockfall(x: number) {
    for (let i = 0; i < 3; i++) this.puff(x + rand(-34, 34), -4)
    this.shatter(x, -14, 0, 18, [0xaaa6bd, 0x77718f, 0x46405c], 9)
    this.add({ tex: 'circle_05', x, y: -2, from: 40, to: 210, sy: 0.24, life: 13, tint: 0xf0dcc0, alpha: 0.7 })
    this.shake(6)
  }

  // ---------- 主页与灵砂 ----------

  /** 锤头落在铁砧上的火星 */
  forgeSpark(x: number, y: number, count: number) {
    this.add({ tex: 'star_08', x, y, from: 16, to: 56, life: 7, tint: 0xffd27a })
    for (let i = 0; i < count; i++) this.add({ tex: 'star_04', x, y, vx: rand(-3.4, 3.4), vy: rand(-4.6, -1.4), gravity: 0.2, from: rand(12, 20), to: 4, life: Math.round(rand(16, 28)), tint: pick([0xffc04d, 0xff8a3c, 0xfff0b0]) })
  }

  /** 灵砂从小怪身上散出来，飞向玩家 */
  sand(x: number, y: number, amount: number, tx: number, ty: number) {
    const life = 30
    for (let i = 0; i < Math.min(14, 2 + amount); i++) {
      const [sx, sy] = [x + rand(-24, 24), y + rand(-22, 14)]
      const delay = 8 + i * 2
      this.add({ tex: 'star_04', x: sx, y: sy, vx: (tx - sx) / life, vy: (ty - sy) / life, from: rand(20, 32), to: 12, life, delay, tint: pick([0xe2b0ff, 0xffe6a0]) })
    }
  }

  revive(x: number) {
    this.add({ tex: 'light_03', x, y: -90, from: 330, to: 420, sx: 0.4, life: 34, tint: 0xffe9a0, back: true })
    this.puff(x, -20)
  }

  // ---------- 动作 ----------

  dust(x: number, y: number, count: number, speed = 2) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1
      this.add({
        tex: pick(['smoke_04', 'smoke_08']), x: x + side * rand(2, 12), y: y - 5, vx: side * rand(0.4, speed), vy: rand(-0.9, -0.1),
        drag: 0.92, from: 14, to: rand(28, 46), life: Math.round(rand(16, 28)), rot: rand(0, 6), alpha: 0.4, add: false, tint: 0xe6d6c8, back: true,
      })
    }
  }

  puff(x: number, y: number) {
    for (let i = 0; i < 7; i++) {
      this.add({
        tex: 'smoke_07', x: x + (i - 3) * 9, y: y + rand(-3, 4), vx: (i - 3) * 0.5, vy: rand(0.1, 0.7), drag: 0.93,
        from: 34, to: 54, life: 24, rot: rand(0, 6), alpha: 0.75, add: false, tint: 0xfff3e2, back: true,
      })
    }
  }

  /** 贴地冲击：下砸、如意砸和震地波共用 */
  shock(x: number, big: boolean, y = 0) {
    const k = big ? 1 : 0.7
    this.add({ tex: 'circle_05', x, y: y - 2, from: 30, to: 300 * k, sy: 0.24, life: 16, tint: 0xffc46b })
    this.add({ tex: 'scorch_02', x, y: y + 2, from: 150 * k, to: 170 * k, sy: 0.26, life: 46, add: false, tint: 0x1b1522, alpha: 0.75, back: true })
    this.add({ tex: 'light_03', x, y: y - 8, from: 220 * k, to: 60, sy: 0.4, life: 9, tint: 0xffe0a0 })
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1
      this.add({
        tex: pick(['dirt_01', 'dirt_02']), x: x + side * i * 8 * k, y: y - 14, vx: side * rand(1, 4) * k, vy: rand(-3.4, -1), gravity: 0.16, drag: 0.96,
        from: 40 * k, to: 76 * k, life: Math.round(rand(16, 28)), rot: rand(0, 6), add: false, tint: 0x8b7f92, alpha: 0.85,
      })
    }
    this.shatter(x, y - 6, 0, big ? 16 : 8, [0x8d8590, 0x5f5868, 0xb9afb4], 9)
    this.dust(x, y, big ? 14 : 8, 6)
    this.shake(big ? 8 : 5)
  }

  // ---------- 技能 ----------

  whirlTick(x: number, y: number, frame: number) {
    // 一截接一截的火弧，连成一圈转着的火轮
    if (frame % 3 === 0) this.show.blade({ x, y: y - 44, r: 122, from: frame * 0.72, to: frame * 0.72 + 2.9, wide: 30, flat: 0.32, tilt: Math.sin(frame * 0.3) * 0.08, life: 10, tones: FIRE })
    this.add({ tex: 'twirl_02', x, y: y - 44, from: 210, to: 240, sy: 0.32, life: 7, rot: frame * 0.7, tint: 0xff8a3c, alpha: 0.5 })
    if (frame % 3 === 0) {
      const side = frame % 2 ? 1 : -1
      this.add({
        tex: 'flame_04', x: x + side * rand(50, 92), y: y - rand(20, 60), vx: side * rand(1, 3), vy: rand(-2.4, -0.6), drag: 0.94,
        from: 46, to: 14, life: 16, rot: rand(-0.6, 0.6), tint: pick([0xff7a2c, 0xffc04d]),
      })
      this.add({ tex: `arc1_${1 + (frame % 6)}`, x, y: y - 46, from: 190, sy: 0.4, sx: side, life: 6, tint: 0xffc890, alpha: 0.8 })
    }
    if (frame % 6 === 0) this.dust(x, 0, 2, 5)
  }

  /** 风火棍最后一击：火轮猛地涨开 */
  whirlEnd(x: number, y: number) {
    for (const [r, from, delay] of [[168, 0, 0], [168, Math.PI, 0], [204, 1.2, 3], [204, 1.2 + Math.PI, 3]]) this.show.blade({ x, y: y - 44, r, from, to: from + 3.3, wide: 46, flat: 0.34, life: 17, delay, tones: FIRE })
    this.add({ tex: 'circle_02', x, y: y - 10, from: 80, to: 460, sy: 0.24, life: 18, tint: 0xffb35c })
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      this.add({ tex: 'flame_04', x: x + Math.cos(a) * 90, y: y - 40 + Math.sin(a) * 26, vx: Math.cos(a) * rand(3, 7), vy: rand(-4.4, -1), drag: 0.93, from: rand(50, 90), to: 14, life: Math.round(rand(16, 28)), tint: pick([0xff7a2c, 0xffc04d]) })
    }
    this.shake(6)
  }

  /**
   * 突刺出手：棍尖顶出一道矛头形的枪芒，套着气环，脚下蹬起一蓬土。
   * h 是棍子的高度，tip 是棍尖离脚下多远，speed 让特效跟着人往前滑
   */
  thrust(x: number, h: number, dir: number, tip: number, speed: number, drag: number, y: number) {
    const flow = { vx: speed * dir, drag }
    this.lances.push({ x, y: h, dir, tip, vx: speed * dir, drag, age: 0 })
    this.add({ tex: 'star_08', x: x + dir * (tip + 16), y: h, from: 40, to: 104, life: 8, alpha: 0.75, tint: 0xffe9b0, ...flow })
    // 气环竖着压扁，像被棍尖捅穿
    for (const [at, size, delay] of [[0, 150, 0], [-62, 112, 3]]) this.add({ tex: 'circle_02', x: x + dir * (tip + at), y: h, from: size * 0.3, to: size, sx: 0.34, life: 15, delay, tint: 0xffd48a, alpha: 0.85, ...flow })
    for (let i = 0; i < 8; i++) {
      const a = rand(-0.34, 0.34)
      const v = rand(13, 21)
      this.add({ tex: 'trace_01', x: x + dir * tip, y: h, vx: Math.cos(a) * v * dir, vy: Math.sin(a) * v, drag: 0.86, aim: true, from: rand(50, 90), to: 14, sx: 0.4, life: Math.round(rand(12, 18)), tint: pick([0xffffff, 0xffd27a, 0xff9a3c]) })
    }
    this.dust(x - dir * 22, y, 9, 4)
    this.shake(3)
  }

  /** 枪芒：外橙、中金、芯白三层矛头，往前窜一截后从尾部开始消散 */
  private drawLance(g: G, n: Lance) {
    const t = n.age / LANCE_LIFE
    const fade = 1 - t ** 2.4
    const at = (u: number, v: number) => ({ x: n.x + n.dir * u, y: n.y + v })
    const point = n.tip + 30 + 46 * easeOut(t)
    const tail = lerp(30, n.tip * 0.86, t ** 1.4)
    const wide = 34 * Math.min(1, (n.age + 1) / 3) * (1 - t * 0.7)
    for (const [k, color, alpha] of [[1, 0xff7a24, 0.62], [0.66, 0xffc348, 0.9], [0.34, 0xfffbe6, 1]] as const) {
      const [w, tipU] = [wide * k, point - (1 - k) * 26]
      const [barb, neck] = [tipU - 74 * (0.5 + k * 0.5), tipU - 50 * (0.5 + k * 0.5)]
      g.fillStyle(color, alpha * fade)
      for (const side of [-1, 1]) {
        const [a, b, c] = [at(tipU, 0), at(barb, w * side), at(neck, 0)]
        g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y)
      }
      poly(g, [at(neck + 8, -w * 0.3), at(neck + 8, w * 0.3), at(tail, w * 0.1), at(tail, -w * 0.1)], color, alpha * fade)
    }
    // 螺旋劲风：两股气流缠着棍身往前拧
    for (const turn of [0, Math.PI]) {
      const end = point - 58
      for (let u = tail; u < end; u += 8) {
        const swirl = (v: number) => Math.sin(v * 0.055 - n.age * 0.75 + turn) * wide * 0.8 * Math.min(1, (v - tail) / 40)
        const [a, b] = [at(u, swirl(u)), at(u + 8, swirl(u + 8))]
        g.lineStyle(1.2 + ((u - tail) / Math.max(1, end - tail)) * 2.4, 0xfff0c8, 0.8 * fade).lineBetween(a.x, a.y, b.x, b.y)
      }
    }
  }

  /** 突刺前冲途中：身后拖出的风线和贴地的扬尘 */
  thrustTrail(x: number, y: number, dir: number, k: number) {
    this.add({ tex: 'trace_01', x: x - dir * rand(20, 60), y: y - rand(14, 78), rot: Math.PI / 2, from: rand(110, 190) * k, to: 40, sx: 0.32, life: 11, tint: 0xffdca0, alpha: 0.75 * k })
    if (Math.random() < 0.6) this.dust(x - dir * 18, y, 1, 2)
  }

  cloudDash(x: number, y: number, dir: number) {
    this.add({ tex: 'smoke_07', x: x - dir * 20, y: y - 6, vx: -dir * rand(0, 2), vy: rand(-0.5, 0.2), from: 54, to: 26, life: 22, rot: rand(0, 6), add: false, alpha: 0.85, tint: 0xfff0de, back: true })
    this.add({ tex: 'trace_01', x: x - dir * 50, y: y - rand(10, 90), rot: Math.PI / 2, from: rand(120, 210), to: 40, sx: 0.4, life: 10, tint: 0xbfe6ff, alpha: 0.8 })
  }

  burst(x: number, y: number, tint: number, size = 1) {
    this.add({ tex: 'star_06', x, y, from: 30, to: 170 * size, life: 11, tint: 0xffffff })
    this.add({ tex: 'magic_05', x, y, from: 40, to: 150 * size, life: 16, vr: 0.08, tint })
    for (let i = 0; i < 6; i++) {
      this.add({ tex: 'smoke_07', x, y, vx: rand(-2.4, 2.4), vy: rand(-2.4, 1), drag: 0.9, from: 24, to: 60 * size, life: 22, rot: rand(0, 6), add: false, alpha: 0.7, tint: 0xfff0d2 })
    }
  }

  bindCast(x: number, y: number) {
    this.add({ tex: 'circle_05', x, y, from: 40, to: 640, life: 22, alpha: 0.55, tint: 0xffd75e })
    this.add({ tex: 'circle_02', x, y, from: 20, to: 520, life: 26, tint: 0xffd98a, alpha: 0.4 })
    this.add({ tex: 'magic_02', x, y, from: 120, to: 460, life: 30, vr: 0.05, alpha: 0.7, tint: 0xffc83d, back: true })
    this.flash = 0.18
    this.flashColor = 0xffe08a
    this.shake(3)
  }

  bound(x: number, y: number) {
    this.add({ tex: 'star_04', x, y: y - 40, from: 160, to: 40, life: 14, tint: 0xffe27a })
  }

  unbound(x: number, y: number, power: number) {
    const k = Math.min(1.5, 0.5 + power * 0.07)
    this.add({ tex: 'circle_05', x, y: y - 40, from: 40, to: 240 * k, life: 14, tint: 0xffd75e })
    this.add({ tex: 'spark_01', x, y: y - 40, from: 60, to: 210 * k, life: 12, rot: rand(0, 6), tint: 0xffe9a0 })
    this.shatter(x, y - 40, 0, 10, [0xffe27a, 0xffc83d, 0xfff6d0], 8)
    if (power > 4) this.shake(5)
  }

  /** 挑山出手：一弯青色刀光从脚下撩到头顶，旋风托着人往上走 */
  launch(x: number, y: number, dir: number) {
    this.show.blade(aim(dir, { x: x + dir * 26, y: y - 66, r: 126, from: 2.1, to: -1.8, wide: 54, life: 17, tones: WIND }))
    this.show.blade(aim(dir, { x: x + dir * 40, y: y - 84, r: 146, from: 1.5, to: -1.5, wide: 16, life: 15, delay: 3, tones: WIND }))
    for (let i = 0; i < 4; i++) {
      this.add({ tex: 'twirl_02', x: x + dir * 62, y: y - 14 - i * 26, vy: -5 - i * 1.6, drag: 0.95, from: 70 + i * 16, to: 170 + i * 26, sy: 0.3, life: 18 + i * 2, delay: i * 2, rot: i, tint: 0x8ff5e2, alpha: 0.8 })
    }
    this.add({ tex: 'light_03', x: x + dir * 62, y: y - 120, from: 200, to: 380, sx: 0.26, life: 15, tint: 0x6fe8d8, alpha: 0.6 })
    for (let i = 0; i < 9; i++) this.add({ tex: 'trace_01', x: x + dir * 62 + rand(-46, 46), y: y - rand(0, 60), vy: rand(-22, -12), drag: 0.9, from: rand(60, 120), to: 16, sx: 0.4, life: Math.round(rand(14, 22)), delay: i % 4, tint: pick([0xffffff, 0x9ff5e6, 0x5fd8e8]) })
    this.dust(x + dir * 50, y, 10, 5)
    this.shake(5)
  }

  /** 被挑飞的敌人身下，一缕旋风托着它往上走 */
  updraft(x: number, y: number) {
    this.add({ tex: 'trace_01', x: x + rand(-22, 22), y: y + rand(0, 30), vy: rand(-5, -2), from: rand(70, 130), to: 24, sx: 0.4, life: 13, tint: pick([0xd8fff6, 0x7ff0dc]), alpha: 0.8 })
    this.add({ tex: 'twirl_02', x, y: y + 6, from: 60, to: 130, sy: 0.3, life: 13, rot: rand(0, 6), tint: 0x8ff5e2, alpha: 0.45 })
  }

  /** 借风：半空的妖怪撞上同伙，一圈气浪顺着风摊开 */
  lend(x: number, y: number, dir: number) {
    this.add({ tex: 'star_08', x, y, from: 50, to: 190, life: 9, rot: rand(0, 3), tint: 0xeafff6 })
    this.add({ tex: 'circle_05', x, y, vx: dir * 5, drag: 0.92, from: 40, to: 230, sx: 0.5, life: 15, tint: 0x9ff0d8 })
    for (let i = 0; i < 9; i++) {
      this.add({ tex: 'trace_01', x: x - dir * rand(0, 40), y: y + rand(-44, 44), vx: dir * rand(9, 19), drag: 0.92, aim: true, from: rand(70, 130), to: 14, sx: 0.42, life: Math.round(rand(12, 20)), tint: pick([0xffffff, 0xbff7e4, 0x7fe6cc]) })
    }
    this.shout(x, y - 58, '借风', '#bff7e4')
    this.shake(6)
  }

  /** 皮囊破了：一股气从背后喷出来，补丁乱飞 */
  bagBurst(x: number, y: number, dir: number) {
    this.add({ tex: 'star_08', x: x - dir * 26, y: y - 44, from: 40, to: 150, life: 9, rot: rand(0, 3), tint: 0xfff1d4 })
    for (let i = 0; i < 10; i++) this.add({ tex: 'smoke_08', x: x - dir * 24, y: y - 42, vx: -dir * rand(3, 10), vy: rand(-3, 2), drag: 0.92, from: rand(26, 44), to: rand(70, 110), life: Math.round(rand(18, 30)), rot: rand(0, 6), add: false, alpha: 0.6, tint: 0xf0dcc0 })
    this.shatter(x - dir * 24, y - 42, -dir, 12, enemyLooks.weasel.debris, 8)
    this.shout(x, y - 84, '破囊', '#ffd98f')
    this.shake(5)
  }

  /** 漏着气乱窜时身后喷的那一溜烟 */
  bagTrail(x: number, y: number, dir: number) {
    this.add({ tex: 'smoke_08', x: x - dir * 24, y: y + rand(-10, 10), vx: -dir * rand(1, 4), vy: rand(-1, 1), from: rand(20, 32), to: rand(50, 74), life: 18, rot: rand(0, 6), add: false, alpha: 0.5, tint: 0xf0dcc0 })
  }

  /** 被乱窜的、乘风飞来的同伙撞上 */
  bowled(x: number, y: number, dir: number) {
    this.add({ tex: 'star_08', x, y, from: 40, to: 140, life: 8, rot: rand(0, 3), tint: 0xfff3d0 })
    this.dust(x - dir * 10, y + 40, 5, 3)
    this.shake(4)
  }

  /** 皮囊吹出来的一股股风 */
  bellow(x: number, y: number, dir: number, reach: number) {
    this.add({ tex: 'trace_01', x: x + dir * rand(0, 30), y: y + rand(-44, 34), vx: dir * rand(15, 24), aim: true, from: rand(110, 190), to: 40, sx: 0.36, life: Math.round((reach / 22) * rand(0.8, 1.1)), alpha: 0.6, tint: pick([0xffffff, 0xeafff6, 0xffe9bd]) })
    if (Math.random() < 0.6) this.add({ tex: 'smoke_08', x, y: y + rand(-14, 14), vx: dir * rand(10, 15), vy: rand(-1.4, 1.4), from: 26, to: rand(110, 160), life: 24, rot: rand(0, 6), add: false, alpha: 0.6, tint: 0xf6ecd8 })
  }

  /** 线断了：一道寒光，两头的线头卷起来 */
  cut(x: number, y: number) {
    this.add({ tex: 'star_06', x, y, from: 40, to: 170, life: 10, rot: 0.7, tint: 0xffffff })
    for (let i = 0; i < 6; i++) this.add({ tex: 'spark_05', x, y, vx: rand(-5, 5), vy: rand(-5, 3), drag: 0.9, from: 34, to: 10, life: 14, rot: rand(0, 6), tint: 0xfff3d8 })
    this.shout(x, y - 40, '断线', '#fff3d8')
    this.shake(3)
  }

  /** 竹刺破土 */
  stake(x: number) {
    this.dust(x, 0, 6, 4)
    this.shatter(x, -8, 0, 6, [0x6b5236, 0xd9a45c, 0xffe6b0], 6)
    this.shake(2.4)
  }

  /** 篾骨将被挑散了架子 */
  splay(x: number, y: number) {
    this.shatter(x, y - 70, 0, 18, enemyLooks.bamboo.debris, 9)
    this.add({ tex: 'circle_05', x, y: y - 64, from: 50, to: 230, life: 14, tint: 0xffe6b0 })
    this.shout(x, y - 150, '散架', '#ffe6b0')
    this.shake(5)
  }

  /** 龙头擦过低谷，扬起一蓬土 */
  scrape(x: number, dir: number) {
    this.dust(x, 0, 9, 5)
    this.shatter(x, -8, dir, 7, enemyLooks.kite.debris, 7)
    this.shake(3)
  }

  /** 线轴咚地一声卡进地里 */
  spoolStuck(x: number, dir: number) {
    this.dust(x, 0, 10, 5)
    this.shatter(x, -10, -dir, 9, [0xc98d55, 0x6f4426, 0xfff6e2], 7)
    this.add({ tex: 'circle_05', x, y: -16, from: 30, to: 170, life: 14, tint: 0xffe14d })
    this.shake(4)
  }

  /** 拽住了线轴 */
  caught(x: number, y: number) {
    this.add({ tex: 'star_06', x, y, from: 60, to: 260, life: 12, rot: 0.6, tint: 0xffffff })
    for (let i = 0; i < 2; i++) this.add({ tex: 'circle_05', x, y, from: 40, to: 240 + i * 120, life: 18, delay: i * 5, tint: 0xffe14d })
    this.shatter(x, y, 0, 12, [0xfff6e2, 0xffe14d, 0xc98d55], 9)
    this.shout(x, y - 74, '拽住了', '#ffe14d')
    this.punch = Math.max(this.punch, 0.06)
    this.shake(8)
  }

  /** 一头扎进云里，留下一道往上的气流 */
  soaring(x: number) {
    for (let i = 0; i < 9; i++) this.add({ tex: 'smoke_07', x: x + rand(-30, 30), y: -60 - i * 34, vy: -rand(3, 6), drag: 0.95, from: 40, to: 90, life: 22 + i, rot: rand(0, 6), alpha: 0.6, add: false, tint: 0xfff3e2, back: true })
    this.shatter(x, -200, 0, 12, enemyLooks.kite.debris, 8)
    this.shake(5)
  }

  /** 往下拽了一把 */
  heaved(x: number, y: number) {
    this.add({ tex: 'star_06', x, y, from: 40, to: 150, life: 9, rot: rand(0, 3), tint: 0xffe9a8 })
    this.shatter(x, y, 0, 5, [0xfff6e2, 0xffe14d, 0xc98d55], 6)
    for (const side of [-1, 1]) this.add({ tex: 'spark_05', x: x + side * 26, y: y - 20, vy: 5, drag: 0.9, from: 40, to: 12, life: 12, rot: Math.PI / 2, tint: 0xffe14d })
    this.shake(3)
  }

  /** 拽赢了，从天上摔下来 */
  reeled(x: number, damage: number) {
    this.numbers.push({ x: x + 30, y: -150, vx: 0.6, vy: -1.6, life: 60, text: String(damage), size: 34, color: '#ff9a3c' })
    this.add({ tex: 'circle_05', x, y: -30, from: 60, to: 420, life: 24, tint: 0xffe14d })
    this.flash = Math.max(this.flash, 0.3)
    this.flashColor = 0xfff0c0
    this.punch = Math.max(this.punch, 0.08)
    this.shake(12)
  }

  /** 线脱手了 */
  slipped(x: number, y: number) {
    for (let i = 0; i < 8; i++) this.add({ tex: 'spark_05', x, y, vx: rand(-6, 6), vy: rand(-7, 2), drag: 0.9, from: 40, to: 10, life: 16, rot: rand(0, 6), tint: 0xfff3d8 })
    this.shout(x, y + 60, '脱手', '#ff9a7a')
    this.shake(6)
  }

  /** 一排小纸鸢扎进地里，空当那一截不起土 */
  rowDive(gap: number, lo: number, hi: number) {
    for (let x = lo; x <= hi; x += 92) if (Math.abs(x - gap) > 90) this.dust(x, 0, 3, 3)
    this.shake(6)
  }

  /** 断线鸢一头栽到地上 */
  felled(x: number) {
    this.shock(x, true)
    this.shatter(x, -40, 0, 20, enemyLooks.kite.debris, 10)
    this.shake(12)
  }

  /** 沙燕：闪身穿过去，在敌人身上划一道 */
  graze(x: number, y: number, dir: number) {
    this.add({ tex: 'trace_01', x: x - dir * 70, y, vx: dir * 26, drag: 0.84, aim: true, from: 210, to: 60, sx: 0.3, life: 11, tint: 0xffffff })
    this.add({ tex: 'star_06', x, y, from: 40, to: 130, life: 9, rot: 0.5, tint: 0xff9a7c })
    for (let i = 0; i < 4; i++) this.add({ tex: 'spark_05', x, y, vx: dir * rand(3, 8), vy: rand(-4, 3), drag: 0.9, from: 30, to: 8, life: 13, rot: rand(0, 6), tint: pick([0xe0402e, 0x51547e, 0xfffaf0]) })
  }

  /** 风囊：突刺刺出一阵风 */
  squall(x: number, y: number, dir: number, reach: number) {
    for (let i = 0; i < 12; i++) this.add({ tex: 'trace_01', x: x + dir * rand(10, 70), y: y + rand(-64, 40), vx: dir * rand(16, 26), drag: 0.94, aim: true, from: rand(130, 220), to: 40, sx: 0.36, life: Math.round((reach / 16) * rand(0.8, 1.1)), alpha: 0.75, tint: pick([0xffffff, 0xeafff6, 0xffe3ac]) })
    for (let i = 0; i < 3; i++) this.add({ tex: 'circle_05', x: x + dir * (40 + i * 60), y, vx: dir * 6, drag: 0.92, from: 50, to: 190 - i * 24, sx: 0.36, life: 15, delay: i * 3, tint: 0xfff0c8, alpha: 0.4 })
    this.dust(x + dir * 60, 0, 8, 6)
    this.shake(4)
  }

  /** 竹骨：左右两排竹刺一起蹿出来 */
  spikes(x: number, reach: number) {
    for (let far = -reach; far <= reach; far += 40) this.dust(x + far, 0, 2, 3)
    this.add({ tex: 'circle_05', x, y: 0, from: 60, to: reach * 2.2, sy: 0.24, life: 15, tint: 0xfff0b8 })
    this.shatter(x, -10, 0, 14, [0xd9a45c, 0xffe6b0, 0x8fc45a], 8)
    this.shake(6)
  }

  /** 牵线：纸鹰扑中了 */
  petHit(x: number, y: number) {
    this.add({ tex: 'star_06', x, y, from: 40, to: 160, life: 10, rot: rand(0, 3), tint: 0xffe9a8 })
    for (let i = 0; i < 6; i++) this.add({ tex: 'spark_05', x, y, vx: rand(-5, 5), vy: rand(-6, 1), drag: 0.9, from: 30, to: 8, life: 14, rot: rand(0, 6), tint: pick([0xf0c988, 0xffffff]) })
    this.shake(3)
  }

  /** 龙鸢：第二轮末一下，一股风把四周卷上天 */
  whirlUp(x: number, y: number, reach: number) {
    for (let i = 0; i < 4; i++) this.add({ tex: 'twirl_02', x, y: -10 - i * 44, vy: -5 - i, from: 90 + i * 20, to: reach * (1.3 + i * 0.28), sy: 0.34, life: 20 + i * 3, rot: rand(0, 6), tint: i % 2 ? 0xffb27a : 0x9fe6f0, alpha: 0.75 })
    for (let i = 0; i < 16; i++) this.add({ tex: 'trace_01', x: x + rand(-reach, reach), y: rand(-40, 0), vy: rand(-22, -11), drag: 0.93, from: rand(90, 160), to: 20, sx: 0.4, life: Math.round(rand(14, 24)), tint: pick([0xffffff, 0xffd9b0, 0xbff0f6]) })
    this.add({ tex: 'circle_05', x, y: Math.min(-20, y - 30), from: 50, to: reach * 2.2, sy: 0.4, life: 16, tint: 0xffd9a0 })
    this.shake(6)
  }

  /** 坐在地上哭，眼泪往两边飞 */
  weep(x: number, y: number) {
    for (const side of [-1, 1]) this.shatter(x + side * 9, y, side, 1, [0x9fd8ff, 0xdff3ff], 3)
  }

  /** 离了地的东西被风带着走时，身后拖出的风丝 */
  windTrail(x: number, y: number, dir: number) {
    this.add({ tex: 'trace_01', x: x - dir * rand(10, 36), y: y + rand(-26, 22), vx: dir * rand(4, 8), aim: true, from: rand(50, 90), to: 16, sx: 0.34, life: 11, alpha: 0.6, tint: pick([0xffffff, 0xcff7ea]) })
  }

  /** 赶月起手：明月升起，脚下荡开一圈气浪，人顺着一道光窜上半空 */
  chaseRise(x: number, y: number, dir: number) {
    this.show.moonrise(x + dir * 44, Math.min(y - 62, -196))
    this.add({ tex: 'circle_05', x, y: y - 4, from: 40, to: 330, sy: 0.24, life: 17, tint: 0x9fd8ff })
    this.add({ tex: 'light_03', x, y: y - 110, from: 260, to: 460, sx: 0.24, life: 16, tint: 0x8ec6ff, alpha: 0.75 })
    for (let i = 0; i < 10; i++) this.add({ tex: 'trace_01', x: x + rand(-40, 40), y: y - rand(0, 50), vy: rand(-24, -12), drag: 0.9, from: rand(80, 150), to: 16, sx: 0.4, life: Math.round(rand(14, 22)), tint: pick([0xffffff, 0xbfe6ff, 0x7fb8ff]) })
    this.dust(x, y, 10, 5)
    this.shake(4)
  }

  /** 赶月的五棍：五道月牙刀光，方向一棍一变。step 从 0 数起 */
  chaseHit(x: number, y: number, dir: number, step: number) {
    this.show.blade(aim(dir, { x: x + dir * 40, y: y - 54, wide: 44, life: 15, tones: MOON, ...MOON_BLADES[step % MOON_BLADES.length] }))
    this.show.cut(x + dir * 58, y - 50, dir * [0.5, -0.7, 0.08, -1.1, 0.8][step % 5], 124, MOON)
    this.add({ tex: 'star_06', x: x + dir * 58, y: y - 50, from: 60, to: 190, life: 9, rot: rand(0, 3), tint: 0xbfe0ff })
    this.add({ tex: 'spark_05', x: x + dir * 58, y: y - 50, from: 50, to: 170, life: 9, rot: rand(0, 6), tint: 0x7fb8ff, alpha: 0.8 })
    for (let i = 0; i < 3; i++) this.add({ tex: 'star_04', x: x + dir * 58 + rand(-30, 30), y: y - 50 + rand(-30, 30), vx: rand(-3, 3), vy: rand(-3, 2), from: rand(24, 44), to: 6, life: Math.round(rand(18, 30)), tint: pick([0xffffff, 0xbfe6ff]) })
    this.shake(3)
  }

  /** 赶月抡圆了的那一顿：月光往棍梢收 */
  chaseCharge(x: number, y: number) {
    this.add({ tex: 'circle_02', x, y, from: 190, to: 20, life: 8, tint: 0xbfe6ff })
    this.add({ tex: 'star_06', x, y, from: 30, to: 130, life: 8, tint: 0xffffff })
  }

  /** 赶月最后一棍：一整轮大刀光劈下来，身后的明月也跟着裂成两半 */
  chaseFinish(x: number, y: number, dir: number) {
    this.show.blade(aim(dir, { x: x + dir * 14, y: y - 62, r: 196, from: -2.7, to: 1.35, wide: 92, life: 21, tones: MOON }))
    this.show.blade(aim(dir, { x: x + dir * 14, y: y - 62, r: 226, from: -2.3, to: 1.2, wide: 20, life: 19, delay: 3, tones: MOON }))
    this.show.moonSplit(dir * 1.02)
    this.show.cut(x + dir * 44, y - 62, dir * 1.02, 330, MOON)
    this.add({ tex: 'spark_05', x: x + dir * 62, y: y - 30, from: 90, to: 330, life: 12, rot: rand(0, 6), tint: 0x8ec6ff })
    for (let i = 0; i < 12; i++) this.add({ tex: 'star_04', x: x + dir * 44 + rand(-90, 90), y: y - 62 + rand(-90, 90), vx: rand(-4, 4), vy: rand(-4, 2), drag: 0.96, from: rand(26, 56), to: 6, life: Math.round(rand(24, 44)), tint: pick([0xffffff, 0xbfe6ff, 0x8ec6ff]) })
    this.flash = 0.34
    this.flashColor = 0xcfe6ff
    this.punch = 0.07
    this.shake(9)
  }

  /** 敌人从半空被砸到地上：月光炸开，地面裂出一片坑，土石往两边掀 */
  crater(x: number, y: number) {
    // 小平台站不下那么大一片裂纹
    this.show.crack(x, y, y < -4 ? 90 : 210, MOON)
    // 一连砸下好几个的时候，后面几个只裂地、荡一圈，不然糊成一片
    const crowded = this.sinceCrater < 14
    this.sinceCrater = 0
    this.show.throwRocks(x, y, crowded ? 4 : 12)
    if (crowded) {
      this.add({ tex: 'circle_02', x, y: y - 6, from: 50, to: 430, sy: 0.23, life: 20, tint: 0xbfe6ff })
      this.dust(x, y, 8, 6)
      this.shake(10)
      return
    }
    this.shock(x, true, y)
    this.add({ tex: 'light_03', x, y: y - 170, from: 420, to: 620, sx: 0.3, life: 18, tint: 0x9fd8ff, alpha: 0.95 })
    this.add({ tex: 'light_01', x, y: y - 20, from: 380, to: 120, life: 11, tint: 0xdfeeff })
    for (const [size, delay] of [[430, 0], [620, 4]]) this.add({ tex: 'circle_02', x, y: y - 6, from: 50, to: size, sy: 0.23, life: 20, delay, tint: 0xbfe6ff })
    this.add({ tex: 'spark_05', x, y: y - 28, from: 120, to: 380, life: 13, rot: rand(0, 6), tint: 0x8ec6ff })
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1
      this.add({
        tex: pick(['smoke_04', 'smoke_07']), x: x + side * rand(10, 50), y: y - rand(4, 26), vx: side * rand(5, 13), vy: rand(-2.6, -0.2), drag: 0.9, add: false,
        from: 44, to: rand(90, 150), life: Math.round(rand(26, 44)), rot: rand(0, 6), vr: rand(-0.03, 0.03), alpha: 0.7, tint: 0xd8d6e8,
      })
    }
    for (let i = 0; i < 12; i++) this.add({ tex: 'trace_01', x: x + rand(-70, 70), y: y - 10, vx: rand(-3, 3), vy: rand(-24, -11), drag: 0.91, aim: true, from: rand(70, 140), to: 14, sx: 0.42, life: Math.round(rand(14, 24)), tint: pick([0xffffff, 0xbfe6ff, 0x7fb8ff]) })
    this.flash = 0.42
    this.flashColor = 0xdcecff
    this.punch = 0.09
    this.shake(16)
  }

  /** 撼岳蓄力：四周的光点往棍梢聚，k 是蓄了几成 */
  gather(x: number, y: number, k: number) {
    const a = rand(0, Math.PI * 2)
    const r = rand(60, 110) * (1.15 - k * 0.4)
    this.add({ tex: 'spark_01', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r * 0.075, vy: -Math.sin(a) * r * 0.075, from: 26, to: 8, life: 13, tint: pick([0xffd27a, 0xff9a3c]) })
    this.add({ tex: 'light_03', x, y, from: 40 + k * 90, to: 30 + k * 60, life: 4, alpha: 0.3 + k * 0.4, tint: 0xffb347 })
  }

  /** 撼岳砸落：一线地裂往前窜，碎石和火光一起掀起来 */
  cleave(x: number, y: number, dir: number) {
    this.show.blade(aim(dir, { x: x - dir * 110, y: y - 62, r: 208, from: -2.7, to: 0.42, wide: 96, life: 20, tones: FIRE }))
    this.show.crack(x + dir * 30, y, y < -4 ? 110 : 270, FIRE)
    this.show.throwRocks(x + dir * 20, y, 11, dir)
    this.add({ tex: 'circle_02', x, y: y - 6, from: 60, to: 460, sy: 0.22, life: 20, tint: 0xffe2a8 })
    this.add({ tex: 'spark_05', x, y: y - 26, from: 110, to: 340, life: 13, tint: 0xffa23a })
    for (let i = 0; i < 9; i++) {
      this.add({
        tex: 'flame_04', x: x + dir * (i * 26 - 60), y: y - 10, vx: dir * rand(0.4, 2), vy: rand(-8, -3.4), drag: 0.94,
        from: rand(50, 92), to: 16, life: Math.round(rand(14, 24)) + i, tint: pick([0xff8a3c, 0xffd27a]),
      })
    }
    this.shatter(x, y - 10, dir * 2, 20, [0x8d8590, 0x5f5868, 0xffd27a], 12)
    this.flash = 0.34
    this.flashColor = 0xfff2d0
    this.punch = 0.07
    this.shake(14)
  }

  pillarHit(x: number, scale: number) {
    this.shock(x, true)
    this.show.crack(x, 0, 250 * scale, FIRE)
    this.show.throwRocks(x, 0, 12)
    this.add({ tex: 'light_03', x, y: -160, from: 520, to: 700, sx: 0.4 * scale, life: 14, alpha: 0.5, tint: 0xffb95e, back: true })
    this.add({ tex: 'circle_02', x, y: -6, from: 60, to: 620 * scale, sy: 0.22, life: 24, tint: 0xfff0c0 })
    this.add({ tex: 'spark_05', x, y: -30, from: 120, to: 420 * scale, life: 14, tint: 0xffb347 })
    for (let i = 0; i < 12; i++) {
      this.add({
        tex: 'flame_04', x: x + rand(-80, 80) * scale, y: -10, vx: rand(-3, 3), vy: rand(-9, -3), drag: 0.95,
        from: rand(60, 110), to: 20, life: Math.round(rand(16, 30)), tint: pick([0xff8a3c, 0xffd27a]),
      })
    }
    this.shatter(x, -10, 0, 26, [0x8d8590, 0x5f5868, 0xffd27a], 14)
    this.flash = 0.6
    this.flashColor = 0xfff2d0
    this.punch = 0.09
    this.shake(17)
  }

  kill(x: number, y: number, kind: EnemyKind) {
    this.add({ tex: 'star_08', x, y: y - 40, from: 60, to: 300, life: 10, tint: 0xffffff })
    this.shatter(x, y - 40, 0, 16, enemyLooks[kind].debris, 10)
    this.punch = Math.max(this.punch, 0.05)
  }

  vanish(x: number, y: number, kind: EnemyKind) {
    this.shatter(x, y - 20, 0, 14, enemyLooks[kind].debris, 8)
    for (let i = 0; i < 6; i++) {
      this.add({ tex: 'smoke_08', x: x + rand(-20, 20), y: y - 20, vx: rand(-1.5, 1.5), vy: rand(-2, -0.4), from: 40, to: 90, life: 30, rot: rand(0, 6), add: false, alpha: 0.6, tint: 0xcbbfe0 })
    }
    // 魂光飞起，提示获得经验
    for (let i = 0; i < 5; i++) {
      this.add({ tex: 'star_04', x: x + rand(-16, 16), y: y - 20, vx: rand(-0.6, 0.6), vy: rand(-3.4, -1.6), drag: 0.97, from: 34, to: 8, life: 40, delay: i * 2, tint: 0x9dffe6 })
    }
  }

  levelUp(x: number, y: number) {
    this.add({ tex: 'light_03', x, y: y - 90, from: 330, to: 420, sx: 0.4, life: 34, tint: 0xffd75e, back: true })
    this.add({ tex: 'magic_05', x, y: y - 6, from: 60, to: 230, sy: 0.3, life: 40, vr: 0.05, tint: 0xffe27a, back: true })
    for (let i = 0; i < 16; i++) {
      this.add({ tex: 'star_04', x: x + rand(-46, 46), y: y - rand(0, 30), vy: rand(-3.6, -1.2), from: rand(18, 40), to: 6, life: Math.round(rand(26, 50)), delay: i, tint: 0xffe9a0 })
    }
  }

  // ---------- 更新 ----------

  tick() {
    this.show.tick()
    this.sinceCrater++
    this.shakePower = this.shakePower < 0.2 ? 0 : this.shakePower * 0.85
    this.flash = this.flash < 0.02 ? 0 : this.flash * 0.8
    this.punch = this.punch < 0.002 ? 0 : this.punch * 0.82

    for (const f of this.list) {
      if (++f.age <= 0) continue
      const drag = f.drag ?? 1
      f.vx = (f.vx ?? 0) * drag
      f.vy = (f.vy ?? 0) * drag + (f.gravity ?? 0)
      f.x += f.vx
      f.y += f.vy
      f.rot = (f.rot ?? 0) + (f.vr ?? 0)
    }
    this.list = this.list.filter((f) => {
      if (f.age < f.life) return true
      f.img.setVisible(false)
      this.pool.push(f.img)
      return false
    })

    for (const s of this.shards) {
      s.life--
      s.x += s.vx
      s.y += s.vy
      s.rot += s.vr
      s.vy += 0.42
      if (s.y > -2 && s.vy > 0) {
        s.y = -2
        s.vy *= -0.35
        s.vx *= 0.6
      }
    }
    this.shards = this.shards.filter((s) => s.life > 0)

    for (const n of this.lances) {
      n.age++
      n.x += n.vx
      n.vx *= n.drag
    }
    this.lances = this.lances.filter((n) => n.age < LANCE_LIFE)

    for (const n of this.numbers) {
      n.life--
      n.x += n.vx
      n.y += n.vy
      n.vy *= 0.88
      n.vx *= 0.93
    }
    this.numbers = this.numbers.filter((n) => n.life > 0)
  }

  shakeOffset() {
    return { x: rand(-1, 1) * this.shakePower, y: rand(-1, 1) * this.shakePower }
  }

  /** 画在角色身后的那些：明月、夜色、地裂 */
  drawBack(g: G) {
    this.show.drawBack(g)
  }

  draw(g: G) {
    this.show.drawFront(g)
    for (const n of this.lances) this.drawLance(g, n)
    for (const f of this.list) {
      const { img } = f
      if (f.age <= 0) continue
      const t = f.age / f.life
      if (f.frames) {
        const frame = f.frames[Math.min(f.frames.length - 1, Math.floor(t * f.frames.length))]
        if (typeof frame === 'number') img.setFrame(frame)
        else img.setTexture(frame)
      }
      const size = lerp(f.from, f.to ?? f.from, easeOut(t)) / Math.max(img.frame.width, img.frame.height)
      img
        .setVisible(true)
        .setPosition(f.x, f.y)
        // trace 贴图本身是竖直的，朝向速度时要多转 90 度
        .setRotation(f.aim ? Math.atan2(f.vy ?? 0, f.vx ?? 0) + Math.PI / 2 : (f.rot ?? 0))
        .setScale(size * (f.sx ?? 1), size * (f.sy ?? 1))
        .setAlpha((f.alpha ?? 1) * (1 - t * t))
    }
    for (const s of this.shards) {
      const c = Math.cos(s.rot) * s.size
      const d = Math.sin(s.rot) * s.size
      g.fillStyle(s.color, Math.min(1, (s.life / s.max) * 2))
      g.fillTriangle(s.x + c, s.y + d, s.x - d, s.y + c, s.x - c * 0.7, s.y - d * 0.9)
    }
  }
}
