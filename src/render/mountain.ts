import { pictureText, svgUrl } from './art'
import { LINE, type Part } from './parts/pen'

/**
 * 内功那一页的底图，照着道家《内经图》的意思画：打坐的石猴就是一座山。
 * 头顶群峰，胸口挂瀑布，腿下是海。坐标和页面上的印一致，以 520 × 470 为准，四周多画出去一圈
 */
export const BOX: Part['box'] = [-34, -26, 588, 522]
/** 底图相对 520 × 470 的位置，按百分比 */
export const mountainFrame = { left: `${(BOX[0] / 520) * 100}%`, top: `${(BOX[1] / 470) * 100}%`, width: `${(BOX[2] / 520) * 100}%` }

/** 固定种子，每次画出来都一样 */
export const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
export const n = (v: number) => Number(v.toFixed(1))

export const stops = (id: string, list: [number, string, number?][]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${list.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')}</linearGradient>`

export type Tone = 'azure' | 'jade' | 'ochre'

/** 青绿山水的设色：峰头石青石绿，往下褪成赭石，最后化进绢底 */
export const paints = `<defs>
  ${stops('azure', [[0, '#2c6794'], [0.36, '#5b9aa0'], [0.7, '#cfc391', 0.95], [1, '#e9d7a8', 0]])}
  ${stops('jade', [[0, '#3c8270'], [0.38, '#83b07e'], [0.72, '#d8c892', 0.95], [1, '#e9d7a8', 0]])}
  ${stops('ochre', [[0, '#a57f4e'], [0.45, '#cfae76', 0.95], [1, '#e9d7a8', 0]])}
  ${stops('edge', [[0, LINE], [0.6, LINE, 0.75], [1, LINE, 0]])}
  ${stops('gilt', [[0, '#f5d683'], [0.8, '#f5d683', 0]])}
  ${stops('far', [[0, '#5f8fa8', 0.62], [0.5, '#8fb0a8', 0.34], [1, '#e9d7a8', 0]])}
  ${stops('rock', [[0, '#cfd6d2'], [0.5, '#9aa9a8'], [1, '#6d7f82']])}
  ${stops('rockD', [[0, '#8b9a9c'], [1, '#55666c']])}
  ${stops('visage', [[0, '#f8e7c4'], [0.6, '#ecca9a'], [1, '#c99a68']])}
  ${stops('fall', [[0, '#ffffff', 0.95], [0.6, '#e4f2f0', 0.92], [1, '#c4e2e2', 0.9]])}
  ${stops('fog', [[0, '#f8edd0', 0.95], [0.6, '#f3e5c0', 0.9], [1, '#ecdcb2', 0.4]])}
  ${stops('sunk', [[0, '#d9583a'], [1, '#b02f22']])}
  <radialGradient id="haze"><stop offset="0" stop-color="#f6e8c4" stop-opacity=".96"/><stop offset=".6" stop-color="#f1e0b6" stop-opacity=".72"/><stop offset="1" stop-color="#ecd9ab" stop-opacity="0"/></radialGradient>
  <linearGradient id="sides" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000000"/><stop offset=".07" stop-color="#ffffff"/><stop offset=".93" stop-color="#ffffff"/><stop offset="1" stop-color="#000000"/></linearGradient>
  ${stops('sinking', [[0, '#ffffff'], [0.9, '#ffffff'], [1, '#000000']])}
  <mask id="ebb" maskUnits="userSpaceOnUse" x="${BOX[0]}" y="${BOX[1]}" width="${BOX[2]}" height="${BOX[3]}"><rect x="${BOX[0]}" y="${BOX[1]}" width="${BOX[2]}" height="${BOX[3]}" fill="url(#sinking)"/></mask>
  <mask id="fade" maskUnits="userSpaceOnUse" x="${BOX[0]}" y="${BOX[1]}" width="${BOX[2]}" height="${BOX[3]}"><rect x="${BOX[0]}" y="${BOX[1]}" width="${BOX[2]}" height="${BOX[3]}" fill="url(#sides)"/></mask>
</defs>`

/** 一块山石：勾墨线，里头压一道泥金，再皴几笔、点几点苔 */
export function crag([x, y, w, h, tone]: [number, number, number, number, Tone], roll: () => number) {
  const [l, r, b] = [x - w / 2, x + w / 2, y + h]
  const tl = x - w * (0.14 + roll() * 0.12)
  const tr = x + w * (0.16 + roll() * 0.12)
  const outline = (k: number, dy: number) => {
    const at = (v: number) => n(x + (v - x) * k)
    return `M${at(l)},${n(b)} C${at(l - w * 0.07)},${n(b - h * 0.42)} ${at(l + w * 0.03)},${n(y + h * 0.2 + dy)} ${at(tl)},${n(y + h * 0.05 + dy)} C${at(x - w * 0.04)},${n(y - h * 0.03 + dy)} ${at(x + w * 0.08)},${n(y + dy)} ${at(tr)},${n(y + h * 0.1 + dy)} C${at(r + w * 0.05)},${n(y + h * 0.27 + dy)} ${at(r + w * 0.03)},${n(b - h * 0.36)} ${at(r)},${n(b)}`
  }
  const lines = 2 + Math.floor(w / 18)
  const wrinkles = Array.from({ length: lines }, (_, i) => {
    const wx = l + w * ((i + 0.7 + roll() * 0.5) / (lines + 0.6))
    const top = y + h * (0.14 + roll() * 0.14)
    return `M${n(wx)},${n(top)} C${n(wx - 3 + roll() * 4)},${n(top + h * 0.12)} ${n(wx + 1)},${n(top + h * 0.2)} ${n(wx - 2 + roll() * 3)},${n(top + h * (0.26 + roll() * 0.14))}`
  }).join(' ')
  const moss = Array.from({ length: 3 }, () => `<ellipse cx="${n(x + (roll() - 0.5) * w * 0.62)}" cy="${n(y + h * (0.1 + roll() * 0.1))}" rx="1.9" ry="1.3" fill="#1f3d3a"/>`).join('')
  return `<path d="${outline(1, 0)}" fill="url(#${tone})" stroke="url(#edge)" stroke-width="1.9"/><path d="${outline(0.84, 3.4)}" fill="none" stroke="url(#gilt)" stroke-width="1.3"/><path d="${wrinkles}" fill="none" stroke="#1f3a44" stroke-width="1" stroke-opacity=".45"/>${moss}`
}

/** 松树：一根斜干，三四层平顶的松针 */
export const pine = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s} ${Math.abs(s)})">
  <path d="M0,0 C3,-9 -3,-16 4,-28 M1,-14 C-4,-17 -8,-17 -11,-20 M2,-21 C7,-22 10,-23 13,-26" fill="none" stroke="#4a2f22" stroke-width="2.6"/>
  ${[[-13, -21, 10], [14, -27, 10], [3, -32, 13], [-3, -40, 8]].map(([cx, cy, r]) => `<path d="M${cx - r},${cy + 2} C${cx - r},${cy - 5} ${cx - r * 0.3},${cy - 7} ${cx},${cy - 6} C${cx + r * 0.4},${cy - 8} ${cx + r},${cy - 4} ${cx + r},${cy + 2} C${cx + r * 0.4},${cy + 4} ${cx - r * 0.4},${cy + 4} ${cx - r},${cy + 2}Z" fill="#2f6b56" stroke="${LINE}" stroke-width="1.3"/><path d="M${cx - r * 0.6},${cy - 2} L${cx + r * 0.5},${cy - 3}" stroke="#8fc08a" stroke-width="1.2"/>`).join('')}
