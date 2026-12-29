import type { Platform, StageDef } from '../../core/stage'
import { clamp01, lerp, poly, type G, type V } from '../draw'
import { plant, VIEW_H, VIEW_W, type Prop, type Scenery } from './kit'

/** 战斗镜头的放大倍数和一屏能看到的世界宽度，和 scene.ts 里的一致 */
const ZOOM = 1.25
const LINE = 0x4a3d44

const mix = (a: number, b: number, t: number) => {
  const part = (shift: number) => Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t)) << shift
  return part(16) | part(8) | part(0)
}

/** 走到第几段了，两段之间慢慢过渡。每一段用一种主色，从左往右越上越全 */
export function zoneAt(stage: StageDef, x: number) {
  const list = stage.sections
  if (x <= list[0].right) return 0
  for (let i = 1; i < list.length; i++) {
    const [from, to] = [list[i - 1].right, list[i].left]
    if (x < to) return i - 1 + (x - from) / (to - from)
    if (x <= list[i].right) return i
  }
  return list.length - 1
}

/** 五段依次是：白描、淡赭、朱红、青绿、泥金 */
type Dyes = [number, number, number, number, number]
const dye = (list: Dyes, zone: number) => {
  const i = Math.min(list.length - 2, Math.floor(zone))
  return mix(list[i], list[i + 1], clamp01(zone - i))
}

const wall: { top: Dyes; mid: Dyes; low: Dyes } = {
  top: [0xf4ead2, 0xf0d8b0, 0xedc6a6, 0xdce6cf, 0xf7e4b0],
  mid: [0xeee0c2, 0xe8c79c, 0xe2a78a, 0xbfd6c2, 0xeccf8c],
  low: [0xe0d0ae, 0xd6a878, 0xc97e68, 0x96baac, 0xd6a956],
}
const farHill: Dyes = [0xe9dcbe, 0xdfba8e, 0xd59078, 0x9cc2b2, 0xe2bf72]
const nearHill: Dyes = [0xe0d1b0, 0xcf9f70, 0xbd6452, 0x5f9f8a, 0xcfa04c]
const leaves: Dyes = [0xe9dcbe, 0xb98a52, 0x9c5a44, 0x2f7d5c, 0xb5882f]
const lacquer: Dyes = [0xe6d8b8, 0xb98050, 0xb83a30, 0x2f7d5c, 0xb8862e]
const trim: Dyes = [0xd6c6a2, 0xe0b070, 0xf0c060, 0x2f6f8c, 0xf6dc8c]
const dado: Dyes = [0xd4c4a0, 0xb98a60, 0x9c4438, 0x4c8a78, 0xb98a3a]

/** 头顶飘着的河灯，是第二关从老蜃肚子里放出来的 */
function drawStrayLamps(g: G, cameraX: number, time: number, width: number) {
  g.clear()
  const span = width + 160
  for (let n = 0; n < 9; n++) {
    const drift = n * 211 + time * (0.13 + (n % 3) * 0.05) - cameraX * 0.22
    const x = (((drift % span) + span) % span) - 80
    const y = 66 + ((n * 47) % 120) + Math.sin(time * 0.02 + n * 1.7) * 9
    const s = 7 + (n % 3) * 1.8
    g.fillStyle(0xffa94d, 0.16).fillCircle(x, y, s * 3)
    g.fillStyle(0xffc56e, 0.24).fillCircle(x, y, s * 1.9)
    g.fillStyle(0x8a3a1c, 0.9).fillRoundedRect(x - s * 0.92, y - s * 1.1, s * 1.84, s * 2.2, s * 0.5)
    g.fillStyle(0xf08a3c, 1).fillRoundedRect(x - s * 0.76, y - s * 0.94, s * 1.52, s * 1.88, s * 0.44)
    g.fillStyle(0xffeeb4, 1).fillEllipse(x, y + s * 0.2, s * 0.8, s * 1.1)
    g.lineStyle(1.6, 0x8a3a1c, 0.8).lineBetween(x, y + s * 1.1, x, y + s * 1.9)
  }
}

