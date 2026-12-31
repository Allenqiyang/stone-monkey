import type Phaser from 'phaser'
import type { StageDef } from '../../core/stage'
import { makePart } from '../art'
import { clamp01, lerp, type G } from '../draw'
import { drift, groundMist, silhouettes, ZOOM, type Act } from './acts'
import { dyes } from './cloth'
import { mixColor, plant, VIEW_H, VIEW_W, type Easel, type Frame, type Prop, type Scenery } from './kit'
import { canvasImage, cloudSea, crag, css, dice, dissolve, down, halo, hash, ledge, peaks, trace, type C } from './paint'
import { RidgeLife } from './ridge-life'
import { layTrail, scaffold, type Track } from './trail'
import { orb, TALL, tile, TILE } from './vista'

/** 天气：天顶到地平线四道颜色，远山和云各染什么色，云海、草坡、竹海、林间的光各露出几成 */
interface Weather { sky: [number, number, number, number]; land: number; cloud: number; sea: number; downs: number; grove: number; sun: [x: number, y: number]; calm: number }

interface RidgeAct extends Act {
  track: Track
  tint: number
  props: Prop[]
  weather: Weather
  /** 贴着镜头掠过的东西 */
  close: 'grass' | 'cane' | 'cloud'
}

/** 追风脊很长，布景按固定的节拍往前排，跑起来一样样地往后掠 */
function alongSpine(from: number, to: number): Prop[] {
  const beat: [string, number, number][] = [['windPine', 0, 1], ['ridgeRock', 170, 0.9], ['foxtail', 262, 0.9], ['cairn', 340, 1], ['foxtail', 430, 1.1], ['brokenPole', 520, 0.96], ['ridgeRock', 640, 1.16], ['foxtail', 730, 0.8]]
  const list: Prop[] = []
  for (let x = from, n = 0; x < to; x += 780, n++) for (const [key, dx, scale] of beat) if (x + dx < to) list.push([key, x + dx + hash(x + dx) * 40, scale * (0.88 + hash(x * 0.3 + dx) * 0.24), key === 'ridgeRock' && n % 2 === 1])
  return list
}

const clear: Weather = { sky: [0x3f93e4, 0x7cc0f4, 0xbce4f8, 0xfff4d8], land: 0xffffff, cloud: 0xffffff, sea: 0, downs: 1, grove: 0, sun: [742, 92], calm: 0.3 }
/** 山脊上的天：比坡上更蓝，云海漫到脚边 */
const ridgeSky: Weather = { ...clear, sky: [0x2f84de, 0x6cb8f4, 0xb4e0f8, 0xf4f8ec], sea: 1, downs: 0, sun: [700, 82], calm: 0.62 }
const spineFar: Act['far'] = {
  list: [
    ['windPine', 90, 0.46], ['ridgeRock', 230, 0.62], ['ridgeRock', 330, 0.44, true], ['windPine', 470, 0.5], ['cairn', 560, 0.54], ['ridgeRock', 690, 0.7, true], ['windPine', 830, 0.42], ['brokenPole', 940, 0.5],
    ['ridgeRock', 1060, 0.56], ['windPine', 1180, 0.48],
  ],
  top: 0x9cc4d8, foot: 0xd8ecf0, edge: 0xffffff,
}
const spineAct = (id: string, from: number, to: number): RidgeAct => ({
  id, from, to, track: 'spine', tint: 0xf4f8fc, props: alongSpine(from + 60, to - 40), far: spineFar, mist: 0xe4f2f8, close: 'grass', weather: ridgeSky,
  motes: [{ kind: 'fall', colors: [0xe4f0a4, 0xc4dc84, 0xfff4cc], count: 12 }],
})

