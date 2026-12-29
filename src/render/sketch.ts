import { attackPhase } from '../core/ai'
import { fallenMate, OUTLINE_FRAMES } from '../core/guards'
import { isFlat, type World } from '../core/world'
import { clamp01, lerp, type G, type V } from './draw'

/** 门神的白描，一笔一笔按落笔顺序排：头盔、脸、胡子、肩甲、袍子、护心镜、腰带、靴子、锏。脚底为原点 */
const strokes: V[][] = [
  [[-20, -94], [-20, -110], [-10, -118], [0, -120], [10, -118], [20, -110], [20, -94], [8, -100], [-8, -100], [-20, -94]],
  [[-20, -96], [-34, -112], [-17, -103]],
  [[20, -96], [34, -112], [17, -103]],
  [[-15, -96], [-17, -82], [-11, -70], [0, -66], [11, -70], [17, -82], [15, -96]],
  [[-11, -89], [-3, -87]],
  [[12, -89], [5, -87]],
  [[-16, -82], [-18, -66], [-12, -52], [0, -45], [12, -52], [18, -66], [16, -82]],
  [[-20, -74], [-33, -72], [-35, -62], [-28, -56], [-16, -62]],
  [[20, -74], [33, -72], [35, -62], [28, -56], [16, -62]],
  [[-31, -56], [-27, -36], [-35, -12], [-18, -6], [0, -4], [18, -6], [35, -12], [27, -36], [31, -56]],
  [[-28, -42], [-10, -37], [10, -37], [28, -42]],
  [[-28, -34], [-10, -29], [10, -29], [28, -34]],
  [[-9, -30], [-12, -10], [0, -3], [12, -10], [9, -30]],
  [[-20, -6], [-20, 0], [-4, 0], [-6, -5]],
  [[2, -5], [2, 0], [20, 0], [18, -6]],
  [[34, -40], [40, -62], [44, -104]],
].map((s) => s.map(([x, y]) => ({ x, y })))

const reach = (a: V, b: V) => Math.hypot(b.x - a.x, b.y - a.y)
const lengths = strokes.map((s) => s.slice(1).reduce((sum, q, i) => sum + reach(s[i], q), 0))
const total = lengths.reduce((a, b) => a + b, 0)

/** 按笔顺画到第 k 成，返回此刻笔尖落在哪 */
function trace(g: G, k: number, place: (q: V) => V, width: number, color: number, alpha: number): V | null {
  let left = total * k
  let tip: V | null = null
  g.lineStyle(width, color, alpha)
  for (const [n, s] of strokes.entries()) {
    if (left <= 0) return tip
    for (let i = 1; i < s.length && left > 0; i++) {
      const long = reach(s[i - 1], s[i])
      const t = Math.min(1, left / long)
      const [a, b] = [place(s[i - 1]), place({ x: lerp(s[i - 1].x, s[i].x, t), y: lerp(s[i - 1].y, s[i].y, t) })]
      g.lineBetween(a.x, a.y, b.x, b.y)
      tip = b
      left -= long
    }
    if (n === strokes.length - 1) return null
  }
  return tip
}

/** 倒下的门神：躺在地上的一圈白描，外面一圈倒计时。另一扇来补时，墙上一笔笔又把它描出来 */
export function drawOutlines(floor: G, wall: G, world: World, time: number) {
  for (const e of world.enemies) {
    if (!isFlat(e)) continue
    const left = clamp01(e.outline / OUTLINE_FRAMES)
    const hurry = left < 0.3 && time % 16 < 8
    const lying = ({ x, y }: V): V => ({ x: e.x + (y + 58) * e.facing, y: 6 + x * 0.16 })
    floor.fillStyle(0x17132a, 0.42).fillEllipse(e.x, 6, 150, 20)
    trace(floor, 1, lying, 4.4, 0x1c1728, 0.7)
    trace(floor, 1, lying, 1.8, 0xfbf0d6, hurry ? 0.55 : 0.95)

    // 倒计时从头顶那一点起，顺时针一点点收短
    const at = (a: number): V => ({ x: e.x + Math.sin(a) * 88, y: 6 - Math.cos(a) * 15 })
    const steps = Math.ceil(56 * left)
    for (const [width, color, alpha] of [[6, 0x1c1728, 0.55], [2.8, left < 0.3 ? 0xff8a5a : 0xffe1a0, 1]] as const) {
      floor.lineStyle(width, color, alpha)
      for (let i = 0; i < steps; i++) {
        const [a, b] = [at((i / 56) * Math.PI * 2), at((Math.min(i + 1, 56 * left) / 56) * Math.PI * 2)]
        floor.lineBetween(a.x, a.y, b.x, b.y)
      }
    }

    const painter = world.enemies.find((o) => o.act === 'repaint' && fallenMate(world, o) === e)
    const now = painter && attackPhase(painter)
    if (now?.phase !== 'windup') continue
    const standing = ({ x, y }: V): V => ({ x: e.x + x * e.facing, y })
    trace(wall, now.k, standing, 5.4, 0x1c1728, 0.75)
    const tip = trace(wall, now.k, standing, 2.6, 0xfbf0d6, 1)
    if (tip) wall.fillStyle(0xffe1a0, 0.5).fillCircle(tip.x, tip.y, 9).fillStyle(0xffffff, 1).fillCircle(tip.x, tip.y, 3.6)
  }
}