</g>`

/** 祥云：平底，三个卷 */
export const wisp = (x: number, y: number, s: number, flip = 1) => `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})">
  <path d="M-62,10 C-72,8 -70,-3 -58,-2 C-58,-14 -40,-18 -32,-9 C-28,-24 -4,-26 2,-12 C10,-22 30,-19 31,-6 C42,-10 54,-3 50,4 C62,3 70,9 60,11 C30,14 -34,14 -62,10Z" fill="url(#fog)" stroke="#6b5843" stroke-width="1.3" stroke-opacity=".62"/>
  <path d="M-46,2 C-50,-6 -40,-10 -36,-4 C-34,0 -39,3 -41,0 M-20,0 C-25,-12 -7,-17 -3,-7 C-1,1 -11,4 -13,-2 C-13,-5 -9,-6 -8,-3 M14,1 C11,-8 24,-11 25,-3 C25,2 18,3 18,-1 M-60,6 L-26,6 M36,5 L54,6" fill="none" stroke="#6b5843" stroke-width="1.1" stroke-opacity=".55"/>
</g>`

/** 海水江崖：一排排同心的水纹，浪头用泥金勾边 */
export function sea() {
  const rows = [0, 1, 2, 3].map((j) =>
    Array.from({ length: 16 }, (_, i) => {
      const x = -50 + i * 42 + (j % 2) * 21
      const y = 436 + j * 17
      return [[25, '#1f5480'], [19, '#4f93b4'], [13, '#a9d3d4'], [7, '#f2efda']].map(([r, color], k) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="${k ? LINE : '#e8c565'}" stroke-width="${k ? 0.7 : 1.4}" stroke-opacity="${k ? 0.35 : 1}"/>`).join('')
    }).join(''),
  ).join('')
  // 三朵溅起来的浪
  const crest = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s} ${Math.abs(s)})"><path d="M-26,12 C-26,-8 -12,-22 6,-20 C18,-18 22,-8 15,-3 C10,0 5,-3 7,-7 C-2,-10 -8,2 4,12Z" fill="#dff0ea" stroke="${LINE}" stroke-width="1.6"/><path d="M-19,10 C-18,-4 -9,-14 3,-15 M-11,10 C-11,1 -7,-5 -1,-9" fill="none" stroke="#4f93b4" stroke-width="2"/><circle cx="20" cy="-20" r="2.6" fill="#f6f3e2" stroke="${LINE}" stroke-width="1"/><circle cx="26" cy="-12" r="1.7" fill="#f6f3e2" stroke="${LINE}" stroke-width=".9"/></g>`
  return `${crest(-2, 424, -0.9)}${crest(522, 424, 0.9)}${rows}${crest(196, 428, 0.7)}${crest(330, 428, -0.7)}`
}

