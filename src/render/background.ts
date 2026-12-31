import type Phaser from 'phaser'
import type { Platform, StageDef } from '../core/stage'
import { makePart } from './art'
import { clamp01, type G } from './draw'
import { abyss } from './scenery/abyss'
import { cloud } from './scenery/cloud'
import { dojo } from './scenery/dojo'
import { ferry } from './scenery/ferry'
import { home } from './scenery/home'
import { VIEW_W, type Backdrop, type Scenery } from './scenery/kit'
import { mural } from './scenery/mural'
import { ridge } from './scenery/ridge'

/** 每一关的画法，各在 scenery 里占一个文件 */
const sceneries: Record<StageDef['id'], Scenery> = { home, dojo, cloud, ferry, mural, ridge, abyss }

/** 原创场景的远景：只画一次的几层跟着镜头横移，天空随关卡进度变化 */
export class Background {
  private layers: { g: { x: number }; factor: number }[] = []
  private backdrop: Backdrop
  /** 打赢老蜃之后，主页的天上飘着河灯 */
  lanterns = false
  /** 闪电把天照亮的强度 */
  private glare = 0

  constructor(scene: Phaser.Scene, root: Phaser.GameObjects.Container, private stage: StageDef, front: Phaser.GameObjects.Container) {
    root.removeAll(true)
    front.removeAll(true)
    const sheet = () => {
      const g = scene.add.graphics()
      root.add(g)
      return g
    }
    const shelf = (home: Phaser.GameObjects.Container) => (factor: number) => {
      const layer = scene.add.container(0, 0)
      home.add(layer)
      this.layers.push({ g: layer, factor })
      return { layer, width: stage.width * factor + VIEW_W }
    }
    this.backdrop = sceneries[stage.id].backdrop({
      scene, stage, sheet,
      sky: sheet(),
      strip: (factor) => {
        const g = sheet()
        this.layers.push({ g, factor })
        return { g, width: stage.width * factor + VIEW_W }
      },
      shelf: shelf(root),
      near: shelf(front),
      slip: (thing, behind, factor) => {
        root.addAt(thing, root.getIndex(behind))
        this.layers.push({ g: thing, factor })
      },
    })
  }

  /** 打赢秃笔翁之后，主页远处的石柱峰上多一条淡淡的斗鸡眼墨龙 */
  hangDragon(scene: Phaser.Scene) {
    this.backdrop.hangDragon?.(scene)
  }

  scroll(cameraX: number, time: number, wind = 0) {
    for (const l of this.layers) l.g.x = -cameraX * l.factor
    this.glare = this.glare < 0.02 ? 0 : this.glare * 0.86
    this.backdrop.draw({ cameraX, time, progress: clamp01(cameraX / (this.stage.width * 0.98)), glare: this.glare, lanterns: this.lanterns, wind })
  }

  /** 打雷时照亮天空 */
  lightning(power: number) {
    this.glare = Math.max(this.glare, power)
  }
}

export function drawGround(g: G, stage: StageDef) {
  g.clear()
  sceneries[stage.id].ground?.(g, stage)
}

/** 单向平台，能从下面跳上去 */
export function drawPlatform(g: G, platform: Platform, stage: StageDef) {
  sceneries[stage.id].platform?.(g, platform, stage)
}

/** 每一段的布景。不参与碰撞，只负责氛围 */
export function buildProps(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef) {
  layer.removeAll(true)
  sceneries[stage.id].props?.(scene, layer, stage)
  for (const x of stage.steles) layer.add(makePart(scene, 'stele').setPosition(x, 4))
}
