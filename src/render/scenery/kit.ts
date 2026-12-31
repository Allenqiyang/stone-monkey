import type Phaser from 'phaser'
import type { Platform, StageDef } from '../../core/stage'
import { makePart } from '../art'
import { lerp, poly, type G } from '../draw'

export const VIEW_W = 960
export const VIEW_H = 540
export const HORIZON = 430

/** 一层远景：画布，以及要画多宽镜头才走不出去 */
export interface Strip {
  g: G
  width: number
}

/** 一层贴图，以及要铺多宽镜头才走不出去 */
export interface Shelf {
  layer: Phaser.GameObjects.Container
  width: number
}

/** 搭远景用的家什。先要的在下面，后要的叠在上面 */
export interface Easel {
  scene: Phaser.Scene
  stage: StageDef
  /** 天空，垫在最底下，每帧重画 */
  sky: G
  /** 不跟镜头走的一张纸 */
  sheet(): G
  /** 跟着镜头横移的一层，factor 越小越远 */
  strip(factor: number): Strip
  /** 同上，不过里面放的是贴图 */
  shelf(factor: number): Shelf
  /** 挡在角色前面的一层，factor 大于 1 才像离得近。只能占画面的上下边，不能遮住打斗 */
  near(factor: number): Shelf
  /** 事后再往某一层后面塞一样东西 */
  slip(thing: Phaser.GameObjects.Container, behind: G | Phaser.GameObjects.Container, factor: number): void
}

export interface Frame {
  cameraX: number
  time: number
  /** 这一关走了多少，0 到 1 */
  progress: number
  /** 闪电把天照亮的强度 */
  glare: number
  /** 打赢老蜃之后，主页的天上飘着河灯 */
  lanterns: boolean
  /** 此刻的风：负的往左、正的往右，1 是阵风最大的时候。没风时是 0 */
  wind: number
}

export interface Backdrop {
  draw(frame: Frame): void
  /** 打赢秃笔翁之后，主页远处多一条墨龙 */
  hangDragon?(scene: Phaser.Scene): void
}

/** 一关的画法。加新关卡就照着写一份，登记到 background.ts 的 sceneries 里 */
export interface Scenery {
  backdrop(easel: Easel): Backdrop
  /** 地面和平台。用贴图画的关卡在 props 里铺，这两样可以不写 */
  ground?(g: G, stage: StageDef): void
  platform?(g: G, platform: Platform, stage: StageDef): void
  /** 布景，不参与碰撞 */
  props?(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef): void
}

export const mixColor = (a: number, b: number, t: number) => {
  const part = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t)) << shift
  return part(16) | part(8) | part(0)
}

export function ridge({ g, width }: Strip, color: number, y: number, height: number, freq: number, seed: number) {
  const top = (x: number) => y - Math.abs(Math.sin(x * freq + seed)) ** 1.6 * height - Math.sin(x * freq * 3.7 + seed * 2) * height * 0.2
  // 凹多边形分成竖条绘制，避免三角化出错
  for (let x = -60; x < width + 60; x += 14) {
    poly(g, [{ x, y: top(x) }, { x: x + 14.5, y: top(x + 14) }, { x: x + 14.5, y: VIEW_H }, { x, y: VIEW_H }], color)
  }
}

export function clouds({ g, width }: Strip, y: number, alpha: number, seed: number, color = 0xd9a6b0) {
  g.fillStyle(color, alpha * 0.6)
  for (let i = 0; i < width / 52 + 2; i++) g.fillEllipse(i * 52 + Math.sin(i * seed) * 24, y + Math.sin(i * 1.7 + seed) * 11, 124, 32)
  g.fillRect(-60, y + 6, width + 120, VIEW_H - y)
}

/** 单向平台：石板加两根撑脚 */
export function stonePlatform(g: G, { x, y, w }: Platform) {
  g.fillStyle(0x2a2533, 0.75)
  g.fillRect(x + 16, y + 20, 13, -y - 20).fillRect(x + w - 29, y + 20, 13, -y - 20)
  g.fillStyle(0x3d3849, 1).fillRect(x + 16, y + 20, 5, -y - 20).fillRect(x + w - 29, y + 20, 5, -y - 20)
  g.fillStyle(0x1c1728, 1).fillRoundedRect(x - 6, y - 2, w + 12, 26, 6)
  g.fillStyle(0x6f6880, 1).fillRoundedRect(x - 4, y, w + 8, 22, 5)
  g.fillStyle(0xaaa2ba, 1).fillRoundedRect(x - 4, y, w + 8, 8, 4)
  g.fillStyle(0x4a4459, 1)
  for (let i = 1; i < w / 46; i++) g.fillRect(x + i * 46, y + 8, 2, 14)
  g.fillStyle(0x7fb04a, 1)
  for (let i = 0; i < w / 22; i++) g.fillEllipse(x + 8 + i * 22, y + 1, 18 + ((i * 7) % 9), 5)
}

export type Prop = [key: string, x: number, scale: number, flip?: boolean]

export function plant(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, list: Prop[], tint: number, alpha = 1) {
  return list.map(([key, x, scale, flip]) => {
    const image = makePart(scene, key)
    // 布景压暗，突出前面的角色
    image.setPosition(x, 5).setScale(image.scaleX * scale * (flip ? -1 : 1), image.scaleY * scale).setTint(tint)
    if (alpha < 1) image.setAlpha(alpha)
    layer.add(image)
    return image
  })
}
