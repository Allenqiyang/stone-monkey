import type { Part } from './pen'
import { box, DETAIL, EDGE, flow, hueDown, ink, MOON, mossDef, mound, q, r1, roll, slab, span, wash, type Hue, type Pt } from './scenic'
import { beam, boards, lattice, paperLamp, streaks, WOOD } from './timber'

/**
 * 浮灯河湾：渔家的船、吊脚楼和罾网。
 * 灯鲀就是一只会游的橙灯笼，这里的灯一律是米白的方灯
 */
const mat: Hue = ['#b8a890', '#6c5c64', '#2e2440']
const straw: Hue = ['#dcc8a4', '#96806c', '#463650']
const pole: Hue = ['#dcc494', '#957652', '#44303c']
const reed: Hue = ['#a8d8b0', '#4c9088', '#234a62']

/** 一张挂着的渔网：两组斜线织成的格子，越往下越坠 */
function mesh(corner: (u: number) => Pt, foot: (u: number) => Pt, cols: number, rows: number, color: string, opacity: number) {
  const at = (u: number, t: number): Pt => { const [a, b] = [corner(u), foot(u)]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }
  let d = ''
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
    const [u0, u1, t0, t1] = [i / cols, (i + 1) / cols, k / rows, (k + 1) / rows]
    d += `M${q(...at(u0, t0))}L${q(...at(u1, t1))}M${q(...at(u1, t0))}L${q(...at(u0, t1))}`
  }
  return ink(d, color, 0.9, opacity)
}

/** 茅草顶：一层压一层，檐口参差 */
function thatch(x: number, y: number, top: number, foot: number, high: number, seed: number) {
  const edge = Array.from({ length: 25 }, (_, i): Pt => [x - foot + (i / 24) * foot * 2, y + (i % 2 ? 7 : 0) + roll(seed + i) * 5])
  let out = slab(`M${q(x - top, y - high)}C${q(x - top - 14, y - high * 0.5)} ${q(x - foot + 14, y - high * 0.2)} ${edge.map((e) => q(...e)).join('L')}C${q(x + foot - 14, y - high * 0.2)} ${q(x + top + 14, y - high * 0.5)} ${q(x + top, y - high)}Z`, straw[1], 1.8)
  for (let i = 0; i < 110; i++) {
    const t = roll(seed + i * 3)
    const u = roll(seed + i * 5) * 2 - 1
    const half = top + (foot - top) * t ** 1.25
    const [px, py] = [x + u * half * 0.96, y - high + high * t * 0.94]
    out += ink(`M${q(px, py)}q${q(u * 5, 7)} ${q(u * 9, 15)}`, roll(seed + i * 7) > 0.5 + u * -0.22 ? straw[0] : straw[2], 1.6, 0.6)
  }
  return out + slab(`M${q(x - top - 7, y - high + 7)}C${q(x - top, y - high - 11)} ${q(x + top, y - high - 11)} ${q(x + top + 7, y - high + 7)}C${q(x + top * 0.4, y - high + 2)} ${q(x - top * 0.4, y - high + 2)} ${q(x - top - 7, y - high + 7)}Z`, straw[1], 1.6)
    + ink(Array.from({ length: 6 }, (_, i) => `M${q(x - top + 4 + (i * (top * 2 - 8)) / 5, y - high - 4)}l3,9`).join(''), straw[2], 1.8, 0.8)
}

