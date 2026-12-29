import type Phaser from 'phaser'
import type { Station } from '../core/stage'
import { clamp01, lerp, type G } from './draw'
import { FONT, label } from './hud'

export interface PlateSpec {
  station: Station
  /** 名牌挂多高 */
  y: number
  /** 还没请来的客人：名字和提示换一种说法 */
  vacant?: boolean
}

interface Plate extends PlateSpec {
  name: Phaser.GameObjects.Text
  prompt: Phaser.GameObjects.Text
  badge: Phaser.GameObjects.Text
  near: number
}

/** 比这个高度更高的名牌，滚到左上角会压住状态栏 */
const CLEAR_OF_HUD = -198

/** 可以打交道的地方头顶的名牌：走近了放大，并提示按 E 能做什么 */
export class Plates {
  private list: Plate[]
  private time = 0

  constructor(scene: Phaser.Scene, front: Phaser.GameObjects.Container, specs: PlateSpec[], resolution: number) {
    this.list = specs.map((spec) => {
      const { station, vacant } = spec
      const text = (size: number, color: string) => label(scene, station.x, 0, size, color, resolution).setOrigin(0.5)
      const name = text(17, vacant ? '#c9bfae' : '#ffe9b8').setText(vacant ? station.vacant!.name : station.name)
      const prompt = text(16, '#fff6e2').setText(vacant ? station.vacant!.prompt : station.prompt)
      const badge = scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#fbeccb' }).setOrigin(0.5).setResolution(resolution)
      front.add([name, prompt, badge])
      return { ...spec, name, prompt, badge, near: 0 }
    })
  }

  tick(current: Station | null) {
    this.time++
    for (const plate of this.list) plate.near = lerp(plate.near, plate.station === current ? 1 : 0, 0.2)
  }

  /** left 是画面左缘的世界坐标，show 是整体的显现程度，note 是名牌上方的红色徽标 */
  draw(g: G, left: number, note: (station: Station) => string = () => '', show = 1) {
    const { time } = this
    for (const { station, vacant, name, prompt, badge, near: k, y: top } of this.list) {
      const y = top + Math.sin(time * 0.04 + station.x) * 2
      // 左上角是状态栏，名牌滚到那里就淡出
      const clear = (top > CLEAR_OF_HUD ? 1 : clamp01((station.x - left - 150) / 60)) * show
      name.setPosition(station.x, y).setScale(1 + k * 0.22).setAlpha((vacant ? 0.55 + k * 0.45 : 0.85 + k * 0.15) * clear)
      prompt.setPosition(station.x + (vacant ? 0 : 13), y + 29).setAlpha(k * show).setVisible(k > 0.03)
      if (k > 0.03 && !vacant) this.keycap(g, station.x - prompt.width / 2 - 5, y + 29, k * show)
      const text = vacant ? '' : note(station)
      badge.setVisible(!!text && k < 0.6 && clear > 0.9).setText(text)
      if (!text || k >= 0.6 || clear <= 0.9) continue
      const bob = Math.abs(Math.sin(time * 0.07)) * 3
      const [w, h] = [badge.width + 14, 20]
      badge.setPosition(station.x, y - 23 - bob)
      g.fillStyle(0xf3dcae, 1).fillRect(station.x - w / 2 - 1.6, y - 23 - bob - h / 2 - 1.6, w + 3.2, h + 3.2)
      g.fillStyle(0xa92a1c, 1).fillRect(station.x - w / 2, y - 23 - bob - h / 2, w, h)
      g.fillTriangle(station.x - 5, y - 23 - bob + h / 2 + 1, station.x + 5, y - 23 - bob + h / 2 + 1, station.x, y - 23 - bob + h / 2 + 7)
    }
  }

  /** 与页脚一致的朱红键帽 */
  private keycap(g: G, x: number, y: number, alpha: number) {
    const press = this.time % 60 < 8 ? 1.5 : 0
    g.fillStyle(0x3a0f0a, alpha).fillRect(x - 11, y - 9, 22, 21)
    g.fillStyle(0xc79a4b, alpha).fillRect(x - 11, y - 11 + press, 22, 20)
    g.fillStyle(0x7d2217, alpha).fillRect(x - 9.4, y - 9.4 + press, 18.8, 16.8)
    g.lineStyle(2.4, 0xfbe7b4, alpha)
    g.lineBetween(x - 3.6, y - 5.6 + press, x - 3.6, y + 3.6 + press)
    for (const dy of [-5.6, -1, 3.6]) g.lineBetween(x - 3.6, y + dy + press, x + 4, y + dy + press)
  }
}
