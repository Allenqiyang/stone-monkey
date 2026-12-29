import type Phaser from 'phaser'
import { affixDefs } from '../core/abyss'
import { BOLT_HALF, BOLT_WARN } from '../core/attacks'
import { enemyDefs, type Affix } from '../core/enemies'
import type { World } from '../core/world'
import { makePart, PART_SCALE } from './art'
import { moodAt } from './scenery/abyss'
import { clamp01, easeOut, type G } from './draw'
import { FONT } from './hud'
import { enemyLooks } from './looks'
import { Plates } from './plates'

const affixColors: Record<Affix, number> = { swift: 0x7fe0ff, shell: 0xcfc4ff, blast: 0xff7a3c, split: 0xa6e48c }
/** 灯灭：看得清的半径，以及整张暗幕铺多大（世界像素） */
const SIGHT = 215
const DARK_SPAN = 2200
const DARK_KEY = 'darkness'
/** 石头从洞顶砸到地面用的帧数 */
const ROCK_FALL = 18

/** 无底洞里会动的东西：洞口、垂绳、落石、暗幕，还有妖将头顶的词条 */
export class Pit {
  private plates: Plates
  private dark: Phaser.GameObjects.Image | null = null
  private rocks: Phaser.GameObjects.Image[] = []
  private tags: Phaser.GameObjects.Text[] = []
  private time = 0
  /** 暗幕的浓度，清完一层后灯又亮起来 */
  private gloom = 0

  constructor(
    private scene: Phaser.Scene,
    /** 盖在角色上、特效下的一层，放暗幕 */
    shade: Phaser.GameObjects.Container,
    private air: Phaser.GameObjects.Container,
    private front: Phaser.GameObjects.Container,
    private world: World,
    private resolution: number,
  ) {
    const { stations = [] } = world.stage
    this.plates = new Plates(scene, front, stations.map((station) => ({ station, y: station.id === 'hole' ? -176 : -150 })), resolution)
    if (world.dive?.floor.omen === 'dark') {
      this.dark = scene.add.image(0, 0, darkness(scene)).setDisplaySize(DARK_SPAN, DARK_SPAN)
      shade.add(this.dark)
    }
  }

  tick() {
    this.time++
    this.plates.tick(this.world.station)
    const phase = this.world.dive?.phase
    const lit = phase !== 'drop' && phase !== 'pick' && phase !== 'fight'
    this.gloom += ((lit ? 0 : 0.96) - this.gloom) * 0.06
  }

  /** back 画在地面上、角色后面；front 与名牌同层 */
  draw(back: G, front: G, left: number, px: number, py: number) {
    const { dive } = this.world
    if (!dive) return
    const resting = dive.phase === 'rest' || dive.phase === 'sink' || dive.phase === 'climb'
    const open = !resting ? 0 : dive.phase === 'rest' ? easeOut(clamp01(dive.timer / 30)) : 1
    if (open > 0) {
      this.drawHole(back, open)
      this.drawRope(back, open)
    }
    const shown = dive.phase === 'rest' ? clamp01((dive.timer - 16) / 14) : 0
    this.plates.draw(front, left, (s) => (s.id === 'rope' ? `带回 ${dive.haul} 灵砂` : dive.next.omen === 'boss' ? 'Boss' : ''), shown)
    const breath = 1 + Math.sin(this.time * 0.05) * 0.025
    this.dark?.setPosition(px, py - 50).setDisplaySize(DARK_SPAN * breath, DARK_SPAN * breath).setAlpha(this.gloom)
    this.drawTags(back, front)
  }

  private drawHole(g: G, open: number) {
    const { dive, stage } = this.world
    const { x } = stage.stations!.find((s) => s.id === 'hole')!
    const [now, next] = [moodAt(dive!.floor.depth), moodAt(dive!.next.depth)]
    const [w, h] = [156 * open, 30 * open]
    g.fillStyle(now.dark, 1).fillEllipse(x, 6, w + 22, h + 11)
    g.fillStyle(now.light, 1).fillEllipse(x, 4, w + 15, h + 7)
    g.fillStyle(0x05040a, 1).fillEllipse(x, 6, w, h)
    // 透上来的是下一层的光
    g.fillStyle(next.glow, 0.2).fillEllipse(x, 10, w * 0.8, h * 0.7)
    g.fillStyle(next.glow, 0.3).fillEllipse(x, 12, w * 0.5, h * 0.4)
    for (const [half, alpha] of [[74, 0.07], [46, 0.1]]) g.fillStyle(next.glow, alpha * open).fillTriangle(x - half * open, 4, x + half * open, 4, x, -130 * open)
    for (let i = 0; i < 9; i++) {
      const t = (this.time * 0.012 + i / 9) % 1
      g.fillStyle(next.glow, 0.85 * (1 - t) * open).fillCircle(x + Math.sin(i * 2.4 + t * 5) * 58 * open, 4 - t * 104, 2.6 - t * 1.4)
    }
  }

