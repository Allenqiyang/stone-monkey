import type { Part } from './pen'
import { aura, box, DETAIL, EDGE, flow, hueDown, ink, MOON, mossDef, mound, poly, q, r1, roll, slab, span, wash, type Hue, type Pt } from './scenic'
import { beam, damp, lattice, pillar, PLASTER, RED, streaks, tiled } from './timber'

/**
 * 莲灯水榭：亭子、拱桥、太湖石和一池莲。
 * 莲灯婆是粉莲花，撑一片翠绿的荷叶，提一盏橙灯，所以池里开的是青白莲，叶子偏青
 */
const leafHue: Hue = ['#a4dcd0', '#3f8c94', '#1d4668']
const petal: Hue = ['#ffffff', '#cfe0fa', '#7c98d4']
const marble: Hue = ['#f0f2fa', '#a8b2d0', '#56608c']
const lake: Hue = ['#c8d2e4', '#7c86a8', '#343a60']
const GOLD = '#e8c078'

/** 一片荷叶：浅盘似的，叶脉从中心放射出去，边上卷起来 */
function pad(x: number, y: number, w: number, h: number, turn: number, seed: number) {
  const rim = Array.from({ length: 29 }, (_, i): Pt => {
    const a = (i / 28) * Math.PI * 2
    const wave = 1 + Math.sin(a * 5 + seed) * 0.045 + Math.sin(a * 9 + seed * 2) * 0.03
    return [Math.cos(a) * w * wave, Math.sin(a) * h * wave]
  })
  const veins = Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * Math.PI * 2 + 0.2; return `M0,${r1(-h * 0.1)}Q${q(Math.cos(a) * w * 0.5, Math.sin(a) * h * 0.5 - h * 0.1)} ${q(Math.cos(a) * w * 0.9, Math.sin(a) * h * 0.9)}` }).join('')
  return `<g transform="translate(${q(x, y)}) rotate(${turn})">${slab(`${flow(rim)}Z`, 'wsPad', 1.7)}
    <path d="M${q(-w * 0.94, h * 0.1)}C${q(-w * 0.5, h * 1.12)} ${q(w * 0.5, h * 1.12)} ${q(w * 0.94, h * 0.1)}C${q(w * 0.5, h * 0.7)} ${q(-w * 0.5, h * 0.7)} ${q(-w * 0.94, h * 0.1)}Z" fill="${leafHue[2]}" opacity=".55"/>
    ${ink(veins, leafHue[0], 1.1, 0.55)}${ink(`M${q(-w * 0.2, -h * 0.93)}C${q(w * 0.4, -h * 1.02)} ${q(w * 0.86, -h * 0.6)} ${q(w * 0.95, -h * 0.1)}`, MOON, 1.8, 0.85)}
    ${[[-0.4, 0.1, 2.6], [0.24, -0.36, 2], [0.46, 0.2, 3], [-0.1, 0.42, 1.8]].map(([u, v, r]) => `<circle cx="${r1(u * w)}" cy="${r1(v * h)}" r="${r}" fill="#eafcff" opacity=".85"/><circle cx="${r1(u * w + 0.8)}" cy="${r1(v * h + 0.8)}" r="${r * 0.5}" fill="#7cc0d4" opacity=".7"/>`).join('')}</g>`
}

