import { pictureText, svgUrl } from './art'
import { BOX, crag, dice, n, paints, pine, sea, stops, wisp, type Tone } from './mountain'
import { LINE } from './parts/pen'
import { monkeyIn } from './plates-of-moves'
import { pose } from './poses'

/**
 * 本事那一页的底图：石猴手搭凉棚站在水帘洞顶上，身后一轮日头，外圈嵌着八卦，一卦管一门本事。
 * 和内功那一页同一套笔墨、同一个画框，坐标以 520 × 470 为准
 */
export const SUN: [number, number] = [260, 206]
/** 日头外圈的半径，真气从这里出去 */
export const RIM = 132

/** 八卦的三爻，从里往外，1 是阳爻。顺着圆周排：乾、巽、坎、艮、坤、震、离、兑 */
const trigrams = [[1, 1, 1], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 0]]

const bagua = trigrams
  .map((lines, i) => {
    const bars = lines.map((solid, k) => {
      const y = -104 - k * 7.4
      return solid ? `<path d="M-15,${y} H15"/>` : `<path d="M-15,${y} H-4 M4,${y} H15"/>`
    })
    return `<g transform="translate(${SUN[0]} ${SUN[1]}) rotate(${i * 45 + 22.5})">${bars.join('')}</g>`
  })
  .join('')

/** 桃树：花果山上最要紧的东西 */
const peachTree = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s} ${Math.abs(s)})">
  <path d="M-4,2 C2,-12 -6,-22 2,-36 M-1,-20 C-10,-24 -14,-30 -20,-32 M1,-26 C10,-30 14,-34 22,-36" fill="none" stroke="${LINE}" stroke-width="7"/>
  <path d="M-4,2 C2,-12 -6,-22 2,-36 M-1,-20 C-10,-24 -14,-30 -20,-32 M1,-26 C10,-30 14,-34 22,-36" fill="none" stroke="#7a4a2c" stroke-width="4"/>
  ${[[-22, -38, 15], [22, -42, 16], [0, -52, 19]].map(([cx, cy, r]) => `<path d="M${cx - r},${cy + 4} C${cx - r * 1.3},${cy - 6} ${cx - r * 0.7},${cy - r} ${cx - r * 0.2},${cy - r * 0.8} C${cx + r * 0.3},${cy - r * 1.2} ${cx + r * 1.1},${cy - r * 0.8} ${cx + r},${cy - 2} C${cx + r * 1.2},${cy + 8} ${cx + r * 0.5},${cy + 11} ${cx},${cy + 8} C${cx - r * 0.5},${cy + 12} ${cx - r},${cy + 10} ${cx - r},${cy + 4}Z" fill="#4f8f63" stroke="${LINE}" stroke-width="1.8"/><path d="M${cx - r * 0.5},${cy - r * 0.4} q${r * 0.4},-4 ${r * 0.8},-1" fill="none" stroke="#9cc98a" stroke-width="2"/>`).join('')}
  ${[[-26, -34], [-14, -44], [8, -50], [24, -36], [-2, -60], [14, -40]].map(([cx, cy]) => `<path d="M${cx},${cy - 6} C${cx + 8},${cy - 4} ${cx + 6},${cy + 5} ${cx},${cy + 5} C${cx - 6},${cy + 5} ${cx - 8},${cy - 4} ${cx},${cy - 6}Z" fill="#ff8f86" stroke="${LINE}" stroke-width="1.4"/>`).join('')}
