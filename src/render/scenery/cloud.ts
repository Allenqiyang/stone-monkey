import type Phaser from 'phaser'
import type { StageDef } from '../../core/stage'
import { makePart } from '../art'
import { clamp01, type G } from '../draw'
import { plant, VIEW_W, type Easel, type Prop, type Scenery } from './kit'
import { canvasImage, css, dice, down, hash, trace, type C } from './paint'
import { DEEP, layPath, terrace, type Turf } from './stonework'
import { vista } from './vista'

/** 远景里一个单位是画面的一格，关卡里的一个单位在画面上是 1.25 格 */
const ZOOM = 1.25

/** 空中飘着的东西：孢子浮着，火星往上窜，落叶和草絮往下飘 */
interface Motes {
  kind: 'float' | 'rise' | 'fall'
  colors: number[]
  count: number
}

/** 一段路的样子 */
interface Act {
  id: string
  /** 这一段的布景从哪里到哪里 */
  from: number
  to: number
  turf: Turf
  /** 布景染的颜色，压暗一点，前面的角色才跳得出来。灯火单独列，不压 */
  tint: number
  props: Prop[]
  lamps: Prop[]
  /** 雾里的剪影：位置从这一段的左边算起，按远景的格子 */
  far: { list: Prop[]; top: number; foot: number; edge: number }
  mist: number
  motes: Motes[]
  /** 近景草叶里夹着什么 */
  close: 'shroom' | 'jar' | 'vine' | 'reed' | 'pine'
}

