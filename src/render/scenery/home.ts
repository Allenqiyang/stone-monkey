import { cliffDragon } from '../dragon'
import { poly, type G } from '../draw'
import { clouds, HORIZON, mixColor, stonePlatform, VIEW_H, VIEW_W, type Frame, type Scenery, type Strip } from './kit'

/** 瀑布在远景层里的横向位置 */
const FALLS_X = 600

/** 石柱一样拔地而起的远峰，顶上长着松 */
function peaks({ g, width }: Strip, color: number, base: number, scale: number, seed: number) {
  for (let i = 0; i < width / (112 * scale) + 1; i++) {
    const roll = Math.abs(Math.sin(i * 12.9 + seed) * 43758.5) % 1
    const x = i * 112 * scale + (roll - 0.5) * 60
    const w = (44 + roll * 34) * scale
    const top = base - (96 + ((roll * 7.3) % 1) * 150) * scale
    poly(g, [
      { x: x - w * 1.15, y: VIEW_H }, { x: x - w * 0.86, y: base - 40 * scale }, { x: x - w * 0.7, y: top + 44 * scale }, { x: x - w * 0.36, y: top + 9 * scale }, { x, y: top },
      { x: x + w * 0.42, y: top + 14 * scale }, { x: x + w * 0.66, y: top + 56 * scale }, { x: x + w * 0.9, y: base - 30 * scale }, { x: x + w * 1.2, y: VIEW_H },
    ], color)
    const pine = mixColor(color, 0x3f7a5c, 0.5)
    for (let n = 0; n < 5; n++) g.fillStyle(pine, 1).fillEllipse(x + (n - 2) * w * 0.24, top + 6 * scale + Math.abs(n - 2) * 7 * scale, w * 0.44, 11 * scale)
    // 受光的一侧
    g.fillStyle(0xffe6cc, 0.2).fillTriangle(x + w * 0.1, top + 20 * scale, x + w * 0.6, top + 60 * scale, x + w * 0.5, base)
  }
}

/** 瀑布所在的崖壁，中间留出水口 */
function gorge({ g }: Strip) {
  const wall = (points: [number, number][], color: number) => poly(g, points.map(([x, y]) => ({ x: x + FALLS_X, y })), color)
  wall([[-330, VIEW_H], [-318, 300], [-250, 196], [-168, 150], [-96, 98], [-56, 92], [-50, VIEW_H]], 0x5d7480)
  wall([[56, VIEW_H], [60, 86], [118, 104], [176, 168], [262, 214], [330, 318], [350, VIEW_H]], 0x5d7480)
  wall([[-60, VIEW_H], [-62, 104], [62, 100], [60, VIEW_H]], 0x40545f)
  wall([[-250, 330], [-236, 232], [-170, 188], [-120, 220], [-92, 330]], 0x6f8892)
  wall([[96, 340], [104, 190], [150, 200], [214, 250], [240, 340]], 0x6f8892)
  for (const [x, y, w] of [[-250, 200, 96], [-168, 152, 120], [-88, 96, 88], [92, 94, 90], [178, 168, 110], [268, 218, 100], [-200, 236, 60], [150, 206, 64]]) {
    g.fillStyle(0x4e8a5e, 1).fillEllipse(x + FALLS_X, y, w, 22)
    g.fillStyle(0x86bf6a, 1).fillEllipse(x + FALLS_X - 5, y - 4, w * 0.76, 11)
  }
}