</g>`

/** 手搭凉棚往远处看，棍子杵在身旁 */
const lookout = pose({ hipX: -2, hipY: -38, lean: 0.06, staffX: -25, staffY: -57, staffA: -Math.PI / 2 - 0.05, staffLen: 116, footFx: 15, footFy: 0, footBx: -15, footBy: 0, free: 1, handX: 19, handY: -88 })

function paint() {
  const roll = dice(1206)
  const crags = (list: [number, number, number, number, Tone][]) => list.map((c) => crag(c, roll)).join('')
  const mirror = (list: [number, number, number, number, Tone][]) => crags(list.flatMap(([x, y, w, h, tone]): [number, number, number, number, Tone][] => [[x, y, w, h, tone], [520 - x, y + 4, w, h, tone]]))
  const [cx, cy] = SUN

  return `${paints}<defs>
    <radialGradient id="sun"><stop offset="0" stop-color="#fff6d6"/><stop offset=".55" stop-color="#fbdc8c"/><stop offset="1" stop-color="#efab4a"/></radialGradient>
    <radialGradient id="glow"><stop offset=".5" stop-color="#ffd76a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
    ${stops('band', [[0, '#c8402c'], [1, '#8c1f16']])}
    ${stops('cave', [[0, '#1b2a3a'], [1, '#35566a']])}
  </defs><g mask="url(#fade)">
    <path d="M-34,250 C-10,206 8,160 34,140 C52,104 70,92 86,112 C102,132 116,112 132,86 C146,66 160,74 172,104 L190,300 L-34,330Z M554,250 C530,206 512,160 486,140 C468,104 450,92 434,112 C418,132 404,112 388,86 C374,66 360,74 348,104 L330,300 L554,330Z" fill="url(#far)"/>
    <circle cx="${cx}" cy="${cy}" r="196" fill="url(#glow)"/>
    ${Array.from({ length: 32 }, (_, i) => {
      const a = (i * Math.PI) / 16
      const [r1, r2] = [138, i % 2 ? 150 : 162]
      return `<path d="M${n(cx + Math.cos(a) * r1)},${n(cy + Math.sin(a) * r1)} L${n(cx + Math.cos(a) * r2)},${n(cy + Math.sin(a) * r2)}" stroke="#c98a1b" stroke-width="3" stroke-opacity=".6"/>`
    }).join('')}
    <circle cx="${cx}" cy="${cy}" r="${RIM}" fill="url(#band)" stroke="${LINE}" stroke-width="2.4"/>
    <circle cx="${cx}" cy="${cy}" r="${RIM - 4}" fill="none" stroke="#f3c65a" stroke-width="1.8"/>
    <circle cx="${cx}" cy="${cy}" r="96" fill="url(#sun)" stroke="${LINE}" stroke-width="2.4"/><circle cx="${cx}" cy="${cy}" r="91" fill="none" stroke="#c98a1b" stroke-width="1.4"/>
    <g fill="none" stroke="#ffe29a" stroke-width="4.4" stroke-linecap="butt">${bagua}</g>
    ${mirror([[60, 214, 56, 200, 'azure'], [22, 246, 60, 180, 'jade'], [98, 262, 58, 170, 'jade'], [134, 306, 54, 140, 'azure']])}
    ${mirror([[176, 322, 58, 130, 'jade'], [206, 312, 50, 140, 'azure']])}
    ${wisp(120, 322, 0.8)}${wisp(400, 324, 0.8, -1)}
    ${crags([[260, 303, 150, 170, 'azure']])}
    <path d="M196,316 C214,300 306,300 324,316 C318,325 292,328 260,328 C228,328 202,325 196,316Z" fill="#7fb06f" stroke="${LINE}" stroke-width="2"/><path d="M212,314 C232,306 286,306 306,313" fill="none" stroke="#c3dc93" stroke-width="2.4"/>
    <path d="M226,436 C222,390 232,356 260,354 C288,356 298,390 294,436Z" fill="url(#cave)" stroke="${LINE}" stroke-width="2.4"/>
    <path d="M238,340 C234,372 236,404 232,440 L288,440 C284,404 286,372 282,340Z" fill="url(#fall)" stroke="${LINE}" stroke-width="1.4" stroke-opacity=".6"/>
    <path d="M246,344 C243,376 245,408 242,438 M255,342 C254,376 256,406 254,438 M266,342 C267,376 264,406 267,438 M274,344 C277,376 275,408 278,438" fill="none" stroke="#5fa3b8" stroke-width="1.7" stroke-opacity=".7"/>
    ${mirror([[196, 372, 52, 90, 'jade'], [150, 392, 54, 80, 'azure'], [96, 384, 56, 80, 'jade'], [40, 368, 60, 100, 'azure']])}
    ${peachTree(212, 376, 0.62)}${peachTree(310, 380, -0.62)}${pine(28, 372, 0.8)}${pine(494, 374, -0.8)}
    ${wisp(66, 196, 1)}${wisp(454, 198, 1, -1)}${wisp(62, 342, 0.9, -1)}${wisp(458, 344, 0.9)}${wisp(166, 90, 0.74, -1)}${wisp(354, 90, 0.74)}
    <ellipse cx="266" cy="316" rx="50" ry="6" fill="#1c1728" fill-opacity=".3"/>
    ${monkeyIn(lookout, { x: 272, y: 316, scale: 1.72, wind: 0.95 })}
    <g mask="url(#ebb)">${sea()}</g>
  </g>`
}

/** 画的源码，供测试检查格式 */
export const summitText = () => pictureText({ box: BOX, body: paint() }, 2)

let url = ''
/** 只画一次，往后都用同一张 */
export const summitUrl = () => (url ||= svgUrl(summitText()))
