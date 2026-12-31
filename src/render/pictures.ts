import { enemyDefs } from '../core/enemies'
import type { Quarry } from '../core/feats'
import type { LevelId } from '../core/stage'
import { collage, figure, pictureText, svgUrl, type Bit } from './art'
import { standing } from './enemy'
import { LINE, type Part } from './parts/pen'

/** 功果那一页用的画：妖怪立绘、三关长卷和无底洞的竖井，都用游戏里现成的零件拼 */

const n = (v: number) => Number(v.toFixed(1))
const stops = (id: string, colors: string[]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${colors.map((c, i) => `<stop offset="${n(i / (colors.length - 1))}" stop-color="${c}"/>`).join('')}</linearGradient>`

// ---- 妖怪立绘 ----

/** 脚下是 y = 0 */
export const portraitPart = (kind: Quarry): Part => collage(kind === 'copycat' ? figure : standing(kind))
export const portraitText = (kind: Quarry) => pictureText(portraitPart(kind), 2, kind === 'copycat')

export interface Portrait {
  url: string
  /** 摆进长卷时画多宽，以像素计。大妖怪压缩得多一些，免得小的看不清，也不能顶出画去 */
  width: number
  /** 图的下沿比脚底低多少，占图高的几成 */
  sink: number
  /** 飘在半空的，离地多高 */
  lift: number
}

const portraits = new Map<Quarry, Portrait>()
export function portrait(kind: Quarry): Portrait {
  let out = portraits.get(kind)
  if (!out) {
    const { box: [, y, w, h] } = portraitPart(kind)
    const { body, hover = 0 } = enemyDefs[kind]
    const scale = Math.min((112 * (body.h / 150) ** 0.5) / body.h, (hover ? 90 : 116) / -y, 142 / w)
    out = { url: svgUrl(portraitText(kind)), width: n(w * scale), sink: (y + h) / h, lift: hover ? 20 : 0 }
    portraits.set(kind, out)
  }
  return out
}

// ---- 四关长卷 ----

const WIDE = 900
const TALL = 176
const GROUND = 136

/** 一道远山 */
const hills = (y: number, amp: number, color: string, alpha: number, phase: number) => {
  const tops = Array.from({ length: 46 }, (_, i) => `${i * 20},${n(y - Math.abs(Math.sin(i * 0.37 + phase) * Math.sin(i * 0.13 + phase * 2)) * amp - Math.sin(i * 0.9 + phase) * amp * 0.1)}`)
  return `<path d="M0,${TALL} L${tops.join(' L')} L${WIDE},${TALL}Z" fill="${color}" fill-opacity="${alpha}"/>`
}
/** 平底的云或者水汽 */
const bank = (x: number, y: number, s: number, color: string, alpha: number) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M-70,8 C-80,6 -76,-6 -60,-4 C-58,-18 -34,-20 -28,-9 C-20,-26 10,-24 14,-9 C26,-18 46,-12 46,-2 C62,-6 76,2 68,8Z" fill="${color}" fill-opacity="${alpha}"/>`
const orb = (x: number, y: number, r: number, color: string) => `<circle cx="${x}" cy="${y}" r="${n(r * 1.7)}" fill="${color}" fill-opacity=".2"/><circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
const at = (key: string, x: number, s: number, y = GROUND + 2, flip = 1): Bit => ({ key, x, y, sx: s * flip, sy: s })
/** 退到后面去的布景，蒙一层当时的天色 */
const props = (bits: Bit[], alpha: number) => `<g opacity="${alpha}">${collage(bits).body}</g>`

const scenes: Record<LevelId, () => string> = {
  // 黄昏的云台：石板路、巨菇、月洞门
  cloud: () => `<defs>${stops('sky', ['#2b3270', '#8a5f9c', '#f0a070', '#ffd9a4'])}${stops('floor', ['#a59ca6', '#6e6776', '#4a4553'])}</defs>
    <rect width="${WIDE}" height="${TALL}" fill="url(#sky)"/>${orb(500, 92, 26, '#ffeec4')}
    ${hills(128, 78, '#5d4a86', 0.6, 0.6)}${hills(142, 50, '#43386e', 0.7, 2.1)}
    ${bank(250, 104, 1, '#ffe0c0', 0.5)}${bank(690, 96, 1.2, '#ffe0c0', 0.45)}${bank(430, 128, 1.3, '#f8cfc0', 0.45)}
    ${props([at('gnarlTree', 150, 0.52), at('giantShroom', 292, 0.4), at('stoneLamp', 398, 0.62), at('kiln', 560, 0.5), at('giantShroom', 676, 0.52), at('moonGate', 818, 0.5), at('urnPile', 480, 0.5)], 0.82)}
    <rect y="${GROUND}" width="${WIDE}" height="50" fill="url(#floor)" stroke="${LINE}" stroke-width="2"/>
    <path d="M0,${GROUND + 9} H${WIDE} ${Array.from({ length: 15 }, (_, i) => `M${i * 62 + 20},${GROUND} l-7,9 M${i * 62 + 44},${GROUND + 9} l-14,22`).join(' ')}" fill="none" stroke="#3c3745" stroke-width="1.4" stroke-opacity=".7"/>`,
  // 月下的渡口：栈桥、沉船、荷塘
  ferry: () => `<defs>${stops('sky', ['#0d1738', '#1f4672', '#5c93a6', '#a9cfc4'])}${stops('floor', ['#3a7290', '#1d4668', '#102a48'])}</defs>
    <rect width="${WIDE}" height="${TALL}" fill="url(#sky)"/>${orb(610, 42, 20, '#fdf6d8')}
    ${hills(126, 70, '#27507a', 0.7, 1.4)}${hills(140, 40, '#1c3c62', 0.8, 3)}
    ${bank(330, 118, 1.3, '#cfe6e0', 0.35)}${bank(760, 122, 1.2, '#cfe6e0', 0.35)}
    ${props([at('ferryGate', 170, 0.46), at('reedClump', 268, 0.56), at('alleyHouse', 372, 0.36), at('lanternPole', 446, 0.62), at('waterPavilion', 560, 0.46), at('mastWreck', 712, 0.46), at('lotusPatch', 836, 0.5), at('reedClump', 640, 0.46)], 0.84)}
    <rect y="${GROUND}" width="${WIDE}" height="50" fill="url(#floor)" stroke="${LINE}" stroke-width="2"/>
    <path d="${Array.from({ length: 34 }, (_, i) => `M${(i * 137) % 880},${GROUND + 6 + (i % 4) * 6} q9,-4 18,0 t18,0`).join(' ')}" fill="none" stroke="#a9e0e4" stroke-width="1.5" stroke-opacity=".5"/>`,
  // 灯火通明的画壁：挂轴、灯龛、红门
  mural: () => `<defs>${stops('sky', ['#6e4a30', '#b98348', '#e6c07c', '#f2dca4'])}${stops('floor', ['#9c6a44', '#6b432c', '#43291f'])}</defs>
    <rect width="${WIDE}" height="${TALL}" fill="url(#sky)"/>
    <path d="M90,136 C150,96 210,120 260,84 C300,60 340,110 400,98 C470,84 500,50 560,72 C620,92 660,64 720,80 C790,98 830,70 900,92 L900,136Z" fill="#7a5a44" fill-opacity=".24"/>
    <path d="M120,120 C170,100 200,112 240,96 M430,70 c14,-14 30,2 18,12 M600,60 C640,44 690,60 720,50" fill="none" stroke="#5a3a2a" stroke-width="2" stroke-opacity=".34"/>
    <rect width="${WIDE}" height="9" fill="#5e2a1e"/><rect y="9" width="${WIDE}" height="3" fill="#d9a648"/>
    ${props([at('redGate', 176, 0.44), at('hangScroll', 292, 0.62, 152), at('lampNiche', 386, 0.56), at('inkFolk', 494, 0.6), at('candleTall', 590, 0.52), at('hangScroll', 662, 0.62, 152), at('paintTable', 750, 0.52), at('pigmentRack', 846, 0.52)], 0.84)}
    ${[386, 590].map((x) => `<circle cx="${x}" cy="70" r="66" fill="#ffd98a" fill-opacity=".2"/>`).join('')}
    <rect y="${GROUND}" width="${WIDE}" height="50" fill="url(#floor)" stroke="${LINE}" stroke-width="2"/>
    <path d="M0,${GROUND + 10} H${WIDE} M0,${GROUND + 21} H${WIDE} ${Array.from({ length: 22 }, (_, i) => `M${i * 44 + (i % 2) * 14},${GROUND + (i % 3) * 10} v10`).join(' ')}" fill="none" stroke="#2f1c16" stroke-width="1.4" stroke-opacity=".6"/>`,
  // 大晴天的山岭：从放鸢坡一路画到摘星台
  ridge: () => `<defs>${stops('sky', ['#3f93e4', '#7cc0f4', '#c4e8f8', '#fff4d8'])}${stops('floor', ['#a8d878', '#7cb07c', '#8c8078'])}</defs>
    <rect width="${WIDE}" height="${TALL}" fill="url(#sky)"/>${orb(806, 40, 18, '#fff6c4')}
    ${bank(120, 44, 1, '#ffffff', 0.85)}${bank(430, 34, 1.2, '#ffffff', 0.85)}${bank(660, 60, 0.9, '#ffffff', 0.8)}
    ${hills(124, 66, '#8fc0e0', 0.8, 0.9)}${hills(138, 44, '#8ccca4', 0.95, 2.6)}${bank(520, 122, 1.4, '#ffffff', 0.7)}${bank(850, 124, 1.3, '#ffffff', 0.7)}
    ${props([at('farKiteOct', 240, 0.62, 44), at('farKiteSquare', 350, 0.5, 66), at('farKiteSquare', 590, 0.5, 34), at('windTower', 150, 0.5), at('windWheel', 150, 0.5, 50), at('kiteStall', 262, 0.42), at('bambooTall', 372, 0.36), at('bambooPair', 424, 0.36), at('cliffPine', 510, 0.46), at('dyeHouse', 622, 0.42), at('dyeVats', 700, 0.42), at('windPine', 750, 0.44), at('summitGate', 846, 0.42)], 0.95)}
    <rect y="${GROUND}" width="${WIDE}" height="50" fill="url(#floor)" stroke="${LINE}" stroke-width="2"/>
    <path d="M0,${GROUND + 10} H${WIDE} ${Array.from({ length: 17 }, (_, i) => `M${i * 54 + 18},${GROUND} l-6,10`).join(' ')}" fill="none" stroke="#4c7058" stroke-width="1.4" stroke-opacity=".6"/>`,
}

export const sceneText = (id: LevelId) => pictureText({ box: [0, 0, WIDE, TALL], body: scenes[id]() }, 1.6)

// ---- 无底洞 ----

const DEEP = 560
const NARROW = 150

/** 往下看不到底的竖井：上头漏进一点天光，越往下越黑，两壁长着晶石 */
function pit() {
  const wall = (k: number) => {
    const at = (v: number) => (k > 0 ? NARROW - v : v)
    const edge = Array.from({ length: 24 }, (_, i) => `${n(at(26 + Math.sin(i * 1.7 + k) * 8 + Math.sin(i * 0.6) * 5))},${n((i * DEEP) / 23)}`)
    return `<path d="M${at(-4)},-4 L${edge.join(' L')} L${at(-4)},${DEEP + 4}Z" fill="url(#rock)" stroke="${LINE}" stroke-width="2.4"/>
      <path d="${Array.from({ length: 13 }, (_, i) => `M${n(at(4 + (i % 3) * 5))},${i * 43 + 18} l${k * -8},${10 + (i % 4) * 3} l${k * 3},9`).join(' ')}" fill="none" stroke="#1c1728" stroke-width="1.5" stroke-opacity=".5"/>`
  }
  const bits: Bit[] = [
    { key: 'stalactite', x: 38, y: 6, sx: 0.5, sy: 0.4 }, { key: 'stalactite', x: 118, y: 4, sx: 0.42, sy: 0.34 },
    { key: 'crystals', x: 24, y: 214, rot: 74, sx: 0.3, sy: 0.3 }, { key: 'crystals', x: 132, y: 268, rot: -74, sx: 0.24, sy: 0.24 }, { key: 'crystals', x: 22, y: 452, rot: 70, sx: 0.26, sy: 0.26 },
    { key: 'ribs', x: 76, y: DEEP - 6, sx: 0.4, sy: 0.34 }, { key: 'stalagmite', x: 34, y: DEEP, sx: 0.46, sy: 0.4 }, { key: 'stalagmite', x: 122, y: DEEP, sx: 0.4, sy: 0.3 },
  ]
  return `<defs>${stops('sky', ['#cfdcc4', '#6f86a0', '#3c3a66', '#241d40', '#140f26', '#0c0918'])}${stops('rock', ['#9a94ae', '#5c5476', '#2f2746', '#1a1430'])}<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d0" stop-opacity=".34"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></linearGradient></defs>
    <rect width="${NARROW}" height="${DEEP}" fill="url(#sky)"/>
    <path d="M52,0 L98,0 L124,330 L24,330Z" fill="url(#beam)"/>
    ${wall(-1)}${wall(1)}${collage(bits).body}`
}

export const pitText = () => pictureText({ box: [0, 0, NARROW, DEEP], body: pit() }, 1.6)

const cache = new Map<string, string>()
const once = (key: string, text: () => string) => {
  if (!cache.has(key)) cache.set(key, svgUrl(text()))
  return cache.get(key)!
}
export const sceneUrl = (id: LevelId) => once(id, () => sceneText(id))
export const pitUrl = () => once('pit', pitText)
