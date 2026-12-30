import type { Part } from './pen'
import { aura, canopy, DETAIL, EDGE, fern, flow, gradient, hueAcross, ink, limb, MOON, mound, poly, q, r1, roll, slab, span, wash, type Hue, type Joint, type Pt } from './scenic'

/**
 * 缠藤谷的布景。花妖是一朵会动的紫花，所以这里只有树、根和灯笼果，不画贴地的大花
 */
const wood: Hue = ['#a996c0', '#5c4a76', '#241a44']
const leaf: Hue = ['#a89cf0', '#54429c', '#241a58']
const NIGHT = 'vineMoss'
const night = gradient(NIGHT, [[0, '#9d8ae0'], [0.5, '#54429a'], [1, '#2a2058']])

/** 垂下来的一根藤，两边错开长着叶，末梢可以挂一枚灯笼果 */
function vine(x: number, y: number, len: number, sway: number, seed: number, fruit = false) {
  const at = (t: number): Pt => [x + Math.sin(t * 2.6 + seed) * sway, y + len * t]
  const line = flow(Array.from({ length: 6 }, (_, i) => at(i / 5)))
  const leaves = Array.from({ length: Math.round(len / 9) }, (_, i) => {
    const [px, py] = at((i + 0.6) / Math.round(len / 9))
    const dir = i % 2 ? 1 : -1
    const size = span(seed + i, 3.6, 6)
    return `<path d="M0,0 C${r1(size * 0.5)},${r1(-size * 0.7)} ${r1(size * 1.3)},${r1(-size * 0.4)} ${r1(size * 1.7)},${r1(size * 0.5)} C${r1(size)},${r1(size * 0.8)} ${r1(size * 0.3)},${r1(size * 0.6)} 0,0Z" transform="translate(${q(px, py).replace(',', ' ')}) scale(${dir} 1)" fill="${roll(seed + i * 3) > 0.5 ? '#8476d4' : '#4c3f94'}"/>`
  }).join('')
  const [ex, ey] = at(1)
  return ink(line, '#2f2458', 3) + ink(line, '#6f5fae', 1.3) + leaves + (fruit ? lantern(ex, ey + 1, 8) : '')
}

/** 灯笼果：半透的壳里亮着一点光 */
const lantern = (x: number, y: number, s: number) => `<circle cx="${r1(x)}" cy="${r1(y + s)}" r="${r1(s * 3.2)}" fill="url(#vineLight)"/>
  ${slab(`M${q(x, y)}C${q(x + s * 1.1, y + s * 0.2)} ${q(x + s * 1.1, y + s * 1.5)} ${q(x, y + s * 2.3)}C${q(x - s * 1.1, y + s * 1.5)} ${q(x - s * 1.1, y + s * 0.2)} ${q(x, y)}Z`, '#ff9c4c', 1.3)}
  ${wash(`M${q(x, y + s * 0.5)}C${q(x + s * 0.6, y + s * 0.7)} ${q(x + s * 0.5, y + s * 1.5)} ${q(x, y + s * 1.9)}C${q(x - s * 0.5, y + s * 1.5)} ${q(x - s * 0.6, y + s * 0.7)} ${q(x, y + s * 0.5)}Z`, '#fff3b8', 0.95)}
  ${ink(`M${q(x, y)}Q${q(x + s * 0.7, y + s * 1.1)} ${q(x, y + s * 2.3)}M${q(x, y)}Q${q(x - s * 0.7, y + s * 1.1)} ${q(x, y + s * 2.3)}`, '#b8542c', 1, 0.8)}`
const light = aura('vineLight', '#ffb45c', 0.7)

