import type Phaser from 'phaser'
import { BRACE_FRAMES, planted, stakeAt, STAKES } from '../core/bamboo'
import type { World } from '../core/world'
import { makePart, PART_SCALE } from './art'
import { clamp01, type G } from './draw'

/** 篾骨将从地里顶出来的竹刺 */
export class StakeRow {
  private images: Phaser.GameObjects.Image[] = []

  constructor(private scene: Phaser.Scene, private layer: Phaser.GameObjects.Container) {}

  draw(world: World) {
    let n = 0
    for (const e of world.enemies) {
      if (e.act !== 'stake' || e.state !== 'idle') continue
      for (let i = 0; i < STAKES.length; i++) {
        const s = stakeAt(e, i)
        if (!s) continue
        if (!this.images[n]) this.layer.add((this.images[n] = makePart(this.scene, 'bambooStake')))
        this.images[n++].setVisible(true).setPosition(s.x, 4).setScale(PART_SCALE * e.facing * (0.7 + 0.3 * s.k), PART_SCALE * s.k)
      }
    }
    for (; n < this.images.length; n++) this.images[n].setVisible(false)
  }
}

/** 落地扎稳的时候，脚边钉着一圈竹楔，圈慢慢走完就又挑得动了 */
export function drawBraced(g: G, world: World) {
  for (const e of world.enemies) {
    if (!planted(e) || e.state === 'dead') continue
    const left = clamp01(e.braced / BRACE_FRAMES)
    const [rx, ry] = [62, 12]
    g.lineStyle(6, 0x1c1728, 0.5).strokeEllipse(e.x, 4, rx * 2, ry * 2)
    g.lineStyle(3.4, 0xffd98f, 0.95).beginPath()
    for (let i = 0; i <= 40 * left; i++) {
      const a = -Math.PI / 2 + (i / 40) * Math.PI * 2
      const [x, y] = [e.x + Math.cos(a) * rx, 4 + Math.sin(a) * ry]
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.strokePath()
    for (const side of [-1, 1]) {
      for (const far of [40, 58]) g.fillStyle(0x1c1728, 0.9).fillTriangle(e.x + side * far - 5, -9, e.x + side * far + 5, -9, e.x + side * (far - 5), 9).fillStyle(0xd9a45c, 1).fillTriangle(e.x + side * far - 3, -8, e.x + side * far + 3, -8, e.x + side * (far - 5), 6)
    }
  }
}
