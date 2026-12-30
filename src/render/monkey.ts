import Phaser from 'phaser'
import type { Theme } from '../core/gear'
import { isFormMove, totalFrames, type HeroMove, type MoveDef, type MoveId } from '../core/moves'
import { DEATH_FRAMES, type World } from '../core/world'
import { dyed, inkKey, makePart, PART_SCALE } from './art'
import { easeInOut, joint, lerp, lerpAngle, limb, poly, transform, type G, type V } from './draw'
import { crouchPose, dodgePose, downPose, fallPose, hurtPose, idlePose, isSwinging, mix, movePose, risePose, stridePose, type Pose } from './poses'

// 原创造型：由灵石化出的石猴。青灰毛发、朱红束额与长围巾、靛蓝短打
type Img = Phaser.GameObjects.Image

const SCARF_POINTS = 12
const SCARF_SEGMENT = 7.5
const TRAIL_SUBSTEPS = 6
const TRAIL_LENGTH = 7 * TRAIL_SUBSTEPS
const FLIP_FRAMES = 20
/** 翻身时的旋转中心高度 */
export const BODY_PIVOT = -42
const LINE = 0x1c1728
/** 身后那一侧的肢体 */
const BACK_LIMBS = ['armB', 'foreB', 'flapB', 'thighB', 'shinB', 'footB']

const TRAIL_COLORS: Partial<Record<MoveId, number>> = {
  light3: 0xff9a3c, light5: 0xff6a35, thrust: 0xffb84a, air3: 0xff9a3c, whirl: 0xff7a2c, launcher: 0x6fdcff, chase: 0x9fd8ff, cleave: 0xffa23a, slam: 0xffb03c,
}

interface TrailPoint {
  tip: V
  inner: V
  color: number
}

const pointOnStaff = (s: Pose, offset: number): V => ({
  x: s.staffX + Math.cos(s.staffA) * offset,
  y: s.staffY + Math.sin(s.staffA) * offset,
})

/** 平滑地过渡到新姿势。翻滚和转身必须严格跟帧，不能平滑 */
export function blendPose(from: Pose, to: Pose, t: number): Pose {
  return { ...mix(from, to, t), staffA: lerpAngle(from.staffA, to.staffA, t), spin: to.spin, turn: to.turn }
}

/** 挥棍留下的光带。一帧里补几个点，转得再快也不断 */
export class StaffTrail {
  private points: (TrailPoint | null)[] = []

  private push(point: TrailPoint | null) {
    this.points.unshift(point)
    if (this.points.length > TRAIL_LENGTH) this.points.pop()
  }

  /** 这一帧没有在挥 */
  rest() {
    for (let i = 0; i < TRAIL_SUBSTEPS; i++) this.push(null)
  }

  sweep(o: { id: HeroMove; def: MoveDef; frame: number; grounded: boolean; from: V; to: V; facing: number; color: number; reach?: number; size?: number }) {
    const { reach = 1, size = 1 } = o
    for (let i = 1; i <= TRAIL_SUBSTEPS; i++) {
      const t = i / TRAIL_SUBSTEPS
      const f = o.frame - 1 + t
      if (!isSwinging(o.id, o.def, f)) {
        this.push(null)
        continue
      }
      const s = movePose(o.id, o.def, f, o.grounded)
      const [x, y] = [lerp(o.from.x, o.to.x, t), lerp(o.from.y, o.to.y, t)]
      const at = transform(0, 0, o.facing, s.spin, s.turn, BODY_PIVOT)
      const place = (offset: number): V => {
        const n = pointOnStaff(s, offset)
        const q = at(n.x, n.y)
        return { x: x + q.x * size, y: y + q.y * size }
      }
      this.push({ tip: place((s.staffLen / 2) * reach), inner: place(s.staffLen * 0.08), color: o.color })
    }
  }

  /** 靠近棍尖的一侧更亮，越旧越淡。edge 是最外面那道细线的颜色 */
  draw(g: G, edge = 0xfff6d6) {
    const bands = [[0, 0.45, 0.1], [0.45, 0.78, 0.26], [0.78, 1, 0.6]]
    const { points } = this
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]
      const b = points[i + 1]
      if (!a || !b) continue
      const fade = (1 - i / points.length) ** 1.4
      const on = (q: TrailPoint, t: number): V => ({ x: lerp(q.inner.x, q.tip.x, t), y: lerp(q.inner.y, q.tip.y, t) })
      for (const [from, to, alpha] of bands) poly(g, [on(a, to), on(b, to), on(b, from), on(a, from)], a.color, alpha * fade)
      g.lineStyle(1 + 4 * fade, edge, 0.95 * fade)
      g.lineBetween(a.tip.x, a.tip.y, b.tip.x, b.tip.y)
    }
  }
}