const acts: RidgeAct[] = [
  {
    // 放鸢坡：早晨的草坡，风车、鸢棚、晾着的皮纸
    id: 'meadow', from: -400, to: 1980, track: 'grass', tint: 0xf8f8f4,
    props: [
      ['kiteTree', 96, 1.04], ['windTower', 540, 1.1], ['kiteStall', 1206, 1], ['paperRack', 1450, 0.98], ['kiteTree', 1930, 1.02, true],
      ['meadowRail', 300, 0.94], ['hayRick', 672, 0.92], ['meadowRail', 1736, 0.8], ['pinStake', 420, 0.96], ['pinStake', 874, 1], ['pinStake', 1574, 0.92],
      ['foxtail', 210, 0.96], ['meadowFlowers', 462, 1], ['foxtail', 770, 0.86], ['meadowFlowers', 942, 0.94], ['foxtail', 1070, 0.8], ['meadowFlowers', 1364, 0.9], ['foxtail', 1548, 0.9], ['meadowFlowers', 1690, 0.9], ['foxtail', 1884, 0.9],
    ],
    far: {
      list: [
        ['kiteTree', 110, 0.44], ['windTower', 260, 0.5], ['hayRick', 340, 0.5], ['kiteTree', 480, 0.36, true], ['kiteStall', 640, 0.46], ['kiteTree', 800, 0.46], ['hayRick', 900, 0.44, true], ['windTower', 1010, 0.42], ['kiteTree', 1150, 0.4], ['kiteTree', 1220, 0.3, true],
        ['kiteStall', 1370, 0.42], ['hayRick', 1480, 0.5], ['kiteTree', 1590, 0.48], ['windTower', 1730, 0.46], ['kiteTree', 1860, 0.38],
      ],
      top: 0x86bcb4, foot: 0xcfeac8, edge: 0xfffbe0,
    },
    mist: 0xe4f6dc, close: 'grass', weather: clear,
    motes: [{ kind: 'float', colors: [0xffffff, 0xfff6cc], count: 20 }, { kind: 'fall', colors: [0xffd4dc, 0xfff2b8, 0xffffff], count: 18 }],
  },
  {
    // 竹骨谷：太阳从竹梢上漏下来，一林子嫩绿
    id: 'bamboo', from: 1980, to: 3500, track: 'litter', tint: 0xf4faf0,
    props: [
      ['bambooTall', 2040, 1], ['bambooPair', 2476, 0.98], ['bambooTall', 2914, 0.98], ['bambooPair', 3104, 1, true], ['bambooTall', 3372, 1.02, true], ['bambooPair', 3470, 1],
      ['kiteWorkshop', 2292, 0.98], ['fishFrame', 2738, 1], ['mothFrame', 3240, 1.02],
      ['splitBundles', 2516, 0.94], ['valleyRock', 2636, 0.86], ['splitBundles', 3034, 0.86, true], ['valleyRock', 3400, 1, true], ['valleyRock', 2080, 0.7],
    ],
    far: {
      list: [
        ['bambooTall', 80, 0.6], ['bambooPair', 250, 0.64], ['kiteWorkshop', 420, 0.46], ['bambooPair', 570, 0.62], ['valleyRock', 690, 0.6], ['bambooTall', 780, 0.62, true], ['bambooPair', 960, 0.64, true], ['bambooTall', 1120, 0.6],
      ],
      top: 0x8cc89c, foot: 0xd4f0c0, edge: 0xfcffd8,
    },
    mist: 0xe0f6d0, close: 'cane',
    weather: { ...clear, sky: [0x6cc0d4, 0xa8e0d0, 0xdcf6c8, 0xfffcd8], land: 0xe8ffe8, downs: 0, grove: 1, sun: [640, 84], calm: 0.12 },
    motes: [{ kind: 'fall', colors: [0xb8dc6c, 0xe4e088, 0x8cc864], count: 26 }, { kind: 'float', colors: [0xfffcd0, 0xf4ffc8], count: 22 }],
  },
  {
    // 悬索栈道：云在脚下，一线飞瀑，五色布幡
    id: 'cliff', from: 3500, to: 5020, track: 'plank', tint: 0xf4f8ff,
    props: [
      ['cliffPine', 3592, 1], ['cliffShrine', 3726, 0.98], ['cliffPavilion', 4860, 0.94], ['cliffPine', 4742, 0.9, true], ['bannerPole', 3820, 0.98], ['bannerPole', 4186, 0.96], ['bannerPole', 4604, 0.98],
      ['azalea', 3664, 0.86], ['azalea', 3962, 0.9, true], ['azalea', 4216, 0.94], ['azalea', 4576, 0.84, true], ['azalea', 4986, 0.9],
      ...[3540, 3780, 4020, 4260, 4500, 4740, 4980].map((x): Prop => ['chainPost', x, 0.8]),
    ],
    far: { list: [], top: 0x9cc4e0, foot: 0xe4f4fc, edge: 0xffffff },
    mist: 0xeef8ff, close: 'cloud',
    weather: { ...ridgeSky, sky: [0x2c80dc, 0x68b4f4, 0xb8e2fa, 0xffffff], sun: [250, 88], calm: 0.5 },
    motes: [{ kind: 'float', colors: [0xffffff, 0xe0f4ff], count: 26 }, { kind: 'fall', colors: [0xffb4c4, 0xffd8e0], count: 14 }],
  },
  {
    // 晒鸢场：正午，最亮。满场晒着素鸢和刚染好的绸
    id: 'yard', from: 5020, to: 6620, track: 'yard', tint: 0xfcfaf4,
    props: [
      ['dyeHouse', 5216, 1], ['dyeHouse', 6500, 0.98, true],
      ...[5424, 5704, 5984, 6264].map((x): Prop => ['dryPole', x, 1]),
      ['dyeVats', 5382, 0.9], ['stoneRoller', 5798, 0.96], ['kiteStack', 5574, 0.94], ['kiteStack', 6096, 0.9, true], ['dyeVats', 6330, 0.96, true], ['meadowFlowers', 5076, 0.9], ['foxtail', 5660, 0.7], ['meadowFlowers', 6420, 0.86], ['foxtail', 6596, 0.9],
    ],
    far: {
      list: [
        ['dyeHouse', 130, 0.46], ['kiteTree', 300, 0.42], ['dyeHouse', 470, 0.42, true], ['dryPole', 590, 0.56], ['windTower', 690, 0.48], ['kiteTree', 800, 0.46, true], ['dyeHouse', 950, 0.48], ['dryPole', 1060, 0.54], ['kiteTree', 1160, 0.44],
      ],
      top: 0x94bcd0, foot: 0xdceede, edge: 0xfffdf0,
    },
    mist: 0xf4f6e4, close: 'grass',
    weather: { ...clear, sky: [0x2c88e8, 0x6cbcf8, 0xb8e4fc, 0xfff8e4], sun: [590, 70], calm: 0.36 },
    motes: [{ kind: 'float', colors: [0xffffff, 0xfff4c8], count: 18 }, { kind: 'fall', colors: [0xffffff, 0xffe4b0], count: 12 }],
  },
  spineAct('spineA', 6620, 8160),
  spineAct('spineB', 8160, 9680),
  spineAct('spineC', 9680, 11200),
  {
    // 摘星台：云海之上，金光从地平线漫上来
    id: 'summit', from: 11200, to: 13200, track: 'star', tint: 0xfffaf2,
    props: [
      ['summitGate', 11344, 1], ...[11572, 11788, 12004, 12220, 12436, 12652, 12868].map((x): Prop => ['cloudRail', x, 0.98]),
      ['altarPole', 11481, 1], ['altarPole', 11822, 1.02], ['altarPole', 12179, 1.02], ['altarPole', 12542, 1.02], ['oldSpoolPost', 12004, 1.06], ['stoneCenser', 11612, 0.94], ['stoneCenser', 12404, 0.94],
    ],
    far: { list: [], top: 0xc4d0e8, foot: 0xfff0d4, edge: 0xffffff },
    mist: 0xfff4dc, close: 'cloud',
    weather: { ...ridgeSky, sky: [0x3888e4, 0x84c4f8, 0xf4e4c4, 0xffd890], land: 0xfff2e4, cloud: 0xfff4e0, sun: [668, 150], calm: 0.54 },
    motes: [{ kind: 'rise', colors: [0xffe08c, 0xfff4c8], count: 24 }, { kind: 'float', colors: [0xffffff, 0xffecb0], count: 20 }],
  },
]
const actAt = (x: number) => acts.find((act) => x < act.to) ?? acts[acts.length - 1]

