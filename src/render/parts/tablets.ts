import type { Part } from './pen'
import { box, canopy, DETAIL, EDGE, flow, gradient, hueAcross, hueDown, ink, limb, MOON, mossDef, mound, poly, q, r1, roll, slab, span, wash, type Hue, type Pt } from './scenic'

/**
 * 断碑坡的布景。苔石魈浑身是苔和石头，所以碑上少长苔，碑也不画眼睛鼻子。
 * 挡得住妖怪的那块真碑是亮的，这里的都暗一些
 */
const pale: Hue = ['#e6e2ef', '#8f8aa8', '#403a5e']
const bark: Hue = ['#a99aa8', '#5f4f68', '#2a2140']
const needle: Hue = ['#9fc8b4', '#3f7480', '#1d3558']

/** 碑上一行行的字，风化得只剩个大概 */
export const script = (x0: number, x1: number, y0: number, y1: number, seed: number) => {
  let d = ''
  for (let x = x1; x >= x0; x -= 9.5) {
    for (let y = y0; y < y1; y += 9) {
      const n = seed + x * 3.1 + y * 1.7
      if (roll(n) < 0.2) continue
      const s = 2.7
      d += `M${q(x - s, y)}h${r1(s * 2)}`
      if (roll(n + 1) > 0.35) d += `M${q(x, y - s)}v${r1(s * 2.1)}`
      if (roll(n + 2) > 0.5) d += `M${q(x - s, y + s)}h${r1(s * 2)}`
      if (roll(n + 3) > 0.6) d += `M${q(x - s, y - s)}l${r1(s * 0.8)},${r1(s * 1.9)}`
    }
  }
  return ink(d, '#332c50', 1.2, 0.72) + `<g transform="translate(.7 .7)">${ink(d, '#ffffff', 0.6, 0.3)}</g>`
}

/** 碑额上盘着的云纹 */
export const scroll = (x: number, y: number, s: number) => {
  const curl = (dx: number, dir: number) => flow(Array.from({ length: 12 }, (_, k): Pt => {
    const a = Math.PI / 2 + dir * k * 0.62
    const d = s * (1 - k * 0.078)
    return [x + dx + Math.cos(a) * d, y + Math.sin(a) * d * 0.86]
  }))
  return [[1, '#ffffff', 0.35], [0, '#332c50', 0.8]].map(([off, color, alpha]) => `<g transform="translate(${off} ${off})">${ink(curl(-s * 0.95, 1) + curl(s * 0.95, -1) + `M${q(x - s * 1.9, y + s * 1.2)}h${r1(s * 3.8)}`, String(color), 1.6, Number(alpha))}</g>`).join('')
}

export const crack = (d: string) => ink(d, '#231c3c', 2, 0.85) + `<g transform="translate(1.1 .4)">${ink(d, '#ffffff', 0.8, 0.35)}</g>`