interface Ridge {
  factor: number
  dyes: Dyes
  y: number
  height: number
  freq: number
  seed: number
}
const ridges: Ridge[] = [
  { factor: 0.06, dyes: farHill, y: 246, height: 84, freq: 0.0062, seed: 1.1 },
  { factor: 0.16, dyes: nearHill, y: 338, height: 74, freq: 0.0088, seed: 3.4 },
]
const COLUMNS = 0.36
const crest = ({ y, height, freq, seed }: Ridge, x: number) => y - Math.abs(Math.sin(x * freq + seed)) ** 1.5 * height - Math.abs(Math.sin(x * freq * 2.3 + seed * 2)) ** 2.4 * height * 0.46
/** 由序号推出的固定随机数，同一棵树每帧都长在同一个地方 */
const roll = (i: number, seed: number) => Math.abs(Math.sin(i * 12.9 + seed) * 43758.5) % 1

/**
 * 墙上画的山水，和近处的长廊。墨线只勾一次，颜色每帧重上：
 * 屏幕上每一处都跟着脚下走到哪一段来定色，白描那段只有线，越往后颜色越满
 */
class Mural {
  private washes: G[] = []

  /** wash 垫在底下上色，line 勾线。调用方按各层的远近移动线稿 */
  constructor(private stage: StageDef, wash: () => G, line: (factor: number) => { g: G; width: number }, private viewW: number, private viewH: number) {
    for (const ridge of ridges) {
      this.washes.push(wash())
      const layer = line(ridge.factor)
      outline(layer, ridge)
      if (ridge.factor === 0.16) trunks(layer)
    }
    this.washes.push(wash())
    carve(line(COLUMNS))
  }

  draw(sky: G, cameraX: number) {
    const { stage, viewW, viewH } = this
    const zone = (sx: number) => zoneAt(stage, (cameraX + sx) / ZOOM)
    sky.clear()
    const strip = 40
    for (let x = -20; x < viewW + 20; x += strip) {
      const [a, b] = [zone(x), zone(x + strip)]
      const [t0, t1, m0, m1, l0, l1] = [dye(wall.top, a), dye(wall.top, b), dye(wall.mid, a), dye(wall.mid, b), dye(wall.low, a), dye(wall.low, b)]
      sky.fillGradientStyle(t0, t1, m0, m1, 1).fillRect(x, -20, strip + 0.6, 240)
      sky.fillGradientStyle(m0, m1, l0, l1, 1).fillRect(x, 220, strip + 0.6, viewH - 220)
    }
    ridges.forEach((ridge, i) => {
      const g = this.washes[i].clear()
      const from = cameraX * ridge.factor
      for (let x = -14; x < viewW + 14; x += 14) poly(g, [{ x, y: crest(ridge, from + x) }, { x: x + 14.6, y: crest(ridge, from + x + 14) }, { x: x + 14.6, y: viewH }, { x, y: viewH }], dye(ridge.dyes, zone(x)))
      if (ridge.factor === 0.16) foliage(g, from, viewW, zone)
    })
    paintHall(this.washes[2].clear(), cameraX * COLUMNS, viewW, viewH, zone)
  }
}

/** 山的轮廓是墨线，粗细不匀，像一笔勾出来的；坡上是顺着往下的皴笔 */
function outline({ g, width }: { g: G; width: number }, ridge: Ridge) {
  for (let i = 0; i * 12 < width + 120; i++) {
    const x = i * 12 - 60
    g.lineStyle(1.6 + Math.abs(Math.sin(x * 0.021 + ridge.seed)) * 2.2, LINE, 0.62).lineBetween(x, crest(ridge, x), x + 12.6, crest(ridge, x + 12))
    const r = roll(i, ridge.seed)
    if (r > 0.62) continue
    const [sx, sy] = [x + r * 20, crest(ridge, x) + 10 + r * 46]
    g.lineStyle(1.4, LINE, 0.28).lineBetween(sx, sy, sx - 9 - r * 10, sy + 20 + r * 22)
    if (r < 0.3) g.lineBetween(sx + 6, sy + 5, sx - 3, sy + 24)
  }
}

