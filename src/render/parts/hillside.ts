import { cane, leaf, marble, NOON, plaster, pole, posies, RIM, rope, scarlet, sheet, skirt, sl, stick, straw, thatch, toyKite, wood } from './daylight'
import type { Part } from './pen'
import { box, canopy, DETAIL, hueAcross, hueDown, ink, poly, q, r1, roll, span, wash, type Pt } from './scenic'

const paper = { cream: ['#fffef6', '#fbf0d2', '#d8c598'], rose: ['#ffeef0', '#f8b9c0', '#d07e90'], mint: ['#f0fff0', '#b6e6c0', '#74b48e'], azure: ['#f0fbff', '#aadcf4', '#669fc8'], amber: ['#fffbe0', '#f8d682', '#c99a44'] } as const
type Tone = keyof typeof paper
const hue = (k: Tone) => [...paper[k]] as [string, string, string]

/** 大风车的一片叶子：竹骨绷着布，一片奶白一片朱红 */
function sail(i: number, count: number): string {
  const a = (i / count) * Math.PI * 2
  const at = (r: number, side: number): Pt => [Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side]
  const [lit, mid, dark] = i % 2 ? scarlet : plaster
  return sl(poly([at(15, -2), at(68, -4), at(73, 18), at(20, 9)]), mid, 1.3) + wash(poly([at(15, -2), at(68, -4), at(69.4, 3), at(16, 1.4)]), lit, 0.95) + wash(poly([at(19, 6), at(72, 12.6), at(73, 18), at(20, 9)]), dark, 0.34)
    + ink(`M${q(...at(8, 0))}L${q(...at(76, -1))}`, '#8a6246', 3) + ink(`M${q(...at(33, -3))}L${q(...at(36, 12))}M${q(...at(51, -3.4))}L${q(...at(54, 15))}`, '#a9764c', 1.3, 0.8)
}

const pinBlade = (i: number, color: string, fold: string) => {
  const a = (i / 4) * Math.PI * 2
  const at = (r: number, t: number) => q(Math.cos(a + t) * r, Math.sin(a + t) * r)
  return sl(`M0,0L${at(14, 0)}Q${at(15, 0.5)} ${at(10, 0.78)}Z`, color, 0.9) + `<path d="M0,0L${at(14, 0)}L${at(7.4, 0.3)}Z" fill="${fold}"/>`
}

/** 路牌：一根粗桩，一块指向右边的木板，桩脚堆着石头 */
const signpost = (id: string, x: number, extra: string) => `<defs>${hueDown(`${id}Board`, wood)}</defs>
  ${pole(x, -112, 5, 6.4, wood)}${ink(`M${x - 6},-30 q6,3 12,0 M${x - 6},-24 q6,3 12,0`, '#fff0c8', 2)}
  ${sl('M-44,-106 L34,-110 L52,-91 L35,-72 L-43,-75 L-38,-90Z', `${id}Board`, 1.7)}
  ${wash('M-42,-104 L33,-108 L36,-104 L-40,-100Z', NOON, 0.8)}${ink('M-34,-96 L32,-99 M-36,-84 L36,-85 M-10,-107 q4,9 0,16', '#8a5c40', 1.1, 0.6)}${extra}
  ${sl('M-20,6 C-22,-8 -10,-14 -2,-9 C4,-17 18,-13 20,-3 C24,-2 24,4 23,6Z', '#c9cac0', 1.3)}${ink('M-1,-9 C5,-15 16,-12 18,-3', NOON, 1.6, 0.9)}${skirt(-34, 34, x + 60)}`