const wheelR = 92
const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 乌篷船：船头挂一盏方灯，船尾架着橹 */
  awningBoat: {
    box: [-196, -156, 396, 164],
    body: `<defs>${hueDown('abHull', WOOD)}${hueDown('abMat', mat)}<radialGradient id="abIn" cx=".5" cy=".7" r=".8"><stop offset="0" stop-color="#ffe6a4"/><stop offset=".6" stop-color="#c8784c"/><stop offset="1" stop-color="#4a2438"/></radialGradient></defs>
      ${ink('M96,-46 L186,-112', EDGE, 6)}${ink('M96,-46 L186,-112', pole[0], 3)}
      ${ink('M-128,-48 V-140 C-128,-150 -146,-150 -150,-142', EDGE, 5)}${ink('M-128,-48 V-140 C-128,-150 -146,-150 -150,-142', pole[1], 2.6)}${paperLamp(-150, -134, 20, 26)}
      <path d="M-60,-40 C-58,-92 -36,-106 -14,-106 L6,-40Z" fill="url(#abIn)" stroke="${EDGE}" stroke-width="1.6"/>
      ${slab('M-18,-34 C-16,-46 -30,-52 -28,-62 C-24,-70 -14,-70 -10,-62 C-9,-54 -4,-48 -2,-34Z', '#4a2a3c', 1.2)}
      ${[[-56, 30, -104], [-8, 46, -112], [40, 44, -104]].map(([x, w, top], i) => `${slab(`M${x},-38 C${x + 2},${top + 20} ${x + 14},${top} ${x + w * 0.6},${top} C${x + w * 1.1},${top} ${x + w + 14},${top + 22} ${x + w + 16},-38Z`, 'abMat', 1.7)}${Array.from({ length: 5 }, (_, k) => ink(`M${q(x + 2 + k * 1.2, -46 - k * 12)}Q${q(x + w * 0.6, -58 - k * 13)} ${q(x + w + 14 - k * 2, -46 - k * 12)}`, mat[2], 1.3, 0.7)).join('')}${Array.from({ length: 6 }, (_, k) => ink(`M${q(x + 6 + k * (w / 5), -40)}Q${q(x + 8 + k * (w / 6), top + 30)} ${q(x + w * 0.4 + k * 4, top + 3)}`, k > 3 ? mat[0] : mat[2], 1.1, 0.55)).join('')}${ink(`M${q(x + w * 0.7, top + 1)}C${q(x + w * 1.08, top + 3)} ${q(x + w + 11, top + 24)} ${q(x + w + 13, -44)}`, MOON, 1.8, i === 2 ? 0.85 : 0.5)}`).join('')}
      ${slab('M-186,-62 C-150,-44 -96,-38 0,-38 C96,-38 140,-46 176,-70 C170,-32 138,8 86,8 L-92,8 C-142,6 -178,-26 -186,-62Z', 'abHull', 2)}
      ${wash('M-180,-50 C-150,-14 -110,4 -60,8 L-92,8 C-142,6 -176,-24 -180,-50Z', '#1c1238', 0.5)}${ink('M-176,-44 C-120,-26 -60,-22 0,-22 C62,-22 124,-28 166,-50 M-158,-22 C-110,-8 -50,-5 0,-5 C54,-5 106,-10 146,-28', WOOD[2], 2, 0.85)}${ink('M-184,-60 C-148,-42 -96,-36 0,-36 C94,-36 138,-44 174,-68', WOOD[0], 2.6, 0.9)}
      ${Array.from({ length: 13 }, (_, i) => `<circle cx="${-146 + i * 24}" cy="${r1(-30 + Math.abs(i - 6) * -1.6)}" r="1.5" fill="${WOOD[0]}"/>`).join('')}
      ${slab('M-186,-62 L-196,-74 L-180,-72 L-160,-52Z', WOOD[1], 1.6)}${ink('M-172,-52 c-8,14 4,18 -2,34 M-168,-50 c6,12 -4,20 4,30', '#d8c094', 2, 0.85)}
      ${slab('M126,-48 C124,-62 128,-70 136,-74 C138,-84 150,-84 152,-76 L162,-73 L152,-70 C152,-60 148,-52 144,-47Z', '#2b2b48', 1.4)}${ink('M130,-52 q8,2 14,-10', '#7c8cb8', 1.6, 0.8)}<circle cx="147" cy="-77" r="1.4" fill="#a8f0dc"/>`,
  },
  /** 吊脚楼：茅顶、板壁，桩子插在水里，檐下晾着鱼 */
  stiltHouse: {
    box: [-176, -300, 360, 308],
    body: `<defs>${mossDef}</defs>
      ${[-112, -52, 20, 88].map((x, i) => beam(x - 5, -92, 10, 98, WOOD, 1.7) + ink(`M${x - 5},${-14 - i * 2} h10`, '#a8c4d8', 1.6, 0.4)).join('')}
      ${ink('M-108,-86 L-56,-8 M-56,-86 L-108,-8 M24,-86 L84,-10', EDGE, 6.4)}${ink('M-108,-86 L-56,-8 M-56,-86 L-108,-8 M24,-86 L84,-10', WOOD[1], 3.6)}
      ${ink('M-34,-88 L-26,6 M-10,-88 L-2,6', EDGE, 6)}${ink('M-34,-88 L-26,6 M-10,-88 L-2,6', WOOD[0], 3)}${ink([0, 1, 2, 3, 4].map((i) => `M${-32 + i * 1.7},${-72 + i * 17} h24`).join(''), EDGE, 5.4)}${ink([0, 1, 2, 3, 4].map((i) => `M${-32 + i * 1.7},${-72 + i * 17} h24`).join(''), WOOD[0], 2.6)}
      ${beam(-140, -98, 270, 12, WOOD, 1.8)}
      ${boards(-106, -194, 196, 96, WOOD, 12, 14)}${wash(box(-106, -194, 196, 26), '#1c1238', 0.52)}${streaks(-100, -168, 180, 60, 3, '#231a40')}
      ${lattice(-84, -164, 52, 42, 'grid')}${slab('M-88,-170 L-30,-170 L-22,-184 L-80,-186Z', WOOD[1], 1.4)}${ink('M-34,-170 L-26,-184', EDGE, 2.4)}
      ${slab(box(16, -164, 42, 66), '#3a2238', 1.6)}<path d="M20,-160 h20 v62 h-20Z" fill="#ffb860" opacity=".82"/>${boards(40, -164, 18, 66, WOOD, 5, 9)}
      ${thatch(-8, -190, 62, 142, 88, 4)}
      ${ink('M-136,-98 V-126 M-120,-98 V-126 M104,-98 V-126 M124,-98 V-126 M-140,-126 H-108 M96,-126 H130', EDGE, 5)}${ink('M-136,-98 V-126 M-120,-98 V-126 M104,-98 V-126 M124,-98 V-126 M-140,-126 H-108 M96,-126 H130', WOOD[0], 2.4)}
      ${ink('M94,-176 L172,-150', '#d8c094', 1.6)}${[106, 122, 138, 154].map((x, i) => `<g transform="translate(${x} ${r1(-172 + (x - 94) * 0.33)}) rotate(${-4 + i * 3})">${slab('M0,0 L-5,6 L0,9 L5,6Z M0,8 C-8,14 -6,28 0,33 C6,28 8,14 0,8Z', ['#a8b8d4', '#d0a48c'][i % 2], 1.2)}<circle cx="-1.6" cy="28" r="1" fill="${EDGE}"/></g>`).join('')}${beam(168, -152, 6, 158, pole, 1.4)}
      ${paperLamp(-124, -164, 19, 25)}${mound(-112, 16, 6)}${mound(92, 20, 8)}`,
  },
  /** 扳罾：四根弯竹竿撑开一张大网，靠长杆子起落 */
  liftNet: {
    box: [-196, -318, 392, 326],
    body: (() => {
      const hub: Pt = [-34, -262]
      const tips: Pt[] = [[-182, -150], [-128, -112], [70, -104], [122, -148]]
      const spar = (to: Pt, w: number) => { const mid: Pt = [(hub[0] + to[0]) / 2 + (to[0] - hub[0]) * 0.18, hub[1] + 14]; return ink(flow([hub, mid, to]), EDGE, w + 3) + ink(flow([hub, mid, to]), pole[0], w) }
      const bag = (u: number): Pt => [-168 + u * 278, -64 + Math.sin(u * Math.PI) * 26]
      return `${spar(tips[0], 2.2)}${spar(tips[3], 2.2)}
        <path d="M${q(...tips[0])}Q${q(-30, -166)} ${q(...tips[3])}Q${q(60, -30)} ${q(-30, -34)}Q${q(-120, -30)} ${q(...tips[0])}Z" fill="#cfe0f4" opacity=".1"/>
        ${mesh((u) => [-182 + u * 304, -150 + Math.sin(u * Math.PI) * -8], bag, 26, 9, '#dbe8f8', 0.66)}${mesh((u) => [-128 + u * 198, -112 + u * 8], (u) => bag(0.16 + u * 0.68), 18, 6, '#ffffff', 0.44)}
        ${ink(`M${q(...tips[0])}Q${q(-30, -170)} ${q(...tips[3])}M${q(...tips[1])}Q${q(-30, -118)} ${q(...tips[2])}`, '#f0e4c4', 1.8, 0.85)}
        ${[[-60, -52, 20], [-22, -46, -16], [12, -56, 8]].map(([x, y, turn]) => `<g transform="translate(${x} ${y}) rotate(${turn})">${slab('M-11,0 C-5,-7 5,-7 10,-1 L16,-6 L15,6 L10,1 C5,6 -5,6 -11,0Z', '#c4d8f0', 1.2)}<circle cx="-6" cy="-1" r="1.1" fill="${EDGE}"/></g>`).join('')}
        ${spar(tips[1], 3)}${spar(tips[2], 3)}
        ${ink(`M${q(...hub)}L142,-6`, EDGE, 9)}${ink(`M${q(...hub)}L142,-6`, pole[1], 5.6)}${ink(`M${q(hub[0] + 1, hub[1] - 1)}L143,-8`, pole[0], 1.8, 0.8)}
        ${ink(`M${q(...hub)}C40,-250 110,-170 172,-18`, '#e8d4a8', 1.8, 0.9)}${slab(`M${q(hub[0] - 6, hub[1] - 8)}h12v16h-12Z`, WOOD[1], 1.4)}
        ${beam(104, -62, 9, 68, WOOD)}${beam(168, -62, 9, 68, WOOD)}${beam(94, -66, 94, 9, WOOD)}${ink('M110,-52 L170,-4 M172,-52 L112,-4', EDGE, 5)}${ink('M110,-52 L170,-4 M172,-52 L112,-4', WOOD[1], 2.6)}
        ${slab('M150,-66 C146,-80 152,-88 160,-88 C168,-88 174,-80 170,-66Z', '#8c98b8', 1.5)}${ink('M154,-84 L166,-68 M166,-85 L154,-68', '#d8c094', 2)}`
    })(),
  },
  /** 芦苇：银白的穗子往一边倒，夹着几根蒲棒 */
  reedClump: {
    box: [-88, -178, 204, 186],
    body: (() => {
      let out = `<defs>${mossDef}</defs>`
      for (let i = 0; i < 17; i++) {
        const u = (i / 16) * 2 - 1
        const x0 = u * 44 + span(i * 3, -5, 5)
        const tall = span(i * 5, 74, 156) * (1 - Math.abs(u) * 0.3)
        const lean = 16 + u * 24 + span(i * 7, -8, 8)
        const at = (t: number): Pt => [x0 + lean * t * t, 4 - tall * t]
        const tone = reed[i % 3]
        out += ink(flow([at(0), at(0.5), at(1)]), EDGE, 4) + ink(flow([at(0), at(0.5), at(1)]), tone, 2.2)
        const [bx, by] = at(0.4 + roll(i) * 0.2)
        out += `<path d="M${q(bx, by)}q${q(10 + u * 16, -16)} ${q(30 + u * 22, -10)}q${q(-14 - u * 8, 0)} ${q(-30 - u * 22, 14)}Z" fill="${tone}" stroke="${EDGE}" stroke-width=".9"/>`
        const [tx, ty] = at(1)
        if (i % 4 === 1) { out += `<g transform="translate(${q(tx, ty)}) rotate(${r1(lean * 0.6)})">${slab('M-3.6,2 C-4.6,-8 -4.4,-20 0,-23 C4.4,-20 4.6,-8 3.6,2Z', '#8c5c50', 1.3)}${ink('M1.6,-1 V-18', '#d8a488', 1.4, 0.8)}${ink('M0,-23 v-8', '#d8c094', 1.6)}</g>`; continue }
        if (i % 2) continue
        let plume = ''
        for (let k = 0; k < 11; k++) { const t = k / 10; plume += `M${q(tx + t * 17, ty - 20 * (1 - (1 - t) ** 2) + t * t * 8)}q${q(4 + t * 7, 2 + t * 2)} ${q(5 + t * 8, 10 - t * 3)}` }
        out += ink(plume, '#7c90b8', 3.4, 0.9) + ink(plume, '#eaf0ff', 1.7, 0.95)
      }
      return out + mound(-6, 48, 10)
    })(),
  },
  /** 灯架：竹竿搭的三层架子，挂满待放的小方灯 */
  lampRack: {
    box: [-86, -232, 172, 240],
    body: (() => {
      const mark = (x: number, y: number, i: number) => ink(i % 2 ? `M${x - 4},${y + 9} q4,-4 8,0 q-4,4 -8,0` : `M${x},${y + 5} v8 M${x - 3},${y + 9} h6`, '#b0604a', 1.1, 0.8)
      const rows: [number, number[]][] = [[-206, [-36, 0, 36]], [-152, [-54, -18, 18, 54]], [-98, [-54, -18, 18, 54]]]
      return `<defs>${mossDef}</defs>${ink('M-62,6 L-40,-218 M62,6 L40,-218', EDGE, 7)}${ink('M-62,6 L-40,-218 M62,6 L40,-218', pole[0], 4)}${ink('M-59,-26 L46,-160 M59,-26 L-46,-160', EDGE, 4.6)}${ink('M-59,-26 L46,-160 M59,-26 L-46,-160', pole[1], 2.4)}
        ${rows.map(([y, list], r) => `${ink(`M${list[0] - 16},${y} H${list[list.length - 1] + 16}`, EDGE, 6.4)}${ink(`M${list[0] - 16},${y} H${list[list.length - 1] + 16}`, pole[0], 3.4)}${list.map((x, i) => paperLamp(x, y + 12, 17, 22, mark(x, y + 14, i + r))).join('')}`).join('')}
        ${ink('M-44,-206 l-5,6 M44,-206 l5,6 M-50,-152 l-5,6 M50,-152 l5,6', '#e8d4a8', 2.4)}
        ${slab('M-34,6 L-38,-18 L36,-18 L32,6Z', '#a8845c', 1.5)}${ink('M-37,-11 h72 M-35,-3 h68', '#513848', 1.3, 0.7)}${[-22, -4, 14].map((x) => slab(box(x - 7, -30, 14, 13), '#f4e4bc', 1.2) + ink(`M${x - 7},-23 h14`, '#a86a44', 1, 0.6)).join('')}`
    })(),
  },
  /** 水车的架子，轮子另画，转起来 */
  wheelFrame: {
    box: [-112, -134, 224, 142],
    body: `<defs>${mossDef}</defs>${ink('M-88,6 L-8,-112 M88,6 L8,-112', EDGE, 14)}${ink('M-88,6 L-8,-112 M88,6 L8,-112', WOOD[1], 10)}${ink('M-85,4 L-6,-112 M91,4 L11,-112', WOOD[0], 2, 0.8)}${beam(-66, -44, 132, 9, WOOD)}
      <circle cx="0" cy="-114" r="15" fill="${WOOD[1]}" stroke="${EDGE}" stroke-width="2"/><circle cx="0" cy="-114" r="6" fill="#c8b48c" stroke="${EDGE}" stroke-width="1.4"/>${mound(-86, 22, 9)}${mound(84, 20, 8)}`,
  },
  wheelRing: {
    box: [-114, -114, 228, 228],
    body: (() => {
      const spokes = 12
      const at = (i: number, r: number): Pt => [Math.cos((i / spokes) * Math.PI * 2) * r, Math.sin((i / spokes) * Math.PI * 2) * r]
      const ring = (r: number, w: number, color: string) => `<circle cx="0" cy="0" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"/>`
      let out = ring(wheelR, 13, EDGE) + ring(wheelR, 9, WOOD[1]) + ring(wheelR + 2.6, 1.6, WOOD[0]) + ring(58, 9, EDGE) + ring(58, 5.6, WOOD[1])
      for (let i = 0; i < spokes; i++) {
        out += ink(`M${q(...at(i, 10))}L${q(...at(i, wheelR + 4))}`, EDGE, 7) + ink(`M${q(...at(i, 10))}L${q(...at(i, wheelR + 4))}`, WOOD[i % 2 ? 1 : 0], 4)
        out += `<g transform="rotate(${(i / spokes) * 360 + 15}) translate(${wheelR + 6} 0)">${slab(box(-9, -12, 19, 24), i % 2 ? '#8c6458' : '#a87c68', 1.6)}${ink('M-6,-9 h13', '#e0c0a0', 1.6, 0.8)}</g>`
      }
      return `${out}<circle cx="0" cy="0" r="13" fill="${WOOD[1]}" stroke="${EDGE}" stroke-width="2"/>`
    })(),
  },
}

/** 河湾的布景都用同一个精度 */
export const bay: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