/** 山间第 i 处长的是松树还是小亭子，在哪、多高 */
const grove = (i: number) => {
  const r = roll(i * 0.6, 2)
  return { x: i * 96 + r * 50, y: 330 + r * 46, tall: 40 + r * 34, hut: ((i % 5) + 5) % 5 === 3 }
}
const crowns = ({ x, y, tall }: ReturnType<typeof grove>) => [0, 1, 2, 3].map((n) => ({ x: x + 3 + (n % 2 ? 12 : -10) * (1 - n * 0.18), y: y - tall * (0.5 + n * 0.17), w: 42 - n * 6 }))
const roofs = ({ x, y }: ReturnType<typeof grove>) => [[34, y - 33, 15], [20, y - 49, 13]].map(([w, base, h]): V[] => [{ x: x - w, y: base }, { x: x - w * 0.42, y: base - h }, { x: x + w * 0.42, y: base - h }, { x: x + w, y: base }])

function trunks({ g, width }: { g: G; width: number }) {
  for (let i = 0; i * 96 < width; i++) {
    const n = grove(i)
    if (n.hut) {
      g.lineStyle(3, LINE, 0.7)
      for (const dx of [-18, 0, 18]) g.lineBetween(n.x + dx, n.y, n.x + dx, n.y - 34)
      for (const roof of roofs(n)) {
        g.lineStyle(2, LINE, 0.75)
        roof.forEach((a, k) => g.lineBetween(a.x, a.y, roof[(k + 1) % 4].x, roof[(k + 1) % 4].y))
        g.lineBetween(roof[0].x - 4, roof[0].y - 4, roof[0].x, roof[0].y).lineBetween(roof[3].x + 4, roof[3].y - 4, roof[3].x, roof[3].y)
      }
      continue
    }
    g.lineStyle(3, LINE, 0.75).lineBetween(n.x, n.y, n.x + 5, n.y - n.tall * 0.5).lineBetween(n.x + 5, n.y - n.tall * 0.5, n.x + 1, n.y - n.tall)
    for (const c of crowns(n)) g.lineStyle(1.7, LINE, 0.6).strokeEllipse(c.x, c.y, c.w, 13)
  }
}

function foliage(g: G, from: number, viewW: number, zone: (sx: number) => number) {
  for (let i = Math.max(0, Math.floor(from / 96) - 1); i * 96 < from + viewW + 60; i++) {
    const n = grove(i)
    const sx = n.x - from
    const tone = dye(n.hut ? lacquer : leaves, zone(sx))
    if (n.hut) for (const roof of roofs(n)) poly(g, roof.map((q) => ({ x: q.x - from, y: q.y })), tone)
    else for (const c of crowns(n)) g.fillStyle(tone, 1).fillEllipse(c.x - from, c.y, c.w, 13)
  }
}

const SPACING = 262
const columnAt = (i: number) => i * SPACING + 40
const brackets = [[92, 23], [64, 33], [40, 43]]

/** 近处的长廊：立柱、横梁、雕花，柱脚一圈墙裙。这里只上色 */
function paintHall(g: G, from: number, viewW: number, viewH: number, zone: (sx: number) => number) {
  for (let x = -20; x < viewW + 20; x += 20) {
    const z = zone(x)
    g.fillStyle(dye(dado, z), 1).fillRect(x, 384, 20.6, viewH - 384)
    g.fillStyle(dye(trim, z), 1).fillRect(x, 380, 20.6, 6).fillRect(x, 18, 20.6, 5)
    g.fillStyle(dye(lacquer, z), 1).fillRect(x, -20, 20.6, 38)
  }
  for (let i = Math.floor(from / 44) - 1; i * 44 < from + viewW + 20; i++) {
    const x = i * 44 + 4 - from
    g.fillStyle(dye(trim, zone(x)), 0.9).fillTriangle(x + 10, 8, x + 22, 1, x + 34, 8).fillTriangle(x + 10, 8, x + 22, 15, x + 34, 8)
  }
  for (let i = Math.max(0, Math.floor(from / SPACING) - 1); columnAt(i) < from + viewW + 60; i++) {
    const x = columnAt(i) - from
    const z = zone(x)
    const wood = dye(lacquer, z)
    g.fillStyle(wood, 1)
    for (const [w, y] of brackets) g.fillRect(x - w / 2, y, w, 10)
    g.fillRect(x - 15, 50, 30, 344)
    g.fillStyle(mix(wood, 0x2a1a24, 0.3), 1).fillRect(x - 15, 50, 9, 344)
    g.fillStyle(0xffffff, 0.25).fillRect(x + 6, 50, 4, 344)
    g.fillStyle(dye(trim, z), 1).fillRect(x - 17, 74, 34, 7).fillRect(x - 17, 356, 34, 7)
    g.fillStyle(0x9a8f88, 1).fillRoundedRect(x - 25, 390, 50, 26, 6)
    g.fillStyle(0xc4b9ac, 1).fillRoundedRect(x - 25, 390, 50, 9, 4)
  }
}

