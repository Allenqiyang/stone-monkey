import type { Part } from './pen'
import { across, aura, box, canopy, DETAIL, EDGE, gradient, hueAcross, hueDown, ink, limb, mossDef, mound, poly, q, r1, roll, slab, span, SUN, wash, type Hue, type Pt } from './scenic'

/**
 * 废窑的布景。瓮妖是陶土色的罐子，所以窑边的器物一律用白瓷、青瓷，免得和它认混
 */
const brick: Hue = ['#d59c78', '#8c5148', '#43233a']
const maple: Hue = ['#ffc67e', '#cf6440', '#6b2742']
const bark: Hue = ['#b08a86', '#6d4d60', '#33213f']
const FALLEN = 'kilnLeaf'
const fallen = gradient(FALLEN, [[0, '#f0a45e'], [0.5, '#b0583c'], [1, '#5c2a3c']])

/** 窑身的半宽，t 是从地面往上的高度 */
const dome = (half: number, high: number) => (t: number) => half * (1 - (t / high) ** 2.5) ** 0.52 * (1 + 0.05 * Math.sin((t / high) * 3))

/** 一层层的砖。砖缝顺着窑身往下弯，偶尔几块颜色不同 */
function bricks(half: (t: number) => number, high: number, seed: number) {
  let out = ''
  const step = 12.4
  for (let row = 0; row * step < high - 8; row++) {
    const t = row * step
    const [w, up] = [half(t), half(Math.min(high - 1, t + step))]
    const sag = 7 * (1 - t / high)
    const curve = (u: number, width: number, y: number): Pt => [u * width, y + sag * (1 - u * u)]
    const count = Math.max(4, Math.round(w / 12))
    for (let i = 0; i < count; i++) {
      const at = (n: number) => Math.sin((((n + (row % 2) * 0.5) / count) * 2 - 1) * Math.PI * 0.5)
      const [a, b] = [Math.max(-1, at(i)), Math.min(1, at(i + 1))]
      const tone = roll(seed + row * 31 + i * 7)
      const shape = poly([curve(a, w, -t), curve(b, w, -t), curve(b, up, -t - step), curve(a, up, -t - step)])
      if (tone > 0.72) out += wash(shape, a > -0.2 ? '#ffcfa0' : '#c88f98', (tone - 0.66) * 0.8)
      else if (tone < 0.24) out += wash(shape, '#24122e', 0.3)
      out += ink(`M${q(...curve(b, w, -t))}L${q(...curve(b, up, -t - step))}`, '#371c36', 1.2, 0.62)
    }
    out += ink(`M${q(-w, -t)}Q${q(0, -t + sag * 2)} ${q(w, -t)}`, '#371c36', 1.5, 0.66)
    out += ink(`M${q(-w, -t + 1.3)}Q${q(0, -t + sag * 2 + 1.3)} ${q(w, -t + 1.3)}`, '#ffd9b4', 0.7, 0.24)
  }
  return out
}

const outline = (half: (t: number) => number, high: number) => {
  const side = (dir: number) => Array.from({ length: 25 }, (_, i): Pt => [dir * half((i / 24) * high * 0.999), -(i / 24) * high])
  return poly([[-half(0), 6], ...side(-1), ...side(1).reverse(), [half(0), 6]])
}

