import { boulder, leaf, marble, NOON, pole, posies, RIM, scarlet, skirt, sl, slate, stick, wood } from './daylight'
import type { Part } from './pen'
import { box, canopy, DETAIL, hueAcross, hueDown, ink, q, r1, roll, span, wash, type Hue, type Pt } from './scenic'

/** 悬索栈道和追风脊的布景：崖松、石龛、铁索桩、经幡竿、吹歪的松、断旗杆 */

const pineHue: Hue = ['#b6e08a', '#5fae74', '#2f7468']
const bark: Hue = ['#dcae84', '#a1745a', '#6a4a4c']

/** 一层松针：平平的一片云，底下暗、上沿亮 */
const tuftOf = (x: number, y: number, w: number, h: number, seed: number) => {
  const lobes = Math.max(4, Math.round(w / 13))
  const top: Pt[] = Array.from({ length: lobes + 1 }, (_, i) => [x - w / 2 + (w * i) / lobes, y - h * Math.sin((i / lobes) * Math.PI) ** 0.6 * span(seed + i, 0.8, 1.15)])
  let d = `M${q(x - w / 2, y + 2)}`
  for (let i = 0; i < lobes; i++) d += `Q${q((top[i][0] + top[i + 1][0]) / 2, Math.min(top[i][1], top[i + 1][1]) - 7)} ${q(...top[i + 1])}`
  return sl(`${d}Q${q(x + w * 0.2, y + 8)} ${q(x, y + 5)}T${q(x - w / 2, y + 2)}Z`, pineHue[1], 1.3) + wash(`M${q(x - w / 2, y + 2)}Q${q(x, y - h * 0.2)} ${q(x + w / 2, y)}Q${q(x + w * 0.2, y + 8)} ${q(x, y + 5)}T${q(x - w / 2, y + 2)}Z`, pineHue[2], 0.66)
    + ink(Array.from({ length: Math.round(w / 7) }, (_, i) => { const u = (i + roll(seed + i)) / Math.round(w / 7); return `M${q(x - w / 2 + w * u, y - h * 0.3 - roll(seed + i * 3) * h * 0.4)}l${r1(span(seed + i * 5, -4, 4))},-6` }).join(''), pineHue[0], 1.7, 0.9)
}

