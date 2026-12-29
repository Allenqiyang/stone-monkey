import type { Platform } from '../../core/stage'
import { clamp01, lerp, poly, type G, type V } from '../draw'
import { clouds, HORIZON, mixColor, plant, ridge, VIEW_H, VIEW_W, type Frame, type Prop, type Scenery, type Strip } from './kit'

/** 第二关的天色：雨暮、夜雨、雷雨，最后是蜃气染出的紫雾 */
const rainSkies: [number, number, number, number][] = [
  [0x1a2c48, 0x35556e, 0x7f9ea4, 0.08],
  [0x132240, 0x274860, 0x587f8e, 0.18],
  [0x0b142b, 0x1c3250, 0x40657c, 0.34],
  [0x0e1132, 0x2a2c5c, 0x5c5f90, 0.32],
  [0x140f38, 0x443274, 0xa880b4, 0.14],
]

function drawRainSky(g: G, veil: G, { progress, time, glare }: Frame) {
  const at = progress * (rainSkies.length - 1)
  const i = Math.min(rainSkies.length - 2, Math.floor(at))
  const [top, mid, low] = [0, 1, 2].map((k) => mixColor(rainSkies[i][k], rainSkies[i + 1][k], at - i))
  g.clear()
  g.fillGradientStyle(top, top, mid, mid, 1).fillRect(-20, -20, VIEW_W + 40, 220)
  g.fillGradientStyle(mid, mid, low, low, 1).fillRect(-20, 200, VIEW_W + 40, HORIZON - 180)
  // 走到尽头，蜃气里浮出一轮虚月
  const moon = clamp01((progress - 0.66) * 4)
  for (const [r, a] of [[104, 0.08], [78, 0.12], [54, 0.5]]) g.fillStyle(0xf0dcff, a * moon).fillCircle(690, 150, r)
  // 低压的雨云缓缓移动
  for (let n = 0; n < 11; n++) {
    const x = ((n * 137 + time * (0.1 + (n % 3) * 0.05)) % (VIEW_W + 300)) - 150
    g.fillStyle(n % 2 ? 0x0f1a30 : 0x22364f, 0.34 * (1 - moon * 0.5)).fillEllipse(x, 26 + ((n * 41) % 70), 260 + ((n * 53) % 120), 62)
  }
  if (glare > 0) g.fillStyle(0xdcecff, glare * 0.75).fillRect(-20, -20, VIEW_W + 40, VIEW_H)
  // 压暗远景，上缘渐隐，免得在天上留下一道横线
  const dark = lerp(rainSkies[i][3], rainSkies[i + 1][3], at - i) * (1 - glare)
  veil.clear()
  veil.fillGradientStyle(0x070b1e, 0x070b1e, 0x070b1e, 0x070b1e, 0, 0, dark, dark).fillRect(-20, 130, VIEW_W + 40, 200)
  veil.fillStyle(0x070b1e, dark).fillRect(-20, 330, VIEW_W + 40, VIEW_H)
}

/** 河灯顺水漂。越靠近老蜃越稀，都被它吞了 */
function drawLamps(g: G, { cameraX, progress, time }: Frame) {
  g.clear()
  const span = VIEW_W + 120
  for (let n = 0; n < 15; n++) {
    const left = 1 - clamp01((progress - 0.42 - (n % 5) * 0.07) * 7)
    if (left <= 0) continue
    const drift = n * 173.7 + time * (0.16 + (n % 4) * 0.05) - cameraX * 0.36
    const x = (((drift % span) + span) % span) - 60
    const y = 402 + ((n * 37) % 20) + Math.sin(time * 0.04 + n * 1.7) * 1.6
    const size = 3.4 + (y - 400) * 0.13
    g.fillStyle(0xffa050, 0.16 * left).fillCircle(x, y, size * 4.4)
    g.fillStyle(0xffb860, 0.34 * left).fillCircle(x, y, size * 2)
    g.fillStyle(0xffe6a8, left).fillEllipse(x, y, size * 2, size * 1.7)
    // 水里的倒影
    g.fillStyle(0xffb860, 0.3 * left).fillRect(x - size * 0.6, y + size, size * 1.2, 9 + Math.sin(time * 0.1 + n) * 3)
  }
}