  private drawRope(g: G, open: number) {
    const { x } = this.world.stage.stations!.find((s) => s.id === 'rope')!
    const end = -640 + 604 * open
    const sway = (y: number) => x + Math.sin(this.time * 0.028) * 7 * clamp01((y + 640) / 604)
    for (const [w, color] of [[8, 0x1c1218], [5, 0xb98f56]] as const) {
      g.lineStyle(w, color, 1)
      for (let y = -640; y < end; y += 32) g.lineBetween(sway(y), y, sway(Math.min(end, y + 32)), Math.min(end, y + 32))
    }
    g.lineStyle(1.6, 0xf0d29a, 0.9)
    for (let y = -640; y < end - 8; y += 9) g.lineBetween(sway(y) - 2.4, y + 5, sway(y) + 2.4, y)
    // 绳结和底下的踏板
    for (let y = -560; y < end - 20; y += 92) g.fillStyle(0x1c1218, 1).fillEllipse(sway(y), y, 17, 14).fillStyle(0xcfa568, 1).fillEllipse(sway(y), y, 13, 10)
    const bx = sway(end)
    g.fillStyle(0x1c1218, 1).fillRect(bx - 27, end - 3, 54, 13).fillStyle(0x8a5a34, 1).fillRect(bx - 25, end - 1, 50, 9).fillStyle(0xc98d55, 1).fillRect(bx - 25, end - 1, 50, 3)
    g.fillStyle(0xffd777, 0.12 * open).fillTriangle(x - 60, 4, x + 60, 4, x, -520)
  }

  /** 钟乳石：先掉渣预警，再砸下来 */
  drawRocks(ground: G) {
    const list = this.world.bolts.filter((b) => b.rock)
    while (this.rocks.length < list.length) {
      const image = makePart(this.scene, 'stalactite')
      this.rocks.push(image)
      this.air.add(image)
    }
    const { depth } = this.world.stage
    this.rocks.forEach((image, i) => {
      const b = list[i]
      const left = b ? BOLT_WARN - b.age : 0
      image.setVisible(!!b && left > 0 && left <= ROCK_FALL)
      if (!b || left <= 0) return
      const k = clamp01(b.age / BOLT_WARN)
      const close = left <= 24
      ground.fillStyle(close ? 0xff5a36 : 0xffc870, 0.16 + 0.34 * k).fillEllipse(b.x, 4, BOLT_HALF * 2 * (0.4 + k * 0.6), 20)
      ground.lineStyle(3, close ? 0xff5a36 : 0xffc870, 0.9 * k).strokeEllipse(b.x, 4, BOLT_HALF * 2, 24)
      for (let n = 0; n < 7; n++) {
        const t = (this.time * 0.045 + n * 0.37 + b.id) % 1
        ground.fillStyle(moodAt(depth ?? 1).light, 0.85 * k).fillRect(b.x + Math.sin(n * 9.1 + b.id) * 32, -520 + t * 520, 3, 7)
      }
      const fall = clamp01(1 - left / ROCK_FALL) ** 1.5
      image.setPosition(b.x, -620 * (1 - fall)).setScale(PART_SCALE * 1.15).setTint(moodAt(depth ?? 1).light)
    })
  }

  /** 妖将脚下的光环和头顶的朱红词条 */
  private drawTags(back: G, front: G) {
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
      const beat = 1 + Math.sin(this.time * 0.12) * 0.08
      back.fillStyle(color, 0.16).fillEllipse(e.x, 4, w * e.size * 2 * beat, 30).lineStyle(2.4, color, 0.85).strokeEllipse(e.x, 4, w * e.size * 1.6 * beat, 20)
      for (let n = 0; n < 5; n++) {
        const t = (this.time * 0.016 + n / 5) % 1
        back.fillStyle(color, 0.7 * (1 - t)).fillCircle(e.x + Math.sin(n * 2.6 + t * 4) * w * 0.62 * e.size, 2 - t * h * 0.9, 3 - t * 1.8)
      }
      const y = e.y - h * e.size - 42 - (enemyLooks[e.kind].crest ?? 0)
      front.fillStyle(0xf3dcae, 1).fillRect(e.x - 14, y - 14, 28, 28).fillStyle(0xa92a1c, 1).fillRect(e.x - 12, y - 12, 24, 24)
      tag.setText(affixDefs[e.elite!].glyph).setPosition(e.x, y)
    })
  }

  destroy() {
    this.dark?.destroy()
    for (const image of this.rocks) image.destroy()
  }
}

/** 中间透明、四周发黑的一张暗幕 */
function darkness(scene: Phaser.Scene) {
  if (scene.textures.exists(DARK_KEY)) return DARK_KEY
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const r = (SIGHT / DARK_SPAN) * size
  const fade = ctx.createRadialGradient(size / 2, size / 2, r * 0.4, size / 2, size / 2, r * 1.42)
  fade.addColorStop(0, 'rgba(4,4,12,0)')
  fade.addColorStop(0.45, 'rgba(4,4,12,0.42)')
  fade.addColorStop(1, 'rgba(4,4,12,0.9)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, size, size)
  scene.textures.addCanvas(DARK_KEY, canvas)
  return DARK_KEY
}