const acts: Act[] = [
  {
    id: 'grove', from: -400, to: 1525,
    turf: { moss: [0x93c98c, 0x438a70, 0x214e5a], blade: [0x9fe0b4, 0x2f7a72], tint: 0xffffff },
    tint: 0xd2c6e4,
    // 高的在后，矮的在前，留出几处空当看远山
    props: [
      ['groveSpire', -30, 0.95], ['groveElder', 330, 0.98], ['groveSpire', 455, 0.72, true], ['groveTwins', 640, 0.96], ['groveElder', 1050, 1.16, true], ['groveSpire', 1180, 0.98], ['groveTwins', 1330, 1.05, true], ['groveSpire', 1500, 0.8],
      ['groveRock', 205, 1.05], ['groveGlow', 250, 0.7], ['groveFern', 420, 1], ['groveEmber', 520, 0.85], ['groveLog', 760, 0.95], ['groveFern', 850, 0.8, true],
      ['groveGlow', 935, 0.78, true], ['groveRock', 1120, 0.9, true], ['groveEmber', 1255, 0.95], ['groveFern', 1290, 1.1, true],
    ],
    lamps: [['groveLamp', 118, 1], ['groveLamp', 1430, 1]],
    far: {
      list: [
        ['groveSpire', 440, 0.56], ['groveTwins', 518, 0.5], ['groveElder', 650, 0.5], ['groveSpire', 730, 0.42, true], ['groveTwins', 920, 0.56, true], ['groveSpire', 990, 0.6],
        ['groveSpire', 1200, 0.46], ['groveElder', 1290, 0.6, true], ['groveTwins', 1410, 0.46], ['groveSpire', 1590, 0.58, true], ['groveTwins', 1660, 0.54],
      ],
      top: 0x5d4c8a, foot: 0xb486a4, edge: 0xf2b49c,
    },
    mist: 0xe0aeb8,
    motes: [{ kind: 'float', colors: [0xb8ffe6, 0xffdca0, 0xb8ffe6], count: 46 }],
    close: 'shroom',
  },
  {
    id: 'kiln', from: 1525, to: 2840,
    turf: { moss: [0xe0a45c, 0x9c5f3c, 0x54303a], blade: [0xe8a860, 0x7a4436], tint: 0xd6cdee },
    tint: 0xc9bede,
    props: [
      ['maple', 1640, 0.94], ['kilnGreat', 1860, 1.08], ['maple', 2085, 0.8, true], ['kilnRuin', 2270, 1.02], ['kilnGreat', 2590, 1.24, true], ['maple', 2810, 1, true],
      ['shards', 1735, 0.95], ['firewood', 2020, 1], ['potRack', 2140, 0.95], ['potRack', 2410, 1.02], ['shards', 2470, 0.8, true], ['firewood', 2760, 1.1],
    ],
    lamps: [['groveLamp', 2900, 1]],
    far: {
      list: [
        ['maple', 90, 0.5], ['kilnGreat', 260, 0.52], ['maple', 400, 0.42, true], ['kilnRuin', 540, 0.54, true], ['maple', 660, 0.56], ['kilnGreat', 830, 0.6, true], ['maple', 980, 0.46], ['maple', 1080, 0.56, true],
      ],
      top: 0x453c78, foot: 0x9a7098, edge: 0xe8a088,
    },
    mist: 0xc88f9c,
    motes: [{ kind: 'rise', colors: [0xffb45c, 0xff8a4c, 0xffe0a0], count: 26 }, { kind: 'fall', colors: [0xe8864c, 0xc8543c, 0xf0b060], count: 14 }],
    close: 'jar',
  },
  {
    id: 'vine', from: 2840, to: 4180,
    turf: { moss: [0xb493e8, 0x6a4aa8, 0x35285e], blade: [0xc0a0f0, 0x583c90], tint: 0xb4b4e2 },
    tint: 0xb6b4e4,
    props: [
      ['banyan', 3040, 1], ['vinePillar', 3205, 0.98], ['rootArch', 3370, 1.12], ['banyan', 3610, 1.16, true], ['vinePillar', 3800, 0.82, true], ['banyan', 3985, 0.98], ['rootArch', 4170, 0.86, true],
      ['nightFern', 2950, 1.05], ['bramble', 3130, 0.95], ['nightFern', 3290, 0.9, true], ['nightFern', 3480, 1.1], ['bramble', 3740, 0.9, true], ['nightFern', 3900, 1], ['nightFern', 4080, 0.9, true],
    ],
    lamps: [['lanternBush', 3258, 0.86], ['lanternBush', 3500, 1, true], ['lanternBush', 3860, 0.95]],
    far: {
      list: [
        ['banyan', 110, 0.5], ['vinePillar', 240, 0.54], ['rootArch', 360, 0.6], ['banyan', 530, 0.58, true], ['vinePillar', 660, 0.46, true], ['banyan', 800, 0.46], ['rootArch', 930, 0.52, true], ['banyan', 1070, 0.54],
      ],
      top: 0x343676, foot: 0x6d68aa, edge: 0x9ca6e6,
    },
    mist: 0x8f88cc,
    motes: [{ kind: 'float', colors: [0xf4ff9c, 0xd2ff8c, 0xffe48c], count: 40 }],
    close: 'vine',
  },
  {
    id: 'tablet', from: 4180, to: 5620,
    turf: { moss: [0xa8cc6a, 0x587f40, 0x2c4a3e], blade: [0xb4d678, 0x4a7040], tint: 0xbcc2ec },
    tint: 0xb4b6de,
    // 4830 那块是挡得住妖怪的真碑，左右各空出一截，不摆像碑的东西
    props: [
      ['crookPine', 4275, 0.92], ['pailou', 4560, 1.02], ['crookPine', 4965, 0.86, true], ['tabletTurtle', 5190, 1.04], ['crookPine', 5380, 1.08, true], ['tabletTurtle', 5590, 0.82, true],
      ['tabletLean', 4405, 0.98], ['silverGrass', 4345, 0.95], ['silverGrass', 4500, 1.05, true], ['silverGrass', 4690, 1.1], ['silverGrass', 4735, 0.8, true], ['silverGrass', 4920, 0.9], ['tabletBroken', 5060, 0.94],
      ['silverGrass', 5110, 1.05, true], ['silverGrass', 5295, 1.1], ['silverGrass', 5330, 0.8, true], ['tabletLean', 5475, 0.84, true], ['silverGrass', 5530, 1],
    ],
    lamps: [],
    far: {
      list: [
        ['crookPine', 90, 0.5], ['tabletTurtle', 220, 0.52], ['pailou', 390, 0.56], ['tabletLean', 530, 0.6], ['crookPine', 640, 0.58, true], ['tabletTurtle', 780, 0.6, true], ['tabletBroken', 890, 0.6], ['crookPine', 1000, 0.52], ['pailou', 1140, 0.5, true],
      ],
      top: 0x46549a, foot: 0x9a92c4, edge: 0xb4c0f4,
    },
    mist: 0xb0a8d8,
    motes: [{ kind: 'fall', colors: [0xf4f0ff, 0xd8d4f4], count: 34 }],
    close: 'reed',
  },
  {
    id: 'star', from: 5620, to: 7400,
    turf: { moss: [0xf0d284, 0xa88a48, 0x5c4a40], blade: [0xf6dc90, 0x9a7a44], tint: 0xfff2ea },
    tint: 0xd8cbe0,
    props: [
      ...[6190, 6402, 6614, 6826, 7038].map((x): Prop => ['balustrade', x, 0.98]),
      ['starGate', 5880, 1.04], ['starBanner', 5700, 0.98], ['crookPine', 6150, 0.94], ['armillary', 6400, 1.1], ['crookPine', 6720, 1.14, true], ['starBanner', 6860, 1.04], ['starBanner', 7060, 0.98],
      ['sundial', 6245, 0.95], ['sundial', 6590, 0.95, true],
    ],
    lamps: [['groveLamp', 5650, 1], ['groveLamp', 6085, 1], ['groveLamp', 6950, 1.05]],
    far: {
      list: [
        ['crookPine', 90, 0.52], ['starGate', 260, 0.5], ['crookPine', 400, 0.46, true], ['starBanner', 500, 0.56], ['crookPine', 640, 0.6], ['starGate', 860, 0.46], ['crookPine', 1000, 0.54, true], ['starBanner', 1120, 0.52], ['crookPine', 1240, 0.56],
      ],
      top: 0x7672b2, foot: 0xe0a8b4, edge: 0xffd6b4,
    },
    mist: 0xf0bcb4,
    motes: [{ kind: 'float', colors: [0xfff0c0, 0xffffff, 0xffd8a8], count: 40 }],
    close: 'pine',
  },
]