function drawFalls(g: G, { cameraX, time }: Frame) {
  g.clear()
  const x = FALLS_X - cameraX * 0.36
  if (x < -260 || x > VIEW_W + 260) return
  g.fillStyle(0xbfe4f2, 0.95).fillRect(x - 46, 96, 92, VIEW_H - 96)
  g.fillStyle(0xeefaff, 0.9).fillEllipse(x, 97, 96, 16)
  // 每道水线各有快慢，看着才像在往下砸
  for (let i = 0; i < 26; i++) {
    const speed = 5 + (i % 5) * 1.3
    const y = 96 + ((i * 71.3 + time * speed) % 340)
    const lx = x - 42 + ((i * 37) % 84)
    g.fillStyle(i % 3 ? 0xffffff : 0x86bcd6, i % 3 ? 0.75 : 0.6).fillRect(lx, y, 2.4 + (i % 3), 34 + (i % 4) * 14)
  }
  for (let i = 0; i < 9; i++) {
    const puff = Math.sin(time * 0.05 + i * 1.9)
    g.fillStyle(0xf4fcff, 0.36).fillEllipse(x + (i - 4) * 24 + puff * 7, 410 - Math.abs(puff) * 9, 72 + puff * 14, 32)
  }
}

function drawHomeSky(g: G, { time, lanterns }: Frame) {
  g.clear()
  g.fillGradientStyle(0x5f86c6, 0x5f86c6, 0xb9b6da, 0xb9b6da, 1).fillRect(-20, -20, VIEW_W + 40, 210)
  g.fillGradientStyle(0xb9b6da, 0xb9b6da, 0xffdcae, 0xffdcae, 1).fillRect(-20, 190, VIEW_W + 40, HORIZON - 170)
  for (const [r, a] of [[118, 0.16], [84, 0.24], [54, 0.95]]) g.fillStyle(0xfff0cc, a).fillCircle(742, 176, r)
  // 高处几缕薄云
  for (let n = 0; n < 7; n++) {
    const x = ((n * 191 + time * (0.09 + (n % 3) * 0.04)) % (VIEW_W + 340)) - 170
    g.fillStyle(0xfff1e4, 0.3).fillEllipse(x, 58 + ((n * 47) % 110), 210 + ((n * 61) % 110), 15).fillEllipse(x + 46, 50 + ((n * 47) % 110), 110, 12)
  }
  // 一行归鸟
  const flock = ((time * 0.45) % (VIEW_W + 500)) - 200
  g.lineStyle(2, 0x4a5a86, 0.75)
  for (let n = 0; n < 5; n++) {
    const [bx, by] = [flock - Math.abs(n - 2) * 25, 118 + (n - 2) * 13]
    const flap = Math.sin(time * 0.16 + n) * 4
    g.lineBetween(bx - 8, by - flap, bx, by).lineBetween(bx, by, bx + 8, by - flap)
  }
  if (!lanterns) return
  for (let n = 0; n < 16; n++) {
    const t = (time * (0.16 + (n % 4) * 0.04) + n * 57) % 380
    const [x, y] = [((n * 173 + Math.sin(time * 0.01 + n) * 26) % VIEW_W + VIEW_W) % VIEW_W, 380 - t]
    const fade = Math.min(1, t / 60, (380 - t) / 80)
    const size = 4.6 + (n % 3) * 1.5
    g.fillStyle(0xffa050, 0.2 * fade).fillCircle(x, y, size * 3)
    g.fillStyle(0xff9a4a, fade).fillRect(x - size * 0.8, y - size, size * 1.6, size * 2)
    g.fillStyle(0xffedb0, fade).fillRect(x - size * 0.4, y, size * 0.8, size)
  }
}