/** 半沉在江里的旧镇：一排只露出屋顶的剪影，零星亮着窗 */
function town({ g, width }: Strip, color: number, base: number, scale: number, seed: number) {
  const step = 128 * scale
  for (let i = 0; i < width / step + 1; i++) {
    const roll = Math.abs(Math.sin(i * 12.9 + seed) * 43758.5) % 1
    const x = i * step + (roll - 0.5) * 50
    const w = (92 + roll * 54) * scale
    const floors = roll > 0.78 ? 3 : roll > 0.4 ? 2 : 1
    const lean = roll > 0.6 && floors === 1 ? 9 * scale : 0
    for (let n = 0; n < floors; n++) {
      const half = (w / 2) * (1 - n * 0.24)
      const y = base - n * 40 * scale
      g.fillStyle(color, 1).fillRect(x - half * 0.6, y - 30 * scale, half * 1.2, 34 * scale + (n === 0 ? 80 : 0))
      // 弧形的坡顶：从屋脊往下越来越缓，到檐角再翘起来。凹形要拆成左右几片画
      for (const side of [-1, 1]) {
        const tilt = lean * side
        const curve = [[0, -58], [0.34, -56], [0.62, -43], [0.95, -34], [1.36, -39]].map(([u, v]) => ({ x: x + side * half * u, y: y + v * scale + tilt * u }))
        for (let k = 0; k < curve.length - 1; k++) {
          const [a, b] = [curve[k], curve[k + 1]]
          const foot = (q: V, u: number) => ({ x: q.x, y: u > 1.2 ? q.y + 1 : y - 26 * scale + tilt * u })
          poly(g, [a, b, foot(b, k === 3 ? 1.36 : 0), foot(a, 0)], color)
        }
      }
      if (n === floors - 1) g.fillRect(x - half * 0.42, y - 61 * scale, half * 0.84, 4 * scale)
      if ((i + n) % 3 === 0) g.fillStyle(0xffc978, 0.55).fillRect(x - half * 0.3, y - 18 * scale, 7 * scale, 10 * scale)
    }
  }
}

/** 江面：几层深浅不一的水纹 */
function river({ g, width }: Strip) {
  g.fillStyle(0x16293f, 1).fillRect(-60, 396, width + 120, VIEW_H)
  for (let i = 0; i < width / 26; i++) {
    g.fillStyle(i % 3 ? 0x2c4b66 : 0x5f8ba0, 0.55).fillRect(i * 27 + ((i * 53) % 31), 400 + ((i * 17) % 38), 26 + ((i * 29) % 40), 1.6)
  }
}

/** 第二关的地面：架在江水上的木栈桥，淋着雨 */
function drawPier(g: G, width: number) {
  g.fillStyle(0x0e1d30, 1).fillRect(-200, 0, width + 400, 300)
  for (let i = 0; i < width / 22; i++) g.fillStyle(i % 3 ? 0x1d3850 : 0x3f6a82, 0.6).fillRect(i * 24 - 150 + ((i * 47) % 29), 52 + ((i * 31) % 74), 28 + ((i * 23) % 44), 1.8)
  // 桥桩与垂着的缆绳
  for (let x = -80; x < width + 200; x += 168) {
    g.fillStyle(0x1f1613, 1).fillRect(x - 2, 20, 22, 280)
    g.fillStyle(0x4a352b, 1).fillRect(x, 20, 16, 280)
    g.fillStyle(0x6e5242, 1).fillRect(x + 2, 20, 4, 280)
    g.lineStyle(3, 0x8a6f4c, 0.8)
    for (let k = 0; k < 8; k++) {
      const sag = (t: number) => 34 + Math.sin(t * Math.PI) * 20
      g.lineBetween(x + 16 + k * 19, sag(k / 8), x + 16 + (k + 1) * 19, sag((k + 1) / 8))
    }
  }
  g.fillStyle(0x1f1613, 1).fillRect(-200, 0, width + 400, 27)
  g.fillStyle(0x5f4839, 1).fillRect(-200, 0, width + 400, 22)
  g.fillStyle(0x7f6552, 1).fillRect(-200, 0, width + 400, 10)
  g.fillStyle(0xb6a08c, 1).fillRect(-200, 0, width + 400, 2.6)
  for (let x = -200; x < width + 200; x += 46) {
    const k = Math.abs((x * 37) % 23)
    g.fillStyle(0x2a1d18, 1).fillRect(x, 1, 2.4, 21)
    g.fillStyle(0x2a1d18, 0.8).fillRect(x + 7, 13, 3, 3).fillRect(x + 37, 13, 3, 3)
    // 积水映着天光
    if (k < 8) g.fillStyle(0xa8cede, 0.42).fillEllipse(x + 24, 4, 62 + k * 5, 5).fillStyle(0xe2f4fb, 0.5).fillEllipse(x + 16, 3.4, 22, 1.8)
    if (k > 17) {
      g.fillStyle(0x4f8f62, 0.95)
      for (let i = -2; i <= 2; i++) g.fillTriangle(x + i * 5 - 2.5, 3, x + i * 5 + 2.5, 3, x + i * 8, -7 - ((k + i * i * 3) % 9))
    }
  }
}