/** 石猴的后脑、两耳和两腮的毛。山峰长在它上头，脸再压住山脚 */
const skull = `
  ${[-1, 1].map((k) => `<g transform="translate(260 0) scale(${k} 1)"><circle cx="66" cy="104" r="18" fill="url(#rockD)" stroke="${LINE}" stroke-width="2"/><path d="M60,96 C68,91 78,97 76,106 C75,113 68,117 62,113Z" fill="#e0b184" stroke="${LINE}" stroke-width="1.2"/></g>`).join('')}
  <path d="M260,30 C302,30 326,58 326,96 C326,134 298,160 260,160 C222,160 194,134 194,96 C194,58 218,30 260,30Z" fill="url(#rock)" stroke="${LINE}" stroke-width="2.4"/>
  <path d="M200,108 L190,122 L204,120 L200,136 L216,130 L218,146 L232,140 M320,108 L330,122 L316,120 L320,136 L304,130 L302,146 L288,140" fill="url(#rock)" stroke="${LINE}" stroke-width="2"/>
`
/** 脸：合着眼，似笑非笑 */
const visage = `<path d="M260,90 C266,74 300,72 306,96 C308,110 296,116 293,126 C289,146 276,155 260,155 C244,155 231,146 227,126 C224,116 212,110 214,96 C220,72 254,74 260,90Z" fill="url(#visage)" stroke="${LINE}" stroke-width="2"/>
  <path d="M238,130 C240,146 250,151 260,151 C270,151 280,146 282,130 C274,122 246,122 238,130Z" fill="#fbeccb"/>
  <path d="M226,102 C232,110 244,110 250,103 M270,103 C276,110 288,110 294,102" fill="none" stroke="${LINE}" stroke-width="2.6"/>
  <path d="M224,92 C232,86 242,87 249,93 M271,93 C278,87 288,86 296,92" fill="none" stroke="#4a5a62" stroke-width="3.6"/>
  <path d="M255,121 L257,124 M265,121 L263,124 M243,134 C250,142 270,142 277,134" fill="none" stroke="#6b3a24" stroke-width="2"/>`
/** 额箍，正中嵌着「神」字印 */
const hoop = `<path d="M193,88 C212,60 308,60 327,88 L325,101 C306,75 214,75 195,101Z" fill="url(#gold)" stroke="${LINE}" stroke-width="2.2"/>
  <path d="M205,82 C224,67 296,67 315,82" fill="none" stroke="#fff6cf" stroke-width="1.5" stroke-opacity=".85"/>
  ${[-52, -38, 38, 52].map((x) => `<circle cx="${260 + x}" cy="${n(76.5 + Math.abs(x) * 0.13)}" r="2.6" fill="#c8402c" stroke="${LINE}" stroke-width="1"/>`).join('')}`

/** 交叠的双手，捧着丹田里那一潭水 */
const palms = [-1, 1].map((k) => `<g transform="translate(260 0) scale(${k} 1)">
  ${[3, 2, 1, 0].map((i) => {
    const d = `M${64 - i * 3},${340 + i * 6} Q${46 - i * 2},${358 + i * 6} ${5 + i * 3},${361 + i * 6.4}`
    return `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="13"/><path d="${d}" fill="none" stroke="${['#c9d1cd', '#b3bebc', '#9caaaa', '#87969a'][i]}" stroke-width="9.4"/>`
  }).join('')}
  <path d="M60,334 C66,342 66,356 58,366" fill="none" stroke="${LINE}" stroke-width="11"/><path d="M60,335 C65,343 65,355 58,365" fill="none" stroke="#f0b63c" stroke-width="7.4"/><path d="M62,338 C64.5,344 64.5,352 61,359" fill="none" stroke="#fff0ad" stroke-width="1.8"/>
</g>`).join('')