const stoneDefs = `${mossDef}${hueAcross('tbFace', pale)}${gradient('tbSide', [[0, '#b9b2cc'], [1, '#4a4268']])}`

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 驮在石龟背上的高碑 */
  tabletTurtle: {
    box: [-92, -240, 188, 248],
    body: `<defs>${stoneDefs}${hueDown('ttShell', ['#c2bccf', '#6f688a', '#332c50'])}</defs>
      ${slab('M-70,5 C-74,-4 -66,-12 -56,-12 L-46,5Z M34,5 C36,-8 46,-12 56,-10 L62,5Z', 'ttShell')}
      ${slab('M52,-14 C62,-34 78,-40 86,-32 C92,-26 90,-16 82,-14 C76,-12 68,-8 62,-2Z', 'ttShell')}${ink('M74,-20 Q82,-17 88,-22', EDGE, 1.4)}
      ${slab('M-66,-6 C-62,-36 -30,-46 0,-46 C30,-46 58,-36 62,-6 C40,2 -44,2 -66,-6Z', 'ttShell', 1.8)}
      ${ink('M-40,-37 L-32,-20 L-44,-4 M-32,-20 L-10,-20 M-14,-44 L-10,-20 L-18,0 M-10,-20 L14,-20 M16,-44 L14,-20 L22,0 M14,-20 L36,-20 M42,-36 L36,-20 L46,-4', '#332c50', 1.8, 0.75)}${ink('M4,-45 C32,-44 54,-34 60,-12', MOON, 2, 0.6)}
      ${slab('M-36,-40 L-34,-186 C-34,-214 -18,-230 0,-230 C18,-230 34,-214 34,-186 L36,-40Z', 'tbFace', 1.9)}
      ${slab(box(-38, -188, 76, 6), 'tbSide', 1.3)}${scroll(0, -206, 9)}
      ${script(-22, 24, -172, -60, 5)}${crack('M34,-150 L20,-140 L24,-122 L8,-110 L12,-96')}
      ${ink('M12,-228 C26,-222 32,-206 32,-186 L34,-44', MOON, 2.2, 0.75)}${wash('M-36,-40 L-34,-186 C-34,-206 -26,-220 -16,-226 C-24,-206 -24,-190 -24,-180 L-25,-40Z', '#1c1034', 0.32)}
      ${mound(-58, 26, 10)}`,
  },
  /** 拦腰断掉的碑，上半截躺在旁边 */
  tabletBroken: {
    box: [-84, -122, 196, 130],
    body: `<defs>${stoneDefs}</defs>
      ${slab(box(-66, -12, 72, 18), 'tbSide')}
      ${slab('M-58,-12 L-57,-86 L-46,-78 L-38,-92 L-24,-84 L-14,-104 L-6,-98 L-2,-112 L-1,-12Z', 'tbFace', 1.9)}${script(-46, -10, -70, -22, 13)}${ink('M-3,-108 L-2,-14', MOON, 2, 0.7)}${wash('M-58,-12 L-57,-86 L-48,-79 L-48,-12Z', '#1c1034', 0.3)}
      <g transform="translate(58 2) rotate(80)">${slab('M-26,46 L-14,38 L-4,44 L6,28 L18,34 L27,20 L26,-14 C26,-34 14,-46 0,-46 C-14,-46 -26,-34 -26,-14Z', 'tbFace', 1.8)}${scroll(0, -24, 7)}${script(-16, 18, 0, 22, 23)}</g>
      ${[[20, 5, 7], [32, 6, 5], [10, 6, 4]].map(([x, y, s]) => slab(poly([[x - s, y], [x - s * 0.6, y - s], [x + s * 0.4, y - s * 1.2], [x + s, y - s * 0.3], [x + s * 0.8, y]]), 'tbSide', 1.3)).join('')}${mound(-60, 22, 8)}`,
  },
  /** 半陷进土里的斜碑 */
  tabletLean: {
    box: [-64, -164, 140, 172],
    body: `<defs>${stoneDefs}</defs><g transform="rotate(11 0 0)">${slab('M-28,12 L-28,-122 C-28,-142 -14,-152 0,-152 C14,-152 28,-142 28,-122 L28,12Z', 'tbFace', 1.9)}${slab(box(-31, -124, 62, 5), 'tbSide', 1.2)}${scroll(0, -137, 6.4)}${script(-18, 20, -110, -18, 31)}
      ${crack('M-28,-84 L-14,-78 L-16,-62 L0,-52 M28,-40 L16,-34 L18,-22')}${ink('M10,-150 C22,-146 26,-134 26,-122 L26,2', MOON, 2, 0.75)}${wash('M-28,12 L-28,-122 C-28,-134 -22,-144 -14,-149 C-20,-134 -19,-124 -19,-114 L-19,12Z', '#1c1034', 0.32)}</g>
      ${mound(-14, 36, 14)}${mound(26, 24, 9)}`,
  },
  /** 塌了半边的石牌坊 */
  pailou: {
    box: [-172, -300, 344, 308],
    body: `<defs>${stoneDefs}${hueDown('plTile', ['#8f98c0', '#474f80', '#232750'])}</defs>
      ${[-112, 84].map((x, i) => `${slab(box(x - 9, -16, 46, 22), 'tbSide', 1.7)}${slab(i ? 'M84,-16 L85,-176 L94,-170 L100,-184 L108,-176 L112,-190 L112,-16Z' : box(x, -258, 28, 242), 'tbFace', 1.9)}${ink(`M${x + 25},${i ? -178 : -254} L${x + 26},-20`, MOON, 2, 0.7)}${wash(box(x, i ? -170 : -256, 8, i ? 154 : 240), '#1c1034', 0.3)}`).join('')}
      ${slab('M-124,-206 L40,-206 L48,-198 L38,-190 L46,-182 L-124,-182Z', 'tbFace', 1.8)}${ink('M-122,-204 L40,-204', MOON, 1.8, 0.7)}
      ${slab('M-124,-168 L-10,-168 L-18,-160 L-8,-150 L-124,-150Z', 'tbFace', 1.7)}
      ${slab(box(-64, -184, 46, 18), 'tbSide', 1.4)}${script(-56, -26, -178, -166, 3)}${crack('M-30,-184 L-34,-176 L-28,-168')}
      ${scroll(-90, -196, 5)}${scroll(4, -196, 5)}
      ${[-112, -84, -56, -28, 0].map((x) => slab(poly([[x, -206], [x + 4, -218], [x + 16, -218], [x + 20, -206]]), 'tbSide', 1.2)).join('')}
      ${slab('M-160,-218 C-140,-222 -132,-232 -122,-250 L18,-250 L26,-240 L20,-232 L32,-224 L24,-216Z', 'plTile', 1.9)}
      ${Array.from({ length: 13 }, (_, i) => ink(`M${q(-120 + i * 11, -249)}L${q(-140 + i * 12.6 + (i < 3 ? 3 - i : 0) * -4, -218)}`, '#1d2148', 1.7, 0.7)).join('')}
      ${slab('M-128,-250 L-130,-260 C-126,-270 -116,-266 -116,-258 L20,-258 L18,-250Z', 'plTile', 1.6)}${ink('M-114,-257 L18,-257', MOON, 1.8, 0.7)}
      ${[[36, 6, 15, 8], [58, 4, 11, -12], [66, 6, 9, 20], [20, 6, 8, 0]].map(([x, y, s, turn]) => `<g transform="rotate(${turn} ${x} ${y})">${slab(box(x - s, y - s * 0.9, s * 2, s * 0.9), 'tbFace', 1.4)}</g>`).join('')}
      ${mound(-124, 28, 11)}${mound(110, 26, 10)}`,
  },
  /** 崖边的老松，枝叶一层层平铺开 */
  crookPine: {
    box: [-150, -272, 306, 280],
    body: `<defs>${mossDef}</defs>
      ${canopy('cpLow', [[-112, -118, 17], [-90, -126, 20], [-66, -122, 17], [-42, -114, 11]], needle, 71, MOON)}
      ${limb([[-18, 6, 18], [-26, -40, 13], [-4, -84, 11], [30, -120, 9.4], [32, -166, 7.4], [6, -206, 5]], bark)}
      ${limb([[-12, -70, 8], [-44, -96, 5.6], [-78, -108, 3], [-104, -110, 1.6]], bark)}${limb([[30, -118, 7.6], [64, -132, 5], [98, -136, 2.6]], bark)}${limb([[-22, 2, 9], [-50, -4, 5], [-70, 5, 2.6]], bark)}
      ${canopy('cpRight', [[58, -152, 15], [82, -162, 20], [110, -158, 20], [134, -148, 14]], needle, 77, MOON)}
      ${canopy('cpMid', [[-46, -186, 14], [-24, -196, 19], [4, -194, 18], [70, -200, 14], [48, -204, 19]], needle, 83, MOON)}
      ${canopy('cpTop', [[-26, -236, 15], [-2, -246, 20], [26, -248, 18], [48, -238, 13]], needle, 89, MOON)}
      ${mound(-20, 36, 12)}`,
  },
  /** 芒草：天快亮时穗子泛着白 */
  silverGrass: {
    box: [-64, -112, 132, 118],
    body: Array.from({ length: 15 }, (_, i) => {
      const u = i / 7 - 1
      const tall = span(i * 3, 62, 98) * (1 - Math.abs(u) * 0.24)
      const [tx, ty] = [u * 36 + span(i, 2, 16), -tall]
      const stem = `M${q(u * 13, 5)}Q${q(u * 18, ty * 0.6)} ${q(tx, ty)}`
      const plume = i % 2 ? '' : `<g transform="translate(${q(tx, ty).replace(',', ' ')}) rotate(${r1(28 + u * 26)})">${Array.from({ length: 7 }, (_, k) => `<path d="M0,${r1(k * 3)} Q${r1((k % 2 ? 1 : -1) * 6)},${r1(k * 3 - 6)} ${r1((k % 2 ? 1 : -1) * 4.4)},${r1(k * 3 - 14)}" stroke="${k % 3 ? '#e9e4f6' : '#c0b6dc'}" stroke-width="2.6" fill="none"/>`).join('')}</g>`
      return ink(stem, i % 3 ? '#8f9cb8' : '#5c6a92', 2.2) + plume
    }).join(''),
  },
}

export const tablets: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