/** 长廊的墨线：梁柱的边、木纹和墙裙上的回纹 */
function carve({ g, width }: { g: G; width: number }) {
  g.lineStyle(1.8, LINE, 0.7)
  for (const y of [380, 386, 18, 23.5]) g.lineBetween(-60, y, width + 60, y)
  for (let x = -40; x < width + 60; x += 44) g.lineStyle(1.8, LINE, 0.34).lineBetween(x, 414, x + 26, 414).lineBetween(x + 26, 414, x + 26, 398).lineBetween(x + 26, 398, x + 9, 398).lineBetween(x + 9, 398, x + 9, 407).lineBetween(x + 9, 407, x + 18, 407)
  for (let i = 0; columnAt(i) < width + 60; i++) {
    const x = columnAt(i)
    g.lineStyle(1.6, LINE, 0.65)
    for (const [w, y] of brackets) g.strokeRect(x - w / 2, y, w, 10)
    g.lineStyle(2.2, LINE, 0.8).lineBetween(x - 15, 50, x - 15, 392).lineBetween(x + 15, 50, x + 15, 392)
    for (let n = 0; n < 5; n++) g.lineStyle(1.2, LINE, 0.22).lineBetween(x - 6 + n * 4, 70 + n * 50, x - 4 + n * 3, 130 + n * 54)
    g.lineStyle(1.8, LINE, 0.75).strokeRoundedRect(x - 25, 390, 50, 26, 6)
  }
}

/** 点睛台的墙上：云里露出半条没画完的龙，淡淡的一层底稿，头的地方还空着 */
function drawDraftDragon(g: G, x0: number, y0: number) {
  const at = (u: number): V => ({ x: x0 + u * 760, y: y0 + Math.sin(u * 9.4) * 46 - Math.sin(u * 3.1) * 40 })
  const girth = (u: number) => 8 + Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62) * 27
  const ink = 0x8a5e1c
  const n = 64
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(i / n), at((i + 1) / n)]
      g.lineStyle(2.6, ink, 0.5).lineBetween(a.x, a.y + side * girth(i / n), b.x, b.y + side * girth((i + 1) / n))
    }
  }
  for (let i = 2; i < n; i += 2) {
    const p = at(i / n)
    const r = girth(i / n)
    g.lineStyle(1.8, ink, 0.34).lineBetween(p.x - 7, p.y - r * 0.6, p.x + 3, p.y - r * 0.05).lineBetween(p.x + 3, p.y - r * 0.05, p.x - 7, p.y + r * 0.5)
    if (i % 4 === 0) g.lineStyle(2.2, ink, 0.45).lineBetween(p.x - 9, p.y - r, p.x - 2, p.y - r - 15).lineBetween(p.x - 2, p.y - r - 15, p.x + 9, p.y - r)
  }
  for (const [u, dx, dy, s] of [[0.24, 0, 50, 1], [0.58, 20, -52, 1.2], [0.86, 40, 46, 1.1], [1.02, 40, -6, 1.5]]) {
    const p = at(Math.min(1, u))
    cloud(g, p.x + dx, p.y + dy, s, ink)
  }
}