/** 走近下一段时，天色提前这么远开始换 */
const BLEND = 300

function weatherAt(x: number): Weather {
  const i = acts.indexOf(actAt(x))
  const here = acts[i].weather
  const next = acts[i + 1]?.weather
  // 山脚、下路、上路之间隔着黑场，用不着过渡
  if (!next || i < 3) return here
  const t = clamp01((x - (acts[i].to - BLEND)) / BLEND)
  if (t === 0) return here
  const num = (a: number, b: number) => lerp(a, b, t)
  return {
    sky: [0, 1, 2, 3].map((k) => mixColor(here.sky[k], next.sky[k], t)) as Weather['sky'], land: mixColor(here.land, next.land, t), cloud: mixColor(here.cloud, next.cloud, t),
    sea: num(here.sea, next.sea), downs: num(here.downs, next.downs), grove: num(here.grove, next.grove), sun: [num(here.sun[0], next.sun[0]), num(here.sun[1], next.sun[1])], calm: num(here.calm, next.calm),
  }
}

/** 这一处平常多大风，0 到 1。草和布幡看它，山风的声音也看它 */
export const calmAt = (x: number) => weatherAt(x).calm

function drawSky(g: G, [top, high, low, foot]: Weather['sky']) {
  g.clear()
  g.fillGradientStyle(top, top, high, high, 1).fillRect(-20, -20, VIEW_W + 40, 160)
  g.fillGradientStyle(high, high, low, low, 1).fillRect(-20, 140, VIEW_W + 40, 130)
  g.fillGradientStyle(low, low, foot, foot, 1).fillRect(-20, 270, VIEW_W + 40, 130)
  g.fillStyle(foot, 1).fillRect(-20, 400, VIEW_W + 40, VIEW_H)
}

/** 晴天的积云：底是平的，顶上一团团往上鼓，朝着太阳的一边雪白 */
function cumulus(c: C, seed: number, count: number, line: number, size: number) {
  const roll = dice(seed)
  for (let n = 0; n < count; n++) {
    const [mid, base, s] = [((n + roll(0.2, 0.8)) * TILE) / count, line + roll(-46, 40), size * roll(0.62, 1.2)]
    const puffs = Array.from({ length: 11 }, (_, i) => {
      const u = (i / 10) * 2 - 1
      const high = (1 - u * u) * roll(0.7, 1.15)
      return { x: mid + u * s * 2.5, y: base - high * s * 0.92, r: s * (0.36 + high * 0.42) }
    })
    for (const shift of [-TILE, 0, TILE]) {
      if (mid + shift + s * 3.4 < 0 || mid + shift - s * 3.4 > TILE) continue
      const mass = (dx: number, dy: number, k: number) => {
        c.beginPath()
        for (const q of puffs) { c.moveTo(q.x + shift + dx + q.r * k, q.y + dy); c.arc(q.x + shift + dx, q.y + dy, q.r * k, 0, Math.PI * 2) }
        c.roundRect(mid + shift - s * 2.6 + dx, base - s * 0.3 + dy, s * 5.2, s * 0.42, s * 0.2)
      }
      c.save()
      // 底下切平
      c.beginPath()
      c.rect(-10, -200, TILE + 20, base + s * 0.12 + 200)
      c.clip()
      c.fillStyle = css(0xffffff)
      mass(0, 0, 1)
      c.fill()
      c.clip()
      c.fillStyle = down(c, base - s * 1.5, base + s * 0.12, [0, css(0xe8f4fc, 0)], [0.45, css(0xd4e8f8, 0.75)], [1, css(0xa4c8e8, 0.95)])
      mass(-s * 0.12, s * 0.16, 0.97)
      c.fill()
      for (const q of puffs) {
        const [x, y] = [q.x + shift + q.r * 0.24, q.y - q.r * 0.26]
        c.fillStyle = halo(c, x, y, q.r * 0.9, [0, css(0xffffff, 0.92)], [0.6, css(0xffffff, 0.4)], [1, css(0xffffff, 0)])
        c.fillRect(x - q.r, y - q.r, q.r * 2, q.r * 2)
      }
      c.restore()
    }
  }
}

