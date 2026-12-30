import type { Part } from './pen'
import { across, box, DETAIL, EDGE, flow, gradient, hueAcross, hueDown, ink, limb, MOON, mossDef, mound, q, r1, roll, slab, span, wash, type Hue, type Pt } from './scenic'
import { beam, boards, damp, lattice, paperLamp, pillar, PLASTER, RED, streaks, tiled, TILE, WOOD } from './timber'

/**
 * 雨巷渡口：白墙黛瓦，檐下挂着灯。
 * 蓑衣鹭披着蓑衣、戴斗笠，菇伞童像一把青伞，所以这里不挂蓑笠，油纸伞只用朱红和赭黄
 */
const stone: Hue = ['#c4cde0', '#7c88a8', '#3b4264']
const reedMat: Hue = ['#e6c896', '#a8845c', '#513848']

/** 马头墙：一级一级跌下来的山墙，每一级都盖着小瓦檐 */
function gable(id: string, x: number, steps: [w: number, y: number][], dir: number) {
  let out = ''
  let px = x
  for (const [w, y] of steps) {
    const left = dir > 0 ? px : px - w
    out += slab(box(left, y, w, 6 - y), 'ahWall', 1.7) + wash(box(left, y, dir > 0 ? 5 : w, 6 - y), PLASTER[2], dir > 0 ? 0.3 : 0.26)
    const [a, b] = [left - 6, left + w + 6]
    out += slab(`M${q(a - 4, y - 9)}L${q(a + 3, y - 2)}L${q(b - 3, y - 2)}L${q(b + 4, y - 9)}L${q(b, y + 6)}L${q(a, y + 6)}Z`, `${id}Cap`, 1.5) + ink(`M${q(a + 2, y - 0.6)}L${q(b - 2, y - 0.6)}`, TILE[0], 1.3, 0.8)
    for (let k = a + 5; k < b - 2; k += 7) out += `<circle cx="${r1(k)}" cy="${r1(y + 6)}" r="2.6" fill="${TILE[1]}" stroke="${EDGE}" stroke-width="1"/>`
    px += dir * w
  }
  return out
}

/** 一把撑开的油纸伞，转个角度就是靠在墙边 */
function parasol(x: number, y: number, r: number, turn: number, [lit, mid, dark]: Hue) {
  const ribs = 9
  const rim = Array.from({ length: ribs + 1 }, (_, i): Pt => { const u = (i / ribs) * 2 - 1; return [u * r, -r * 0.08 + r * 0.12 * (1 - u * u)] })
  const cone = `M${q(...rim[0])}Q${q(-r * 0.4, -r * 0.5)} 0,${r1(-r * 0.62)}Q${q(r * 0.4, -r * 0.5)} ${q(...rim[ribs])}${rim.slice(0, -1).reverse().map((e, i) => `Q${q((e[0] + rim[ribs - i][0]) / 2, (e[1] + rim[ribs - i][1]) / 2 - 2.4)} ${q(...e)}`).join('')}Z`
  return `<g transform="translate(${x} ${y}) rotate(${turn})">${ink(`M0,${r1(-r * 0.6)}L0,${r1(r * 0.86)}`, EDGE, 4.4)}${ink(`M0,${r1(-r * 0.6)}L0,${r1(r * 0.86)}`, '#d0a070', 2)}
    ${slab(cone, mid, 1.6)}${wash(`M${q(...rim[0])}Q${q(-r * 0.4, -r * 0.5)} 0,${r1(-r * 0.62)}L${q(...rim[4])}Z`, dark, 0.5)}${wash(`M${q(...rim[7])}L0,${r1(-r * 0.62)}Q${q(r * 0.4, -r * 0.5)} ${q(...rim[9])}Z`, lit, 0.55)}
    ${ink(rim.slice(1, -1).map((e) => `M0,${r1(-r * 0.62)}Q${q(e[0] * 0.5, -r * 0.46)} ${q(...e)}`).join(''), dark, 1.1, 0.8)}
    ${ink(`M${q(-r * 0.62, -r * 0.24)}Q0,${r1(-r * 0.14)} ${q(r * 0.62, -r * 0.24)}`, '#fff0d0', 2, 0.6)}${slab(box(-2.4, -r * 0.72, 4.8, r * 0.14), '#3c2438', 1.1)}</g>`
}

