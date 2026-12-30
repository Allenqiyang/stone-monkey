import type { Part } from './pen'
import { across, aura, DETAIL, EDGE, fern, gradient, mossDef, mound, q, r1, rockDef, roll, SUN, type Hue } from './scenic'

/** 菇林的布景 */
// 菇伞童是青色的，所以青色只给参天的老菇用。矮菇和小菇换别的颜色，免得和妖怪认混
const teal: Hue = ['#8be6c4', '#2f8d90', '#1b4468']
const plum: Hue = ['#f3a9b4', '#a84f88', '#4c2a68']
const amber: Hue = ['#ffdc96', '#d98a4a', '#7c3d48']
const dusk: Hue = ['#c3c4f6', '#6466b4', '#312f72']
const lilac: Hue = ['#fff0fb', '#cf9ae0', '#6c4a9e']

interface Toadstool {
  /** 贴图里渐变的名字要各不相同 */
  id: string
  hue: Hue
  /** 伞沿离地多高，菌柄往哪边歪 */
  tall: number
  lean: number
  /** 伞的半宽、伞高，尖不尖 */
  cap: [half: number, high: number, point: number]
  /** 菌柄脚下和颈部的半宽 */
  stem: [foot: number, neck: number]
  seed: number
  ring?: boolean
}

const hues = (id: string, [lit, mid, dark]: Hue) => `
  <radialGradient id="${id}Cap" cx=".68" cy=".12" r="1.05"><stop offset="0" stop-color="${lit}"/><stop offset=".42" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
  ${gradient(`${id}Gill`, [[0, '#4a3358'], [0.55, '#a8788c'], [1, '#f0c4a8']])}
  ${gradient(`${id}Stem`, [[0, '#4d3b66'], [0.42, '#9a829c'], [0.8, '#dcbcae'], [1, '#ffe2c2']], across)}`

/** 伞面上斑点的大致位置：横向、高低、大小。画的时候再各自挪一点 */
const speckles: [u: number, v: number, big: number][] = [
  [-0.82, 0.24, 0.7], [-0.5, 0.2, 1.15], [-0.08, 0.26, 0.75], [0.34, 0.2, 1.25], [0.76, 0.26, 0.85],
  [-0.62, 0.55, 0.9], [-0.2, 0.56, 1.35], [0.22, 0.52, 0.6], [0.56, 0.58, 1], [-0.36, 0.86, 0.7], [0.16, 0.85, 1.05],
]