/** 尾巴的一串节点，越往尖上卷得越弯 */
export function tailCurve(hip: V, vx: number, vy: number, time: number, link = 6.5): V[] {
  const points: V[] = [{ x: hip.x - 6, y: hip.y }]
  let angle = Math.PI - 0.35 + vx * 0.05 - vy * 0.03
  for (let i = 0; i < 10; i++) {
    const q = points[i]
    points.push({ x: q.x + Math.cos(angle) * link, y: q.y + Math.sin(angle) * link })
    angle += 0.3 + Math.sin(time * 0.05 - i * 0.5) * 0.09
  }
  return points
}

/** 尾巴的描边、毛色、尾尖和反光 */
type TailTones = [line: number, fur: number, tip: number, shine: number]
const FUR_TAIL: TailTones = [LINE, 0x7c8a98, 0xffc04d, 0xc3d0da]
const INK_TAIL: TailTones = [0x1e192d, 0x7a729e, 0xd8d2ee, 0xd8d2ee]

/** 变身之后围巾系在哪、尾巴从哪露出来 */
export interface Disguise {
  neck: V
  hip: V
}

/** 由骨骼驱动的分层角色。本体和分身共用 */
export class MonkeyPuppet {
  readonly root: Phaser.GameObjects.Container
  private inner: Phaser.GameObjects.Container
  private tail: G
  private img: Record<string, Img> = {}
  private images: Img[] = []
  private tailTones = FUR_TAIL

  /** inked 是临摹生：同一副骨架洗成淡墨，脸上贴张纸面具。临摹套装的墨影不贴面具 */
  constructor(scene: Phaser.Scene, inked = false, masked = inked) {
    this.tail = scene.add.graphics()
    this.inner = scene.add.container(0, -BODY_PIVOT, [this.tail])
    this.root = scene.add.container(0, 0, [this.inner])
    const order: [string, string][] = [
      ['armB', 'upperArm'], ['foreB', 'forearm'], ['flapB', 'flap'],
      ['thighB', 'thigh'], ['shinB', 'shin'], ['footB', 'foot'],
      ['thighF', 'thigh'], ['shinF', 'shin'], ['footF', 'foot'],
      ['torso', 'torso'], ['flapF', 'flap'], ['head', 'head'], ['shout', 'headShout'],
      ['shaft', 'shaft'], ['hoopA', 'hoop'], ['hoopB', 'hoop'],
      ['armF', 'upperArm'], ['foreF', 'forearm'],
    ]
    for (const [name, key] of order) {
      const image = makePart(scene, key)
      this.img[name] = image
      this.images.push(image)
      this.inner.add(image)
      if (inked) image.setTexture(inkKey(key))
    }
    // 后侧肢体压暗，拉开前后层次
    for (const name of BACK_LIMBS) this.img[name].setTint(0x9a93b8)
    if (inked) this.tailTones = INK_TAIL
    if (!masked) return
    const mask = makePart(scene, 'paperMask')
    this.img.mask = mask
    this.images.push(mask)
    // 贴在脸上，棍子和前手仍从面具前面过
    this.inner.addAt(mask, this.inner.getIndex(this.img.shout) + 1)
  }

  tint(color: number) {
    for (const image of this.images) image.setTint(color)
  }

  /** 前后肢体分两种深浅上色；fill 是受击时整个闪白 */
  paint(light: number, dark: number, fill: boolean) {
    const mode = fill ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY
    for (const [name, image] of Object.entries(this.img)) image.setTint(BACK_LIMBS.includes(name) ? dark : light).setTintMode(mode)
  }

  /** 换上装备后的外观：衣甲改衣色，兵器改棍箍 */
  wear(armor: Theme | undefined, weapon: Theme | undefined) {
    for (const name of ['torso', 'flapF', 'flapB']) this.img[name].setTexture(dyed(name === 'torso' ? 'torso' : 'flap', armor))
    for (const name of ['armF', 'armB']) this.img[name].setTexture(dyed('upperArm', armor))
    for (const name of ['hoopA', 'hoopB']) this.img[name].setTexture(dyed('hoop', weapon))
  }

  neck(s: Pose): V {
    return { x: s.hipX + Math.sin(s.lean) * 27, y: s.hipY - Math.cos(s.lean) * 27 }
  }