/** 收着的伞，插在桶里 */
const furled = (x: number, y: number, h: number, turn: number, [lit, mid, dark]: Hue) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})">${slab(`M-2,0L${q(-6.4, -h * 0.34)}L${q(-3, -h * 0.9)}L${q(3, -h * 0.9)}L${q(6.4, -h * 0.34)}L2,0Z`, mid, 1.4)}${wash(`M-2,0L${q(-6.4, -h * 0.34)}L${q(-3, -h * 0.9)}L-1,${r1(-h * 0.9)}Z`, dark, 0.55)}${ink(`M2,-3L${q(4, -h * 0.36)}L2,${r1(-h * 0.86)}`, lit, 1.4, 0.8)}${ink(`M0,${r1(-h * 0.9)}v-7`, EDGE, 3)}</g>`

const oil: Hue = ['#ff9c78', '#c44a40', '#671f34']
const ochre: Hue = ['#ffe0a0', '#d69a4c', '#7c4a38']

/** 垂柳：每根柳条自己弯下来，叶子两边排 */
function willowStrands() {
  let back = ''
  let front = ''
  for (let i = 0; i < 64; i++) {
    const u = (i / 63) * 2 - 1
    const far = 6 + u * 124 + span(i * 3, -9, 9)
    const crest = -300 + Math.abs(u) ** 2 * 74 + span(i * 5, -16, 26)
    const drop = span(i * 7, 84, 218) * (1 - Math.abs(u) * 0.14)
    // 先从枝头拱起来，再垂下去
    const line: Pt[] = [
      [6 + u * 62, crest + 34 - Math.abs(u) * 10], [6 + u * 98, crest + 4], [far, crest + 20],
      [far - 5 + u * 5, crest + 20 + drop * 0.5], [far - 13 + u * 9 + span(i * 11, -6, 6), crest + 20 + drop],
    ]
    const legs = line.slice(1).map((b, k) => Math.hypot(b[0] - line[k][0], b[1] - line[k][1]))
    const at = (d: number): Pt => {
      let k = 0
      while (k < legs.length - 1 && d > legs[k]) d -= legs[k++]
      const t = Math.min(1, d / legs[k])
      return [line[k][0] + (line[k + 1][0] - line[k][0]) * t, line[k][1] + (line[k + 1][1] - line[k][1]) * t]
    }
    const long = legs.reduce((sum, v) => sum + v, 0)
    const light = roll(i * 13) > 0.52
    const tone = light ? '#a8dcb4' : i % 3 ? '#4f9a8c' : '#2f6a74'
    let leaf = ''
    for (let d = 6; d < long; d += 7) {
      const [px, py] = at(d)
      const dir = Math.round(d / 7) % 2 ? 1 : -1
      const size = 9.4 * (1 - (d / long) * 0.42)
      leaf += `M${q(px, py)}Q${q(px + dir * 5.4, py + 1)} ${q(px + dir * 4.8, py + size)}Q${q(px + dir * 0.4, py + size * 0.7)} ${q(px, py)}Z`
    }
    const strand = ink(flow(line), light ? '#5fa890' : '#29566a', 1.3) + `<path d="${leaf}" fill="${tone}"/>`
    if (light) front += strand
    else back += strand
  }
  return { back, front }
}