/** 一只素瓷器。kind 决定是瓶、罐还是碗 */
function ware(x: number, y: number, size: number, kind: 'vase' | 'jar' | 'bowl', [lit, mid, dark]: Hue) {
  const w = size
  const d = kind === 'vase'
    ? `M${q(x - w * 0.24, y)}C${q(x - w * 0.62, y - w * 0.5)} ${q(x - w * 0.5, y - w * 1.05)} ${q(x - w * 0.16, y - w * 1.25)}L${q(x - w * 0.24, y - w * 1.62)}L${q(x + w * 0.24, y - w * 1.62)}L${q(x + w * 0.16, y - w * 1.25)}C${q(x + w * 0.5, y - w * 1.05)} ${q(x + w * 0.62, y - w * 0.5)} ${q(x + w * 0.24, y)}Z`
    : kind === 'jar'
      ? `M${q(x - w * 0.34, y)}C${q(x - w * 0.8, y - w * 0.4)} ${q(x - w * 0.66, y - w * 0.95)} ${q(x - w * 0.36, y - w * 1.05)}L${q(x - w * 0.38, y - w * 1.22)}L${q(x + w * 0.38, y - w * 1.22)}L${q(x + w * 0.36, y - w * 1.05)}C${q(x + w * 0.66, y - w * 0.95)} ${q(x + w * 0.8, y - w * 0.4)} ${q(x + w * 0.34, y)}Z`
      : `M${q(x - w * 0.26, y)}C${q(x - w * 0.6, y - w * 0.12)} ${q(x - w * 0.74, y - w * 0.4)} ${q(x - w * 0.78, y - w * 0.62)}L${q(x + w * 0.78, y - w * 0.62)}C${q(x + w * 0.74, y - w * 0.4)} ${q(x + w * 0.6, y - w * 0.12)} ${q(x + w * 0.26, y)}Z`
  const mid1 = y - w * (kind === 'bowl' ? 0.34 : 0.62)
  const band = w * (kind === 'bowl' ? 0.6 : 0.52)
  return slab(d, mid, 1.3)
    + ink(`M${q(x - band, mid1)}Q${q(x, mid1 + w * 0.2)} ${q(x + band, mid1)}`, dark, 1.8, 0.8)
    + ink(`M${q(x + w * 0.26, y - w * 0.2)}Q${q(x + w * 0.5, mid1)} ${q(x + w * 0.24, mid1 - w * 0.34)}`, lit, 2, 0.9)
}
const celadon: Hue = ['#effff6', '#9cc8c0', '#4d7a88']
const white: Hue = ['#ffffff', '#d6d3e2', '#5468a8']
const moonWhite: Hue = ['#ffffff', '#b3bfe0', '#5f6aa6']

