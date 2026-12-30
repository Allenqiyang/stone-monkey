import type Phaser from 'phaser'
import type { StageDef } from '../../core/stage'
import { makePart } from '../art'
import { clamp01, lerp, type G } from '../draw'
import { drift, groundMist, silhouettes, ZOOM, type Act } from './acts'
import { FerryLife, RiverLamps } from './ferry-life'
import { mixColor, plant, VIEW_H, VIEW_W, type Easel, type Frame, type Prop, type Scenery } from './kit'
import { flood, town, type Town, type TownTone } from './oldtown'
import { canvasImage, cloudSea, css, dice, dissolve, down, halo, hash, peaks, type C } from './paint'
import { deck, hangs, layQuay, MURK, type Footing } from './quay'
import { orb, TALL, tile, TILE } from './vista'

interface FerryAct extends Act {
  footing: Footing
  /** 布景染的颜色。灯火单独列，不压 */
  tint: number
  props: Prop[]
  lamps: Prop[]
  /** 贴着镜头掠过的剪影 */
  close: 'willow' | 'reed' | 'wreckage' | 'lotus' | 'coral'
}

const acts: FerryAct[] = [
  {
    id: 'alley', from: -400, to: 1600, footing: 'quay', tint: 0xc4cce4,
    props: [
      ['alleyHouse', -120, 1], ['willowRain', 108, 0.94], ['ferryGate', 372, 1], ['alleyHouse', 736, 1], ['alleyShop', 1030, 1], ['alleyHouse', 1396, 0.98, true], ['willowRain', 1572, 1, true],
      ['wharfGoods', 588, 0.86, true], ['umbrellaStall', 1206, 0.94], ['wharfGoods', 1290, 0.7, true],
    ],
    lamps: [['lanternPole', 214, 0.96], ['lanternPole', 1478, 1]],
    far: {
      list: [
        ['alleyShop', 60, 0.5], ['alleyHouse', 220, 0.52], ['willowRain', 350, 0.5], ['alleyHouse', 640, 0.5, true], ['alleyShop', 780, 0.54], ['willowRain', 900, 0.46, true],
        ['alleyHouse', 1030, 0.5], ['ferryGate', 1190, 0.46], ['alleyShop', 1330, 0.5, true], ['willowRain', 1450, 0.52], ['alleyHouse', 1570, 0.5],
      ],
      top: 0x47587e, foot: 0x9a92a6, edge: 0xf0c4ac,
    },
    mist: 0xccb4bc,
    motes: [{ kind: 'fall', colors: [0x9cd0ac, 0x6cb0a0], count: 26 }],
    close: 'willow',
  },
  {
    id: 'bay', from: 1600, to: 2960, footing: 'pier', tint: 0xb0c4da,
    // 高的在后，矮的在前。水车的轮子会转，另外摆
    props: [
      ['stiltHouse', 1838, 1], ['awningBoat', 2066, 0.98], ['liftNet', 2274, 1], ['awningBoat', 2486, 1, true], ['wheelFrame', 2776, 1.04],
      ['reedClump', 1958, 0.8, true], ['reedClump', 2170, 0.9], ['reedClump', 2402, 0.74, true], ['reedClump', 2690, 0.8, true], ['reedClump', 2876, 0.96], ['reedClump', 2934, 0.8, true],
    ],
    lamps: [['lampRack', 1688, 0.88], ['lampRack', 2624, 0.92]],
    far: {
      list: [
        ['stiltHouse', 120, 0.5], ['reedClump', 230, 0.62], ['liftNet', 340, 0.52, true], ['awningBoat', 480, 0.5], ['stiltHouse', 610, 0.54, true], ['reedClump', 700, 0.66, true], ['awningBoat', 800, 0.52, true], ['liftNet', 930, 0.5], ['reedClump', 1040, 0.6], ['stiltHouse', 1130, 0.5],
      ],
      top: 0x22466a, foot: 0x5c94a4, edge: 0x9cdcd8,
    },
    mist: 0x7cb8c0,
    motes: [{ kind: 'float', colors: [0xffe0a0, 0xc8ffd0, 0xffd08c], count: 34 }],
    close: 'reed',
  },
  {
    id: 'wreck', from: 2960, to: 4400, footing: 'shoal', tint: 0xb8c0d8,
    props: [
      ['wreckStern', 3190, 1.04], ['mastWreck', 3474, 1], ['wreckRibs', 3778, 1.08], ['wreckBow', 4116, 1.08], ['tideRock', 4352, 1],
      ['tideRock', 3010, 0.86, true], ['wreckFlag', 3338, 0.92], ['tideRock', 3622, 0.72], ['cargoHeap', 3370, 0.94], ['cargoHeap', 3946, 0.86, true],
    ],
    lamps: [],
    far: {
      list: [
        ['mastWreck', 110, 0.52], ['tideRock', 240, 0.62], ['wreckBow', 390, 0.5], ['wreckRibs', 560, 0.52], ['tideRock', 690, 0.5, true], ['mastWreck', 800, 0.56, true], ['wreckStern', 950, 0.5, true], ['tideRock', 1070, 0.6], ['wreckRibs', 1190, 0.46],
      ],
      top: 0x2a3e58, foot: 0x6c8896, edge: 0xb4d0d0,
    },
    mist: 0x86a0ac,
    motes: [{ kind: 'rise', colors: [0x7fe8cc, 0xa8f0e0, 0x6cc4dc], count: 26 }],
    close: 'wreckage',
  },
  {
    id: 'lotus', from: 4400, to: 5900, footing: 'gallery', tint: 0xc0c6ec,
    props: [
      ['willowRain', 4456, 0.98], ['waterPavilion', 4690, 0.98], ['moonBridge', 5142, 1.02], ['gardenWall', 5628, 1.04, true], ['willowRain', 5846, 1, true],
      ['scholarRock', 5466, 0.94],
      ['lotusPatch', 4942, 0.98], ['lotusPatch', 5334, 0.9, true], ['lotusBuds', 4868, 0.86], ['lotusBuds', 5042, 0.9, true], ['lotusBuds', 5252, 0.96], ['lotusBuds', 5398, 0.8, true], ['lotusBuds', 5552, 0.94],
    ],
    lamps: [['palaceLamp', 4524, 0.98], ['palaceLamp', 5150, 0.94], ['palaceLamp', 5760, 1]],
    far: {
      list: [
        ['waterPavilion', 120, 0.46], ['willowRain', 260, 0.5], ['moonBridge', 420, 0.52], ['lotusPatch', 560, 0.56], ['willowRain', 690, 0.46, true], ['waterPavilion', 830, 0.5], ['gardenWall', 990, 0.5], ['willowRain', 1110, 0.52], ['moonBridge', 1240, 0.48],
      ],
      top: 0x36408a, foot: 0x8088c4, edge: 0xc4ccff,
    },
    mist: 0xa0a4dc,
    motes: [{ kind: 'float', colors: [0xd8e8ff, 0xffe8b0, 0xc4f4e8], count: 34 }, { kind: 'fall', colors: [0xf4f8ff, 0xd0dcfa], count: 14 }],
    close: 'lotus',
  },
  {
    id: 'mirage', from: 5900, to: 7900, footing: 'jade', tint: 0xe6d8f0,
    props: [
      ...[6130, 6350, 6570, 6790, 7010, 7230].map((x): Prop => ['jadeRail', x, 0.99]),
      ['iceCoral', 6010, 0.92], ['mirageBanner', 6110, 0.98], ['iceCoral', 6330, 0.8, true], ['waveStone', 6480, 0.72], ['waveStone', 6860, 0.78, true], ['iceCoral', 7000, 0.86], ['mirageBanner', 7110, 1.02], ['iceCoral', 7330, 1, true],
    ],
    lamps: [['mirageLamp', 5946, 1], ['mirageLamp', 6240, 0.98], ['mirageLamp', 7180, 0.98]],
    far: { list: [], top: 0x8c6cb4, foot: 0xe0b0d4, edge: 0xffe4dc },
    mist: 0xf0c4e4,
    motes: [{ kind: 'bubble', colors: [0xffe0f4, 0xc8f4ff, 0xfff0c8], count: 30 }, { kind: 'float', colors: [0xffffff, 0xffe4b8], count: 18 }],
    close: 'coral',
  },
]
const actAt = (x: number) => acts.find((act) => x < act.to) ?? acts[acts.length - 1]

