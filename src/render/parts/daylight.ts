import { flow, gradient, hueAcross, hueDown, ink, limb, poly, q, r1, roll, slab, span, wash, type Hue, type Joint, type Pt } from './scenic'

/**
 * 纸鸢岭布景共用的画法。大晴天里的东西颜色亮、影子淡，描边用青灰，不用前几关的深紫，
 * 不然一片明亮里全是黑框，站在前面的角色反而不显眼
 */
export const RIM = '#3a5068'
/** 晴天的亮边 */
export const NOON = '#fffbe6'

export const straw: Hue = ['#ffeeb4', '#e8c06c', '#b07f42']
export const wood: Hue = ['#efc79a', '#bb865c', '#7c5444']
export const plaster: Hue = ['#fffdf4', '#f1e8d2', '#cfc0a2']
export const slate: Hue = ['#b4cbda', '#7698b0', '#4b6a84']
export const marble: Hue = ['#fbf8ee', '#d3d3c8', '#979fa6']
export const leaf: Hue = ['#dbf394', '#8ccb62', '#4b9458']
export const cane: Hue = ['#dcf093', '#93cb60', '#4d8f52']
export const dry: Hue = ['#f8e2a4', '#d3a960', '#94703e']
export const scarlet: Hue = ['#ffb08c', '#e9674a', '#b03e34']
export const sky: Hue = ['#cdeefc', '#7cbde6', '#4384b8']

export const sl = (d: string, fill: string, width = 1.4) => slab(d, fill, width, RIM)
export const stick = (joints: Joint[], hue: Hue, width = 1.3) => limb(joints, hue, width, RIM)

/** 一根直竿：左暗右亮，隔一段一道节 */
export function pole(x: number, top: number, foot: number, half: number, [lit, mid, dark]: Hue, knots = 0): string {
  const body = `M${q(x - half, foot)}L${q(x - half * 0.86, top)}L${q(x + half * 0.86, top)}L${q(x + half, foot)}Z`
  let out = sl(body, mid, 1.3)
    + wash(`M${q(x - half, foot)}L${q(x - half * 0.86, top)}L${q(x - half * 0.2, top)}L${q(x - half * 0.24, foot)}Z`, dark, 0.5)
    + wash(`M${q(x + half * 0.28, foot)}L${q(x + half * 0.24, top)}L${q(x + half * 0.72, top)}L${q(x + half * 0.84, foot)}Z`, lit, 0.72)
  for (let i = 1; i <= knots; i++) {
    const y = foot + ((top - foot) * i) / (knots + 1)
    out += ink(`M${q(x - half * 1.1, y)}Q${q(x, y + half * 0.5)} ${q(x + half * 1.1, y)}`, dark, 1.6) + ink(`M${q(x - half * 0.6, y + 1.8)}Q${q(x, y + 2.4)} ${q(x + half, y + 1.8)}`, lit, 1, 0.8)
  }
  return out
}