/** 放鸢坡的布景 */
export const hillside: Record<string, Part> = {
  /** 大风车的架子，轮子另外摆，才转得起来 */
  windTower: {
    box: [-74, -214, 148, 222], detail: DETAIL,
    body: `${stick([[-46, 5, 5], [-26, -90, 4.4], [-6, -190, 3.6]], wood)}${stick([[46, 5, 5], [26, -90, 4.4], [6, -190, 3.6]], wood)}
      ${stick([[-40, -34, 3], [40, -34, 3]], wood)}${stick([[-29, -84, 3], [29, -84, 3]], wood)}${stick([[-40, -36, 2.4], [28, -82, 2.4]], wood)}${stick([[-20, -124, 2.6], [20, -124, 2.6]], wood)}
      ${stick([[28, -86, 2.4], [-18, -124, 2.4]], wood)}${ink('M-44,-33 q4,4 8,0 M36,-33 q4,4 8,0 M-33,-83 q4,4 8,0 M25,-83 q4,4 8,0', '#fff0c8', 3)}
      ${sl('M-22,-196 L0,-212 L24,-196 L20,-190 L-18,-190Z', '#c98f62')}${wash('M0,-212 L24,-196 L14,-195 L-2,-207Z', NOON, 0.7)}
      ${rope(-40, -40, -62, 4, 6)}${sl('M-72,5 L-68,-20 C-60,-26 -50,-24 -46,-18 L-44,5Z', '#d9ad66')}${ink('M-69,-12 q12,5 23,1 M-70,-3 q12,5 25,1', '#94683c', 1.3)}
      ${skirt(-70, 66, 3)}`,
  },
  windWheel: {
    box: [-80, -80, 160, 160], detail: DETAIL,
    body: `${Array.from({ length: 8 }, (_, i) => sail(i, 8)).join('')}<circle r="10" fill="#b97f54" stroke="${RIM}" stroke-width="1.6"/><circle cx="2" cy="-2" r="5" fill="#f4cf9c"/>`,
  },
  /** 茅草棚：卖纸鸢的小摊，檐下挂着方鸢和八角鸢 */
  kiteStall: {
    box: [-140, -196, 280, 204], detail: DETAIL,
    body: `<defs>${hueDown('stallBoard', wood)}${hueAcross('stallBack', ['#f8e6c0', '#e2c494', '#b08c62'])}</defs>
      ${sl(box(-98, -112, 196, 116), 'stallBack', 1.3)}${ink(Array.from({ length: 12 }, (_, i) => `M${-90 + i * 16},-110 V2`).join(''), '#a07a50', 1.2, 0.55)}
      ${wash(box(-98, -112, 196, 24), '#5f4a48', 0.34)}
      ${toyKite(-62, -70, 22, 8, hue('cream'), '#f4a08c')}${toyKite(-8, -76, 21, 4, hue('azure'), '#fff4d0')}${toyKite(50, -68, 24, 8, hue('amber'), '#8cc7a4')}
      ${pole(-108, -122, 5, 5, wood)}${pole(108, -122, 5, 5, wood)}
      ${thatch('stallRoof', [-138, 138, -104], [-78, 78, -178], 5, 4)}
      ${sl('M-114,-40 L112,-40 L118,-32 L-120,-32Z', '#f0c896')}${sl(box(-112, -32, 224, 34), 'stallBoard')}${ink('M-112,-20 H112 M-112,-8 H112 M-56,-32 V2 M0,-32 V2 M56,-32 V2', '#8a5c40', 1.1, 0.6)}
      ${[[-92, 'rose'], [-76, 'cream'], [-60, 'mint']].map(([x, k]) => sl(`M${x},-40 v-9 a7,3 0 0 1 14,0 v9Z`, hue(k as Tone)[1], 1.1) + `<ellipse cx="${Number(x) + 7}" cy="-49" rx="7" ry="3" fill="${hue(k as Tone)[0]}" stroke="${RIM}" stroke-width=".9"/>`).join('')}
      ${sl('M20,-40 C18,-54 44,-54 42,-40Z', '#d86a50', 1.2)}${ink('M24,-46 q7,-6 14,0', '#ffd8b4', 1.8)}${sl('M64,-41 L74,-62 L92,-60 L88,-41Z', '#fbf0d2', 1.2)}${ink('M72,-54 L88,-52 M70,-48 L88,-46', '#a08a64', 1.1)}
      ${skirt(-128, -96, 8)}${skirt(92, 130, 19)}`,
  },
  /** 晾纸的架子：竹竿上搭着一张张染好的皮纸 */
  paperRack: {
    box: [-98, -136, 196, 144], detail: DETAIL,
    body: `${pole(-84, -128, 5, 4, cane, 4)}${pole(84, -128, 5, 4, cane, 4)}
      ${stick([[-94, -112, 2.6], [94, -114, 2.6]], cane)}${stick([[-94, -62, 2.4], [94, -63, 2.4]], cane)}
      ${sheet(-74, -112, 30, 44, hue('rose'), 'rackA', 3)}${sheet(-38, -112, 32, 47, hue('cream'), 'rackB', 7)}${sheet(0, -113, 30, 43, hue('azure'), 'rackC', 11)}${sheet(36, -113, 33, 46, hue('amber'), 'rackD', 5)}
      ${sheet(-66, -62, 34, 46, hue('mint'), 'rackE', 13)}${sheet(-24, -62, 31, 49, hue('rose'), 'rackF', 17)}${sheet(14, -63, 34, 44, hue('cream'), 'rackG', 19)}${sheet(54, -63, 24, 40, hue('azure'), 'rackH', 23)}
      ${ink('M-88,-111 l8,-4 M80,-113 l8,-4 M-88,-61 l8,-4 M80,-62 l8,-4', '#fff0c8', 3)}${skirt(-96, -66, 31)}${skirt(66, 98, 37)}`,
  },
  /** 坡上的大树，枝杈里卡着一只方鸢 */
  kiteTree: {
    box: [-128, -272, 256, 280], detail: DETAIL,
    body: `${stick([[-2, 6, 17], [4, -50, 12], [-4, -112, 9], [-20, -168, 5]], ['#d9b188', '#a07658', '#6b4c46'])}${stick([[2, -74, 7], [34, -116, 5], [62, -150, 3]], ['#d9b188', '#a07658', '#6b4c46'])}
      ${canopy('kiteTreeCrown', [[-62, -150, 38], [56, -158, 40], [-26, -192, 44], [28, -206, 42], [-84, -176, 26], [88, -184, 28], [0, -160, 36], [-6, -232, 30]], leaf, 21, NOON, RIM)}
      <g transform="rotate(16 66 -132)">${toyKite(66, -132, 19, 4, hue('rose'), '#fff6de')}</g>${ink('M62,-112 q-8,14 2,24 t-3,22', '#e9674a', 2.4)}
      ${skirt(-34, 36, 41)}`,
  },
  /** 插满纸风车的草靶子。风车另外摆 */
  pinStake: {
    box: [-26, -146, 52, 154], detail: DETAIL,
    body: `<defs>${hueAcross('pinStraw', straw)}</defs>${pole(0, -84, 5, 3, wood)}
      ${sl('M-13,-138 C-10,-146 10,-146 13,-138 L15,-80 C10,-72 -10,-72 -15,-80Z', 'pinStraw')}${ink(Array.from({ length: 9 }, (_, i) => `M${-11 + i * 2.8},-138 l${r1(span(i, -1, 1))},58`).join(''), '#a9773c', 1, 0.5)}
      ${ink('M-14,-126 q14,5 28,0 M-14.6,-106 q14.6,5 29,0 M-15,-88 q15,5 30,0', '#e9674a', 2.6)}${skirt(-20, 22, 47)}`,
  },
  pinwheel: {
    box: [-17, -17, 34, 34],
    body: `${[['#ff8f78', '#ffd4c4'], ['#ffd76a', '#fff4c8'], ['#7cc8f0', '#d8f2ff'], ['#8ed08a', '#dcf6d0']].map(([a, b], i) => pinBlade(i, a, b)).join('')}<circle r="2.6" fill="#fff6de" stroke="${RIM}" stroke-width="1"/>`,
  },
  /** 青石栏：三根望柱夹两块栏板 */
  meadowRail: {
    box: [-96, -56, 192, 62], detail: DETAIL,
    body: `<defs>${hueAcross('railPost', marble)}${hueDown('railSlab', marble)}</defs>
      ${[-40, 40].map((x) => `${sl(box(x - 34, -34, 68, 38), 'railSlab')}${ink(`M${x - 28},-28 h56 v24 h-56Z`, '#8f999e', 1.2, 0.8)}${ink(`M${x - 14},-14 c-6,-8 4,-12 7,-6 c2,-8 14,-7 13,0 c7,-1 8,8 1,8 h-19`, '#8f999e', 1.4)}${sl(box(x - 38, -41, 76, 7), '#e4e2d6', 1.2)}`).join('')}
      ${[-80, 0, 80].map((x) => `${sl(box(x - 7, -46, 14, 51), 'railPost')}${sl(`M${x - 8},-46 C${x - 10},-56 ${x + 10},-56 ${x + 8},-46Z`, '#f4f1e4', 1.2)}`).join('')}${skirt(-94, 94, 53, leaf, 8)}`,
  },
  /** 一垛干草 */
  hayRick: {
    box: [-58, -92, 116, 98], detail: DETAIL,
    body: `<defs>${hueAcross('rickHay', straw)}</defs>${pole(2, -90, -60, 2.4, wood)}
      ${sl('M-50,5 C-56,-26 -34,-64 -4,-80 C4,-84 12,-80 16,-74 C40,-56 54,-22 50,5Z', 'rickHay')}
      ${ink(Array.from({ length: 30 }, (_, i) => { const u = i / 29 - 0.5; const t = roll(i * 7); return `M${q(u * 26 + 4, -72 + Math.abs(u) * 26 + t * 18)}L${q(u * 74 + 2, -36 + t * 34)}` }).join(''), '#a9773c', 1.2, 0.5)}
      ${ink(Array.from({ length: 12 }, (_, i) => `M${q(8 + i * 2.6, -68 + i * 4)}l${r1(5 + i * 0.4)},20`).join(''), '#fff8d0', 1.3, 0.85)}${skirt(-54, 54, 59)}`,
  },
  /** 一蓬狗尾草，风一吹整蓬往一边倒 */
  foxtail: {
    box: [-38, -82, 90, 88], detail: DETAIL,
    body: `${Array.from({ length: 9 }, (_, i) => {
      const [x, tall, bend] = [(i - 4) * 4.4, span(i * 3 + 2, 34, 60), (i - 4) * 2.6 + span(i, 1, 9)]
      return ink(`M${q(x, 5)}Q${q(x + bend * 0.2, -tall * 0.6)} ${q(x + bend, -tall)}`, i % 2 ? '#5fa55a' : '#8cc866', 1.7)
        + `<ellipse cx="${r1(x + bend + 1.6)}" cy="${r1(-tall - 5)}" rx="3.4" ry="9.4" transform="rotate(${r1(12 + bend)} ${r1(x + bend)} ${r1(-tall - 4)})" fill="${i % 3 ? '#f0dc94' : '#dcc070'}" stroke="#a78c4a" stroke-width=".8"/>`
    }).join('')}${skirt(-26, 28, 61, leaf, 24)}`,
  },
  meadowFlowers: {
    box: [-44, -36, 88, 42], detail: DETAIL,
    body: `${skirt(-40, 42, 67, leaf, 15)}${posies([[-30, -20, 6], [-8, -26, 7], [18, -19, 6]], '#fffdf6', '#f7bd3e')}${posies([[-18, -13, 5], [32, -23, 6.4]], '#ffb3c0', '#fff0b0')}${posies([[6, -12, 5], [40, -12, 4.6]], '#a9c8ff', '#fff6c8')}`,
  },
  /** 岔路口的两块路牌：下路挂着一把竹篾，上路系着五色布条 */
  signLow: {
    box: [-54, -138, 112, 146],
    body: signpost('signLow', -14, `${ink('M-26,-90 C-14,-98 -4,-84 8,-91 S24,-93 28,-90', '#4d8f52', 3)}${[[-20, -96, -30], [-6, -84, 24], [8, -95, -24], [20, -86, 28]].map(([x, y, a]) => `<path d="M0,0 C4,-5 13,-5 17,-1 C12,4 4,4 0,0Z" transform="translate(${x} ${y}) rotate(${a})" fill="#7ec25a" stroke="#3f7f4c" stroke-width=".8"/>`).join('')}
      ${[-6, -2, 2, 6].map((k) => ink(`M${-14 + k},-112 L${-14 + k * 2.6},-136`, k % 4 ? '#d9b166' : '#f4dc9a', 2.6)).join('')}${ink('M-21,-118 q7,3 14,0', '#e9674a', 2.6)}`),
  },
  signHigh: {
    box: [-54, -138, 112, 146],
    body: signpost('signHigh', -14, `${ink('M-26,-84 c-8,-8 4,-15 9,-8 c2,-9 16,-8 15,1 c9,-3 13,8 4,10 h-26', '#fffdf4', 3)}${ink('M12,-80 L20,-98 L27,-86 L33,-94 L38,-81', '#4f7f9c', 2.4)}
      ${sl('M-19,-114 C-19,-122 -9,-122 -9,-114Z', '#f0c896', 1.2)}`),
  },
  /** 远处放着的方鸢和八角鸢，颜色洗得很淡 */
  farKiteSquare: { box: [-26, -28, 52, 56], detail: 2.4, body: toyKite(0, 0, 22, 4, ['#fffdf6', '#ffd2b4', '#e6a488'], '#fff2d4') },
  farKiteOct: { box: [-26, -26, 52, 52], detail: 2.4, body: toyKite(0, 0, 22, 8, ['#ffffff', '#c4e4f8', '#8fbede'], '#fff0c0') },
}