/** 几缕横着的卷云，淡淡的 */
function wisps(c: C) {
  const roll = dice(83)
  for (let i = 0; i < 16; i++) {
    const [x, y, w, h] = [roll(0, TILE), roll(20, 200), roll(120, 330), roll(3, 8)]
    for (const shift of [-TILE, 0, TILE]) {
      c.save()
      c.translate(x + shift, y)
      c.rotate(-0.05)
      c.scale(w, h)
      c.fillStyle = halo(c, 0, 0, 1, [0, css(0xffffff, 0.62)], [0.5, css(0xffffff, 0.28)], [1, css(0xffffff, 0)])
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
  }
}

interface Down { y: number; amp: number; seed: number; lit: number; mid: number; foot: number; trees: number; size: number; homes?: number }

/** 一道起伏的草坡：受光的坡面嫩黄，背光的青，上面有梯田、圆树、白墙小屋和一条小路。左右接得上 */
function meadowHill(c: C, n: Down) {
  const roll = dice(n.seed)
  const [a, b, d] = [roll(0, 6), roll(0, 6), roll(0, 6)]
  const wave = (x: number) => Math.sin((x / TILE) * Math.PI * 4 + a) * 0.56 + Math.sin((x / TILE) * Math.PI * 10 + b) * 0.28 + Math.sin((x / TILE) * Math.PI * 22 + d) * 0.08
  const top = (x: number) => n.y - (wave(x) * 0.5 + 0.5) * n.amp
  const body = (drop: number) => { c.beginPath(); c.moveTo(-4, TALL + 10); for (let x = -4; x <= TILE + 4; x += 7) c.lineTo(x, top(x) + drop); c.lineTo(TILE + 4, TALL + 10); c.closePath() }
  c.save()
  body(0)
  c.fillStyle = down(c, n.y - n.amp, n.y + 70, [0, css(n.lit)], [0.5, css(n.mid)], [1, css(n.foot)])
  c.fill()
  c.clip()
  // 朝右上的坡面亮，朝左的暗
  for (let x = -4; x < TILE + 4; x += 8) {
    const slope = top(x + 14) - top(x - 14)
    c.fillStyle = slope > 0 ? css(0xfffbd0, Math.min(0.46, slope * 0.05)) : css(n.foot, Math.min(0.5, -slope * 0.055))
    c.beginPath(); c.moveTo(x, top(x) - 2); c.lineTo(x + 8.4, top(x + 8.4) - 2); c.lineTo(x - 26, TALL); c.lineTo(x - 34.4, TALL); c.fill()
  }
  // 梯田一样的等高线
  for (let k = 1; k < 9; k++) {
    c.strokeStyle = css(k % 2 ? 0xfcffd8 : n.foot, k % 2 ? 0.5 : 0.4)
    c.lineWidth = k % 2 ? 1.6 : 1.1
    c.beginPath()
    for (let x = -4; x <= TILE + 4; x += 10) c.lineTo(x, top(x) + k * (9 + k * 1.6) + Math.sin((x / TILE) * Math.PI * 14 + k) * 2.4)
    c.stroke()
  }
  c.restore()
  c.strokeStyle = css(0xfeffe0, 0.85)
  c.lineWidth = 2
  c.beginPath()
  for (let x = -4; x <= TILE + 4; x += 7) c.lineTo(x, top(x) + 0.8)
  c.stroke()
  const everywhere = (x: number, draw: (x: number) => void) => { for (const shift of [-TILE, 0, TILE]) if (x + shift > -60 && x + shift < TILE + 60) draw(x + shift) }
  for (let i = 0; i < n.trees; i++) {
    const [x, r, dy] = [roll(0, TILE), n.size * roll(0.6, 1.2), roll(0, 34)]
    const y = top(x) + dy
    everywhere(x, (u) => {
      c.fillStyle = css(n.foot, 0.5)
      c.beginPath(); c.ellipse(u - r * 0.5, y + 1, r * 1.1, r * 0.24, 0, 0, Math.PI * 2); c.fill()
      c.fillStyle = css(0x8c7460)
      c.fillRect(u - r * 0.1, y - r * 0.8, r * 0.2, r * 0.8)
      for (const [dx, up, k] of [[-0.5, 1, 0.66], [0.46, 1.06, 0.66], [0, 1.56, 0.8]]) {
        c.fillStyle = css(mixColor(n.foot, 0x3c8c5c, 0.5)); c.beginPath(); c.arc(u + dx * r, y - up * r, r * k, 0, Math.PI * 2); c.fill()
        c.fillStyle = css(mixColor(n.lit, 0x9cd474, 0.5)); c.beginPath(); c.arc(u + dx * r + r * 0.12, y - up * r - r * 0.12, r * k * 0.8, 0, Math.PI * 2); c.fill()
      }
    })
  }
  for (let i = 0; i < (n.homes ?? 0); i++) {
    const [x, s] = [((i + roll(0.2, 0.8)) * TILE) / n.homes!, n.size * roll(1.1, 1.6)]
    const y = top(x) + 13
    everywhere(x, (u) => {
      c.fillStyle = css(0xfffaec); c.fillRect(u - s, y - s, s * 2, s)
      c.fillStyle = css(0xd8ccb8); c.fillRect(u - s, y - s, s * 0.7, s)
      c.fillStyle = css(0x8c7468); c.fillRect(u - s * 0.2, y - s * 0.62, s * 0.4, s * 0.62)
      trace(c, [{ x: u - s * 1.34, y: y - s * 0.9 }, { x: u - s * 0.8, y: y - s * 1.6 }, { x: u + s * 0.8, y: y - s * 1.6 }, { x: u + s * 1.34, y: y - s * 0.9 }])
      c.fillStyle = css(0x7ca0b8); c.fill()
      c.fillStyle = css(0xe4f0f4); c.fillRect(u - s * 0.86, y - s * 1.68, s * 1.72, s * 0.16)
    })
  }
}

/** 一片竹海：远处的竿子又细又淡，头顶是连成片的叶 */
function thicket(c: C, seed: number, tone: { stem: [number, number]; leaf: [number, number, number] }, gap: number, half: number, low: number) {
  const roll = dice(seed)
  for (let i = 0; i * gap < TILE; i++) {
    const [x, bend, w] = [i * gap + roll(-gap, gap) * 0.4, roll(-26, 26), half * roll(0.7, 1.3)]
    for (const shift of [-TILE, 0, TILE]) {
      const u = x + shift
      if (u < -60 || u > TILE + 60) continue
      c.strokeStyle = down(c, 60, TALL, [0, css(tone.stem[0])], [1, css(tone.stem[1])])
      c.lineWidth = w
      c.beginPath(); c.moveTo(u, TALL); c.quadraticCurveTo(u, 240, u + bend, 30); c.stroke()
      c.fillStyle = css(0xfcffe0, 0.6)
      for (let y = 70 + (i % 5) * 9; y < TALL; y += 44) { const t = clamp01(1 - (y - 30) / 400); c.fillRect(u + bend * t * t - w * 0.6, y, w * 1.2, 1.6) }
    }
  }
  // 叶子一簇簇往下垂，越往上越密
  for (let i = 0; i < 1300; i++) {
    const [x, y] = [roll(0, TILE), low * roll() ** 1.7 - 16]
    const [a, len] = [roll(0.3, 2.84), roll(9, 22)]
    c.fillStyle = css(tone.leaf[Math.floor(roll(0, 3))], 0.86)
    for (const shift of [-TILE, 0, TILE]) {
      if (x + shift < -30 || x + shift > TILE + 30) continue
      c.save()
      c.translate(x + shift, y)
      c.rotate(a)
      c.beginPath(); c.ellipse(len / 2, 0, len / 2, len * 0.13, 0, 0, Math.PI * 2); c.fill()
      c.restore()
    }
  }
}

/** 从竹梢或云缝里斜斜照下来的光 */
function beams({ scene, shelf }: Easel) {
  const { layer } = shelf(0.12)
  const list = [120, 390, 700, 960, 1240].map((x, i) => {
    const wide = 90 + hash(i * 3) * 80
    return canvasImage(scene, `ridge-beam-${i}`, wide + 210, VIEW_H, 0.4, (c) => {
      c.save()
      trace(c, [{ x: 190, y: -10 }, { x: 190 + wide * 0.6, y: -10 }, { x: wide, y: VIEW_H }, { x: 0, y: VIEW_H }])
      c.fillStyle = down(c, 0, VIEW_H, [0, css(0xfffbd4, 0.62)], [0.6, css(0xfff8c0, 0.26)], [1, css(0xfff8c0, 0)])
      c.filter = 'blur(7px)'
      c.fill()
      c.restore()
    }).setX(x).setBlendMode('ADD')
  })
  layer.add(list)
  return (time: number, alpha: number) => {
    layer.setVisible(alpha > 0.01)
    list.forEach((image, i) => image.setAlpha(alpha * (0.5 + 0.34 * Math.sin(time * 0.011 + i * 1.8))))
  }
}

/** 天边放着的方鸢和八角鸢。颜色洗得很淡，只跟着风飘，不会当成妖怪 */
function farKites({ scene, shelf }: Easel) {
  const { layer } = shelf(0.07)
  const g = scene.add.graphics()
  layer.add(g)
  const list = Array.from({ length: 13 }, (_, i) => {
    const image = makePart(scene, i % 2 ? 'farKiteSquare' : 'farKiteOct')
    const k = 0.44 + hash(i * 3.1) * 0.42
    image.setScale(image.scaleX * k, image.scaleY * k).setAlpha(0.9)
    layer.add(image)
    return { image, k, x: 60 + i * 146 + hash(i * 7) * 60, y: 74 + hash(i * 5) * 128, seed: i * 1.7 }
  })
  let lean = 0
  return (time: number, wind: number, alpha: number) => {
    layer.setAlpha(alpha).setVisible(alpha > 0.01)
    lean = lerp(lean, wind, 0.03)
    g.clear()
    for (const { image, k, x, y, seed } of list) {
      const [cx, cy] = [x + Math.sin(time * 0.012 + seed) * 12 + lean * 30, y + Math.sin(time * 0.019 + seed * 2) * 9 - Math.abs(lean) * 10]
      image.setPosition(cx, cy).setRotation(Math.sin(time * 0.02 + seed) * 0.12 + lean * 0.3)
      // 尾巴朝下风拖着，线斜斜地牵到地上
      let [px, py] = [cx, cy + 20 * k]
      for (let i = 1; i <= 9; i++) {
        const [nx, ny] = [cx + lean * i * 5.4 * k + Math.sin(time * 0.06 - i * 0.7 + seed) * i * 0.9 * k, cy + (20 + i * 7.4 * (1 - Math.abs(lean) * 0.4)) * k]
        g.lineStyle(2.4 * k, 0xffa88c, 0.85 * (1 - i / 14)).lineBetween(px, py, nx, ny)
        ;[px, py] = [nx, ny]
      }
      g.lineStyle(0.9, 0xffffff, 0.55).lineBetween(cx, cy, cx - 90 - lean * 60, 400)
    }
  }
}

/** 贴着镜头掠过的近景：草、竹叶、云絮。虚着焦，只占画面下沿 */
function closeUps({ scene, stage, near }: Easel) {
  const factor = 1.5
  const { layer } = near(factor)
  const paint: Record<RidgeAct['close'], (c: C, roll: (a?: number, b?: number) => number) => void> = {
    grass(c, roll) {
      c.fillStyle = c.strokeStyle = down(c, 10, 150, [0, css(0x8ccc68, 0.92)], [0.5, css(0x4c9c5c, 0.94)], [1, css(0x2f7450, 0.96)])
      for (let k = 0; k < 17; k++) {
        const u = 36 + roll(0, 290)
        const [bend, tall] = [(u - 180) * 0.24 + roll(-10, 34), roll(40, 96) * (1 - Math.abs(u - 180) / 320)]
        c.beginPath(); c.moveTo(u - 6, 152); c.quadraticCurveTo(u + bend * 0.2 - 4, 150 - tall * 0.7, u + bend, 150 - tall); c.quadraticCurveTo(u + bend * 0.2 + 7, 150 - tall * 0.5, u + 7, 152); c.fill()
      }
      for (let k = 0; k < 5; k++) {
        const [x, tall] = [roll(70, 290), roll(76, 118)]
        c.lineWidth = 2.6
        c.beginPath(); c.moveTo(x, 152); c.quadraticCurveTo(x + 2, 150 - tall * 0.6, x + 18, 150 - tall); c.stroke()
        c.save(); c.fillStyle = css(0xe8d484, 0.94); c.beginPath(); c.ellipse(x + 23, 142 - tall, 5.4, 16, 0.42, 0, Math.PI * 2); c.fill(); c.restore()
      }
    },
    cane(c, roll) {
      for (let k = 0; k < 34; k++) {
        const [x, y, a, len] = [roll(30, 330), roll(74, 150), roll(-0.5, 0.5) + (k % 2 ? 0 : Math.PI), roll(40, 78)]
        c.fillStyle = css([0x9cd468, 0x5cac5c, 0x3c8854][k % 3], 0.92)
        c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.ellipse(len / 2, 0, len / 2, len * 0.12, 0, 0, Math.PI * 2); c.fill(); c.restore()
      }
    },
    cloud(c, roll) {
      for (let k = 0; k < 11; k++) {
        const [x, y, r] = [roll(60, 300), roll(110, 150), roll(34, 66)]
        c.fillStyle = halo(c, x, y, r, [0, css(0xffffff, 0.72)], [0.55, css(0xffffff, 0.36)], [1, css(0xffffff, 0)])
        c.fillRect(x - r, y - r, r * 2, r * 2)
      }
    },
  }
  for (let i = 0; ; i++) {
    const at = i * 520 + hash(i * 3.7) * 190 - 60
    const x = ((at + 180 - VIEW_W / 2) / factor + VIEW_W / 2) / ZOOM
    if (x > stage.width) break
    const { close } = actAt(x)
    layer.add(canvasImage(scene, `ridge-close-${close}-${i % 3}`, 360, 150, 0.5, (c) => paint[close](c, dice(210 + (i % 3)))).setPosition(at, (close === 'cloud' ? 404 : 420) + hash(i * 5.1) * 22))
  }
}

/** 布景摆好以后才有东西可动。换关时重新建，旧的随图层一起清掉 */
let life: RidgeLife | null = null

/** 第四关：大晴天的山岭。放鸢坡、竹骨谷、悬索栈道、晒鸢场、追风脊、摘星台，六处各有各的布景和地面 */
export const ridge: Scenery = {
  backdrop(easel) {
    const { sky, shelf } = easel
    const air = shelf(0)
    const sun = orb(easel, air, 'ridge-sun', 38, 0xfff0a8, 0xffffff)
    // 云自己会飘，往两头各多铺一张
    const heaps = [
      { key: 'ridge-wisps', factor: 0.012, pace: 0.05, detail: 0.8, paint: wisps },
      { key: 'ridge-cumulus-far', factor: 0.02, pace: 0.09, detail: 1.25, paint: (c: C) => cumulus(c, 37, 6, 292, 32) },
      { key: 'ridge-cumulus-near', factor: 0.04, pace: 0.17, detail: 1.25, paint: (c: C) => cumulus(c, 59, 4, 186, 50) },
    ].map(({ key, factor, pace, detail, paint }) => {
      const { layer, width } = shelf(factor)
      const list: Phaser.GameObjects.Image[] = []
      for (let x = 0; x < width + TILE * 2; x += TILE) list.push(canvasImage(easel.scene, key, TILE, TALL, detail, paint))
      layer.add(list)
      return { list, pace, at: 0 }
    })
    const far = tile(easel, shelf(0.05), 'ridge-far', 1.5, (c) => {
      peaks(c, TILE, { seed: 43, count: 9, base: 408, height: [84, 196], width: [170, 330], top: 0x92bee0, foot: 0xd8eef8, lit: 0xf6fcff, shade: 0x78a8d4, temple: 4 })
      dissolve(c, TILE, 300, 396)
    })
    const kites = farKites(easel)
    const mid = tile(easel, shelf(0.12), 'ridge-mid', 1.5, (c) => {
      peaks(c, TILE, { seed: 52, count: 7, base: 430, height: [90, 188], width: [200, 360], top: 0x7cc0ac, foot: 0xc4e8d4, lit: 0xf0fcd4, shade: 0x5498a0, pines: [6, 15] })
      dissolve(c, TILE, 330, 424)
    })
    const downs = [
      tile(easel, shelf(0.2), 'ridge-downs-far', 1.5, (c) => { meadowHill(c, { y: 392, amp: 78, seed: 91, lit: 0xd4ec9c, mid: 0xa0d494, foot: 0x74b89c, trees: 34, size: 8, homes: 4 }); dissolve(c, TILE, 418, 470) }),
      tile(easel, shelf(0.34), 'ridge-downs-near', 1.5, (c) => meadowHill(c, { y: 428, amp: 64, seed: 97, lit: 0xdcf490, mid: 0x98d46c, foot: 0x5cac74, trees: 26, size: 13, homes: 2 })),
    ]
    const grove = [
      tile(easel, shelf(0.18), 'ridge-grove-far', 1.25, (c) => thicket(c, 131, { stem: [0xd0ecc0, 0xb4e0b0], leaf: [0xdcf4bc, 0xc0e8ac, 0xa8dcac] }, 23, 5, 250)),
      tile(easel, shelf(0.36), 'ridge-grove-near', 1.25, (c) => thicket(c, 137, { stem: [0xb4e08c, 0x90cc80], leaf: [0xd8f490, 0xa4d874, 0x78bc74] }, 47, 9, 150)),
    ]
    const sea = [
      tile(easel, shelf(0.16), 'ridge-sea-far', 1.25, (c) => { cloudSea(c, TILE, 366, 22, 151, 0xffffff, 0xe0f0fc, 0xb4d4f0); dissolve(c, TILE, 396, 452) }),
      tile(easel, shelf(0.3), 'ridge-sea-near', 1.25, (c) => cloudSea(c, TILE, 412, 32, 157, 0xffffff, 0xecf6ff, 0xc0dcf4)),
    ]
    const shafts = beams(easel)
    silhouettes(easel, 'ridge', acts)
    const motes = drift(easel, acts)
    closeUps(easel)
    const images = (layer: Phaser.GameObjects.Container) => layer.list as Phaser.GameObjects.Image[]
    let air0 = 0
    let last = 0
    return {
      draw({ time, cameraX, wind }: Frame) {
        const w = weatherAt((cameraX + VIEW_W / 2) / ZOOM)
        drawSky(sky, w.sky)
        sun(w.sun[0], w.sun[1], 1)
        // 平常也有一点往右的微风，阵风来了才真的刮起来
        const goal = wind === 0 ? w.calm * (0.8 + 0.2 * Math.sin(time * 0.013)) : wind
        air0 = Math.abs(goal - air0) > 1.6 ? goal : lerp(air0, goal, 0.07)
        const passed = Math.min(6, Math.max(0, time - last))
        last = time
        for (const n of heaps) {
          n.at = (((n.at + n.pace * passed * (1 + air0 * 2.4)) % TILE) + TILE) % TILE
          n.list.forEach((image, i) => image.setX((i - 1) * TILE + n.at).setTint(w.cloud))
        }
        for (const layer of [far, mid]) for (const image of images(layer)) image.setTint(w.land)
        mid.setAlpha(1 - w.grove * 0.7)
        for (const [set, k] of [[downs, w.downs], [grove, w.grove], [sea, w.sea]] as const) for (const layer of set) layer.setAlpha(k).setVisible(k > 0.01)
        for (const layer of sea) for (const image of images(layer)) image.setTint(w.cloud)
        kites(time, air0, 1 - w.grove)
        shafts(time, Math.max(w.grove, 0.16))
        motes(time, cameraX)
        life?.draw(time, cameraX, air0)
      },
    }
  },
  props(scene, layer, stage) {
    life = furnish(scene, layer, stage)
  },
}

/** 崖上的一面山壁：石头是暖白的，几处岩台垂着草 */
function bluff(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, x: number, w: number, tall: number, seed: number) {
  layer.add(canvasImage(scene, `ridge-bluff-${x}`, w + 40, tall + 30, 1.6, (c) => {
    c.translate(20, tall)
    const roll = dice(seed)
    const rows = 7
    const edge = (dir: 1 | -1) => Array.from({ length: rows + 1 }, (_, i) => ({ x: (dir < 0 ? 0 : w) + dir * roll(-26, 12) - dir * (i / rows) * w * 0.12, y: 12 - (tall * i) / rows }))
    const [left, right] = [edge(-1), edge(1)]
    crag(c, [...left, ...right.reverse()], { top: 0xf0ecdc, foot: 0xb8c4c8, lit: 0xffffff, shade: 0x8ca4b4 }, seed)
    for (let i = 0; i < 4; i++) ledge(c, w * roll(0.16, 0.84), -tall * (0.24 + i * 0.2) + roll(-14, 14), roll(56, 104), seed + i * 5, 0xdcf08c, 0x90c86c, 0x589c78)
    c.globalCompositeOperation = 'destination-out'
    c.fillStyle = down(c, -tall - 10, -tall + 90, [0, css(0, 1)], [1, css(0, 0)])
    c.fillRect(-40, -tall - 20, w + 80, 120)
  }).setPosition(x - 20, -tall).setAlpha(0.9))
}

/** 栈道外侧的铁索：一节节链环，从一根石桩荡到下一根 */
function chains(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, posts: number[]) {
  const g = scene.add.graphics()
  layer.add(g)
  for (let i = 1; i < posts.length; i++) {
    const [a, b] = [posts[i - 1] + 9, posts[i] - 9]
    for (let k = 0; k <= 22; k++) {
      const t = k / 22
      const [x, y] = [lerp(a, b, t), -38 + Math.sin(t * Math.PI) * 20]
      const flat = k % 2 === 0
      g.lineStyle(3.8, 0x43566c, 1).strokeEllipse(x, y, flat ? 13 : 9, flat ? 6.4 : 4)
      g.lineStyle(1.5, 0xc4d4e4, 1).strokeEllipse(x, y - 0.6, flat ? 12 : 8, flat ? 5.4 : 3)
    }
  }
}

function furnish(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, stage: StageDef) {
  const alive = new RidgeLife(scene, layer)
  // 飞瀑从两面山壁当中落下来
  for (const [x, w, tall, seed] of [[3500, 250, 330, 5], [4214, 150, 400, 11], [4404, 170, 380, 17], [4800, 270, 340, 23]]) bluff(scene, layer, x, w, tall, seed)
  alive.fall(4388, 58, -372, 6)
  // 先摆会被布挡住的，再摆挂着的布和绸
  acts.forEach(({ from, to, props, tint, id }, i) => {
    const crate = scene.add.container(0, 0)
    layer.add(crate)
    alive.adopt(props, plant(scene, crate, props, tint, id === 'bamboo' ? 0.86 : 1), crate)
    // 山脚、下路、上路隔着黑场，邻居的树不能从边上露进来
    if (i < 3) alive.wall(crate, from, to)
  })
  chains(scene, layer, [3540, 3780, 4020, 4260, 4500, 4740, 4980])
  alive.mount()
  const { red, blue, yellow, green, white, raw, rose } = dyes
  alive.washing(5424, 5704, -206, [[0.16, 46, 118, blue], [0.36, 46, 126, raw], [0.84, 48, 116, rose]], [[0.6, 1, true]])
  alive.washing(5704, 5984, -207, [[0.13, 46, 122, yellow], [0.86, 46, 120, green]], [[0.36, 1.06, false], [0.62, 1, true]])
  alive.washing(5984, 6264, -206, [[0.16, 48, 118, red], [0.64, 46, 128, white], [0.85, 46, 114, blue]], [[0.4, 1, false]])
  groundMist(scene, layer, 'ridge', acts)
  for (const platform of stage.platforms) scaffold(scene, layer, platform, actAt(platform.x + platform.w / 2).track)
  layTrail(scene, layer, stage, acts)
  return alive
}
