import { roof, tileDef } from './observatory'
import type { Part } from './pen'
import { across, aura, box, canopy, DETAIL, EDGE, fern, gradient, hueAcross, hueDown, ink, limb, mossDef, mound, poly, q, r1, roll, slab, span, wash, type Hue, type Joint, type Pt } from './scenic'

/**
 * 听瀑崖的房子、树和各处陈设。这里是白天，颜色比关卡里明快，太阳在右上
 */
const cliff: Hue = ['#f0e6d6', '#a89e98', '#565064']
const wood: Hue = ['#eab588', '#a4684c', '#54323a']
const bark: Hue = ['#c9a08c', '#80584e', '#40283a']
const blossom: Hue = ['#fff3f6', '#fbb4c8', '#c4648f']
const leafy: Hue = ['#cdea92', '#6cab5c', '#2f6a56']
const straw: Hue = ['#fff0b8', '#e2b563', '#96643a']

const defs = `${mossDef}${gradient('hvMoss', [[0, '#cdea92'], [0.5, '#6cab5c'], [1, '#2f6a56']])}${hueDown('hvWood', wood)}${hueAcross('hvPost', wood)}${hueDown('hvStone', cliff)}${hueAcross('hvStoneX', cliff)}`
const moss = (d: string) => slab(d, 'hvMoss', 1.4)
const tuftOf = (x: number, w: number, h: number) => mound(x, w, h, 'hvMoss')

/** 线桩上的大线轮：六根辐条，一只摇把。strung 是缠没缠着线 */
const wheel = (strung: boolean) => `<defs>${hueDown('whWood', wood)}</defs>
  <circle r="28" fill="none" stroke="${EDGE}" stroke-width="9"/><circle r="28" fill="none" stroke="#b87a58" stroke-width="6"/><circle r="29.6" fill="none" stroke="#f0c498" stroke-width="1.6"/>
  ${strung ? `<circle r="20" fill="#f4e6c8" stroke="${EDGE}" stroke-width="1.4"/>${[18, 15, 12].map((r) => `<circle r="${r}" fill="none" stroke="#c89c70" stroke-width="1.1"/>`).join('')}` : ''}
  ${Array.from({ length: 6 }, (_, i) => `<g transform="rotate(${i * 60})">${slab(box(-2.4, -26, 4.8, strung ? 9 : 24), 'whWood', 1.1)}</g>`).join('')}
  <circle r="6" fill="#8a5644" stroke="${EDGE}" stroke-width="1.5"/><circle cx="1.4" cy="-1.4" r="2.6" fill="#f0c498"/><circle cx="21" cy="-15" r="4.6" fill="#e0604c" stroke="${EDGE}" stroke-width="1.4"/>`

/** 乱石砌的墙：一层层大小不一的圆角石 */
function cobbles(x0: number, x1: number, y0: number, y1: number, size: number, seed: number) {
  let out = ''
  let row = 0
  for (let y = y1; y > y0 - size; y -= size, row++) {
    let x = x0 - roll(seed + row) * size
    for (let i = 0; x < x1; i++) {
      const w = size * span(seed + row * 17 + i * 5, 1, 1.9)
      const tone = roll(seed + row * 11 + i * 3)
      const fill = ['#8f8790', '#a79d9e', '#bdb1aa', '#9a909c'][Math.floor(tone * 4)]
      out += `<rect x="${r1(x + 0.8)}" y="${r1(y - size + 0.8)}" width="${r1(w - 1.6)}" height="${r1(size - 1.6)}" rx="${r1(size * 0.3)}" fill="${fill}" stroke="#4a4156" stroke-width="1.1"/>`
      out += ink(`M${q(x + size * 0.34, y - size + 2.6)}h${r1(w - size * 0.7)}`, '#fff4e0', 1.4, 0.5)
      x += w
    }
  }
  return out
}

/** 茅草顶：一层压着一层，草梢参差不齐 */
function thatch(x: number, ridge: number, eave: number, top: number, half: number, courses: number, seed: number, id: string) {
  const at = (t: number) => ({ y: ridge + (eave - ridge) * t, w: top + (half - top) * t ** 0.86 })
  let out = `<defs>${hueDown(id, straw)}</defs>`
  for (let n = courses; n >= 1; n--) {
    const [a, b] = [at((n - 1) / courses), at(n / courses)]
    const hem: Pt[] = []
    const count = Math.round(b.w / 4.6)
    for (let i = 0; i <= count * 2; i++) {
      const u = 1 - i / count
      hem.push([x + u * b.w, b.y + (i % 2 ? span(seed + n * 31 + i, 5, 12) : span(seed + n * 17 + i, -1, 2)) - Math.abs(u) ** 3 * 5])
    }
    out += slab(poly([[x - a.w, a.y - 2], [x + a.w, a.y - 2], ...hem]), id, 1.8)
    const strands = Array.from({ length: Math.round(b.w / 3) }, (_, i) => {
      const u = span(seed + n * 41 + i * 3, -0.97, 0.97)
      const [t0, t1] = [span(seed + i * 7 + n, 0, 0.3), span(seed + i * 5 + n, 0.6, 1.1)]
      return `M${q(x + u * (a.w + (b.w - a.w) * t0), a.y + (b.y - a.y) * t0)}L${q(x + u * (a.w + (b.w - a.w) * t1), a.y + (b.y - a.y) * t1)}`
    })
    out += ink(strands.filter((_, i) => i % 3).join(''), '#96643a', 1.3, 0.5) + ink(strands.filter((_, i) => i % 3 === 0).join(''), '#fff8d0', 1.4, 0.7)
    out += wash(poly([[x - a.w, a.y - 2], [x - a.w * 0.5, a.y - 2], [x - b.w * 0.62, b.y + 2], [x - b.w, b.y]]), '#54323a', 0.24)
  }
  return out + slab(`M${q(x - top - 7, ridge + 5)}C${q(x - top - 9, ridge - 9)} ${q(x + top + 9, ridge - 9)} ${q(x + top + 7, ridge + 5)}Z`, id, 1.8)
    + ink(Array.from({ length: 7 }, (_, i) => `M${q(x - top + (i * top) / 3, ridge - 5)}l-3,10`).join(''), '#96643a', 2.2, 0.8)
}

const flower = (x: number, y: number, s: number, petal = '#ffffff', core = '#ffcf4a') =>
  `<g transform="translate(${r1(x)} ${r1(y)}) scale(${s})">${[0, 72, 144, 216, 288].map((a) => `<ellipse transform="rotate(${a})" cx="0" cy="-3.6" rx="2.7" ry="3.5" fill="${petal}"/>`).join('')}<circle r="1.7" fill="${core}"/></g>`

const peachFruit = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})">${slab('M0,-9 C8,-15 14,-6 12,2 C10,9 4,12 0,13 C-4,12 -10,9 -12,2 C-14,-6 -8,-15 0,-9Z', 'hvPeach', 1.5)}${ink('M0,-8 C-3,-2 -2,5 0,11', '#c44a62', 1.3, 0.7)}${wash('M4,-7 C8,-7 10,-3 9,1 C7,-2 5,-4 4,-7Z', '#ffffff', 0.7)}${slab('M0,-10 C5,-18 14,-17 17,-12 C11,-8 5,-8 0,-10Z', 'hvMoss', 1.2)}</g>`
const peachDef = hueDown('hvPeach', ['#fff0c4', '#ffa48c', '#e8587a'])

/** 桃树的树干。树冠单独一张，好让它随风摇 */
const trunk = `<defs>${defs}</defs>
  ${limb([[-20, 5, 12], [-52, 2, 7], [-84, 6, 3]], bark)}${limb([[20, 5, 12], [50, 1, 7], [80, 6, 3]], bark)}
  ${limb([[0, 6, 27], [-9, -44, 18], [8, -98, 15], [0, -146, 11], [10, -196, 7]], bark, 1.9)}
  ${limb([[2, -96, 11], [-34, -138, 8], [-74, -166, 6], [-116, -190, 3]], bark)}${limb([[8, -112, 10], [42, -152, 7.6], [82, -178, 5.6], [122, -202, 3]], bark)}
  ${slab('M-6,-62 C-2,-72 8,-70 9,-61 C9,-52 -3,-50 -6,-62Z', '#40283a', 1.4)}${ink('M-9,-63 C-5,-76 12,-74 13,-60', '#c9a08c', 2, 0.8)}
  ${tuftOf(-26, 30, 11)}${tuftOf(30, 24, 8)}`
