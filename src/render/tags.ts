import type Phaser from 'phaser'
import { affixDefs } from '../core/abyss'
import { enemyDefs, type Affix } from '../core/enemies'
import type { World } from '../core/world'
import type { G } from './draw'
import { FONT } from './hud'
import { enemyLooks } from './looks'

const affixColors: Record<Affix, number> = { swift: 0x7fe0ff, shell: 0xcfc4ff, blast: 0xff7a3c, split: 0xa6e48c }

/** 妖将脚下的光环和头顶的朱红词条。无底洞和纸鸢岭都有妖将 */
export class Tags {
  private tags: Phaser.GameObjects.Text[] = []

  constructor(private scene: Phaser.Scene, private front: Phaser.GameObjects.Container, private world: World, private resolution: number) {}

  /** back 画在地面上、角色后面；front 与名牌同层 */
  draw(back: G, front: G, time: number) {
    const list = this.world.enemies.filter((e) => e.elite && e.state !== 'dead' && !enemyDefs[e.kind].boss)
    while (this.tags.length < list.length) {
      const tag = this.scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '17px', fontStyle: 'bold', color: '#ffeec4' }).setOrigin(0.5).setResolution(this.resolution)
      this.tags.push(tag)
      this.front.add(tag)
    }
    this.tags.forEach((tag, i) => {
      const e = list[i]
      tag.setVisible(!!e)
      if (!e) return
      const color = affixColors[e.elite!]
      const { w, h } = enemyDefs[e.kind].body
      const beat = 1 + Math.sin(time * 0.12) * 0.08
      back.fillStyle(color, 0.16).fillEllipse(e.x, 4, w * e.size * 2 * beat, 30).lineStyle(2.4, color, 0.85).strokeEllipse(e.x, 4, w * e.size * 1.6 * beat, 20)
      for (let n = 0; n < 5; n++) {
        const t = (time * 0.016 + n / 5) % 1
        back.fillStyle(color, 0.7 * (1 - t)).fillCircle(e.x + Math.sin(n * 2.6 + t * 4) * w * 0.62 * e.size, 2 - t * h * 0.9, 3 - t * 1.8)
      }
      const y = e.y - h * e.size - 42 - (enemyLooks[e.kind].crest ?? 0)
      front.fillStyle(0xf3dcae, 1).fillRect(e.x - 14, y - 14, 28, 28).fillStyle(0xa92a1c, 1).fillRect(e.x - 12, y - 12, 24, 24)
      tag.setText(affixDefs[e.elite!].glyph).setPosition(e.x, y)
    })
  }
}