/** 茅草顶：一层压着一层，下沿参差不齐。from 到 to 是屋檐，peak 是屋脊的两头 */
export function thatch(id: string, eave: [number, number, number], peak: [number, number, number], seed: number, layers = 3): string {
  const [from, to, low] = eave
  const [a, b, high] = peak
  const [lit, mid, dark] = straw
  let out = `<defs>${hueDown(id, straw)}</defs>`
  for (let n = layers - 1; n >= 0; n--) {
    // 从最下面一层往上叠，每一层的下沿都戳出一撮撮草梢
    const t1 = (layers - n) / layers
    const [l, r, y] = [a + (from - a) * t1, b + (to - b) * t1, high + (low - high) * t1]
    const tips: Pt[] = []
    const count = Math.max(8, Math.round((r - l) / 6))
    for (let i = 0; i <= count; i++) tips.push([r + ((l - r) * (i + (roll(seed + i * 7 + n) - 0.5) * (i % count ? 0.9 : 0))) / count, y + (i % 2 ? span(seed + i + n * 9, -4, 0) : span(seed + i * 3 + n * 40, 0, 7.5))])
    out = sl(`M${q(a, high)}L${q(b, high)}Q${q(b + (r - b) * 0.5, high + (y - high) * 0.42)} ${q(r, y)}${tips.map((v) => `L${q(...v)}`).join('')}Q${q(a + (l - a) * 0.5, high + (y - high) * 0.42)} ${q(a, high)}Z`, id, 1.4)
      + wash(`M${q(a, high)}L${q(a + (b - a) * 0.4, high)}L${q(l + (r - l) * 0.36, y - 2)}L${q(l, y)}Q${q(a + (l - a) * 0.5, high + (y - high) * 0.42)} ${q(a, high)}Z`, dark, 0.2)
      + Array.from({ length: Math.round((r - l) / 6) }, (_, i) => {
        const u = roll(seed + i * 7 + n * 90)
        const [x0, x1] = [a + (b - a) * u, l + (r - l) * u]
        const [k0, k1] = [0.35 + roll(seed + i) * 0.4, 0.8 + roll(seed + i * 5) * 0.18]
        return ink(`M${q(x0 + (x1 - x0) * k0, high + (y - high) * k0)}L${q(x0 + (x1 - x0) * k1, high + (y - high) * k1)}`, i % 3 ? dark : lit, 1.1, i % 3 ? 0.34 : 0.8)
      }).join('') + out
  }
  return `${out}${sl(`M${q(a - 7, high + 6)}Q${q((a + b) / 2, high - 9)} ${q(b + 7, high + 6)}L${q(b + 4, high + 11)}Q${q((a + b) / 2, high - 2)} ${q(a - 4, high + 11)}Z`, mid, 1.3)}${ink(`M${q(a - 3, high + 4)}Q${q((a + b) / 2, high - 7)} ${q(b + 4, high + 4)}`, lit, 1.8)}`
}

/** 一张垂着的布或纸：上沿平，下沿一点点起伏，中间有两道软褶 */
export function sheet(x: number, y: number, w: number, h: number, [lit, mid, dark]: Hue, id: string, seed: number): string {
  const [k1, k2] = [span(seed, -4, 4), span(seed + 1, -4, 4)]
  const d = `M${q(x, y)}L${q(x + w, y)}C${q(x + w + k1, y + h * 0.4)} ${q(x + w - k1, y + h * 0.7)} ${q(x + w + k2, y + h)}Q${q(x + w * 0.74, y + h - 5)} ${q(x + w * 0.5, y + h + 1)}T${q(x + k2, y + h)}C${q(x - k1, y + h * 0.7)} ${q(x + k1, y + h * 0.4)} ${q(x, y)}Z`
  return `<defs>${gradient(id, [[0, mid], [0.3, lit], [0.62, mid], [1, lit]], 'x1="0" y1="0" x2="1" y2=".16"')}</defs>${sl(d, id, 1.2)}`
    + ink(`M${q(x + w * 0.34, y + 3)}Q${q(x + w * 0.34 + k1, y + h * 0.5)} ${q(x + w * 0.32 + k2, y + h - 3)}M${q(x + w * 0.7, y + 3)}Q${q(x + w * 0.7 + k2, y + h * 0.5)} ${q(x + w * 0.72 + k2, y + h - 4)}`, dark, 1.5, 0.34)
}

/** 一只素方鸢或八角鸢，正中在 (x, y)。只用这两种，免得和沙燕、断线鸢看混 */
export function toyKite(x: number, y: number, r: number, sides: 4 | 8, [lit, mid, dark]: Hue, mark: string): string {
  const at = (k: number): Pt[] => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2 + (sides === 8 ? Math.PI / 8 : 0)
    return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * (sides === 4 ? 1.14 : 1)]
  })
  const [outer, inner] = [at(1), at(0.62)]
  const ribs = outer.slice(0, sides / 2).map((v, i) => `M${q(...v)}L${q(...outer[i + sides / 2])}`).join('')
  return sl(poly(outer), mid, 1.3) + wash(poly([outer[sides - 1], outer[0], [x, y]]), lit, 0.9) + wash(poly([outer[sides / 2], outer[sides / 2 - 1], [x, y]]), dark, 0.28)
    + wash(poly(inner), mark, 0.75) + ink(ribs, '#a9824e', 1.2, 0.8) + `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.17)}" fill="${lit}" stroke="${RIM}" stroke-width=".9"/>`
}