function paint() {
  const roll = dice(20260)
  const crags = (list: [number, number, number, number, Tone][]) => list.map((c) => crag(c, roll)).join('')
  const mirror = (list: [number, number, number, number, Tone][]) => crags(list.flatMap(([x, y, w, h, tone]): [number, number, number, number, Tone][] => [[x, y, w, h, tone], [520 - x, y + 3, w, h, tone]]))

  return `${paints}<g mask="url(#fade)">
    <path d="M-34,210 C-16,176 -4,128 24,104 C42,64 58,44 74,60 C88,84 96,70 110,40 C122,12 140,14 150,48 C160,74 176,60 190,92 L190,300 L-34,300Z M554,210 C536,176 524,128 498,100 C482,62 468,30 452,44 C440,64 430,78 416,46 C404,18 386,16 376,50 C366,76 350,64 336,96 L336,300 L554,300Z" fill="url(#far)"/>
    <circle cx="106" cy="16" r="17" fill="url(#sunk)" stroke="${LINE}" stroke-width="1.6"/>
    <path d="M420,-2 A18,18 0 1 0 424,32 A15,15 0 0 1 420,-2Z" fill="#f8efcf" stroke="${LINE}" stroke-width="1.6"/>
    ${wisp(66, 34, 0.5)}${wisp(462, 30, 0.5, -1)}
    ${mirror([[196, 150, 60, 130, 'jade'], [166, 154, 58, 140, 'azure'], [136, 170, 56, 150, 'jade'], [160, 206, 40, 110, 'jade'], [114, 198, 50, 150, 'azure'], [136, 240, 40, 120, 'azure'], [100, 236, 46, 140, 'jade'], [116, 278, 38, 110, 'jade'], [90, 280, 44, 120, 'azure'], [108, 316, 38, 90, 'azure']])}
    <path d="M176,170 C206,158 314,158 344,170 C356,214 352,300 344,352 L176,352 C168,300 164,214 176,170Z" fill="url(#haze)"/>
    ${mirror([[228, 162, 40, 80, 'ochre'], [214, 236, 36, 80, 'ochre'], [226, 286, 34, 60, 'ochre']])}
    <path d="M250,156 C244,196 252,236 246,274 C244,300 240,316 232,334 L288,334 C280,316 276,300 274,274 C268,236 276,196 270,156Z" fill="url(#fall)" stroke="${LINE}" stroke-width="1.4" stroke-opacity=".55"/>
    <path d="M255,160 C250,200 257,240 252,278 C251,300 248,316 243,330 M260,160 L260,332 M265,160 C270,200 263,240 268,278 C269,300 272,316 277,330" fill="none" stroke="#5fa3b8" stroke-width="1.7" stroke-opacity=".65"/>
    ${skull}
    ${mirror([[222, 4, 36, 120, 'azure'], [241, 12, 28, 100, 'jade']])}${crags([[260, -20, 42, 130, 'azure']])}
    ${mirror([[200, 40, 34, 84, 'jade'], [214, 34, 30, 90, 'azure'], [232, 36, 30, 70, 'jade'], [250, 30, 30, 70, 'azure']])}
    ${visage}${hoop}
    ${mirror([[24, 366, 66, 100, 'azure'], [78, 352, 60, 110, 'jade'], [128, 338, 58, 110, 'azure'], [174, 330, 54, 110, 'jade'], [214, 344, 46, 100, 'azure']])}
    ${crags([[260, 384, 78, 80, 'jade']])}
    ${palms}
    <ellipse cx="260" cy="346" rx="42" ry="13" fill="#bfe0dc" stroke="${LINE}" stroke-width="1.6"/><ellipse cx="260" cy="345" rx="32" ry="8.4" fill="none" stroke="#4f93b4" stroke-width="1.4"/>
    ${pine(178, 160, 0.72)}${pine(346, 163, -0.72)}${pine(10, 372, 0.8)}${pine(512, 374, -0.8)}
    ${wisp(258, 172, 0.62)}
    ${wisp(60, 166, 0.95)}${wisp(462, 168, 0.95, -1)}${wisp(146, 118, 0.7, -1)}${wisp(376, 118, 0.7)}
    ${wisp(48, 302, 0.95, -1)}${wisp(474, 302, 0.95)}${wisp(150, 258, 0.76)}${wisp(372, 258, 0.76, -1)}
    <g mask="url(#ebb)">${sea()}</g>
  </g>`
}

/** 画的源码，供测试检查格式 */
export const mountainText = () => pictureText({ box: BOX, body: paint() }, 2)

let url = ''
/** 只画一次，往后都用同一张 */
export const mountainUrl = () => (url ||= svgUrl(mountainText()))