  apply(s: Pose, x: number, y: number, facing: number, time: number, motion: { vx: number; vy: number; shout: boolean }) {
    const turn = Math.cos(s.turn)
    // 完全侧过去时保留一点厚度，不会消失成一条线
    const width = Math.sign(turn || 1) * Math.max(0.22, Math.abs(turn))
    this.root.setPosition(x, y + BODY_PIVOT).setRotation(s.spin * facing).setScale(facing * width, 1)

    const hip = { x: s.hipX, y: s.hipY }
    const neck = this.neck(s)
    const shoulder = { x: lerp(hip.x, neck.x, 0.8), y: lerp(hip.y, neck.y, 0.8) }
    const sway = -motion.vx * 0.05 + Math.sin(time * 0.07) * 0.05

    this.place('torso', hip, s.lean)
    this.place('flapF', { x: hip.x + 3, y: hip.y + 1 }, sway + s.lean * 0.2)
    this.place('flapB', { x: hip.x - 5, y: hip.y + 1 }, sway * 1.6 + 0.28)
    this.leg('F', { x: hip.x + 3, y: hip.y + 1 }, { x: s.footFx, y: s.footFy })
    this.leg('B', { x: hip.x - 4, y: hip.y + 1 }, { x: s.footBx, y: s.footBy })

    const nod = s.lean * 0.45 + Math.sin(time * 0.06 + 0.6) * 0.02
    this.place('head', { x: neck.x, y: neck.y - 1 }, nod)
    this.place('shout', { x: neck.x, y: neck.y - 1 }, nod)
    this.img.head.setVisible(!motion.shout)
    this.img.shout.setVisible(motion.shout)
    if (this.img.mask) this.place('mask', { x: neck.x, y: neck.y - 1 }, nod + Math.sin(time * 0.05) * 0.04)

    const half = s.staffLen / 2
    const a = pointOnStaff(s, -half + 8)
    this.place('shaft', a, s.staffA)
    this.img.shaft.setScale(((s.staffLen - 16) / 20) * PART_SCALE, PART_SCALE)
    this.place('hoopA', pointOnStaff(s, half - 6), s.staffA)
    this.place('hoopB', pointOnStaff(s, -half + 6), s.staffA + Math.PI)

    const grip = pointOnStaff(s, 9)
    this.arm('F', { x: shoulder.x + 1, y: shoulder.y }, { x: lerp(grip.x, s.handX, s.free), y: lerp(grip.y, s.handY, s.free) })
    this.arm('B', { x: shoulder.x - 3, y: shoulder.y }, pointOnStaff(s, -13))
    this.drawTail(hip, motion.vx, motion.vy, time)
  }

  private place(name: string, at: V, angle: number) {
    this.img[name].setPosition(at.x, at.y).setRotation(angle)
  }

  private arm(side: 'F' | 'B', shoulder: V, target: V) {
    // 手够不到时停在手臂最大长度处
    const dx = target.x - shoulder.x
    const dy = target.y - shoulder.y
    const reach = Math.min(1, 37 / Math.max(1, Math.hypot(dx, dy)))
    const hand = { x: shoulder.x + dx * reach, y: shoulder.y + dy * reach }
    const elbow = joint(shoulder, hand, 18.5, 19, 1)
    this.place(`arm${side}`, shoulder, Math.atan2(elbow.y - shoulder.y, elbow.x - shoulder.x))
    this.place(`fore${side}`, elbow, Math.atan2(hand.y - elbow.y, hand.x - elbow.x))
  }

  private leg(side: 'F' | 'B', hip: V, foot: V) {
    const ankle = { x: foot.x, y: foot.y - 6 }
    const knee = joint(hip, ankle, 18, 18, -1)
    this.place(`thigh${side}`, hip, Math.atan2(knee.y - hip.y, knee.x - hip.x))
    this.place(`shin${side}`, knee, Math.atan2(ankle.y - knee.y, ankle.x - knee.x))
    this.place(`foot${side}`, ankle, foot.y < -3 ? 0.45 : 0)
  }

  private drawTail(hip: V, vx: number, vy: number, time: number) {
    const g = this.tail
    g.clear()
    const points = tailCurve(hip, vx, vy, time)
    paintTail(g, points, this.tailTones)
  }
}