/** 侧面看的荷叶：像一把往下翻的伞边 */
function sidePad(x: number, y: number, w: number, h: number, seed: number) {
  const lip = Array.from({ length: 13 }, (_, i): Pt => [x - w + (i / 12) * w * 2, y + Math.sin((i / 12) * Math.PI) * h * 0.24 + (i % 2 ? h * 0.12 : 0) + roll(seed + i) * 2])
  return slab(`M${q(...lip[0])}C${q(x - w * 0.7, y - h * 0.7)} ${q(x - w * 0.2, y - h)} ${q(x, y - h * 0.86)}C${q(x + w * 0.2, y - h)} ${q(x + w * 0.7, y - h * 0.7)} ${q(...lip[12])}L${lip.slice().reverse().map((e) => q(...e)).join('L')}Z`, 'wsPad', 1.7)
    + ink([-0.72, -0.4, -0.1, 0.2, 0.48, 0.76].map((u) => `M${q(x, y - h * 0.84)}Q${q(x + u * w * 0.7, y - h * 0.66)} ${q(x + u * w, y + h * 0.12)}`).join(''), leafHue[0], 1.1, 0.6)
    + wash(`M${q(...lip[0])}C${q(x - w * 0.7, y - h * 0.7)} ${q(x - w * 0.2, y - h)} ${q(x, y - h * 0.86)}C${q(x - w * 0.24, y - h * 0.5)} ${q(x - w * 0.4, y - h * 0.2)} ${q(x - w * 0.4, y + h * 0.1)}Z`, leafHue[2], 0.42)
    + ink(`M${q(x + w * 0.1, y - h * 0.9)}C${q(x + w * 0.36, y - h * 0.92)} ${q(x + w * 0.76, y - h * 0.6)} ${q(x + w * 0.94, y - h * 0.06)}`, MOON, 1.8, 0.85)
}

