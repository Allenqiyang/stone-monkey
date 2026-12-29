import { clamp01, lerp, type G, type V } from '../draw'
import { clouds, HORIZON, mixColor, plant, ridge, stonePlatform, VIEW_H, VIEW_W, type Frame, type Prop, type Scenery } from './kit'

/** 天色关键帧：天顶、中段、地平线，以及压在远山上的暗色浓度 */
const skies: [number, number, number, number][] = [
  [0x232a5c, 0x6d4f8e, 0xf59a6b, 0], // 黄昏
  [0x141b45, 0x3b3474, 0xa8567a, 0.2],
  [0x0b1030, 0x1f2558, 0x4a4384, 0.36], // 深夜
  [0x10183f, 0x2b3a78, 0x6f6aa8, 0.28],
  [0x24407c, 0x7a78b8, 0xffc59a, 0.04], // 黎明
]

const stars: V[] = Array.from({ length: 60 }, (_, i) => ({ x: (i * 197.3) % VIEW_W, y: (i * 71.7) % 260 }))

function drawSky(g: G, veil: G, { progress, time }: Frame) {
  const at = progress * (skies.length - 1)
  const i = Math.min(skies.length - 2, Math.floor(at))
  const t = at - i
  const [top, mid, low] = [0, 1, 2].map((k) => mixColor(skies[i][k], skies[i + 1][k], t))
  const dark = lerp(skies[i][3], skies[i + 1][3], t)
  g.clear()
  // 分两段渐变，避免冷暖两色直接混合出灰色
  g.fillGradientStyle(top, top, mid, mid, 1).fillRect(-20, -20, VIEW_W + 40, 200)
  g.fillGradientStyle(mid, mid, low, low, 1).fillRect(-20, 180, VIEW_W + 40, HORIZON - 160)
  if (dark > 0.05) {
    stars.forEach((s, n) => {
      g.fillStyle(0xfff6dc, dark * (1.6 + Math.sin(time * 0.04 + n * 1.9)) * 0.9).fillCircle(s.x, s.y, 0.8 + (n % 3) * 0.5)
    })
  }
  // 落日西沉，月亮升起，最后朝阳从另一侧出来
  const sun = (x: number, y: number, r: number, color: number, alpha: number) => {
    if (alpha <= 0) return
    g.fillStyle(color, 0.22 * alpha).fillCircle(x, y, r * 1.45)
    g.fillStyle(color, alpha).fillCircle(x, y, r)
  }
  sun(700, 190 + progress * 700, 54, 0xffe6b8, clamp01(1 - progress * 3))
  sun(lerp(860, 420, progress), 250 - Math.sin(clamp01(progress * 1.2) * Math.PI) * 150, 34, 0xf4f1ff, clamp01((progress - 0.18) * 5) * clamp01((0.92 - progress) * 6))
  sun(250, 400 - clamp01((progress - 0.78) * 4.5) * 190, 58, 0xffd9a0, clamp01((progress - 0.78) * 8))
  veil.clear().fillStyle(0x0a0d2a, dark).fillRect(-20, 200, VIEW_W + 40, VIEW_H)
}

/** 青石板路，练武场也用它 */
export function flagstones(g: G, width: number) {
  g.fillStyle(0x494450, 1).fillRect(-200, 0, width + 400, 300)
  g.fillStyle(0x8d8590, 1).fillRect(-200, 0, width + 400, 9)
  g.fillStyle(0xb9afb4, 1).fillRect(-200, 0, width + 400, 3)
  g.fillStyle(0x3b3742, 1)
  for (let i = 0; i < width / 38; i++) g.fillRect(i * 41 - 100, 50 + ((i * 37) % 60), 26, 3)
}

/** 每一段的布景。不参与碰撞，只负责氛围 */
const cloudProps: Prop[] = [
  ['stoneLamp', 90, 1], ['giantShroom', 330, 0.9], ['giantShroom', 560, 1.35], ['giantShroom', 1010, 1.1, true], ['giantShroom', 1240, 1.6], ['stoneLamp', 1410, 1],
  ['urnPile', 1660, 1], ['kiln', 1850, 1.25], ['urnPile', 2230, 1.3, true], ['kiln', 2580, 1.5, true], ['urnPile', 2720, 0.9], ['stoneLamp', 2900, 1],
  ['gnarlTree', 3080, 1.2], ['gnarlTree', 3480, 1.5, true], ['gnarlTree', 3900, 1.3], ['stoneLamp', 4070, 1], ['gnarlTree', 4280, 0.9, true],
  ['stele', 4460, 0.8], ['stele', 4640, 0.6, true], ['stele', 5060, 0.7], ['stele', 5300, 0.95, true], ['stoneLamp', 5480, 1], ['stoneLamp', 5680, 1],
  ['moonGate', 5800, 1.15], ['stoneLamp', 6010, 1.2], ['moonGate', 6380, 1.7], ['stoneLamp', 6750, 1.2, true],
]

/** 第一关：云海上的石道，天色从黄昏走到黎明 */
export const cloud: Scenery = {
  backdrop({ sky, sheet, strip }) {
    ridge(strip(0.05), 0x7b6a9e, 250, 66, 0.006, 1.3)
    clouds(strip(0.08), 338, 0.5, 5)
    ridge(strip(0.14), 0x5d5488, 320, 52, 0.009, 4.1)
    clouds(strip(0.22), 392, 0.7, 9)
    ridge(strip(0.36), 0x474270, 385, 26, 0.013, 2.2)
    const veil = sheet()
    return { draw: (frame) => drawSky(sky, veil, frame) }
  },
  ground(g, { width }) {
    flagstones(g, width)
    // 石板缝与路边苔草，每一段的草色不同
    const grass = [0x4fa88c, 0xb0703c, 0x8a5fc0, 0x6f9a45, 0xd8b45a]
    for (let x = -100; x < width; x += 74) {
      g.fillStyle(0x2f2b36, 0.9).fillRect(x + ((x * 13) % 22), 9, 2, 26)
      const section = Math.min(4, Math.max(0, Math.floor((x - 300) / 1360)))
      g.fillStyle(grass[section], 0.95)
      const k = Math.abs((x * 31) % 17)
      if (k > 11) continue
      for (let i = -2; i <= 2; i++) g.fillTriangle(x + i * 5 - 2.5, 3, x + i * 5 + 2.5, 3, x + i * 8, -7 - ((k + i * i * 3) % 9))
    }
  },
  platform: stonePlatform,
  props: (scene, layer) => plant(scene, layer, cloudProps, 0x77709c),
}