function paintTail(g: G, points: V[], [line, fur, tip, shine] = FUR_TAIL) {
  for (let i = 1; i < points.length; i++) limb(g, points[i - 1], points[i], 10.4 - i * 0.35, line)
  for (let i = 1; i < points.length; i++) limb(g, points[i - 1], points[i], 7 - i * 0.35, i > 7 ? tip : fur)
  for (let i = 1; i < 8; i++) limb(g, { x: points[i - 1].x, y: points[i - 1].y - 1.4 }, { x: points[i].x, y: points[i].y - 1.4 }, 2, shine, 0.7)
}

export class MonkeyRig {
  readonly puppet: MonkeyPuppet
  private pose: Pose = idlePose(0)
  private stride = 0
  private squash = 0
  private flip = 0
  private scarf: (V & { px: number; py: number })[] = []
  private trail = new StaffTrail()
  private time = 0
  private last = { x: 0, y: 0 }
  private shout = false
  /** 倒地时身体下沉的距离，否则躺着会悬空 */
  private sink = 0
  private hurtFrames = 0
  /** 如意随心：金箍棒变长的倍率 */
  reach = 1
  /** 变成妖怪时，只剩围巾和尾巴还是自己的 */
  disguise: Disguise | null = null

  constructor(scene: Phaser.Scene, private scarfG: G) {
    this.puppet = new MonkeyPuppet(scene)
  }

  airJump() {
    this.flip = FLIP_FRAMES
  }

  land(speed: number) {
    this.squash = Math.min(8, 3 + speed * 0.4)
    this.flip = 0
  }

  /** 棍尖的世界坐标，特效从这里冒出 */
  staffTip(x: number, y: number, facing: number): V {
    const tip = pointOnStaff(this.pose, (this.pose.staffLen / 2) * this.reach)
    return transform(x, y, facing, this.pose.spin, this.pose.turn, BODY_PIVOT)(tip.x, tip.y)
  }

  /** 每个逻辑帧更新一次 */
  tick(world: World) {
    const p = world.player
    // 命中停顿：连动画一起定格
    if (p.hitstop > 0) return
    this.time++
    if (this.squash > 0) this.squash--
    if (this.flip > 0) this.flip--

    this.hurtFrames = p.hurt > 0 ? this.hurtFrames + 1 : 0
    const fallen = p.dead > 0 ? Math.min(1, (DEATH_FRAMES - p.dead) / 34) : 0
    this.sink = p.grounded ? 24 * fallen : 0
    if (this.disguise) {
      this.flip = 0
      this.shout = false
      this.pose = blendPose(this.pose, idlePose(this.time), 0.5)
      this.trail.rest()
    } else if (p.dead > 0 || p.hurt > 0 || p.dodge > 0) {
      this.flip = 0
      this.shout = p.dodge === 0
      const target =
        p.dead > 0 ? downPose(fallen)
          : p.hurt > 0 ? hurtPose(this.hurtFrames / (this.hurtFrames + p.hurt), !p.grounded)
            : dodgePose(p.dodge / world.tuning.dodge.frames, p.dodgeDir === p.facing)
      this.pose = blendPose(this.pose, target, 0.6)
      this.trail.rest()
    } else if (p.move && !isFormMove(p.move)) {
      this.flip = 0
      const id = p.move
      const def = world.moves[id]
      this.shout = p.moveFrame > def.startup * 0.6 && p.moveFrame <= def.startup + def.active + 5
      this.pose = blendPose(this.pose, movePose(id, def, Math.min(p.moveFrame, totalFrames(def)), p.grounded), Math.min(1, 0.45 + p.moveFrame * 0.2))
      this.trail.sweep({ id, def, frame: p.moveFrame, grounded: p.grounded, from: this.last, to: p, facing: p.facing, color: TRAIL_COLORS[id] ?? 0xffc860, reach: this.reach })
    } else {
      this.shout = false
      const speed = Math.abs(p.vx)
      let target: Pose
      if (!p.grounded) target = p.vy < 0 ? risePose : fallPose
      else if (speed > 0.6) {
        this.stride += speed * 0.062
        target = stridePose(this.stride, p.running)
      } else target = idlePose(this.time)
      if (p.grounded && this.squash > 0) target = mix(target, crouchPose, Math.min(1, this.squash / 6))
      this.pose = blendPose(this.pose, target, 0.36)
      this.pose.turn = 0
      this.pose.spin = this.flip > 0 ? Math.PI * 2 * easeInOut(1 - this.flip / FLIP_FRAMES) : 0
      this.trail.rest()
    }
    this.last = { x: p.x, y: p.y }
    this.tickScarf(p.x, p.y, p.facing, p.vx)
  }