/** 从裂缝里透出来的火光 */
const glowing = (d: string) => ink(d, '#ff8a3c', 5, 0.32) + ink(d, '#ffd98a', 1.8, 0.95)

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 大窑：窑火没熄，从裂缝里透出光来 */
  kilnGreat: {
    box: [-164, -248, 328, 256],
    body: (() => {
      const high = 172
      const half = dome(136, high)
      const body = outline(half, high)
      const arch = Array.from({ length: 11 }, (_, i) => {
        const [a, b] = [Math.PI - (i / 11) * Math.PI, Math.PI - ((i + 1) / 11) * Math.PI]
        const at = (angle: number, r: number): Pt => [12 + Math.cos(angle) * r, -40 - Math.sin(angle) * r * 1.02]
        return slab(poly([at(a, 41), at(b, 41), at(b, 56), at(a, 56)]), i % 3 === 1 ? '#c98f7a' : i % 2 ? '#9c6660' : '#ad7567', 1.4)
      }).join('')
      const jambs = [-44, 53].map((x) => [0, 1, 2].map((n) => slab(box(x + (n % 2) * 1.5, -40 + n * 15, 15, 14.4), n % 2 ? '#9c6660' : '#ad7567', 1.3)).join('')).join('')
      return `<defs>${mossDef}${fallen}${hueAcross('kgBody', brick)}${gradient('kgStack', [[0, '#40233a'], [0.5, '#8a5250'], [1, '#dba488']], across)}
        <radialGradient id="kgFire" cx=".5" cy=".92" r=".95"><stop offset="0" stop-color="#fff0b8"/><stop offset=".3" stop-color="#ffb04a"/><stop offset=".66" stop-color="#b8402c"/><stop offset="1" stop-color="#2a0f22"/></radialGradient>
        ${aura('kgGlow', '#ff9a48', 0.55)}<clipPath id="kgClip"><path d="${body}"/></clipPath></defs>
        ${slab('M-34,-150 L-25,-222 L25,-222 L34,-150Z', 'kgStack', 1.8)}
        ${[0, 1, 2, 3, 4].map((n) => ink(`M${q(-32 + n * 1.5, -164 - n * 12)}Q${q(0, -159 - n * 12)} ${q(32 - n * 1.5, -164 - n * 12)}M${q(-14 + (n % 2) * 12, -161 - n * 12)}l0.6,-11M${q(8 + (n % 2) * 8, -161 - n * 12)}l0.4,-11`, '#371c36', 1.3, 0.7)).join('')}
        ${slab('M-31,-222 L-29,-233 L29,-233 L31,-222Z', 'kgStack', 1.8)}<ellipse cx="0" cy="-233" rx="25" ry="4.6" fill="#2a0f22"/><ellipse cx="0" cy="-233" rx="40" ry="17" fill="url(#kgGlow)"/>
        <path d="${body}" fill="url(#kgBody)" stroke="${EDGE}" stroke-width="2"/>
        <g clip-path="url(#kgClip)">${bricks(half, high, 3)}
          ${wash('M-150,10 L-150,-190 L-30,-190 C-92,-150 -112,-70 -96,10Z', '#1c1034', 0.42)}
          ${ink(`M${q(26, -168)}C${q(92, -156)} ${q(130, -90)} ${q(134, 0)}`, SUN, 6, 0.5)}
          <ellipse cx="12" cy="-4" rx="112" ry="70" fill="url(#kgGlow)"/>
          ${glowing('M-78,-62 L-70,-76 L-74,-88 L-64,-102 M-70,-76 L-60,-80')}${glowing('M84,-104 L92,-92 L88,-80 L96,-66 M88,-80 L80,-74')}</g>
        <path d="M-30,6 L-30,-40 C-30,-96 54,-96 54,-40 L54,6Z" fill="url(#kgFire)" stroke="${EDGE}" stroke-width="1.8"/>
        ${wash('M-24,6 L-24,-22 L48,-22 L48,-26 L-24,-26Z M-24,-46 L48,-46 L47,-50 L-23,-50Z', '#3c1426', 0.8)}
        ${wash('M-16,-26 C-22,-34 -16,-42 -11,-43 L-3,-43 C2,-42 7,-34 2,-26Z M16,-26 C11,-34 17,-41 21,-42 L29,-42 C34,-40 39,-34 34,-26Z M-4,-50 L-2,-62 L10,-62 L12,-50Z M22,-50 C18,-56 24,-62 28,-62 C33,-61 36,-55 33,-50Z', '#5c1f2c', 0.85)}
        ${wash('M-22,6 C-20,-8 -12,-4 -10,-16 C-3,-8 0,-14 4,-22 C10,-8 16,-10 20,-20 C24,-8 32,-12 36,-14 C38,-4 44,-4 46,6Z', '#fff2b4', 0.92)}
        ${jambs}${arch}
        ${slab('M-116,-134 C-104,-160 -66,-172 -34,-160 C-30,-150 -42,-146 -48,-150 C-50,-136 -62,-134 -68,-144 C-74,-124 -88,-126 -90,-134 C-94,-108 -106,-106 -108,-120 C-114,-112 -120,-124 -116,-134Z', FALLEN, 1.4)}
        ${mound(-112, 34, 14, FALLEN)}${mound(112, 40, 17, FALLEN)}
        ${[[78, -4, 6], [94, -2, -8], [70, 5, 3]].map(([x, y, turn]) => `<g transform="rotate(${turn} ${x} ${y})">${slab(box(x - 11, y - 8, 22, 9), '#a86c60', 1.3)}</g>`).join('')}`
    })(),
  },
  /** 塌了半边的旧窑，里头长出一棵小枫树 */
  kilnRuin: {
    box: [-146, -214, 296, 222],
    body: (() => {
      const high = 150
      const half = dome(118, high)
      const wall = `M-124,8 L-124,-160 L-30,-160 L-22,-140 L-6,-142 L-2,-120 L14,-116 L16,-94 L34,-90 L38,-66 L58,-62 L60,-40 L84,-36 L88,-16 L124,-12 L124,8Z`
      return `<defs>${mossDef}${fallen}${hueAcross('krBody', brick)}${hueDown('krBack', ['#5c3a4c', '#3c2438', '#22142c'])}<clipPath id="krDome"><path d="${outline(half, high)}"/></clipPath><clipPath id="krWall"><path d="${wall}"/></clipPath></defs>
        <g clip-path="url(#krDome)"><path d="M-10,8 L-10,-112 C40,-116 104,-60 112,8Z" fill="url(#krBack)"/>${ink('M-6,-84 Q50,-76 84,-52 M-6,-60 Q56,-52 98,-30 M-6,-36 Q60,-28 108,-8 M20,-80 L20,-60 M46,-74 L46,-52 M34,-58 L34,-36 M66,-60 L68,-34', '#1c1028', 1.6, 0.8)}</g>
        ${limb([[44, 2, 8], [40, -40, 6.4], [48, -84, 5], [44, -122, 3]], bark)}${limb([[46, -80, 4], [66, -104, 2.8], [78, -122, 1.6]], bark, 1.4)}
        ${canopy('krLeaf', [[20, -142, 22], [44, -166, 27], [76, -148, 23], [96, -128, 15], [52, -138, 20]], maple, 9, SUN)}
        <g clip-path="url(#krDome)"><g clip-path="url(#krWall)"><path d="${outline(half, high)}" fill="url(#krBody)"/>${bricks(half, high, 17)}${wash('M-130,10 L-130,-170 L-40,-170 C-86,-130 -98,-70 -84,10Z', '#1c1034', 0.42)}</g>
          <path d="${wall}" fill="none" stroke="${EDGE}" stroke-width="3.2"/>${ink('M-22,-140 L-6,-142 M-2,-120 L14,-116 M16,-94 L34,-90 M38,-66 L58,-62 M60,-40 L84,-36', SUN, 2, 0.7)}</g>
        <path d="M${q(-half(0), 6)}${Array.from({ length: 21 }, (_, i) => `L${q(-half((i / 20) * 146), -(i / 20) * 146)}`).join('')}" fill="none" stroke="${EDGE}" stroke-width="2"/>
        ${[[70, 4, 4], [98, 4, -5], [120, 5, 12], [84, -5, 9], [110, -4, -14], [134, 5, -4]].map(([x, y, turn], i) => `<g transform="rotate(${turn} ${x} ${y})">${slab(box(x - 12, y - 8, 24, 10), ['#a86c60', '#8c5650', '#c08474'][i % 3], 1.4)}</g>`).join('')}
        ${mound(-98, 38, 15, FALLEN)}${mound(26, 26, 10, FALLEN)}`
    })(),
  },
  /** 晾坯的木架，上面几排素瓷 */
  potRack: {
    box: [-82, -138, 164, 144],
    body: `<defs>${hueDown('prWood', ['#c09a84', '#7a5660', '#3c2840'])}</defs>
      ${[-66, 58].map((x) => slab(box(x, -130, 8, 136), 'prWood')).join('')}
      ${wash(box(-58, -124, 116, 126), '#1c1034', 0.22)}
      ${ware(-42, -92, 17, 'vase', celadon)}${ware(-12, -92, 19, 'jar', white)}${ware(20, -92, 15, 'vase', moonWhite)}${ware(44, -92, 14, 'jar', celadon)}
      ${slab(box(-74, -92, 148, 7), 'prWood')}
      ${ware(-40, -46, 19, 'bowl', white)}${ware(-40, -57, 18, 'bowl', white)}${ware(0, -46, 20, 'jar', celadon)}${ware(38, -46, 17, 'bowl', moonWhite)}
      ${slab(box(-74, -46, 148, 7), 'prWood')}
      ${ware(-36, 0, 22, 'jar', moonWhite)}${ware(4, 0, 18, 'vase', white)}${ware(40, 0, 21, 'bowl', celadon)}
      ${slab(box(-74, -132, 148, 8), 'prWood')}${ink('M-72,-131 L72,-131 M-72,-91 L72,-91 M-72,-45 L72,-45', SUN, 1.4, 0.6)}
      ${ink('M-60,-124 L-34,-94 M60,-124 L36,-94', '#5c4050', 3.4)}`,
  },
  /** 一地碎瓷，边上歪着一口裂开的大缸 */
  shards: {
    box: [-72, -76, 144, 82],
    body: `<defs>${fallen}${hueAcross('shVat', ['#f4f2ff', '#a9b2d8', '#4e5690'])}</defs>
      <g transform="rotate(-24 -14 0)">${slab('M-44,2 C-60,-22 -54,-54 -34,-62 L16,-62 C36,-54 42,-22 26,2Z', 'shVat', 1.8)}<ellipse cx="-9" cy="-62" rx="26" ry="7" fill="#2c2450" stroke="${EDGE}" stroke-width="1.6"/>
        ${ink('M-50,-36 Q-10,-24 34,-36 M-52,-30 Q-10,-18 36,-30', '#46549c', 2)}${ink('M-24,-48 C-16,-56 -6,-46 -14,-42 M4,-46 C12,-54 22,-44 14,-40', '#46549c', 2)}${ink('M10,-60 L4,-44 L12,-32 L6,-16', EDGE, 1.8)}</g>
      ${[[24, 2, 14], [44, 4, 11], [34, -7, 9], [58, 4, 8], [10, 5, 9], [-54, 5, 8]].map(([x, y, s], i) => slab(poly(Array.from({ length: 5 }, (_, k): Pt => {
        const a = (k / 5) * Math.PI * 2 + roll(i * 3 + k)
        return [x + Math.cos(a) * s * span(i * 5 + k, 0.7, 1.1), y - 3 + Math.sin(a) * s * 0.5]
      })), ['#dcdcee', '#9cc8c0', '#b3bfe0'][i % 3], 1.3)).join('')}${mound(-34, 30, 9, FALLEN)}`,
  },
  /** 枫树：红叶正当时 */
  maple: {
    box: [-142, -292, 290, 300],
    body: `<defs>${fallen}</defs>
      ${canopy('mpBack', [[-74, -176, 34], [-20, -210, 40], [52, -206, 38], [92, -170, 28]], ['#b0523e', '#7a3040', '#421c3c'], 41, '#d9805a')}
      ${limb([[-2, 4, 20], [-6, -46, 13], [6, -96, 10.5], [0, -146, 8], [10, -196, 5]], bark)}${limb([[2, -92, 8], [-30, -130, 6], [-58, -152, 4], [-82, -176, 2]], bark)}${limb([[4, -116, 7], [36, -144, 5], [66, -160, 3.4], [88, -184, 2]], bark)}
      ${canopy('mpLeaf', [[-100, -182, 26], [-72, -212, 32], [-28, -238, 36], [22, -250, 34], [66, -228, 34], [104, -196, 28], [120, -168, 17], [-40, -196, 26], [40, -196, 26]], maple, 5, SUN)}
      ${[[-66, -128], [30, -110], [84, -118], [-22, -84], [-104, -98], [58, -64]].map(([x, y], i) => `<path d="M0,-4 L1.6,-1.4 L4.6,-1.6 L2.4,0.8 L3.2,3.8 L0,2 L-3.2,3.8 L-2.4,0.8 L-4.6,-1.6 L-1.6,-1.4Z" transform="translate(${x} ${y}) rotate(${i * 47}) scale(1.3)" fill="#f0954e"/>`).join('')}
      ${mound(-14, 44, 11, FALLEN)}${mound(34, 26, 7, FALLEN)}`,
  },
  /** 劈好的窑柴，码成一堆 */
  firewood: {
    box: [-70, -72, 140, 78],
    body: `<defs>${fallen}</defs>${[[0, 5], [1, 4], [2, 3]].map(([row, count]) => Array.from({ length: count }, (_, i) => {
      const [x, y, s] = [(i - (count - 1) / 2) * 24, -10 - row * 20, 11.6]
      return `<circle cx="${r1(x)}" cy="${y}" r="${s}" fill="#7a5058" stroke="${EDGE}" stroke-width="1.6"/><circle cx="${r1(x)}" cy="${y}" r="${s * 0.8}" fill="${['#e4b48c', '#d09c7c', '#edc49c'][(i + row) % 3]}"/><circle cx="${r1(x)}" cy="${y}" r="${s * 0.5}" fill="none" stroke="#a06c58" stroke-width="1.2"/><circle cx="${r1(x + 0.8)}" cy="${y}" r="${s * 0.22}" fill="#a06c58"/>${ink(`M${q(x + 2, y - s * 0.95)}A${s},${s} 0 0 1 ${q(x + s * 0.95, y - 1)}`, SUN, 1.6, 0.8)}`
    }).join('')).join('')}${mound(48, 18, 8, FALLEN)}`,
  },
}

export const kilns: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
