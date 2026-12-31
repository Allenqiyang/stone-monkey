import type Phaser from 'phaser'
import { attackPhase } from '../core/ai'
import type { Enemy } from '../core/enemies'
import { ARCH_GAP, DISC_HALF, DISCS_ON_BODY, jointAt, lashSpan, SPOOL_SIZE, STUCK_FRAMES, WEAVE_JOINT } from '../core/kite'
import { ROW_DIVE, ROW_EVERY, ROW_GAP, ROW_WARN, rowFall, SKY, TUG_HIGH } from '../core/soar'
import { driftTo } from '../core/wind'
import type { World } from '../core/world'
import { makePart, PART_SCALE } from './art'
import { clamp01, easeOut, lerp, type G, type V } from './draw'

/** 平时两节之间隔多远；贴着地时圆片的正中离地多高 */
const JOINT = 27
const LYING = 15
/** 身子越往后越小 */
const taper = (i: number) => 1.06 - (i / DISCS_ON_BODY) * 0.36
const discKeys = ['kiteDiscRed', 'kiteDiscGold', 'kiteDiscBlue']

/** 一只断线鸢拖着的身子和线轴，只管画，伤不伤人由 core/kite.ts 说了算 */
interface Trail {
  joints: V[]
  last: V[]
  /** 线轴画在哪、上一帧在哪、转了多少 */
  spool: V
  spoolLast: V
  spin: number
}

/** 倒下之后散开的一节，打着旋飘走 */
interface Loose extends V {
  vx: number
  vy: number
  key: string
  size: number
  age: number
}
const LOOSE_LIFE = 80
/** 小纸鸢隔多远一只；扎进地里之后立多久才散 */
const KITELING_GAP = 46
const KITELING_STAND = 16

const keyOf = (i: number) => (i === DISCS_ON_BODY ? 'kiteTail' : discKeys[i % discKeys.length])