const actAt = (x: number) => acts.find((act) => x < act.to) ?? acts[acts.length - 1]
/** 左右两头渐渐隐去 */
function feather(c: C, width: number, height: number, left: number, right: number) {
  c.globalCompositeOperation = 'destination-out'
  for (const [from, to] of [[left, 0], [width - right, width]]) {
    if (from === to) continue
    const g = c.createLinearGradient(from, 0, to, 0)
    g.addColorStop(0, css(0, 0))
    g.addColorStop(1, css(0, 1))
    c.fillStyle = g
    c.fillRect(Math.min(from, to), 0, Math.abs(to - from), height)
  }
  c.globalCompositeOperation = 'source-over'
}

/** 中景：雾里一排剪影，朝着天光的一边有道亮边。比远山走得快，比布景走得慢 */
function silhouettes({ scene, shelf }: Easel) {
  const factor = 0.62
  const { layer } = shelf(factor)
  const place = (x: number) => (x * ZOOM - VIEW_W / 2) * factor + VIEW_W / 2
  for (const { id, from, to, far } of acts) {
    // 一段比一段叠进去一点，隐去的地方正好接上
    const over = 130
    const [left, right] = [place(from) - over, place(to) + over]
    const width = right - left
    layer.add(canvasImage(scene, `cloud-row-${id}`, width, 320, 1.6, (c) => {
      c.imageSmoothingQuality = 'high'
      const stamp = (dx: number) => {
        for (const [key, x, scale, flip] of far.list) {
          const part = makePart(scene, key)
          c.save()
          c.translate(x + over * 0.4 + dx, 316)
          c.scale(flip ? -scale : scale, scale)
          c.drawImage(part.texture.getSourceImage() as HTMLCanvasElement, -part.displayOriginX * part.scaleX, -part.displayOriginY * part.scaleY, part.displayWidth, part.displayHeight)
          c.restore()
          part.destroy()
        }
      }
      const dye = (fill: string | CanvasGradient) => {
        c.globalCompositeOperation = 'source-atop'
        c.fillStyle = fill
        c.fillRect(0, 0, width, 320)
        c.globalCompositeOperation = 'source-over'
      }
      // 先画亮边，再错开一点盖上影子
      stamp(1.6)
      dye(css(far.edge))
      const edge = document.createElement('canvas')
      edge.width = c.canvas.width
      edge.height = c.canvas.height
      edge.getContext('2d')!.drawImage(c.canvas, 0, 0)
      c.clearRect(0, 0, width, 320)
      stamp(0)
      dye(down(c, 40, 316, [0.2, css(far.top)], [1, css(far.foot)]))
      c.globalCompositeOperation = 'destination-over'
      c.drawImage(edge, 0, 0, width, 320)
      feather(c, width, 320, over * 1.4, over * 1.4)
    }).setPosition(left, 116))
  }
}