/** 树冠的坐标以树干分叉的地方为原点 */
const crownPuffs: [number, number, number][] = [[-146, -24, 32], [-110, -52, 42], [-64, -84, 46], [-10, -104, 50], [48, -98, 46], [98, -74, 44], [142, -42, 34], [-84, -20, 32], [-30, -36, 36], [30, -40, 36], [86, -24, 32]]
const crown = `${canopy('pcBack', [[-96, -8, 36], [-34, -14, 40], [36, -16, 40], [100, -10, 34]], ['#e88cb0', '#a85584', '#6c3468'], 91, '#ffc4d6')}
  ${canopy('pcFront', crownPuffs, blossom, 97, '#ffffff')}
  ${crownPuffs.flatMap(([x, y, r], i) => Array.from({ length: Math.round(r / 7) }, (_, k) => {
    const [a, d] = [k * 2.4 + i, Math.sqrt((k + 0.4) / (r / 7)) * r * 0.86]
    return flower(x + Math.cos(a) * d, y + Math.sin(a) * d, span(i * 9 + k, 0.95, 1.6), k % 4 ? '#ffffff' : '#ffe0ea', k % 3 ? '#ffcf4a' : '#f27a9c')
  })).join('')}
  ${[[-104, 2, 1], [-44, 8, 1.1], [44, 4, 1.05], [112, 0, 0.95], [4, -52, 0.95]].map(([x, y, s]) => peachFruit(x, y, s)).join('')}`

/** 仙石表面的一枚古字，刻痕里透着金光 */
const rune = (d: string) => ink(d, '#ffc24a', 7, 0.3) + ink(d, '#ffd97a', 3.4, 0.95) + ink(d, '#fffbe0', 1.3, 0.95)