/** 垫在布景脚下的一圈草 */
export function skirt(from: number, to: number, seed: number, [lit, mid, dark]: Hue = leaf, tall = 13): string {
  let back = ''
  let front = ''
  for (let x = from, i = 0; x < to; x += 5.4, i++) {
    const [h, bend] = [tall * span(seed + i, 0.5, 1.15), span(seed + i * 3, -6, 7)]
    const d = `M${q(x - 2.2, 5)}Q${q(x + bend * 0.3 - 1, -h * 0.5)} ${q(x + bend, -h)}Q${q(x + bend * 0.4 + 2.4, -h * 0.4)} ${q(x + 2.6, 5)}Z`
    if (i % 3 === 0) front += d
    else back += d
  }
  return wash(back, dark, 0.95) + wash(front, mid, 1) + ink(Array.from({ length: Math.round((to - from) / 26) }, (_, i) => `M${q(from + 12 + i * 26, 2)}q2,-6 ${r1(span(seed + i * 9, 1, 7))},${r1(-tall * 0.8)}`).join(''), lit, 1.6, 0.9)
}

/** 几朵碎花 */
export const posies = (list: [x: number, y: number, r: number][], petal: string, core: string) => list.map(([x, y, r]) =>
  ink(`M${q(x, y)}Q${q(x + 1.5, y / 2)} ${q(x - 1, 4)}`, '#5aa05a', 1.2)
  + Array.from({ length: 5 }, (_, i) => `<circle cx="${r1(x + Math.cos(i * 1.257 - 0.5) * r * 0.62)}" cy="${r1(y + Math.sin(i * 1.257 - 0.5) * r * 0.62)}" r="${r1(r * 0.46)}" fill="${petal}"/>`).join('')
  + `<circle cx="${x}" cy="${y}" r="${r1(r * 0.34)}" fill="${core}"/>`).join('')

/** 圆滚滚的石头 */
export const boulder = (id: string, x: number, w: number, h: number, hue: Hue = marble) => {
  const d = `M${q(x - w, 6)}C${q(x - w * 1.08, -h * 0.4)} ${q(x - w * 0.72, -h * 0.94)} ${q(x - w * 0.2, -h * 0.96)}C${q(x + w * 0.2, -h * 1.12)} ${q(x + w * 0.72, -h * 0.86)} ${q(x + w * 0.86, -h * 0.46)}C${q(x + w * 1.1, -h * 0.2)} ${q(x + w, 0)} ${q(x + w, 6)}Z`
  return `<defs>${hueAcross(id, hue)}</defs>${sl(d, id)}${wash(`M${q(x - w, 6)}C${q(x - w * 1.08, -h * 0.4)} ${q(x - w * 0.72, -h * 0.94)} ${q(x - w * 0.2, -h * 0.96)}C${q(x - w * 0.5, -h * 0.5)} ${q(x - w * 0.36, -h * 0.2)} ${q(x - w * 0.3, 6)}Z`, hue[2], 0.32)}`
    + ink(`M${q(x - w * 0.1, -h * 0.93)}C${q(x + w * 0.3, -h * 1.04)} ${q(x + w * 0.66, -h * 0.8)} ${q(x + w * 0.78, -h * 0.46)}`, NOON, 2, 0.9) + ink(`M${q(x + w * 0.2, -h * 0.6)}l${r1(w * 0.14)},${r1(h * 0.2)}l${r1(-w * 0.1)},${r1(h * 0.16)}`, hue[2], 1.2, 0.8)
}

/** 一道软垂的绳 */
export const rope = (x0: number, y0: number, x1: number, y1: number, sag: number, color = '#a97f4e', width = 1.6) => ink(flow([[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2 + sag], [x1, y1]]), color, width)