/** 落日斜照下来的几道光 */
function sunbeams({ scene, shelf }: Easel) {
  // 故意画得很小再放大，边缘才是虚的
  const image = canvasImage(scene, 'cloud-beams', VIEW_W, 460, 0.06, (c) => {
    const g = c.createLinearGradient(800, -40, 420, 460)
    g.addColorStop(0, css(0xffd0a0, 0))
    g.addColorStop(0.36, css(0xffd0a0, 0.34))
    g.addColorStop(1, css(0xffd0a0, 0))
    c.fillStyle = g
    for (const [from, wide, to] of [[600, 34, 0], [708, 52, 250], [812, 30, 470], [890, 60, 660]]) {
      trace(c, [{ x: from, y: -10 }, { x: from + wide, y: -10 }, { x: to + wide * 3.4, y: 460 }, { x: to, y: 460 }])
      c.fill()
    }
  }).setBlendMode('ADD')
  shelf(0).layer.add(image)
  return image
}

/** 近景剪影里夹着的东西，画在宽 360、高 150 的纸上，底边是画面下沿 */
const closeShapes: Record<Act['close'], (c: C, roll: (low?: number, high?: number) => number) => void> = {
  shroom(c, roll) {
    for (const [x, tall, half] of [[roll(110, 170), 70, 25], [roll(200, 250), 46, 17]]) {
      c.fillRect(x - half * 0.18, 150 - tall, half * 0.36, tall)
      c.beginPath()
      c.ellipse(x, 150 - tall, half, half * 1.05, 0, Math.PI, 0)
      c.fill()
    }
  },
  jar(c, roll) {
    const x = roll(120, 240)
    c.beginPath()
    c.moveTo(x - 20, 152)
    c.bezierCurveTo(x - 48, 128, x - 40, 98, x - 20, 92)
    c.lineTo(x - 22, 84)
    c.lineTo(x + 6, 84)
    c.lineTo(x + 12, 94)
    c.lineTo(x + 22, 88)
    c.bezierCurveTo(x + 42, 100, x + 46, 130, x + 20, 152)
    c.fill()
  },
  vine(c, roll) {
    c.strokeStyle = c.fillStyle
    for (let k = 0; k < 3; k++) {
      const x = roll(70, 280)
      c.lineWidth = roll(5, 8)
      c.beginPath()
      c.moveTo(x - 40, 154)
      c.bezierCurveTo(x - 46, 70, x + 40, 50, x + 34, 96)
      c.bezierCurveTo(x + 30, 122, x + 4, 112, x + 10, 96)
      c.stroke()
    }
  },
  reed(c, roll) {
    c.strokeStyle = c.fillStyle
    for (let k = 0; k < 9; k++) {
      const x = roll(50, 300)
      const tall = roll(76, 126)
      c.lineWidth = 2.6
      c.beginPath()
      c.moveTo(x, 152)
      c.quadraticCurveTo(x + 4, 150 - tall * 0.6, x + 22, 150 - tall)
      c.stroke()
      c.beginPath()
      c.ellipse(x + 26, 150 - tall - 6, 4.6, 17, 0.5, 0, Math.PI * 2)
      c.fill()
    }
  },
  pine(c, roll) {
    c.strokeStyle = c.fillStyle
    for (let k = 0; k < 4; k++) {
      const [x, y] = [roll(60, 290), roll(86, 126)]
      c.lineWidth = 2.4
      for (let n = 0; n < 15; n++) {
        const a = Math.PI + (n / 14) * Math.PI
        c.beginPath()
        c.moveTo(x, y + 14)
        c.lineTo(x + Math.cos(a) * 34, y + 14 + Math.sin(a) * 30)
        c.stroke()
      }
      c.lineWidth = 6
      c.beginPath()
      c.moveTo(x, y + 12)
      c.lineTo(x + 14, 154)
      c.stroke()
    }
  },
}