  private scarfRoot(x: number, y: number, facing: number): V {
    if (this.disguise) return { x: x + this.disguise.neck.x * facing, y: y + this.disguise.neck.y }
    const n = this.puppet.neck(this.pose)
    return transform(x, y, facing, this.pose.spin, this.pose.turn, BODY_PIVOT)(n.x - 5, n.y + 2)
  }

  private tickScarf(x: number, y: number, facing: number, vx: number) {
    const root = this.scarfRoot(x, y, facing)
    if (this.scarf.length === 0) {
      for (let i = 0; i < SCARF_POINTS; i++) {
        const q = { x: root.x - facing * i * SCARF_SEGMENT, y: root.y + i * 2 }
        this.scarf.push({ ...q, px: q.x, py: q.y })
      }
    }
    // 瞬移（重置）时整条跟过去，避免拉出一条长线
    if (Math.hypot(this.scarf[0].x - root.x, this.scarf[0].y - root.y) > 160) {
      for (const q of this.scarf) {
        q.x = q.px = root.x
        q.y = q.py = root.y
      }
    }
    const wind = -facing * (0.34 + Math.sin(this.time * 0.09) * 0.16) - vx * 0.03
    this.scarf.forEach((q, i) => {
      if (i === 0) return
      const nx = q.x + (q.x - q.px) * 0.86 + wind
      const ny = q.y + (q.y - q.py) * 0.86 + 0.22 + Math.sin(this.time * 0.16 - i * 0.8) * 0.22
      q.px = q.x
      q.py = q.y
      q.x = nx
      q.y = Math.min(ny, -2)
    })
    for (let pass = 0; pass < 4; pass++) {
      this.scarf[0].x = root.x
      this.scarf[0].y = root.y
      for (let i = 1; i < this.scarf.length; i++) {
        const a = this.scarf[i - 1]
        const b = this.scarf[i]
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 0.001
        const fix = (d - SCARF_SEGMENT) / d
        b.x -= (b.x - a.x) * fix
        b.y -= (b.y - a.y) * fix
      }
    }
  }

  drawTrail(g: G) {
    this.trail.draw(g)
  }

  draw(x: number, y: number, facing: number, vx: number, vy: number) {
    this.puppet.root.setVisible(!this.disguise)
    if (this.disguise) {
      this.drawScarf(x, y, facing)
      // 七十二变变得了身子，变不掉尾巴
      paintTail(this.scarfG, tailCurve(this.disguise.hip, vx * facing, vy, this.time, 8).map((q) => ({ x: x + q.x * facing, y: y + q.y })))
      return
    }
    this.puppet.apply(this.reach === 1 ? this.pose : { ...this.pose, staffLen: this.pose.staffLen * this.reach }, x, y + this.sink, facing, this.time, { vx: vx * facing, vy, shout: this.shout })
    this.drawScarf(x, y, facing)
  }

  /** 把当前姿势印到另一个角色上，用来做残影 */
  stamp(puppet: MonkeyPuppet, x: number, y: number, facing: number) {
    puppet.apply(this.pose, x, y, facing, this.time, { vx: 0, vy: 0, shout: false })
  }

  private drawScarf(x: number, y: number, facing: number) {
    const g = this.scarfG
    g.clear()
    if (this.scarf.length === 0) return
    const root = this.scarfRoot(x, y, facing)
    // 渲染插值时，围巾要跟着角色的插值位置走
    const ox = root.x - this.scarf[0].x
    const oy = root.y - this.scarf[0].y
    const at = this.scarf.map((q) => ({ x: q.x + ox, y: q.y + oy }))
    for (let i = at.length - 1; i > 0; i--) limb(g, at[i - 1], at[i], 13 - i * 0.35, LINE)
    for (let i = at.length - 1; i > 0; i--) limb(g, at[i - 1], at[i], 9.6 - i * 0.35, i > 9 ? 0xf7bd3e : 0xc4301f)
    for (let i = 9; i > 0; i--) limb(g, { x: at[i - 1].x, y: at[i - 1].y - 1.6 }, { x: at[i].x, y: at[i].y - 1.6 }, 4.4 - i * 0.2, 0xff7a5a)
  }
}

