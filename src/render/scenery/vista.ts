import type Phaser from 'phaser'
import { clamp01, lerp, type G, type V } from '../draw'
import { mixColor, VIEW_H, VIEW_W, type Easel, type Frame, type Shelf } from './kit'
import { canvasImage, cloudSea, css, dissolve, down, halo, peaks, type C } from './paint'

/** 天色关键帧：天顶、中段、地平线，星星有多亮，以及远山和云海染上的颜色 */
const skies: [top: number, mid: number, low: number, stars: number, tint: number][] = [
  [0x2a2f6b, 0x8a5b9c, 0xffb27c, 0, 0xffffff], // 黄昏
  [0x161d4b, 0x44397f, 0xc0668a, 0.2, 0xa79ad8],
  [0x0b1030, 0x1f2558, 0x4a4384, 0.36, 0x6f78b8], // 深夜
  [0x10183f, 0x2b3a78, 0x6f6aa8, 0.28, 0x8794d2],
  [0x2b4a8a, 0x8a84c4, 0xffcfa4, 0.04, 0xfff0e6], // 黎明
]

const stars: V[] = Array.from({ length: 60 }, (_, i) => ({ x: (i * 197.3) % VIEW_W, y: (i * 71.7) % 260 }))

function drawSky(g: G, { progress, time }: Frame) {
  const at = progress * (skies.length - 1)
  const i = Math.min(skies.length - 2, Math.floor(at))
  const t = at - i
  const [top, mid, low, , tint] = [0, 1, 2, 3, 4].map((k) => mixColor(skies[i][k], skies[i + 1][k], t))
  const dark = lerp(skies[i][3], skies[i + 1][3], t)
  g.clear()
  // 分两段渐变，避免冷暖两色直接混合出灰色
  g.fillGradientStyle(top, top, mid, mid, 1).fillRect(-20, -20, VIEW_W + 40, 180)
  g.fillGradientStyle(mid, mid, low, low, 1).fillRect(-20, 160, VIEW_W + 40, 170)
  g.fillStyle(low, 1).fillRect(-20, 330, VIEW_W + 40, VIEW_H)
  if (dark > 0.05) {
    stars.forEach((s, n) => {
      g.fillStyle(0xfff6dc, dark * (1.6 + Math.sin(time * 0.04 + n * 1.9)) * 0.9).fillCircle(s.x, s.y, 0.8 + (n % 3) * 0.5)
    })
  }
  return tint
}

/** 太阳和月亮：一圈往外淡开的光，中间是圆盘 */
export function orb({ scene }: Easel, { layer }: Shelf, key: string, r: number, color: number, core: number) {
  const size = r * 9
  const image = canvasImage(scene, key, size, size, 1.5, (c) => {
    const m = size / 2
    c.fillStyle = halo(c, m, m, m, [0, css(color, 0.75)], [0.24, css(color, 0.42)], [0.5, css(color, 0.13)], [1, css(color, 0)])
    c.fillRect(0, 0, size, size)
    c.fillStyle = down(c, m - r, m + r, [0, css(core)], [1, css(color)])
    c.beginPath()
    c.arc(m, m, r, 0, Math.PI * 2)
    c.fill()
  }).setOrigin(0.5)
  layer.add(image)
  return (x: number, y: number, alpha: number) => image.setPosition(x, y).setAlpha(alpha).setVisible(alpha > 0)
}

/** 晚霞：几缕横着的薄云，朝着太阳的一边亮 */
function streaks(c: C) {
  for (let i = 0; i < 15; i++) {
    const x = (i * 337) % TILE
    const y = 34 + ((i * 71) % 190)
    const w = 150 + ((i * 97) % 210)
    const h = 4 + ((i * 13) % 8)
    for (const shift of [-TILE, 0, TILE]) {
      c.save()
      c.translate(x + shift, y)
      c.scale(w, h)
      c.fillStyle = halo(c, 0.1, 0, 1, [0, css(0xffd9c0, 0.5)], [0.5, css(0xf0a6b4, 0.26)], [1, css(0xc98ac0, 0)])
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
  }
}

/** 贴图一张有多宽，左右接得上，往后重复着铺 */
export const TILE = 1400
export const TALL = 460

export function tile({ scene }: Easel, { layer, width }: Shelf, key: string, detail: number, draw: (c: C) => void) {
  for (let x = 0; x < width; x += TILE) layer.add(canvasImage(scene, key, TILE, TALL, detail, draw).setX(x))
  return layer
}

/** 夜渡云台的远景，练武场也用它：落日、晚霞、三重石峰，中间隔着云海 */
export function vista(easel: Easel) {
  const { sky, shelf } = easel
  const air = shelf(0)
  const sun = orb(easel, air, 'cloud-sun', 50, 0xffc48a, 0xfff6d8)
  const moon = orb(easel, air, 'cloud-moon', 32, 0xc9ccff, 0xffffff)
  const tinted = [
    tile(easel, shelf(0.02), 'cloud-streaks', 1, streaks),
    tile(easel, shelf(0.05), 'cloud-far', 1.5, (c) => {
      peaks(c, TILE, { seed: 3, count: 9, base: 400, height: [120, 262], width: [120, 230], top: 0xa183b8, foot: 0xe8a9a6, lit: 0xffd2ac, shade: 0x7a639f, temple: 5 })
      dissolve(c, TILE, 250, 372)
    }),
    tile(easel, shelf(0.08), 'cloud-sea-far', 1.5, (c) => {
      cloudSea(c, TILE, 326, 22, 5, 0xffe0c6, 0xdf9fb0, 0xa87bae)
      dissolve(c, TILE, 350, 404)
    }),
    tile(easel, shelf(0.15), 'cloud-mid', 1.5, (c) => {
      peaks(c, TILE, { seed: 8, count: 8, base: 440, height: [110, 236], width: [150, 270], top: 0x75619f, foot: 0xa9789f, lit: 0xf6b093, shade: 0x4a3f7c, pines: [3, 20], temple: 2 })
      dissolve(c, TILE, 312, 420)
    }),
    tile(easel, shelf(0.23), 'cloud-sea-near', 1.5, (c) => {
      cloudSea(c, TILE, 382, 30, 11, 0xf3bdb6, 0xb57ea6, 0x77609c)
      dissolve(c, TILE, 410, 460)
    }),
    tile(easel, shelf(0.36), 'cloud-near', 2, (c) => {
      peaks(c, TILE, { seed: 14, count: 10, base: 470, height: [56, 142], width: [170, 330], top: 0x55497f, foot: 0x3d3668, lit: 0xc98a94, shade: 0x2c2852, pines: [5, 30] })
    }),
  ]
  let last = -1
  return (frame: Frame) => {
    const { progress } = frame
    const tint = drawSky(sky, frame)
    // 落日西沉，月亮升起，最后朝阳从另一侧出来
    const dawn = clamp01((progress - 0.78) * 8)
    if (dawn > 0) sun(250, 400 - clamp01((progress - 0.78) * 4.5) * 190, dawn)
    else sun(690, 196 + progress * 700, clamp01(1 - progress * 3))
    moon(lerp(860, 420, progress), 250 - Math.sin(clamp01(progress * 1.2) * Math.PI) * 150, clamp01((progress - 0.18) * 5) * clamp01((0.92 - progress) * 6))
    if (tint === last) return
    last = tint
    for (const layer of tinted) for (const image of layer.list as Phaser.GameObjects.Image[]) image.setTint(tint)
  }
}