/** 贴着镜头掠过的草叶，只留剪影，虚着焦 */
function closeUps({ scene, stage, near }: Easel) {
  const factor = 1.5
  const { layer } = near(factor)
  const ink = (c: C, top: number, foot: number) => down(c, 0, 150, [0, css(top, 0.94)], [0.6, css(foot, 0.94)], [1, css(0x120c28, 0.94)])
  for (let i = 0; ; i++) {
    const at = i * 430 + hash(i * 3.7) * 150 - 60
    // 走到画面正中时，对着关卡里的哪里
    const x = ((at + 180 - VIEW_W / 2) / factor + VIEW_W / 2) / ZOOM
    if (x > stage.width) break
    const { id, close } = actAt(x)
    const image = canvasImage(scene, `cloud-close-${id}-${i % 3}`, 360, 150, 0.5, (c) => {
      const roll = dice(60 + (i % 3))
      c.fillStyle = ink(c, 0x3a2a5c, 0x1a1236)
      for (let k = 0; k < (close === 'reed' ? 11 : 17); k++) {
        const u = 40 + roll(0, 270)
        const bend = (u - 180) * 0.34 + roll(-22, 22)
        const tall = roll(48, 116) * (1 - Math.abs(u - 180) / 330) * (close === 'pine' ? 0.6 : 1)
        c.beginPath()
        c.moveTo(u - 6, 152)
        c.quadraticCurveTo(u + bend * 0.2 - 4, 150 - tall * 0.7, u + bend, 150 - tall)
        c.quadraticCurveTo(u + bend * 0.2 + 7, 150 - tall * 0.5, u + 7, 152)
        c.fill()
      }
      closeShapes[close](c, roll)
    })
    layer.add(image.setPosition(at, 408 + hash(i * 5.1) * 26))
    // 缠藤谷的画面上沿再垂几根藤下来
    if (close !== 'vine') continue
    layer.add(canvasImage(scene, `cloud-hang-${i % 2}`, 300, 130, 0.5, (c) => {
      const roll = dice(90 + (i % 2))
      c.fillStyle = c.strokeStyle = down(c, 0, 130, [0, css(0x120c28, 0.94)], [1, css(0x2c2358, 0.9)])
      for (let k = 0; k < 6; k++) {
        const [u, len, sway] = [30 + k * 44 + roll(-14, 14), roll(34, 118), roll(-12, 12)]
        c.lineWidth = 3.4
        c.beginPath()
        c.moveTo(u, -4)
        c.quadraticCurveTo(u + sway, len * 0.5, u, len)
        c.stroke()
        for (let n = 1; n < len / 13; n++) {
          c.beginPath()
          c.ellipse(u + sway * Math.sin((n * 13 * Math.PI) / len) * 0.5 + (n % 2 ? 6 : -6), n * 13, 7, 3.4, n % 2 ? 0.6 : -0.6, 0, Math.PI * 2)
          c.fill()
        }
      }
    }).setPosition(at + 120, -14))
  }
}