/** 一朵大菇：伞底露出菌褶，伞面上的斑点顺着弧面变扁 */
function toadstool({ id, hue, tall, lean, cap: [half, high, point], stem: [foot, neck], seed, ring }: Toadstool): string {
  const y = -tall
  const under = half * 0.21
  const top = y - high
  // 伞面的下沿往上拱，带一点起伏
  const rim = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * Math.PI
    return [lean + half * Math.cos(a), y - under * 0.82 * Math.sin(a)]
  })
  let hem = ''
  for (let i = 1; i < rim.length; i++) {
    const [ax, ay] = rim[i - 1]
    const [bx, by] = rim[i]
    hem += `Q${q((ax + bx) / 2, (ay + by) / 2 + 4.6 + roll(seed + i) * 3.4)} ${q(bx, by)}`
  }
  const rise = high * (1.02 - point * 0.34)
  const dome = `M${q(lean - half, y)} C${q(lean - half * 1.05, y - rise * 0.72)} ${q(lean - half * (0.52 - point * 0.3), top + point * high * 0.1)} ${q(lean, top)} C${q(lean + half * (0.52 - point * 0.3), top + point * high * 0.1)} ${q(lean + half * 1.05, y - rise * 0.72)} ${q(lean + half, y)}`
  const gills = Array.from({ length: 46 }, (_, i) => {
    const a = (i / 46) * Math.PI * 2
    return `M${q(lean + neck * 1.1 * Math.cos(a), y + under * 0.16 * Math.sin(a) + 1)} L${q(lean + half * 0.95 * Math.cos(a), y + under * 0.93 * Math.sin(a))}`
  }).join('')
  const spots = speckles.map(([at, up, big], i) => {
    const v = up + (roll(seed + i * 3) - 0.5) * 0.13
    const u = at + (roll(seed + i * 9) - 0.5) * 0.2
    const wide = half * Math.cos(v * 1.45) ** (0.75 + point * 0.5) * 0.98
    const x = lean + wide * u
    const sy = y - under * 0.7 * Math.sqrt(1 - u * u) - (high - under * 0.7) * Math.sin(v * 1.5) * (1 - u * u * 0.12)
    const size = half * 0.1 * big * (0.8 + roll(seed + i * 5) * 0.45)
    const rx = size * (1 - Math.abs(u) ** 2 * 0.55)
    const ry = size * (0.86 - v * 0.34)
    const turn = r1(u * 34)
    const spot = (dx: number, dy: number, k: number, color: string, alpha: number) =>
      `<ellipse cx="${r1(x + dx)}" cy="${r1(sy + dy)}" rx="${r1(rx * k)}" ry="${r1(ry * k)}" transform="rotate(${turn} ${r1(x)} ${r1(sy)})" fill="${color}" opacity="${alpha}"/>`
    return spot(-1, 1.8, 1.08, '#1c1238', 0.32) + spot(0, 0, 1, u > -0.1 ? '#ffe9c6' : '#d8b7c0', 0.92) + spot(rx * 0.16, -ry * 0.2, 0.62, '#fffaf0', u > -0.1 ? 0.75 : 0.25)
  }).join('')
  const side = (dir: number) => [
    [dir * foot, 4], [dir * foot * 0.52 + lean * 0.12, -tall * 0.24], [lean * 0.5 + dir * neck * 1.06, -tall * 0.62], [lean + dir * neck * 1.25, y - under * 0.62],
  ]
  const [l, r] = [side(-1), side(1)]
  const stem = `M${q(l[0][0], l[0][1])} C${q(l[1][0], l[1][1])} ${q(l[2][0], l[2][1])} ${q(l[3][0], l[3][1])} L${q(r[3][0], r[3][1])} C${q(r[2][0], r[2][1])} ${q(r[1][0], r[1][1])} ${q(r[0][0], r[0][1])}Z`
  const fibres = Array.from({ length: 9 }, (_, i) => {
    const u = -0.8 + i * 0.2 + (roll(seed + i * 7) - 0.5) * 0.12
    const from = 0.08 + roll(seed + i * 11) * 0.3
    const at = (t: number) => {
      const k = (n: 0 | 1) => (1 - t) ** 3 * r[0][n] + 3 * (1 - t) ** 2 * t * r[1][n] + 3 * (1 - t) * t * t * r[2][n] + t ** 3 * r[3][n]
      const c = (1 - t) ** 3 * l[0][0] + 3 * (1 - t) ** 2 * t * l[1][0] + 3 * (1 - t) * t * t * l[2][0] + t ** 3 * l[3][0]
      return [(k(0) + c) / 2 + u * ((k(0) - c) / 2), k(1)]
    }
    const [a, b, c] = [at(from), at(from + 0.2), at(Math.min(0.96, from + 0.36 + roll(seed + i) * 0.2))]
    return `M${q(a[0], a[1])} Q${q(b[0], b[1])} ${q(c[0], c[1])}`
  }).join('')
  const collar = y + tall * 0.2
  const cx = lean * 0.86
  const skirt = ring ? `
    <path d="M${q(cx - neck * 0.9, collar - 6)} C${q(cx - neck * 1.6, collar + 2)} ${q(cx - neck * 2.1, collar + 8)} ${q(cx - neck * 2, collar + 12)} Q${q(cx - neck * 1.4, collar + 9)} ${q(cx - neck, collar + 15)} Q${q(cx - neck * 0.4, collar + 11)} ${q(cx, collar + 17)} Q${q(cx + neck * 0.5, collar + 11)} ${q(cx + neck, collar + 15)} Q${q(cx + neck * 1.4, collar + 9)} ${q(cx + neck * 2, collar + 11)} C${q(cx + neck * 2.1, collar + 7)} ${q(cx + neck * 1.6, collar + 2)} ${q(cx + neck * 0.9, collar - 6)}Z" fill="url(#${id}Stem)" stroke="${EDGE}" stroke-width="1.5"/>
    <path d="M${q(cx - neck * 0.7, collar)} L${q(cx - neck * 1.1, collar + 9)} M${q(cx - neck * 0.1, collar)} L${q(cx - neck * 0.1, collar + 11)} M${q(cx + neck * 0.6, collar)} L${q(cx + neck, collar + 9)}" stroke="#7a6286" stroke-width="1.1" fill="none" opacity=".7"/>` : ''
  // 伞沿挂着的露珠
  const dew = [-0.68, 0.18 + roll(seed) * 0.3, 0.84].map((u, i) => {
    const x = lean + half * u
    const v = y - under * 0.82 * Math.sqrt(1 - u * u) + 6 + (i % 2) * 2
    return `<circle cx="${r1(x)}" cy="${r1(v + 2)}" r="6" fill="url(#eyeG)" opacity=".5"/><path d="M${q(x, v - 3)} C${q(x + 2.4, v + 1)} ${q(x + 2, v + 4)} ${q(x, v + 4)} C${q(x - 2, v + 4)} ${q(x - 2.4, v + 1)} ${q(x, v - 3)}Z" fill="#d8fff2"/>`
  }).join('')
  return `
    <defs>${hues(id, hue)}<clipPath id="${id}Clip"><path d="${dome}${hem}Z"/></clipPath><clipPath id="${id}Bole"><path d="${stem}"/></clipPath></defs>
    <ellipse cx="${lean}" cy="${y}" rx="${r1(half * 0.97)}" ry="${r1(under)}" fill="url(#${id}Gill)" stroke="${EDGE}" stroke-width="1.7"/>
    <path d="${gills}" stroke="#54395f" stroke-width="1" opacity=".5" fill="none"/>
    <path d="${stem}" fill="url(#${id}Stem)" stroke="${EDGE}" stroke-width="1.8"/>
    <g clip-path="url(#${id}Bole)">
      <path d="${fibres}" stroke="#63497a" stroke-width="1.6" opacity=".45" fill="none"/>
      <ellipse cx="${lean}" cy="${r1(y + under * 0.4)}" rx="${r1(neck * 1.6)}" ry="${r1(under * 0.4 + tall * 0.12)}" fill="#2a1c48" opacity=".5"/>
      <ellipse cx="0" cy="6" rx="${foot * 1.3}" ry="${r1(tall * 0.16)}" fill="#2c4a5c" opacity=".4"/>
    </g>
    ${skirt}
    <path d="${dome}${hem}Z" fill="url(#${id}Cap)" stroke="${EDGE}" stroke-width="1.9"/>
    <g clip-path="url(#${id}Clip)">
      <path d="M${q(lean - half * 1.1, y + 12)} L${q(lean - half * 1.1, top)} L${q(lean - half * 0.5, top)} C${q(lean - half * 0.86, y - high * 0.4)} ${q(lean - half * 0.4, y - high * 0.1)} ${q(lean + half * 0.5, y + 12)}Z" fill="#1c1238" opacity=".3"/>
      ${spots}
      <path d="M${q(lean + half * 0.14, top + high * 0.12)} C${q(lean + half * 0.56, top + high * 0.16)} ${q(lean + half * 0.82, y - high * 0.5)} ${q(lean + half * 0.86, y - high * 0.22)} C${q(lean + half * 0.7, y - high * 0.52)} ${q(lean + half * 0.46, top + high * 0.3)} ${q(lean + half * 0.14, top + high * 0.12)}Z" fill="#fff6e0" opacity=".16"/>
      <path d="${dome}" fill="none" stroke="${SUN}" stroke-width="5" opacity=".85" stroke-dasharray="${r1(half * 1.9)}" stroke-dashoffset="${r1(-half * 1.75)}"/>
    </g>
    ${dew}`
}