/** 残影：闪身和筋斗云经过的位置留下几道淡蓝的影子 */
export class GhostTrail {
  private ghosts: { puppet: MonkeyPuppet; life: number }[] = []
  private next = 0

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, count = 5) {
    for (let i = 0; i < count; i++) {
      const puppet = new MonkeyPuppet(scene)
      puppet.tint(0x6fb8ff)
      puppet.root.setVisible(false)
      layer.add(puppet.root)
      this.ghosts.push({ puppet, life: 0 })
    }
  }

  drop(rig: MonkeyRig, x: number, y: number, facing: number) {
    const ghost = this.ghosts[this.next]
    this.next = (this.next + 1) % this.ghosts.length
    ghost.life = 14
    rig.stamp(ghost.puppet, x, y, facing)
  }

  tick() {
    for (const ghost of this.ghosts) {
      if (ghost.life > 0) ghost.life--
      ghost.puppet.root.setVisible(ghost.life > 0).setAlpha(ghost.life * 0.036)
    }
  }
}

/** 临摹套装的墨影：先在原地候着，时候到了把整招照样使一遍 */
export class ShadeRig {
  private puppet: MonkeyPuppet
  private trail = new StaffTrail()
  private last: V = { x: 0, y: 0 }
  private pose = idlePose(0)

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
    this.puppet = new MonkeyPuppet(scene, true, false)
    this.puppet.root.setVisible(false)
    layer.add(this.puppet.root)
  }

  tick(world: World) {
    const n = world.entities.find((o) => o.kind === 'shade')
    if (!n || n.age <= 0) {
      this.trail.rest()
      if (n) this.pose = idlePose(n.age * 2)
    } else {
      const id = n.move!
      const def = world.moves[id]
      const grounded = n.y >= 0
      this.pose = blendPose(this.pose, movePose(id, def, n.age, grounded), 0.75)
      this.trail.sweep({ id, def, frame: n.age, grounded, from: this.last, to: n, facing: n.facing, color: 0x4a4270 })
    }
    if (n) this.last = { x: n.x, y: n.y }
  }

  draw(world: World, g: G) {
    const n = world.entities.find((o) => o.kind === 'shade')
    this.puppet.root.setVisible(!!n)
    if (!n) return
    this.puppet.apply(this.pose, n.x, n.y, n.facing, n.age, { vx: n.age > 0 && n.move === 'cloud' ? 12 : 0, vy: 0, shout: n.age > 4 })
    // 候着的时候若隐若现，越临近越实
    this.puppet.root.setAlpha(n.age > 0 ? Math.min(0.95, (n.life - n.age) / 7) : 0.22 + 0.3 * Math.max(0, 1 + n.age / 60) + Math.sin(n.age * 0.4) * 0.06)
    this.trail.draw(g, 0xd8d2ee)
  }
}

/** 分身：只保留冲刺挥棍的动作，染成金色半透明 */
export class ClonePool {
  private puppets: MonkeyPuppet[] = []

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, count: number) {
    for (let i = 0; i < count; i++) {
      const puppet = new MonkeyPuppet(scene)
      puppet.tint(0xffd98a)
      puppet.root.setVisible(false)
      layer.add(puppet.root)
      this.puppets.push(puppet)
    }
  }

  wear(armor: Theme | undefined, weapon: Theme | undefined) {
    for (const puppet of this.puppets) puppet.wear(armor, weapon)
  }

  draw(world: World) {
    const clones = world.entities.filter((n) => (n.kind === 'clone' || n.kind === 'mirage') && n.age > 0)
    this.puppets.forEach((puppet, i) => {
      const n = clones[i]
      puppet.root.setVisible(!!n)
      if (!n) return
      if (n.kind === 'mirage') {
        // 蜃影站在原地，快炸开时越闪越急
        puppet.apply(idlePose(n.age * 2), n.x, n.y, n.facing, n.age, { vx: 0, vy: 0, shout: false })
        puppet.root.setAlpha(0.55 + Math.sin(n.age * (0.3 + n.age * 0.03)) * 0.3)
        return
      }
      // 每隔几步挥一次棍，几个分身错开节奏
      const cycle = (n.age + n.id * 5) % 22
      const pose = cycle < 14 ? movePose('light1', world.moves.light1, cycle, true) : stridePose(n.age * 0.55, true)
      const run = stridePose(n.age * 0.55 + n.id, true)
      const feet = { footFx: run.footFx, footFy: run.footFy, footBx: run.footBx, footBy: run.footBy }
      puppet.apply({ ...pose, ...feet }, n.x, n.y, n.facing, n.age, { vx: 7, vy: 0, shout: cycle < 14 })
      puppet.root.setAlpha(Math.min(0.92, n.age / 5, (n.life - n.age) / 8))
    })
  }
}
