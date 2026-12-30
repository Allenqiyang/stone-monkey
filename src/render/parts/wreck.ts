import type { Part } from './pen'
import { box, DETAIL, EDGE, flow, gradient, hueDown, ink, limb, MOON, mound as heap, poly, q, r1, roll, slab, span, wash, type Hue, type Pt } from './scenic'
import { beam, boards, damp, RED, streaks, tiled, WOOD } from './timber'

/**
 * 沉船滩：一条大福船搁在滩上，散成了几截。
 * 铁锚鲶抡的就是船锚，布景里不能再摆锚；它一身青灰，礁石就偏紫褐
 */
const hull: Hue = ['#b98a78', '#684850', '#2a1c34']
const pale: Hue = ['#d8c0b0', '#8c7078', '#3f2c48']
const sail: Hue = ['#ead2b0', '#a87e6c', '#533650']
const reef: Hue = ['#b4a0b4', '#6c587c', '#2c2244']
/** 滩上堆的是泥沙，不长绿苔 */
const siltDef = gradient('wreckSilt', [[0, '#cdbcb4'], [0.5, '#85758c'], [1, '#40365a']])
const mound = (x: number, w: number, h: number) => heap(x, w, h, 'wreckSilt')
const kelp: Hue = ['#8fae84', '#48766c', '#234a5a']
/** 鬼火：船里没灭的灯，泛着青 */
const ghostly = (id: string) => `<radialGradient id="${id}" cx=".5" cy=".6" r=".8"><stop offset="0" stop-color="#eafff0"/><stop offset=".45" stop-color="#7fe8cc"/><stop offset="1" stop-color="#1f5c74"/></radialGradient>`

/** 参差的断口：沿着一条线来回错开 */
const torn = (from: Pt, to: Pt, teeth: number, deep: number, seed: number): Pt[] => Array.from({ length: teeth + 1 }, (_, i) => {
  const t = i / teeth
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const n = Math.hypot(dx, dy)
  const off = i === 0 || i === teeth ? 0 : (i % 2 ? 1 : -0.3) * deep * (0.5 + roll(seed + i) * 0.8)
  return [from[0] + dx * t - (dy / n) * off, from[1] + dy * t + (dx / n) * off]
})

/** 挂在木头上的海草 */
const weeds = (x: number, y: number, w: number, seed: number) => Array.from({ length: Math.round(w / 8) }, (_, i) => {
  const px = x + (i / Math.max(1, Math.round(w / 8) - 1)) * w
  const len = span(seed + i * 3, 12, 34)
  return ink(flow([[px, y], [px + 3, y + len * 0.4], [px - 3, y + len * 0.75], [px + 1, y + len]]), kelp[i % 3], 3)
}).join('')

/** 一簇藤壶 */
const shells = (list: [number, number, number][]) => list.map(([x, y, r]) => `<path d="M${q(x - r, y + r * 0.7)}L${q(x - r * 0.45, y - r * 0.6)}L${q(x + r * 0.45, y - r * 0.6)}L${q(x + r, y + r * 0.7)}Z" fill="#d8d0dc" stroke="${EDGE}" stroke-width="1"/><ellipse cx="${x}" cy="${r1(y - r * 0.6)}" rx="${r1(r * 0.45)}" ry="${r1(r * 0.2)}" fill="${EDGE}"/>`).join('')