/** 天色：天顶到水面四道，远处的镇子、雨云各染什么颜色，云有多厚，灯火有多亮 */
interface Weather { sky: [number, number, number, number]; land: number; cloud: number; cover: number; lamps: number }
const weathers: Weather[] = [
  { sky: [0x24345e, 0x4a628c, 0xa08ca8, 0xffc89c], land: 0xf2dcd8, cloud: 0xffe6e0, cover: 0.94, lamps: 0.8 }, // 雨暮
  { sky: [0x0f2046, 0x1e4470, 0x44849a, 0xa4d0c4], land: 0x8cbccc, cloud: 0x8cb4d0, cover: 0.9, lamps: 1 }, // 夜雨
  { sky: [0x0b142e, 0x1c304e, 0x43657a, 0x9ab8b0], land: 0x809eac, cloud: 0x7c94ac, cover: 1, lamps: 0.6 }, // 雷雨
  { sky: [0x101850, 0x2c3c86, 0x6470b8, 0xb8b8e8], land: 0x98a4e4, cloud: 0x98a0e0, cover: 0.6, lamps: 0.95 }, // 雨歇
  { sky: [0x24165e, 0x684098, 0xc87cbc, 0xffd0c0], land: 0xf0bce4, cloud: 0xeab4ec, cover: 0.5, lamps: 1 }, // 蜃气
]