const parts: Record<string, Omit<Part, 'detail'>> = {
  /** 白墙黛瓦的临河人家，两头是马头墙 */
  alleyHouse: {
    box: [-204, -296, 408, 304],
    body: `<defs>${mossDef}${hueDown('ahWall', PLASTER)}${hueDown('ahLCap', TILE)}${hueDown('ahRCap', TILE)}</defs>
      ${tiled('ahRoof', { x: 0, y: -166, top: 122, foot: 142, high: 62, lift: 2, seed: 4 })}
      ${slab('M-128,-166 L128,-166 L128,6 L-128,6Z', 'ahWall', 1.8)}${wash('M-128,-162 L128,-162 L128,-144 C40,-150 -40,-150 -128,-144Z', '#2f3a66', 0.42)}
      ${streaks(-120, -158, 240, 90, 5)}
      ${wash('M-108,-40 L-96,-58 L-82,-52 L-70,-66 L-58,-50 L-62,-30 L-76,-24 L-84,-10 L-104,-14Z', '#a8705e', 0.75)}${ink('M-106,-46 h40 M-104,-34 h42 M-104,-22 h26 M-94,-46 v12 M-78,-46 v12 M-86,-34 v12 M-70,-58 v12 M-70,-34 v8', '#5c3444', 1.1, 0.7)}
      ${beam(-44, -124, 88, 9, WOOD)}${tiled('ahPorch', { x: 0, y: -122, top: 40, foot: 60, high: 22, lift: 7, seed: 8, bare: true })}
      ${slab(box(-37, -112, 74, 118), '#3a2434', 1.8)}${boards(-34, -109, 33, 115, WOOD, 3, 11)}${boards(1, -109, 33, 115, WOOD, 9, 11)}
      ${[-7, 7].map((x) => `<circle cx="${x}" cy="-54" r="4.4" fill="#e8b860" stroke="${EDGE}" stroke-width="1.3"/><path d="M${x - 3},-51 a3.4,4.4 0 0 0 6,0" fill="none" stroke="#e8b860" stroke-width="1.6"/>`).join('')}
      ${[-48, 40].map((x) => slab(box(x, -106, 8, 74), '#c8524a', 1.2) + ink(`M${x + 4},-98 v8 M${x + 1.6},-86 h5 M${x + 4},-82 v9 M${x + 2},-70 h4 M${x + 4},-64 v10 M${x + 1.6},-50 h5`, '#40182c', 1.4, 0.8)).join('')}
      ${lattice(70, -104, 44, 42, 'step')}${tiled('ahHood', { x: 92, y: -110, top: 22, foot: 34, high: 14, lift: 4, seed: 2, bare: true })}
      ${slab('M64,-56 L120,-56 L117,-46 L67,-46Z', '#8c5c54', 1.4)}${[74, 86, 98, 110].map((x, i) => `<path d="M${x - 5},-56 l1.4,-8 h7.2 l1.4,8Z" fill="${['#d8a07c', '#a4b4d0'][i % 2]}" stroke="${EDGE}" stroke-width="1.1"/>${ink(`M${x},-64 q-5,-7 -3,-11 M${x},-64 q1,-8 5,-10`, '#6cb48c', 2)}`).join('')}
      ${gable('ahL', -124, [[20, -224], [24, -200], [20, -176]], -1)}${gable('ahR', 124, [[20, -224], [24, -200], [20, -176]], 1)}
      ${wash('M-188,-160 L-164,-160 L-164,6 L-188,6Z', '#2f3a66', 0.16)}${streaks(146, -160, 36, 90, 12)}${damp(-184, 146, 20, 3)}${damp(42, 140, 24, 8)}
      ${slab('M-46,6 L-42,-5 L42,-5 L46,6Z', '#8c98b8', 1.5)}${ink('M-40,-3.6 h80', '#e6ecf8', 1.3, 0.8)}`,
  },
  /** 两层的临街酒铺，楼上亮着灯，竹竿上挑着酒旗 */
  alleyShop: {
    box: [-186, -334, 384, 342],
    body: `<defs>${mossDef}${hueAcross('asFlag', ['#ffe9c0', '#d8a868', '#8a5a50'])}</defs>
      ${tiled('asRoof', { x: -10, y: -252, top: 88, foot: 138, high: 60, lift: 15, seed: 6 })}
      ${boards(-114, -250, 208, 84, WOOD, 4)}${wash(box(-114, -250, 208, 18), '#1c1238', 0.5)}
      ${lattice(-100, -228, 54, 46, 'grid')}${lattice(-37, -228, 54, 46, 'step')}${lattice(26, -228, 54, 46, 'grid', 0.8)}
      ${wash('M-20,-182 C-22,-196 -18,-204 -10,-205 C-2,-204 2,-196 0,-182Z M-12,-204 q2,-7 6,-3Z', '#5c2a34', 0.6)}
      ${beam(-124, -182, 228, 6, RED)}${beam(-124, -164, 228, 7, RED)}${Array.from({ length: 17 }, (_, i) => ink(`M${-117 + i * 13.4},-176 v12`, '#8c2f38', 3.4)).join('')}
      ${tiled('asEave', { x: -10, y: -140, top: 116, foot: 150, high: 24, lift: 11, seed: 9, bare: true })}
      ${slab(box(-112, -136, 204, 142), '#43283c', 1.8)}
      <defs><radialGradient id="asIn" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#ffe6a0"/><stop offset=".6" stop-color="#e08a50"/><stop offset="1" stop-color="#6c3040"/></radialGradient></defs>
      <path d="${box(-58, -124, 98, 82)}" fill="url(#asIn)" stroke="${EDGE}" stroke-width="1.6"/>
      ${beam(-58, -88, 98, 4, WOOD, 1.1)}${[-48, -34, -21, -8, 6, 20, 32].map((x, i) => slab(`M${x - 4},-88 C${x - 7},-94 ${x - 6},-100 ${x - 2.4},-102 L${x - 2.4},-105 L${x + 2.4},-105 L${x + 2.4},-102 C${x + 6},-100 ${x + 7},-94 ${x + 4},-88Z`, ['#a8bcd8', '#e6ecf8', '#7c94c0'][i % 3], 1.1) + `<circle cx="${x}" cy="-104.6" r="2.6" fill="#c8524a" stroke="${EDGE}" stroke-width=".9"/>`).join('')}
      ${boards(-110, -132, 48, 138, WOOD, 7, 12)}${boards(44, -132, 46, 138, WOOD, 15, 12)}
      ${beam(-66, -46, 114, 9, WOOD)}${boards(-60, -37, 102, 43, WOOD, 21, 15)}
      ${slab('M-42,-46 l3,-10 h13 l3,10Z', '#e6ecf8', 1.2)}${ink('M-36,-57 q-3,-6 0,-10 q3,-5 0,-10 M-29,-57 q3,-6 0,-9', '#ffffff', 1.6, 0.5)}${slab('M6,-46 c-7,-4 -7,-15 0,-18 h12 c7,3 7,14 0,18Z', '#7c94c0', 1.3)}
      ${beam(96, -276, 6, 282, WOOD)}${ink('M99,-268 L160,-276', EDGE, 6)}${ink('M99,-268 L160,-276', WOOD[0], 3)}
      ${slab('M112,-268 L156,-273 L154,-176 C146,-168 140,-180 132,-172 C126,-166 118,-176 112,-170Z', 'asFlag', 1.7)}${wash('M112,-268 L122,-269 C126,-236 118,-204 122,-172 L112,-170Z', '#5c3040', 0.36)}
      ${ink('M120,-242 l5,4 M118,-229 l5,4 M118,-207 q4,-3 7,-10 M129,-245 L149,-247 M133,-236 L132,-206 M133,-236 L147,-237 L147,-207 M132,-206 L147,-207 M137,-245 L137,-226 Q136,-220 133,-218 M142,-246 L142,-222 L146,-222 M133,-213 L147,-214', '#5c2030', 2.6, 0.95)}
      ${paperLamp(-122, -124, 21, 27)}${paperLamp(70, -124, 21, 27)}
      ${damp(-114, 60, 16, 5)}${damp(20, 74, 18, 11)}${mound(104, 24, 8)}`,
  },
  /** 渡口的牌坊，两根大柱压着鼓石 */
  ferryGate: {
    box: [-190, -322, 380, 330],
    body: `<defs>${mossDef}${hueDown('fgStone', stone)}${gradient('fgPlaque', [[0, '#6f4a4c'], [1, '#35203a']])}</defs>
      ${[-112, 112].map((x) => pillar(x, -232, 9, 234, RED)).join('')}
      ${beam(-148, -238, 296, 15, WOOD)}${beam(-136, -186, 272, 11, WOOD)}
      ${boards(-103, -223, 206, 37, WOOD, 6, 17)}${[-78, 78].map((x) => slab(box(x - 19, -219, 38, 29), '#4a2c44', 1.3) + ink(`M${x - 13},-205 c4,-9 10,-9 12,-2 c1,5 -5,6 -5,1 M${x + 13},-205 c-4,-9 -10,-9 -12,-2 M${x - 14},-197 h28`, '#e8b860', 1.7, 0.85)).join('')}
      ${[-94, -56, 0, 56, 94].map((x) => slab(`M${x - 13},-238 L${x - 9},-248 L${x + 9},-248 L${x + 13},-238Z M${x - 17},-248 L${x - 13},-257 L${x + 13},-257 L${x + 17},-248Z`, WOOD[1], 1.2) + ink(`M${x - 12},-255.6 h24 M${x - 8},-246.6 h16`, WOOD[0], 1.2, 0.8)).join('')}
      ${tiled('fgWing', { x: 0, y: -254, top: 112, foot: 178, high: 32, lift: 16, seed: 3, bare: true })}
      ${slab(box(-62, -290, 124, 12), WOOD[1], 1.4)}${tiled('fgTop', { x: 0, y: -284, top: 46, foot: 88, high: 28, lift: 11, seed: 12 })}
      ${slab('M-46,-236 L46,-236 L42,-176 L-42,-176Z', 'fgPlaque', 2.2)}<path d="M-39,-230 L39,-230 L36,-182 L-36,-182Z" fill="none" stroke="#e8b860" stroke-width="1.8"/>
      ${ink('M-20,-222 v13 M-28,-216 h16 M-26,-208 h12 v11 h-12Z M7,-221 l4,3 M5,-212 l4,3 M5,-196 l5,-8 M22,-224 v4 M14,-219 h18 M15,-219 v9 q0,9 -4,14 M19,-214 h11 M22,-217 v8 h6 v-8 M18,-205 h11 q-3,7 -12,9 M20,-203 q4,6 11,7', '#ffe2a0', 2.1)}
      ${[-72, 72].map((x) => `${ink(`M${x},-175 v12`, EDGE, 2)}${slab(box(x - 9, -163, 18, 34), 'lamp', 1.6)}<ellipse cx="${x}" cy="-144" rx="6" ry="12" fill="#fff6d0"/>${ink(`M${x - 5},-163 v34 M${x + 5},-163 v34`, '#a8342c', 1, 0.6)}${slab(box(x - 7, -167, 14, 5), '#4a2c3a', 1.1)}${slab(box(x - 7, -130, 14, 5), '#4a2c3a', 1.1)}${ink(`M${x},-125 v13 M${x - 3},-125 v9 M${x + 3},-125 v9`, '#e8604a', 1.6)}`).join('')}
      ${[-112, 112].map((x) => `${slab(`M${x - 24},6 L${x - 21},-14 L${x + 21},-14 L${x + 24},6Z`, 'fgStone', 1.7)}<ellipse cx="${x}" cy="-32" rx="19" ry="21" fill="url(#fgStone)" stroke="${EDGE}" stroke-width="1.7"/><ellipse cx="${x}" cy="-32" rx="12.5" ry="14.5" fill="none" stroke="${stone[2]}" stroke-width="1.6"/>${ink(`M${x - 6},-30 c0,-9 11,-9 11,-1 c0,6 -8,6 -7,0`, stone[2], 1.8)}${ink(`M${x + 6},-50 a19,21 0 0 1 11,24`, MOON, 2, 0.8)}`).join('')}
      ${ink('M-106,-120 C-60,-104 -20,-100 0,-104 S70,-112 106,-122', '#d8b088', 2, 0.65)}${[-84, -58, -30, 30, 58, 84].map((x, i) => wash(`M${x - 5},${-111 + Math.abs(i - 2.5) * -1.4} l10,-1 l-1,${14 + (i % 2) * 5} l-4,-4 l-4,5Z`, ['#e8604a', '#ffd890'][i % 2], 0.85)).join('')}
      ${mound(-146, 20, 8)}${mound(142, 24, 10)}`,
  },
  /** 雨里的垂柳 */
  willowRain: {
    box: [-152, -336, 312, 344],
    body: (() => {
      const bark: Hue = ['#a8a8b4', '#5f5c7c', '#2c2a4c']
      const { back, front } = willowStrands()
      return `<defs>${mossDef}</defs>${back}
        ${limb([[-4, 6, 17], [2, -60, 12], [-6, -130, 10], [6, -200, 8], [2, -262, 4]], bark)}${limb([[-4, -132, 7], [-44, -190, 5.4], [-84, -230, 3]], bark, 1.5)}${limb([[4, -176, 6], [48, -224, 5], [92, -246, 2.6]], bark, 1.5)}${limb([[4, -226, 4], [-22, -272, 2.6]], bark, 1.3)}
        ${slab('M-2,-84 C-10,-92 -8,-108 0,-110 C8,-106 8,-92 -2,-84Z', '#231c3c', 1.4)}
        ${front}${mound(-10, 38, 13)}`
    })(),
  },
  /** 路边的灯杆，顶上盖着小瓦檐 */
  lanternPole: {
    box: [-46, -216, 92, 224],
    body: `<defs>${mossDef}${hueDown('lpStone', stone)}</defs>
      ${beam(-4, -176, 8, 180, WOOD)}${beam(-24, -168, 48, 5, WOOD, 1.3)}${ink('M-4,-146 L-18,-164 M4,-146 L18,-164', EDGE, 5)}${ink('M-4,-146 L-18,-164 M4,-146 L18,-164', WOOD[1], 2.6)}
      ${tiled('lpRoof', { x: 0, y: -176, top: 11, foot: 37, high: 20, lift: 7, seed: 2 })}
      ${paperLamp(0, -158, 24, 32, ink('M-4,-146 c0,-6 8,-6 8,0 c0,5 -6,5 -5,1 M-6,-136 h12', '#a85a3c', 1.5, 0.75))}
      ${slab('M-15,6 L-12,-10 L12,-10 L15,6Z', 'lpStone', 1.5)}${ink('M-10,-8.4 h20', stone[0], 1.4, 0.8)}
      ${ink('M-5,-66 q6,4 11,0 M-5,-60 q6,4 11,0 M5,-63 q9,8 4,18', '#e0c49a', 2.2)}${mound(12, 13, 5)}`,
  },
  /** 卖伞的摊子：桶里插着收好的，架上撑着两把 */
  umbrellaStall: {
    box: [-92, -166, 190, 174],
    body: `<defs>${hueDown('usTub', WOOD)}</defs>
      ${beam(-62, -132, 6, 138, WOOD, 1.4)}${beam(58, -132, 6, 138, WOOD, 1.4)}${beam(-74, -136, 150, 6, WOOD, 1.4)}
      ${parasol(-30, -88, 46, -16, oil)}${parasol(38, -96, 38, 14, ochre)}
      ${furled(-14, -20, 74, -13, ochre)}${furled(-3, -20, 82, -3, oil)}${furled(9, -20, 72, 8, ['#c8d8f0', '#6c84b4', '#33426c'])}${furled(20, -20, 78, 17, oil)}
      ${slab('M-28,6 L-32,-32 L36,-32 L32,6Z', 'usTub', 1.7)}${ink('M-30,-24 h64 M-28,-4 h60', '#2c1c30', 3.4)}${ink('M-30,-25 h64 M-28,-5 h60', '#c8a078', 1.2, 0.7)}${ink('M-14,-30 L-13,4 M2,-30 L2,4 M18,-30 L17,4', WOOD[2], 1.3, 0.8)}
      ${slab('M52,6 L55,-24 L88,-24 L92,6Z', reedMat[1], 1.5)}${ink('M54,-16 h36 M53,-8 h38 M60,-24 l-3,30 M69,-24 l-1,30 M78,-24 l2,30', reedMat[2], 1.3, 0.75)}${ink('M55,-23 h33', reedMat[0], 2, 0.8)}`,
  },
  /** 码头边堆着的竹篓、木桶和船桨 */
  wharfGoods: {
    box: [-92, -132, 184, 140],
    body: `<defs>${mossDef}${gradient('wgCask', [[0, WOOD[2]], [0.45, WOOD[1]], [0.86, WOOD[0]], [1, WOOD[1]]], across)}${hueDown('wgMat', reedMat)}</defs>
      ${ink('M54,4 L30,-122', EDGE, 7)}${ink('M54,4 L30,-122', WOOD[0], 4)}${slab('M33,-108 C22,-112 20,-128 27,-132 C36,-132 41,-118 39,-108Z', WOOD[1], 1.4)}
      ${slab('M-78,6 C-88,-16 -86,-38 -76,-50 L-34,-50 C-24,-38 -22,-16 -32,6Z', 'wgCask', 1.7)}${ink('M-84,-34 C-70,-28 -40,-28 -26,-34 M-84,-10 C-70,-4 -40,-4 -26,-10', '#231a34', 4.4)}${ink('M-84,-35.4 C-70,-29.4 -40,-29.4 -26,-35.4 M-84,-11.4 C-70,-5.4 -40,-5.4 -26,-11.4', '#a8b4cc', 1.3, 0.8)}${ink('M-68,-49 C-72,-30 -72,-12 -66,5 M-55,-49 V5 M-42,-49 C-38,-30 -38,-12 -44,5', WOOD[2], 1.3, 0.7)}<ellipse cx="-55" cy="-50" rx="21" ry="4.6" fill="#4a6a90" stroke="${EDGE}" stroke-width="1.5"/>${ink('M-66,-51 h14', '#cfe4f4', 1.4, 0.8)}
      ${slab('M-22,6 C-32,-14 -28,-42 -12,-50 L30,-50 C46,-42 50,-14 40,6Z', 'wgMat', 1.7)}${Array.from({ length: 6 }, (_, i) => ink(`M${q(-27 + Math.abs(i - 3) * 2, -42 + i * 8.4)}Q9,${r1(-36 + i * 8.4)} ${q(45 - Math.abs(i - 3) * 2, -42 + i * 8.4)}`, reedMat[2], 1.3, 0.72)).join('')}${Array.from({ length: 9 }, (_, i) => ink(`M${q(-10 + i * 4.8, -49)}Q${q(-26 + i * 8.8, -22)} ${q(-18 + i * 6.8, 5)}`, i > 5 ? reedMat[0] : reedMat[2], 1.2, 0.6)).join('')}
      ${slab('M-14,-50 C-14,-58 32,-58 32,-50 C32,-44 -14,-44 -14,-50Z', '#4c3448', 1.4)}${[[-4, -54, -20], [10, -56, 8], [22, -53, 26]].map(([x, y, turn]) => `<g transform="translate(${x} ${y}) rotate(${turn})">${slab('M-11,0 C-6,-7 6,-7 11,-1 L17,-6 L16,6 L11,1 C6,6 -6,6 -11,0Z', '#b8cce4', 1.2)}<circle cx="-6" cy="-1" r="1.2" fill="${EDGE}"/></g>`).join('')}
      ${[0, 1, 2].map((i) => `<ellipse cx="68" cy="${1 - i * 5}" rx="${20 - i}" ry="6" fill="${i % 2 ? '#b89878' : '#d8bc98'}" stroke="${EDGE}" stroke-width="1.4"/>`).join('')}<ellipse cx="68" cy="-10" rx="9" ry="2.6" fill="#3c2a3c"/>${mound(-86, 10, 5)}`,
  },
}

/** 雨巷的布景都用同一个精度 */
export const alley: Record<string, Part> = Object.fromEntries(Object.entries(parts).map(([key, part]) => [key, { ...part, detail: DETAIL }]))
