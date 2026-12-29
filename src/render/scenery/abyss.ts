import type Phaser from 'phaser'
import { BOSS_EVERY, dice } from '../../core/abyss'
import type { Platform, StageDef } from '../../core/stage'
import { makePart } from '../art'
import { poly, type G, type V } from '../draw'
import { VIEW_H, VIEW_W, type Scenery } from './kit'

/** 无底洞每五层换一副模样 */
export interface Mood {
  name: string
  top: number
  low: number
  /** 远、中、近三层岩影 */
  rocks: [number, number, number]
  ground: number
  light: number
  dark: number
  /** 这一段的荧光色，用在晶石、裂缝、浮尘和洞口 */
  glow: number
}

const moods: Mood[] = [
  { name: '苔光洞', top: 0x081722, low: 0x23686a, rocks: [0x1c4b57, 0x133743, 0x0a1e28], ground: 0x2b3942, light: 0x7d9a92, dark: 0x18222a, glow: 0x6ff0c0 },
  { name: '晶窟', top: 0x0d0b2a, low: 0x54439f, rocks: [0x3b2f7c, 0x2a215c, 0x16113a], ground: 0x322c4e, light: 0x8d84bd, dark: 0x1c1832, glow: 0xb69aff },
  { name: '火脉', top: 0x18070d, low: 0x9c3d22, rocks: [0x642521, 0x43181b, 0x220b11], ground: 0x3b2427, light: 0xa8735d, dark: 0x201216, glow: 0xff9a4a },
  { name: '骨冢', top: 0x0d1411, low: 0x74866a, rocks: [0x4b5b45, 0x354133, 0x1a211b], ground: 0x3b3d35, light: 0xb0ae90, dark: 0x20211c, glow: 0xdcf09a },
  { name: '无光渊', top: 0x040409, low: 0x352a58, rocks: [0x241d40, 0x18132e, 0x090714], ground: 0x24212f, light: 0x767094, dark: 0x12101a, glow: 0xffd777 },
]

export const moodAt = (depth: number) => moods[Math.min(moods.length - 1, Math.floor((depth - 1) / BOSS_EVERY))]

/** 上面垂着、下面立着的一排石牙。偶尔上下连成石柱 */
function teeth(g: G, width: number, step: number, color: number, seed: number, high: number, low: number) {
  const roll = dice(seed, step)
  for (let x = -step; x < width + step; x += step * (0.6 + roll() * 0.7)) {
    const w = step * (0.4 + roll() * 0.5)
    const fused = roll() > 0.86
    const down = high * (0.35 + roll() * 0.65)
    if (fused) {
      poly(g, [{ x: x - w, y: -20 }, { x: x + w, y: -20 }, { x: x + w * 0.44, y: 170 }, { x: x + w * 0.4, y: 300 }, { x: x + w * 1.1, y: 560 }, { x: x - w * 1.1, y: 560 }, { x: x - w * 0.42, y: 300 }, { x: x - w * 0.46, y: 170 }], color)
      continue
    }
    poly(g, [{ x: x - w, y: -20 }, { x: x + w, y: -20 }, { x: x + w * 0.5, y: down * 0.5 }, { x: x + w * 0.08, y: down }, { x: x - w * 0.56, y: down * 0.42 }], color)
    const up = low * (0.3 + roll() * 0.7)
    const bx = x + (roll() - 0.5) * step
    poly(g, [{ x: bx - w * 1.1, y: 560 }, { x: bx - w * 0.5, y: 430 - up * 0.45 }, { x: bx - w * 0.06, y: 430 - up }, { x: bx + w * 0.52, y: 430 - up * 0.5 }, { x: bx + w * 1.1, y: 560 }], color)
  }
}