export const cliffside: Record<string, Part> = {
  /** 从崖边斜伸出来的松 */
  cliffPine: {
    box: [-116, -218, 240, 226], detail: DETAIL,
    body: `${stick([[-44, 6, 13], [-30, -46, 10], [4, -92, 8], [18, -142, 6], [6, -188, 3]], bark)}${stick([[-6, -78, 6], [42, -96, 4.4], [86, -98, 2.6]], bark)}${stick([[10, -120, 5], [-34, -146, 3.4], [-62, -146, 2.2]], bark)}
      ${tuftOf(72, -98, 92, 24, 3)}${tuftOf(-62, -146, 82, 22, 9)}${tuftOf(40, -148, 84, 24, 15)}${tuftOf(4, -184, 92, 27, 21)}${skirt(-72, -14, 27, leaf, 11)}`,
  },
  /** 凿在崖上的小石龛，供着一盏长明灯 */
  cliffShrine: {
    box: [-58, -134, 116, 142], detail: DETAIL,
    body: `<defs>${hueAcross('shrineStone', marble)}${hueDown('shrineRoof', slate)}</defs>
      ${sl('M-46,5 L-42,-14 L42,-14 L46,5Z', 'shrineStone')}${sl(box(-34, -84, 68, 70), 'shrineStone')}${sl('M-20,-14 V-52 C-20,-72 20,-72 20,-52 V-14Z', '#8b97a4', 1.4)}${wash('M-14,-14 V-46 C-14,-62 14,-62 14,-46 V-14Z', '#ffe6a4', 0.75)}
      ${sl('M-8,-14 L-6,-28 L6,-28 L8,-14Z', '#e9a05c', 1.1)}${wash('M0,-46 C7,-38 5,-29 0,-29 C-5,-29 -7,-38 0,-46Z', '#fff6c0', 1)}
      ${sl('M-54,-84 C-40,-88 -30,-98 -20,-112 L20,-112 C30,-98 40,-88 54,-84 L48,-78 L-48,-78Z', 'shrineRoof')}${ink('M-34,-84 L-14,-110 M-12,-83 L-5,-111 M12,-83 L5,-111 M34,-84 L14,-110', '#4b6a84', 1.4, 0.7)}${sl('M-24,-112 C-14,-122 14,-122 24,-112Z', '#dbe8ee', 1.2)}${ink('M22,-108 C30,-96 40,-88 50,-84', NOON, 2, 0.95)}
      ${skirt(-54, 54, 33, leaf, 9)}`,
  },
  /** 拴铁索的石桩 */
  chainPost: {
    box: [-24, -96, 48, 102], detail: DETAIL,
    body: `<defs>${hueAcross('chainStone', marble)}</defs>${sl('M-13,5 L-10,-72 L10,-72 L13,5Z', 'chainStone')}${sl('M-13,-72 C-15,-90 15,-90 13,-72Z', '#f4f1e4')}
      ${[-52, -40].map((y) => `<ellipse cx="0" cy="${y}" rx="12.6" ry="4" fill="none" stroke="#4a5c74" stroke-width="4"/><ellipse cx="0" cy="${y - 0.8}" rx="12.6" ry="4" fill="none" stroke="#c8d4e0" stroke-width="1.4"/>`).join('')}${ink('M7,-70 L10,0', NOON, 1.8, 0.8)}${skirt(-18, 18, 39, leaf, 7)}`,
  },
  /** 挂五色布幡的高竿。布另外画，才能跟着风飘 */
  bannerPole: {
    box: [-20, -262, 40, 270], detail: DETAIL,
    body: `${pole(0, -252, 5, 4.4, wood)}${sl('M-9,-252 C-9,-262 9,-262 9,-252 L5,-246 L-5,-246Z', '#f8d682', 1.2)}${sl('M-15,6 L-11,-16 L11,-16 L15,6Z', '#d3d3c8')}${ink('M-5,-60 h10 M-5,-66 h10', '#e9674a', 3)}`,
  },
  /** 崖上的木亭，歇脚用 */
  cliffPavilion: {
    box: [-112, -216, 224, 224], detail: DETAIL,
    body: `<defs>${hueDown('paviRoof', slate)}${hueDown('paviBase', marble)}</defs>
      ${sl(box(-88, -12, 176, 17), 'paviBase')}${ink('M-88,-6 H88', '#979fa6', 1)}
      ${pole(-70, -122, -12, 5, scarlet)}${pole(70, -122, -12, 5, scarlet)}${pole(-26, -120, -12, 4, scarlet)}${pole(26, -120, -12, 4, scarlet)}
      ${sl(box(-72, -40, 144, 6), '#f0b48c', 1.1)}${ink(Array.from({ length: 14 }, (_, i) => `M${-66 + i * 10},-34 V-13`).join(''), '#b03e34', 2.6)}${sl(box(-78, -128, 156, 12), '#8cc7a4', 1.2)}${ink('M-72,-122 h144', '#fff0c0', 1.6)}
      ${sl('M-110,-124 C-84,-128 -62,-142 -44,-172 L44,-172 C62,-142 84,-128 110,-124 C104,-116 96,-116 88,-118 L-88,-118 C-96,-116 -104,-116 -110,-124Z', 'paviRoof', 1.6)}${ink(Array.from({ length: 11 }, (_, i) => { const u = i / 10 - 0.5; return `M${q(u * 176, -120)}Q${q(u * 124, -140)} ${q(u * 78, -171)}` }).join(''), '#4b6a84', 1.5, 0.7)}
      ${ink('M46,-170 C64,-141 86,-127 108,-123', NOON, 2.4, 0.95)}${sl('M-50,-172 C-30,-180 30,-180 50,-172 L46,-166 L-46,-166Z', '#dbe8ee', 1.2)}${sl('M-10,-177 C-14,-190 -5,-192 0,-206 C5,-192 14,-190 10,-177Z', '#f8d682', 1.3)}`,
  },
  /** 崖边开的一丛野杜鹃 */
  azalea: {
    box: [-60, -66, 120, 72], detail: DETAIL,
    body: `${canopy('azaleaBush', [[-26, -22, 20], [4, -32, 24], [32, -20, 19]], leaf, 43, NOON, RIM)}${posies([[-32, -30, 7], [-14, -40, 6.4], [-20, -18, 6], [4, -50, 7], [10, -30, 6.6], [26, -36, 7], [36, -20, 6.4], [18, -14, 5.6]].map(([x, y, r]): [number, number, number] => [x, y, r]), '#ff9cb4', '#fff2c0')}${skirt(-50, 52, 47, leaf, 9)}`,
  },
  // ---- 追风脊 ----
  /** 被风刮得一边倒的松 */
  windPine: {
    box: [-74, -196, 220, 204], detail: DETAIL,
    body: `${stick([[-34, 6, 14], [-26, -44, 10], [0, -86, 8], [40, -122, 5], [84, -140, 2.6]], bark)}${stick([[-10, -70, 6], [34, -76, 4], [74, -86, 2]], bark)}${stick([[12, -98, 4], [22, -132, 3], [48, -158, 2]], bark)}
      <g transform="rotate(-9 60 -90)">${tuftOf(70, -80, 100, 20, 51)}</g><g transform="rotate(-13 70 -130)">${tuftOf(80, -128, 110, 22, 57)}</g><g transform="rotate(-10 50 -160)">${tuftOf(56, -152, 90, 22, 63)}</g>${tuftOf(20, -112, 62, 18, 69)}${skirt(-58, 0, 71, leaf, 10)}`,
  },
  /** 吹断的旗杆，剩半截旗 */
  brokenPole: {
    box: [-48, -186, 132, 194], detail: DETAIL,
    body: `<defs>${hueDown('tornFlag', scarlet)}</defs>${pole(0, -158, 5, 5.4, wood)}${sl('M-5,-158 L-3,-172 L0,-160 L3,-176 L5,-158Z', '#efc79a', 1.2)}
      ${sl('M4,-150 C24,-160 40,-142 62,-150 L56,-138 L70,-132 L54,-124 L64,-112 C44,-108 26,-116 4,-104Z', 'tornFlag')}${ink('M10,-140 C26,-148 38,-134 52,-140 M10,-118 C26,-126 40,-116 54,-120', '#fff0d0', 1.5, 0.8)}
      ${stick([[20, 5, 5], [48, -22, 4.4], [74, -40, 4]], wood)}${boulder('poleStone', -8, 32, 24)}${skirt(-40, 34, 73, leaf, 10)}`,
  },
  /** 山脊上露出来的岩头 */
  ridgeRock: {
    box: [-84, -98, 168, 104], detail: DETAIL,
    body: `<defs>${hueAcross('ridgeStone', ['#f8f2e0', '#c6c8c0', '#8294a0'])}</defs>
      ${sl('M-76,6 L-66,-30 L-46,-44 L-34,-78 L-8,-90 L10,-72 L30,-76 L48,-42 L66,-32 L78,6Z', 'ridgeStone')}${wash('M-76,6 L-66,-30 L-46,-44 L-34,-78 L-20,-46 L-34,-20 L-24,6Z', '#6f8796', 0.4)}${wash('M10,-72 L30,-76 L48,-42 L36,-20 L24,-40Z', NOON, 0.8)}
      ${ink('M-8,-88 L-2,-58 L-14,-34 L-6,-4 M30,-74 L22,-44 L34,-18 M50,-40 L46,-14', '#8294a0', 1.5, 0.9)}${sl('M-52,-42 C-44,-52 -34,-52 -28,-46 C-32,-38 -44,-34 -52,-42Z', '#8ccb62', 1.1)}${skirt(-80, 80, 79, leaf, 11)}`,
  },
  /** 玛尼一样垒起来的石头，顶上插一面小三角旗 */
  cairn: {
    box: [-40, -112, 84, 118], detail: DETAIL,
    body: `${boulder('cairnA', 0, 34, 24)}<g transform="translate(-2 -22)">${boulder('cairnB', 0, 25, 20)}</g><g transform="translate(3 -42)">${boulder('cairnC', 0, 17, 16)}</g><g transform="translate(0 -58)">${boulder('cairnD', 0, 10, 11)}</g>
      ${ink('M1,-68 L3,-108', '#a5764e', 2.8)}${sl('M3,-107 L36,-98 L3,-86Z', '#ffd76a', 1.2)}${ink('M5,-103 L28,-97', '#fff8d8', 1.6)}${skirt(-34, 34, 83, leaf, 9)}`,
  },
  // ---- 追逐路上的东西。颜色要浓，跑着也一眼看得见 ----
  /** 竹篱：削尖的竹片编成，扎着红绳 */
  chaseFence: {
    box: [-30, -66, 60, 72],
    body: `${[-20, -10, 0, 10, 20].map((x, i) => `<path d="M${x - 5},5 L${x - 5},${-50 - (i % 2) * 5} L${x},${-60 - (i % 2) * 5} L${x + 5},${-50 - (i % 2) * 5} L${x + 5},5Z" fill="${i % 2 ? '#f0b04a' : '#f8cb6c'}" stroke="#5a3418" stroke-width="2"/><path d="M${x + 1.6},${-50 - (i % 2) * 5} L${x + 1.6},2" stroke="#fff2b4" stroke-width="2" fill="none"/>`).join('')}
      <path d="M-28,-40 L28,-40 L28,-32 L-28,-32Z M-28,-17 L28,-17 L28,-9 L-28,-9Z" fill="#d9822e" stroke="#5a3418" stroke-width="1.8"/>${ink('M-22,-42 l5,12 M-12,-42 l5,12 M-2,-42 l5,12 M8,-42 l5,12 M18,-42 l5,12 M-22,-19 l5,12 M-12,-19 l5,12 M-2,-19 l5,12 M8,-19 l5,12 M18,-19 l5,12', '#e33e2c', 3.4)}`,
  },
  /** 竹篱散开后的一片 */
  fenceSlat: { box: [-7, -30, 14, 60], body: '<path d="M-5,28 L-5,-18 L0,-27 L5,-18 L5,28Z" fill="#f8cb6c" stroke="#5a3418" stroke-width="2"/><path d="M1.6,-16 V25" stroke="#fff2b4" stroke-width="2" fill="none"/>' },
  /** 散鸢：朱红的小方鸢，画着一只瞪圆的眼 */
  strayKite: {
    box: [-34, -28, 70, 56],
    body: `<path d="M-28,0 L2,-23 L26,0 L2,23Z" fill="#e8402c" stroke="#5a1420" stroke-width="2.4"/><path d="M2,-23 L26,0 L2,0Z" fill="#ff8a5c"/><path d="M-28,0 L2,23 L2,0Z" fill="#a92438"/>
      <path d="M-28,0 L26,0 M2,-23 L2,23" stroke="#ffe0a0" stroke-width="2" fill="none"/><circle cx="-7" cy="-1" r="7.4" fill="#fff8e0" stroke="#5a1420" stroke-width="1.8"/><circle cx="-9.4" cy="-1" r="3.4" fill="#2a1020"/>`,
  },
  /** 风铃：青铜小钟，底下垂一片纸笺 */
  windBell: {
    box: [-15, -26, 30, 56],
    body: `${ink('M0,-24 V-14', '#8a6236', 2.2)}${sl('M-10,4 C-12,-16 12,-16 10,4 L12,8 L-12,8Z', '#ffd76a', 1.8)}${wash('M2,-12 C9,-10 8,-2 8,4 L4,4Z', '#fff8d0', 0.95)}${ink('M-10,2 H10', '#c98a2c', 1.8)}<circle cy="11" r="3" fill="#c98a2c" stroke="${RIM}" stroke-width="1.2"/>${sl('M-4,15 L4,15 L4,28 L0,25 L-4,28Z', '#ff8f78', 1.2)}`,
  },
}