/** 空中飘着的孢子、火星、落叶。只画镜头里看得见的 */
function drift({ scene, near }: Easel) {
  const g = scene.add.graphics()
  near(1).layer.add(g)
  const spark = (x: number, y: number, r: number, color: number, glow: number) => {
    g.fillStyle(color, 0.12 * glow).fillCircle(x, y, r * 4.6)
    g.fillStyle(color, 0.24 * glow).fillCircle(x, y, r * 2.4)
    g.fillStyle(0xffffff, 0.85 * glow).fillCircle(x, y, r)
  }
  const petal = (x: number, y: number, size: number, turn: number, color: number, alpha: number) => {
    const [cx, cy] = [Math.cos(turn) * size, Math.sin(turn) * size * 0.8]
    g.fillStyle(color, alpha).fillTriangle(x - cx, y - cy, x + cy * 0.5, y - cx * 0.5, x + cx, y + cy).fillTriangle(x - cx, y - cy, x - cy * 0.5, y + cx * 0.5, x + cx, y + cy)
  }
  return (time: number, cameraX: number) => {
    g.clear()
    acts.forEach(({ from, to, motes }, a) => {
      const [left, wide] = [from * ZOOM, (to - from) * ZOOM]
      if (left > cameraX + VIEW_W + 60 || left + wide < cameraX - 60) return
      motes.forEach(({ kind, colors, count }, m) => {
        for (let n = 0; n < count; n++) {
          const seed = n + a * 100 + m * 50
          const home = left + hash(seed * 2.3) * wide
          if (home < cameraX - 140 || home > cameraX + VIEW_W + 140) continue
          const color = colors[n % colors.length]
          const size = 0.9 + hash(seed * 7.7) * 0.9
          if (kind === 'float') {
            const x = home + Math.sin(time * 0.006 + n * 2.1) * 34 + Math.sin(time * 0.0023 + n) * 26
            spark(x, 150 + hash(seed * 4.9) * 262 + Math.sin(time * 0.011 + n * 1.3) * 16, size, color, (0.5 + 0.5 * Math.sin(time * 0.03 + n * 1.9)) * 0.75)
            continue
          }
          // 一趟走完淡出，换个起点再来
          const phase = (time * (0.0016 + hash(seed) * 0.0012) + hash(seed * 3.3)) % 1
          const fade = Math.sin(phase * Math.PI)
          if (kind === 'rise') spark(home + Math.sin(phase * 9 + n) * 16 + phase * 30, 424 - phase * 250, size * (1.1 - phase * 0.6), color, fade * 0.85)
          else petal(home + Math.sin(phase * 8 + n) * 26 - phase * 90, 110 + phase * 310, 2.6 + size * 1.5, time * 0.03 + n * 1.7 + Math.sin(phase * 11), color, fade * 0.85)
        }
      })
    })
  }
}

/** 贴地的一层薄雾，把布景往后推，前面的角色才分明 */
function groundMist(scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
  for (const { id, from, to, mist } of acts) {
    const over = 110
    const wide = to - from + over * 2
    layer.add(canvasImage(scene, `cloud-mist-${id}`, wide, 150, 0.3, (c) => {
      c.fillStyle = down(c, 0, 150, [0, css(mist, 0)], [0.55, css(mist, 0.13)], [1, css(mist, 0.4)])
      c.fillRect(0, 0, wide, 150)
      feather(c, wide, 150, over * 2, over * 2)
    }).setPosition(from - over, -146))
  }
}

/** 第一关：云海上的石道，天色从黄昏走到黎明。五段路各有各的布景 */
export const cloud: Scenery = {
  backdrop(easel) {
    const far = vista(easel)
    silhouettes(easel)
    const beams = sunbeams(easel)
    const motes = drift(easel)
    closeUps(easel)
    return {
      draw(frame) {
        far(frame)
        motes(frame.time, frame.cameraX)
        beams.setAlpha(clamp01(1 - frame.progress * 3.6) * (0.62 + 0.2 * Math.sin(frame.time * 0.012)))
      },
    }
  },
  ground: underlay,
  props(scene, layer, stage) {
    for (const { props, tint } of acts) plant(scene, layer, props, tint)
    groundMist(scene, layer)
    for (const { lamps } of acts) plant(scene, layer, lamps, 0xf4e8f0)
    for (const platform of stage.platforms) terrace(scene, layer, platform, actAt(platform.x + platform.w / 2).turf)
    layPath(scene, layer, stage, (x) => actAt(x).turf)
  },
}

/** 石道是贴图，下面垫一层底，镜头推近时才不会露空 */
export function underlay(g: G, { width }: StageDef) {
  g.fillStyle(DEEP, 1).fillRect(-600, 96, width + 1200, 300)
}