/** 第二关的平台：木桩撑起的船台，檐下挂着小灯 */
function drawJetty(g: G, { x, y, w }: Platform) {
  for (const px of [x + 14, x + w - 26]) {
    g.fillStyle(0x1f1613, 0.95).fillRect(px - 2, y + 16, 16, -y - 16)
    g.fillStyle(0x4a352b, 1).fillRect(px, y + 16, 12, -y - 16)
    g.fillStyle(0x6e5242, 1).fillRect(px + 1.5, y + 16, 3, -y - 16)
  }
  g.lineStyle(7, 0x1f1613, 0.95).lineBetween(x + 22, y + 24, x + w - 22, -16)
  g.lineStyle(4, 0x4a352b, 1).lineBetween(x + 22, y + 24, x + w - 22, -16)
  g.fillStyle(0x1f1613, 1).fillRect(x - 9, y - 2, w + 18, 23)
  g.fillStyle(0x6a4c3a, 1).fillRect(x - 7, y, w + 14, 18)
  g.fillStyle(0x967860, 1).fillRect(x - 7, y, w + 14, 7)
  g.fillStyle(0xcdb8a2, 1).fillRect(x - 7, y, w + 14, 2.4)
  g.fillStyle(0x2a1d18, 1)
  for (let i = 1; i < w / 34; i++) g.fillRect(x + i * 34, y + 2, 2, 16)
  for (const lx of [x + 34, x + w - 34]) {
    g.lineStyle(2, 0x1f1613, 1).lineBetween(lx, y + 20, lx, y + 30)
    g.fillStyle(0xffa050, 0.2).fillCircle(lx, y + 38, 22)
    g.fillStyle(0x1f1613, 1).fillEllipse(lx, y + 38, 19, 21)
    g.fillStyle(0xffb45c, 1).fillEllipse(lx, y + 38, 15, 17)
    g.fillStyle(0xfff0be, 1).fillEllipse(lx, y + 38, 7, 11)
  }
}

const ferryProps: Prop[] = [
  ['lanternPole', 60, 0.95], ['ferryGate', 330, 1.2], ['sunkRoof', 690, 1], ['lanternPole', 980, 1], ['sunkRoof', 1230, 1.25, true], ['lanternPole', 1500, 0.95, true],
  ['reedClump', 1650, 1.1], ['awningBoat', 1880, 1], ['reedClump', 2140, 1.3, true], ['awningBoat', 2320, 1.2, true], ['lanternPole', 2630, 1], ['reedClump', 2760, 1.2], ['reedClump', 2930, 0.9, true],
  ['mastWreck', 3170, 1], ['reedClump', 3420, 0.9], ['mastWreck', 3700, 1.35, true], ['awningBoat', 4120, 1.05], ['lanternPole', 4330, 1],
  ['lotusPatch', 4500, 1], ['waterPavilion', 4760, 1.15], ['lotusPatch', 5080, 1.35, true], ['waterPavilion', 5400, 1.25], ['lotusPatch', 5690, 1.1], ['reedClump', 5880, 1.1],
  ['ferryGate', 6090, 1.05], ['sunkRoof', 6420, 1.2], ['mastWreck', 6760, 1.1], ['waterPavilion', 7120, 1.35],
]

/** 第二关：雨夜里沉没的渡口 */
export const ferry: Scenery = {
  backdrop({ sky, sheet, strip }) {
    ridge(strip(0.05), 0x3a566e, 262, 58, 0.005, 0.7)
    clouds(strip(0.08), 344, 0.34, 5, 0x9fbcc8)
    town(strip(0.14), 0x2a425a, 356, 1, 3)
    clouds(strip(0.2), 392, 0.16, 9, 0x7f9fb0)
    town(strip(0.28), 0x1b2d42, 404, 1.35, 11)
    const veil = sheet()
    river(strip(0.36))
    // 江面上漂着的河灯
    const lamps = sheet()
    return {
      draw(frame) {
        drawRainSky(sky, veil, frame)
        drawLamps(lamps, frame)
      },
    }
  },
  ground: (g, { width }) => drawPier(g, width),
  platform: drawJetty,
  props: (scene, layer) => plant(scene, layer, ferryProps, 0x6f7f9c),
}