/** 祥云：几个连着的卷 */
function cloud(g: G, x: number, y: number, s: number, ink: number) {
  for (const [dx, dy, r] of [[-46, 6, 20], [-16, -8, 26], [20, -4, 24], [52, 8, 18]]) {
    g.fillStyle(0xf3dda0, 0.9).fillCircle(x + dx * s, y + dy * s, r * s)
    g.lineStyle(2.2, ink, 0.45).beginPath().arc(x + dx * s, y + dy * s, r * s, Math.PI * 1.02, Math.PI * 1.98).strokePath()
    g.beginPath().arc(x + dx * s, y + dy * s, r * s * 0.5, Math.PI * 0.9, Math.PI * 2.1).strokePath()
  }
}

/** 地面：旧木廊板，踩得发白。颜色偏灰一点，地上的红色预警才跳得出来 */
function drawCorridor(g: G, stage: StageDef) {
  const { width } = stage
  g.fillStyle(0x6a5040, 1).fillRect(-200, 0, width + 400, 300)
  // 台基：一块块青砖
  for (let row = 0; row < 7; row++) {
    for (let x = -200 + (row % 2) * 48; x < width + 200; x += 96) {
      const k = Math.abs((x * 13 + row * 57) % 31)
      g.fillStyle(k > 20 ? 0x8a6c55 : k > 9 ? 0x7d604b : 0x745843, 1).fillRect(x + 1.5, 34 + row * 24, 93, 21)
      g.fillStyle(0xa58468, 0.5).fillRect(x + 1.5, 34 + row * 24, 93, 2.4)
    }
  }
  g.fillStyle(0x3f2a22, 1).fillRect(-200, 0, width + 400, 33)
  g.fillStyle(0xa08c6e, 1).fillRect(-200, 0, width + 400, 27)
  g.fillStyle(0xd3c3a2, 1).fillRect(-200, 0, width + 400, 15)
  g.fillStyle(0xf3e8cd, 1).fillRect(-200, 0, width + 400, 3)
  for (let x = -200; x < width + 200; x += 118) {
    const k = Math.abs((x * 37) % 29)
    g.fillStyle(0x5f4a38, 1).fillRect(x, 1, 2.4, 26)
    g.fillStyle(0x5f4a38, 0.75).fillCircle(x + 9, 20, 2).fillCircle(x + 108, 20, 2)
    g.lineStyle(1.4, 0x8a7558, 0.6).lineBetween(x + 16, 8 + (k % 5), x + 60 + k, 8 + (k % 5)).lineBetween(x + 44, 18, x + 98, 17)
    // 墙上滴下来、早就干了的墨点
    if (k < 9) g.fillStyle(0x3d3452, 0.4).fillEllipse(x + 40 + k * 3, 5, 20 + k * 2, 4).fillEllipse(x + 62 + k * 3, 7, 8, 2.6)
  }
}