export class KiteTails {
  private images: Phaser.GameObjects.Image[] = []
  private trails = new Map<number, Trail>()
  private spools: Phaser.GameObjects.Image[] = []
  private loose: Loose[] = []
  private kitelings: Phaser.GameObjects.Image[] = []

  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Container) {}

  clear() {
    this.trails.clear()
    this.loose = []
  }

  /** 每个逻辑帧走一步：第一节跟着龙头，后面一节跟着一节 */
  tick(world: World, time: number) {
    for (const [id, { joints }] of this.trails) {
      if (world.enemies.some((e) => e.id === id && e.state !== 'dead')) continue
      // 龙头散了，身子也一节节地散开
      this.loose.push(...joints.map((p, i) => ({ ...p, vx: Math.sin(i * 2.4) * 2.6, vy: -3.2 - (i % 3) * 1.1, key: keyOf(i), size: taper(i), age: 0 })))
      this.trails.delete(id)
    }
    this.loose = this.loose.filter((n) => {
      n.vy = Math.min(1.7, n.vy + 0.13)
      n.vx *= 0.975
      n.x += n.vx + Math.sin(n.age * 0.12 + n.size * 40) * 0.9
      n.y = Math.min(-LYING, n.y + n.vy)
      return ++n.age < LOOSE_LIFE
    })
    for (const e of world.enemies) {
      if (!e.kite || e.state === 'dead') continue
      const trail = this.trails.get(e.id) ?? this.grow(e)
      this.trails.set(e.id, trail)
      trail.last = trail.joints.map((n) => ({ ...n }))
      trail.spoolLast = { ...trail.spool }
      if (e.hitstop === 0 && e.bound === 0) this.follow(e, trail, time)
      this.reel(world, e, trail, time)
    }
  }

  private grow(e: Enemy): Trail {
    const joints = Array.from({ length: DISCS_ON_BODY + 1 }, (_, i) => ({ x: e.x - e.facing * (46 + i * JOINT), y: e.y - 48 }))
    const spool = { x: e.x, y: e.y + 20 }
    return { joints, last: joints.map((n) => ({ ...n })), spool, spoolLast: { ...spool }, spin: 0 }
  }

  private follow(e: Enemy, { joints }: Trail, time: number) {
    const lying = e.dizzy > 0 || (e.dying && e.away === 0)
    const weaving = e.act === 'weave' && attackPhase(e)?.phase === 'active'
    const gap = weaving ? WEAVE_JOINT : JOINT
    joints.forEach((n, i) => {
      const lead = i === 0 ? { x: e.x - e.facing * 30, y: e.y - 46 } : joints[i - 1]
      const exact = weaving && i < DISCS_ON_BODY ? jointAt(e, i) : null
      if (exact) {
        Object.assign(n, exact)
        return
      }
      // 没人管的时候：晕了就往下掉，不晕就轻轻地飘
      if (lying) n.y += 3.4 + i * 0.12
      else {
        n.y += Math.sin(time * 0.07 - i * 0.62) * 1.15 + 0.12
        n.x -= e.facing * 0.5
      }
      const [dx, dy] = [n.x - lead.x, n.y - lead.y]
      const far = Math.hypot(dx, dy) || 1
      const want = i === 0 ? 20 : gap * taper(i)
      // 拉得太开就跟上，挤得太近就让一让
      const k = far > want ? want / far : lerp(1, want / far, 0.3)
      n.x = lead.x + dx * k
      n.y = Math.min(-LYING * taper(i), lead.y + dy * k)
    })
  }

  /** 线轴：平时挂在脖子底下晃，甩出去就跟着判定走，没了再收回来 */
  private reel(world: World, e: Enemy, trail: Trail, time: number) {
    const n = world.spool?.owner === e.id ? world.spool : null
    const now = e.act === 'lash' ? attackPhase(e) : null
    let to = { x: e.x - e.facing * 8 + Math.sin(time * 0.05) * 7, y: Math.min(-14, e.y + 30) }
    let ease = 0.24
    if (n?.phase === 'tug') {
      to = { x: n.x, y: n.y - SPOOL_SIZE / 2 }
      ease = 0.5
    } else if (n) {
      to = { x: n.x, y: -15 }
      ease = 1
    } else if (now?.phase === 'windup') {
      // 先落到起点，等着甩出去
      const { from } = lashSpan(world, e)
      const k = easeOut(now.k)
      to = { x: lerp(to.x, from - e.facing * 26 * k, k), y: lerp(to.y, -16, k) }
      ease = 0.4
    }
    trail.spin += n?.phase === 'out' ? 0.62 : n?.phase === 'tug' ? 0.05 : n ? 0 : now ? 0.3 * now.k : 0.012
    trail.spool.x = lerp(trail.spool.x, to.x, ease)
    trail.spool.y = lerp(trail.spool.y, to.y, ease)
  }

  private image(i: number, key: string) {
    if (!this.images[i]) this.layer.add((this.images[i] = makePart(this.scene, key)))
    return this.images[i].setTexture(key).setVisible(true)
  }

  /** ground 画在角色后面，line 画在角色前面。head 是龙头插值后的位置 */
  draw(ground: G, sky: G, world: World, time: number, alpha: number, at: (e: Enemy) => V) {
    let n = 0
    let m = 0
    for (const e of world.enemies) {
      const trail = this.trails.get(e.id)
      if (!trail || e.state === 'dead') continue
      const head = at(e)
      const points = trail.joints.map((p, i) => ({ x: lerp(trail.last[i].x, p.x, alpha), y: lerp(trail.last[i].y, p.y, alpha) }))
      const weaving = e.act === 'weave' ? attackPhase(e) : null
      // 会伤人的时候身子泛红
      const hot = weaving && (weaving.phase === 'active' || (weaving.phase === 'windup' && Math.sin(time * (0.3 + weaving.k * 0.9)) > 0.1))
      const tint = hot ? 0xffb0a0 : e.rage ? 0xffdccf : 0xffffff
      this.spine(ground, [{ x: head.x - e.facing * 26, y: head.y - 46 }, ...points])
      for (let i = points.length - 1; i >= 0; i--) {
        const p = points[i]
        const lead = points[i - 1] ?? { x: head.x, y: head.y - 46 }
        const angle = Math.atan2(lead.y - p.y, lead.x - p.x)
        const back = Math.abs(angle) > Math.PI / 2
        const end = i === DISCS_ON_BODY
        const k = PART_SCALE * taper(i) * (end ? 0.9 : 1)
        // 迎着风一扁一扁地转
        const flat = end ? 1 : 0.86 + Math.sin(time * 0.09 - i * 0.7) * 0.12
        this.image(n++, keyOf(i))
          .setPosition(p.x, p.y)
          .setRotation(back ? angle + Math.PI : angle)
          .setScale(k * flat * (back ? -1 : 1), k)
          .setTint(tint)
          .setAlpha(1)
      }
      this.string(sky, world, e, trail, head, time, alpha, m++)
      if (weaving?.phase === 'active') this.lows(ground, e, time)
    }
    for (const p of this.loose) {
      const turn = Math.sin(p.age * 0.13 + p.size * 30)
      this.image(n++, p.key).setPosition(p.x, p.y).setRotation(p.age * 0.05 * Math.sign(p.vx || 1)).setScale(PART_SCALE * p.size * turn, PART_SCALE * p.size).setTint(0xffffff).setAlpha(1 - clamp01((p.age - LOOSE_LIFE + 26) / 26))
    }
    for (; n < this.images.length; n++) this.images[n].setVisible(false)
    for (; m < this.spools.length; m++) this.spools[m].setVisible(false)
    this.shades(ground, world)
    this.rain(ground, sky, world, time)
  }

  /** 串着圆片的两根线 */
  private spine(g: G, points: V[]) {
    for (const [width, color] of [[4, 0x1c1728], [1.8, 0xe8c890]] as const) {
      g.lineStyle(width, color, 0.95)
      for (const side of [-1, 1]) {
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]]
          g.lineBetween(a.x, a.y + side * 9 * taper(i - 1), b.x, b.y + side * 9 * taper(i))
        }
      }
    }
  }

  /** 从脖子牵到线轴的线，和线轴本身。卡在地上的时候发着光，圈走完就要抽回去了 */
  private string(g: G, world: World, e: Enemy, trail: Trail, head: V, time: number, alpha: number, i: number) {
    const n = world.spool?.owner === e.id ? world.spool : null
    const neck = { x: head.x - e.facing * 14, y: head.y - 20 }
    const x = lerp(trail.spoolLast.x, trail.spool.x, alpha)
    const y = lerp(trail.spoolLast.y, trail.spool.y, alpha)
    if (e.away > 0) {
      this.snapped(g, neck, e.facing, time)
      this.spools[i]?.setVisible(false)
      return
    }
    const tug = n?.phase === 'tug'
    const taut = n?.phase === 'stuck' || n?.phase === 'out' || tug
    // 绷紧了就发颤，松着就垂下来
    const sag = taut ? Math.sin(time * 1.7) * (n.phase === 'out' ? 0 : 3) : Math.min(46, Math.hypot(x - neck.x, y - neck.y) * 0.16)
    const mid = (k: number) => ({ x: lerp(neck.x, x, k), y: Math.min(-2, lerp(neck.y, y, k) + Math.sin(k * Math.PI) * sag) })
    for (const [width, color] of [[taut ? 5 : 3.8, 0x1c1728], [taut ? 2.6 : 1.7, taut ? 0xffe9a8 : 0xfff3d8]] as const) {
      g.lineStyle(width, color, 1)
      for (let j = 0; j < 14; j++) {
        const [a, b] = [mid(j / 14), mid((j + 1) / 14)]
        g.lineBetween(a.x, a.y, b.x, b.y)
      }
    }
    if (!this.spools[i]) this.layer.add((this.spools[i] = makePart(this.scene, 'kiteSpool')))
    const stuck = n?.phase === 'stuck'
    this.spools[i]
      .setVisible(true)
      .setPosition(x + (stuck ? Math.sin(time * 1.9) * 1.2 : 0), y)
      .setRotation(stuck || n?.phase === 'caught' ? -0.5 * (n?.dir ?? 1) : trail.spin * e.facing)
      .setScale(PART_SCALE * (stuck || tug ? 1.12 : 1))
      .setTint(0xffffff)
    if (!n || (!stuck && !tug)) return
    // 卡住的时候，圈是还剩多久抽回去；拔河的时候，圈是还差多远脱手
    const left = tug ? clamp01(1 + n.y / TUG_HIGH) : clamp01(1 - n.age / STUCK_FRAMES[+e.rage])
    const r = SPOOL_SIZE * 0.72
    const glow = 0.5 + Math.sin(time * 0.24) * 0.5
    if (tug) this.brink(g, x, time, left)
    g.fillStyle(0xffe14d, 0.16 + 0.14 * glow).fillCircle(x, y, r + 5 + glow * 5)
    g.lineStyle(7, 0x1c1728, 0.6).strokeCircle(x, y, r)
    g.lineStyle(4, left < 0.3 ? 0xff6a4a : 0xffe14d, 1).beginPath().arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left).strokePath()
    // 头顶一个往下指的箭头，远远就看得见
    const tip = y - r - 12 - glow * 7
    g.fillStyle(0x1c1728, 0.9).fillTriangle(x - 13, tip - 19, x + 13, tip - 19, x, tip + 4)
    g.fillStyle(0xffe14d, 1).fillTriangle(x - 9, tip - 16.6, x + 9, tip - 16.6, x, tip)
  }

  /** 挣断了的线头，拖在身后飘 */
  private snapped(g: G, neck: V, facing: number, time: number) {
    const at = (k: number) => ({ x: neck.x - facing * k * 58, y: neck.y + 34 * Math.sin(k * 1.7) + Math.sin(time * 0.3 - k * 5) * 6 * k })
    for (const [width, color] of [[3.8, 0x1c1728], [1.7, 0xfff3d8]] as const) {
      g.lineStyle(width, color, 1)
      for (let j = 0; j < 8; j++) {
        const [a, b] = [at(j / 8), at((j + 1) / 8)]
        g.lineBetween(a.x, a.y, b.x, b.y)
      }
    }
  }

  /** 拔河的那条界线：线轴升过这里就脱手了，越近越红 */
  private brink(g: G, x: number, time: number, left: number) {
    const y = -TUG_HIGH - SPOOL_SIZE / 2
    const near = 1 - left
    const lit = 0.35 + 0.55 * near * (0.7 + Math.sin(time * 0.5) * 0.3)
    for (let i = -4; i <= 4; i++) {
      g.lineStyle(6, 0x1c1728, lit * 0.8).lineBetween(x + i * 26 - 9, y, x + i * 26 + 9, y)
      g.lineStyle(3, near > 0.75 ? 0xff5a3c : 0xffc9ae, lit).lineBetween(x + i * 26 - 8, y, x + i * 26 + 8, y)
    }
    // 从线轴到地面的几道短杠，看得出还要往下拽多远
    for (let h = 24; h < 260; h += 24) g.fillStyle(0xffe14d, 0.34).fillRect(x - 5, -h, 10, 2.4)
  }

  /** 纸鸢雨：红的一片要扎下来，中间留着的空当站得住 */
  private rain(ground: G, sky: G, world: World, time: number) {
    let n = 0
    const { minX, maxX } = world
    for (const e of world.enemies) {
      const r = e.act === 'soar' ? e.kite?.rain : null
      if (!r) continue
      r.gaps.forEach((gap, i) => {
        const age = r.t - i * ROW_EVERY
        const gone = age - ROW_WARN - ROW_DIVE
        if (gone > KITELING_STAND) return
        const k = clamp01(age / ROW_WARN)
        const [a, b] = [gap - ROW_GAP / 2, gap + ROW_GAP / 2]
        if (gone <= 0) {
          ground.fillStyle(0xff4a36, 0.14 + 0.34 * k * k)
          if (a > minX - 40) ground.fillRect(minX - 40, -3, a - minX + 40, 14)
          if (b < maxX + 40) ground.fillRect(b, -3, maxX + 40 - b, 14)
          // 空当两边立两道光，头顶一柱淡淡的亮
          sky.fillStyle(0xfff3c4, 0.05 + 0.1 * k).fillRect(a, -360, ROW_GAP, 366)
          for (const x of [a, b]) sky.lineStyle(3, 0xffe14d, 0.35 + 0.6 * k).lineBetween(x, 10, x, -52 - 26 * k)
          const dip = Math.sin(time * 0.3) * 5
          sky.fillStyle(0x1c1728, 0.7 * k).fillTriangle(gap - 15, -118 + dip, gap + 15, -118 + dip, gap, -92 + dip)
          sky.fillStyle(0xffe14d, k).fillTriangle(gap - 11, -115.6 + dip, gap + 11, -115.6 + dip, gap, -97 + dip)
        }
        // 预警时在云边上抖着，时候一到齐刷刷扎下来
        const fall = rowFall(age)
        const y = age <= ROW_WARN ? -322 + Math.sin(time * 0.4) * 2 : lerp(SKY * 0.7, -20, fall)
        for (let x = minX - 20; x <= maxX + 20; x += KITELING_GAP) {
          if (x > a - 14 && x < b + 14) continue
          const j = Math.sin(x * 1.7)
          this.kiteling(n++)
            .setPosition(x + (age <= ROW_WARN ? Math.sin(time * 0.9 + x) * 2 : 0), y + j * 7 * (1 - fall))
            .setRotation(gone > 0 ? j * 0.22 + Math.sin(time * 0.8 + x) * 0.05 : j * 0.08)
            .setAlpha(age <= ROW_WARN ? k * 0.85 : 1 - clamp01(gone / KITELING_STAND))
        }
      })
    }
    for (; n < this.kitelings.length; n++) this.kitelings[n].setVisible(false)
  }

  private kiteling(i: number) {
    if (!this.kitelings[i]) this.layer.add((this.kitelings[i] = makePart(this.scene, 'kiteling')))
    return this.kitelings[i].setVisible(true)
  }

  /** 穿拱时，身子还没走完的低谷一直亮着 */
  private lows(g: G, e: Enemy, time: number) {
    const tail = jointAt(e, DISCS_ON_BODY - 1)
    for (const k of [-1, 0, 1]) {
      const x = e.aimX + k * ARCH_GAP
      const dir = Math.sign((e.kite!.path![1]?.x ?? 0) - e.kite!.path![0].x) || 1
      if (tail && (tail.x - x) * dir > DISC_HALF) continue
      g.fillStyle(0xff4a36, 0.42 + Math.sin(time * 0.5) * 0.12).fillEllipse(x, 4, 112, 20)
    }
  }

  /** 飘下来的圆纸鸢：影子画在真正的落点上，越近越实 */
  private shades(g: G, world: World) {
    for (const s of world.shots) {
      if (s.act !== 'rattle' || s.reflected) continue
      const k = clamp01(1 + s.y / 236)
      const x = driftTo(world, s)
      g.fillStyle(0xff4a36, 0.28 + 0.4 * k).fillEllipse(x, 4, 30 + 26 * k, 9 + 6 * k)
      g.lineStyle(2.6, k > 0.7 ? 0xffe14d : 0xff4a36, 0.9).strokeEllipse(x, 4, 60, 17)
    }
  }
}