function weatherAt(progress: number): Weather {
  const at = progress * (weathers.length - 1)
  const i = Math.min(weathers.length - 2, Math.floor(at))
  const [a, b, t] = [weathers[i], weathers[i + 1], at - i]
  const mix = (k: number) => mixColor(a.sky[k], b.sky[k], t)
  return { sky: [mix(0), mix(1), mix(2), mix(3)], land: mixColor(a.land, b.land, t), cloud: mixColor(a.cloud, b.cloud, t), cover: lerp(a.cover, b.cover, t), lamps: lerp(a.lamps, b.lamps, t) }
}

function drawSky(g: G, [top, high, low, foot]: Weather['sky'], glare: number) {
  g.clear()
  g.fillGradientStyle(top, top, high, high, 1).fillRect(-20, -20, VIEW_W + 40, 150)
  g.fillGradientStyle(high, high, low, low, 1).fillRect(-20, 130, VIEW_W + 40, 130)
  g.fillGradientStyle(low, low, foot, foot, 1).fillRect(-20, 260, VIEW_W + 40, 120)
  g.fillStyle(foot, 1).fillRect(-20, 380, VIEW_W + 40, VIEW_H)
  if (glare > 0) g.fillStyle(0xe4f0ff, glare * 0.8).fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40)
}

