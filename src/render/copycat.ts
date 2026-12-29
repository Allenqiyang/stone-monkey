import type Phaser from 'phaser'
import { copies, mimicAt } from '../core/copying'
import type { Enemy } from '../core/enemies'
import { totalFrames, type MoveDef, type MoveId } from '../core/moves'
import { makePart } from './art'
import { clamp01, easeOut, type G, type V } from './draw'
import { FONT } from './hud'
import { blendPose, MonkeyPuppet, StaffTrail } from './monkey'
import { fallPose, hurtPose, idlePose, movePose, risePose, stridePose, type Pose } from './poses'

/** 比石猴矮一点 */
const SIZE = 0.92
/** 双手离开棍子举画稿、挠头时的样子 */
const holdPose = (t: number): Pose => ({ ...idlePose(t), staffX: -16, staffY: -44, staffA: -1.75, free: 1, handX: 19, handY: -80, lean: 0.04 })
const puzzledPose = (t: number): Pose => ({ ...idlePose(t), lean: -0.08, staffX: -16, staffY: -40, staffA: -1.4, free: 1, handX: 7 + Math.sin(t * 0.35) * 2.4, handY: -84 })

/** 临摹生：拿墨描出来的石猴。动作直接用石猴的招式姿势，出手前举着写了字的画稿 */
export class InkMonkey {
  readonly root: Phaser.GameObjects.Container
  private puppet: MonkeyPuppet
  private draft: Phaser.GameObjects.Container
  private glyph: Phaser.GameObjects.Text
  private pose = idlePose(0)
  private stride = 0
  private time = 0
  private speed = 0
  private shout = false
  /** 画稿举起来的程度 */
  private raised = 0
  private trail = new StaffTrail()
  private last: V = { x: 0, y: 0 }

  constructor(scene: Phaser.Scene) {
    this.puppet = new MonkeyPuppet(scene, true)
    this.glyph = scene.add.text(0, -1, '', { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: '#2a2140' }).setOrigin(0.5).setResolution(3)
    this.draft = scene.add.container(0, 0, [makePart(scene, 'draft'), this.glyph]).setVisible(false)
    this.root = scene.add.container(0, 0, [this.puppet.root, this.draft])
  }

  tick(e: Enemy, time: number, dizzy: boolean, moves: Record<MoveId, MoveDef>) {
    this.time = time
    const at = e.state === 'idle' ? mimicAt(e, moves) : null
    // 抄下砸时一跃起来就把画稿收了
    const holding = e.act === 'copy' && !at && e.state === 'idle' && e.grounded
    this.raised = holding ? Math.min(1, this.raised + 0.14) : 0
    if (holding) this.glyph.setText(copies[e.copy!].glyph)
    this.speed = (e.vx + e.walk) * e.facing
    this.shout = !!at && at.frame <= moves[at.move].startup + moves[at.move].active + 5
    if (at) {
      const def = moves[at.move]
      this.pose = blendPose(this.pose, movePose(at.move, def, Math.min(at.frame, totalFrames(def)), e.grounded), 0.7)
      this.trail.sweep({ id: at.move, def, frame: at.frame, grounded: e.grounded, from: this.last, to: e, facing: e.facing, color: 0x4a4270, size: SIZE })
    } else {
      this.pose = blendPose(this.pose, this.rest(e, holding, dizzy), 0.36)
      this.trail.rest()
    }
    this.last = { x: e.x, y: e.y }
  }

  private rest(e: Enemy, holding: boolean, dizzy: boolean): Pose {
    if (e.state !== 'idle') return hurtPose(0, !e.grounded)
    if (dizzy) return puzzledPose(this.time)
    if (holding) return holdPose(this.time)
    if (!e.grounded) return e.vy < 0 || e.act ? risePose : fallPose
    if (Math.abs(this.speed) < 0.6) return idlePose(this.time)
    this.stride += this.speed * 0.062
    return stridePose(this.stride, false)
  }

  draw(facing: number, light: number, dark: number, fill: boolean) {
    const { root } = this.puppet
    this.puppet.paint(light, dark, fill)
    this.puppet.apply(this.pose, 0, 0, 1, this.time, { vx: this.speed, vy: 0, shout: this.shout })
    root.setPosition(root.x * SIZE, root.y * SIZE).setScale(root.scaleX * SIZE, root.scaleY * SIZE)
    this.draft.setVisible(this.raised > 0)
    const k = easeOut(clamp01(this.raised))
    this.draft.setPosition(30, -58 - 42 * k).setScale(k).setRotation(Math.sin(this.time * 0.5) * 0.05)
    // 整个身子会随朝向翻面，字要再翻回来
    this.glyph.setScale(facing, 1)
  }

  drawTrail(g: G) {
    this.trail.draw(g, 0xd8d2ee)
  }
}