/** 静态远景，由近到远三层石牙。layer 返回一层会随镜头移动的画布 */
function buildCavern(stage: StageDef, sky: G, layer: (factor: number) => { g: G; width: number }, w: number, h: number) {
  const mood = moodAt(stage.depth!)
  const seed = stage.depth! * 97 + stage.width
  sky.fillGradientStyle(mood.top, mood.top, mood.low, mood.low, 1).fillRect(-20, -20, w + 40, h + 40)
  for (const [r, a] of [[330, 0.07], [230, 0.09], [130, 0.12]]) sky.fillStyle(mood.glow, a).fillEllipse(w * 0.52, 380, r * 2.6, r)
  const far = layer(0.08)
  teeth(far.g, far.width, 84, mood.rocks[0], seed + 1, 250, 190)
  far.g.fillStyle(mood.glow, 0.05).fillRect(-60, 340, far.width + 120, 200)
  const mid = layer(0.2)
  teeth(mid.g, mid.width, 120, mood.rocks[1], seed + 2, 200, 150)
  // 岩壁上星星点点的荧光
  const roll = dice(seed, 3)
  for (let i = 0; i < mid.width / 46; i++) {
    const [x, y, r] = [roll() * mid.width, 60 + roll() * 340, 1.4 + roll() * 2.4]
    mid.g.fillStyle(mood.glow, 0.13).fillCircle(x, y, r * 4.6).fillStyle(mood.glow, 0.75).fillCircle(x, y, r)
  }
  const near = layer(0.42)
  teeth(near.g, near.width, 170, mood.rocks[2], seed + 4, 130, 70)
}

const rugged = [[0, 34], [-60, 46], [-130, 16], [-214, 40], [-300, 8], [-400, 30], [-640, 18]]

/** 石室地面和两头的岩壁 */
function drawCavernFloor(g: G, stage: StageDef) {
  const { width } = stage
  const mood = moodAt(stage.depth!)
  const roll = dice(stage.depth!, width, 7)
  g.fillStyle(mood.ground, 1).fillRect(-240, 0, width + 480, 320)
  for (let i = 0; i < width / 26; i++) {
    const [x, y, w] = [roll() * (width + 240) - 120, 34 + roll() * 96, 18 + roll() * 38]
    g.fillStyle(mood.dark, 1).fillEllipse(x + 1, y + 2, w, w * 0.44)
    g.fillStyle(mood.light, 0.3).fillEllipse(x, y, w, w * 0.4)
  }
  // 荧光从地缝里透出来
  for (let i = 0; i < width / 120; i++) {
    let [x, y] = [roll() * width, 16 + roll() * 20]
    for (let k = 0; k < 5; k++) {
      const [nx, ny] = [x + 12 + roll() * 20, y + (roll() - 0.4) * 18]
      g.lineStyle(7, mood.glow, 0.12).lineBetween(x, y, nx, ny)
      g.lineStyle(2, mood.glow, 0.7).lineBetween(x, y, nx, ny)
      ;[x, y] = [nx, ny]
    }
  }
  g.fillStyle(mood.dark, 1).fillRect(-240, 0, width + 480, 14)
  g.fillStyle(mood.light, 1).fillRect(-240, 0, width + 480, 8)
  g.fillStyle(0xffffff, 0.3).fillRect(-240, 0, width + 480, 2.4)
  for (let x = -30; x < width + 30; x += 17 + roll() * 22) {
    const k = roll()
    if (k < 0.45) g.fillStyle(mood.light, 1).fillEllipse(x, 1, 16 + k * 26, 7)
    else if (k < 0.72) {
      for (let i = -2; i <= 2; i++) g.fillStyle(mood.glow, 0.5).fillTriangle(x + i * 4 - 2, 2, x + i * 4 + 2, 2, x + i * 7, -5 - roll() * 8)
    }
  }
  const wall = (side: 1 | -1, inset: number, color: number) => {
    const at = side === 1 ? 0 : width
    const edge: V[] = rugged.map(([y, x]) => ({ x: at + (x - inset) * side, y: y || 6 }))
    poly(g, [{ x: at - 260 * side, y: 6 }, ...edge, { x: at - 260 * side, y: -640 }], color)
  }
  for (const side of [1, -1] as const) {
    wall(side, -6, 0x0a0812)
    wall(side, 0, mood.light)
    wall(side, 10, mood.ground)
    wall(side, 46, mood.dark)
  }
}

/** 石台：上面平整，底下是犬牙交错的岩根 */
function drawRockLedge(g: G, { x, y, w }: Platform, stage: StageDef) {
  const mood = moodAt(stage.depth!)
  const roll = dice(stage.depth!, x, w)
  const under = (grow: number, color: number) => {
    const n = 7
    const points: V[] = [{ x: x - 9 - grow, y: y - grow }, { x: x + w + 9 + grow, y: y - grow }]
    const shape = dice(stage.depth!, x, w)
    for (let i = 0; i <= n; i++) {
      const u = 1 - i / n
      points.push({ x: x + w * (0.02 + u * 0.96), y: y + grow + 13 + Math.sin(u * Math.PI) * 30 + (i % 2 ? shape() * 20 : -5) })
    }
    poly(g, points, color)
  }
  under(3, 0x0a0812)
  under(0, mood.ground)
  g.fillStyle(mood.light, 1).fillRect(x - 9, y, w + 18, 8)
  g.fillStyle(0xffffff, 0.35).fillRect(x - 9, y, w + 18, 2.4)
  for (let i = 0; i < w / 26; i++) {
    const at = x + 8 + i * 26 + roll() * 8
    g.fillStyle(mood.glow, 0.55).fillTriangle(at, y + 1, at + 5, y + 1, at + 2, y - 5 - roll() * 7)
    if (i % 2) g.fillStyle(mood.glow, 0.7).fillCircle(at, y + 20 + roll() * 8, 1.8)
  }
}