/** 压在头顶的雨云：一层叠一层往下坠，云底沾着地平线那点光 */
function nimbus(c: C, base: number, size: number, seed: number, lit: number, body: number, shade: number) {
  const roll = dice(seed)
  for (let row = 0; row < 3; row++) {
    const floor = base - row * size * 1.15
    const count = Math.round(TILE / (size * 0.86))
    const puffs = Array.from({ length: count }, (_, i) => {
      const x = ((i + roll(0.1, 0.9)) * TILE) / count
      // 一大团一大团地坠下来，中间留出缺口
      const heap = Math.sin((x / TILE) * Math.PI * 2 * (3 + row) + seed + row * 2) * 0.5 + Math.sin((x / TILE) * Math.PI * 2 * 7 + seed) * 0.24
      return { x, y: floor + heap * size * 0.9, r: size * roll(0.5, 1.05) }
    })
    const mass = (dx: number, dy: number) => {
      c.beginPath()
      c.rect(-10, -80, TILE + 20, floor - size * 0.6 + 80 + dy)
      for (const q of puffs) for (const shift of [-TILE, 0, TILE]) {
        c.moveTo(q.x + shift + dx + q.r, q.y + dy)
        c.arc(q.x + shift + dx, q.y + dy, q.r, 0, Math.PI * 2)
        c.moveTo(q.x + shift + dx + q.r, q.y - q.r + dy)
        c.arc(q.x + shift + dx, q.y - q.r + dy, q.r, 0, Math.PI * 2)
      }
    }
    c.fillStyle = css(mixColor(lit, body, row * 0.3))
    mass(0, 0)
    c.fill()
    c.save()
    c.clip()
    c.fillStyle = down(c, floor - size * 2.6, floor + size * 1.4, [0, css(shade)], [0.6, css(mixColor(shade, body, 0.6))], [1, css(body)])
    mass(-size * 0.04, -size * 0.11)
    c.fill()
    // 每一团朝光的一面透着亮
    for (const q of puffs) for (const shift of [-TILE, 0, TILE]) {
      const [x, y, r] = [q.x + shift + q.r * 0.2, q.y + q.r * 0.34, q.r * 0.95]
      if (x + r < 0 || x - r > TILE) continue
      c.fillStyle = halo(c, x, y, r, [0, css(lit, 0.34)], [0.55, css(lit, 0.12)], [1, css(lit, 0)])
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    c.restore()
    // 偶尔一两团卷起来，留一点年画的意思
    for (const q of puffs) {
      if (roll() < 0.86 || q.x < size * 2 || q.x > TILE - size * 2) continue
      c.strokeStyle = css(lit, 0.42)
      c.lineWidth = size * 0.055
      c.beginPath()
      for (let k = 0; k <= 22; k++) {
        const [turn, d] = [k * 0.34 + 0.6, q.r * (0.7 - k * 0.027)]
        c.lineTo(q.x + Math.cos(turn) * d, q.y + Math.sin(turn) * d * 0.86)
      }
      c.stroke()
    }
  }
}

const nimbusLayers = [
  { key: 'ferry-nimbus-far', factor: 0.02, pace: 0.1, detail: 1, paint: (c: C) => nimbus(c, 150, 30, 31, 0xf4e4e4, 0xa4aec4, 0x6c7894) },
  { key: 'ferry-nimbus-near', factor: 0.04, pace: 0.2, detail: 1.25, paint: (c: C) => nimbus(c, 78, 40, 47, 0xe4d4dc, 0x7c86a2, 0x465274) },
]

/** 横在江面上的薄雾 */
function haze(c: C) {
  const roll = dice(27)
  for (let i = 0; i < 26; i++) {
    const [x, y, w] = [roll(0, TILE), roll(330, 404), roll(120, 300)]
    for (const shift of [-TILE, 0, TILE]) {
      c.save()
      c.translate(x + shift, y)
      c.scale(w, roll(9, 20))
      c.fillStyle = halo(c, 0, 0, 1, [0, css(0xffffff, 0.34)], [0.5, css(0xffffff, 0.15)], [1, css(0xffffff, 0)])
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
  }
}

const farTone: TownTone = { wall: 0xc0ccd8, shade: 0x93a6ba, roof: 0x6a809c, lit: 0xe2ecf4 }
const nearTone: TownTone = { wall: 0xa4b4c8, shade: 0x6a7e98, roof: 0x42587a, lit: 0xbcd0e4 }
const farTown: Town = { seed: 5, count: 13, size: [62, 108], line: 382, tone: farTone }
const nearTown: Town = { seed: 9, count: 9, size: [104, 168], line: 404, tone: nearTone }

/** 天上掉下来的一座金顶宫殿：蜃气越浓越清楚，底下还倒扣着一个影子 */
function phantoms({ scene, shelf }: Easel) {
  const { layer } = shelf(0.12)
  const list = ([['mirageTower', 1040, 0.62], ['mirageHall', 1290, 0.6], ['mirageTower', 1530, 0.74], ['mirageHall', 1740, 0.5]] as const).map(([key, x, scale], i) => {
    const make = (flip: number, alpha: number) => {
      const image = makePart(scene, key)
      image.setScale(image.scaleX * scale, image.scaleY * scale * flip).setX(x).setAlpha(alpha)
      layer.add(image)
      return image
    }
    return { up: make(1, 1), down: make(-0.5, 0.26), seed: i * 1.9 }
  })
  return (time: number, alpha: number) => {
    layer.setAlpha(alpha).setVisible(alpha > 0)
    if (alpha <= 0) return
    for (const { up, down: below, seed } of list) {
      const y = 372 + Math.sin(time * 0.011 + seed) * 5
      up.setY(y)
      below.setY(y + 2)
    }
  }
}

/** 近景剪影里夹着的东西，画在宽 360、高 150 的纸上，底边是画面下沿 */
const closeShapes: Record<FerryAct['close'], (c: C, roll: (low?: number, high?: number) => number) => void> = {
  willow(c, roll) {
    // 一根拴船的木桩，绕着缆绳
    const x = roll(130, 230)
    c.fillRect(x - 13, 62, 26, 92)
    c.beginPath()
    c.ellipse(x, 62, 15, 6, 0, 0, Math.PI * 2)
    c.fill()
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(x - 14, 92); c.quadraticCurveTo(x, 100, x + 14, 90)
    c.moveTo(x + 12, 94); c.quadraticCurveTo(x + 70, 140, x + 130, 154)
    c.stroke()
  },
  reed(c, roll) {
    for (let k = 0; k < 9; k++) {
      const [x, tall] = [roll(50, 300), roll(72, 124)]
      c.lineWidth = 2.6
      c.beginPath()
      c.moveTo(x, 152)
      c.quadraticCurveTo(x + 4, 150 - tall * 0.6, x + 20, 150 - tall)
      c.stroke()
      c.beginPath()
      c.ellipse(x + 23, 150 - tall - 8, 4.4, 15, 0.4, 0, Math.PI * 2)
      c.fill()
    }
  },
  wreckage(c, roll) {
    // 礁石和戳在滩上的断船板
    for (const [x, tall, w] of [[roll(70, 120), 62, 66], [roll(230, 290), 84, 74]]) {
      c.beginPath()
      c.moveTo(x - w, 154)
      for (const [u, v] of [[-0.8, 0.44], [-0.44, 0.62], [-0.2, 1], [0.12, 0.9], [0.34, 0.56], [0.72, 0.4]]) c.lineTo(x + w * u, 150 - tall * v * roll(0.86, 1.1))
      c.lineTo(x + w, 154)
      c.fill()
    }
    for (const [x, tall, turn] of [[roll(150, 180), 96, 0.24], [roll(190, 214), 70, -0.3]]) {
      c.save()
      c.translate(x, 154)
      c.rotate(turn)
      c.beginPath()
      c.moveTo(-9, 0); c.lineTo(-9, -tall); c.lineTo(-3, -tall + 9); c.lineTo(2, -tall - 7); c.lineTo(9, -tall + 4); c.lineTo(9, 0)
      c.fill()
      c.restore()
    }
  },
  lotus(c, roll) {
    for (const [x, tall, w] of [[roll(70, 120), 74, 58], [roll(180, 220), 104, 46], [roll(260, 310), 52, 62]]) {
      c.lineWidth = 5
      c.beginPath()
      c.moveTo(x + 6, 154); c.quadraticCurveTo(x - 8, 150 - tall * 0.4, x, 150 - tall)
      c.stroke()
      c.beginPath()
      c.moveTo(x - w, 152 - tall)
      c.quadraticCurveTo(x - w * 0.5, 128 - tall, x, 134 - tall)
      c.quadraticCurveTo(x + w * 0.5, 126 - tall, x + w, 154 - tall)
      c.quadraticCurveTo(x, 172 - tall, x - w, 152 - tall)
      c.fill()
    }
  },
  coral(c, roll) {
    const grow = (x: number, y: number, a: number, len: number, w: number) => {
      const [ex, ey] = [x + Math.cos(a) * len, y - Math.sin(a) * len]
      c.lineWidth = w
      c.beginPath()
      c.moveTo(x, y); c.lineTo(ex, ey)
      c.stroke()
      if (w < 3) return
      grow(ex, ey, a + roll(0.3, 0.7), len * roll(0.66, 0.84), w * 0.68)
      grow(ex, ey, a - roll(0.3, 0.7), len * roll(0.66, 0.84), w * 0.68)
    }
    grow(roll(90, 130), 156, 1.7, 38, 11)
    grow(roll(230, 280), 156, 1.4, 32, 9)
  },
}

/** 贴着镜头掠过的剪影，虚着焦。雨巷和水榭的画面上沿再垂几枝柳条 */
function closeUps({ scene, stage, near }: Easel) {
  const factor = 1.5
  const { layer } = near(factor)
  for (let i = 0; ; i++) {
    const at = i * 470 + hash(i * 3.7) * 170 - 60
    // 走到画面正中时，对着关卡里的哪里
    const x = ((at + 180 - VIEW_W / 2) / factor + VIEW_W / 2) / ZOOM
    if (x > stage.width) break
    const { id, close } = actAt(x)
    const image = canvasImage(scene, `ferry-close-${id}-${i % 3}`, 360, 150, 0.5, (c) => {
      const roll = dice(160 + (i % 3))
      const mirage = close === 'coral'
      c.fillStyle = c.strokeStyle = down(c, 0, 150, [0, css(mirage ? 0x5c3a8c : 0x1f3558, 0.94)], [0.6, css(mirage ? 0x35206c : 0x101f3e, 0.95)], [1, css(0x0a1028, 0.96)])
      for (let k = 0; k < (mirage || close === 'wreckage' ? 5 : 13); k++) {
        const u = 40 + roll(0, 270)
        const [bend, tall] = [(u - 180) * 0.3 + roll(-20, 20), roll(36, 88) * (1 - Math.abs(u - 180) / 330)]
        c.beginPath()
        c.moveTo(u - 6, 152)
        c.quadraticCurveTo(u + bend * 0.2 - 4, 150 - tall * 0.7, u + bend, 150 - tall)
        c.quadraticCurveTo(u + bend * 0.2 + 7, 150 - tall * 0.5, u + 7, 152)
        c.fill()
      }
      closeShapes[close](c, roll)
    })
    layer.add(image.setPosition(at, 412 + hash(i * 5.1) * 24))
    if (close !== 'willow' && close !== 'lotus') continue
    layer.add(canvasImage(scene, `ferry-hang-${i % 2}`, 320, 120, 0.5, (c) => {
      const roll = dice(190 + (i % 2))
      c.fillStyle = c.strokeStyle = down(c, 0, 120, [0, css(0x0c1630, 0.94)], [1, css(0x264a5c, 0.9)])
      for (let k = 0; k < 11; k++) {
        const [u, len, sway] = [20 + k * 27 + roll(-9, 9), roll(24, 106) * Math.sin(((k + 1) / 12) * Math.PI) + 12, roll(-18, 4)]
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(u, -4); c.quadraticCurveTo(u, len * 0.5, u + sway, len)
        c.stroke()
        for (let n = 1; n < len / 7; n++) {
          const t = (n * 7) / len
          c.beginPath()
          c.ellipse(u + sway * t * t + (n % 2 ? 4 : -4), n * 7, 2.4, 6.4, n % 2 ? -0.5 : 0.5, 0, Math.PI * 2)
          c.fill()
        }
      }
    }).setPosition(at + 150, -12))
  }
}

/** 布景摆好以后才有灯火可跳。换关时重新建，旧的随图层一起清掉 */
let life: FerryLife | null = null

/** 第二关：雨夜里沉没的渡口。雨巷、河湾、沉船滩、水榭、蜃楼，五段路各有各的布景和地面 */
export const ferry: Scenery = {
  backdrop(easel) {
    const { sky, shelf } = easel
    const air = shelf(0)
    const dusk = canvasImage(easel.scene, 'ferry-dusk', 760, 260, 0.25, (c) => {
      c.scale(1, 260 / 760)
      c.fillStyle = halo(c, 380, 380, 380, [0, css(0xffd8a0, 0.9)], [0.35, css(0xffb08c, 0.42)], [1, css(0xffa088, 0)])
      c.fillRect(0, 0, 760, 760)
    }).setBlendMode('ADD').setPosition(260, 244)
    air.layer.add(dusk)
    const moon = orb(easel, air, 'ferry-moon', 30, 0xc4d0ff, 0xf8faff)
    const phantomMoon = orb(easel, air, 'ferry-phantom-moon', 74, 0xffc8e4, 0xfff0ec)
    // 云自己会飘，所以往两头多铺一张
    const nimbi = nimbusLayers.map(({ key, factor, pace, detail, paint }) => {
      const { layer, width } = shelf(factor)
      const list: Phaser.GameObjects.Image[] = []
      for (let x = 0; x < width + TILE; x += TILE) list.push(canvasImage(easel.scene, key, TILE, TALL, detail, paint))
      layer.add(list)
      return { layer, list, pace }
    })
    const hills = tile(easel, shelf(0.05), 'ferry-hills', 1.25, (c) => {
      peaks(c, TILE, { seed: 23, count: 7, base: 400, height: [64, 138], width: [300, 520], top: 0xa4b6c8, foot: 0xdce6ec, lit: 0xf0f6fa, shade: 0x8298b0, pines: [6, 13] })
      dissolve(c, TILE, 300, 384)
    })
    const spectres = phantoms(easel)
    const body = (key: string, factor: number, row: Town, depth: number, water: [number, number, number]) => tile(easel, shelf(factor), key, 2, (c) => {
      town(c, TILE, row, 'body')
      flood(c, TILE, row.line, depth, water, row.seed)
    })
    const lights = (key: string, factor: number, row: Town, depth: number) => tile(easel, shelf(factor), key, 1.5, (c) => {
      town(c, TILE, row, 'lamps')
      flood(c, TILE, row.line, depth, null, row.seed)
    })
    const far = body('ferry-town-far', 0.12, farTown, 46, [0xc4d4de, 0x9cb4c8, 0xf4fafc])
    const farLamps = lights('ferry-lamps-far', 0.12, farTown, 46)
    // 蜃气漫上来，旧镇隐去，金顶楼阁浮在云海上
    const brine = tile(easel, shelf(0.16), 'ferry-brine', 1.25, (c) => {
      cloudSea(c, TILE, 388, 21, 61, 0xfff4f0, 0xf4c0d8, 0xc490d0)
      dissolve(c, TILE, 416, 460)
    })
    const mist = tile(easel, shelf(0.18), 'ferry-haze', 0.4, haze)
    const close = body('ferry-town-near', 0.24, nearTown, 56, [0x86a0b8, 0x5c7a96, 0xf4fafc])
    const closeLamps = lights('ferry-lamps-near', 0.24, nearTown, 56)
    silhouettes(easel, 'ferry', acts)
    const river = new RiverLamps(easel.scene, shelf(0))
    const motes = drift(easel, acts)
    closeUps(easel)
    const images = (layer: Phaser.GameObjects.Container) => layer.list as Phaser.GameObjects.Image[]
    return {
      draw(frame: Frame) {
        const { progress, time, cameraX, glare } = frame
        const w = weatherAt(progress)
        drawSky(sky, w.sky, glare)
        const flash = (color: number) => (glare > 0 ? mixColor(color, 0xffffff, glare) : color)
        const [land, cloud] = [flash(w.land), flash(w.cloud)]
        for (const layer of [hills, far, mist, close]) for (const image of images(layer)) image.setTint(land)
        for (const { layer, list, pace } of nimbi) {
          layer.setAlpha(w.cover)
          list.forEach((image, i) => image.setX(i * TILE - ((time * pace) % TILE)).setTint(cloud))
        }
        dusk.setAlpha(clamp01(1 - progress * 4.4))
        // 雨歇时云缝里露出一弯真月亮，走到尽头换成蜃气里浮出来的虚月
        moon(lerp(820, 560, progress), 128, clamp01((progress - 0.6) * 6) * clamp01((0.9 - progress) * 9))
        const haunt = clamp01((progress - 0.88) * 9)
        phantomMoon(664, 176 - haunt * 22, haunt)
        spectres(time, haunt)
        brine.setAlpha(haunt).setVisible(haunt > 0)
        for (const layer of [far, close]) layer.setAlpha(1 - haunt).setVisible(haunt < 1)
        for (const layer of [farLamps, closeLamps]) layer.setAlpha(w.lamps * (1 - haunt) * (0.95 + Math.sin(time * 0.02) * 0.05))
        river.draw(time, cameraX, progress)
        motes(time, cameraX)
        life?.draw(time, cameraX)
      },
    }
  },
  ground: (g, { width }) => { g.fillStyle(MURK, 1).fillRect(-600, 96, width + 1200, 300) },
  props(scene, layer, stage) {
    life = furnish(scene, layer, stage)
  },
}

function furnish(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef) {
  const alive = new FerryLife(scene, acts)
  const glow = scene.add.container(0, 0)
  for (const { props, tint } of acts) alive.adopt(glow, props, plant(scene, layer, props, tint))
  // 水车的轮子装在架子后面，才转得起来
  for (const { props, tint } of acts) {
    for (const [key, x, scale] of props) {
      if (key !== 'wheelFrame') continue
      const [ring] = plant(scene, layer, [['wheelRing', x, scale]], tint)
      ring.setY(5 - 114 * scale)
      layer.moveBelow(ring, layer.list.find((thing) => (thing as Phaser.GameObjects.Image).x === x && thing !== ring)!)
      alive.wheel(ring)
    }
  }
  groundMist(scene, layer, 'ferry', acts)
  for (const { lamps } of acts) alive.adopt(glow, lamps, plant(scene, layer, lamps, 0xf0ecf4))
  layer.add(glow)
  for (const platform of stage.platforms) {
    deck(scene, layer, platform, actAt(platform.x + platform.w / 2).footing)
    for (const [dx, dy] of hangs(platform.w)) alive.light(layer, platform.x + dx, platform.y + dy + 10, 50)
  }
  layQuay(scene, layer, stage, acts)
  alive.reflect(layer)
  return alive
}