/** 一朵青白莲，花心透着一点暖光 */
function lotus(x: number, y: number, s: number) {
  const leaf = (turn: number, w: number, h: number, fill = 'wsPetal') => `<g transform="rotate(${turn})">${slab(`M0,0C${q(-w, -h * 0.34)} ${q(-w * 0.8, -h * 0.8)} 0,${-h}C${q(w * 0.8, -h * 0.8)} ${q(w, -h * 0.34)} 0,0Z`, fill, 1.3)}${ink(`M0,${r1(-h * 0.1)}V${r1(-h * 0.76)}M${r1(-w * 0.2)},${r1(-h * 0.16)}Q${q(-w * 0.44, -h * 0.4)} ${q(-w * 0.2, -h * 0.72)}`, petal[2], 0.8, 0.6)}</g>`
  return `<g transform="translate(${x} ${y}) scale(${s})"><circle r="44" cy="-14" fill="url(#wsGlow)"/>
    ${[-74, 74, -52, 52, -28, 28].map((t) => leaf(t, 10, 40)).join('')}${leaf(0, 11, 42)}<ellipse cx="0" cy="-11" rx="10" ry="6.4" fill="#ffe9a8" stroke="${EDGE}" stroke-width="1.1"/>${[-86, 86, -62, 62, -36, 36].map((t) => leaf(t, 9, 30)).join('')}${leaf(-14, 8.6, 25)}${leaf(14, 8.6, 25)}</g>`
}
const defsOf = () => `${mossDef}${hueDown('wsPad', leafHue)}${hueDown('wsPetal', petal)}${aura('wsGlow', '#fff0c0', 0.5)}`
const stalk = (joints: Pt[], w = 3.4) => ink(flow(joints), EDGE, w + 2.8) + ink(flow(joints), leafHue[1], w) + ink(flow(joints.map(([x, y]) => [x + 0.8, y])), leafHue[0], 0.9, 0.8)
/** 莲蓬：一只倒扣的小碗，孔里露着莲子 */
const seedpod = (x: number, y: number, s: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${slab('M-3,4 C-6,-4 -13,-10 -13,-16 L13,-16 C13,-10 6,-4 3,4Z', '#7c9c84', 1.4)}<ellipse cx="0" cy="-16" rx="13" ry="4.6" fill="#b4cca4" stroke="${EDGE}" stroke-width="1.3"/>${[[-7, -16], [0, -17.6], [7, -16], [-2.4, -14.4], [3.6, -14.4]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.6" fill="#43604c"/>`).join('')}</g>`

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 水榭：两重檐的亭子，四面花窗都亮着 */
  waterPavilion: {
    box: [-196, -342, 392, 350],
    body: `<defs>${defsOf()}${hueDown('wpStone', marble)}${aura('wpGlow', '#ffc470', 0.6)}</defs>
      ${slab('M-134,6 L-128,-18 L128,-18 L134,6Z', 'wpStone', 1.8)}${ink('M-126,-16 H126', '#ffffff', 1.6, 0.8)}${ink('M-131,-6 H131', marble[2], 1.4, 0.6)}${Array.from({ length: 9 }, (_, i) => ink(`M${-104 + i * 26},-12 c4,-5 9,-4 9,0 c0,4 -6,3 -5,0 M${-108 + i * 26},-9 h17`, marble[2], 1.2, 0.7)).join('')}
      <path d="${box(-90, -150, 180, 132)}" fill="#5c3040"/><ellipse cx="0" cy="-86" rx="104" ry="74" fill="url(#wpGlow)"/>
      ${lattice(-84, -138, 46, 78, 'step')}${lattice(38, -138, 46, 78, 'step')}${lattice(-32, -138, 64, 26, 'grid')}
      <path d="M-30,-18 V-108 H30 V-18Z" fill="#ffd890" opacity=".55"/>
      ${slab('M-15,-18 L-13,-40 H13 L15,-18Z', RED[1], 1.4)}${slab('M-9,-40 C-12,-50 -8,-56 -4,-57 V-62 H4 V-57 C8,-56 12,-50 9,-40Z', '#a8c4e0', 1.3)}${ink('M0,-62 C-2,-76 -12,-80 -14,-90 M0,-62 C2,-74 8,-82 6,-94', '#6cb09c', 2)}<circle cx="-14" cy="-91" r="4" fill="#ffffff" stroke="${EDGE}" stroke-width="1"/><circle cx="6" cy="-95" r="4.6" fill="#ffffff" stroke="${EDGE}" stroke-width="1"/>
      ${[-120, -92, -34, 34, 92, 120].map((x) => pillar(x, -152, 5.4, 134, RED) + slab(box(x - 8, -24, 16, 8), marble[1], 1.3)).join('')}
      ${beam(-134, -156, 268, 11, RED)}${Array.from({ length: 11 }, (_, i) => ink(`M${-120 + i * 24},-150.5 l5,-3 l5,3 l-5,3Z`, GOLD, 1.3, 0.9)).join('')}
      ${[[-86, -34], [34, 86]].map(([a, b]) => `${beam(a, -52, b - a, 5, RED, 1.3)}${beam(a, -32, b - a, 4, RED, 1.3)}${Array.from({ length: 4 }, (_, i) => ink(`M${a + 7 + i * 13},-47 v15`, RED[2], 2.6)).join('')}`).join('')}${beam(-116, -52, 24, 5, RED, 1.3)}${beam(92, -52, 24, 5, RED, 1.3)}
      ${tiled('wpLow', { x: 0, y: -154, top: 92, foot: 178, high: 46, lift: 24, seed: 7, bare: true })}
      ${slab(box(-84, -224, 168, 28), '#5c3040', 1.5)}${[-76, -38, 0, 38].map((x) => lattice(x + 2, -220, 34, 20, 'bars', 0.95)).join('')}${beam(-94, -203, 188, 6, RED, 1.4)}
      ${tiled('wpTop', { x: 0, y: -222, top: 14, foot: 124, high: 72, lift: 24, seed: 15, bare: true })}
      ${slab('M-15,-292 L-11,-302 H11 L15,-292Z', '#50648c', 1.5)}${slab('M0,-338 C5,-326 11,-322 11,-313 C11,-306 6,-302 0,-302 C-6,-302 -11,-306 -11,-313 C-11,-322 -5,-326 0,-338Z', GOLD, 1.6)}${ink('M4,-326 C8,-320 8,-314 6,-308', '#fff6d8', 2, 0.9)}
      ${[-168, 168].map((x) => `${ink(`M${x},-172 v9`, EDGE, 1.6)}${slab(`M${x - 4},-163 h8 l2.6,9 h-13.2Z`, GOLD, 1.2)}${ink(`M${x},-154 v6`, EDGE, 1.6)}`).join('')}${[-118, 118].map((x) => `${ink(`M${x},-242 v8`, EDGE, 1.5)}${slab(`M${x - 3.4},-234 h6.8 l2.4,8 h-11.6Z`, GOLD, 1.1)}`).join('')}
      ${damp(-130, 90, 13, 4)}${damp(44, 86, 12, 9)}`,
  },
  /** 汉白玉的拱桥，桥洞和倒影正好合成一轮月 */
  moonBridge: {
    box: [-236, -188, 472, 196],
    body: (() => {
      const deck = (u: number): Pt => [u * 226, -112 * Math.cos((u * Math.PI) / 2) ** 1.3 - 6]
      const line = Array.from({ length: 25 }, (_, i) => deck((i / 24) * 2 - 1))
      const arch = Array.from({ length: 19 }, (_, i): Pt => { const a = Math.PI - (i / 18) * Math.PI; return [Math.cos(a) * 66, -Math.sin(a) * 78 + 6] })
      const rows = [0, 1, 2, 3, 4, 5, 6].map((k) => ink(`M-226,${-10 - k * 16} H226`, marble[2], 1.3, 0.5)).join('')
      const joints = Array.from({ length: 60 }, (_, i) => ink(`M${q(-220 + (i % 15) * 31 + (Math.floor(i / 15) % 2) * 15, -10 - Math.floor(i / 15) * 16)}v-16`, marble[2], 1.2, 0.45)).join('')
      const posts = Array.from({ length: 9 }, (_, i) => { const [x, y] = deck(((i - 4) / 4) * 0.93); return `${slab(box(x - 5, y - 44, 10, 46), marble[1], 1.4)}${ink(`M${q(x + 3.2, y - 42)}v40`, '#ffffff', 1.4, 0.8)}${slab(`M${q(x - 6.4, y - 44)}h12.8l-1.8,-5C${q(x + 7, y - 56)} ${q(x + 2, y - 62)} ${q(x, y - 64)}C${q(x - 2, y - 62)} ${q(x - 7, y - 56)} ${q(x - 4.6, y - 49)}Z`, marble[0], 1.3)}` }).join('')
      const rail = (lift: number, w: number) => ink(`M${line.slice(1, -1).map(([x, y]) => q(x, y - lift)).join('L')}`, EDGE, w + 3) + ink(`M${line.slice(1, -1).map(([x, y]) => q(x, y - lift)).join('L')}`, marble[1], w) + ink(`M${line.slice(1, -1).map(([x, y]) => q(x, y - lift - w * 0.3)).join('L')}`, '#ffffff', 1.2, 0.7)
      const panels = Array.from({ length: 8 }, (_, i) => { const [x, y] = deck(((i - 3.5) / 4) * 0.93); return `<path d="M${q(x - 9, y - 19)}c4,-8 11,-7 11,-1c0,5 -7,5 -6,0" fill="none" stroke="${marble[2]}" stroke-width="1.8"/>` }).join('')
      const shape = `M${line.map((e) => q(...e)).join('L')}L232,8L66,8L${arch.slice().reverse().map((e) => q(...e)).join('L')}L-66,8L-232,8Z`
      return `<defs>${defsOf()}${hueDown('mbBody', marble)}<clipPath id="mbClip"><path d="${shape}"/></clipPath></defs>
        ${Array.from({ length: 8 }, (_, i) => { const [a, b] = [deck(((i - 4) / 4) * 0.93), deck(((i - 3) / 4) * 0.93)]; return slab(poly([[a[0], a[1] - 32], [b[0], b[1] - 32], [b[0], b[1] - 6], [a[0], a[1] - 6]]), '#8c96bc', 1.2) }).join('')}${panels}${rail(35, 5)}
        <path d="${shape}" fill="url(#mbBody)" stroke="${EDGE}" stroke-width="2"/><g clip-path="url(#mbClip)">${rows}${joints}${wash('M-232,8 L-232,-30 L-90,-110 L-70,8Z', '#2f3a6c', 0.34)}${streaks(-200, -60, 400, 60, 6)}</g>
        ${arch.slice(0, -1).map((a, i) => { const b = arch[i + 1]; const out = ([x, y]: Pt): Pt => [x * 1.19, (y - 6) * 1.17 + 6]; return slab(poly([a, b, out(b), out(a)]), i % 2 ? '#c4cce4' : '#98a2c4', 1.3) }).join('')}
        ${ink(`M${line.map(([x, y]) => q(x, y + 1)).join('L')}`, EDGE, 9)}${ink(`M${line.map((e) => q(...e)).join('L')}`, '#c8d0e8', 6)}${ink(`M${line.map(([x, y]) => q(x, y - 2)).join('L')}`, '#ffffff', 1.5, 0.8)}${posts}
        ${damp(-226, 110, 26, 3)}${damp(110, 116, 28, 11)}`
    })(),
  },
  /** 一丛高荷：正开的青白莲、翻边的叶子和莲蓬 */
  lotusPatch: {
    box: [-150, -226, 304, 234],
    body: `<defs>${defsOf()}</defs>
      ${stalk([[-78, 6], [-88, -60], [-84, -118]])}${stalk([[-22, 6], [-34, -80], [-24, -152]])}${stalk([[34, 6], [40, -70], [56, -128]])}${stalk([[82, 6], [96, -40], [100, -84]])}${stalk([[12, 6], [4, -100], [14, -186]], 2.8)}${stalk([[60, 6], [74, -90], [84, -160]], 2.6)}
      ${sidePad(-26, -150, 48, 36, 2)}${pad(-86, -118, 58, 17, -8, 1)}${seedpod(84, -160, 1.1, 14)}${lotus(14, -186, 0.98)}
      ${sidePad(100, -80, 46, 32, 5)}${pad(56, -126, 50, 14, 7, 4)}
      ${stalk([[-104, 6], [-112, -20], [-108, -46]], 3)}${pad(-108, -46, 38, 10, 5, 6)}${stalk([[-46, 6], [-50, -40], [-44, -76]], 2.6)}${lotus(-44, -76, 0.62)}${stalk([[24, 6], [20, -20], [26, -38]], 3)}${pad(26, -38, 44, 12, -5, 9)}`,
  },
  /** 矮荷，夹着花苞，摆在前面 */
  lotusBuds: {
    box: [-92, -126, 188, 134],
    body: `<defs>${defsOf()}</defs>
      ${stalk([[-14, 6], [-20, -50], [-12, -92]], 2.6)}${stalk([[44, 6], [54, -38], [52, -72]], 2.4)}${stalk([[14, 6], [10, -44], [20, -78]], 2.4)}
      ${slab('M-12,-120 C-2,-110 2,-98 -4,-88 H-20 C-26,-98 -22,-110 -12,-120Z', 'wsPetal', 1.4)}${ink('M-12,-116 V-90 M-16,-90 C-20,-98 -18,-106 -13,-112', petal[2], 1, 0.7)}${slab('M-19,-90 C-14,-96 -9,-96 -5,-90 L-10,-86 H-15Z', leafHue[1], 1.1)}
      ${seedpod(52, -72, 0.9, 10)}${slab('M20,-98 C27,-92 30,-84 25,-77 H15 C10,-84 13,-92 20,-98Z', 'wsPetal', 1.3)}
      ${stalk([[-50, 6], [-56, -24], [-52, -44]], 3)}${pad(-52, -44, 38, 11, -5, 3)}${stalk([[70, 6], [66, -14], [68, -26]], 3)}${pad(66, -26, 28, 8, 6, 8)}${pad(4, -14, 46, 9, 0, 5)}`,
  },
  /** 太湖石：瘦、皱、漏、透 */
  scholarRock: {
    box: [-104, -236, 208, 244],
    body: (() => {
      const shape = 'M-46,6 C-60,-10 -52,-28 -62,-40 C-78,-50 -82,-72 -68,-82 C-58,-90 -46,-82 -44,-98 C-42,-114 -64,-116 -72,-130 C-80,-148 -62,-164 -46,-156 C-34,-150 -34,-164 -36,-178 C-40,-198 -28,-216 -12,-214 C-4,-228 16,-232 24,-220 C36,-214 34,-198 26,-190 C22,-182 34,-178 46,-184 C64,-190 82,-176 76,-158 C70,-144 52,-150 48,-138 C46,-126 58,-122 60,-108 C62,-94 48,-90 46,-78 C46,-66 66,-70 74,-54 C82,-36 64,-24 62,-12 L66,6Z'
      // 洞有大有小，歪歪斜斜，别凑成眼睛鼻子
      const holes = ['M-26,-138 C-34,-152 -18,-166 -6,-172 C4,-176 8,-166 0,-156 C-8,-146 -12,-128 -20,-130 C-24,-130 -24,-134 -26,-138Z', 'M10,-122 C6,-132 18,-138 24,-130 C28,-122 20,-112 14,-114 C10,-116 12,-118 10,-122Z', 'M-14,-76 C-26,-84 -22,-104 -6,-106 C8,-106 10,-92 20,-82 C28,-72 30,-54 18,-52 C6,-52 0,-68 -14,-76Z', 'M54,-164 C52,-170 62,-174 66,-168 C68,-162 58,-156 54,-164Z', 'M-60,-62 C-64,-70 -54,-76 -50,-68 C-48,-60 -56,-56 -60,-62Z', 'M-36,-30 C-40,-40 -26,-46 -20,-36 C-16,-26 -30,-20 -36,-30Z', 'M36,-34 C32,-44 48,-50 54,-40 C56,-30 40,-26 36,-34Z', 'M2,-200 C0,-206 10,-210 14,-204 C16,-198 6,-192 2,-200Z']
      return `<defs>${mossDef}${hueDown('srRock', lake)}<clipPath id="srClip"><path d="${shape}"/></clipPath></defs>
        <path d="${shape}" fill="url(#srRock)" stroke="${EDGE}" stroke-width="2.2"/><g clip-path="url(#srClip)">
          ${wash('M-110,10 L-110,-240 L-16,-240 C-10,-206 -34,-186 -28,-150 C-22,-116 -36,-104 -26,-70 C-18,-40 -40,-20 -26,10Z', lake[2], 0.42)}
          ${Array.from({ length: 44 }, (_, i) => { const [x, y] = [span(i * 3, -84, 76), span(i * 5, -222, -8)]; return ink(`M${q(x, y)}c${q(span(i, -9, 9), 9)} ${q(span(i + 40, -9, 9), 18)} ${q(span(i + 9, -7, 7), 28)}`, i % 2 ? lake[2] : lake[0], 2, 0.5) }).join('')}
          ${ink('M20,-220 C34,-214 32,-200 24,-192 M44,-183 C62,-188 80,-176 74,-160 M48,-130 C48,-124 58,-120 58,-108 M46,-70 C54,-68 66,-68 72,-54', '#ffffff', 3, 0.6)}</g>
        ${holes.map((d) => `<path d="${d}" fill="#27224a" stroke="${EDGE}" stroke-width="1.8"/>`).join('')}${ink('M-20,-129 C-12,-128 -8,-146 0,-155 M16,-113 C22,-114 27,-122 24,-129 M18,-51 C30,-54 28,-72 20,-81 M-32,-24 C-24,-22 -18,-30 -20,-36 M42,-28 C52,-30 56,-36 54,-40', '#dfe8fa', 2, 0.7)}
        ${slab('M-92,6 L-86,-12 L86,-12 L92,6Z', marble[1], 1.7)}${ink('M-84,-10 H84', '#ffffff', 1.4, 0.8)}${ink('M-74,-3 h148', marble[2], 1.3, 0.6)}${mound(-54, 30, 9)}${mound(48, 24, 7)}${ink(flow([[-20, -4], [-30, -30], [-20, -50]]), '#6cb08c', 2)}${ink(flow([[-14, -4], [-8, -26], [-14, -40]]), '#6cb08c', 2)}`
    })(),
  },
  /** 园墙：瓦顶，开着一扇月洞窗，窗后映着竹影 */
  gardenWall: {
    box: [-178, -186, 356, 194],
    body: `<defs>${mossDef}${hueDown('gwWall', PLASTER)}<radialGradient id="gwMoon" cx=".56" cy=".5" r=".7"><stop offset="0" stop-color="#f4f0ff"/><stop offset=".5" stop-color="#a8b4ec"/><stop offset="1" stop-color="#4a5498"/></radialGradient><clipPath id="gwClip"><circle cx="0" cy="-82" r="45"/></clipPath></defs>
      ${slab(box(-160, -146, 320, 152), 'gwWall', 1.8)}${wash(box(-160, -146, 320, 14), '#2f3a66', 0.42)}${streaks(-154, -132, 308, 70, 9)}
      <circle cx="0" cy="-82" r="45" fill="url(#gwMoon)"/><g clip-path="url(#gwClip)">${[-26, -8, 14, 30].map((x, i) => ink(`M${x},-30 L${x + 5 - i * 2},-134`, '#2c3a70', 3.4, 0.8)).join('')}${Array.from({ length: 22 }, (_, i) => { const [x, y] = [span(i * 3, -40, 34), span(i * 7, -122, -46)]; const d = i % 2 ? 1 : -1; return wash(`M${q(x, y)}q${q(d * 10, -1)} ${q(d * 19, 9)}q${q(-d * 11, -2)} ${q(-d * 19, -9)}Z`, '#2c3a70', 0.85) }).join('')}</g>
      <circle cx="0" cy="-82" r="47" fill="none" stroke="${EDGE}" stroke-width="9"/><circle cx="0" cy="-82" r="47" fill="none" stroke="#7c88b0" stroke-width="5.6"/><path d="M26,-121 A47,47 0 0 1 45,-68" fill="none" stroke="#f0f4ff" stroke-width="2"/>
      ${[-112, 112].map((x) => `${slab(poly([[x, -110], [x + 27, -82], [x, -54], [x - 27, -82]]), '#2c3a70', 2)}${ink(`M${x},-108 V-56 M${x - 25},-82 H${x + 25} M${x - 13},-96 L${x + 13},-68 M${x + 13},-96 L${x - 13},-68`, '#a8b4d4', 2.4)}<circle cx="${x}" cy="-82" r="6" fill="#c8d2ec" stroke="${EDGE}" stroke-width="1.3"/>`).join('')}
      ${slab('M-166,6 L-164,-14 L164,-14 L166,6Z', '#7c88b0', 1.6)}${ink('M-160,-12 H160', '#dfe6f8', 1.3, 0.8)}
      ${tiled('gwCap', { x: 0, y: -142, top: 156, foot: 170, high: 24, lift: 3, seed: 21 })}
      ${damp(-160, 120, 24, 7)}${damp(30, 128, 20, 13)}`,
  },
  /** 六角宫灯，挂在朱漆的弯杆上 */
  palaceLamp: {
    box: [-50, -236, 104, 244],
    body: `<defs>${hueDown('plStone', marble)}</defs>
      ${pillar(-24, -204, 4.4, 200, RED)}${ink('M-24,-202 C-24,-226 6,-232 14,-214', EDGE, 8)}${ink('M-24,-202 C-24,-226 6,-232 14,-214', RED[1], 4.6)}${ink('M-22,-206 C-20,-224 4,-228 12,-216', RED[0], 1.4, 0.8)}${slab('M-29,-204 h10 l2,-7 h-14Z', GOLD, 1.3)}
      ${ink('M14,-214 v10', EDGE, 2)}${slab('M-6,-196 L2,-205 H26 L34,-196Z', RED[1], 1.5)}${ink('M-10,-198 l-5,-7 M38,-198 l5,-7', GOLD, 2.4)}
      ${slab('M-4,-196 H32 L36,-150 H-8Z', '#ffe8b8', 1.6)}<ellipse cx="14" cy="-170" rx="9" ry="15" fill="#fffbe8"/>${wash('M-4,-196 H6 L4,-150 H-8Z', '#d98a54', 0.45)}${ink('M6,-196 L4,-150 M22,-196 L24,-150', RED[1], 2)}${ink('M10,-166 c-3,-7 4,-12 5,-7 c2,-4 8,0 4,6 M13,-162 v7 M9,-156 h10', '#7c98c4', 1.4, 0.9)}
      ${slab('M-10,-150 H38 L33,-143 H-5Z', RED[1], 1.5)}${ink('M14,-143 v8 M-4,-143 v7 M32,-143 v7', '#f08a6c', 2)}${slab('M9,-135 h10 l3,20 h-16Z', '#e0605a', 1.2)}${ink('M12,-134 l-1,18 M16,-134 l1,18', '#ffc0a0', 1, 0.8)}
      ${slab('M-40,6 L-36,-10 L-12,-10 L-8,6Z', 'plStone', 1.5)}${ink('M-34,-8.4 h20', '#ffffff', 1.3, 0.8)}`,
  },
}

/** 水榭的布景都用同一个精度 */
export const waterside: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
