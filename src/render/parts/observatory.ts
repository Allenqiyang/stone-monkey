import type { Part } from './pen'
import { across, aura, box, DETAIL, EDGE, gradient, hueAcross, hueDown, ink, mossDef, mound, poly, q, r1, slab, SUN, wash, type Hue, type Pt } from './scenic'

/**
 * 观星台和练武场的布景。哑钟是一口青铜钟，所以这里不放钟鼎，铜器一律用金黄，免得和它认混
 */
const marble: Hue = ['#fff4ea', '#b3a6bf', '#544870']
const brass: Hue = ['#ffe9a8', '#c98f48', '#5c3448']
const timber: Hue = ['#d99a76', '#8a4c50', '#40243c']

const stoneDefs = `${mossDef}${hueAcross('obStone', marble)}${hueDown('obBlock', marble)}`

/** 一个铜环：外面描边，里面上亮下暗，刻着度数 */
const ring = (x: number, y: number, rx: number, ry: number, turn: number, width: number, ticks = 0) => {
  const at = `transform="rotate(${turn} ${x} ${y})"`
  const oval = (stroke: string, w: number, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" ${at} fill="none" stroke="${stroke}" stroke-width="${w}" ${extra}/>`
  const marks = Array.from({ length: ticks }, (_, i) => {
    const a = (i / ticks) * Math.PI * 2
    return `M${q(x + Math.cos(a) * (rx - width * 0.36), y + Math.sin(a) * (ry - width * 0.36))}L${q(x + Math.cos(a) * (rx + width * 0.36), y + Math.sin(a) * (ry + width * 0.36))}`
  }).join('')
  return oval(EDGE, width + 3.2) + oval('url(#obBrass)', width) + (ticks ? `<path d="${marks}" ${at} stroke="#5c3448" stroke-width="1" opacity=".7"/>` : '') + oval('#fff3c4', 1.3, `stroke-dasharray="${r1(rx * 1.5)} ${r1(rx * 6)}" stroke-dashoffset="${r1(-rx * 4.1)}" opacity=".9"`)
}
const brassDef = `<linearGradient id="obBrass" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${brass[0]}"/><stop offset=".45" stop-color="${brass[1]}"/><stop offset="1" stop-color="${brass[2]}"/></linearGradient>`

/** 圆瓦屋顶的一面，檐角翘起来 */
export function roof(x: number, y: number, half: number, high: number, fill: string) {
  const eave = `M${q(x - half, y - 8)}C${q(x - half * 0.84, y - 3)} ${q(x - half * 0.7, y - high * 0.34)} ${q(x - half * 0.58, y - high)}L${q(x + half * 0.58, y - high)}C${q(x + half * 0.7, y - high * 0.34)} ${q(x + half * 0.84, y - 3)} ${q(x + half, y - 8)}Q${q(x, y + 10)} ${q(x - half, y - 8)}Z`
  const count = Math.round(half / 6)
  const ribs = Array.from({ length: count + 1 }, (_, i) => {
    const u = (i / count) * 2 - 1
    const foot = y - 8 * u * u + 1.6 * (1 - u * u)
    return `M${q(x + u * half * 0.56, y - high)}Q${q(x + u * half * 0.66, y - high * 0.4)} ${q(x + u * half * 0.92, foot - 1)}`
  }).join('')
  const caps = Array.from({ length: count }, (_, i) => {
    const u = ((i + 0.5) / count) * 2 - 1
    return `<circle cx="${r1(x + u * half * 0.93)}" cy="${r1(y - 8 * u * u + 1)}" r="2.7" fill="#6d76a8" stroke="${EDGE}" stroke-width="1"/>`
  }).join('')
  return slab(eave, fill, 1.9) + ink(ribs, '#20244c', 1.7, 0.65) + caps
    + slab(`M${q(x - half * 0.64, y - high + 2)}L${q(x - half * 0.68, y - high - 9)}C${q(x - half * 0.62, y - high - 15)} ${q(x - half * 0.56, y - high - 9)} ${q(x - half * 0.54, y - high - 7)}L${q(x + half * 0.54, y - high - 7)}C${q(x + half * 0.56, y - high - 9)} ${q(x + half * 0.62, y - high - 15)} ${q(x + half * 0.68, y - high - 9)}L${q(x + half * 0.64, y - high + 2)}Z`, fill, 1.7)
    + ink(`M${q(x - half * 0.52, y - high - 6)}L${q(x + half * 0.52, y - high - 6)}`, SUN, 1.8, 0.8)
}
export const tileDef = hueDown('obTile', ['#a3a6d2', '#525a94', '#2a2d5c'])

/** 匾上的「观星台」，一笔一笔写出来，不靠字体 */
const plaque = [
  [-27, 'M0,2 H6 L1,12 M1,5 L6.6,12 M9,2 V9 M9,2 H14 V9 M11.5,4.5 V8 L8,13 M12,9 V12 Q12,13.4 15,12.6'],
  [-6, 'M3,0 H11 V5 H3Z M3,2.5 H11 M4,6 L2,8.6 M3.4,8 H11.4 M3.6,10.7 H11 M1,13.4 H13 M7.2,6 V13.4'],
  [14, 'M7,0 L2,5.4 H11.4 M9.2,3 L12.4,6.4 M3,8 H11 V13.4 H3Z'],
].map(([x, d]) => `<g transform="translate(${x} -251) scale(.98)">${ink(String(d), '#ffe6b0', 1.35)}</g>`).join('')

/** 鼓面上的太极 */
const taiji = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fdf0dc"/><path d="M${x},${y - r}A${r},${r} 0 0 1 ${x},${y + r}A${r / 2},${r / 2} 0 0 1 ${x},${y}A${r / 2},${r / 2} 0 0 0 ${x},${y - r}Z" fill="#4a3458"/><circle cx="${x}" cy="${y - r / 2}" r="${r * 0.14}" fill="#4a3458"/><circle cx="${x}" cy="${y + r / 2}" r="${r * 0.14}" fill="#fdf0dc"/>`

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 浑天仪：几重铜环套着一颗星球，四条云柱托着 */
  armillary: {
    box: [-128, -282, 256, 290],
    body: `<defs>${stoneDefs}${brassDef}${aura('amGlow', '#ffe2a0', 0.5)}<radialGradient id="amOrb" cx=".66" cy=".28" r=".9"><stop offset="0" stop-color="#b8c6ff"/><stop offset=".45" stop-color="#4c58a8"/><stop offset="1" stop-color="#1c1c50"/></radialGradient></defs>
      ${slab('M-104,6 L-98,-10 L98,-10 L104,6Z', 'obBlock', 1.8)}${slab('M-86,-10 L-82,-26 L82,-26 L86,-10Z', 'obBlock', 1.8)}${ink('M-96,-9 L96,-9 M-80,-25 L80,-25', '#fff8ee', 1.6, 0.7)}
      <circle cx="0" cy="-164" r="118" fill="url(#amGlow)"/>
      ${ring(0, -164, 98, 98, 0, 9, 48)}${ring(0, -164, 98, 30, -24, 8, 40)}
      ${slab('M-5,-68 L-7,-26 L7,-26 L5,-68Z', 'obBrass', 1.5)}
      <circle cx="0" cy="-164" r="34" fill="url(#amOrb)" stroke="${EDGE}" stroke-width="1.8"/>
      ${ink('M-18,-176 L-6,-184 L6,-176 L18,-182 M-6,-184 L-10,-164 L4,-156 L14,-160', '#dfe6ff', 1, 0.7)}${[[-18, -176], [-6, -184], [6, -176], [18, -182], [-10, -164], [4, -156], [14, -160], [-20, -152], [10, -142]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.5 : 2.3}" fill="#fff6d0"/>`).join('')}
      ${ring(0, -164, 80, 80, 0, 6)}${ring(0, -164, 34, 80, 28, 6, 30)}${ring(0, -164, 78, 22, 32, 6)}
      ${ink('M-62,-226 L62,-102', EDGE, 6)}${ink('M-62,-226 L62,-102', '#e8bc6c', 2.8)}
      ${[-1, 1].map((d) => {
        const c = `M${d * 66},-26 C${d * 96},-44 ${d * 62},-66 ${d * 84},-88 C${d * 98},-104 ${d * 112},-116 ${d * 104},-138`
        return ink(c, EDGE, 14) + ink(c, '#c98f48', 10.4) + ink(c, '#ffe9a8', 2.4, 0.7) + [0, 1, 2].map((n) => `<ellipse cx="${d * (76 + n * 5)}" cy="${-46 - n * 27}" rx="9.6" ry="5" fill="#e8bc6c" stroke="${EDGE}" stroke-width="1.4"/>`).join('')
      }).join('')}
      ${ring(0, -118, 108, 17, 0, 9, 44)}`,
  },
  /** 月洞门：白墙青瓦，门洞外就是云海 */
  starGate: {
    box: [-196, -334, 392, 342],
    body: `<defs>${stoneDefs}${tileDef}${aura('sgLight', '#ffcf8a', 0.7)}${hueAcross('sgWall', ['#fdeae0', '#bfb0c8', '#6c608c'])}</defs>
      <path d="M-150,6 L-150,-268 L150,-268 L150,6 L76,6 L76,-12 A112,112 0 1 0 -76,-12 L-76,6Z" fill="url(#sgWall)" stroke="${EDGE}" stroke-width="2"/>
      ${wash('M-150,-268 L150,-268 L150,-236 L-150,-236Z', '#1c1034', 0.26)}${wash('M-150,6 L-150,-268 L-128,-268 L-128,6Z', '#1c1034', 0.18)}
      ${slab('M-150,6 L-150,-22 L-80,-22 L-76,-12 L-76,6Z M150,6 L150,-22 L80,-22 L76,-12 L76,6Z', 'obBlock', 1.7)}
      ${Array.from({ length: 23 }, (_, i) => {
        const [from, to] = [Math.PI * 0.76 + (i / 23) * Math.PI * 1.48, Math.PI * 0.76 + ((i + 1) / 23) * Math.PI * 1.48]
        const at = (a: number, r: number): Pt => [Math.cos(a) * r, -94 + Math.sin(a) * r]
        return slab(poly([at(from, 111), at(to, 111), at(to, 127), at(from, 127)]), i % 2 ? '#c4b6cc' : '#a99bbb', 1.4)
      }).join('')}
      ${ink('M88,-172 A118,118 0 0 1 118,-94', SUN, 3, 0.8)}
      ${[[-112, -232], [112, -232]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="#4b3f70" stroke="${EDGE}" stroke-width="1.8"/>${ink(`M${x - 13},${y} h26 M${x},${y - 13} v26 M${x - 9},${y - 9} l18,18 M${x + 9},${y - 9} l-18,18`, '#d9c8d8', 1.8)}`).join('')}
      ${slab(box(-34, -258, 68, 28), 'obTile', 1.7)}${plaque}
      ${roof(0, -266, 180, 44, 'obTile')}
      ${[-140, 140].map((x) => `<circle cx="${x}" cy="-222" r="30" fill="url(#sgLight)"/>${ink(`M${x},-264 V-238`, EDGE, 1.8)}${slab(`M${x - 11},-222 C${x - 11},-234 ${x + 11},-234 ${x + 11},-222 C${x + 11},-208 ${x - 11},-208 ${x - 11},-222Z`, '#e8683c', 1.5)}${wash(`M${x - 4.6},-222 C${x - 4.6},-230 ${x + 4.6},-230 ${x + 4.6},-222 C${x + 4.6},-212 ${x - 4.6},-212 ${x - 4.6},-222Z`, '#ffe9a8', 0.95)}${ink(`M${x},-211 V-198`, '#e8683c', 2.4)}`).join('')}
      ${mound(-126, 26, 9)}`,
  },
  /** 汉白玉栏杆，两头是云头望柱，中间镂着云 */
  balustrade: {
    box: [-118, -72, 236, 78],
    body: `<defs>${stoneDefs}</defs>${slab(box(-112, -6, 224, 11), 'obBlock')}
      ${[-1, 1].map((d) => `${slab(box(d * 54 - 46, -44, 92, 9), 'obBlock', 1.5)}${slab(box(d * 54 - 46, -28, 92, 22), 'obStone', 1.5)}
        ${[-26, 0, 26].map((x) => slab(`M${d * 54 + x - 4},-28 L${d * 54 + x - 6},-35 L${d * 54 + x + 6},-35 L${d * 54 + x + 4},-28Z`, 'obBlock', 1.2)).join('')}
        ${ink(`M${d * 54 - 34},-12 C${d * 54 - 40},-22 ${d * 54 - 24},-26 ${d * 54 - 22},-18 C${d * 54 - 18},-28 ${d * 54},-26 ${d * 54 - 2},-17 C${d * 54 + 4},-26 ${d * 54 + 20},-26 ${d * 54 + 20},-17 C${d * 54 + 26},-24 ${d * 54 + 38},-20 ${d * 54 + 34},-12 Z`, '#544870', 1.6, 0.75)}`).join('')}
      ${[-108, 0, 108].map((x) => `${slab(box(x - 7, -52, 14, 58), 'obStone', 1.6)}${slab(`M${x - 8},-52 C${x - 11},-60 ${x - 5},-68 ${x},-69 C${x + 5},-68 ${x + 11},-60 ${x + 8},-52Z`, 'obStone', 1.5)}${ink(`M${x + 2},-67 C${x + 7},-64 ${x + 8},-58 ${x + 6},-53 M${x + 5.4},-50 V2`, '#fff8ee', 1.6, 0.8)}`).join('')}`,
  },
  /** 日晷 */
  sundial: {
    box: [-54, -112, 108, 118],
    body: `<defs>${stoneDefs}${brassDef}</defs>${slab('M-36,6 L-32,-8 L32,-8 L36,6Z', 'obBlock')}${slab('M-14,-8 C-9,-22 -9,-34 -15,-46 L15,-46 C9,-34 9,-22 14,-8Z', 'obStone')}
      <g transform="rotate(-24 0 -66)"><ellipse cx="0" cy="-62" rx="43" ry="19" fill="#544870" stroke="${EDGE}" stroke-width="1.7"/><ellipse cx="0" cy="-67" rx="43" ry="19" fill="url(#obStone)" stroke="${EDGE}" stroke-width="1.7"/><ellipse cx="0" cy="-67" rx="31" ry="13" fill="none" stroke="#6c608c" stroke-width="1.3"/>
      ${ink(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `M${q(Math.cos(a) * 33, -67 + Math.sin(a) * 14)}L${q(Math.cos(a) * 40, -67 + Math.sin(a) * 17.4)}` }).join(''), '#544870', 1.7)}
      ${wash('M0,-67 L-24,-60 L-20,-57Z', '#1c1034', 0.4)}${ink('M0,-66 L3,-102', EDGE, 5)}${ink('M0,-66 L3,-102', '#ffe0a0', 2.4)}</g>${mound(-24, 16, 6)}`,
  },
  /** 立在路边的长幡，画着北斗 */
  starBanner: {
    box: [-20, -268, 92, 276],
    body: `<defs>${stoneDefs}${hueDown('sbCloth', ['#7f8ade', '#3f4698', '#262860'])}</defs>${slab('M-15,6 L-11,-10 L11,-10 L15,6Z', 'obBlock')}
      ${slab(box(-3, -258, 6, 250), '#8a5a5c', 1.4)}${ink('M1.4,-256 V-12', SUN, 1.4, 0.7)}<circle cx="0" cy="-260" r="5" fill="#ffdc8c" stroke="${EDGE}" stroke-width="1.5"/>
      ${ink('M0,-246 L46,-242', EDGE, 5)}${ink('M0,-246 L46,-242', '#c98f7a', 2.4)}
      ${slab('M8,-243 L44,-240 C40,-200 54,-160 46,-118 C48,-104 56,-92 62,-84 L46,-92 L40,-78 L32,-92 L18,-82 C10,-120 18,-160 10,-200Z', 'sbCloth', 1.7)}
      ${ink('M12,-240 C18,-200 12,-160 18,-96 M41,-238 C37,-200 50,-160 43,-104', '#ffdc9c', 1.6, 0.8)}
      ${ink('M20,-216 L30,-204 L28,-188 L34,-174 L24,-160 L38,-146 L40,-164', '#dfe6ff', 1.1, 0.75)}${[[20, -216], [30, -204], [28, -188], [34, -174], [24, -160], [38, -146], [40, -164]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.7" fill="#fff6d0"/>`).join('')}`,
  },
  /** 兵器架 */
  armsRack: {
    box: [-88, -164, 176, 172],
    body: `<defs>${hueDown('arWood', timber)}${brassDef}${hueAcross('arSteel', ['#ffffff', '#a7b0cc', '#4a4f78'])}</defs>
      ${[-74, 64].map((x) => slab(`M${x - 8},6 L${x - 4},-6 L${x - 2},-104 L${x + 12},-104 L${x + 14},-6 L${x + 18},6Z`, 'arWood')).join('')}
      ${[[-48, 'spear'], [-24, 'halberd'], [0, 'staff'], [24, 'blade'], [48, 'spear']].map(([at, kind]) => {
        const x = Number(at)
        const shaft = ink(`M${x},2 V-120`, EDGE, 6.4) + ink(`M${x},2 V-120`, kind === 'staff' ? '#c23f3a' : '#8a5a5c', 3.6) + ink(`M${x + 1},0 V-118`, SUN, 1, 0.6)
        if (kind === 'staff') return shaft + slab(box(x - 4, -130, 8, 16), 'obBrass', 1.3) + slab(box(x - 4, -12, 8, 12), 'obBrass', 1.3)
        if (kind === 'blade') return shaft + slab(`M${x - 3},-114 L${x - 4},-146 C${x + 2},-158 ${x + 16},-150 ${x + 14},-132 C${x + 12},-122 ${x + 6},-116 ${x + 4},-114Z`, 'arSteel', 1.4) + slab(box(x - 6, -116, 13, 4), 'obBrass', 1.1)
        const moon = kind === 'halberd' ? slab(`M${x + 3},-134 C${x + 18},-140 ${x + 18},-116 ${x + 3},-122 C${x + 10},-126 ${x + 10},-130 ${x + 3},-134Z`, 'arSteel', 1.3) : `<path d="M${x - 6},-116 C${x - 9},-104 ${x - 3},-102 ${x},-108 C${x + 3},-102 ${x + 9},-104 ${x + 6},-116Z" fill="#d8443a" stroke="${EDGE}" stroke-width="1.2"/>`
        return shaft + slab(`M${x},-156 L${x + 6},-136 L${x + 3},-118 L${x - 3},-118 L${x - 6},-136Z`, 'arSteel', 1.4) + moon
      }).join('')}
      ${slab(box(-82, -96, 164, 10), 'arWood')}${slab(box(-82, -30, 164, 10), 'arWood')}${ink('M-80,-95 H80 M-80,-29 H80', SUN, 1.6, 0.7)}`,
  },
  /** 架在木架上的大鼓，鼓面画着太极 */
  warDrum: {
    box: [-84, -166, 168, 174],
    body: `<defs>${hueDown('wdWood', timber)}<radialGradient id="wdBody" cx=".7" cy=".2" r="1"><stop offset="0" stop-color="#ff9068"/><stop offset=".5" stop-color="#c0392f"/><stop offset="1" stop-color="#5a1a30"/></radialGradient></defs>
      ${slab('M-66,6 L-46,-120 L-36,-120 L-52,6Z M66,6 L46,-120 L36,-120 L52,6Z', 'wdWood')}${slab(box(-60, -26, 120, 9), 'wdWood')}
      <circle cx="0" cy="-94" r="58" fill="url(#wdBody)" stroke="${EDGE}" stroke-width="2"/><circle cx="0" cy="-94" r="46" fill="#f4dcc0" stroke="${EDGE}" stroke-width="1.7"/>
      ${Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return `<circle cx="${r1(Math.cos(a) * 52)}" cy="${r1(-94 + Math.sin(a) * 52)}" r="2.6" fill="#ffd98a" stroke="${EDGE}" stroke-width="1"/>` }).join('')}
      ${wash('M-46,-94 A46,46 0 0 0 0,-48 A60,60 0 0 1 -40,-116 A46,46 0 0 0 -46,-94Z', '#a07a78', 0.4)}${taiji(0, -94, 21)}
      ${slab('M-62,-150 C-50,-160 50,-160 62,-150 L58,-142 C40,-150 -40,-150 -58,-142Z', 'wdWood')}${ink('M20,-151 C40,-150 54,-146 60,-148 M34,-140 A58,58 0 0 1 56,-104', SUN, 2.2, 0.75)}`,
  },
  /** 梅花桩，高低错落 */
  plumPosts: {
    box: [-96, -132, 192, 140],
    body: `<defs>${mossDef}${gradient('ppWood', [[0, '#40243c'], [0.45, '#8a5a56'], [0.8, '#c98f78'], [1, '#f0c49c']], across)}</defs>
      ${[[-72, 62], [-36, 96], [0, 74], [36, 118], [72, 52]].map(([x, h], i) => `${slab(`M${x - 11},5 L${x - 10},${-h} L${x + 10},${-h} L${x + 11},5Z`, 'ppWood', 1.8)}<ellipse cx="${x}" cy="${-h}" rx="10" ry="3.8" fill="#f0cfa6" stroke="${EDGE}" stroke-width="1.6"/><ellipse cx="${x}" cy="${-h}" rx="5" ry="1.8" fill="none" stroke="#a8705c" stroke-width="1.1"/>
        ${[0.3, 0.72].map((t) => ink(`M${x - 11},${r1(-h * t)} q11,5 22,0`, '#d8b078', 4) + ink(`M${x - 11},${r1(-h * t + 2)} q11,5 22,0`, '#7a4c40', 1, 0.7)).join('')}${ink(`M${x - 3},${-h + 14} v${r1(h * 0.24)} M${x + 3},${r1(-h * 0.5)} v${r1(h * 0.14)}`, '#5a3440', 1.2, 0.7)}${i % 2 ? '' : mound(x, 17, 6)}`).join('')}`,
  },
}

export const observatory: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
