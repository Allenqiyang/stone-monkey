import { clamp01, lerp, type G } from '../draw'
import { mixColor } from './kit'

/** 会跟着风飘的布。wind 是此刻的风，负的往左、正的往右，1 是阵风最大的时候 */
export type Dye = [lit: number, mid: number, dark: number]

export const dyes = {
  red: [0xffb49c, 0xf07860, 0xc04c48], blue: [0xc0e8ff, 0x68b4e8, 0x3c80bc], yellow: [0xfff0a8, 0xf8cc58, 0xcc9438], green: [0xd4f4bc, 0x88cc88, 0x4c9870],
  white: [0xffffff, 0xf0f0e8, 0xc4ccd0], raw: [0xfffcf0, 0xf4ead0, 0xccbc98], rose: [0xffe4e4, 0xf8b8bc, 0xcc8090], faded: [0xfff0d4, 0xe8c49c, 0xb4886c], dusk: [0xf0e4f4, 0xc8b0d4, 0x9078a4],
} satisfies Record<string, Dye>

/** 布上的一点：在哪，什么颜色 */
type Knot = [x: number, y: number, color: number]
/** 四个角各有各的颜色，中间自己晕开，褶子才是软的 */
function patch(g: G, a: Knot, b: Knot, c: Knot, d: Knot, alpha: number) {
  g.fillGradientStyle(a[2], b[2], c[2], c[2], alpha).fillTriangle(a[0], a[1], b[0], b[1], c[0], c[1])
  g.fillGradientStyle(a[2], c[2], d[2], d[2], alpha).fillTriangle(a[0], a[1], c[0], c[1], d[0], d[1])
}
const tone = ([lit, mid, dark]: Dye, fold: number) => (fold > 0 ? mixColor(mid, lit, fold * 0.9) : mixColor(mid, dark, -fold * 0.5))

/** 从上沿垂下来的一幅布：越往下摆得越远，褶子一道亮一道暗地往下风那边跑 */
export function drape(g: G, x: number, y: number, w: number, h: number, dye: Dye, time: number, wind: number, seed: number, alpha = 1) {
  const [cols, rows] = [8, 6]
  const lift = Math.min(0.62, Math.abs(wind) * 0.62)
  const at = (u: number, v: number): Knot => {
    const wave = Math.sin(time * (0.05 + Math.abs(wind) * 0.09) - v * 3.4 + u * 1.8 * Math.sign(wind || 1) + seed)
    return [x + w * u + Math.sin(lift) * h * v * Math.sign(wind || 1) + wave * v * (3 + Math.abs(wind) * 9), y + h * v * Math.cos(lift * v) + wave * v * Math.abs(wind) * 5, tone(dye, Math.sin(u * 11 + v * 1.6 - time * (0.03 + Math.abs(wind) * 0.08) * Math.sign(wind || 1) + seed))]
  }
  const net = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => at(i / cols, j / rows)))
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) patch(g, net[j][i], net[j][i + 1], net[j + 1][i + 1], net[j + 1][i], alpha)
  // 两边和下沿收一道细边，浅色的布在天上才看得出形状
  g.lineStyle(1.3, mixColor(dye[2], 0x3a5068, 0.5), 0.75 * alpha)
  const seam = (p: Knot, q: Knot) => g.lineBetween(p[0], p[1], q[0], q[1])
  for (let j = 0; j < rows; j++) for (const i of [0, cols]) seam(net[j][i], net[j + 1][i])
  for (let i = 0; i < cols; i++) seam(net[rows][i], net[rows][i + 1])
}

/** 拴在竿上的一面长幡：没风时垂着，风越大越平，往下风那边飘。tail 是末端收成几成宽 */
export function streamer(g: G, x: number, y: number, long: number, tall: number, dye: Dye, time: number, wind: number, seed: number, tail = 0.5, alpha = 1) {
  const power = clamp01(Math.abs(wind))
  const side = Math.sign(wind || 1)
  const steps = 11
  let [px, py] = [x, y]
  let last: [Knot, Knot] | null = null
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    // 离竖直往下的夹角：没风时几乎垂着，满风时横过来
    const swing = lerp(0.24, 1.5, power ** 0.7) + Math.sin(time * (0.07 + power * 0.13) - i * 0.86 + seed) * (0.14 + power * 0.26) * (0.3 + t)
    const wide = tall * lerp(1, tail, t)
    const [nx, ny] = [Math.cos(swing) * side, -Math.sin(swing)]
    const color = tone(dye, Math.sin(time * (0.07 + power * 0.13) - i * 0.86 + seed + 0.7))
    const edge: [Knot, Knot] = [[px - nx * wide * 0.5, py - ny * wide * 0.5, color], [px + nx * wide * 0.5, py + ny * wide * 0.5, color]]
    if (last) {
      patch(g, last[0], last[1], edge[1], edge[0], alpha)
      g.lineStyle(1.2, mixColor(dye[2], 0x3a5068, 0.5), 0.7 * alpha)
      for (const k of [0, 1] as const) g.lineBetween(last[k][0], last[k][1], edge[k][0], edge[k][1])
    }
    last = edge
    px += Math.sin(swing) * side * (long / steps)
    py += Math.cos(swing) * (long / steps)
  }
  if (last) g.lineBetween(last[0][0], last[0][1], last[1][0], last[1][1])
}