/** 缠在柱子或树干上的一圈圈藤 */
const coil = (x: number, half: number, from: number, to: number, turns: number, width: number) => Array.from({ length: turns }, (_, i) => {
  const [a, b] = [from + ((to - from) * i) / turns, from + ((to - from) * (i + 0.8)) / turns]
  const d = `M${q(x - half - 3, a)}C${q(x - half * 0.3, a + 5)} ${q(x + half * 0.5, b + 9)} ${q(x + half + 3, b)}`
  return ink(d, EDGE, width + 3) + ink(d, '#5d4a94', width) + ink(d, '#a596e4', width * 0.34, 0.8)
}).join('')

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 老榕：几股树干拧在一起，垂着气根和灯笼果 */
  banyan: {
    box: [-172, -330, 350, 338],
    body: `<defs>${night}${light}</defs>
      ${canopy('byBack', [[-96, -206, 38], [-36, -232, 46], [44, -236, 46], [104, -204, 36]], ['#5a4aa0', '#352a70', '#1c1548'], 61, '#8f86dc')}
      ${limb([[-44, 4, 13], [-26, -40, 11], [-24, -96, 10], [-40, -148, 8], [-74, -190, 5]], wood)}
      ${limb([[52, 4, 14], [30, -42, 12], [28, -100, 10], [48, -150, 8], [84, -192, 5]], wood)}
      ${limb([[-14, 5, 17], [4, -44, 14], [-8, -104, 13], [6, -160, 10], [0, -214, 6]], wood)}
      ${limb([[22, 5, 12], [12, -30, 10], [16, -84, 9], [-4, -134, 8], [18, -186, 5]], wood)}
      ${limb([[-40, 2, 9], [-68, -6, 6], [-92, 4, 3]], wood)}${limb([[50, 2, 9], [78, -7, 6], [104, 4, 3]], wood)}
      ${vine(-118, -176, 92, 5, 3, true)}${vine(-92, -168, 58, 4, 7)}${vine(-58, -166, 74, 4, 11, true)}${vine(68, -168, 62, 4, 14)}${vine(96, -170, 100, 5, 19, true)}${vine(126, -172, 66, 4, 23)}${vine(144, -178, 82, 4, 29, true)}
      ${canopy('byLeaf', [[-140, -204, 28], [-112, -236, 38], [-60, -268, 44], [0, -284, 44], [58, -270, 42], [112, -240, 38], [146, -206, 28], [-78, -208, 28], [-24, -222, 30], [34, -222, 30], [88, -208, 28]], leaf, 7, MOON)}
      ${mound(-30, 36, 13, NIGHT)}${mound(56, 24, 9, NIGHT)}`,
  },
  /** 拱出地面的大树根，像一道门 */
  rootArch: {
    box: [-138, -176, 280, 184],
    body: (() => {
      const span1: Joint[] = [[-104, 6, 22], [-94, -58, 17], [-58, -118, 15], [0, -142, 14], [56, -116, 13], [92, -58, 14], [108, 6, 19]]
      return `<defs>${night}${light}</defs>${limb([[-76, 6, 12], [-66, -48, 9], [-30, -98, 8], [22, -112, 7], [66, -74, 7], [78, 6, 10]], ['#7a6a9c', '#43345c', '#1c1438'])}
        ${limb(span1, wood, 1.9)}${limb([[92, -62, 8], [120, -84, 5], [132, -112, 2]], wood)}${limb([[-92, -60, 8], [-116, -72, 5], [-130, -66, 2.4]], wood)}
        ${vine(-40, -112, 64, 4, 5, true)}${vine(-14, -124, 44, 3, 9)}${vine(18, -122, 78, 4, 13, true)}${vine(48, -104, 40, 3, 17)}
        ${slab('M-84,-100 C-70,-134 -30,-160 6,-159 C36,-158 58,-144 68,-126 C58,-124 54,-132 46,-134 C42,-122 32,-126 28,-140 C18,-128 6,-130 2,-144 C-10,-128 -24,-130 -28,-140 C-34,-118 -48,-118 -52,-128 C-58,-108 -74,-96 -84,-100Z', NIGHT, 1.4)}
        ${mound(-104, 32, 14, NIGHT)}${mound(108, 30, 12, NIGHT)}`
    })(),
  },
  /** 断了的雕花石柱，被藤缠得死死的 */
  vinePillar: {
    box: [-84, -216, 168, 224],
    body: `<defs>${night}${light}${hueAcross('vpStone', ['#d9d4ee', '#8078a2', '#352c58'])}</defs>
      ${slab('M-34,6 L-32,-10 L32,-10 L34,6Z', 'vpStone', 1.7)}${slab('M-27,-10 L-25,-22 L25,-22 L27,-10Z', 'vpStone', 1.7)}
      ${slab('M-19,-22 L-18,-190 L-8,-182 L-2,-196 L8,-186 L14,-200 L18,-192 L19,-22Z', 'vpStone', 1.8)}
      ${ink('M-9,-28 L-9,-176 M2,-28 L2,-184 M12,-28 L12,-188', '#352c58', 1.4, 0.5)}${ink('M16,-28 L15,-190', MOON, 2, 0.6)}
      ${coil(0, 19, -178, -34, 5, 6)}
      ${vine(-22, -160, 58, 4, 3)}${vine(24, -128, 66, 4, 8, true)}${vine(-24, -84, 46, 3, 14, true)}
      ${[[-20, -150], [22, -116], [-18, -92], [20, -62], [-22, -44]].map(([x, y], i) => `<path d="M0,0 C6,-9 17,-6 20,4 C12,8 5,7 0,0Z" transform="translate(${x} ${y}) scale(${i % 2 ? 1 : -1} 1)" fill="${i % 2 ? '#8476d4' : '#54479c'}" stroke="${EDGE}" stroke-width="1.1"/>`).join('')}
      ${mound(-14, 32, 13, NIGHT)}${mound(26, 20, 8, NIGHT)}`,
  },
  /** 一丛灯笼果，枝条被压弯了 */
  lanternBush: {
    box: [-84, -112, 172, 118],
    body: `<defs>${night}${light}</defs>
      ${[[-52, -34, 0.9], [-30, -66, 1], [2, -84, 1.1], [34, -62, 1], [54, -30, 0.9]].map(([x, y, s], i) => {
        const line = flow([[0, 4], [x * 0.3, y * 0.72 - 8], [x * 0.8, y - 14], [x, y - 2]])
        return ink(line, '#241a44', 3.4) + ink(line, '#6f5fae', 1.6) + [0.35, 0.6, 0.8].map((t, k) => `<ellipse cx="${r1(x * t)}" cy="${r1((y - 12) * Math.sin(t * 1.7))}" rx="8" ry="3.6" transform="rotate(${(i - 2) * 24 + (k % 2 ? 40 : -40)} ${r1(x * t)} ${r1((y - 12) * Math.sin(t * 1.7))})" fill="${(i + k) % 2 ? '#8476d4' : '#4c3f94'}" stroke="${EDGE}" stroke-width="1"/>`).join('') + lantern(x, y, 7 * s)
      }).join('')}${mound(0, 34, 12, NIGHT)}`,
  },
  /** 夜里的蕨 */
  nightFern: {
    box: [-56, -60, 112, 66],
    body: fern(0, 4, 48, 51, '#8f84dc', '#4a3d90'),
  },
  /** 盘成一团的荆棘 */
  bramble: {
    box: [-88, -78, 176, 86],
    body: (() => {
      const loops: Joint[][] = [
        [[-78, 6, 5], [-66, -34, 5], [-30, -58, 4.4], [4, -36, 4], [-4, -4, 4], [-30, 5, 3]],
        [[80, 6, 5], [70, -30, 5], [36, -52, 4.4], [2, -40, 4], [6, -8, 4], [34, 4, 3]],
        [[-46, 6, 4], [-26, -42, 4], [16, -68, 4], [50, -44, 3.6], [58, -10, 3]],
      ]
      const thorns = loops.flatMap((loop, n) => loop.slice(0, -1).flatMap(([x, y], i) => [0.3, 0.75].map((t) => {
        const [bx, by] = loop[i + 1]
        const [px, py] = [x + (bx - x) * t, y + (by - y) * t]
        const a = Math.atan2(by - y, bx - x) + (roll(n * 9 + i + t) > 0.5 ? 1 : -1) * 1.3
        return slab(poly([[px + Math.cos(a) * 12, py + Math.sin(a) * 12], [px + Math.cos(a + 1.5) * 3, py + Math.sin(a + 1.5) * 3], [px + Math.cos(a - 1.5) * 3, py + Math.sin(a - 1.5) * 3]]), '#8d7cba', 1)
      }))).join('')
      return `<defs>${night}</defs>${thorns}${loops.map((loop) => limb(loop, wood, 1.5)).join('')}${mound(-40, 30, 10, NIGHT)}${mound(38, 28, 9, NIGHT)}`
    })(),
  },
}

export const vinewood: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