/** 每一段的布景部件。带 glow 的按荧光色染，其余压暗 */
const sets: [key: string, glow: boolean][][] = [
  [['giantShroom', false], ['stalagmite', false], ['crystals', true], ['giantShroom', false]],
  [['crystals', true], ['stalagmite', false], ['crystals', true], ['stele', false]],
  [['stalagmite', false], ['crystals', true], ['urnPile', false], ['stalagmite', false]],
  [['ribs', false], ['stalagmite', false], ['crystals', true], ['ribs', false]],
  [['crystals', true], ['ribs', false], ['stalagmite', false], ['moonGate', false]],
]

function buildCavernProps(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef) {
  const band = Math.min(sets.length - 1, Math.floor((stage.depth! - 1) / BOSS_EVERY))
  const mood = moods[band]
  const roll = dice(stage.depth!, stage.width, 11)
  // 头顶掉下来的那个口子里透进来的光
  const beam = scene.add.graphics()
  const mid = stage.width / 2
  for (const [half, alpha] of [[128, 0.05], [84, 0.07], [44, 0.09]]) poly(beam, [{ x: mid - half * 0.5, y: -640 }, { x: mid + half * 0.5, y: -640 }, { x: mid + half * 1.5, y: 2 }, { x: mid - half * 1.5, y: 2 }], mood.glow, alpha)
  layer.add(beam)
  for (let x = 96 + roll() * 60; x < stage.width - 70; x += 150 + roll() * 130) {
    const [key, glow] = sets[band][Math.floor(roll() * sets[band].length)]
    const scale = (key === 'moonGate' ? 0.8 : key === 'stele' ? 0.7 : 0.75) + roll() * 0.45
    const image = makePart(scene, key)
    image.setPosition(x, 5).setScale(image.scaleX * scale * (roll() < 0.5 ? -1 : 1), image.scaleY * scale)
    // 荧光色掺一点白，晶石才亮得起来
    image.setTint(glow ? mix(mood.glow, 0xffffff, 0.15) : mix(mood.light, mood.rocks[0], 0.45)).setAlpha(glow ? 0.92 : 1)
    if (glow) layer.add(scene.add.ellipse(x, -34 * scale, 190 * scale, 150 * scale, mood.glow, 0.09))
    layer.add(image)
  }
}

const mix = (a: number, b: number, t: number) => {
  const part = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift
  return part(16) | part(8) | part(0)
}

/** 空中缓缓浮动的荧光尘 */
function drawMotes(g: G, stage: StageDef, cameraX: number, time: number, w: number) {
  const { glow } = moodAt(stage.depth!)
  g.clear()
  for (let i = 0; i < 34; i++) {
    const near = i % 3 === 0
    const span = w + 80
    const x = ((((i * 173.3 + Math.sin(time * 0.008 + i) * 40 - cameraX * (near ? 0.7 : 0.3)) % span) + span) % span) - 40
    const y = 430 - ((i * 61.7 + time * (near ? 0.5 : 0.26)) % 440)
    const a = 0.45 + Math.sin(time * 0.05 + i * 1.7) * 0.35
    const r = near ? 2.3 : 1.4
    g.fillStyle(glow, a * 0.2).fillCircle(x, y, r * 3.4).fillStyle(glow, a).fillCircle(x, y, r)
  }
}

export const abyss: Scenery = {
  backdrop({ stage, sky, sheet, strip }) {
    buildCavern(stage, sky, strip, VIEW_W, VIEW_H)
    const motes = sheet()
    return { draw: ({ cameraX, time }) => drawMotes(motes, stage, cameraX, time, VIEW_W) }
  },
  ground: drawCavernFloor,
  platform: drawRockLedge,
  props: buildCavernProps,
}