const lanternRed = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="14" r="30" fill="url(#hvGlow)"/>${ink('M0,-14 V2', EDGE, 1.8)}${slab('M-12,14 C-12,-1 12,-1 12,14 C12,29 -12,29 -12,14Z', '#e8563c', 1.5)}${wash('M-5,14 C-5,4 5,4 5,14 C5,24 -5,24 -5,14Z', '#fff0b0', 0.95)}${ink('M-9,6 Q-11,14 -9,22 M9,6 Q11,14 9,22', '#a82c30', 1.2, 0.7)}${slab(box(-6, 0, 12, 3.4), '#e8bc6c', 1)}${slab(box(-6, 25, 12, 3.4), '#e8bc6c', 1)}${ink('M-2,29 V40 M2,29 V42 M0,29 V44', '#e8563c', 1.5)}</g>`
const glowDef = aura('hvGlow', '#ffbe6a', 0.6)

/** 几竿竹子 */
const stalk = (x: number, tall: number, sway: number, half: number, seed: number) => {
  const at = (t: number): Pt => [x + sway * t * t, -tall * t]
  const joints: Joint[] = Array.from({ length: 6 }, (_, i) => [...at(i / 5), half * (1 - i * 0.12)] as Joint)
  const rings = Array.from({ length: Math.floor(tall / 27) }, (_, i) => {
    const [px, py] = at((i + 0.7) / Math.floor(tall / 27) * 0.96)
    return ink(`M${q(px - half, py)}h${r1(half * 2)}`, '#2f5a3c', 2, 0.8) + ink(`M${q(px - half, py + 1.8)}h${r1(half * 2)}`, '#f0ffc0', 1, 0.8)
  }).join('')
  const leaves = Array.from({ length: 15 }, (_, i) => {
    const [px, py] = at(0.42 + (i / 15) * 0.6)
    const dir = i % 2 ? 1 : -1
    const [len, turn] = [span(seed + i, 20, 34), span(seed + i * 3, 6, 44)]
    return `<path d="M0,0 Q${r1(len * 0.45)},${r1(-len * 0.16)} ${r1(len)},${r1(len * 0.1)} Q${r1(len * 0.45)},${r1(len * 0.14)} 0,0Z" transform="translate(${q(px, py).replace(',', ' ')}) scale(${dir} 1) rotate(${r1(turn)})" fill="${['#9ed06c', '#6cab5c', '#4a8a54'][i % 3]}" stroke="#2f5a3c" stroke-width=".7"/>`
  }).join('')
  return limb(joints, ['#d8f090', '#84bc5c', '#3f7a4c'], 1.4) + rings + leaves
}

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 瀑布后面的洞口。洞口的大小要和 Homestead 里画的水帘对得上 */
  havenCave: {
    box: [-178, -256, 356, 264],
    body: (() => {
      const face = 'M-164,6 L-170,-62 L-154,-118 L-128,-166 L-96,-204 L-52,-232 L4,-242 L56,-230 L100,-200 L132,-156 L156,-104 L168,-48 L160,6Z'
      const hole = 'M-68,6 C-76,-58 -62,-134 0,-146 C62,-134 76,-58 68,6Z'
      const facets: [string, string, number][] = [
        ['M-170,-62 L-154,-118 L-128,-166 L-108,-120 L-118,-60 L-110,6 L-164,6Z', '#40384e', 0.42], ['M-128,-166 L-96,-204 L-66,-168 L-84,-118 L-108,-120Z', '#40384e', 0.24],
        ['M-96,-204 L-52,-232 L4,-242 L-10,-196 L-66,-168Z', '#fff6e2', 0.2], ['M4,-242 L56,-230 L100,-200 L62,-176 L-10,-196Z', '#fff6e2', 0.42],
        ['M100,-200 L132,-156 L156,-104 L112,-112 L62,-176Z', '#fff6e2', 0.3], ['M156,-104 L168,-48 L160,6 L120,6 L126,-54 L112,-112Z', '#fff6e2', 0.18], ['M112,-112 L126,-54 L120,6 L92,6 L88,-70Z', '#40384e', 0.2],
      ]
      // 一道暗缝挨着一道亮棱
      const chips = Array.from({ length: 30 }, (_, i) => {
        const [x, y, len, fat] = [span(i * 3 + 200, -158, 150), span(i * 7 + 200, -226, -20), span(i + 200, 18, 44), span(i * 5 + 200, 3, 8)]
        return wash(poly([[x, y], [x + fat, y + len * 0.5], [x + 3, y + len], [x - fat * 0.4, y + len * 0.5]]), '#40384e', 0.26) + wash(poly([[x, y], [x + fat, y + len * 0.5], [x + 3, y + len], [x + fat * 2, y + len * 0.46]]), '#fffaf0', 0.36)
      }).join('')
      return `<defs>${defs}<radialGradient id="cvDeep" cx=".5" cy=".84" r=".9"><stop offset="0" stop-color="#4fd8c4"/><stop offset=".34" stop-color="#1f6a80"/><stop offset=".72" stop-color="#0f2440"/><stop offset="1" stop-color="#080d1e"/></radialGradient><clipPath id="cvClip"><path d="${face}"/></clipPath></defs>
        ${slab(face, 'hvStone', 2)}<g clip-path="url(#cvClip)">${facets.map(([d, color, a]) => wash(d, color, a)).join('')}${chips}
        ${ink('M-128,-166 L-108,-120 L-118,-60 L-110,6 M-66,-168 L-84,-118 L-108,-120 M-10,-196 L-66,-168 M62,-176 L-10,-196 M112,-112 L62,-176 M112,-112 L126,-54 L120,6', '#4a4156', 1.8, 0.55)}${ink('M-94,-90 l-8,20 l7,16 M100,-150 l10,18 M-30,-214 l14,8 l18,-7 M138,-88 l-9,16 l8,18 M-146,-86 l10,14', '#4a4156', 1.8, 0.7)}${ink('M56,-229 L100,-199 L131,-155 L155,-103 L167,-48 L160,4', '#fff6e2', 4, 0.6)}</g>
        ${ink(hole, '#6c6272', 17)}${ink(hole, '#c8bcb4', 10)}${ink('M10,-150 C64,-134 80,-62 74,0', '#fff6e2', 4, 0.7)}${ink('M-74,-40 h-9 M-72,-84 l-9,-4 M-54,-122 l-7,-7 M-22,-146 l-3,-9 M24,-144 l4,-9 M55,-120 l8,-6 M71,-82 l9,-3 M75,-38 h9', '#4a4156', 1.8, 0.8)}
        ${slab(hole, 'cvDeep', 2)}
        ${[[-44, -120, 17, 40], [-14, -143, 13, 32], [18, -142, 12, 48], [44, -122, 13, 26]].map(([x, y, w, h]) => slab(`M${x - w / 2},${y} L${x + w / 2},${y} L${x + 1},${y + h}Z`, 'hvStoneX', 1.4)).join('')}
        ${[[-52, 4, 24, -0.2], [-40, 5, 15, 0.3], [48, 4, 27, 0.18], [36, 5, 16, -0.25]].map(([x, y, h, t]) => `<g transform="translate(${x} ${y}) rotate(${r1(t * 57)})"><circle cy="${-h * 0.5}" r="${h * 0.9}" fill="#7ff4e0" opacity=".2"/>${slab(`M-5,0 L-5,${-h * 0.7} L0,${-h} L5,${-h * 0.7} L5,0Z`, '#5fdccc', 1.2)}${wash(`M0,${-h} L5,${-h * 0.7} L5,0 L1,0Z`, '#eafffa', 0.6)}</g>`).join('')}
        <g transform="translate(116 0)">${slab('M-17,6 L-15,-44 L-6,-52 L8,-50 L15,-40 L17,6Z', 'hvStoneX', 1.7)}${rune('M0,-38 C-9,-36 -9,-24 0,-24 C6,-24 6,-32 0,-32 M-6,-16 H7 M0,-16 V-5')}</g>
        ${[[-104, -196, 78, 14], [-30, -236, 92, 16], [62, -226, 84, 15], [128, -156, 62, 13], [-150, -112, 48, 12]].map(([x, y, w, h], i) => moss(`M${x - w / 2},${y + 3} C${x - w / 2},${y - h} ${x + w / 2},${y - h} ${x + w / 2},${y + 3} ${Array.from({ length: 5 }, (_, k) => `q${r1(-w / 20)},${r1(span(i * 7 + k, 8, 19))} ${r1(-w / 10)},${r1(k % 2 ? 1 : -1)} q${r1(-w / 20)},${r1(span(i * 5 + k, 2, 7))} ${r1(-w / 10)},0`).join('')}Z`)).join('')}
        ${[[-86, -186, 74], [-104, -180, 46], [92, -204, 62], [112, -160, 80], [-140, -104, 52]].map(([x, y, len], i) => ink(`M${x},${y} q${i % 2 ? 6 : -6},${len / 2} ${i % 2 ? -2 : 2},${len}`, '#3f7a4c', 2) + Array.from({ length: Math.floor(len / 9) }, (_, k) => `<ellipse cx="${x + (k % 2 ? 4 : -4)}" cy="${y + 6 + k * 9}" rx="4" ry="2.1" transform="rotate(${k % 2 ? 34 : -34} ${x} ${y + 6 + k * 9})" fill="${k % 3 ? '#6cab5c' : '#b4dc7c'}"/>`).join('')).join('')}
        ${fern(-128, 4, 34, 5, '#9ed06c', '#4a8a54')}${fern(148, 4, 26, 9, '#9ed06c', '#4a8a54')}${tuftOf(-104, 28, 12)}${tuftOf(88, 20, 9)}${flower(-116, -12, 1.5)}${flower(-98, -10, 1.2, '#ffd0e0')}`
    })(),
  },
  peachTrunk: { box: [-128, -212, 262, 220], body: trunk },
  peachCrown: { box: [-186, -160, 372, 200], body: `<defs>${defs}${peachDef}</defs>${crown}` },
  /** 整棵的桃树，只拿来当远处的剪影 */
  peachTree: { box: [-186, -312, 372, 320], body: `${trunk}<g transform="translate(0 -150)">${canopy('ptAll', crownPuffs, blossom, 97, '#ffffff')}</g>` },
  /** 架在桃树上的木台。原点是台面左端 */
  treeDeck: {
    box: [-26, -40, 206, 152],
    body: `<defs>${defs}${glowDef}</defs>
      ${limb([[24, 60, 7], [6, 32, 6], [-4, 10, 5]], wood, 1.5)}${limb([[38, 66, 7], [84, 36, 6], [118, 10, 5]], wood, 1.5)}
      ${ink('M134,10 V106 M152,10 V106', '#54323a', 4.4)}${ink('M134,10 V106 M152,10 V106', '#e2b880', 2.2)}${[24, 42, 60, 78, 96].map((y) => slab(box(130, y, 26, 5), 'hvWood', 1.3)).join('')}
      ${slab(box(-12, 9, 176, 9), 'hvWood', 1.7)}
      ${Array.from({ length: 11 }, (_, i) => slab(box(-14 + i * 16.4, 0, 16.4, 10), i % 3 === 1 ? '#d09a70' : i % 3 ? '#c08a62' : '#b87e5a', 1.2)).join('')}${ink('M-13,1.2 H165', '#fff0cc', 2, 0.9)}
      ${ink('M-8,-26 Q22,-16 52,-27', '#54323a', 4)}${ink('M-8,-26 Q22,-16 52,-27', '#e2b880', 2)}${[-8, 52].map((x) => slab(box(x - 3, -32, 6, 33), 'hvPost', 1.4)).join('')}
      ${slab('M8,0 C6,-9 12,-12 26,-12 C40,-12 44,-9 42,0Z', '#5f86d0', 1.5)}${ink('M12,-7 Q25,-3 39,-7 M25,-12 V-1', '#2f4a90', 1.3, 0.7)}${wash('M28,-11 C38,-11 41,-8 40,-3 C37,-7 33,-9 28,-11Z', '#ffffff', 0.5)}
      ${lanternRed(-6, 34, 0.72)}${moss('M92,0 C90,-6 102,-8 108,-5 C116,-8 126,-5 124,0 q-4,8 -8,1 q-4,10 -9,1 q-5,7 -8,0Z')}`,
  },
  /** 石猴的茅屋：圆窗、半截门帘，檐下挂着灯笼和干果 */
  monkeyHut: {
    box: [-184, -266, 368, 274],
    body: `<defs>${defs}${glowDef}${peachDef}<radialGradient id="mhRoom" cx=".5" cy=".5" r=".8"><stop offset="0" stop-color="#fff2b8"/><stop offset=".5" stop-color="#ffc05c"/><stop offset="1" stop-color="#a8542f"/></radialGradient>${hueAcross('mhWall', ['#fbe4bc', '#d8b088', '#8a6058'])}<clipPath id="mhBase"><path d="${box(-130, -20, 260, 28)}"/></clipPath></defs>
      ${slab(box(-120, -156, 240, 146), 'mhWall', 1.9)}
      ${Array.from({ length: 16 }, (_, i) => ink(`M${-112 + i * 15},-154 V-18`, '#8a6058', 1.2, i % 4 ? 0.28 : 0.5)).join('')}${wash(box(-120, -156, 240, 34), '#54323a', 0.4)}
      ${[-120, -8, 104].map((x) => slab(box(x, -158, 16, 152), 'hvPost', 1.7)).join('')}${slab(box(-124, -80, 116, 9), 'hvWood', 1.5)}
      <circle cx="-60" cy="-104" r="29" fill="url(#mhRoom)" stroke="${EDGE}" stroke-width="1.8"/>${ink('M-60,-133 V-75 M-89,-104 H-31 M-80,-124 L-40,-84 M-40,-124 L-80,-84', '#7a4a3c', 2.6)}<circle cx="-60" cy="-104" r="29" fill="none" stroke="#a4684c" stroke-width="5.4"/><circle cx="-60" cy="-104" r="32.4" fill="none" stroke="${EDGE}" stroke-width="1.5"/>${ink('M-46,-132 A31,31 0 0 1 -29,-102', '#ffe6c0', 2, 0.9)}
      ${slab('M16,6 L16,-126 L96,-126 L96,6Z', '#3c2028', 1.8)}<ellipse cx="56" cy="-34" rx="44" ry="56" fill="url(#mhRoom)" opacity=".6"/>
      ${slab(box(26, -40, 24, 42), '#7a4438', 1.2)}${slab(box(62, -58, 26, 60), '#8a5040', 1.2)}${ink('M62,-40 h26 M62,-20 h26', '#54303a', 1.6)}${[[70, -44], [80, -43], [72, -24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#ffb08c" stroke="${EDGE}" stroke-width="1"/>`).join('')}
      ${slab('M18,-124 L54,-124 L52,-62 Q44,-56 36,-62 Q28,-68 20,-60Z', '#4c70bc', 1.6)}${slab('M58,-124 L94,-124 L92,-60 Q84,-68 76,-62 Q68,-56 60,-62Z', '#4c70bc', 1.6)}${ink('M24,-122 V-66 M46,-122 V-64 M66,-122 V-64 M88,-122 V-66', '#2c4684', 1.3, 0.6)}
      <g transform="translate(56 -94) scale(1.15)"><circle r="13" fill="#fbf0d6"/>${peachFruit(0, 0, 0.72)}</g>
      ${slab(box(10, -134, 92, 9), 'hvWood', 1.6)}
      <g clip-path="url(#mhBase)">${cobbles(-130, 130, -20, 6, 13, 3)}</g>${ink('M-130,-20 H16 M96,-20 H130', EDGE, 2)}
      ${slab(box(8, -8, 98, 8), 'hvStone', 1.6)}${slab(box(0, -1, 114, 8), 'hvStone', 1.6)}
      ${ink('M-104,-150 V-118 M-20,-150 V-124', '#7a5a48', 1.6)}${[-114, -108, -102, -96].map((x, i) => slab(`M${x},-120 q5,${8 + i % 2 * 3} 1,17 q-6,-6 -1,-17Z`, '#e0482f', 1)).join('')}${[0, 1, 2, 3].map((i) => `<ellipse cx="-20" cy="${-121 + i * 9}" rx="6.6" ry="5" fill="#f6dfae" stroke="${EDGE}" stroke-width="1"/>`).join('')}
      ${thatch(0, -250, -138, 92, 172, 4, 7, 'mhStraw')}
      ${moss('M-112,-216 C-104,-236 -66,-244 -46,-236 C-30,-242 -14,-232 -12,-222 q-6,14 -13,2 q-6,20 -15,3 q-8,16 -16,1 q-9,22 -18,4 q-8,12 -15,0 q-10,10 -23,-8Z')}${moss('M82,-172 C92,-186 122,-184 134,-168 q-6,13 -12,2 q-7,16 -14,1 q-8,11 -26,-3Z')}
      ${[[-86, -228, '#ffffff'], [-58, -236, '#ffd0e0'], [-32, -230, '#ffffff'], [104, -178, '#ffd0e0'], [40, -214, '#ffd0e0'], [64, -198, '#ffe8f0'], [-134, -164, '#ffd0e0']].map(([x, y, c]) => flower(Number(x), Number(y), 1.3, String(c))).join('')}
      ${lanternRed(142, -128, 0.94)}${lanternRed(-146, -128, 0.94)}
      ${tuftOf(-128, 24, 12)}${tuftOf(126, 22, 10)}`,
  },
  /** 衣箱和旁边的衣架。身上的衣甲挂在衣架正中 */
  gearRack: {
    box: [-130, -168, 270, 176],
    body: `<defs>${defs}${hueDown('grLac', ['#f08a6a', '#b43a34', '#5e1c2c'])}${hueDown('grGold', ['#fff4c0', '#eab850', '#96602c'])}</defs>
      ${slab(box(-118, -4, 132, 10), 'hvWood', 1.6)}
      ${slab('M-106,-4 L-103,-52 L-1,-52 L2,-4Z', 'grLac', 1.9)}${ink('M-104,-34 H0', '#5e1c2c', 1.4, 0.6)}
      ${slab('M-104,-68 C-96,-84 -80,-80 -74,-90 C-60,-82 -52,-90 -44,-80 C-34,-90 -16,-84 -4,-66 L-6,-58 L-102,-58Z', '#6c94e0', 1.6)}${slab('M-70,-60 C-68,-78 -52,-80 -46,-72 C-38,-78 -26,-72 -26,-60Z', '#f2d088', 1.4)}${ink('M-92,-74 q8,6 6,16 M-16,-76 q-6,6 -4,16 M-58,-74 q4,5 3,13 M-38,-72 q-3,5 -2,11', '#2f4a90', 1.3, 0.6)}
      ${slab('M-110,-52 C-108,-62 4,-62 6,-52 L4,-44 L-108,-44Z', 'grGold', 1.6)}
      ${slab('M-116,-96 L-110,-116 C-96,-126 -8,-126 6,-116 L12,-96 L-4,-86 L-100,-86Z', 'grLac', 1.9)}${wash('M-100,-90 L-4,-90 L-8,-112 L-96,-112Z', '#40141e', 0.5)}${ink('M-108,-114 C-94,-123 -10,-123 4,-114', '#ffd8b0', 2.2, 0.9)}
      ${[[-104, -16], [-10, -16], [-104, -46], [-10, -46]].map(([x, y]) => slab(box(x, y, 12, 12), 'grGold', 1.3)).join('')}${slab('M-64,-54 h24 v16 q-12,12 -24,0Z', 'grGold', 1.5)}<circle cx="-52" cy="-42" r="3" fill="#5a2c18"/>${ink('M-52,-42 v7', '#5a2c18', 2.2)}
      ${ink('M-90,-24 q8,-10 16,0 q-8,8 -16,0 M-32,-24 q8,-10 16,0 q-8,8 -16,0', '#ffd98a', 1.5, 0.8)}
      ${slab('M30,6 L36,-6 L46,-6 L52,6Z M84,6 L90,-6 L100,-6 L106,6Z', 'hvWood', 1.5)}${slab(box(38, -140, 6, 136), 'hvPost', 1.5)}${slab(box(92, -140, 6, 136), 'hvPost', 1.5)}${slab(box(38, -34, 60, 6), 'hvWood', 1.4)}
      ${slab('M12,-142 C14,-152 22,-154 28,-148 L108,-148 C114,-154 122,-152 124,-142 C118,-146 112,-142 108,-140 L28,-140 C24,-142 18,-146 12,-142Z', 'hvWood', 1.7)}${ink('M28,-146.6 H108', '#fff0cc', 1.6, 0.8)}
      ${slab('M22,-142 C18,-116 24,-96 18,-70 L34,-66 C38,-94 32,-118 36,-142Z', '#e0503c', 1.5)}${ink('M26,-140 C23,-116 28,-96 24,-72', '#8c2430', 1.3, 0.6)}`,
  },
  /** 仙石：石猴就是从这道裂口里蹦出来的 */
  spiritStone: {
    box: [-168, -266, 336, 276],
    body: (() => {
      const left = 'M-8,2 L-104,4 C-134,-30 -138,-96 -112,-152 C-92,-198 -56,-228 -24,-234 L-34,-196 L-12,-168 L-30,-132 L-6,-98 L-26,-58 L-4,-28Z'
      const right = 'M14,2 L108,4 C136,-28 142,-90 118,-144 C100,-188 70,-216 40,-226 L22,-190 L38,-160 L16,-126 L36,-90 L14,-54 L30,-24Z'
      const facets = (list: [string, number][]) => list.map(([d, light]) => wash(d, light > 0 ? '#fff6e4' : '#3c344c', Math.abs(light))).join('')
      const leftFacets = facets([['M-24,-234 L-34,-196 L-62,-176 L-84,-206Z', 0.3], ['M-34,-196 L-12,-168 L-30,-132 L-64,-128 L-62,-176Z', 0.16], ['M-62,-176 L-64,-128 L-102,-104 L-120,-140 L-84,-206Z', -0.14], ['M-30,-132 L-6,-98 L-26,-58 L-58,-72 L-64,-128Z', 0.1], ['M-64,-128 L-58,-72 L-94,-46 L-102,-104Z', -0.16], ['M-26,-58 L-4,-28 L-8,2 L-52,4 L-58,-72Z', -0.08], ['M-58,-72 L-52,4 L-104,4 L-94,-46Z', -0.24]])
      const rightFacets = facets([['M40,-226 L22,-190 L38,-160 L74,-172 L82,-198Z', 0.4], ['M38,-160 L16,-126 L36,-90 L72,-112 L74,-172Z', 0.16], ['M74,-172 L82,-198 L118,-144 L112,-106 L72,-112Z', 0.34], ['M36,-90 L14,-54 L30,-24 L66,-44 L72,-112Z', -0.1], ['M72,-112 L112,-106 L128,-70 L104,-40 L66,-44Z', 0.18], ['M30,-24 L14,2 L108,4 L104,-40 L66,-44Z', -0.16]])
      const seams = 'M-62,-176 L-64,-128 L-58,-72 L-52,4 M-34,-196 L-62,-176 L-84,-206 M-30,-132 L-64,-128 L-102,-104 M-26,-58 L-58,-72 L-94,-46 M38,-160 L74,-172 L82,-198 M74,-172 L72,-112 L66,-44 L30,-24 M36,-90 L72,-112 L112,-106 M66,-44 L104,-40'
      return `<defs>${defs}${aura('ssAura', '#ffd46a', 0.62)}<linearGradient id="ssFire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cc"/><stop offset=".5" stop-color="#ffc648"/><stop offset="1" stop-color="#ff9a34"/></linearGradient>${hueAcross('ssLeft', ['#d8ccc0', '#8c828c', '#4a4258'])}${hueAcross('ssRight', ['#fff2de', '#b8aca4', '#7c7280'])}<clipPath id="ssL"><path d="${left}"/></clipPath><clipPath id="ssR"><path d="${right}"/></clipPath></defs>
        <ellipse cx="2" cy="-122" rx="166" ry="140" fill="url(#ssAura)"/>
        ${slab('M-150,8 L-142,-8 L142,-8 L150,8Z', 'hvStone', 1.8)}${slab('M-128,-8 L-122,-20 L122,-20 L128,-8Z', 'hvStone', 1.7)}${ink('M-140,-7 H140 M-120,-19 H120', '#fff8ea', 1.6, 0.8)}
        ${Array.from({ length: 11 }, (_, i) => ink(`M${-130 + i * 25},4 q3,-9 9,-7 q5,2 2,6 M${-121 + i * 25},-3 q6,-4 10,2`, '#6c6272', 1.4, 0.7)).join('')}
        <g transform="translate(0 -12)">
        ${wash('M-24,-234 L-34,-196 L-12,-168 L-30,-132 L-6,-98 L-26,-58 L-4,-28 L-8,2 L14,2 L30,-24 L14,-54 L36,-90 L16,-126 L38,-160 L22,-190 L40,-226 C18,-240 -4,-242 -24,-234Z', '#ff9a34', 1)}
        <path d="M-24,-234 L-34,-196 L-12,-168 L-30,-132 L-6,-98 L-26,-58 L-4,-28 L-8,2 L14,2 L30,-24 L14,-54 L36,-90 L16,-126 L38,-160 L22,-190 L40,-226 C18,-240 -4,-242 -24,-234Z" fill="url(#ssFire)"/>${wash('M-8,-230 L-14,-194 L6,-166 L-8,-130 L14,-96 L-4,-58 L10,-28 L4,0 L10,0 L22,-26 L6,-56 L26,-92 L6,-128 L26,-162 L8,-192 L20,-228Z', '#fffdf0', 0.95)}
        ${slab(left, 'ssLeft', 2)}${slab(right, 'ssRight', 2)}
        <g clip-path="url(#ssL)">${leftFacets}${wash('M-140,8 L-140,-240 L-70,-230 C-116,-170 -120,-70 -92,8Z', '#40384e', 0.3)}${ink('M-24,-234 L-34,-196 L-12,-168 L-30,-132 L-6,-98 L-26,-58 L-4,-28 L-8,2', '#ffe08a', 7, 0.75)}</g>
        <g clip-path="url(#ssR)">${rightFacets}${ink('M40,-226 C70,-216 100,-188 118,-144 C142,-90 136,-28 108,4', '#fffaf0', 8, 0.55)}${ink('M40,-226 L22,-190 L38,-160 L16,-126 L36,-90 L14,-54 L30,-24 L14,2', '#ffe08a', 7, 0.6)}</g>
        ${ink(seams, '#4a4156', 1.5, 0.38)}${ink(seams, '#fff8ea', 0.8, 0.4)}${ink('M-104,-60 l12,16 l-6,18 M-70,-206 l8,14 M100,-60 l-10,14 l8,20 M74,-200 l-6,16 l9,10', '#4a4156', 1.8, 0.6)}
        ${rune('M-82,-152 C-72,-166 -56,-160 -60,-147 C-64,-136 -79,-139 -75,-148')}${rune('M-92,-98 L-68,-105 L-74,-84 L-52,-90')}${rune('M-84,-50 C-72,-62 -58,-46 -46,-56')}${rune('M72,-150 L90,-140 L75,-128 L95,-118')}${rune('M64,-86 C78,-99 96,-85 85,-73 C75,-65 63,-75 73,-81')}${rune('M58,-40 L86,-46')}
        ${moss('M-128,-118 C-140,-150 -116,-176 -94,-182 C-88,-170 -92,-166 -94,-158 q8,8 1,16 q2,14 -8,14 q-2,12 -11,6 q-8,14 -16,4Z')}${moss('M88,-200 C112,-192 134,-166 138,-140 q-8,8 -12,-3 q-8,4 -9,-9 q-9,2 -9,-11 q-9,0 -10,-12 q-9,-4 -10,-25Z')}</g>
        ${slab('M-48,6 C-52,-8 52,-8 48,6 C40,13 -40,13 -48,6Z', '#e0b464', 1.7)}<ellipse cx="0" cy="0" rx="42" ry="6.4" fill="#f4d692"/>${ink('M-30,0 C-14,-5 14,-5 30,0 M-20,3 C-8,1 8,1 20,3 M-12,-2 C-4,-4 4,-4 12,-2', '#a0703a', 1.5, 0.75)}
        ${[-104, 104].map((x) => `<circle cx="${x}" cy="-36" r="22" fill="url(#ssAura)"/>${slab(`M${x - 6},-20 L${x - 5},-36 L${x + 5},-36 L${x + 6},-20Z`, '#fbeedd', 1.3)}${slab(`M${x},-52 C${x + 6},-44 ${x + 4},-37 ${x},-36 C${x - 4},-37 ${x - 6},-44 ${x},-52Z`, '#ffb43c', 1)}`).join('')}
        ${tuftOf(-140, 18, 9)}${tuftOf(138, 20, 10)}${flower(-150, -9, 1.4)}${flower(146, -12, 1.5, '#ffd0e0')}`
    })(),
  },
  /** 瓮爷的铁匠铺：石头炉子、风箱、挂着的家什 */
  smithy: {
    box: [-204, -292, 408, 300],
    body: `<defs>${defs}${glowDef}${aura('smGlow', '#ffa04a', 0.7)}<radialGradient id="smFire" cx=".5" cy=".95" r=".95"><stop offset="0" stop-color="#fffbd6"/><stop offset=".34" stop-color="#ffbe4c"/><stop offset=".7" stop-color="#d8482c"/><stop offset="1" stop-color="#3c1424"/></radialGradient>
        <clipPath id="smBody"><path d="M-104,6 C-110,-60 -84,-122 -40,-130 L-40,-272 L12,-272 L12,-130 C56,-122 84,-62 78,6Z"/></clipPath>${hueDown('smIron', ['#c8d0e0', '#6c7488', '#2c3044'])}</defs>
      ${wash('M-150,-150 H146 V6 H-150Z', '#40283a', 0.36)}${Array.from({ length: 11 }, (_, i) => ink(`M${-140 + i * 28},-150 V4`, '#2c1c2c', 1.3, 0.4)).join('')}
      <path d="M-104,6 C-110,-60 -84,-122 -40,-130 L-40,-272 L12,-272 L12,-130 C56,-122 84,-62 78,6Z" fill="#8f8790" stroke="${EDGE}" stroke-width="2.2"/><g clip-path="url(#smBody)">${cobbles(-116, 90, -276, 6, 17, 21)}${wash('M-116,8 L-116,-130 L-40,-130 L-40,-276 L-24,-276 L-24,-124 C-64,-112 -80,-56 -74,8Z', '#2c1c34', 0.4)}${ink('M12,-272 L12,-130 C56,-122 84,-62 78,6', '#fff4dc', 6, 0.42)}<ellipse cx="-14" cy="-22" rx="92" ry="66" fill="url(#smGlow)"/></g>
      ${slab(box(-46, -284, 64, 14), 'hvStone', 1.8)}
      ${slab('M-58,6 C-62,-44 -42,-74 -13,-74 C16,-74 36,-44 32,6 L20,6 C22,-36 8,-60 -13,-60 C-34,-60 -48,-36 -46,6Z', 'hvStone', 1.7)}${ink('M-58,-20 l12,2 M-52,-44 l10,6 M-36,-66 l6,10 M-13,-74 v13 M10,-66 l-6,10 M26,-44 l-10,6 M32,-20 l-12,2', '#5a5064', 1.6)}
      ${slab('M-46,6 C-48,-36 -34,-60 -13,-60 C8,-60 22,-36 20,6Z', 'smFire', 1.7)}${wash('M-38,6 C-36,-14 -28,-12 -26,-30 C-17,-20 -12,-32 -8,-42 C0,-24 8,-26 9,-10 L15,6Z', '#ffd45c', 0.95)}${wash('M-26,6 C-24,-6 -16,-6 -13,-20 C-6,-8 1,-8 1,6Z', '#fffde0', 0.95)}
      ${slab(box(60, -26, 78, 32), 'hvWood', 1.8)}${ink('M62,-15 h74 M62,-5 h74 M80,-26 v32 M118,-26 v32', '#54323a', 1.4, 0.7)}${slab('M138,-14 h22 v5 h-22Z', '#a4684c', 1.4)}${slab(box(158, -22, 6, 20), 'hvPost', 1.3)}${slab('M46,-16 L62,-20 L62,-4 L46,-8Z', 'smIron', 1.4)}
      ${slab('M96,-28 C94,-46 98,-56 104,-60 L132,-60 C138,-56 142,-46 140,-28Z', 'hvPost', 1.7)}${ink('M95,-36 H141 M97,-52 H139', '#6c7488', 3)}<ellipse cx="118" cy="-60" rx="14" ry="3.6" fill="#7ac4dc" stroke="${EDGE}" stroke-width="1.4"/>${ink('M112,-60 L104,-92 M124,-60 L134,-88', '#54323a', 5)}${ink('M112,-60 L104,-92 M124,-60 L134,-88', '#c8906c', 2.6)}
      ${slab(box(34, -142, 112, 7), 'hvWood', 1.5)}${[52, 74, 96, 120].map((x) => ink(`M${x},-135 v8`, EDGE, 1.7)).join('')}${slab('M49,-127 h6 v22 h-6Z M43,-105 h18 v11 h-18Z', 'smIron', 1.4)}${ink('M71,-127 L68,-92 M77,-127 L80,-92', EDGE, 5)}${ink('M71,-127 L68,-92 M77,-127 L80,-92', '#a8b0c4', 2.6)}${slab('M96,-128 L102,-114 L99,-88 L93,-88 L90,-114Z', 'smIron', 1.4)}${slab('M112,-127 C128,-127 132,-114 120,-104 C124,-114 120,-120 112,-122Z', 'smIron', 1.4)}
      ${[-158, 146].map((x) => slab(box(x, -160, 14, 166), 'hvPost', 1.8) + slab(box(x - 4, -6, 22, 12), 'hvStone', 1.5)).join('')}${slab(box(-166, -166, 334, 11), 'hvWood', 1.7)}
      ${thatch(4, -232, -158, 100, 196, 3, 23, 'smStraw')}${slab(box(-40, -286, 52, 58), '#8f8790', 1.8)}<g clip-path="url(#smBody)"><g>${cobbles(-40, 12, -272, -230, 15, 57)}</g></g>${slab(box(-46, -290, 64, 13), 'hvStone', 1.8)}${wash(box(-40, -277, 12, 48), '#2c1c34', 0.34)}
      ${moss('M58,-226 C70,-238 104,-232 112,-218 q-7,14 -13,2 q-7,18 -15,2 q-8,12 -26,-6Z')}${lanternRed(172, -150, 0.8)}
      ${slab('M-190,6 C-190,-12 -178,-22 -166,-18 C-156,-28 -140,-18 -140,6Z', '#3c3444', 1.6)}${wash('M-172,-14 l8,-3 l5,6 l-7,4Z M-156,-8 l8,-2 l2,6 l-8,2Z M-182,-2 l7,-3 l5,5Z', '#8c849c', 0.8)}`,
  },
  /** 钟亭：朱柱青瓦，梁上留着挂钟的铁钩 */
  bellFrame: {
    box: [-152, -296, 304, 304],
    body: `<defs>${defs}${tileDef}${hueAcross('bfRed', ['#ff9a74', '#c83c34', '#6c1c30'])}${hueDown('bfBeam', ['#f0745c', '#b83434', '#6c1c30'])}${hueDown('bfGold', ['#fff4c0', '#eab850', '#96602c'])}</defs>
      ${slab('M-112,8 L-106,-6 L106,-6 L112,8Z', 'hvStone', 1.8)}${ink('M-105,-5 H105', '#fff8ea', 1.6, 0.8)}
      ${[-78, 78].map((x) => `${slab(box(x - 9, -190, 18, 172), 'bfRed', 1.8)}${slab(`M${x - 17},-6 C${x - 18},-16 ${x - 12},-20 ${x - 11},-22 L${x + 11},-22 C${x + 12},-20 ${x + 18},-16 ${x + 17},-6Z`, 'hvStoneX', 1.6)}${slab(box(x - 10.5, -160, 21, 7), 'bfGold', 1.2)}${slab(box(x - 10.5, -42, 21, 6), 'bfGold', 1.2)}`).join('')}
      ${slab(box(-106, -190, 212, 18), 'bfBeam', 1.8)}${ink('M-104,-188 H104', '#ffd8b0', 1.8, 0.8)}${slab(box(-70, -168, 140, 9), 'bfBeam', 1.5)}
      ${Array.from({ length: 7 }, (_, i) => `<circle cx="${-84 + i * 28}" cy="-181" r="4.6" fill="${i % 2 ? '#4c8ab8' : '#4ca884'}" stroke="#ffe2a0" stroke-width="1.5"/>`).join('')}
      ${ink('M-69,-160 q14,2 18,18 M69,-160 q-14,2 -18,18', '#6c1c30', 6)}${ink('M-69,-160 q14,2 18,18 M69,-160 q-14,2 -18,18', '#e0604c', 3.2)}
      ${[-88, -53, -18, 18, 53, 88].map((x) => slab(`M${x - 12},-198 L${x - 7},-190 L${x + 7},-190 L${x + 12},-198Z`, 'bfBeam', 1.3)).join('')}
      ${ink('M0,-160 V-146', EDGE, 7)}${ink('M0,-160 V-146', '#a8b0c4', 3.4)}<circle cx="0" cy="-143" r="5" fill="none" stroke="${EDGE}" stroke-width="4.6"/><circle cx="0" cy="-143" r="5" fill="none" stroke="#a8b0c4" stroke-width="2"/>
      ${roof(0, -200, 134, 46, 'obTile')}${slab('M-7,-252 L7,-252 L5,-257 L-5,-257Z M0,-256 C-8,-262 -9,-270 0,-282 C9,-270 8,-262 0,-256Z', 'bfGold', 1.5)}
      ${[-128, 128].map((x) => `${ink(`M${x},-206 V-194`, EDGE, 1.6)}${slab(`M${x - 5},-186 C${x - 5},-194 ${x + 5},-194 ${x + 5},-186 L${x + 7},-181 L${x - 7},-181Z`, 'bfGold', 1.2)}${ink(`M${x},-181 V-172`, '#e0503c', 1.8)}`).join('')}
      <g transform="translate(100 0) rotate(8)">${slab(box(-2.6, -84, 5.2, 88), 'hvPost', 1.3)}${slab('M-13,-100 h26 v17 h-26Z', 'hvWood', 1.6)}${slab(box(-13, -97, 26, 3.4), 'bfGold', 1)}</g>
      ${tuftOf(-100, 20, 10)}${tuftOf(60, 18, 8)}${flower(-110, -12, 1.4, '#ffd0e0')}`,
  },
  /** 荷花池边：石头、荷叶荷花、芦苇和一根引水的竹管。水面在脚下的剖面里 */
  pondBasin: {
    box: [-164, -132, 328, 146],
    body: `<defs>${defs}${hueDown('pdPad', ['#c0ec9c', '#4fa468', '#1f6450'])}${hueDown('pdLotus', ['#ffffff', '#ffb4cc', '#e0608e'])}</defs>
      ${Array.from({ length: 9 }, (_, i) => { const x = -150 + i * 7 + roll(i) * 4; const h = span(i * 3, 58, 104); return ink(`M${r1(x)},4 Q${r1(x + 2)},${r1(-h * 0.6)} ${r1(x + span(i, -10, 14))},${r1(-h)}`, i % 2 ? '#5c9a54' : '#8cc468', 2.6) + (i % 3 ? '' : `<ellipse cx="${r1(x + span(i, -10, 14))}" cy="${r1(-h - 7)}" rx="3.4" ry="11" fill="#9a6440" stroke="${EDGE}" stroke-width="1.1"/>`) }).join('')}
      ${[[-112, 0, 25, 19], [-80, 3, 21, 15], [94, 2, 25, 18], [124, 1, 27, 22], [-140, 4, 18, 13], [66, 4, 17, 12]].map(([x, y, w, h], i) => slab(poly([[x - w, y + 6], [x - w * 0.86, y - h * 0.6], [x - w * 0.3, y - h], [x + w * 0.5, y - h * 0.9], [x + w, y - h * 0.2], [x + w * 0.94, y + 6]]), 'hvStone', 1.7) + wash(poly([[x - w * 0.3, y - h], [x + w * 0.5, y - h * 0.9], [x + w, y - h * 0.2], [x + w * 0.2, y - h * 0.44]]), '#fffaf0', 0.45) + (i % 2 ? moss(`M${x - w * 0.8},${y - h * 0.55} L${x - w * 0.3},${y - h - 3} L${x + w * 0.3},${y - h - 2} q-3,9 -8,2 q-5,9 -10,2 q-5,8 -10,1Z`) : '')).join('')}
      ${slab('M-46,8 L-44,-6 L-30,-14 L26,-15 L42,-7 L46,8Z', 'hvStone', 1.7)}${wash('M-30,-14 L26,-15 L42,-7 L-8,-6Z', '#fffaf0', 0.4)}
      ${[[-66, -38, 27], [70, -46, 25], [-94, -58, 21], [98, -24, 22]].map(([x, y, r], i) => ink(`M${x * 0.94},6 Q${x * 0.9},${y * 0.5} ${x},${y}`, '#2f7050', 3) + slab(`M${x - r},${y} C${x - r * 0.8},${y - r * 0.5} ${x + r * 0.8},${y - r * 0.5} ${x + r},${y} C${x + r * 0.7},${y + r * 0.44} ${x - r * 0.7},${y + r * 0.44} ${x - r},${y}Z`, 'pdPad', 1.5) + ink(`M${x},${y - r * 0.06} L${x - r * 0.7},${y - 2} M${x},${y - r * 0.06} L${x + r * 0.7},${y - 2} M${x},${y - r * 0.06} L${x - r * 0.4},${y + r * 0.24} M${x},${y - r * 0.06} L${x + r * 0.42},${y + r * 0.24}`, i % 2 ? '#d8f8b8' : '#c0ec9c', 1.1, 0.8)).join('')}
      ${[[-80, -84, 1.1], [86, -76, 1]].map(([x, y, s]) => ink(`M${x * 0.92},6 Q${x * 0.86},${y * 0.5} ${x},${y}`, '#2f7050', 2.8) + `<g transform="translate(${x} ${y}) scale(${s})">${[-58, 58, -34, 34, 0].map((a) => `<g transform="rotate(${a})">${slab('M0,4 C-10,-6 -7,-22 0,-29 C7,-22 10,-6 0,4Z', 'pdLotus', 1.3)}</g>`).join('')}${slab('M-7,2 C-6,-5 6,-5 7,2 C4,5 -4,5 -7,2Z', '#ffd45c', 1.1)}</g>`).join('')}
      ${slab(box(140, -82, 7, 88), '#84bc5c', 1.5)}${ink('M140,-52 h7 M140,-24 h7', '#2f5a3c', 2)}<g transform="rotate(12 143 -78)">${slab(box(100, -82, 52, 8), '#a4d070', 1.5)}${ink('M120,-82 v8 M138,-82 v8', '#2f5a3c', 1.8)}</g>
      ${flower(-122, -24, 1.4, '#a9b8ff', '#fff4c0')}${flower(116, -28, 1.4)}`,
  },
  /** 画案后面的画架，挂着两幅画。单独一张，秃笔翁站在它和画案中间 */
  scholarWall: {
    box: [-98, -196, 160, 204],
    body: `<defs>${defs}</defs>
      ${[-82, 40].map((x) => slab(box(x, -186, 7, 192), 'hvPost', 1.5)).join('')}${slab('M-94,-184 C-92,-192 -86,-192 -82,-188 L44,-188 C50,-192 56,-192 58,-184 L54,-180 L-90,-180Z', 'hvWood', 1.6)}
      ${[[-70, 54, 104], [-8, 44, 92]].map(([x, w, h], i) => `${ink(`M${x + w / 2},-182 l-10,8 M${x + w / 2},-182 l10,8`, EDGE, 1.4)}${slab(box(x - 3, -176, w + 6, 5), '#7a3c34', 1.2)}${slab(box(x, -171, w, h), i ? '#a9b8d8' : '#d8b48c', 1.4)}${slab(box(x + 5, -162, w - 10, h - 20), '#fbf4e2', 1)}${slab(box(x - 3, -171 + h, w + 6, 5), '#7a3c34', 1.2)}
        ${i ? `${ink(`M${x + 14},-92 C${x + 16},-114 ${x + 24},-126 ${x + 20},-146`, '#4a4458', 2.4)}${[[18, -120, 1], [26, -136, -1], [16, -146, 1], [28, -112, -1], [14, -104, 1]].map(([dx, y, d]) => `<path d="M${x + dx},${y} q${d * 10},-8 ${d * 15},2 q${-d * 6},4 ${-d * 15},-2Z" fill="#4a4458"/>`).join('')}` : `${wash(`M${x + 8},-106 L${x + 18},-138 L${x + 26},-122 L${x + 34},-150 L${x + 46},-106Z`, '#6c8494', 0.8)}${wash(`M${x + 8},-96 Q${x + 26},-108 ${x + 48},-96 V-90 H${x + 8}Z`, '#94aeb4', 0.7)}<circle cx="${x + 42}" cy="-152" r="4.6" fill="#e0604c"/>`}<rect x="${x + w - 13}" y="-104" width="5" height="6" fill="#d0402f"/>`).join('')}`,
  },
  /** 画案：笔架、砚台、摊开的纸，脚边一缸卷轴 */
  scholarDesk: {
    box: [-90, -96, 226, 104],
    body: `<defs>${defs}${hueDown('sdVat', ['#ffffff', '#c4d0f0', '#5c74b8'])}</defs>
      ${[-64, 62].map((x) => slab(`M${x - 5},6 C${x - 8},-6 ${x - 3},-14 ${x - 4},-46 L${x + 5},-46 C${x + 4},-14 ${x + 9},-6 ${x + 6},6Z`, 'hvPost', 1.5)).join('')}${slab('M-62,-40 C-40,-30 -30,-44 0,-34 C30,-44 40,-30 62,-40 L62,-46 L-62,-46Z', 'hvWood', 1.3)}
      ${slab('M-82,-56 C-86,-62 -80,-64 -76,-58 L76,-58 C80,-64 86,-62 82,-56 L78,-46 L-78,-46Z', 'hvWood', 1.7)}${ink('M-74,-57 H74', '#fff0cc', 1.7, 0.9)}
      ${slab('M-34,-59 L34,-61 L40,-56 L-30,-55Z', '#fffaee', 1.2)}${ink('M-18,-58 q8,-2 12,0 M2,-59 q8,-1 16,-0.6', '#3c3450', 1.7)}${slab(box(-36, -62, 6, 7), '#6c94c0', 1.1)}
      ${ink('M-66,-58 V-88 M-44,-58 V-88', EDGE, 4.4)}${ink('M-66,-58 V-88 M-44,-58 V-88', '#c8906c', 2)}${slab('M-72,-88 q17,-7 34,0 l-2,4 h-30Z', 'hvWood', 1.3)}${[-63, -55, -47].map((x, i) => ink(`M${x},-84 V-70`, ['#d0503c', '#4c70bc', '#4ca884'][i], 2.6) + `<path d="M${x - 2.4},-70 h4.8 L${x},-61Z" fill="#3c3450"/>`).join('')}
      ${slab('M50,-58 C50,-66 72,-66 72,-58Z', '#5c5470', 1.4)}<ellipse cx="61" cy="-63.4" rx="7.4" ry="1.8" fill="#1c1830"/>
      <g transform="translate(210 0)">${slab('M-116,4 C-122,-12 -120,-32 -114,-38 L-86,-38 C-80,-32 -78,-12 -84,4Z', 'sdVat', 1.6)}${ink('M-117,-22 Q-100,-15 -83,-22 M-116,-8 Q-100,-1 -84,-8 M-106,-30 q6,-5 11,0 q-5,5 -11,0', '#4c64ac', 1.6)}${[[-110, -66, -8], [-101, -74, 0], [-92, -62, 9]].map(([x, y, t], i) => `<g transform="rotate(${t} ${x} -38)">${slab(box(x - 4, y, 8, -38 - y + 3), ['#fbf0d6', '#e8d4b0', '#f4e6c8'][i], 1.3)}${ink(`M${x - 4},${y + 8} h8`, '#d0503c', 2.2)}<ellipse cx="${x}" cy="${y}" rx="4" ry="1.7" fill="#c8a47c" stroke="${EDGE}" stroke-width="1"/></g>`).join('')}</g>
      ${tuftOf(108, 18, 6)}`,
  },
  /** 拴断线鸢的线桩：石座上两根木柱夹着一只大线轮。轮子另外摆，才转得起来 */
  kiteWinch: {
    box: [-64, -104, 128, 112],
    body: `<defs>${defs}${hueDown('kwRope', ['#fff4d4', '#e4c48c', '#a87c50'])}</defs>
      ${slab('M-50,8 L-44,-8 C-30,-14 30,-14 44,-8 L50,8Z', 'hvStone', 1.7)}${ink('M-42,-8 C-28,-13 28,-13 42,-8', '#fff8ea', 1.8, 0.8)}
      ${[-24, 24].map((x) => `${slab(`M${x - 6},-8 L${x - 5},-90 C${x - 5},-97 ${x + 5},-97 ${x + 5},-90 L${x + 6},-8Z`, 'hvPost', 1.6)}${slab(box(x - 6.6, -34, 13.2, 6), 'kwRope', 1.1)}`).join('')}
      ${slab(box(-30, -22, 60, 8), 'hvWood', 1.5)}${ink('M-28,-20.6 H28', '#fff0cc', 1.4, 0.9)}
      ${ink('M24,-88 C38,-86 40,-76 34,-68 S38,-54 46,-52', '#a8303a', 4.2)}${ink('M24,-88 C38,-86 40,-76 34,-68 S38,-54 46,-52', '#ff8a74', 2)}
      ${tuftOf(-44, 17, 8)}${tuftOf(46, 15, 7)}${flower(-52, -10, 1.3)}${flower(54, -8, 1.2, '#a9b8ff', '#fff4c0')}`,
  },
  winchWheel: { box: [-34, -34, 68, 68], body: wheel(true) },
  winchBare: { box: [-34, -34, 68, 68], body: wheel(false) },
  /** 山门：出发和回来都打这儿过 */
  havenGate: {
    box: [-196, -334, 392, 342],
    body: `<defs>${defs}${tileDef}${glowDef}${hueAcross('hgRed', ['#ff9a74', '#c83c34', '#6c1c30'])}${hueDown('hgBeam', ['#f0745c', '#b83434', '#6c1c30'])}${hueDown('hgGold', ['#fff4c0', '#eab850', '#96602c'])}</defs>
      ${slab('M-188,8 L-180,-6 L180,-6 L188,8Z', 'hvStone', 1.8)}${ink('M-179,-5 H179', '#fff8ea', 1.6, 0.8)}
      ${[-1, 1].map((d) => `${slab(box(d * 158 - 7, -168, 14, 158), 'hgRed', 1.7)}${slab(box(d * 122 - 34, -170, 68, 12), 'hgBeam', 1.6)}${slab(box(d * 122 - 34, -150, 68, 7), 'hgBeam', 1.4)}${roof(d * 128, -176, 66, 28, 'obTile')}`).join('')}
      ${[-86, 86].map((x) => `${slab(box(x - 11, -238, 22, 228), 'hgRed', 1.9)}${slab(box(x - 13, -206, 26, 7), 'hgGold', 1.2)}${slab(box(x - 13, -64, 26, 6), 'hgGold', 1.2)}
        ${slab(`M${x - 24},6 L${x - 21},-14 L${x + 21},-14 L${x + 24},6Z`, 'hvStone', 1.7)}<circle cx="${x}" cy="-32" r="20" fill="url(#hvStoneX)" stroke="${EDGE}" stroke-width="1.7"/><circle cx="${x}" cy="-32" r="13" fill="none" stroke="#6c6272" stroke-width="1.6"/>${ink(`M${x - 8},-32 q4,-9 9,-3 q4,6 -3,7 M${x + 8},-32 q-4,9 -9,3`, '#6c6272', 1.6)}${ink(`M${x + 6},-51 A20,20 0 0 1 ${x + 19},-30`, '#fffaf0', 2.2, 0.9)}`).join('')}
      ${slab(box(-112, -238, 224, 17), 'hgBeam', 1.8)}${slab(box(-76, -196, 152, 11), 'hgBeam', 1.6)}${ink('M-110,-236 H110 M-74,-195 H74', '#ffd8b0', 1.8, 0.8)}
      ${Array.from({ length: 7 }, (_, i) => `<circle cx="${-90 + i * 30}" cy="-229.5" r="4.4" fill="${i % 2 ? '#4c8ab8' : '#4ca884'}" stroke="#ffe2a0" stroke-width="1.5"/>`).join('')}
      ${slab(box(-38, -224, 76, 32), '#2c3a70', 1.8)}<rect x="-34" y="-220" width="68" height="24" fill="none" stroke="#eab850" stroke-width="1.8"/>
      ${ink('M-17,-217 V-201 M-26,-211 V-201 H-8 V-211', '#ffe6a0', 2.4)}${ink('M12,-217 l3,3 M9,-212 V-199 M13,-216 H26 V-200 q0,2 -4,1', '#ffe6a0', 2.4)}
      ${[-88, -44, 0, 44, 88].map((x) => slab(`M${x - 13},-246 L${x - 8},-238 L${x + 8},-238 L${x + 13},-246Z`, 'hgBeam', 1.3)).join('')}
      ${roof(0, -248, 134, 46, 'obTile')}${slab('M-7,-300 L7,-300 L5,-305 L-5,-305Z M0,-304 C-8,-310 -9,-318 0,-330 C9,-318 8,-310 0,-304Z', 'hgGold', 1.5)}
      ${lanternRed(-50, -176, 0.9)}${lanternRed(50, -176, 0.9)}
      ${tuftOf(-170, 22, 10)}${tuftOf(166, 24, 11)}${tuftOf(118, 16, 7)}${flower(-178, -13, 1.5)}${flower(-160, -11, 1.2, '#ffd0e0')}${flower(174, -13, 1.4, '#ffe07a', '#d9823c')}`,
  },
  /** 指路牌：山门、无底洞两个方向 */
  signpost: {
    box: [-62, -128, 124, 136],
    body: `<defs>${defs}</defs>${slab('M-6,6 L-5,-120 L6,-120 L7,6Z', 'hvPost', 1.7)}
      <g transform="rotate(-3)">${slab('M-40,-112 L40,-114 L56,-101 L40,-88 L-40,-88Z', 'hvWood', 1.7)}${ink('M-38,-110 L39,-112', '#fff0cc', 1.7, 0.8)}${ink('M-20,-107 V-94 M-27,-102 V-94 H-13 V-102', '#54323a', 2.2)}${ink('M2,-108 l2,2 M0,-103 V-92 M3,-107 H13 V-94 q0,2 -3,1', '#54323a', 2.2)}${ink('M26,-101 h14 m-6,-6 l7,6 l-7,6', '#c8503c', 2.6)}</g>
      <g transform="rotate(4)">${slab('M40,-76 L-40,-78 L-56,-66 L-40,-53 L40,-53Z', 'hvWood', 1.7)}${ink('M-36,-76 L38,-74', '#fff0cc', 1.7, 0.8)}${ink('M-28,-65 h-14 m6,-6 l-7,6 l7,6 M-14,-65 c6,-9 15,-3 11,3 c-3,5 -10,2 -7,-2 M10,-70 q12,-3 18,5 M12,-60 q9,3 16,-1', '#54323a', 2.1)}</g>
      ${tuftOf(-6, 22, 9)}${flower(-20, -9, 1.3, '#ffd0e0')}${flower(12, -8, 1.4, '#a9b8ff', '#fff4c0')}`,
  },
  bambooClump: {
    box: [-92, -276, 196, 284],
    body: `<defs>${defs}</defs>${stalk(-34, 214, -22, 5.4, 3)}${stalk(22, 246, 30, 5.8, 41)}${stalk(-10, 262, -6, 6.4, 77)}${stalk(42, 190, 34, 5, 113)}${stalk(6, 224, 12, 6, 151)}${tuftOf(0, 48, 13)}${fern(-38, 4, 26, 13, '#9ed06c', '#4a8a54')}`,
  },
  /** 芭蕉：大叶子底下结着一串香蕉 */
  bananaPlant: {
    box: [-118, -218, 236, 226],
    body: `<defs>${defs}${hueDown('bnLeaf', ['#dcf49c', '#74b85c', '#2f7050'])}</defs>
      ${limb([[0, 6, 14], [-3, -40, 11], [4, -86, 9], [2, -120, 7]], ['#d8d890', '#94a45c', '#4c6440'])}
      ${[[-100, -128, -62], [-78, -178, -34], [-24, -208, -8], [40, -204, 14], [86, -168, 38], [104, -116, 64]].map(([x, y], i) => {
        const [mx, my] = [x * 0.42, -118 + (y + 118) * 1.06 - 16]
        const [nx, ny] = [-(y + 118), x]
        const n = Math.hypot(nx, ny) || 1
        const side = (k: number): Pt => [mx + (nx / n) * 25 * k + x * 0.16, my + (ny / n) * 25 * k]
        return slab(`M2,-116 Q${q(...side(1))} ${q(x, y)} Q${q(...side(-1))} 2,-116Z`, 'bnLeaf', 1.7) + ink(`M2,-116 Q${q(mx, my)} ${q(x, y)}`, '#f4ffc8', 2.2, 0.9)
          + Array.from({ length: 6 }, (_, k) => { const t = 0.26 + k * 0.1; const reach = 2 * (1 - t) * t * 21; const [px, py] = [2 * (1 - t) ** 2 + 2 * (1 - t) * t * mx + t * t * x, -116 * (1 - t) ** 2 + 2 * (1 - t) * t * my + t * t * y]; return ink(`M${q(px, py)}L${q(px + (nx / n) * reach + x * 0.05, py + (ny / n) * reach)}M${q(px, py)}L${q(px - (nx / n) * reach + x * 0.05, py - (ny / n) * reach)}`, i % 2 ? '#2f7050' : '#3f8450', 1.1, 0.55) }).join('')
      }).join('')}
      <g transform="translate(20 -98)">${ink('M-14,-14 Q4,-18 6,2', '#74904c', 4)}${[0, 1, 2].map((row) => [-11, -4, 3, 10].map((x) => slab(`M${x},${row * 11} q-5,9 2,16 q3,1 3,-2 q-4,-6 0,-13Z`, '#ffd84c', 1.1)).join('')).join('')}</g>
      ${tuftOf(-8, 34, 12)}`,
  },
  /** 一篮刚摘的桃 */
  peachBasket: {
    box: [-38, -56, 76, 62],
    body: `<defs>${defs}${peachDef}</defs>${ink('M-24,-24 C-22,-60 22,-60 24,-24', '#54323a', 5)}${ink('M-24,-24 C-22,-60 22,-60 24,-24', '#e2b880', 2.6)}${[[-14, -27, 0.86], [13, -27, 0.86], [0, -34, 0.95]].map(([x, y, s]) => peachFruit(x, y, s)).join('')}
      ${slab('M-30,-24 L30,-24 L23,5 L-23,5Z', '#d8a464', 1.7)}${ink('M-28,-16 H28 M-26,-8 H26 M-24,0 H24', '#8a5a34', 1.6, 0.8)}${ink('M-20,-22 L-16,4 M-8,-22 L-6,4 M6,-22 L5,4 M20,-22 L15,4', '#fbe0a4', 2, 0.75)}${slab(box(-32, -27, 64, 6), '#eab870', 1.4)}`,
  },
  /** 一丛野花 */
  flowerBush: {
    box: [-58, -56, 116, 62],
    body: `<defs>${defs}</defs>${canopy('fbLeaf', [[-32, -10, 17], [-10, -20, 20], [16, -19, 20], [36, -9, 16]], leafy, 131, '#f0ffc0')}
      ${[[-38, -18], [-26, -28], [-10, -36], [4, -28], [18, -36], [32, -22], [42, -12], [-16, -16], [12, -12], [-40, -4], [28, -6], [-2, -8]].map(([x, y], i) => flower(x, y, 1.7, ['#a9b8ff', '#ffffff', '#ffc2da', '#ffe07a'][i % 4], i % 4 === 3 ? '#d9823c' : '#ffcf4a')).join('')}`,
  },
  /** 崖边的竹篱 */
  bambooFence: {
    box: [-104, -62, 208, 68],
    body: `<defs>${defs}${gradient('bfCane', [[0, '#4f8a4c'], [0.5, '#94c464'], [1, '#e0f4a0']], across)}</defs>
      ${Array.from({ length: 11 }, (_, i) => { const x = -96 + i * 19; const h = 44 + (i % 2) * 9; return slab(`M${x - 3.6},5 V${-h} L${x + 3.6},${-h - 5} V5Z`, 'bfCane', 1.3) + ink(`M${x - 3.6},-20 h7.2`, '#2f5a3c', 1.4, 0.8) }).join('')}
      ${[-34, -13].map((y) => slab(box(-101, y, 202, 6), '#a4d070', 1.4) + ink(`M-100,${y + 1.4} H100`, '#f4ffc8', 1.3, 0.8)).join('')}${Array.from({ length: 11 }, (_, i) => ink(`M${-100 + i * 19},-36 l8,10 M${-92 + i * 19},-36 l-8,10`, '#c89a5c', 1.6)).join('')}
      ${tuftOf(-70, 20, 7)}${tuftOf(56, 22, 8)}`,
  },
}

export const haven: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
