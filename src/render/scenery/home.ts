import type Phaser from 'phaser'
import { cliffDragon } from '../dragon'
import type { G } from '../draw'
import { VIEW_H, VIEW_W, type Easel, type Frame, type Scenery } from './kit'
import { layMeadow, leftWall, SOIL } from './meadow'
import { canvasImage, cloudSea, crag, css, dice, dissolve, down, halo, ledge, pagoda, peak, peaks, pine, type C } from './paint'
import { shadowRow } from './rows'
import { orb, tile, TILE } from './vista'

/** 瀑布在远景层里的横向位置，以及那一层走得多快 */
const FALLS_X = 600
const FALLS_PACE = 0.36
/** 三挂水：横向位置、水口高度、宽 */
const falls: [x: number, top: number, wide: number][] = [[FALLS_X, 92, 118], [286, 186, 26], [928, 172, 30]]

function drawHomeSky(g: G, { time, lanterns }: Frame) {
  g.clear()
  g.fillGradientStyle(0x4c80c8, 0x4c80c8, 0xa4c0e8, 0xa4c0e8, 1).fillRect(-20, -20, VIEW_W + 40, 190)
  g.fillGradientStyle(0xa4c0e8, 0xa4c0e8, 0xffe2be, 0xffe2be, 1).fillRect(-20, 170, VIEW_W + 40, 170)
  g.fillStyle(0xffe2be, 1).fillRect(-20, 340, VIEW_W + 40, VIEW_H)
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

/** 天上的薄云，慢慢往右飘 */
function cirrus(c: C) {
  const roll = dice(21)
  for (let i = 0; i < 9; i++) {
    const [x, y, w] = [(i * TILE) / 9 + roll(0, 90), roll(30, 190), roll(90, 190)]
    for (let k = 0; k < 9; k++) {
      const [dx, dy, r] = [roll(-0.5, 0.5) * w, roll(-9, 9), roll(20, 52)]
      for (const shift of [-TILE, 0, TILE]) {
        c.save()
        c.translate(x + dx + shift, y + dy)
        c.scale(r * 1.9, r * 0.36)
        c.fillStyle = halo(c, 0, 0, 1, [0, css(0xffffff, 0.42)], [0.5, css(0xfff4ec, 0.2)], [1, css(0xffffff, 0)])
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
    }
  }
}

/** 往下淌的水：一道道长短不一的水线，上下接得上，滚动起来就是瀑布 */
function waterTile(c: C) {
  const roll = dice(33)
  c.fillStyle = css(0x9ccdec)
  c.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 88; i++) {
    const [x, y, w, h] = [roll(-4, 130), roll(0, 256), roll(1.6, 7), roll(50, 170)]
    const [color, alpha] = i % 4 === 0 ? [0x5f9fd0, 0.42] : [0xffffff, roll(0.3, 0.9)]
    for (const shift of [-256, 0, 256]) {
      c.fillStyle = down(c, y + shift, y + shift + h, [0, css(color, 0)], [0.3, css(color, alpha)], [1, css(color, 0)])
      c.beginPath()
      c.ellipse(x, y + shift + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      c.fill()
    }
  }
}

/** 瀑布两边的崖壁。水口处留空，水从后面露出来 */
function gorge(c: C, width: number) {
  const tone = { top: 0x9fb0a8, foot: 0x6f8894, lit: 0xfff0d2, shade: 0x35506a }
  const X = FALLS_X
  const at = (points: [number, number][]) => points.map(([x, y]) => ({ x: X + x, y }))
  crag(c, at([[-690, 470], [-660, 330], [-600, 262], [-540, 246], [-500, 204], [-440, 176], [-392, 196], [-352, 188], [-330, 186], [-326, 470]]), { ...tone, top: 0xa8bcc0, foot: 0x86a0ac }, 3)
  crag(c, at([[-302, 470], [-300, 182], [-262, 150], [-236, 158], [-190, 118], [-150, 108], [-112, 72], [-76, 80], [-58, 90], [-50, 140], [-56, 210], [-46, 300], [-58, 470]]), tone, 7)
  crag(c, at([[60, 470], [48, 310], [58, 220], [50, 150], [58, 88], [92, 74], [126, 84], [168, 116], [206, 122], [240, 160], [286, 166], [312, 172], [310, 470]]), tone, 12)
  crag(c, at([[346, 470], [342, 172], [384, 168], [430, 206], [492, 220], [540, 268], [610, 290], [680, 352], [740, 470]]), { ...tone, top: 0xa8bcc0, foot: 0x86a0ac }, 17)
  // 水帘中间探出来的两块石头，把水分开
  crag(c, at([[-26, 262], [-12, 240], [10, 236], [24, 254], [18, 284], [-14, 288]]), tone, 23)
  crag(c, at([[20, 176], [34, 162], [52, 166], [54, 192], [32, 198]]), tone, 29)
  const spots: [number, number, number][] = [
    [-596, 262, 90], [-500, 206, 84], [-420, 180, 96], [-356, 190, 60], [-268, 154, 78], [-196, 120, 86], [-104, 76, 92], [-226, 240, 70], [-120, 196, 66], [-90, 330, 70], [-420, 300, 80],
    [84, 78, 84], [170, 118, 88], [246, 160, 84], [300, 172, 40], [126, 232, 72], [214, 290, 78], [90, 350, 60], [380, 170, 80], [470, 214, 92], [566, 280, 96], [440, 320, 80], [0, 238, 40], [40, 164, 30],
  ]
  spots.forEach(([x, y, w], i) => ledge(c, X + x, y, w, i * 3 + 1))
  for (const [x, y, s, n] of [[-540, 248, 34, 2], [-452, 178, 40, 3], [-240, 152, 42, 4], [-150, 108, 36, 5], [-96, 72, 44, 6], [110, 78, 44, 7], [196, 118, 36, 8], [268, 162, 40, 9], [410, 184, 42, 10], [520, 244, 36, 11], [610, 288, 40, 12], [-206, 236, 28, 13], [140, 230, 28, 14]]) pine(c, X + x, y - 2, s, css(0x2f5a5a), css(0x8cc08a, 0.7), n)
  // 水从崖口翻下来的那道弯：上面映着天光，两头被石头夹住
  for (const [x, top, wide] of falls) {
    c.fillStyle = down(c, top - 9, top + 22, [0, css(0xffffff, 0.98)], [0.4, css(0xdff3ff, 0.9)], [1, css(0xc4e6fa, 0)])
    c.beginPath()
    c.moveTo(x - wide / 2 - 4, top + 20)
    c.quadraticCurveTo(x - wide * 0.46, top - 6, x - wide * 0.2, top - 7)
    c.quadraticCurveTo(x, top - 3, x + wide * 0.22, top - 8)
    c.quadraticCurveTo(x + wide * 0.47, top - 5, x + wide / 2 + 4, top + 20)
    c.closePath()
    c.fill()
    if (wide < 60) continue
    for (const [dx, r] of [[-0.5, 17], [-0.36, 9], [0.1, 8], [0.42, 12], [0.54, 18]]) {
      const [px, py] = [x + wide * dx, top + 1]
      crag(c, [{ x: px - r, y: py + 11 }, { x: px - r * 0.8, y: py - r * 0.4 }, { x: px - r * 0.1, y: py - r * 0.8 }, { x: px + r * 0.7, y: py - r * 0.44 }, { x: px + r, y: py + 11 }], tone, r)
    }
  }
  // 崖上一座观瀑的小亭
  pagoda(c, X + 158, 116, 46, 2, css(0x7a4a4c), css(0x3f5a80), css(0xffe6a4))
  dissolve(c, width, 372, 470)
}

/** 瀑布和它砸起来的水雾 */
function cascade(easel: Easel) {
  const { scene, shelf } = easel
  const { layer, width } = shelf(FALLS_PACE)
  canvasImage(scene, 'home-water', 128, 256, 1, waterTile).destroy()
  const sheets = falls.flatMap(([x, top, wide], i) => [0, 1].map((n) => {
    const sheet = scene.add.tileSprite(x - wide / 2, top, wide, VIEW_H - top, 'home-water').setOrigin(0).setTileScale(n ? 1.5 : 0.9, n ? 1.3 : 1)
    if (n) sheet.setAlpha(0.5).setBlendMode('SCREEN')
    layer.add(sheet)
    return { sheet, pace: (n ? 7.2 : 4.4) * (i ? 0.7 : 1) }
  }))
  layer.add(canvasImage(scene, 'home-gorge', width, 470, 1.6, (c) => gorge(c, width)))
  layer.add(canvasImage(scene, 'home-rainbow', 420, 260, 0.6, (c) => {
    const bands: [number, number][] = [[0xff9a9a, 0.9], [0xffd08a, 0.9], [0xfff6a0, 0.9], [0xa8f0b0, 0.9], [0x9cd0ff, 0.9], [0xc8a8ff, 0.8]]
    bands.forEach(([color, alpha], i) => {
      c.strokeStyle = css(color, alpha)
      c.lineWidth = 7
      c.beginPath()
      c.arc(210, 250, 200 - i * 6, Math.PI, 0)
      c.stroke()
    })
    c.globalCompositeOperation = 'destination-in'
    c.fillStyle = down(c, 40, 250, [0, css(0, 1)], [1, css(0, 0.1)])
    c.fillRect(0, 0, 420, 260)
  }).setPosition(FALLS_X - 60, 180).setAlpha(0.3))
  const puff = (key: string) => canvasImage(scene, key, 200, 200, 0.5, (c) => {
    c.fillStyle = halo(c, 100, 100, 100, [0, css(0xffffff, 0.9)], [0.4, css(0xf6fcff, 0.46)], [1, css(0xf0f8ff, 0)])
    c.fillRect(0, 0, 200, 200)
  }).setOrigin(0.5)
  const mist = falls.flatMap(([x, , wide], i) => Array.from({ length: i ? 3 : 11 }, (_, n) => {
    const image = puff('home-puff')
    layer.add(image)
    return { image, x: x + (n - (i ? 1 : 5)) * wide * (i ? 0.7 : 0.26), size: (i ? 0.5 : 1) * (0.7 + ((n * 0.37) % 0.5)), phase: n * 1.7 + i }
  }))
  return (time: number) => {
    for (const { sheet, pace } of sheets) sheet.tilePositionY = -time * pace
    for (const { image, x, size, phase } of mist) {
      const breath = Math.sin(time * 0.022 + phase)
      image.setPosition(x + Math.sin(time * 0.009 + phase) * 16, 410 - breath * 12).setScale((size * (1 + breath * 0.14)) / 0.5 * 0.62, (size * (0.7 + breath * 0.1)) / 0.5 * 0.62).setAlpha(0.6 + breath * 0.16)
    }
  }
}

/** 贴着镜头掠过的花枝和草叶，虚着焦 */
function closeUps({ scene, near }: Easel) {
  const { layer, width } = near(1.45)
  for (let i = 0; i * 520 < width; i++) {
    layer.add(canvasImage(scene, `home-grass-${i % 3}`, 380, 150, 0.5, (c) => {
      const roll = dice(140 + (i % 3))
      c.fillStyle = down(c, 0, 150, [0, css(0x3f7a56, 0.95)], [0.6, css(0x1f4440, 0.95)], [1, css(0x142c34, 0.95)])
      for (let k = 0; k < 20; k++) {
        const u = 40 + roll(0, 300)
        const [bend, tall] = [(u - 190) * 0.3 + roll(-22, 22), roll(44, 104) * (1 - Math.abs(u - 190) / 340)]
        c.beginPath()
        c.moveTo(u - 7, 152)
        c.quadraticCurveTo(u + bend * 0.2 - 4, 150 - tall * 0.7, u + bend, 150 - tall)
        c.quadraticCurveTo(u + bend * 0.2 + 8, 150 - tall * 0.5, u + 8, 152)
        c.fill()
      }
    }).setPosition(i * 520 + ((i * 173) % 140) - 100, 406 + ((i * 7) % 16)))
  }
  // 画面上沿探进来的桃花枝
  for (const x of [980, 1750, 2700]) {
    layer.add(canvasImage(scene, 'home-branch', 420, 150, 0.5, (c) => {
      const roll = dice(171)
      c.strokeStyle = css(0x4a2c40, 0.95)
      c.lineWidth = 9
      c.beginPath()
      c.moveTo(430, -10)
      c.bezierCurveTo(320, 10, 240, 60, 90, 54)
      c.moveTo(270, 40)
      c.quadraticCurveTo(210, 76, 180, 116)
      c.stroke()
      for (let k = 0; k < 30; k++) {
        const t = roll()
        const [bx, by] = k % 3 ? [430 - t * 350, -4 + Math.sin(t * 2.2) * 62] : [270 - t * 96, 42 + t * 78]
        const [px, py, r] = [bx + roll(-26, 26), by + roll(-18, 22), roll(9, 17)]
        c.fillStyle = css(k % 4 ? 0xe48aae : 0xf8c0d2, 0.95)
        for (let n = 0; n < 5; n++) {
          c.beginPath()
          c.arc(px + Math.cos(n * 1.257) * r * 0.56, py + Math.sin(n * 1.257) * r * 0.56, r * 0.5, 0, Math.PI * 2)
          c.fill()
        }
      }
    }).setPosition(x, -34))
  }
}

/** 主页听瀑崖：石柱峰、瀑布和崖顶的草坡 */
export const home: Scenery = {
  backdrop(easel) {
    const { scene, sky, shelf, slip } = easel
    orb(easel, shelf(0), 'home-sun', 40, 0xffe0a4, 0xfffbe8)(760, 168, 1)
    const wisps = shelf(0).layer
    for (const x of [0, TILE]) wisps.add(canvasImage(scene, 'home-cirrus', TILE, 240, 1, cirrus).setX(x))
    tile(easel, shelf(0.05), 'home-far', 1.5, (c) => {
      peaks(c, TILE, { seed: 23, count: 10, base: 400, height: [130, 270], width: [80, 160], top: 0x9db8dc, foot: 0xf0dcd2, lit: 0xfff2dc, shade: 0x7c9ccb, temple: 6 })
      dissolve(c, TILE, 250, 372)
    })
    tile(easel, shelf(0.08), 'home-sea-far', 1.5, (c) => {
      cloudSea(c, TILE, 326, 22, 35, 0xffffff, 0xffe6d8, 0xd8c8e0)
      dissolve(c, TILE, 352, 404)
    })
    tile(easel, shelf(0.15), 'home-mid', 1.5, (c) => {
      const range = { seed: 31, count: 7, base: 440, height: [150, 250] as [number, number], width: [96, 170] as [number, number], top: 0x6f9ec0, foot: 0xc4d4d8, lit: 0xfff4d4, shade: 0x40709a, pines: [4, 24] as [number, number] }
      peaks(c, TILE, range)
      // 墨龙盘着的那座：比别的都高
      peak(c, 1062, 296, 132, { ...range, pines: [6, 26] }, 77, false)
      dissolve(c, TILE, 312, 420)
    })
    const haze = tile(easel, shelf(0.23), 'home-sea-near', 1.5, (c) => {
      cloudSea(c, TILE, 384, 30, 41, 0xffffff, 0xf8e4e0, 0xc4c4de)
      dissolve(c, TILE, 412, 460)
    })
    const flow = cascade(easel)
    // 崖边雾里的桃林和竹子
    const grove = shelf(0.62)
    grove.layer.add(shadowRow(scene, 'home-row', grove.width, [
      ['bambooClump', 60, 0.6], ['peachTree', 230, 0.44], ['bambooClump', 390, 0.5, true], ['peachTree', 560, 0.52, true], ['peachTree', 760, 0.42], ['bambooClump', 900, 0.62], ['peachTree', 1080, 0.5],
      ['bambooClump', 1230, 0.5, true], ['peachTree', 1400, 0.46, true], ['peachTree', 1600, 0.54], ['bambooClump', 1760, 0.6], ['peachTree', 1920, 0.46], ['bambooClump', 2060, 0.52, true], ['peachTree', 2230, 0.52, true], ['bambooClump', 2380, 0.58], ['peachTree', 2530, 0.48],
    ], { top: 0x5f9290, foot: 0xa4c4bc, edge: 0xdcebcc }, 0).setPosition(0, 116).setAlpha(0.8))
    closeUps(easel)
    return {
      draw(frame) {
        drawHomeSky(sky, frame)
        wisps.x = -((frame.time * 0.12) % TILE)
        flow(frame.time)
      },
      // 走到哑钟和池子之间看得最清楚
      hangDragon: (target) => slip(target.add.container(0, 0, [cliffDragon(target).setPosition(1050, 178)]), haze, 0.15),
    }
  },
  ground: (g, { width }) => g.fillStyle(SOIL, 1).fillRect(-600, 98, width + 1200, 300),
  props(scene: Phaser.Scene, layer, { width }) {
    leftWall(scene, layer)
    layMeadow(scene, layer, width)
  },
}