/** 平台：画工搭的竹脚手架，挂着颜料桶。桶里的颜色跟着这一段走 */
function drawScaffold(g: G, { x, y, w }: Platform, stage: StageDef) {
  const zone = zoneAt(stage, x + w / 2)
  const bamboo = (x0: number, y0: number, x1: number, y1: number, width: number) => {
    g.lineStyle(width + 3.4, 0x4a3320, 1).lineBetween(x0, y0, x1, y1)
    g.lineStyle(width, 0xc9a24e, 1).lineBetween(x0, y0, x1, y1)
    g.lineStyle(width * 0.3, 0xf2dc94, 0.9).lineBetween(x0 - width * 0.18, y0, x1 - width * 0.18, y1)
    const long = Math.hypot(x1 - x0, y1 - y0)
    for (let d = 26; d < long; d += 34) g.fillStyle(0x7a5a24, 1).fillCircle(lerp(x0, x1, d / long), lerp(y0, y1, d / long), width * 0.6)
  }
  bamboo(x + 24, y + 26, x + w - 24, -10, 5)
  bamboo(x + w - 24, y + 26, x + 24, -10, 5)
  for (const px of [x + 14, x + w - 14]) bamboo(px, y - 8, px, 0, 8)
  bamboo(x - 6, y + 26, x + w + 6, y + 26, 6)
  // 麻绳捆扎
  for (const px of [x + 14, x + w - 14]) for (let i = 0; i < 3; i++) g.lineStyle(2.4, i % 2 ? 0x8a6a3a : 0xe8d2a0, 1).lineBetween(px - 9, y + 20 + i * 5, px + 9, y + 24 + i * 5)
  g.fillStyle(0x3f2a22, 1).fillRect(x - 9, y - 2, w + 18, 18)
  g.fillStyle(0xa87b52, 1).fillRect(x - 7, y, w + 14, 14)
  g.fillStyle(0xd2a876, 1).fillRect(x - 7, y, w + 14, 6)
  g.fillStyle(0xf0d2a4, 1).fillRect(x - 7, y, w + 14, 2.4)
  g.fillStyle(0x6a4630, 1)
  for (let i = 1; i < w / 40; i++) g.fillRect(x + i * 40, y + 1, 2, 13)
  const paints: Dyes = [0x4a4270, 0xc98a5a, 0xc83c30, 0x2f8c66, 0xe3b03c]
  for (const [i, bx] of [x + 50, x + w - 50].entries()) {
    const tone = dye(paints, i ? Math.min(4, zone + 0.5) : zone)
    g.lineStyle(2.4, 0x4a3320, 1).lineBetween(bx - 9, y + 30, bx, y + 16).lineBetween(bx + 9, y + 30, bx, y + 16)
    g.fillStyle(0x4a3320, 1).fillRoundedRect(bx - 13, y + 28, 26, 25, 3)
    g.fillStyle(0xb98a58, 1).fillRoundedRect(bx - 11, y + 30, 22, 21, 2)
    g.fillStyle(tone, 1).fillRect(bx - 11, y + 30, 22, 6).fillRect(bx - 6, y + 34, 5, 13).fillRect(bx + 3, y + 34, 4, 8)
    g.fillStyle(0xffffff, 0.35).fillRect(bx - 9, y + 31, 9, 2)
  }
}

/** 每一段的布景：白描长廊、油灯龛、朱漆门、临摹阁、点睛台 */
const friezeProps: Prop[] = [
  ['hangScroll', 90, 1], ['scrollJar', 250, 1], ['inkFolk', 560, 1.15], ['hangScroll', 840, 1.1], ['inkFolk', 1080, 1.3, true], ['scrollJar', 1300, 1.15, true], ['hangScroll', 1440, 1], ['inkFolk', 1640, 1],
  ['lampNiche', 1800, 1], ['lampNiche', 1960, 1.1], ['lampNiche', 2240, 1.15], ['scrollJar', 2400, 0.95], ['lampNiche', 2560, 1.15], ['lampNiche', 2780, 1.1], ['lampNiche', 2960, 1],
  ['candleTall', 3130, 1], ['redGate', 3390, 1.1], ['candleTall', 3620, 1.05], ['redGate', 3830, 1.2], ['candleTall', 4040, 1.05, true], ['redGate', 4270, 1.1], ['candleTall', 4480, 1],
  ['pigmentRack', 4640, 1.05], ['draftLine', 4870, 1.05], ['paintTable', 5120, 1.1], ['draftLine', 5330, 1.15, true], ['pigmentRack', 5560, 1.15], ['paintTable', 5790, 1.05, true], ['draftLine', 6010, 1],
  ['candleTall', 6250, 1.15], ['paintTable', 6420, 1], ['candleTall', 6660, 1.3], ['candleTall', 7180, 1.3, true], ['pigmentRack', 7420, 1.05], ['candleTall', 7580, 1.15],
]

/** 第三关：一面越走颜色越全的画壁 */
export const mural: Scenery = {
  backdrop({ stage, sky, sheet, strip }) {
    const painting = new Mural(stage, sheet, strip, VIEW_W, VIEW_H)
    const lamps = sheet()
    return {
      draw({ cameraX, time }) {
        painting.draw(sky, cameraX)
        drawStrayLamps(lamps, cameraX, time, VIEW_W)
      },
    }
  },
  ground: drawCorridor,
  platform: drawScaffold,
  props(scene, layer, stage) {
    const { left, right } = stage.sections.at(-1)!
    const draft = scene.add.graphics()
    drawDraftDragon(draft, (left + right) / 2 - 400, -176)
    layer.add(draft)
    // 画壁前面是亮的，压暗反而脏，改成淡一点退到墙上去
    plant(scene, layer, friezeProps, 0xf2e6d6, 0.8)
  },
}