/** 船板：顺着弯势一条条铺，板缝错开，偶尔缺一块 */
function strakes(top: (u: number) => Pt, foot: (u: number) => Pt, rows: number, seed: number) {
  const at = (u: number, t: number): Pt => { const [a, b] = [top(u), foot(u)]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }
  let out = ''
  for (let k = 0; k < rows; k++) {
    const [t0, t1] = [k / rows, (k + 1) / rows]
    const cols = 6
    for (let i = 0; i < cols; i++) {
      const [u0, u1] = [Math.max(0, (i - (k % 2) * 0.5) / cols), Math.min(1, (i + 1 - (k % 2) * 0.5) / cols)]
      const tone = roll(seed + k * 13 + i * 5)
      const mid = (u0 + u1) / 2
      const quad = poly([at(u0, t0), at(mid, t0), at(u1, t0), at(u1, t1), at(mid, t1), at(u0, t1)])
      if (tone > 0.9) out += wash(quad, '#150c22', 0.85)
      else out += wash(quad, tone > 0.5 ? hull[0] : hull[2], Math.abs(tone - 0.5) * 0.5)
      out += ink(`M${q(...at(u1, t0))}L${q(...at(u1, t1))}`, hull[2], 1.4, 0.8)
      out += `<circle cx="${r1(at(u0 + 0.02, (t0 + t1) / 2)[0])}" cy="${r1(at(u0 + 0.02, (t0 + t1) / 2)[1])}" r="1.3" fill="${hull[0]}"/>`
    }
    const seam = Array.from({ length: 13 }, (_, i) => at(i / 12, t1))
    out += ink(`M${seam.map((e) => q(...e)).join('L')}`, hull[2], 1.9, 0.9) + ink(`M${seam.map(([x, y]) => q(x, y + 1.6)).join('L')}`, hull[0], 0.9, 0.5)
  }
  return out
}

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 船头：画着一只大眼睛，福船都这样认路 */
  wreckBow: {
    box: [-216, -306, 440, 314],
    body: (() => {
      const top = (u: number): Pt => [-190 + u * 372, -112 - u * u * 156 - u * 12]
      const foot = (u: number): Pt => [-196 + u * 250 + u * u * 30, 8 - u ** 3 * 66]
      const line = Array.from({ length: 15 }, (_, i) => top(i / 14))
      const keel = Array.from({ length: 15 }, (_, i) => foot(1 - i / 14))
      const back = torn([-196, 8], [-190, -112], 9, 26, 5)
      const shape = poly([...line, ...keel, ...back.slice(1, -1)])
      return `<defs>${siltDef}${hueDown('wbHull', hull)}<clipPath id="wbClip"><path d="${shape}"/></clipPath></defs>
        ${[-150, -98, -40].map((x, i) => limb([[x, -86, 6], [x - 5, -138 - i * 16, 5], [x + 8, -168 - i * 22, 3]], hull, 1.5)).join('')}
        <path d="${shape}" fill="url(#wbHull)" stroke="${EDGE}" stroke-width="2.2"/><g clip-path="url(#wbClip)">${strakes(top, foot, 7, 3)}
          ${wash('M-220,-60 C-120,-36 0,-34 120,-60 L60,20 L-220,20Z', '#1a1030', 0.4)}${wash('M-88,-66 L-62,-84 L-38,-72 L-24,-46 L-44,-22 L-72,-26 L-92,-44Z', '#120a20', 0.92)}${ink('M-84,-40 L-32,-58 M-74,-28 L-62,-80 M-48,-22 L-40,-72', hull[1], 5)}</g>
        <path d="M${line.map((e) => q(...e)).join('L')}" fill="none" stroke="${EDGE}" stroke-width="13"/><path d="M${line.map((e) => q(...e)).join('L')}" fill="none" stroke="${RED[1]}" stroke-width="8.6"/><path d="M${line.map(([x, y]) => q(x + 1, y - 2.4)).join('L')}" fill="none" stroke="${RED[0]}" stroke-width="2.4"/>
        ${slab('M174,-292 C190,-302 210,-298 214,-284 C204,-288 198,-280 202,-270 C192,-272 184,-266 184,-256 L170,-264Z', RED[1], 1.8)}${ink('M178,-286 C188,-294 200,-292 206,-288', RED[0], 2, 0.9)}
        <g transform="translate(106 -142) rotate(-38)"><path d="M-34,0 C-20,-25 20,-25 34,0 C20,21 -20,21 -34,0Z" fill="#f4e8d4" stroke="${EDGE}" stroke-width="2.4"/><circle cx="4" cy="-1" r="12.4" fill="#2a1c38"/><circle cx="4" cy="-1" r="12.4" fill="none" stroke="${RED[1]}" stroke-width="2.6"/><circle cx="8" cy="-6" r="3.6" fill="#fff8ea"/>${ink('M-40,-4 C-22,-34 22,-34 42,-6', RED[1], 4)}${ink('M-30,8 C-14,20 14,20 28,9', '#a88c88', 2, 0.6)}</g>
        ${ink('M54,-76 C70,-92 84,-88 82,-78 C80,-70 70,-74 73,-80 M40,-58 C52,-66 62,-64 62,-56', '#e8b068', 3, 0.8)}
        ${weeds(-182, -106, 70, 4)}${weeds(20, -118, 40, 19)}${shells([[-20, -14, 6], [-8, -10, 4.6], [-30, -8, 4.4], [60, -40, 5.6], [70, -46, 4.2], [-140, -20, 5.4], [-150, -14, 4]])}
        ${ink('M150,-226 C164,-170 150,-120 176,-60 C182,-40 176,-10 186,4', '#d0b48c', 2.6, 0.9)}${mound(-120, 66, 13)}${mound(20, 46, 9)}`
    })(),
  },
  /** 只剩龙骨和肋条的船身，像一副大鱼骨 */
  wreckRibs: {
    box: [-196, -226, 392, 234],
    body: (() => {
      const rib = (i: number, front: boolean) => {
        const x = -156 + i * 62
        const tall = 150 + Math.sin((i / 5) * Math.PI) * 56 - (i === 2 ? 74 : 0)
        const dir = front ? 1 : -1
        const curl = i === 2 ? 4 : 30
        return limb([[x + (front ? 0 : 14), 4, 9], [x + dir * 16 + 6, -tall * 0.36, 8], [x + dir * 20 + 6, -tall * 0.7, 6.4], [x + dir * (20 - curl) + 6, -tall, 3]], front ? hull : ['#8c6c74', '#4c3548', '#22162e'], 1.7)
      }
      const plank = (x: number, y: number, w: number, turn: number, seed: number) => `<g transform="rotate(${turn} ${x} ${y})">${slab(poly([[x, y], [x + w, y + 2], ...torn([x + w, y + 2], [x + w - 4, y + 15], 4, 9, seed).slice(1), [x + 2, y + 13], ...torn([x + 2, y + 13], [x, y], 4, 9, seed + 7).slice(1, -1)]), pale[1], 1.6)}${ink(`M${q(x + 5, y + 2.4)}h${r1(w - 12)}`, pale[0], 1.5, 0.8)}${ink(`M${q(x + 9, y + 8)}q${q(w * 0.3, 3)} ${q(w * 0.74, 0)}`, pale[2], 1.1, 0.7)}</g>`
      return `<defs>${siltDef}</defs>${[0, 1, 2, 3, 4, 5].map((i) => rib(i, false)).join('')}${plank(-150, -52, 150, -2, 3)}${plank(16, -72, 128, 3, 9)}
        ${[0, 1, 2, 3, 4, 5].map((i) => rib(i, true)).join('')}${plank(-172, -28, 190, 1, 15)}${plank(30, -36, 136, -4, 21)}${plank(-136, -98, 84, -7, 27)}
        ${weeds(-160, -48, 60, 8)}${weeds(70, -64, 46, 14)}${slab('M-190,6 C-180,-10 -100,-13 0,-12 C100,-13 178,-8 190,6Z', hull[1], 1.8)}${ink('M-176,-4 C-100,-10 100,-10 176,-3', hull[0], 2, 0.7)}
        ${shells([[-120, -12, 6], [-108, -10, 4.4], [84, -13, 6], [96, -10, 4.6], [10, -12, 4.6]])}${mound(-160, 30, 9)}${mound(136, 40, 11)}`
    })(),
  },
  /** 断桅：竹条撑着的硬帆破了好几个洞，斜挂在半空 */
  mastWreck: {
    box: [-176, -352, 352, 360],
    body: (() => {
      const [n, wide] = [6, 116]
      const seat = (k: number): Pt => [34 - k * 11, -300 + k * 40]
      const tip = (k: number): Pt => [seat(k)[0] + wide + k * 4, seat(k)[1] + 24 + k * 2]
      const tail = (k: number): Pt => [seat(k)[0] - 40 - k * 5, seat(k)[1] - 9]
      let cloth = ''
      for (let k = 0; k < n; k++) {
        const [a, b, c, e] = [tail(k), tip(k), tip(k + 1), tail(k + 1)]
        const hole = k === 1 || k === 4
        const right = hole ? torn(b, [c[0] - 34, c[1] - 7], 5, 15, k * 9) : [b, [b[0] + 5, (b[1] + c[1]) / 2] as Pt, c]
        const low = k === n - 1 ? torn([c[0], c[1]], e, 11, -17, 40) : [e]
        cloth += slab(poly([a, ...right, ...low]), 'mwSail', 1.6)
        cloth += wash(poly([a, [a[0] + 44, a[1] + 8], [e[0] + 40, e[1] + 6], e]), sail[2], 0.42)
        cloth += ink(Array.from({ length: 5 }, (_, i) => `M${q(a[0] + 18 + i * 27, a[1] + 8 + i * 5)}q${q(3, 14)} ${q(-2 - i, 28)}`).join(''), sail[2], 1.2, 0.5)
        if (k === 2 || k === 3) cloth += wash(poly([[b[0] - 62, b[1] - 6], [b[0] - 40, b[1] + 2], [b[0] - 44, b[1] + 24], [b[0] - 58, b[1] + 17], [b[0] - 70, b[1] + 8]]), '#1b1230', 0.8)
        if (k === 3) cloth += slab(poly([[a[0] + 16, a[1] + 10], [a[0] + 42, a[1] + 15], [a[0] + 39, a[1] + 36], [a[0] + 13, a[1] + 31]]), '#c4705c', 1.3) + ink(`M${q(a[0] + 18, a[1] + 14)}l20,4 M${q(a[0] + 15, a[1] + 28)}l22,4`, '#f0d0b0', 1.2, 0.8)
      }
      const battens = Array.from({ length: n + 1 }, (_, k) => ink(`M${q(...tail(k))}L${q(...tip(k))}`, EDGE, 6) + ink(`M${q(...tail(k))}L${q(...tip(k))}`, '#d0ac80', 3)).join('')
      return `<defs>${siltDef}${hueDown('mwSail', sail)}</defs>
        ${ink('M40,-318 L-160,2 M42,-318 L166,-2', '#a88c78', 2, 0.8)}${ink([0, 1, 2, 3, 4, 5].map((k) => `M${q(40 - 200 * (0.24 + k * 0.12), -318 + 320 * (0.24 + k * 0.12))}L${q(-24 - k * 4, -318 + 320 * (0.24 + k * 0.12) + 8)}`).join(''), '#a88c78', 1.4, 0.6)}
        ${limb([[-44, 6, 13], [-22, -80, 11.6], [6, -184, 10], [34, -292, 8]], hull, 2)}${slab(poly([[27, -290], [30, -322], [35, -306], [39, -338], [42, -312], [46, -318], [44, -288]]), hull[1], 1.7)}
        ${cloth}${battens}
        ${ink('M-28,-66 q12,7 24,2 M-30,-58 q12,7 24,2 M-31,-50 q12,7 24,2', '#e0c49a', 3)}
        ${slab('M-104,6 L-92,-30 L-58,-38 L-20,-32 L14,-36 L30,-14 L46,-18 L58,6Z', hull[1], 1.9)}${ink('M-90,-28 L-58,-35 L-20,-29 L12,-33', hull[0], 2, 0.8)}${ink('M-98,-12 L40,-10', hull[2], 2, 0.8)}
        ${shells([[-70, -20, 5.6], [-58, -16, 4.4], [16, -18, 5]])}${weeds(-90, -28, 40, 3)}${mound(-84, 28, 9)}${mound(56, 26, 8)}`
    })(),
  },
  /** 歪在滩上的船尾楼，窗里亮着青幽幽的灯 */
  wreckStern: {
    box: [-176, -292, 356, 300],
    body: `<defs>${siltDef}${ghostly('wsIn')}${hueDown('wsHull', hull)}</defs><g transform="rotate(-7)">
      ${tiled('wsRoof', { x: 4, y: -214, top: 74, foot: 118, high: 40, lift: 13, seed: 5, hue: ['#9c9cc0', '#544e78', '#241f40'] })}
      ${wash('M-60,-246 L-34,-250 L-22,-232 L-40,-222 L-62,-226Z', '#120a20', 0.9)}${ink('M-58,-230 L-26,-242 M-44,-222 L-42,-250', hull[1], 3.4)}
      ${boards(-86, -214, 176, 62, hull, 8, 14)}${wash(box(-86, -214, 176, 16), '#120a20', 0.55)}
      ${[-72, -18, 36].map((x, i) => `<path d="${box(x, -200, 40, 38)}" fill="${i === 1 ? '#150c22' : 'url(#wsIn)'}" stroke="${EDGE}" stroke-width="2"/>${ink(i === 1 ? `M${x},-190 L${x + 24},-200 M${x + 10},-162 L${x + 14},-184 M${x + 30},-162 V-176` : `M${x + 10},-200 v38 M${x + 20},-200 v38 M${x + 30},-200 v38 M${x},-187 h40 M${x},-175 h40`, hull[1], 2.2)}`).join('')}
      ${beam(-104, -154, 212, 10, RED, 1.8)}${Array.from({ length: 13 }, (_, i) => (i === 4 || i === 9 ? '' : beam(-98 + i * 16, -172, 5, 19, RED, 1.2))).join('')}${beam(-104, -176, 70, 5, RED, 1.3)}${beam(4, -176, 34, 5, RED, 1.3)}${beam(60, -176, 48, 5, RED, 1.3)}
      ${slab(poly([[-116, -146], [118, -146], [106, -60], [84, 24], ...torn([84, 24], [-92, 24], 9, 14, 6).slice(1), [-108, -60]]), 'wsHull', 2)}
      ${[-122, -98, -74, -50, -26, -4].map((y, i) => ink(`M${q(-114 + i * 3, y)}H${r1(115 - i * 4)}`, hull[2], 1.8, 0.85) + ink(`M${q(-113 + i * 3, y + 1.6)}H${r1(114 - i * 4)}`, hull[0], 0.9, 0.45)).join('')}
      ${[[-70, -110], [-20, -86], [44, -112], [70, -62], [-54, -38], [22, -38]].map(([x, y]) => ink(`M${x},${y - 12} v23`, hull[2], 1.5, 0.8)).join('')}
      <path d="M-40,-128 C-20,-140 26,-140 46,-128 C52,-104 34,-84 2,-80 C-30,-84 -46,-104 -40,-128Z" fill="${RED[2]}" stroke="${EDGE}" stroke-width="1.8"/>${ink('M-28,-118 C-20,-130 -4,-128 -2,-116 C0,-106 -14,-104 -14,-112 M34,-118 C26,-130 10,-128 8,-116 C6,-106 20,-104 20,-112 M-20,-98 C-8,-88 16,-88 26,-98', '#e8b068', 3)}
      ${beam(-6, -78, 16, 96, hull, 1.7)}${slab('M-16,-26 L22,-28 L30,22 L-24,22Z', hull[1], 1.7)}${ink('M-14,-10 h40 M-18,6 h46', hull[2], 1.8, 0.8)}
      ${weeds(-100, -146, 60, 11)}${weeds(50, -146, 52, 23)}${streaks(-100, -140, 200, 70, 7, '#160e28')}${shells([[-84, -14, 6], [-72, -8, 4.6], [66, -20, 6], [56, -12, 4.4]])}</g>
      ${ink('M-110,-150 C-140,-110 -120,-60 -152,-20 C-160,-8 -152,2 -160,4', '#d0b48c', 2.6, 0.85)}${mound(-88, 52, 12)}${mound(66, 58, 14)}`,
  },
  /** 散落的货：樟木箱、青花瓷和一卷缆绳 */
  cargoHeap: {
    box: [-112, -108, 224, 116],
    body: `<defs>${siltDef}${hueDown('chBox', RED)}${hueDown('chWood', WOOD)}<radialGradient id="chIn" cx=".5" cy="1" r="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".6" stop-color="#e8a850"/><stop offset="1" stop-color="#7c4038"/></radialGradient></defs>
      ${slab('M-10,-44 L70,-50 L74,6 L-8,6Z', 'chWood', 1.7)}${ink('M-9,-28 L72,-32 M-9,-12 L73,-14 M10,-45 L11,5 M52,-49 L54,5', WOOD[2], 2, 0.8)}${ink('M-8,-42 L69,-48', WOOD[0], 2, 0.85)}
      <g transform="rotate(-5 -50 0)">${slab('M-92,-46 C-92,-74 -14,-74 -12,-46 L-16,-34 L-88,-34Z', 'chBox', 1.8)}${ink('M-86,-52 C-80,-68 -24,-68 -18,-52', RED[0], 2, 0.8)}<path d="M-88,-34 L-16,-34 L-16,-28 L-88,-28Z" fill="url(#chIn)" stroke="${EDGE}" stroke-width="1.3"/>${slab(box(-92, -30, 80, 36), 'chBox', 1.8)}${slab(box(-94, -30, 11, 36), '#e0b060', 1.3)}${slab(box(-21, -30, 11, 36), '#e0b060', 1.3)}<circle cx="-52" cy="-24" r="7" fill="#e0b060" stroke="${EDGE}" stroke-width="1.5"/>${ink('M-52,-26 v5', EDGE, 2)}${ink('M-80,-10 h56', RED[2], 1.8, 0.7)}</g>
      ${[[20, -50, 15], [46, -52, 12]].map(([x, y, r], i) => `<path d="M${x - r * 0.4},${y} C${x - r},${y - r * 0.6} ${x - r * 0.9},${y - r * 1.6} ${x - r * 0.4},${y - r * 1.8} L${x - r * 0.45},${r1(y - r * 2.2)} H${x + r * 0.45} L${x + r * 0.4},${r1(y - r * 1.8)} C${x + r * 0.9},${y - r * 1.6} ${x + r},${y - r * 0.6} ${x + r * 0.4},${y}Z" fill="#eef2fc" stroke="${EDGE}" stroke-width="1.5"/>${ink(`M${x - r * 0.6},${r1(y - r * 0.8)} q${r1(r * 0.3)},-6 ${r1(r * 0.6)},0 t${r1(r * 0.6)},0 M${r1(x - r * 0.5)},${r1(y - r * 1.4)} h${r}`, '#3c64b8', 2)}${wash(`M${x - r * 0.4},${y} C${x - r},${y - r * 0.6} ${x - r * 0.9},${y - r * 1.6} ${x - r * 0.4},${y - r * 1.8} L${x - r * 0.1},${y - r * 1.8} L${x - r * 0.1},${y}Z`, '#6c80b4', i ? 0.4 : 0.34)}`).join('')}
      ${[0, 1, 2, 3].map((i) => `<ellipse cx="90" cy="${1 - i * 6}" rx="${19 - i * 1.4}" ry="6.4" fill="${i % 2 ? '#a88c74' : '#d0b494'}" stroke="${EDGE}" stroke-width="1.4"/>`).join('')}<ellipse cx="90" cy="-17" rx="8" ry="2.6" fill="#33233c"/>
      ${slab('M-104,6 C-104,-6 -96,-10 -90,-8 L-84,6Z', '#eef2fc', 1.3)}${ink('M-101,0 q6,-4 12,0', '#3c64b8', 1.6)}${damp(-10, 84, 12, 6)}${mound(-20, 22, 6)}`,
  },
  /** 礁石：一层层往上叠，披着海草，长着藤壶 */
  tideRock: {
    box: [-104, -146, 208, 154],
    body: `<defs>${siltDef}${hueDown('trRock', reef)}</defs>
      ${slab('M-92,6 L-84,-34 L-64,-60 L-54,-96 L-28,-116 L-10,-138 L14,-128 L26,-100 L50,-86 L62,-52 L84,-36 L94,6Z', 'trRock', 2)}
      ${wash('M-92,6 L-84,-34 L-64,-60 L-54,-96 L-28,-116 L-10,-138 L-16,-100 L-34,-70 L-30,-40 L-50,-14 L-44,6Z', reef[2], 0.55)}${wash('M14,-128 L26,-100 L50,-86 L62,-52 L84,-36 L94,6 L72,6 L62,-28 L40,-44 L34,-76 L12,-94Z', reef[0], 0.5)}
      ${ink('M-10,-134 L4,-100 L-6,-72 L10,-46 L2,-14 M26,-98 L18,-70 L30,-40 M-54,-92 L-36,-74 M-80,-30 L-54,-22 L-46,0 M62,-50 L46,-34 L56,-8', reef[2], 2, 0.8)}${ink('M-8,-134 L6,-100 L-4,-72 L12,-46 M14,-126 L26,-99 L49,-85 L61,-52 L82,-36', MOON, 1.6, 0.6)}
      ${weeds(-60, -84, 40, 6)}${weeds(4, -92, 34, 13)}${weeds(48, -48, 30, 29)}${weeds(-88, -32, 34, 37)}
      ${shells([[-24, -52, 7], [-12, -46, 5.4], [-32, -42, 4.6], [30, -22, 6.6], [42, -16, 5], [-66, -14, 5.6]])}${mound(-66, 30, 10)}${mound(56, 38, 12)}`,
  },
  /** 破旗：桅顶扯下来的一截，还挂在竹竿上 */
  wreckFlag: {
    box: [-28, -246, 146, 254],
    body: `<defs>${siltDef}${hueDown('wfCloth', RED)}</defs>${limb([[-6, 6, 5.4], [-2, -110, 4.6], [6, -236, 3.4]], WOOD, 1.7)}
      ${slab(poly([[4, -230], [54, -220], [104, -228], ...torn([104, -228], [84, -160], 7, 17, 3).slice(1), [46, -160], ...torn([46, -160], [-1, -166], 5, 13, 8).slice(1)]), 'wfCloth', 1.8)}${wash('M4,-230 L26,-226 C20,-206 28,-186 20,-164 L-1,-166Z', RED[2], 0.5)}${ink('M54,-218 C46,-200 58,-184 50,-166 M80,-222 C74,-206 84,-196 78,-180', RED[2], 1.8, 0.6)}
      <circle cx="46" cy="-194" r="14" fill="none" stroke="#f4d8a0" stroke-width="2.6"/>${ink('M36,-192 q5,-6 10,0 t10,0 M38,-185 q4,-5 8,0 t8,0', '#f4d8a0', 2.2)}
      ${[-60, -24, 6].map((y) => ink(`M${-9},${y - 60} q6,4 11,0`, '#e0c49a', 2.4)).join('')}${mound(-2, 20, 7)}`,
  },
}

/** 沉船滩的布景都用同一个精度 */
export const wreck: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
