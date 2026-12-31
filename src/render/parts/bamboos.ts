import { boulder, cane, dry, leaf, NOON, pole, RIM, rope, scarlet, skirt, sl, stick, thatch, toyKite, wood } from './daylight'
import type { Part } from './pen'
import { box, DETAIL, flow, hueAcross, hueDown, ink, q, r1, roll, span, wash, type Hue, type Pt } from './scenic'

/** 竹骨谷的布景：竹林、扎风筝的作坊、没糊纸的鱼骨架和蝴蝶骨架。骨架不画人形，免得和篾骨将看混 */

const far: Hue = ['#c4e4a0', '#8fc48c', '#5f9c84']

/** 一片竹叶，从 (x, y) 朝 a 的方向伸出去 */
const blade = (x: number, y: number, a: number, len: number, fill: string) => {
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const at = (u: number, v: number) => q(x + c * u - s * v, y + s * u + c * v)
  return `<path d="M${at(0, 0)}Q${at(len * 0.4, -len * 0.13)} ${at(len, 0)}Q${at(len * 0.4, len * 0.13)} ${at(0, 0)}Z" fill="${fill}"/>`
}

/** 一根竹子：一节一节往上，梢头弯下来，两边生着叶 */
function culm(x: number, tall: number, bend: number, half: number, hue: Hue, seed: number): string {
  const at = (t: number): Pt => [x + bend * t * t, 4 - tall * t]
  const joints = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [...at(t), half * (1 - t * 0.86)] as [number, number, number] })
  const knots = Array.from({ length: Math.round(tall / 34) }, (_, i) => {
    const t = (i + 0.6) / Math.round(tall / 34)
    const [kx, ky] = at(t)
    const h = half * (1 - t * 0.86)
    return ink(`M${q(kx - h, ky)}Q${q(kx, ky + h * 0.5)} ${q(kx + h, ky)}`, hue[2], 1.7) + ink(`M${q(kx - h * 0.5, ky + 1.8)}Q${q(kx, ky + 2.6)} ${q(kx + h, ky + 1.8)}`, hue[0], 1.1, 0.95)
  }).join('')
  let leaves = ''
  for (let i = 0; i < 9; i++) {
    const t = 0.4 + (i / 9) * 0.62
    const [lx, ly] = at(Math.min(1, t))
    const dir = i % 2 ? 1 : -1
    const [tx, ty] = [lx + dir * span(seed + i, 16, 34), ly - span(seed + i * 3, 2, 16)]
    leaves += ink(`M${q(lx, ly)}Q${q((lx + tx) / 2, ty - 4)} ${q(tx, ty)}`, hue[2], 1.2)
    for (let k = 0; k < 6; k++) leaves += blade(tx + span(seed + k * 7 + i, -8, 6) * dir * 0.6, ty + span(seed + k + i * 5, -4, 4), (dir > 0 ? 0 : Math.PI) + dir * span(seed + i * 11 + k, 0.05, 1.15), span(seed + k * 3 + i, 15, 27), k % 3 === 0 ? hue[0] : k % 3 === 1 ? hue[1] : hue[2])
  }
  // 梢头散开的一把
  const [tx, ty] = at(1)
  for (let k = 0; k < 7; k++) leaves += blade(tx, ty + 3, -Math.PI / 2 + Math.sign(bend) * 0.4 + (k - 3) * 0.42, span(seed + k * 9, 16, 28), hue[k % 3])
  return stick(joints, hue, 1.2) + knots + leaves
}

/** 鱼的一根肋：竹篾弯成的弧，两头扎着红线 */
const hoop = (x: number, up: number, down: number, bulge: number) =>
  ink(`M${q(x, -96 - up)}Q${q(x + bulge, -96 + (down - up) / 2)} ${q(x, -96 + down)}`, '#8a6236', 4.4) + ink(`M${q(x, -96 - up)}Q${q(x + bulge, -96 + (down - up) / 2)} ${q(x, -96 + down)}`, '#f4d796', 2.6)
const cord = (d: string) => ink(d, '#e9674a', 2.4)
const splint = (points: Pt[], width = 3) => ink(flow(points), '#8a6236', width + 1.8) + ink(flow(points), '#f4d796', width)