/** 主页的地面：崖顶草坡，踩出一条石板小径 */
function drawMeadow(g: G, width: number) {
  g.fillStyle(0x4b3f45, 1).fillRect(-200, 0, width + 400, 300)
  for (let i = 0; i < width / 30; i++) {
    const [x, y, w] = [i * 33 - 120 + ((i * 47) % 23), 34 + ((i * 53) % 92), 20 + ((i * 31) % 34)]
    g.fillStyle(0x352c36, 1).fillEllipse(x + 1, y + 2, w, w * 0.46)
    g.fillStyle(i % 4 ? 0x635560 : 0x7a6a70, 1).fillEllipse(x, y, w, w * 0.42)
  }
  g.fillStyle(0x2f4f38, 1).fillRect(-200, 0, width + 400, 17)
  g.fillStyle(0x5c9a4e, 1).fillRect(-200, 0, width + 400, 12)
  g.fillStyle(0xa9d46c, 1).fillRect(-200, 0, width + 400, 3.4)
  for (let x = -200; x < width + 200; x += 13) {
    const k = Math.abs((x * 37) % 29)
    g.fillStyle(0x5c9a4e, 1).fillTriangle(x, 10, x + 13, 10, x + 6, 18 + (k % 9))
    if (k > 12) continue
    g.fillStyle(k % 2 ? 0x74b058 : 0x8fc862, 1)
    for (let i = -2; i <= 2; i++) g.fillTriangle(x + i * 4 - 2.2, 3, x + i * 4 + 2.2, 3, x + i * 7, -5 - ((k + i * i * 3) % 9))
    if (k > 3) continue
    g.fillStyle(k % 2 ? 0xffd76a : 0xffc2d6, 1).fillCircle(x + 5, -11, 3)
    g.fillStyle(0xffffff, 1).fillCircle(x + 5, -11, 1.2)
  }
  for (let x = 640; x < width - 40; x += 74) {
    g.fillStyle(0x3c4a3c, 0.8).fillEllipse(x + ((x * 7) % 15), 6.6, 58, 9)
    g.fillStyle(0xc9c1b2, 1).fillEllipse(x + ((x * 7) % 15), 5, 56, 8)
    g.fillStyle(0xe9e2d2, 0.8).fillEllipse(x - 6 + ((x * 7) % 15), 4, 32, 3)
  }
  // 左边是崖壁，走到头就过不去了
  poly(g, [{ x: -200, y: 6 }, { x: -200, y: -400 }, { x: -60, y: -400 }, { x: -34, y: -300 }, { x: 8, y: -214 }, { x: -6, y: -130 }, { x: 34, y: -62 }, { x: 46, y: 6 }], 0x2b2632)
  poly(g, [{ x: -200, y: 6 }, { x: -200, y: -400 }, { x: -68, y: -400 }, { x: -44, y: -300 }, { x: -4, y: -214 }, { x: -18, y: -130 }, { x: 20, y: -62 }, { x: 32, y: 6 }], 0x75707a)
  poly(g, [{ x: -200, y: 6 }, { x: -200, y: -400 }, { x: -110, y: -400 }, { x: -88, y: -300 }, { x: -52, y: -210 }, { x: -66, y: -130 }, { x: -30, y: -60 }, { x: -22, y: 6 }], 0x5b5662)
  for (const [x, y, w] of [[-52, -300, 70], [-10, -214, 74], [-22, -130, 60], [20, -62, 58]]) {
    g.fillStyle(0x4e8a4a, 1).fillEllipse(x - 14, y, w, 16)
    g.fillStyle(0x9acb62, 1).fillEllipse(x - 16, y - 3, w * 0.74, 7)
  }
}

/** 主页听瀑崖：石柱峰、瀑布和崖顶的草坡 */
export const home: Scenery = {
  backdrop({ sky, sheet, strip, slip }) {
    peaks(strip(0.05), 0x9fb2d6, 300, 0.8, 3)
    clouds(strip(0.08), 330, 0.7, 5, 0xffe2d0)
    peaks(strip(0.15), 0x7d97b8, 372, 1.05, 8)
    // 石柱峰前面的那层云，墨龙就盘在它后面
    const haze = strip(0.22)
    clouds(haze, 386, 0.75, 9, 0xffdccb)
    gorge(strip(0.36))
    const falls = sheet()
    return {
      draw(frame) {
        drawHomeSky(sky, frame)
        drawFalls(falls, frame)
      },
      // 走到哑钟和池子之间看得最清楚。第十座峰最高，也最宽
      hangDragon: (scene) => slip(scene.add.container(0, 0, [cliffDragon(scene).setPosition(1050, 178)]), haze.g, 0.15),
    }
  },
  ground: (g, { width }) => drawMeadow(g, width),
  platform: stonePlatform,
}