/** 一丛发光的小菇 */
function cluster(id: string, hue: Hue, list: [x: number, tall: number, half: number, lean: number][], glow: string): string {
  const wide = Math.max(...list.map(([x, , half]) => Math.abs(x) + half))
  const high = Math.max(...list.map(([, tall]) => tall))
  return `<defs>${hues(id, hue)}${aura(`${id}Aura`, glow)}</defs>
    <ellipse cx="0" cy="${r1(-high * 0.6)}" rx="${r1(wide * 1.5)}" ry="${r1(high * 1.05)}" fill="url(#${id}Aura)"/>
    ${list.map(([x, tall, half, lean]) => {
      const cx = x + lean
      const y = -tall
      const cap = `M${r1(cx - half)},${r1(y)} C${r1(cx - half)},${r1(y - half * 1.1)} ${r1(cx - half * 0.4)},${r1(y - half * 1.35)} ${r1(cx)},${r1(y - half * 1.35)} C${r1(cx + half * 0.4)},${r1(y - half * 1.35)} ${r1(cx + half)},${r1(y - half * 1.1)} ${r1(cx + half)},${r1(y)} Q${r1(cx)},${r1(y - half * 0.42)} ${r1(cx - half)},${r1(y)}Z`
      const foot = half * 0.27
      return `<path d="M${r1(x - foot * 1.3)},4 Q${r1(x)},${r1(y * 0.5)} ${r1(cx - foot * 0.8)},${r1(y)} L${r1(cx + foot * 0.8)},${r1(y)} Q${r1(x + foot * 2)},${r1(y * 0.5)} ${r1(x + foot * 1.5)},4Z" fill="url(#${id}Stem)" stroke="${EDGE}" stroke-width="1.3"/>
        <ellipse cx="${r1(cx)}" cy="${r1(y)}" rx="${r1(half * 0.94)}" ry="${r1(half * 0.2)}" fill="${glow}" opacity=".9"/>
        <path d="${cap}" fill="url(#${id}Cap)" stroke="${EDGE}" stroke-width="1.4"/>
        <path d="M${r1(cx + half * 0.2)},${r1(y - half * 1.12)} Q${r1(cx + half * 0.72)},${r1(y - half * 0.98)} ${r1(cx + half * 0.8)},${r1(y - half * 0.4)}" fill="none" stroke="${SUN}" stroke-width="1.6" opacity=".9"/>
        ${[[-0.42, 0.62, 0.15], [0.12, 0.94, 0.17], [0.4, 0.5, 0.11]].map(([u, v, k]) => `<ellipse cx="${r1(cx + half * u)}" cy="${r1(y - half * v)}" rx="${r1(half * k)}" ry="${r1(half * k * 0.76)}" fill="#fff4dc" opacity=".85"/>`).join('')}`
    }).join('')}`
}

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 老菇：伞面最宽，脚下长着苔和小菇 */
  groveElder: {
    box: [-128, -292, 256, 300],
    body: `<defs>${mossDef}</defs>${fern(-40, 4, 40, 3, '#4f9c86', '#2b5f6c')}${toadstool({ id: 'elder', hue: teal, tall: 176, lean: 8, cap: [112, 104, 0.1], stem: [34, 17], seed: 4, ring: true })}
      ${mound(-22, 30, 17)}${cluster('elderKid', amber, [[34, 20, 13, 3], [52, 11, 8, 3]], '#ffcf80')}${mound(26, 20, 9)}`,
  },
  /** 尖顶菇：瘦高，往一边歪 */
  groveSpire: {
    box: [-82, -326, 170, 334],
    body: `<defs>${mossDef}</defs>${toadstool({ id: 'spire', hue: plum, tall: 206, lean: 18, cap: [62, 106, 0.95], stem: [22, 9], seed: 11, ring: true })}
      ${mound(4, 27, 14)}${fern(26, 4, 26, 8, '#5aa58a', '#2b5f6c')}`,
  },
  /** 两朵并生的矮菇 */
  groveTwins: {
    box: [-104, -196, 214, 204],
    body: `<defs>${mossDef}</defs><g transform="translate(-34 0)">${toadstool({ id: 'twinA', hue: plum, tall: 92, lean: -10, cap: [54, 50, 0.3], stem: [18, 9], seed: 21 })}</g>
      <g transform="translate(30 0)">${toadstool({ id: 'twinB', hue: dusk, tall: 122, lean: 10, cap: [62, 60, 0.45], stem: [20, 10], seed: 33 })}</g>${mound(-6, 40, 15)}`,
  },
  /** 发光的小菇丛 */
  groveGlow: {
    box: [-62, -92, 124, 98],
    body: `<defs>${mossDef}</defs>${cluster('glowA', lilac, [[-26, 24, 13, -4], [22, 32, 15, 5], [-6, 46, 19, -2], [38, 14, 9, 3], [6, 16, 10, 1]], '#f0c4ff')}${mound(0, 38, 9)}`,
  },
  groveEmber: {
    box: [-54, -78, 108, 84],
    body: `<defs>${mossDef}</defs>${cluster('glowB', amber, [[-20, 34, 16, -4], [16, 24, 14, 4], [-2, 14, 9, 0], [34, 12, 8, 3]], '#ffc070')}${mound(2, 32, 8)}`,
  },
  /** 倒下的枯木，身上长着一层层的木耳 */
  groveLog: {
    box: [-104, -78, 212, 86],
    body: `<defs>${mossDef}${gradient('logBark', [[0, '#b98f86'], [0.4, '#76566a'], [1, '#35264a']])}</defs>
      ${fern(-66, 2, 34, 15, '#4f9c86', '#2b5f6c')}
      <path d="M-92,4 C-100,-10 -96,-30 -84,-36 L64,-46 C84,-44 92,-22 84,0 L78,5Z" fill="url(#logBark)" stroke="${EDGE}" stroke-width="1.8"/>
      <path d="M-84,-26 C-50,-32 -10,-30 50,-38 M-90,-12 C-60,-16 -20,-14 10,-18 M22,-20 C40,-20 56,-24 66,-26 M-70,-4 C-30,-8 20,-4 62,-10" stroke="#3a294e" stroke-width="1.7" fill="none" opacity=".7"/>
      <path d="M-80,-34 L62,-44" stroke="${SUN}" stroke-width="2" opacity=".5"/>
      <ellipse cx="74" cy="-21" rx="14" ry="24" transform="rotate(-6 74 -21)" fill="#e0b48e" stroke="${EDGE}" stroke-width="1.7"/>
      <ellipse cx="74" cy="-21" rx="9.5" ry="17" transform="rotate(-6 74 -21)" fill="none" stroke="#a3705f" stroke-width="1.5"/><ellipse cx="74" cy="-21" rx="5" ry="9.5" transform="rotate(-6 74 -21)" fill="#a3705f" opacity=".6"/>
      ${[[-54, -20, 15], [-34, -27, 13], [-14, -15, 16], [34, -24, 13], [14, -31, 11]].map(([x, y, w]) => `<path d="M${x - w},${y} C${x - w},${r1(y - w * 0.7)} ${x + w},${r1(y - w * 0.7)} ${x + w},${y} C${r1(x + w * 0.4)},${r1(y + w * 0.36)} ${r1(x - w * 0.4)},${r1(y + w * 0.36)} ${x - w},${y}Z" fill="#e79a6a" stroke="${EDGE}" stroke-width="1.3"/><path d="M${r1(x - w * 0.86)},${r1(y - 0.6)} C${r1(x - w * 0.4)},${r1(y + w * 0.3)} ${r1(x + w * 0.4)},${r1(y + w * 0.3)} ${r1(x + w * 0.86)},${r1(y - 0.6)}" fill="none" stroke="#ffe3bc" stroke-width="2.2"/>`).join('')}
      <path d="M-88,-34 C-76,-50 -60,-46 -50,-42 C-38,-52 -22,-48 -14,-42 C-4,-48 6,-46 12,-41 L10,-37 C2,-34 -2,-28 -8,-34 C-18,-30 -26,-22 -34,-33 C-46,-30 -52,-20 -62,-31 C-72,-28 -80,-22 -88,-34Z" fill="url(#sceneMoss)" stroke="${EDGE}" stroke-width="1.3"/>`,
  },
  /** 长了苔的石头 */
  groveRock: {
    box: [-58, -62, 116, 70],
    body: `<defs>${mossDef}${rockDef}</defs>
      <path d="M-50,5 L-52,-14 L-38,-38 L-14,-50 L10,-44 L18,-22 L22,5Z" fill="url(#sceneRock)" stroke="${EDGE}" stroke-width="1.7"/>
      <path d="M-14,-50 L10,-44 L18,-22 L22,5 L4,5 L0,-24Z" fill="#ffdcc0" opacity=".34"/><path d="M-52,-14 L-38,-38 L-30,-16 L-34,5 L-50,5Z" fill="#1c1238" opacity=".3"/>
      <path d="M10,5 L12,-14 L26,-26 L42,-22 L50,5Z" fill="url(#sceneRock)" stroke="${EDGE}" stroke-width="1.7"/><path d="M26,-26 L42,-22 L50,5 L36,5 L34,-10Z" fill="#ffdcc0" opacity=".34"/>
      <path d="M-41,-33 L-36,-40 L-14,-52 L12,-45 C12,-36 6,-34 2,-38 C-4,-28 -12,-30 -16,-38 C-22,-26 -32,-26 -34,-32Z" fill="url(#sceneMoss)" stroke="${EDGE}" stroke-width="1.3"/>`,
  },
  groveFern: {
    box: [-54, -56, 108, 62],
    body: fern(0, 4, 46, 27, '#5fb094', '#2f6a70'),
  },
  /** 路边的石灯：灯亮着，顶上落了苔 */
  groveLamp: {
    box: [-64, -148, 128, 156],
    body: `<defs>${mossDef}${rockDef}${gradient('lampSide', [[0, '#4a4164'], [0.55, '#8d8099'], [1, '#e2c4b4']], across)}</defs>
      <circle cx="0" cy="-84" r="58" fill="url(#glow)" opacity=".5"/>
      <path d="M-24,5 L-21,-7 L21,-7 L24,5Z M-17,-7 L-14,-15 L14,-15 L17,-7Z" fill="url(#lampSide)" stroke="${EDGE}" stroke-width="1.6"/>
      <path d="M-7,-15 C-9,-30 -6,-46 -8,-58 L8,-58 C6,-46 9,-30 7,-15Z" fill="url(#lampSide)" stroke="${EDGE}" stroke-width="1.6"/>
      <path d="M-20,-58 C-18,-66 -14,-68 -10,-69 L10,-69 C14,-68 18,-66 20,-58Z" fill="url(#lampSide)" stroke="${EDGE}" stroke-width="1.6"/>
      <path d="M-15,-69 L-16,-101 L16,-101 L15,-69Z" fill="#4b4064" stroke="${EDGE}" stroke-width="1.6"/>
      <path d="M-10,-72 L-10,-90 C-10,-98 10,-98 10,-90 L10,-72Z" fill="#ffe08c"/><path d="M-6,-72 L-6,-87 C-6,-93 6,-93 6,-87 L6,-72Z" fill="#fffbe2"/>
      <path d="M0,-97 L0,-72 M-10,-84 L10,-84" stroke="#6a4a50" stroke-width="1.8"/>
      <path d="M-36,-98 C-20,-102 -12,-112 -8,-124 L8,-124 C12,-112 20,-102 36,-98 C34,-93 28,-92 24,-93 L-24,-93 C-28,-92 -34,-93 -36,-98Z" fill="url(#sceneRock)" stroke="${EDGE}" stroke-width="1.7"/>
      <path d="M8,-122 C12,-111 20,-102 34,-98" fill="none" stroke="${SUN}" stroke-width="2.2" opacity=".9"/>
      <path d="M-5,-124 C-8,-132 -3,-138 0,-143 C3,-138 8,-132 5,-124Z" fill="url(#lampSide)" stroke="${EDGE}" stroke-width="1.5"/>
      <path d="M-36,-98 C-24,-101 -15,-109 -11,-117 C-6,-114 -4,-108 -8,-105 C-10,-98 -16,-100 -18,-96 C-24,-92 -28,-96 -36,-98Z" fill="url(#sceneMoss)" stroke="${EDGE}" stroke-width="1.2"/>${mound(-16, 14, 8)}`,
  },
}

export const grove: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