export const bamboos: Record<string, Part> = {
  /** 一丛高竹 */
  bambooTall: {
    box: [-124, -384, 256, 392], detail: DETAIL,
    body: `${culm(-38, 300, -26, 5.4, far, 3)}${culm(30, 318, 34, 5.4, far, 9)}${culm(-12, 352, -14, 7, cane, 15)}${culm(16, 330, 26, 7.4, cane, 27)}${culm(46, 250, 30, 5.6, cane, 33)}${culm(-52, 236, -28, 5.6, cane, 39)}
      ${skirt(-66, 66, 5, leaf, 18)}`,
  },
  /** 另一丛，疏一些，根上冒着笋 */
  bambooPair: {
    box: [-108, -346, 224, 354], detail: DETAIL,
    body: `${culm(20, 282, 30, 5.2, far, 45)}${culm(-24, 312, -22, 7.2, cane, 51)}${culm(6, 296, 16, 6.8, cane, 57)}
      ${[[40, 34, 8], [54, 22, 6], [-48, 28, 7]].map(([x, h, w]) => sl(`M${x - w},5 Q${x - w * 0.6},${-h * 0.6} ${x},${-h} Q${x + w * 0.7},${-h * 0.5} ${x + w},5Z`, '#d8b070', 1.2) + ink(`M${x - w * 0.8},${-h * 0.2} q${w * 0.8},-7 ${w * 1.6},0 M${x - w * 0.5},${-h * 0.5} q${w * 0.5},-6 ${w},0`, '#8a6a3c', 1.2) + ink(`M${x + w * 0.4},${-h * 0.5} L${x + w * 0.7},2`, '#fff0c0', 1.5)).join('')}
      ${skirt(-62, 66, 63, leaf, 16)}`,
  },
  /** 扎风筝的作坊：竹墙、茅顶、当门一张长案，梁上吊着小骨架 */
  kiteWorkshop: {
    box: [-160, -214, 320, 222], detail: DETAIL,
    body: `<defs>${hueAcross('shopWall', ['#f4e4a8', '#cdbd74', '#8f9a5a'])}${hueDown('shopDesk', wood)}${hueDown('shopDark', ['#8a7a66', '#6c6256', '#5a5650'])}</defs>
      ${sl(box(-124, -126, 248, 130), 'shopWall', 1.3)}${ink(Array.from({ length: 17 }, (_, i) => `M${-116 + i * 14.6},-124 V2`).join(''), '#7d8a4c', 1.8, 0.6)}
      ${sl(box(-74, -114, 148, 118), 'shopDark')}${wash('M-74,4 L-74,-60 L20,-114 L74,-114 L74,-70 L-20,4Z', '#fff2c0', 0.2)}
      ${rope(-60, -112, -60, -84, 0)}${splint([[-78, -70], [-60, -84], [-42, -70], [-60, -58], [-78, -70]], 1.8)}${rope(34, -112, 34, -90, 0)}${splint([[16, -74], [34, -90], [52, -74], [34, -60], [16, -74]], 1.8)}
      ${toyKite(-14, -78, 17, 8, ['#fffef6', '#fbf0d2', '#d8c598'], '#f8b9a0')}
      ${sl('M-92,-34 L92,-34 L98,-25 L-98,-25Z', '#f4cf9c')}${sl(box(-86, -25, 12, 30), 'shopDesk', 1.2)}${sl(box(74, -25, 12, 30), 'shopDesk', 1.2)}${sl(box(-74, -21, 148, 7), 'shopDesk', 1.1)}
      ${sl('M-66,-34 L-58,-48 L-20,-48 L-24,-34Z', '#fffaf0', 1.1)}${sl('M-10,-34 v-13 h6 v13Z M0,-34 v-17 h6 v17Z M10,-34 v-11 h6 v11Z', '#f0b48c', 1.1)}${sl('M36,-34 C34,-48 62,-48 60,-34Z', '#7fa8c4', 1.2)}${ink('M46,-45 L58,-66', '#b07f42', 2.4)}
      ${pole(-130, -132, 5, 5.4, cane, 4)}${pole(130, -132, 5, 5.4, cane, 4)}${pole(-78, -126, 5, 4.6, cane, 4)}${pole(78, -126, 5, 4.6, cane, 4)}
      ${thatch('shopRoof', [-158, 158, -116], [-92, 92, -198], 61, 4)}${skirt(-154, -84, 71)}${skirt(84, 156, 79)}`,
  },
  /** 没糊纸的大鱼骨架，架在木凳上 */
  fishFrame: {
    box: [-134, -168, 268, 176], detail: DETAIL,
    body: `${stick([[-54, 5, 4], [-44, -70, 3.4]], wood)}${stick([[-30, 5, 4], [-42, -70, 3.4]], wood)}${stick([[56, 5, 4], [46, -66, 3.4]], wood)}${stick([[32, 5, 4], [44, -66, 3.4]], wood)}${stick([[-52, -26, 2.6], [54, -26, 2.6]], wood)}
      ${hoop(-62, 25, 24, 9)}${hoop(-36, 41, 37, 12)}${hoop(-8, 48, 42, 13)}${hoop(20, 44, 38, 12)}${hoop(46, 30, 28, 9)}
      ${splint([[-94, -96], [-62, -122], [-10, -145], [46, -127], [84, -100]])}${splint([[-94, -96], [-62, -72], [-10, -54], [46, -68], [84, -94]])}${splint([[-98, -96], [0, -98], [88, -97]], 2.2)}
      ${splint([[-92, -98], [-112, -128], [-130, -142]])}${splint([[-92, -94], [-110, -72], [-128, -60]])}${splint([[-130, -142], [-114, -100], [-128, -60]], 2.4)}
      ${splint([[-20, -144], [0, -164], [26, -160], [34, -136]], 2.4)}${splint([[4, -56], [-8, -42], [10, -40], [20, -56]], 2.2)}
      <circle cx="58" cy="-104" r="9" fill="#fffdf4" stroke="${RIM}" stroke-width="1.8"/><circle cx="60" cy="-104" r="4" fill="#3a5068"/>
      ${cord('M-65,-119 l8,-4 M-39,-135 l8,-4 M-11,-145 l8,0 M17,-140 l8,2 M43,-127 l8,4 M-65,-74 l8,3 M-11,-55 l8,0 M43,-70 l8,-4 M-97,-99 l8,6 M81,-100 l7,8')}
      ${skirt(-66, 66, 83, leaf, 10)}`,
  },
  /** 蝴蝶骨架，斜靠在一根竿上 */
  mothFrame: {
    box: [-86, -176, 172, 184], detail: DETAIL,
    body: `${pole(0, -170, 5, 4, cane, 5)}
      ${[-1, 1].map((k) => `${splint([[0, -100], [k * 28, -148], [k * 66, -160], [k * 78, -132], [k * 56, -104], [0, -98]])}${splint([[0, -96], [k * 40, -92], [k * 62, -70], [k * 48, -44], [k * 22, -52], [0, -88]])}
        ${splint([[k * 4, -100], [k * 40, -122], [k * 70, -148]], 1.8)}${splint([[k * 4, -94], [k * 32, -76], [k * 50, -52]], 1.8)}${splint([[0, -118], [k * 9, -140], [k * 20, -166]], 1.6)}`).join('')}
      ${splint([[0, -124], [6, -96], [0, -66], [-6, -96], [0, -124]], 2.6)}${cord('M-4,-101 h8 M-4,-92 h8 M-68,-158 l6,4 M62,-154 l6,-4 M-60,-72 l5,6 M55,-66 l5,-6')}
      <path d="M30,-142 L62,-154 L72,-134 L50,-112Z" fill="#ffd2b4" fill-opacity=".72"/>${skirt(-30, 32, 89)}`,
  },
  /** 成捆的篾条，还有一口熬胶的小灶 */
  splitBundles: {
    box: [-76, -96, 152, 102], detail: DETAIL,
    body: `<defs>${hueAcross('bundleA', dry)}${hueAcross('bundleB', cane)}${hueAcross('potClay', scarlet)}</defs>
      ${[[-44, 86, 'bundleB', -5], [-16, 74, 'bundleA', 4]].map(([x, h, fill, tilt]) => `<g transform="rotate(${tilt} ${x} 4)">${sl(`M${Number(x) - 12},5 L${Number(x) - 14},${-Number(h)} L${Number(x) + 14},${-Number(h) - 4} L${Number(x) + 12},5Z`, String(fill))}${ink(Array.from({ length: 6 }, (_, i) => `M${Number(x) - 9 + i * 3.7},2 L${r1(Number(x) - 11 + i * 4.4)},${r1(-Number(h) - 4 - roll(i + Number(x)) * 7)}`).join(''), '#86703a', 1.1, 0.7)}${ink(`M${Number(x) - 13},${-Number(h) * 0.3} q13,5 26,0 M${Number(x) - 13.4},${-Number(h) * 0.72} q13,5 27,0`, '#e9674a', 3)}</g>`).join('')}
      ${boulder('potStone', 40, 30, 20)}${sl('M18,-20 C14,-46 66,-46 62,-20Z', 'potClay')}${sl('M14,-42 C14,-49 66,-49 66,-42 C66,-37 14,-37 14,-42Z', '#ffd0a8', 1.3)}<ellipse cx="40" cy="-43" rx="20" ry="2.8" fill="#fff2c8"/>
      ${ink('M46,-46 L58,-74', '#b07f42', 3)}${ink('M22,-28 q18,7 36,0', '#ffe0c0', 1.6, 0.9)}${skirt(-64, 72, 97, leaf, 9)}`,
  },
  /** 林子里的石头，搭着苔 */
  valleyRock: {
    box: [-54, -56, 108, 62], detail: DETAIL,
    body: `${boulder('valleyStone', 6, 44, 44, ['#e8efe0', '#b0c0b0', '#728c88'])}${sl('M-30,-26 C-30,-46 0,-52 18,-46 C10,-40 14,-34 6,-32 C0,-24 -8,-34 -14,-24 C-20,-18 -28,-20 -30,-26Z', '#8ccb62', 1.2)}${ink('M-20,-38 C-8,-46 6,-47 14,-45', NOON, 1.8, 0.9)}${skirt(-50, 52, 101, leaf, 12)}`,
  },
}
